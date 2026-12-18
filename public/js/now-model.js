// One thing today (mock s1, approved by Krish 18 Dec 2026): Today shows a
// single card, the most useful thing for her to do now, and a quiet line
// saying what comes after. The order is fixed: new files in her folder, a
// run of bad days, a result that has moved away from its range, a one-tap
// question for her clues, her one step, what is due, a detail to check, and
// the check-in. "Not now" sets one aside for the day. Pure: what to show is
// worked out here; drawing and saving are in home.js.
import { dueSignals } from './clues-model.js';
import { priorities } from './record-model.js';
import { lastCheckin, localDay } from './dipti-model.js';
import { factsToday } from './facts-model.js';
import { dueItems } from './due-model.js';
import { stepState } from './pause-model.js';
import { top } from './picture-model.js';

const firstSentence = t => { const m = String(t || '').match(/^.+?[.!?](\s|$)/); return m ? m[0].trim() : String(t || '').trim(); };
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Everyday names for the results a trajectory can be about.
const RESULT_NAME = { ggt: 'liver tests', alt: 'liver tests', hba1c: 'sugar test (HbA1c)', cortisol: 'cortisol', ldl: 'cholesterol', ferritin: 'iron stores', homocysteine: 'homocysteine', vitd: 'vitamin D' };

// A result moving away from its range, told plainly, with the doctor the
// picture names and the question it would add.
export function resultThing(x) {
  if (x?.kind !== 'trajectory' || x.direction !== 'away') return null;
  const key = String(x.id).replace(/^result:/, '');
  const name = RESULT_NAME[key] || x.bears?.label || key;
  const vals = x.visual?.values || [];
  const up = vals.length > 1 ? vals[vals.length - 1] > vals[vals.length - 2] : /up/i.test(x.title);
  const when = String(x.figureLabel || '').split(', ')[1] || '';
  const doctor = (String(x.headline).match(/Mention it to (.+?)\.(\s|$)/) || [])[1] || '';
  return {
    id: `result:${key}`, kind: 'result',
    kick: 'One thing today',
    title: `Your ${name} went ${up ? 'up' : 'down'} again${when ? ` on ${when}` : ''}.`,
    sub: doctor ? `Worth showing ${doctor} soon.` : 'Worth showing your doctor soon.',
    ask: `Can we look at my ${name}? ${x.title}.`.replace(/\.\.$/, '.'),
    askWhom: doctor || 'her doctor', then: 'a result to take to your doctor',
  };
}

// Everything that could be today's one thing, in order. `skip` holds the ids
// set aside today; `extra` lets the caller put the folder card and the run
// first (they need the browser).
export function nowQueue(canon, { today = localDay(Date.now()), skip = [], lead = [] } = {}) {
  if (!canon) return [];
  const out = [...lead];
  const asked = new Set((canon.questions || []).filter(q => q.status !== 'answered').map(q => norm(q.question)));
  for (const x of top(canon, today, 5)) {
    const r = resultThing(x);
    if (r && !asked.has(norm(r.ask))) { out.push(r); break; }
  }
  for (const s of dueSignals(canon, today, 2)) out.push({ id: `signal:${s.id}`, kind: 'signal', signal: s, then: 'one quick question' });
  const pr = priorities(canon).filter(p => p.status !== 'done');
  const lead1 = pr.find(p => { const st = stepState(canon, p, today); return st?.state !== 'paused' && st?.state !== 'done'; });
  if (lead1?.nextStep) out.push({ id: `step:${lead1.id}`, kind: 'step', priority: lead1, title: firstSentence(lead1.nextStep), then: 'your one step' });
  const due = dueItems(canon, today);
  if (due.length) out.push({ id: 'due', kind: 'due', due, then: 'what is due' });
  const facts = factsToday(canon);
  if (facts.length) out.push({ id: 'facts', kind: 'facts', facts, then: `${facts.length === 1 ? 'a detail' : 'a few details'} to check` });
  const ci = lastCheckin(canon);
  if (!(ci && localDay(ci.ts) === today)) out.push({ id: 'checkin', kind: 'checkin', then: 'a 30-second check-in' });
  return out.filter(x => !skip.includes(x.id));
}

// "Then one quick question, when you like." for the thing after this one.
export const thenLine = next => (next ? `Then ${next.then}, when you like.` : '');
