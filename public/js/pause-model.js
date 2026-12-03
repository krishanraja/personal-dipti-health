// "Not now": a step she has chosen to set aside, with her reason if she gave
// one, and when to bring it back. Each choice is a Notes row in her own words
// (tag step-paused / step-resumed), so it needs no new Sheet column and her
// doctors, Ellie and the Sheet all see it. Pure; unit tested.
import { noteText, noteData } from './dipti-model.js';

export const PAUSE = 'step-paused';
export const RESUME = 'step-resumed';
export const REASONS = ['Not ready yet', 'Trying something else first', 'Time or cost', 'Want to talk it over first'];
export const WHEN = [['week', 'In a week'], ['month', 'In a month'], ['ask', 'Only when I ask']];

const iso = d => d.toISOString().slice(0, 10);
export function untilFor(when, today) {
  if (when === 'ask') return '';
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + (when === 'month' ? 30 : 7));
  return iso(d);
}

// The Notes row for setting a step aside, and for bringing it back.
export function pauseNote(p, { reason = '', until = '' } = {}) {
  const r = String(reason || '').trim();
  return noteText(`SET ASIDE: ${p.nextStep}${r ? `. Why: ${r}` : ''}`, { pid: p.id, step: p.nextStep, until, reason: r });
}
export const resumeNote = p => noteText(`BACK ON: ${p.nextStep}`, { pid: p.id, step: p.nextStep });

// Is this priority's step set aside today? The latest choice for it wins
// (stepState below). A pause covers the step as it was worded: if the step is
// changed, the new one is not set aside. Returns {until, reason} or null.
export function pauseOf(canon, p, today) {
  const s = stepState(canon, p, today);
  return s?.state === 'paused' ? { until: s.until, reason: s.reason } : null;
}

// "Until 17 Nov", or "Until you ask".
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function pauseLine(pz) {
  if (!pz) return '';
  if (!pz.until) return 'Set aside until you bring it back';
  const [, m, d] = pz.until.split('-').map(Number);
  return `Set aside until ${d} ${MON[m - 1]}`;
}

// "Done it": the Notes row it writes. It names the priority and the step, so
// the step stays done even if the box is closed without saying what is next.
export const DONE_PREFIX = 'DIPTI SAYS: Done: ';
export const doneNote = p => noteText(`${DONE_PREFIX}${p.nextStep}`, { pid: p.id, step: p.nextStep, done: true });

// Where one priority's step stands: 'done', 'paused' (with until and reason)
// or null (open). The latest of her choices for this step wins. Older "Done"
// rows carry no DATA; they are matched by the step's wording. A "Not now" and
// a "Done" for the same step within a minute of each other count as done:
// both taps were her saying it is off her plate today (seen 23 Nov 2026).
export const SAME_MINUTE = 60000;
export function stepState(canon, p, today) {
  if (!p?.id || !p.nextStep) return null;
  const step = String(p.nextStep).trim();
  const ev = [];
  for (const n of canon?.notes || []) {
    const t = Date.parse(n.tsUTC);
    if (!Number.isFinite(t)) continue;
    if (n.tag === PAUSE || n.tag === RESUME) {
      const d = noteData(n);
      if (d && d.pid === p.id && String(d.step).trim() === step) ev.push({ t, kind: n.tag === PAUSE ? 'paused' : 'open', d });
    } else if (n.tag === 'dipti-says' && String(n.text || '').startsWith(DONE_PREFIX)) {
      const d = noteData(n);
      const said = (d?.step ?? String(n.text).split('\nDATA: ')[0].slice(DONE_PREFIX.length)).trim();
      if (said === step && (!d?.pid || d.pid === p.id)) ev.push({ t, kind: 'done', d: d || {} });
    }
  }
  if (!ev.length) return null;
  ev.sort((a, b) => a.t - b.t);
  const last = ev[ev.length - 1];
  if (last.kind === 'paused' && ev.some(e => e.kind === 'done' && last.t - e.t <= SAME_MINUTE)) return { state: 'done' };
  if (last.kind === 'done') return { state: 'done' };
  if (last.kind === 'open') return null;
  if (last.d.until && last.d.until <= today) return null; // its time has come
  return { state: 'paused', until: last.d.until || '', reason: last.d.reason || '' };
}
