// Today's picture (five tabs, approved by Krish 25 Dec 2026): her last 14 days
// as numbers she gave, and the one line they support. Days come from check-ins,
// voice notes and symptom logs. A thing she named without a number makes that
// day's bar longer but is never printed as a number, and averages use only the
// numbers she gave. Nothing is called a pattern until there are enough days.
// Pure; browser and tests.
import { localDay, noteData } from './dipti-model.js';

const DAY = 86400000;
export const DAYS = 14;
export const ENOUGH = 7;   // noted days before a headline compares anything
const MOVE = .7;           // points out of 10 before "easier" or "harder"
const num = v => (v === '' || v == null || isNaN(+v) ? null : Math.max(0, Math.min(10, +v)));
export const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
export const one = n => String(Math.round(n * 10) / 10);

const VOICE = { SYM_TOOTH: 'tooth', SYM_RUQ: 'tummy', SYM_FATIGUE: 'tired' };
const LOG = { tooth: 'tooth', abdomen: 'tummy', tired: 'tired' };
const LOUD = { mild: 3, moderate: 5, bad: 8 };

// [{ day, noted, tooth, tummy, tired, bad, loud }], oldest first. `bad` is the
// night: true, false, or null when she did not say.
export function dayRows(canon, today = localDay(Date.now()), n = DAYS) {
  const start = Date.parse(`${today}T12:00:00Z`) - (n - 1) * DAY;
  const rows = Array.from({ length: n }, (_, i) => ({ day: localDay(start + i * DAY), noted: false, tooth: null, tummy: null, tired: null, bad: null, loud: 0 }));
  const at = new Map(rows.map(r => [r.day, r]));
  const louder = (r, v) => { r.loud = Math.max(r.loud, v); };
  for (const c of canon?.checkins || []) {
    const r = at.get(localDay(c.tsUTC));
    if (!r) continue;
    r.noted = true;
    for (const [k, f] of [['tooth', 'tooth'], ['tummy', 'abdomen'], ['tired', 'fatigue']]) { const v = num(c[f]); if (v != null) r[k] = v; }
    if (/poor|bad/i.test(c.sleep || '')) r.bad = true; else if (c.sleep) r.bad = r.bad || false;
  }
  for (const x of canon?.notes || []) {
    if (!['voice', 'symptom-log', 'signal'].includes(x.tag)) continue;
    const d = noteData(x);
    const r = d && at.get(d.day || localDay(x.tsUTC));
    if (!r) continue;
    r.noted = true;
    if (x.tag === 'voice') for (const s of d.symptoms || []) {
      const v = num(s.score);
      if (s.key === 'SYM_INSOM') r.bad = true;
      if (VOICE[s.key] && v != null) r[VOICE[s.key]] = v; else louder(r, v ?? 5);
    }
    if (x.tag === 'symptom-log') {
      if (d.symptom === 'sleep') r.bad = true;
      louder(r, LOUD[d.severity] || 5);
    }
  }
  return rows;
}

export const scored = r => { const v = [r.tooth, r.tummy, r.tired].filter(x => x != null); return v.length ? Math.max(...v) : null; };
export const load = r => Math.max(scored(r) ?? 0, r.loud);
export const notedDays = rows => rows.filter(r => r.noted).length;

// How one thing moved between the two halves of the window.
export function trendOf(rows, key) {
  const h = rows.length >> 1, pick = a => a.map(r => (key ? r[key] : scored(r))).filter(v => v != null);
  const a = pick(rows.slice(0, h)), b = pick(rows.slice(h));
  if (a.length < 3 || b.length < 3) return { word: 'Too few days', from: mean(a), to: mean(b), known: false };
  const m = mean(b) - mean(a);
  return { word: m <= -MOVE ? 'Better' : m >= MOVE ? 'Worse' : 'About the same', from: mean(a), to: mean(b), known: true };
}

// Tiredness after a bad night beside tiredness after the other nights.
export function nights(rows) {
  const t = rows.filter(r => r.tired != null && r.bad != null);
  const bad = t.filter(r => r.bad).map(r => r.tired), good = t.filter(r => !r.bad).map(r => r.tired);
  if (bad.length < 3 || good.length < 3) return null;
  const x = { bad: mean(bad), good: mean(good), n: t.length };
  return x.bad - x.good >= 1 ? x : null;
}

// The one line Today opens with.
export function todaySay(rows, { you = true, name = 'Dipti' } = {}) {
  const n = notedDays(rows), now = rows[rows.length - 1];
  const nt = nights(rows);
  if (now.noted && nt) return { state: 'nights', h: 'You are more tired after a bad night.', s: 'Orange bars are the days after a bad night.', nights: nt };
  if (n < ENOUGH) {
    const s = n ? `${n} of the last ${rows.length} days noted. A few more days will show how you are doing.` : 'Tell me about your day and it shows here as a bar.';
    return now.noted ? { state: 'in', h: 'Today is saved.', s } : { state: 'few', h: you ? 'How is today?' : `How is ${name} today?`, s };
  }
  if (now.noted) return { state: 'in', h: 'Today is saved.', s: 'Each bar is one day. A shorter bar is a better day.' };
  const t = trendOf(rows);
  const h = !t.known ? (you ? 'How is today?' : `How is ${name} today?`) : t.word === 'Better' ? 'An easier week than last week.' : t.word === 'Worse' ? 'A harder week than last week.' : 'About the same as last week.';
  return { state: 'week', h, s: 'Each bar is one day. A shorter bar is a better day.' };
}
