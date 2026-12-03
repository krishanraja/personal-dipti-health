// My progress: her own scores over time, with every medicine change on the
// same days, and a plain before/after table for each change. She asked for
// both (Feedback, 11 Nov 2026: charts over time, and medicines against
// symptoms). Facts only: the table puts the two side by side and never says
// one caused the other. Pure; unit tested.
import { checkinRows, SCORES } from './insights-model.js';
import { noteSummary, localDay } from './dipti-model.js';

export { SCORES };
export const WINDOW = 7; // days each side of a change
const DAY = 86400000;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayText = d => { const [, m, dd] = String(d).split('-').map(Number); return m ? `${dd} ${MON[m - 1]}` : ''; };
const dayOfTs = s => { const t = Date.parse(s); return Number.isFinite(t) ? localDay(t) : ''; };
const addDays = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const round = v => Math.round(v * 10) / 10;
const mean = v => (v.length ? round(v.reduce((a, b) => a + b, 0) / v.length) : null);

// One row a day: the average of that day's check-ins, and her lowest mood.
const MOODS = ['ok', 'low', 'very-low'];
export function daySeries(canon = {}) {
  const by = new Map();
  for (const c of checkinRows(canon)) {
    const d = localDay(c.t);
    if (!by.has(d)) by.set(d, []);
    by.get(d).push(c);
  }
  return [...by.entries()].map(([day, cs]) => {
    const row = { day };
    for (const s of SCORES) row[s.key] = mean(cs.map(c => (c[s.key] === '' || c[s.key] == null ? NaN : +c[s.key])).filter(Number.isFinite));
    const moods = cs.map(c => MOODS.indexOf(c.mood)).filter(i => i >= 0);
    row.mood = moods.length ? MOODS[Math.max(...moods)] : '';
    return row;
  });
}

// A medicine named in a sentence: by its name or its generic name, on its
// first five letters ("Example xr" is found in "starting example er").
const stem = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 5);
function medIn(canon, text) {
  const t = String(text || '').toLowerCase();
  const hit = m => [m.name, m.generic].some(n => { const k = stem(n); return k.length >= 4 && new RegExp(`\\b${k}`).test(t); });
  const found = (canon.medications || []).filter(hit);
  // Two medicines that start alike ("Medicine A", "Medicine B"): only the
  // one named in full counts.
  return found.filter(m => found.filter(o => stem(o.name) === stem(m.name)).length < 2 || t.includes(String(m.name).toLowerCase()));
}
const WHAT = [
  ['restarted', /\b(restart(ed|ing)?|again|back on)\b/i],
  ['stopped', /\b(stop(ped|ping)?|came off|no longer)\b/i],
  ['started', /\b(start(ed|ing)?|began|new)\b/i],
  ['dose', /\b(increas(e|ed|ing)|reduc(e|ed|ing)|decreas(e|ed|ing)|dose|doubled|halved)\b/i],
];
const WORDS = { added: 'added to the list', started: 'started', restarted: 'restarted', stopped: 'stopped', dose: 'dose changed', timing: 'timing changed' };

// Every medicine change she or the record has noted, by day:
// the Changelog's medicine rows, and her own words in notes, check-in notes
// and steps that name a medicine on her list with a start or stop word.
export function medEvents(canon = {}) {
  const ev = [];
  const push = (day, name, what, detail = '') => { if (day && name) ev.push({ day, name, what, detail }); };
  for (const r of canon.changelog || []) {
    const day = dayOfTs(r.ts);
    if (r.tab === 'Medications') {
      const [name, field] = String(r.key).split(/\.(?=[a-z]+$)/);
      if (!field && r.old === '(none)') push(day, name, 'added');
      else if (field === 'dose') push(day, name, 'dose', `${r.old || '?'} to ${r.new || '?'}`);
      else if (field === 'timing') push(day, name, 'timing', `${r.old || '?'} to ${r.new || '?'}`);
      else if (field === 'status' && r.new === 'stopped') push(day, name, 'stopped');
      else if (field === 'status' && r.old === 'stopped') push(day, name, 'restarted');
    } else if (r.tab === 'Priorities' && /\.(nextStep|plan)$/.test(r.key)) {
      sentences(canon, r.new, day, push);
    }
  }
  // A "Done:" row repeats an older step; it is not a new change.
  for (const n of canon.notes || []) if (/^(dipti-says|fact|record|journal|symptom-log)$/.test(n.tag) && !/^DIPTI SAYS: Done:/.test(noteSummary(n))) sentences(canon, noteSummary(n), dayOfTs(n.tsUTC), push);
  for (const c of canon.checkins || []) sentences(canon, c.notes, dayOfTs(c.tsUTC), push);
  // One mention of the same change on the same day.
  const seen = new Set();
  const out = ev.filter(e => { const k = `${e.day}|${e.name.toLowerCase()}|${e.what}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const days = [...new Set(out.map(e => e.day))].sort();
  return days.map((day, i) => ({ n: i + 1, day, items: out.filter(e => e.day === day).map(e => ({ ...e, text: `${e.name} ${WORDS[e.what]}${e.detail ? ` (${e.detail})` : ''}` })) }));
}
function sentences(canon, text, day, push) {
  if (!day) return;
  for (const s of String(text || '').split(/(?<=[.!?;\n])\s*/)) {
    const meds = medIn(canon, s);
    if (!meds.length) continue;
    const what = WHAT.find(([, re]) => re.test(s));
    if (what) meds.forEach(m => push(day, m.name, what[0]));
  }
}

// For each change: the average of each score in the week before and the week
// after (the day itself left out), with how many check-ins each rests on.
export function beforeAfter(canon = {}, events = medEvents(canon)) {
  const days = daySeries(canon);
  const win = (from, to) => days.filter(r => r.day >= from && r.day <= to);
  return events.map(e => {
    const before = win(addDays(e.day, -WINDOW), addDays(e.day, -1));
    const after = win(addDays(e.day, 1), addDays(e.day, WINDOW));
    const row = { n: e.n, day: e.day, change: e.items.map(x => x.text).join('; ') };
    for (const s of SCORES) {
      const b = before.map(r => r[s.key]).filter(v => v != null), a = after.map(r => r[s.key]).filter(v => v != null);
      row[s.key] = { before: mean(b), after: mean(a), nb: b.length, na: a.length };
    }
    row.lowDays = { before: before.filter(r => r.mood && r.mood !== 'ok').length, after: after.filter(r => r.mood && r.mood !== 'ok').length, nb: before.length, na: after.length };
    return row;
  });
}

// "5.3 to 7.0" in words, or "no check-ins" for a side with none.
export function cellText(c) {
  const f = v => (v == null ? 'none' : String(v));
  if (c.before == null && c.after == null) return 'no check-ins';
  return `${f(c.before)} → ${f(c.after)}`;
}

export const NOT_CAUSE = 'These sit side by side. They do not show that a medicine caused a change: other things change too.';

// Her feedback that My progress answers, found by what she asked for. Each
// request counts once, however many times she asked.
export const ANSWERED = [
  { id: 'charts', re: /\b(chart|charts|graph|graphs|over time|progress|trend)/i, said: 'charts of your progress over time' },
  { id: 'meds', re: /\b(medicine|medicines|medication|medications|tablets?)\b[\s\S]{0,80}\b(symptoms?|pain|scores?|feel)|\b(symptoms?|pain)\b[\s\S]{0,80}\b(medicine|medicines|medication|medications)\b/i, said: 'your medicine changes beside your symptoms' },
];
export function answeredFeedback(canon = {}) {
  const rows = (canon.feedback || []).map(f => `${f.chip || ''} ${f.text || ''}`);
  return ANSWERED.filter(a => rows.some(t => a.re.test(t)));
}
