// Runs the real apps-script/Code.gs in Node against an in-memory spreadsheet,
// so local runs and simulations exercise the deployed sheet logic, column by
// column, instead of a hand-written imitation of it.
//
// Sheets quirks reproduced on write (appendRow / setValue):
//   "500" -> 500, "2026-10-12" -> Date, "2026-10-12 08:30" -> Date,
//   "14:30" -> a time (a Date on 30 Dec 1899).
// Dates are made on the Sheet's clock, as Google does. Her Sheet is on Los
// Angeles time (seen 8 Nov 2026) while the app thinks in India time, so the
// emulator uses Los Angeles too.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

export const SHEET_TZ = 'America/Los_Angeles';
const parts = (t, tz) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
// The instant at which the Sheet's clock reads y-mo-d h:mi.
function onSheetClock(y, mo, d, h = 0, mi = 0) {
  const want = Date.UTC(y, mo, d, h, mi);
  let t = want;
  for (let i = 0; i < 3; i++) { const p = parts(t, SHEET_TZ); t += want - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second); }
  return new Date(t);
}

// Mimic what Google Sheets does to a typed-in value.
export function coerce(v) {
  if (typeof v !== 'string') return v;
  if (/^-?\d+(\.\d+)?$/.test(v) && !/^0\d/.test(v)) return Number(v);
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return onSheetClock(+m[1], +m[2] - 1, +m[3]);
  m = v.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/);
  if (m) return onSheetClock(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  m = v.match(/^(\d{1,2}):(\d{2})$/);
  if (m && +m[1] < 24) return onSheetClock(1899, 11, 30, +m[1], +m[2]);
  return v;
}

class Range {
  constructor(sheet, r, c, nr = 1, nc = 1) { Object.assign(this, { sheet, r, c, nr, nc }); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = this.sheet.rows[this.r - 1 + i] || [];
      out.push(Array.from({ length: this.nc }, (_, j) => row[this.c - 1 + j] ?? ''));
    }
    return out;
  }
  getValue() { return this.getValues()[0][0]; }
  setValue(v) {
    const row = this.sheet.rows[this.r - 1] || (this.sheet.rows[this.r - 1] = []);
    row[this.c - 1] = coerce(v);
    this.sheet.width = Math.max(this.sheet.width, this.c);
    return this;
  }
}

class Sheet {
  constructor(name, headers) { this.name = name; this.rows = headers ? [headers.slice()] : []; this.width = headers ? headers.length : 0; }
  getLastRow() { return this.rows.length; }
  setFrozenRows() { return this; }
  deleteRows(start, n) { this.rows.splice(start - 1, n); return this; }
  getLastColumn() { return this.width; }
  getRange(r, c, nr, nc) { return new Range(this, r, c, nr, nc); }
  getDataRange() { return new Range(this, 1, 1, this.rows.length, this.width); }
  appendRow(values) { this.rows.push(values.map(coerce)); this.width = Math.max(this.width, values.length); return this; }
}

export function createSheetApi({ secret = 'mock', seed = null, oldHeaders = null, drive = {}, fetch = null, gmail = [], clock = null } = {}) {
  // clock: () => milliseconds. Code.gs then reads the time from it, and a Gmail
  // search honours newer_than. Without it, the real time is used and newer_than is not.
  const Now = clock ? class extends Date { constructor(...a) { if (a.length) super(...a); else super(clock()); } static now() { return clock(); } } : Date;
  let threadsOpened = 0;
  const recent = (t, q) => { const d = clock && q.match(/newer_than:(\d+)d/); return !d || t.messages.some(m => clock() - new Date(m.date || '2026-12-19T09:00:00Z') < d[1] * 864e5); };
  const tabs = {}, props = { APP_SECRET: secret }, logs = [], locks = { released: 0 }, mail = [], triggers = [], cache = new Map();
  // Drive in memory: drive = { folderId: [{ id, name, mime, text, updated }] }.
  // A file's text stands in for what Drive reads from it (OCR included);
  // text: null makes reading it fail.
  const fetches = [], copies = [];
  const fileObj = f => ({ getId: () => f.id, getName: () => f.name, getMimeType: () => f.mime || 'application/pdf', getLastUpdated: () => new Date(f.updated || '2026-12-17T10:00:00Z'), isTrashed: () => !!f.trashed, getBlob: () => ({ getDataAsString: () => f.text }) });
  const allFiles = () => Object.values(drive).flat();
  const docText = id => { const f = allFiles().find(x => x.id === id) || copies.find(x => x.id === id); if (!f || f.text == null) throw new Error('cannot open ' + id); return f.text; };
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => tabs[n] || null, insertSheet: n => (tabs[n] = new Sheet(n, null)), getUrl: () => 'https://docs.google.com/spreadsheets/d/mock-sheet/edit', getSpreadsheetTimeZone: () => SHEET_TZ }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    Logger: { log: m => logs.push(String(m)) },
    // Writes are serial in the emulator; the lock only has to exist.
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock() { return true; }, releaseLock() { locks.released++; } }) },
    // The script cache, in memory (expiry is not modelled).
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, getAll: ks => Object.fromEntries(ks.filter(k => cache.has(k)).map(k => [k, cache.get(k)])), put: (k, v) => { cache.set(k, v); }, putAll: o => { for (const [k, v] of Object.entries(o)) cache.set(k, v); }, remove: k => { cache.delete(k); } }) },
    MailApp: { sendEmail: o => { mail.push(o); } },
    MimeType: { GOOGLE_DOCS: 'application/vnd.google-apps.document', PLAIN_TEXT: 'text/plain' },
    DriveApp: { getFolderById: id => {
      const list = (drive[id] || []).map(fileObj); let i = 0;
      const add = f => { (drive[id] ||= []).push(f); const o = fileObj(f); o.setName = n => { f.name = n; }; return o; };
      return {
        getFiles: () => ({ hasNext: () => i < list.length, next: () => list[i++] }),
        createFile: (a, text, mime) => typeof a === 'string'
          ? add({ id: 'mail-' + (allFiles().length + 1), name: a, mime: mime || 'text/plain', text, updated: '2026-12-19T10:00:00Z' })
          : add({ id: 'mail-' + (allFiles().length + 1), name: a.name, mime: a.type, text: a.text, updated: '2026-12-19T10:00:00Z' }),
      };
    } },
    // A message's id is its own `id`, or its place in the inbox.
    // Gmail in memory: gmail = [{ labels: [], messages: [{ from, to, date, subject, body, attachments: [{ name, type, size, text }] }] }].
    GmailApp: {
      // As in Gmail, one call returns `max` conversations from `start`, never the rest.
      search: (q, start, max) => gmail.filter(t => !(t.labels || []).some(l => q.includes('-label:' + l.replace('/', '-')))).filter(t => recent(t, q)).slice(start, start + max).map(t => ({
        getLabels: () => (t.labels || []).map(name => ({ getName: () => name })),
        getMessages: () => (threadsOpened++, t.messages).map((m, i) => ({ getId: () => m.id || `m${gmail.indexOf(t)}-${i}`, getTo: () => m.to, getCc: () => '', getFrom: () => m.from, getDate: () => new Date(m.date || '2026-12-19T09:00:00Z'), getSubject: () => m.subject || '', getPlainBody: () => m.body || '',
          getAttachments: () => (m.attachments || []).map(a => ({ getContentType: () => a.type, getSize: () => a.size ?? 5000, getName: () => a.name, copyBlob: () => ({ name: a.name, type: a.type, text: a.text }) })) })),
        addLabel: l => { if (!(t.labels ||= []).includes(l.name)) t.labels.push(l.name); },
      })),
      getUserLabelByName: n => null,
      createLabel: n => ({ name: n }),
    },
    DocumentApp: { openById: id => ({ getBody: () => ({ getText: () => docText(id) }) }) },
    Drive: { Files: {
      copy: (meta, id) => { const f = allFiles().find(x => x.id === id); if (!f || f.text == null) throw new Error('Drive could not convert ' + id); const c = { id: 'copy-' + id, text: f.text }; copies.push(c); return { id: c.id }; },
      remove: id => { const i = copies.findIndex(c => c.id === id); if (i >= 0) copies.splice(i, 1); },
    } },
    UrlFetchApp: { fetch: (url, o) => { const req = { url, ...o, body: JSON.parse(o.payload) }; fetches.push(req); const r = fetch ? fetch(req) : { ok: true, source: 'ai' }; if (r instanceof Error) throw r; return { getContentText: () => JSON.stringify(r) }; } },
    ScriptApp: {
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: t => { triggers.splice(triggers.indexOf(t), 1); },
      WeekDay: { MONDAY: 'MONDAY' },
      newTrigger: fn => { const t = { fn, getHandlerFunction: () => fn }; const b = { timeBased: () => b, everyDays: n => { t.days = n; return b; }, everyMinutes: n => { t.minutes = n; return b; }, onWeekDay: d => { t.weekDay = d; return b; }, atHour: h => { t.hour = h; return b; }, inTimezone: z => { t.tz = z; return b; }, create: () => { triggers.push(t); return t; } }; return b; },
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: text => ({ text, setMimeType() { return this; }, getContent() { return this.text; } }),
    },
    Utilities: {
      // Supports the patterns Code.gs uses: yyyy, MM, dd, HH, mm.
      formatDate: (d, tz, pattern = 'yyyy-MM-dd HH:mm') => {
        const p = parts(d.getTime(), tz);
        return pattern.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute);
      },
      getUuid: () => crypto.randomUUID(),
    },
    JSON, Date: Now, String, Number, Math, parseInt, Error,
  };
  const code = fs.readFileSync(path.join(root, 'apps-script', 'Code.gs'), 'utf8').replace("'__APP_SECRET__'", JSON.stringify(secret));
  vm.createContext(ctx);
  vm.runInContext(code, ctx, { filename: 'Code.gs' });
  // The tabs and headers come from Code.gs itself, the same list setup() uses.
  // oldHeaders {Tab: [headers]} stands in for a Sheet made by an older Code.gs.
  for (const [name, t] of Object.entries(vm.runInContext('TABS', ctx))) tabs[name] = new Sheet(name, oldHeaders?.[name] || t.cols.map(c => c[0]));
  if (oldHeaders) for (const name of Object.keys(oldHeaders)) if (!oldHeaders[name]) delete tabs[name];

  if (seed) seedTabs(tabs, seed, vm.runInContext('TABS', ctx));

  return {
    get threadsOpened() { return threadsOpened; },
    tabs, logs, locks, mail, triggers, props, fetches, copies,
    setup: () => ctx.setup(),
    run: name => ctx[name](),
    // Call one function in Code.gs with arguments; the answer comes back as plain JSON.
    call: (name, ...args) => JSON.parse(JSON.stringify(ctx[name](...JSON.parse(JSON.stringify(args))))),
    get: params => JSON.parse(ctx.doGet({ parameter: params }).getContent()),
    post: body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).getContent()),
  };
}

// Load a canon-shaped object into the tabs (used for invented seed data).
// canon key -> tab; each row is written in the tab's own column order.
export const CANON_TABS = {
  priorities: 'Priorities', appointments: 'Appointments', conditions: 'Conditions', medications: 'Medications', testResults: 'TestResults',
  checkins: 'CheckIns', questions: 'Questions', gaps: 'KnowledgeGaps', clinicians: 'Clinicians',
  evidence: 'Evidence', sources: 'Sources', notes: 'Notes', changelog: 'Changelog', feedback: 'Feedback',
};
function seedTabs(tabs, c, TABS) {
  const put = (tab, rows) => rows.forEach(r => tabs[tab].appendRow(r.map(v => v ?? '')));
  put('Meta', Object.entries(c.meta || {}));
  put('Profile', Object.entries(c.profile || {}).map(([k, v]) => [k, v, 'seed', '', 'yes']));
  for (const [key, tab] of Object.entries(CANON_TABS)) {
    const keys = TABS[tab].cols.map(x => x[1]);
    put(tab, (c[key] || []).map(x => keys.map(k => x[k])));
  }
}
