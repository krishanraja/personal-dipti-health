// A run of bad days, named back to her. When her last three check-ins in a
// row were very low in mood, or one pain stayed at 8 or more three times
// running, or she has twice said her tiredness is worse, Today shows one calm
// card: what the pattern is (her own numbers, no guesses about why) and one
// thing to do today. A tap on "Let Krish know" is the only way anything about
// it leaves the app (Ruling, Krish, 2026-12-03). Pure; unit tested.
import { checkinRows } from './insights-model.js';
import { noteSummary, noteData, localDay } from './dipti-model.js';

const DAY = 86400000;
export const RUN = 3; // check-ins in a row
export const HIGH = 8; // pain this high or more
export const SHARED = 'shared-with-krish';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = t => { const [, m, d] = localDay(t).split('-').map(Number); return `${d} ${MON[m - 1]}`; };
// "13, 16 and 23 Nov" or "28 Nov and 3 Dec".
export function datesText(ts) {
  const parts = ts.map(short);
  const sameMonth = parts.every(p => p.split(' ')[1] === parts[0].split(' ')[1]);
  const list = sameMonth ? [...parts.slice(0, -1).map(p => p.split(' ')[0]), parts[parts.length - 1]] : parts;
  return list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

const PAIN = [
  { key: 'tooth', what: 'tooth pain', re: /\b(tooth|teeth|dental|gum|jaw)/i, who: 'your dentist' },
  { key: 'abdomen', what: 'tummy pain', re: /(tummy|abdom|stomach|liver|\bgut\b|bowel)/i, who: 'your doctor' },
];
const TIRED = /(tired|fatigue|energy|exhaust|drained)/i;
const whoFor = (canon, re, fallback) => {
  const p = (canon.priorities || []).find(x => x.status !== 'done' && re.test(`${x.title} ${x.why || ''}`));
  const who = String(p?.askWhom || '').trim();
  return { p, who: who || fallback };
};

// The pattern now, or null. now: a Date. The run must be recent: its last
// check-in within the past week.
export function badRun(canon = {}, now = new Date()) {
  const t = now.getTime();
  const rows = checkinRows(canon).filter(c => c.t <= t);
  const last3 = rows.slice(-RUN);
  const recent = last3.length === RUN && t - last3[RUN - 1].t <= 7 * DAY;
  const ts = last3.map(c => c.t);
  if (recent && last3.every(c => c.mood === 'very-low')) {
    return {
      kind: 'mood', key: 'mood', last: last3[RUN - 1].tsUTC,
      title: 'A run of very low days',
      pattern: `You said you felt very low at your last ${RUN} check-ins (${datesText(ts)}).`,
      todo: 'Today, tell one person you trust how you have been feeling. Your doctor can help with this too.',
      safety: 'If you ever feel you might harm yourself, call 112, or Tele-MANAS on 14416 (free, any time, in India). In the UK, Samaritans on 116 123.',
    };
  }
  for (const s of PAIN) {
    if (!recent || !last3.every(c => c[s.key] !== '' && +c[s.key] >= HIGH)) continue;
    const { who } = whoFor(canon, s.re, s.who);
    return {
      kind: 'pain', key: s.key, last: last3[RUN - 1].tsUTC,
      title: `Your ${s.what} has stayed high`,
      pattern: `Your ${s.what} was ${last3.map(c => +c[s.key]).join(', ')} out of 10 at your last ${RUN} check-ins (${datesText(ts)}).`,
      todo: `Today, call ${who} and tell them these numbers. Pain this high for this long is worth a word the same day.`,
    };
  }
  // Tiredness: her own "worse than before" answers in the last four weeks,
  // the latest within two, with nothing since saying it eased.
  const worse = (canon.notes || []).filter(n => n.tag === 'dipti-says' && /worse than before/i.test(noteSummary(n)) && TIRED.test(noteSummary(n).split(':')[0]))
    .map(n => ({ n, t: Date.parse(n.tsUTC) })).filter(x => Number.isFinite(x.t) && x.t <= t && t - x.t <= 28 * DAY).sort((a, b) => a.t - b.t);
  if (worse.length >= 2 && t - worse[worse.length - 1].t <= 14 * DAY) {
    const { p, who } = whoFor(canon, TIRED, 'your doctor');
    const eased = p && /^(better|done)$/.test(p.status) && String(p.updated || '') >= localDay(worse[worse.length - 1].t);
    if (!eased) {
      const days = worse.slice(-3).map(x => x.t);
      return {
        kind: 'tired', key: 'fatigue', last: worse[worse.length - 1].n.tsUTC,
        title: 'Your tiredness is getting worse',
        pattern: `You have said ${worse.length === 2 ? 'twice' : `${worse.length} times`} that your tiredness is worse than before (${datesText(days)}).`,
        todo: `Today, mention it to ${who}. Writing down when it is worst gives them the detail.`,
      };
    }
  }
  return null;
}

// Has she already let Krish know about this run? Her tap writes a Notes row
// (only once the email has gone), keyed by the run's last check-in.
export function sharedRun(canon = {}, run) {
  if (!run) return false;
  return (canon.notes || []).some(n => n.tag === SHARED && noteData(n)?.last === run.last);
}

// What "Let Krish know" sends: the pattern and the one thing, nothing else.
export function shareText(run, who = 'Dipti') {
  return `${who} tapped "Let Krish know" in Holistic.\n\n${run.pattern}\n${run.todo}`;
}
