/**
 * Dipti's health companion - data-layer API.
 * Bound to Dipti's canon Google Sheet. The Sheet is the source of truth: the
 * app reads and writes it here, and Dipti can open it and read it directly.
 *
 * Setup (once): Extensions > Apps Script, paste this file, run setup() and
 * read the secret it prints in the execution log, then Deploy > New
 * deployment > Web app: Execute as Me, Who has access: Anyone. The secret
 * (Project Settings > Script properties > APP_SECRET) gates every call.
 *
 * NOTE for the web app client: POST with Content-Type: text/plain
 * (avoids CORS preflight, which Apps Script cannot answer).
 * GET ?secret=..&action=read|ping works without preflight.
 */

var APP_SECRET_DEFAULT = '__APP_SECRET__'; // local emulator only
var TZ = 'Asia/Kolkata';

// Every tab, its headers (row 1 in the Sheet) and the keys the app reads.
// Columns are found by their header text, so a column added later, or moved
// by hand in the Sheet, still lines up. setup() adds any header that is
// missing, at the end of the tab, without touching existing rows.
var TABS = {
  Meta:          { mode: 'overwrite', cols: [['Key', 'key'], ['Value', 'value']] },
  Profile:       { mode: 'overwrite', cols: [['Key', 'key'], ['Value', 'value'], ['Source', 'source'], ['UpdatedAt', 'updated'], ['Verified', 'verified']] },
  Priorities:    { mode: 'overwrite', cols: [['ID', 'id'], ['Rank', 'rank'], ['Title', 'title'], ['Status', 'status'], ['WhyItMatters', 'why'], ['Plan', 'plan'], ['NextStep', 'nextStep'], ['AskWhom', 'askWhom'], ['UpdatedAt', 'updated'], ['CheckedAt', 'checked']] },
  Appointments:  { mode: 'overwrite', cols: [['ID', 'id'], ['Date', 'date'], ['Time', 'time'], ['With', 'with'], ['Where', 'where'], ['For', 'for'], ['Status', 'status'], ['Notes', 'notes'], ['UpdatedAt', 'updated'], ['CheckedAt', 'checked']] },
  Conditions:    { mode: 'overwrite', cols: [['Condition', 'name'], ['Status', 'status'], ['Since', 'since'], ['Evidence', 'evidence'], ['Notes', 'notes'], ['Source', 'source'], ['UpdatedAt', 'updated'], ['Key', 'key'], ['AlsoCalled', 'aliases'], ['Plain', 'plain']] },
  Medications:   { mode: 'overwrite', cols: [['Name', 'name'], ['Generic', 'generic'], ['Dose', 'dose'], ['Timing', 'timing'], ['Prescribed8Oct', 'rx'], ['Purpose', 'purpose'], ['Status', 'status'], ['Source', 'source'], ['UpdatedAt', 'updated'], ['CheckedAt', 'checked']] },
  TestResults:   { mode: 'append', cols: [['Date', 'date'], ['Test', 'test'], ['Result', 'result'], ['Range', 'range'], ['Lab', 'lab'], ['Notes', 'notes'], ['Source', 'source']] },
  CheckIns:      { mode: 'append', cols: [['TimestampUTC', 'tsUTC'], ['TimestampLocal', 'tsLocal'], ['By', 'by'], ['Tooth', 'tooth'], ['Abdomen', 'abdomen'], ['Fatigue', 'fatigue'], ['Sleep', 'sleep'], ['Bowels', 'bowels'], ['Mood', 'mood'], ['Verdict', 'verdict'], ['Notes', 'notes']] },
  Questions:     { mode: 'overwrite', cols: [['ID', 'id'], ['Question', 'question'], ['AskWhom', 'askWhom'], ['Priority', 'priority'], ['Status', 'status'], ['Answer', 'answer'], ['UpdatedAt', 'updated']] },
  KnowledgeGaps: { mode: 'overwrite', cols: [['ID', 'id'], ['Gap', 'gap'], ['WhatAnswersIt', 'whatAnswersIt'], ['StepToClose', 'stepToClose'], ['Status', 'status'], ['UpdatedAt', 'updated']] },
  Clinicians:    { mode: 'overwrite', cols: [['Name', 'name'], ['Role', 'role'], ['Owns', 'owns'], ['Contact', 'contact'], ['LastSeen', 'lastSeen'], ['Notes', 'notes']] },
  Evidence:      { mode: 'overwrite', cols: [['ID', 'id'], ['Kind', 'kind'], ['Title', 'title'], ['Severity', 'severity'], ['Grade', 'grade'], ['AppliesWhen', 'appliesWhen'], ['Entities', 'entities'], ['AskYourDoctor', 'ask'], ['Text', 'text'], ['Sources', 'sources'], ['Plain', 'plain'], ['AskPlain', 'askPlain']] },
  Sources:       { mode: 'overwrite', cols: [['ID', 'id'], ['Type', 'type'], ['Grade', 'grade'], ['Title', 'title'], ['Year', 'year'], ['URL', 'url']] },
  Notes:         { mode: 'append', cols: [['TimestampUTC', 'tsUTC'], ['By', 'by'], ['Text', 'text'], ['Tag', 'tag']] },
  Changelog:     { mode: 'append', cols: [['TimestampUTC', 'ts'], ['Tab', 'tab'], ['Key', 'key'], ['OldValue', 'old'], ['NewValue', 'new'], ['By', 'by'], ['Source', 'source']] },
  Feedback:      { mode: 'append', cols: [['TimestampUTC', 'ts'], ['By', 'by'], ['Chip', 'chip'], ['Text', 'text'], ['Screen', 'screen'], ['Status', 'status']] },
  // Technical tabs, never read into the app. _Chats holds each chat reply in
  // full (for recovering a reply a phone missed); _Ops remembers each write
  // the app made, so a write sent twice is only applied once.
  _Chats:        { mode: 'append', cols: [['Rid', 'rid'], ['TimestampUTC', 'ts'], ['By', 'by'], ['ThreadId', 'threadId'], ['Data', 'data']] },
  _Ops:          { mode: 'append', cols: [['OpId', 'opId'], ['TimestampUTC', 'ts'], ['Action', 'action'], ['Result', 'result']] },
  // _Journal holds each long note in full; Notes keeps its opening lines.
  _Journal:      { mode: 'append', cols: [['Jid', 'jid'], ['TimestampUTC', 'ts'], ['By', 'by'], ['Text', 'text']] },
  // _Drive remembers each file the weekly Drive pull has read (D85), so a
  // file is read once, and once more only if it changes.
  _Drive:        { mode: 'append', cols: [['FileId', 'fileId'], ['Folder', 'folder'], ['Name', 'name'], ['Modified', 'modified'], ['PulledAt', 'ts'], ['Status', 'status'], ['Chars', 'chars'], ['Detail', 'detail']] }
};
var OPS_KEEP = 2000;
// Shown in the app's settings, so it is easy to see this script is current.
var VERSION = '2026-12-22.3';
var JOURNAL_PREVIEW = 400;

var APPT_STATUS = ['booked', 'done', 'moved', 'cancelled'];
// Tabs whose rows the fact checker asks about, and the column that names a row.
var CHECKABLE = { Medications: 'name', Priorities: 'id', Appointments: 'id' };

var CHECKIN_ENUMS = {
  sleep: ['good', 'ok', 'poor'],
  bowels: ['normal', 'loose', 'diarrhoea', 'constipated'],
  mood: ['ok', 'low', 'very-low']
};

/* ---------- plumbing ---------- */

function appSecret() {
  if (typeof PropertiesService !== 'undefined') {
    var s = PropertiesService.getScriptProperties().getProperty('APP_SECRET');
    if (s) return s;
  }
  return APP_SECRET_DEFAULT;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function nowUTC() { return new Date().toISOString(); }
function nowLocal() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'); }

function sh(name) {
  var s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!s) throw new Error('missing tab: ' + name);
  return s;
}

function getRows(name) {
  var s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!s) return []; // a tab added in a newer Code.gs, before setup() has run
  if (s.getLastRow() < 2) return [];
  return s.getRange(2, 1, s.getLastRow() - 1, s.getLastColumn()).getValues();
}

// Header text -> 0-based column index, read from row 1 of the live tab.
function headerMap(name) {
  var s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name), m = {};
  if (!s) return m;
  var w = s.getLastColumn();
  if (!w) return m;
  s.getRange(1, 1, 1, w).getValues()[0].forEach(function (h, i) {
    var k = String(h).trim();
    if (k && m[k] === undefined) m[k] = i;
  });
  return m;
}

function headerOf(tab, key) {
  var cols = TABS[tab].cols;
  for (var i = 0; i < cols.length; i++) if (cols[i][1] === key) return cols[i][0];
  throw new Error('no column ' + key + ' in ' + tab);
}

// 1-based column number for a key in a tab.
function col(tab, key) {
  var i = headerMap(tab)[headerOf(tab, key)];
  if (i === undefined) throw new Error('column ' + headerOf(tab, key) + ' is missing from ' + tab + ': run setup()');
  return i + 1;
}

// The Sheet turns typed text into dates and times ("2026-11-08", "14:30").
// Read them back as they were typed, on the Sheet's own clock, never as
// "Sat Dec 30 1899 14:30:00 GMT+0553 ...", which can also show the wrong day
// when the script runs on a different clock.
var UTC_KEYS = { tsUTC: true, ts: true };
// Looked up once per run, not once per tab: each lookup is a call to Sheets.
var SS_ = null, TZ_ = null;
function book() { return SS_ || (SS_ = SpreadsheetApp.getActiveSpreadsheet()); }
function sheetTz() {
  if (TZ_) return TZ_;
  var ss = book();
  return (TZ_ = (ss.getSpreadsheetTimeZone && ss.getSpreadsheetTimeZone()) || TZ);
}
function cellText(v, key, tz) {
  if (!(v instanceof Date)) return String(v);
  if (isNaN(v.getTime())) return '';
  if (key && UTC_KEYS[key]) return v.toISOString();
  tz = tz || sheetTz();
  if (v.getTime() < -2208988800000) return Utilities.formatDate(v, tz, 'HH:mm'); // a time on its own (before 1900)
  var s = Utilities.formatDate(v, tz, 'yyyy-MM-dd HH:mm');
  return s.slice(11) === '00:00' ? s.slice(0, 10) : s;
}

// Every data row as {key: text}, keyed by the app's names. One read per tab
// (headers and rows together), so reading the whole Sheet stays fast.
function rowObjects(name) {
  var s = book().getSheetByName(name);
  if (!s || s.getLastRow() < 1 || s.getLastColumn() < 1) return [];
  var all = s.getDataRange().getValues(), m = {}, tz = sheetTz();
  all[0].forEach(function (h, i) { var k = String(h).trim(); if (k && m[k] === undefined) m[k] = i; });
  return all.slice(1).map(function (r) {
    var o = {};
    TABS[name].cols.forEach(function (c) {
      var i = m[c[0]];
      o[c[1]] = i === undefined || r[i] === undefined ? '' : cellText(r[i], c[1], tz);
    });
    return o;
  });
}

// Append one row from {key: value}, each value under its own header.
function appendObj(name, obj) {
  var s = sh(name), m = headerMap(name), row = [];
  for (var i = 0; i < s.getLastColumn(); i++) row.push('');
  TABS[name].cols.forEach(function (c) {
    if (m[c[0]] !== undefined && obj[c[1]] !== undefined && obj[c[1]] !== null) row[m[c[0]]] = obj[c[1]];
  });
  s.appendRow(row);
}

// 1-based row number of the first row whose key column matches val, or -1.
function findRow(name, key, val) {
  var r = rowObjects(name), want = String(val).trim().toLowerCase();
  for (var i = 0; i < r.length; i++) {
    if (String(r[i][key]).trim().toLowerCase() === want) return i + 2;
  }
  return -1;
}

function logChange(tab, key, oldV, newV, by, source) {
  appendObj('Changelog', { ts: nowUTC(), tab: tab, key: String(key), old: String(oldV), new: String(newV), by: by || 'app', source: source || 'app' });
}

function err(msg) { return json({ ok: false, error: msg }); }

function need(obj, fields) {
  for (var i = 0; i < fields.length; i++) {
    var f = fields[i];
    if (obj[f] === undefined || obj[f] === null || String(obj[f]).trim() === '') {
      return 'missing field: ' + f;
    }
  }
  return null;
}

function inEnum(v, allowed) { return allowed.indexOf(v) !== -1; }

// Update the given fields on an existing row, logging each change.
function updateFields(tab, row, p, keys, label, by) {
  var s = sh(tab);
  keys.forEach(function (k) {
    if (p[k] === undefined) return;
    var c = col(tab, k);
    var oldV = cellText(s.getRange(row, c).getValue(), k);
    if (oldV === String(p[k])) return;
    s.getRange(row, c).setValue(p[k]);
    logChange(tab, label + '.' + k, oldV, p[k], by, 'app');
  });
  if (TABS[tab].cols.some(function (c) { return c[1] === 'updated'; })) s.getRange(row, col(tab, 'updated')).setValue(nowUTC().slice(0, 10));
  // A change made from a fact check also counts as checked today.
  if (p.checked && CHECKABLE[tab]) s.getRange(row, col(tab, 'checked')).setValue(nowUTC().slice(0, 10));
}

/* ---------- read: whole canon ---------- */

function readCanon() {
  function kv(name) {
    var o = {};
    rowObjects(name).forEach(function (r) { if (r.key) o[r.key] = r.value; });
    return o;
  }
  var arr = rowObjects;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return {
    ok: true,
    meta: kv('Meta'),
    profile: kv('Profile'),
    priorities: arr('Priorities'),
    appointments: arr('Appointments'),
    conditions: arr('Conditions'),
    medications: arr('Medications'),
    testResults: arr('TestResults'),
    checkins: arr('CheckIns'),
    questions: arr('Questions'),
    gaps: arr('KnowledgeGaps'),
    clinicians: arr('Clinicians'),
    evidence: arr('Evidence'),
    sources: arr('Sources'),
    // Older chat notes carried their full reply data; it is left in the Sheet
    // but never sent to the app.
    notes: arr('Notes').map(function (n) { if (n.tag === 'concern') n.text = String(n.text).split('\nDATA: ')[0]; return n; }),
    // The last 300 changes, without the "still right" ticks (most of the tab):
    // enough for the step and medicine history My progress and the due list
    // read. The full history lives in the Sheet.
    changelog: arr('Changelog').filter(function (r) { return !/\.checked$/.test(r.key); }).slice(-300),
    // Her feedback about the app, slim: so the app can say which requests are
    // answered. Never her personal words beyond what she typed here.
    feedback: arr('Feedback').slice(-50).map(function (f) { return { ts: f.ts, chip: f.chip, text: f.text, status: f.status }; }),
    sheetUrl: ss.getUrl ? ss.getUrl() : '',
    serverTimeUTC: nowUTC(),
    serverTimeLocal: nowLocal()
  };
}

/* ---------- read cache ---------- */

// Reading every tab takes Sheets a few seconds; the app reads on every open.
// The whole record is kept in the script cache and dropped by every write
// the app makes (doPost) and every edit typed into the Sheet (onEdit). Ten
// minutes is the backstop for changes that are not edits (rows or tabs
// inserted by hand). Chunks of 30,000 characters stay under the cache's
// 100 KB limit per entry, whatever the characters are.
var CACHE_KEY = 'canon:v1', CACHE_SECS = 600, CHUNK = 30000;
function dropCache() { try { CacheService.getScriptCache().remove(CACHE_KEY + ':n'); } catch (ex) { /* cache unavailable */ } }
function fromCache() {
  try {
    var c = CacheService.getScriptCache(), n = Number(c.get(CACHE_KEY + ':n'));
    if (!n) return null;
    var keys = [];
    for (var i = 0; i < n; i++) keys.push(CACHE_KEY + ':' + i);
    var got = c.getAll(keys), s = '';
    for (var j = 0; j < keys.length; j++) { if (got[keys[j]] == null) return null; s += got[keys[j]]; }
    var o = JSON.parse(s);
    o.cached = true; o.serverTimeUTC = nowUTC(); o.serverTimeLocal = nowLocal();
    return o;
  } catch (ex) { return null; }
}
function toCache(canon) {
  try {
    var s = JSON.stringify(canon), parts = {}, k = 0;
    for (var i = 0; i < s.length; i += CHUNK) parts[CACHE_KEY + ':' + (k++)] = s.slice(i, i + CHUNK);
    parts[CACHE_KEY + ':n'] = String(k);
    CacheService.getScriptCache().putAll(parts, CACHE_SECS);
  } catch (ex) { /* too big or unavailable: the next read goes to the Sheet */ }
}
// Read and cache under the write lock, so a write landing mid-read cannot
// leave the older copy cached. Without the lock, read but do not cache.
function readCanonCached() {
  var hit = fromCache();
  if (hit) return hit;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return readCanon();
  try {
    hit = fromCache();
    if (hit) return hit;
    var canon = readCanon();
    toCache(canon);
    return canon;
  } finally { try { lock.releaseLock(); } catch (ex) { /* released */ } }
}
// A simple trigger: any edit typed into the Sheet drops the cached copy.
function onEdit() { dropCache(); }

/* ---------- check-in verdict ---------- */

// a: {tooth, abdomen, fatigue (0-10), sleep, bowels, mood}; prev: same, or null.
// Act-today is kept for what genuinely needs a same-day call: repeated
// diarrhoea on long-term steroids (sick-day rules) or pain at 9-10.
function computeVerdict(a, prev) {
  if (a.bowels === 'diarrhoea') return 'Act-today';
  if (a.tooth >= 9 || a.abdomen >= 9) return 'Act-today';
  var changed = a.mood === 'very-low' || a.bowels === 'loose';
  if (prev) {
    ['tooth', 'abdomen', 'fatigue'].forEach(function (k) {
      if (a[k] - Number(prev[k] || 0) >= 2) changed = true;
    });
  }
  return changed ? 'Changed' : 'Steady';
}

/* ---------- id helpers ---------- */

function nextId(tab, prefix) {
  var n = 1;
  rowObjects(tab).forEach(function (x) {
    var m = new RegExp('^' + prefix + '(\\d+)$').exec(x.id);
    if (m) n = Math.max(n, parseInt(m[1], 10) + 1);
  });
  return prefix + n;
}

/* ---------- actions ---------- */

var ACTIONS = {
  checkin: function (p, by) {
    var a = p.answers || {};
    var bad = need(a, ['tooth', 'abdomen', 'fatigue', 'sleep', 'bowels', 'mood']);
    if (bad) return err(bad);
    var scores = {};
    ['tooth', 'abdomen', 'fatigue'].forEach(function (k) { scores[k] = Number(a[k]); });
    for (var k in scores) {
      if (!(scores[k] >= 0 && scores[k] <= 10) || Math.round(scores[k]) !== scores[k]) return err('invalid value for ' + k + ': ' + a[k]);
    }
    for (var e in CHECKIN_ENUMS) {
      if (!inEnum(a[e], CHECKIN_ENUMS[e])) return err('invalid value for ' + e + ': ' + a[e]);
    }
    var prevRows = rowObjects('CheckIns');
    var prev = prevRows.length ? prevRows[prevRows.length - 1] : null;
    var answers = { tooth: scores.tooth, abdomen: scores.abdomen, fatigue: scores.fatigue, sleep: a.sleep, bowels: a.bowels, mood: a.mood };
    var verdict = computeVerdict(answers, prev);
    var tsU = nowUTC(), tsL = nowLocal();
    appendObj('CheckIns', { tsUTC: tsU, tsLocal: tsL, by: by, tooth: scores.tooth, abdomen: scores.abdomen, fatigue: scores.fatigue, sleep: a.sleep, bowels: a.bowels, mood: a.mood, verdict: verdict, notes: p.notes || '' });
    return json({ ok: true, verdict: verdict, timestampUTC: tsU, timestampLocal: tsL });
  },

  note: function (p, by) {
    var bad = need(p, ['text']);
    if (bad) return err(bad);
    var tsU = nowUTC();
    appendObj('Notes', { tsUTC: tsU, by: by, text: p.text, tag: p.tag || '' });
    return json({ ok: true, timestampUTC: tsU });
  },

  testResult: function (p, by) {
    var bad = need(p, ['date', 'test', 'result']);
    if (bad) return err(bad);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) return err('date must be YYYY-MM-DD');
    appendObj('TestResults', { date: p.date, test: p.test, result: p.result, range: p.range || '', lab: p.lab || '', notes: p.notes || '', source: by });
    return json({ ok: true });
  },

  question: function (p, by) {
    if (p.id) {
      var r = findRow('Questions', 'id', p.id);
      if (r < 0) return err('unknown question id: ' + p.id);
      if (p.status && !inEnum(p.status, ['open', 'asked', 'answered'])) return err('invalid status');
      updateFields('Questions', r, p, ['status', 'answer'], p.id, by);
      return json({ ok: true, id: p.id });
    }
    var bad = need(p, ['question']);
    if (bad) return err(bad);
    var id = nextId('Questions', 'Q');
    appendObj('Questions', { id: id, question: p.question, askWhom: p.askWhom || 'her doctor', priority: String(p.priority || '3'), status: 'open', answer: '', updated: nowUTC().slice(0, 10) });
    logChange('Questions', id, '(none)', p.question, by, 'app');
    return json({ ok: true, id: id });
  },

  gap: function (p, by) {
    if (p.id) {
      var r = findRow('KnowledgeGaps', 'id', p.id);
      if (r < 0) return err('unknown gap id: ' + p.id);
      if (p.status && !inEnum(p.status, ['open', 'in-progress', 'closed'])) return err('invalid status');
      updateFields('KnowledgeGaps', r, p, ['status'], p.id, by);
      return json({ ok: true, id: p.id });
    }
    var bad = need(p, ['gap']);
    if (bad) return err(bad);
    var id = nextId('KnowledgeGaps', 'G');
    appendObj('KnowledgeGaps', { id: id, gap: p.gap, whatAnswersIt: p.whatAnswersIt || '', stepToClose: p.stepToClose || '', status: 'open', updated: nowUTC().slice(0, 10) });
    logChange('KnowledgeGaps', id, '(none)', p.gap, by, 'app');
    return json({ ok: true, id: id });
  },

  // Dipti's priorities: update one by id, or add a new one.
  priority: function (p, by) {
    if (p.status && !inEnum(p.status, ['now', 'waiting', 'better', 'done'])) return err('invalid status');
    if (p.id) {
      var r = findRow('Priorities', 'id', p.id);
      if (r < 0) return err('unknown priority id: ' + p.id);
      updateFields('Priorities', r, p, ['rank', 'title', 'status', 'why', 'plan', 'nextStep', 'askWhom'], p.id, by);
      return json({ ok: true, id: p.id });
    }
    var bad = need(p, ['title']);
    if (bad) return err(bad);
    var id = nextId('Priorities', 'P');
    // Just added, so just confirmed: the fact checker does not ask straight away.
    appendObj('Priorities', { id: id, rank: String(p.rank || getRows('Priorities').length + 1), title: p.title, status: p.status || 'now', why: p.why || '', plan: p.plan || '', nextStep: p.nextStep || '', askWhom: p.askWhom || '', updated: nowUTC().slice(0, 10), checked: nowUTC().slice(0, 10) });
    logChange('Priorities', id, '(none)', p.title, by, 'app');
    return json({ ok: true, id: id });
  },

  clinician: function (p, by) {
    var bad = need(p, ['name']);
    if (bad) return err(bad);
    var r = findRow('Clinicians', 'name', p.name);
    if (r < 0) {
      appendObj('Clinicians', { name: p.name, role: p.role || '', owns: p.owns || '', contact: p.contact || '', lastSeen: p.lastSeen || '', notes: p.notes || '' });
      logChange('Clinicians', p.name, '(none)', p.role || '', by, 'app');
    } else {
      updateFields('Clinicians', r, p, ['role', 'owns', 'contact', 'lastSeen', 'notes'], p.name, by);
    }
    return json({ ok: true });
  },

  // Appointments: update one by id, or add a new one.
  appointment: function (p, by) {
    if (p.status && !inEnum(p.status, APPT_STATUS)) return err('invalid status');
    if (p.date && !/^\d{4}-\d{2}-\d{2}$/.test(p.date)) return err('date must be YYYY-MM-DD');
    if (p.id) {
      var r = findRow('Appointments', 'id', p.id);
      if (r < 0) return err('unknown appointment id: ' + p.id);
      updateFields('Appointments', r, p, ['date', 'time', 'with', 'where', 'for', 'status', 'notes'], p.id, by);
      return json({ ok: true, id: p.id });
    }
    var bad = need(p, ['date', 'with']);
    if (bad) return err(bad);
    var id = nextId('Appointments', 'A'), today = nowUTC().slice(0, 10);
    appendObj('Appointments', { id: id, date: p.date, time: p.time || '', with: p.with, where: p.where || '', for: p.for || '', status: p.status || 'booked', notes: p.notes || '', updated: today, checked: today });
    logChange('Appointments', id, '(none)', p.with + ' ' + p.date, by, 'app');
    return json({ ok: true, id: id });
  },

  // The fact checker: "still right" for one row. Changes go through the
  // tab's own action (with checked: true); this only records the check.
  check: function (p, by) {
    var keyCol = CHECKABLE[p.tab];
    if (!keyCol) return err('cannot check tab: ' + p.tab);
    var bad = need(p, ['key']);
    if (bad) return err(bad);
    var r = findRow(p.tab, keyCol, p.key);
    if (r < 0) return err('unknown ' + p.tab + ' row: ' + p.key);
    var today = nowUTC().slice(0, 10);
    sh(p.tab).getRange(r, col(p.tab, 'checked')).setValue(today);
    logChange(p.tab, rowObjects(p.tab)[r - 2][keyCol] + '.checked', '', 'still right', by, 'fact check');
    return json({ ok: true, checked: today });
  },

  // Feedback about the app itself: a chip, and optionally her own words.
  feedback: function (p, by) {
    var bad = need(p, ['chip']);
    if (bad) return err(bad);
    var tsU = nowUTC();
    appendObj('Feedback', { ts: tsU, by: by, chip: String(p.chip).slice(0, 80), text: String(p.text || '').slice(0, 4000), screen: String(p.screen || '').slice(0, 40), status: 'new' });
    return json({ ok: true, timestampUTC: tsU });
  },

  // One chat exchange: a short row in Notes (what she asked, how urgent, the
  // reply) and the full reply data in _Chats, so reads stay small.
  // A long note, typed or spoken. The full text goes to _Journal; Notes gets
  // the opening lines and the JID, so the Sheet stays readable and reads small.
  journal: function (p, by) {
    var bad = need(p, ['jid', 'text']);
    if (bad) return err(bad);
    var tsU = nowUTC(), text = String(p.text).slice(0, 45000);
    var head = text.length > JOURNAL_PREVIEW ? text.slice(0, JOURNAL_PREVIEW).replace(/\s+\S*$/, '') + '…' : text;
    var jt = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('_Journal');
    if (jt) {
      appendObj('_Journal', { jid: p.jid, ts: tsU, by: by, text: text });
      appendObj('Notes', { tsUTC: tsU, by: by, text: head + (text.length > head.length ? '\nJID: ' + p.jid : ''), tag: 'journal' });
    } else {
      appendObj('Notes', { tsUTC: tsU, by: by, text: text, tag: 'journal' });
    }
    return json({ ok: true, timestampUTC: tsU, chars: text.length });
  },

  chat: function (p, by) {
    var bad = need(p, ['rid', 'text']);
    if (bad) return err(bad);
    var tsU = nowUTC();
    var chats = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('_Chats');
    if (chats) {
      appendObj('_Chats', { rid: p.rid, ts: tsU, by: by, threadId: p.threadId || '', data: String(p.data || '').slice(0, 45000) });
      appendObj('Notes', { tsUTC: tsU, by: by, text: String(p.text).slice(0, 5000), tag: 'concern' });
    } else {
      // A Sheet that has not run setup() yet: keep the old single-row form.
      appendObj('Notes', { tsUTC: tsU, by: by, text: (String(p.text) + '\nDATA: ' + String(p.data || '')).slice(0, 45000), tag: 'concern' });
    }
    return json({ ok: true, timestampUTC: tsU });
  },

  profile: function (p, by) {
    var bad = need(p, ['key', 'value']);
    if (bad) return err(bad);
    var s = sh('Profile');
    var r = findRow('Profile', 'key', p.key);
    var today = nowUTC().slice(0, 10);
    if (r < 0) {
      appendObj('Profile', { key: p.key, value: p.value, source: 'app', updated: today, verified: 'no' });
      logChange('Profile', p.key, '(none)', p.value, by, 'app');
    } else {
      var oldV = cellText(s.getRange(r, col('Profile', 'value')).getValue(), 'value');
      s.getRange(r, col('Profile', 'value')).setValue(p.value);
      s.getRange(r, col('Profile', 'source')).setValue('app');
      s.getRange(r, col('Profile', 'updated')).setValue(today);
      s.getRange(r, col('Profile', 'verified')).setValue('no');
      logChange('Profile', p.key, oldV, p.value, by, 'app');
    }
    return json({ ok: true });
  },

  condition: function (p, by) {
    var bad = need(p, ['name']);
    if (bad) return err(bad);
    var r = findRow('Conditions', 'name', p.name);
    var today = nowUTC().slice(0, 10);
    if (r < 0) {
      appendObj('Conditions', { name: p.name, status: p.status || 'watching', since: p.since || today, evidence: p.evidence || 'Stated', notes: p.notes || '', source: 'app', updated: today, aliases: p.aliases || '', plain: p.plain || '' });
      logChange('Conditions', p.name, '(none)', p.status || 'watching', by, 'app');
    } else {
      updateFields('Conditions', r, p, ['status', 'notes', 'aliases', 'plain'], p.name, by);
    }
    return json({ ok: true });
  },

  // "Let Krish know": sent only by her tap on the bad-run card. One email with
  // the pattern and the one thing to do today, to SHARE_TO (Krish's address,
  // a script property). Without SHARE_TO nothing is sent and the app says it
  // is not set up yet. The Notes row is written only after the email has gone.
  share: function (p, by) {
    var bad = need(p, ['text', 'last']);
    if (bad) return err(bad);
    var to = shareTo();
    if (!to) return err('not set up: add SHARE_TO');
    var title = String(p.title || 'A pattern in her check-ins').slice(0, 120);
    MailApp.sendEmail({
      to: to,
      name: 'Holistic',
      subject: 'Dipti asked Holistic to let you know',
      body: String(p.text).slice(0, 1500) + '\n\nSent because she tapped "Let Krish know". Nothing else was sent.\n\nHolistic'
    });
    var tsU = nowUTC();
    appendObj('Notes', { tsUTC: tsU, by: by, tag: 'shared-with-krish', text: 'SHARED WITH KRISH: ' + title + '\nDATA: ' + JSON.stringify({ last: String(p.last).slice(0, 40), kind: String(p.kind || '').slice(0, 20) }) });
    return json({ ok: true, timestampUTC: tsU });
  },

  medication: function (p, by) {
    var bad = need(p, ['name']);
    if (bad) return err(bad);
    if (p.status && !inEnum(p.status, ['current', 'stopped', 'check'])) return err('invalid status');
    var r = findRow('Medications', 'name', p.name);
    var today = nowUTC().slice(0, 10);
    if (r < 0) {
      appendObj('Medications', { name: p.name, generic: p.generic || '', dose: p.dose || '', timing: p.timing || '', rx: p.rx || '', purpose: p.purpose || '', status: p.status || 'current', source: 'app', updated: today, checked: today });
      logChange('Medications', p.name, '(none)', p.status || 'current', by, 'app');
    } else {
      updateFields('Medications', r, p, ['generic', 'dose', 'timing', 'purpose', 'status'], p.name, by);
    }
    return json({ ok: true });
  }
};

/* ---------- one-time setup (run from the Apps Script editor) ---------- */

// Creates any missing tab with its header row, adds any missing column
// header at the end of an existing tab, and makes a secret if there is none.
// Safe to run again: existing rows and values are never touched.
function setup() {
  dropCache(); // columns may change: the next read goes to the Sheet
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABS).forEach(function (name) {
    var s = ss.getSheetByName(name);
    if (!s) {
      s = ss.insertSheet(name);
      s.appendRow(TABS[name].cols.map(function (c) { return c[0]; }));
      s.setFrozenRows(1);
      Logger.log('Added tab ' + name);
      return;
    }
    var added = upgradeTab(name);
    if (added.length) Logger.log('Added to ' + name + ': ' + added.join(', '));
  });
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('APP_SECRET')) props.setProperty('APP_SECRET', Utilities.getUuid() + Utilities.getUuid().slice(0, 8));
  Logger.log('APP_SECRET (put this in Vercel as SHEET_API_SECRET): ' + props.getProperty('APP_SECRET'));
}

function upgradeTab(name) {
  var s = sh(name), m = headerMap(name), added = [];
  TABS[name].cols.forEach(function (c) {
    if (m[c[0]] !== undefined) return;
    s.getRange(1, s.getLastColumn() + 1).setValue(c[0]);
    added.push(c[0]);
  });
  return added;
}

/* ---------- daily check-in reminder ---------- */

// One short email in the evening, only on a day she has not checked in. It
// opens the check-in in one tap. Email is less private than her Sheet, so the
// only health detail it carries is up to two "due this week" lines (a test's
// name and date, or that a visit was cancelled), never a value or a symptom.
// Off until Krish arms it:
//   1. Project Settings > Script properties: add REMINDER_TO = her email.
//      Optional: REMINDER_HOUR (0-23, India time, default 19).
//   2. Run setupReminder() once and allow the permissions it asks for.
// stopReminder() turns it off. Each email sent is a row in _Ops.
var APP_URL = 'https://www.xrds.au/?checkin=1';
var REMINDER_HOUR = 19;

/* ---------- what is due (a copy of public/js/due-model.js) ---------- */
// The same rules as the app's due list, for the evening email. A test in
// test/sheet.test.js holds the two equal on the same record.
var DUE_TESTS = [
  ['liver', 'liver test', /\b(lft|lfts|liver|sgpt|sgot|alt|ast|ggt|bilirubin)\b/i],
  ['blood', 'blood count', /\b(hmg|hemogram|haemogram|cbc|blood count|hb|haemoglobin|hemoglobin|platelets?)\b/i],
  ['sugar', 'sugar test', /\b(hba1c|sugar|glucose)\b/i],
  ['thyroid', 'thyroid test', /\b(tsh|thyroid|t3|t4)\b/i],
  ['kidney', 'kidney test', /\b(kft|rft|kidney|creatinine|urea)\b/i],
  ['cortisol', 'cortisol test', /\bcortisol\b/i],
  ['vitd', 'vitamin D test', /\bvit(amin)?\.? ?d\b/i],
  ['b12', 'B12 test', /\b(b12|cobalamin)\b/i],
  ['stool', 'stool test', /\bstool\b/i],
  ['urine', 'urine test', /\burine\b/i]
];
var DUE_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var DUE_NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, six: 6 };

function dueDayText_(d) { var x = String(d).split('-'); return Number(x[2]) + ' ' + DUE_MON[Number(x[1]) - 1]; }
function dueDayOf_(s) {
  var t = Date.parse(s);
  if (!isNaN(t)) return Utilities.formatDate(new Date(t), TZ, 'yyyy-MM-dd');
  return /^\d{4}-\d{2}-\d{2}/.test(String(s)) ? String(s).slice(0, 10) : '';
}
function dueAdd_(d, n, unit) {
  var x = new Date(d + 'T12:00:00Z');
  if (unit === 'month') x.setUTCMonth(x.getUTCMonth() + n); else x.setUTCDate(x.getUTCDate() + n * (unit === 'week' ? 7 : 1));
  return x.toISOString().slice(0, 10);
}
function dueBetween_(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000); }
function dueTestsIn_(s) { return DUE_TESTS.filter(function (t) { return t[2].test(s); }); }
function dueJoin_(l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]; }
function dueCap_(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function dueData_(text) { var i = String(text).indexOf('\nDATA: '); if (i < 0) return null; try { return JSON.parse(String(text).slice(i + 7)); } catch (ex) { return null; } }
function dueResultSince_(c, t, day) {
  return (c.testResults || []).some(function (r) { return t[2].test(r.test + ' ' + (r.notes || '')) && dueDayOf_(r.date) >= day; });
}

function dueTexts_(c) {
  var out = [];
  var log = (c.changelog || []).filter(function (r) { return r.tab === 'Priorities' && /\.(nextStep|plan)$/.test(r.key); });
  log.forEach(function (r) { if (String(r.new || '').trim()) out.push({ text: String(r.new), day: dueDayOf_(r.ts) }); });
  (c.priorities || []).forEach(function (p) {
    ['nextStep', 'plan'].forEach(function (f) {
      var v = String(p[f] || '').trim();
      if (!v || log.some(function (r) { return r.key === p.id + '.' + f && String(r.new).trim() === v; })) return;
      var day = dueDayOf_(p.updated);
      if (day) out.push({ text: v, day: day });
    });
  });
  (c.notes || []).forEach(function (n) {
    if (!/^(fact|dipti-says|record|journal|found-out|symptom-log)$/.test(n.tag)) return;
    var day = dueDayOf_(n.tsUTC);
    if (day) out.push({ text: String(n.text).split('\nDATA: ')[0].split('\nRID: ')[0], day: day });
  });
  return out.filter(function (x) { return x.day; }).sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : 0; });
}

// Every due item: {id, kind, due, email}. Soonest first.
function dueItems_(c, today) {
  var texts = dueTexts_(c), cleared = {}, out = [], order = [], by = {}, m, re;
  (c.notes || []).forEach(function (n) { if (n.tag === 'due-cleared') { var d = dueData_(n.text); if (d && d.id) cleared[d.id] = true; } });
  texts.forEach(function (x) {
    re = /\b(?:check|re-?check|repeat|redo|re-?do|retest|re-?test)\s+([a-z0-9 ,&\/+.-]{2,50}?)\s+(?:again\s+)?(?:in|after)\s+(?:about\s+)?(\d+|an?|one|two|three|four|six)\s+(day|week|month)s?\b/ig;
    while ((m = re.exec(x.text))) {
      var tests = dueTestsIn_(m[1]);
      if (!tests.length) continue;
      var n = /^\d+$/.test(m[2]) ? Number(m[2]) : DUE_NUM[m[2].toLowerCase()] || 1;
      var id = 'test:' + tests.map(function (t) { return t[0]; }).join('+');
      if (!by[id]) order.push(id);
      by[id] = { id: id, tests: tests, from: x.day, due: dueAdd_(x.day, n, m[3].toLowerCase()) };
    }
  });
  order.forEach(function (id) {
    var it = by[id];
    if (cleared[id]) return;
    var left = it.tests.filter(function (t) { return !dueResultSince_(c, t, it.from); });
    if (!left.length) return;
    var toGo = dueBetween_(today, it.due);
    if (toGo > 7 || toGo < -60) return;
    out.push({ id: id, kind: 'test', due: it.due, email: dueCap_(dueJoin_(left.map(function (t) { return t[1]; }))) + ': due about ' + dueDayText_(it.due) });
  });
  var asked = {}, askedOrder = [];
  texts.forEach(function (x) {
    re = /\b([a-z0-9][a-z0-9 .-]{1,30}?)\s+tests?\s+(?:were\s+|was\s+|have been\s+|has been\s+)?(ordered|taken|sent|given)\b/ig;
    while ((m = re.exec(x.text))) {
      if (/^no\b/i.test(m[1].trim())) continue;
      dueTestsIn_(m[1]).forEach(function (t) { var id = 'result:' + t[0]; if (!asked[id]) { asked[id] = { id: id, t: t, from: x.day }; askedOrder.push(id); } });
    }
  });
  askedOrder.forEach(function (id) {
    var it = asked[id];
    if (cleared[id] || dueResultSince_(c, it.t, it.from)) return;
    var waited = dueBetween_(it.from, today);
    if (waited < 14 || waited > 120) return;
    out.push({ id: id, kind: 'result', due: it.from, email: dueCap_(it.t[1] + ' result') + ': asked for around ' + dueDayText_(it.from) + ', none in your record yet' });
  });
  var rows = (c.changelog || []).filter(function (r) { return r.tab === 'Priorities' && /\.nextStep$/.test(r.key); })
    .map(function (r) { return { pid: String(r.key).split('.')[0], text: String(r.new || '').trim(), day: dueDayOf_(r.ts), t: Date.parse(r.ts) || 0 }; })
    .filter(function (r) { return r.day; }).sort(function (a, b) { return a.t - b.t; });
  var pids = [];
  rows.forEach(function (r) { if (pids.indexOf(r.pid) < 0) pids.push(r.pid); });
  pids.forEach(function (pid) {
    var steps = rows.filter(function (r) { return r.pid === pid; }), prev = '', found = null;
    steps.forEach(function (r, i) {
      if (r.text && /\bcancel(l?ed|s)?\b/i.test(r.text)) {
        var visit = /\b(consult|consultation|appointment|visit|see|seeing|review|follow[- ]?up|meet|check-?up)\b/i.test(r.text) && r.text.length > 12 ? r.text : prev;
        var id = 'visit:' + pid + ':' + r.day;
        var later = steps.slice(i + 1).some(function (s2) { return s2.text && /\b(booked|appointment (on|for|at))\b/i.test(s2.text) && !/\bcancel(l?ed|s)?\b/i.test(s2.text); });
        var appt = (c.appointments || []).some(function (a) { return dueDayOf_(a.date) >= r.day && a.status !== 'cancelled'; });
        var age = dueBetween_(r.day, today);
        if (/\b(consult|consultation|appointment|visit|see|seeing|review|follow[- ]?up|meet|check-?up)\b/i.test(visit) && !later && !appt && !cleared[id] && age >= 0 && age <= 60) {
          found = { id: id, kind: 'visit', due: r.day, email: 'A new visit: the last one was cancelled on ' + dueDayText_(r.day) };
        }
      }
      if (r.text && !/\bcancel(l?ed|s)?\b/i.test(r.text)) prev = r.text;
    });
    if (found) out.push(found);
  });
  return out.sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; });
}

// At most two lines for the evening email.
function dueLines_(c, today) {
  return dueItems_(c, today).slice(0, 2).map(function (x) { return x.email; });
}

function shareTo() {
  var p = PropertiesService.getScriptProperties().getProperty('SHARE_TO');
  return p ? String(p).trim() : '';
}

function reminderTo() {
  var p = PropertiesService.getScriptProperties().getProperty('REMINDER_TO');
  return p ? String(p).trim() : '';
}

// Has she checked in today (India time)? Any check-in counts, hers or one
// made for her.
function checkedInToday() {
  var today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  return rowObjects('CheckIns').some(function (c) {
    var t = Date.parse(c.tsUTC);
    return !isNaN(t) && Utilities.formatDate(new Date(t), TZ, 'yyyy-MM-dd') === today;
  });
}

function dailyReminder() {
  var to = reminderTo();
  if (!to) return { sent: false, why: 'no REMINDER_TO' };
  if (checkedInToday()) return { sent: false, why: 'checked in today' };
  // What is due this week, worked out from her record (at most two lines,
  // test names and dates only: never a value or a symptom).
  var due = [];
  try {
    var c = readCanon();
    due = dueLines_(c, Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'));
  } catch (ex) { due = []; }
  var dueText = due.length ? '\n\nDue this week:\n' + due.map(function (l) { return '- ' + l; }).join('\n') : '';
  var dueHtml = due.length ? '<p style="margin-top:18px"><b>Due this week</b></p><ul>' + due.map(function (l) { return '<li>' + l.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</li>'; }).join('') + '</ul>' : '';
  MailApp.sendEmail({
    to: to,
    name: 'Holistic',
    subject: 'How are you today?',
    body: 'Hi Dipti,\n\nA 30-second check-in, whenever suits you this evening:\n' + APP_URL +
      '\n\nEach one helps you and your doctors see how things are moving.' + dueText + '\n\nHolistic',
    htmlBody: '<p>Hi Dipti,</p><p>A 30-second check-in, whenever suits you this evening.</p>' +
      '<p><a href="' + APP_URL + '" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#0f6e64;color:#fff;text-decoration:none;font-weight:600">Check in now</a></p>' +
      '<p style="color:#666">Each one helps you and your doctors see how things are moving.</p>' + dueHtml
  });
  var ops = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('_Ops');
  if (ops) appendObj('_Ops', { opId: 'reminder-' + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), ts: nowUTC(), action: 'reminder', result: JSON.stringify({ sent: true, due: due.length }) });
  return { sent: true, due: due.length };
}

function stopReminder() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'dailyReminder') ScriptApp.deleteTrigger(t);
  });
  Logger.log('Daily reminder is off.');
}

function setupReminder() {
  if (!reminderTo()) throw new Error('Add REMINDER_TO (her email) in Project Settings > Script properties first.');
  stopReminder(); // never two
  var raw = PropertiesService.getScriptProperties().getProperty('REMINDER_HOUR');
  var h = raw === null || String(raw).trim() === '' ? NaN : Number(raw);
  var hour = h >= 0 && h <= 23 && Math.round(h) === h ? h : REMINDER_HOUR;
  ScriptApp.newTrigger('dailyReminder').timeBased().everyDays(1).atHour(hour).inTimezone(TZ).create();
  Logger.log('Daily reminder is on: about ' + hour + ':00 India time to ' + reminderTo() + ', only on days without a check-in.');
}

/* ---------- the weekly Drive pull (D85) ---------- */
// Every Monday morning (India time) the files that are new or changed in her
// Transcripts and Results folders are read and sent to the app, which writes
// one note for each. The folder ids live in Script properties (TRANSCRIPTS_FOLDER,
// RESULTS_FOLDER), never in the code: the code is public.
var DIGEST_URL = 'https://www.xrds.au/api/digest';
var DRIVE_PER_RUN = 6;          // files per run; the rest wait for the next one
var DRIVE_BUDGET_MS = 270000;   // stop starting new files after 4.5 minutes
var DRIVE_MAX_CHARS = 60000;
// Set while files wait to be read, so the next mail run (every 15 minutes)
// carries on instead of leaving them for Monday.
var DRIVE_MORE = 'DRIVE_MORE';

function driveFolders_() {
  var p = PropertiesService.getScriptProperties();
  return [['transcripts', p.getProperty('TRANSCRIPTS_FOLDER')], ['results', p.getProperty('RESULTS_FOLDER')]]
    .filter(function (f) { return f[1]; });
}

// The text of one file: Google Docs and plain text directly; PDFs, Word files
// and photos through a temporary Google Doc copy (Drive reads the text, with
// OCR for scans), which is deleted straight after.
function driveText_(file) {
  var mime = file.getMimeType();
  if (mime === MimeType.GOOGLE_DOCS) return DocumentApp.openById(file.getId()).getBody().getText();
  if (/^text\//.test(mime) || /\.(txt|vtt|srt|md)$/i.test(file.getName())) return file.getBlob().getDataAsString();
  var copy = Drive.Files.copy({ name: 'Holistic temporary copy', mimeType: MimeType.GOOGLE_DOCS }, file.getId(), { ocrLanguage: 'en' });
  try { return DocumentApp.openById(copy.id).getBody().getText(); }
  finally { try { Drive.Files.remove(copy.id); } catch (ex) { /* already gone */ } }
}

function driveSeen_() {
  var seen = {};
  if (!sh('_Drive')) return seen;
  rowObjects('_Drive').forEach(function (r) { if (r.status === 'done' || r.status === 'empty') seen[r.fileId + '|' + r.modified] = true; });
  return seen;
}

// Has a note for this file version already been written (a reply the script
// gave up waiting for, which the app still finished)?
function driveNoted_(fileId, modified) {
  var needle = '"fileId":"' + fileId + '"';
  var notes = rowObjects('Notes');
  for (var i = notes.length - 1; i >= 0 && i >= notes.length - 400; i--) {
    var n = notes[i];
    if (n.tag === 'drive' && String(n.text).indexOf(needle) >= 0 && String(n.text).indexOf('"modified":"' + modified + '"') >= 0) return true;
  }
  return false;
}

function driveLog_(f, folder, modified, status, chars, detail) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { appendObj('_Drive', { fileId: f.getId(), folder: folder, name: f.getName(), modified: modified, ts: nowUTC(), status: status, chars: chars, detail: String(detail || '').slice(0, 300) }); }
  finally { lock.releaseLock(); }
}

function pullDrive() {
  var folders = driveFolders_();
  if (!folders.length) return { ok: false, why: 'no TRANSCRIPTS_FOLDER or RESULTS_FOLDER in Script properties' };
  var url = PropertiesService.getScriptProperties().getProperty('DIGEST_URL') || DIGEST_URL;
  var seen = driveSeen_(), started = Date.now(), done = [], waiting = 0;
  folders.forEach(function (pair) {
    var it = DriveApp.getFolderById(pair[1]).getFiles();
    while (it.hasNext()) {
      var f = it.next();
      if (f.isTrashed && f.isTrashed()) continue;
      var modified = f.getLastUpdated().toISOString();
      if (seen[f.getId() + '|' + modified]) continue;
      if (done.length >= DRIVE_PER_RUN || Date.now() - started > DRIVE_BUDGET_MS) { waiting++; continue; }
      if (driveNoted_(f.getId(), modified)) { driveLog_(f, pair[0], modified, 'done', '', 'note already written'); done.push(f.getName()); continue; }
      var text = '';
      try { text = String(driveText_(f) || '').slice(0, DRIVE_MAX_CHARS); }
      catch (ex) { driveLog_(f, pair[0], modified, 'failed', 0, 'could not read: ' + ex.message); continue; }
      // No lock is held here: the app writes the note through doPost, which takes it.
      var res = null;
      try {
        var r = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
          headers: { 'x-holistic-secret': appSecret() },
          payload: JSON.stringify({ folder: pair[0], name: f.getName(), fileId: f.getId(), modified: modified, text: text }) });
        res = JSON.parse(r.getContentText());
      } catch (ex2) { res = { ok: false, error: ex2.message }; }
      if (res && res.ok) { driveLog_(f, pair[0], modified, text.trim() ? 'done' : 'empty', text.length, res.source || ''); done.push(f.getName()); }
      else driveLog_(f, pair[0], modified, 'failed', text.length, (res && res.error) || 'no answer');
    }
  });
  // A run that read nothing does not ask for another: the app may be down, and
  // Monday's run tries again.
  PropertiesService.getScriptProperties().setProperty(DRIVE_MORE, waiting && done.length ? 'yes' : 'no');
  Logger.log('Drive pull: ' + done.length + ' read' + (waiting ? ', ' + waiting + ' waiting for the next run' : '') + '.');
  return { ok: true, read: done.length, waiting: waiting };
}

function stopDrivePull() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'pullDrive') ScriptApp.deleteTrigger(t);
  });
  Logger.log('Weekly Drive pull is off.');
}

function setupDrivePull() {
  if (!driveFolders_().length) throw new Error('Add TRANSCRIPTS_FOLDER and RESULTS_FOLDER (folder ids) in Project Settings > Script properties first.');
  stopDrivePull(); // never two
  ScriptApp.newTrigger('pullDrive').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).inTimezone(TZ).create();
  Logger.log('Weekly Drive pull is on: Mondays about 7:00 India time.');
}

/* ---------- reports by email (D91) ---------- */
// She (or Krish) forwards a report to the address in MAIL_TO (a + address
// of the inbox this script runs as; kept in Script properties, never in the
// code, which is public). Every 15
// minutes each new email there from a trusted sender is filed into her
// Results folder (each attachment as it came; the email's own words when it
// has none), and the Drive pull reads it straight away. Only her address
// (REMINDER_TO), Krish's (SHARE_TO) and any in MAIL_FROM (comma separated)
// are trusted; anything else is labelled and left alone. Nothing is deleted.
// Each email is remembered by its own id in the MAIL_DONE property. The label
// is only for people to see: it sits on the whole conversation, so a second
// report sent in the same conversation was lost, or the first filed twice.
var MAIL_FILED = 'Holistic/filed', MAIL_IGNORED = 'Holistic/ignored';
var MAIL_KEEP = /^(application\/pdf|image\/|application\/vnd\.openxmlformats-officedocument|application\/msword|text\/)/;

function mailTo_() { return String(PropertiesService.getScriptProperties().getProperty('MAIL_TO') || '').trim(); }
function mailTrusted_() {
  var p = PropertiesService.getScriptProperties();
  return [reminderTo(), shareTo(), p.getProperty('MAIL_FROM') || '']
    .join(',').split(',').map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean);
}
function mailFrom_(from) {
  var m = String(from || '').match(/<([^>]+)>/);
  return (m ? m[1] : String(from || '')).trim().toLowerCase();
}
function mailLabel_(name) { return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name); }
// The ids of the trusted emails already filed, oldest first. null until the
// first run that keeps them. A property holds 9 KB, about 500 ids. A stranger's
// email is not in the list, so junk cannot push a filed report out of it.
var MAIL_DONE = 'MAIL_DONE', MAIL_DONE_KEEP = 400, MAIL_PAGE = 20;
function mailDone_() {
  var raw = PropertiesService.getScriptProperties().getProperty(MAIL_DONE);
  return raw === null || raw === undefined ? null : String(raw).split(',').filter(Boolean);
}
// Every conversation with an email in the last `days`, a page at a time: a
// search returns only the newest ones, so a longer backlog would never be reached.
function eachMailThread_(days, fn) {
  var q = 'to:' + mailTo_() + ' newer_than:' + days + 'd', page, start = 0;
  while ((page = GmailApp.search(q, start, MAIL_PAGE)).length) {
    page.forEach(fn);
    start += page.length;
  }
}
function mailLabelled_(th) {
  return th.getLabels().some(function (l) { var n = l.getName(); return n === MAIL_FILED || n === MAIL_IGNORED; });
}
// Gmail allows an account so many reads a day (20,000 on a personal one), and
// opening 60 days of mail 96 times a day could spend them all and stop the job.
// So a run looks at the last 3 days, and once a day at all 60, for anything an
// earlier run missed. MAIL_FULL holds the day the long look finished, or the
// hour it began: one cut short is tried again the next hour, not every run.
var MAIL_FULL = 'MAIL_FULL', MAIL_DAYS = 60, MAIL_DAYS_RECENT = 3;
function mailStamp_(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); }

function pullMail() {
  var props = PropertiesService.getScriptProperties();
  var folderId = props.getProperty('RESULTS_FOLDER');
  if (!folderId) return { ok: false, why: 'no RESULTS_FOLDER in Script properties' };
  if (!mailTo_()) return { ok: false, why: 'no MAIL_TO in Script properties' };
  var trusted = mailTrusted_();
  if (!trusted.length) return { ok: false, why: 'no trusted sender (REMINDER_TO, SHARE_TO or MAIL_FROM)' };
  var folder = DriveApp.getFolderById(folderId);
  var filed = mailLabel_(MAIL_FILED), ignored = mailLabel_(MAIL_IGNORED);
  var done = mailDone_(), had = {}, first = !done;
  if (first) {
    // The first run with ids: emails filed by an older script have none, so
    // their files in the folder say which ones were dealt with. The ids are
    // kept only when this run finishes, so a run that stops halfway starts
    // again from the folder.
    done = [];
    var it = folder.getFiles();
    while (it.hasNext()) had[it.next().getName()] = true;
  }
  var hour = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH'), today = hour.slice(0, 10);
  var looked = props.getProperty(MAIL_FULL), full = first || (looked !== today && looked !== hour);
  if (full) props.setProperty(MAIL_FULL, hour);
  var saved = 0, skipped = 0;
  // Noted at the first file, so a run cut short is still read by the next one.
  var count = function () { if (!saved++) props.setProperty(DRIVE_MORE, 'yes'); };
  var remember = function (id) {
    done.push(id);
    done = done.slice(-MAIL_DONE_KEEP);
    if (!first) props.setProperty(MAIL_DONE, done.join(','));
  };
  eachMailThread_(full ? MAIL_DAYS : MAIL_DAYS_RECENT, function (th) {
    var ok = false, bad = false;
    th.getMessages().forEach(function (m) {
      if (done.indexOf(m.getId()) >= 0) return;
      var to = String(m.getTo() || '') + ',' + String(m.getCc() || '');
      if (to.toLowerCase().indexOf(mailTo_().toLowerCase()) < 0) return;
      if (trusted.indexOf(mailFrom_(m.getFrom())) < 0) { bad = true; return; }
      var day = mailStamp_(m.getDate());
      var files = (m.getAttachments({ includeInlineImages: false }) || []).filter(function (a) { return MAIL_KEEP.test(a.getContentType()) && a.getSize() > 2000; });
      files.forEach(function (a) {
        var name = day + ' ' + a.getName();
        if (had[name]) return;
        folder.createFile(a.copyBlob()).setName(name);
        count();
      });
      if (!files.length) {
        var text = String(m.getPlainBody() || '').trim(), title = day + ' ' + String(m.getSubject() || 'Email').slice(0, 80) + '.txt';
        if (text.length > 40 && !had[title]) { folder.createFile(title, 'Subject: ' + m.getSubject() + '\nFrom: ' + m.getFrom() + '\nDate: ' + day + '\n\n' + text, MimeType.PLAIN_TEXT); count(); }
      }
      remember(m.getId());
      ok = true;
    });
    if (ok) th.addLabel(filed); else if (bad && !mailLabelled_(th)) { th.addLabel(ignored); skipped++; }
  });
  if (first) props.setProperty(MAIL_DONE, done.join(','));
  if (full) props.setProperty(MAIL_FULL, today);
  var read = props.getProperty(DRIVE_MORE) === 'yes' ? pullDrive() : null;
  Logger.log('Mail: ' + saved + ' filed, ' + skipped + ' from an unknown sender left alone.');
  return { ok: true, filed: saved, ignored: skipped, read: read };
}

function stopMailPull() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'pullMail') ScriptApp.deleteTrigger(t);
  });
  Logger.log('Reports by email are off.');
}

function setupMailPull() {
  if (!PropertiesService.getScriptProperties().getProperty('RESULTS_FOLDER')) throw new Error('Add RESULTS_FOLDER in Project Settings > Script properties first.');
  if (!mailTo_()) throw new Error('Add MAIL_TO (the address she forwards to) in Script properties first.');
  if (!mailTrusted_().length) throw new Error('Add REMINDER_TO (her address) or MAIL_FROM in Script properties first.');
  stopMailPull(); // never two
  ScriptApp.newTrigger('pullMail').timeBased().everyMinutes(15).create();
  Logger.log('Reports by email are on: every 15 minutes, from ' + mailTrusted_().join(', ') + ' to ' + mailTo_() + '.');
}

/* ---------- entry points ---------- */

function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    if (p.secret !== appSecret()) return err('bad secret');
    if (p.action === 'ping') return json({ ok: true, time: nowUTC(), version: VERSION, actions: Object.keys(ACTIONS) });
    if (p.action === 'read') return json(p.fresh ? readCanon() : readCanonCached());
    if (p.action === 'answer') return json(readAnswer(String(p.rid || '')));
    if (p.action === 'journal') return json(readJournal(String(p.jid || '')));
    return err('unknown action');
  } catch (ex) {
    return err('server error: ' + ex.message);
  }
}

// One write at a time (two phones cannot race for the same new ID), and a
// write the app sends twice (a lost reply, then a retry) is applied once:
// the second time, the first result is returned and nothing is written.
function doPost(e) {
  var lock = null;
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.secret !== appSecret()) return err('bad secret');
    var fn = ACTIONS[body.action];
    if (!fn) return err('unknown action: ' + body.action);
    lock = LockService.getScriptLock();
    lock.waitLock(20000);
    var opId = String(body.opId || '').slice(0, 64);
    if (opId) {
      var seen = findOp(opId);
      if (seen) { seen.duplicate = true; return json(seen); }
    }
    var out = fn(body.payload || {}, body.by || 'app');
    dropCache(); // the next read sees this write
    if (opId) {
      var res = JSON.parse(out.getContent());
      if (res.ok) recordOp(opId, body.action, res);
    }
    return out;
  } catch (ex) {
    return err('server error: ' + ex.message);
  } finally {
    if (lock) try { lock.releaseLock(); } catch (ex2) { /* already released */ }
  }
}

function findOp(opId) {
  var s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('_Ops');
  if (!s || s.getLastRow() < 2) return null;
  var n = Math.min(s.getLastRow() - 1, OPS_KEEP + 500);
  var rows = s.getRange(s.getLastRow() - n + 1, 1, n, 4).getValues();
  for (var i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][0]) === opId) { try { return JSON.parse(rows[i][3]); } catch (ex) { return { ok: true }; } }
  }
  return null;
}

function recordOp(opId, action, res) {
  var s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('_Ops');
  if (!s) return; // setup() not run yet: writes still work, just without the ledger
  appendObj('_Ops', { opId: opId, ts: nowUTC(), action: action, result: JSON.stringify(res).slice(0, 1000) });
  // The ledger is the one tab that is trimmed: only its oldest rows go.
  var extra = s.getLastRow() - 1 - OPS_KEEP;
  if (extra > 200) s.deleteRows(2, extra);
}

// The full reply for one chat, by its request id.
function readJournal(jid) {
  if (!jid) return { ok: false, error: 'missing jid' };
  var rows = rowObjects('_Journal');
  for (var i = rows.length - 1; i >= 0; i--) if (rows[i].jid === jid) return { ok: true, jid: jid, text: rows[i].text, ts: rows[i].ts, by: rows[i].by };
  return { ok: false, error: 'not found' };
}

function readAnswer(rid) {
  if (!rid) return { ok: false, error: 'missing rid' };
  var chats = rowObjects('_Chats');
  for (var i = chats.length - 1; i >= 0; i--) {
    if (chats[i].rid === rid) {
      var note = rowObjects('Notes').filter(function (n) { return n.tag === 'concern' && n.text.indexOf('\nRID: ' + rid) >= 0; }).pop();
      return { ok: true, rid: rid, data: chats[i].data, note: note ? note.text : '' };
    }
  }
  // Older chats kept everything in their Notes row.
  var old = rowObjects('Notes').filter(function (n) { return n.tag === 'concern' && n.text.indexOf('\nRID: ' + rid + '\n') >= 0; }).pop();
  if (!old) return { ok: false, pending: true, error: 'not found' };
  var at = old.text.indexOf('\nDATA: ');
  return { ok: true, rid: rid, data: at >= 0 ? old.text.slice(at + 7) : '', note: at >= 0 ? old.text.slice(0, at) : old.text };
}
