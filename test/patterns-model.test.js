import test from 'node:test';
import assert from 'node:assert/strict';
import { badRun, sharedRun, shareText, datesText } from '../public/js/patterns-model.js';

// Invented check-ins in the shape of a real run: 13, 16 and 23 Nov, India
// evenings, mood very low each time.
const ci = (ts, o = {}) => ({ tsUTC: ts, by: 'Dipti', tooth: '5', abdomen: '4', fatigue: '6', sleep: 'ok', bowels: 'normal', mood: 'ok', ...o });
const run = [
  ci('2026-11-10T14:00:00Z'), ci('2026-11-11T14:00:00Z'),
  ci('2026-11-13T14:00:00Z', { mood: 'very-low' }), ci('2026-11-16T14:00:00Z', { mood: 'very-low' }), ci('2026-11-23T14:00:00Z', { mood: 'very-low' }),
];
const canon = { priorities: [{ id: 'P1', title: 'Example tooth pain', status: 'now', askWhom: 'Dr Example (dentist)' }], checkins: run };

test('bad run: three very low check-ins in a row name the pattern and one thing to do today', () => {
  const r = badRun(canon, new Date('2026-11-24T05:00:00Z'));
  assert.equal(r.kind, 'mood');
  assert.equal(r.pattern, 'You said you felt very low at your last 3 check-ins (13, 16 and 23 Nov).');
  assert.match(r.todo, /^Today, /);
  assert.match(r.safety, /112/);
  assert.equal(r.last, '2026-11-23T14:00:00Z');
});

test('bad run: one bad day, or two, is not a pattern; an old run is not shown', () => {
  const one = { ...canon, checkins: [...run.slice(0, 4).map(c => ({ ...c, mood: 'ok' })), run[4]] };
  assert.equal(badRun(one, new Date('2026-11-24T05:00:00Z')), null);
  const two = { ...canon, checkins: [run[0], run[1], ci('2026-11-12T14:00:00Z'), run[3], run[4]] };
  assert.equal(badRun(two, new Date('2026-11-24T05:00:00Z')), null);
  assert.equal(badRun(canon, new Date('2026-12-02T05:00:00Z')), null); // nine days on
  // A better day breaks the run.
  const broke = { ...canon, checkins: [...run, ci('2026-11-24T14:00:00Z', { mood: 'ok' })] };
  assert.equal(badRun(broke, new Date('2026-11-25T05:00:00Z')), null);
});

test('bad run: one pain at 8 or more three times running, naming who looks after it', () => {
  const c = { ...canon, checkins: [ci('2026-11-25T14:00:00Z', { tooth: '10' }), ci('2026-11-26T14:00:00Z', { tooth: '8' }), ci('2026-11-28T14:00:00Z', { tooth: '9' })] };
  const r = badRun(c, new Date('2026-11-29T05:00:00Z'));
  assert.equal(r.kind, 'pain');
  assert.equal(r.pattern, 'Your tooth pain was 10, 8, 9 out of 10 at your last 3 check-ins (25, 26 and 28 Nov).');
  assert.match(r.todo, /call Dr Example \(dentist\)/);
  const notQuite = { ...c, checkins: [c.checkins[0], ci('2026-11-26T14:00:00Z', { tooth: '7' }), c.checkins[2]] };
  assert.equal(badRun(notQuite, new Date('2026-11-29T05:00:00Z')), null);
});

test('bad run: tiredness said to be worse twice in four weeks, unless it has eased since', () => {
  const worse = ts => ({ tsUTC: ts, by: 'Dipti', tag: 'dipti-says', text: 'Example tiredness: worse than before (fact check)' });
  const c = { priorities: [{ id: 'P3', title: 'Example tiredness', status: 'now' }], checkins: [], notes: [worse('2026-11-12T09:00:00Z'), worse('2026-11-23T09:00:00Z')] };
  const r = badRun(c, new Date('2026-11-24T05:00:00Z'));
  assert.equal(r.kind, 'tired');
  assert.match(r.pattern, /twice/);
  assert.equal(badRun({ ...c, notes: c.notes.slice(1) }, new Date('2026-11-24T05:00:00Z')), null);
  const eased = { ...c, priorities: [{ ...c.priorities[0], status: 'better', updated: '2026-11-23' }] };
  assert.equal(badRun(eased, new Date('2026-11-24T05:00:00Z')), null);
});

test('let Krish know: the shared note marks this run as shared; the text holds only the pattern', () => {
  const r = badRun(canon, new Date('2026-11-24T05:00:00Z'));
  assert.equal(sharedRun(canon, r), false);
  const shared = { ...canon, notes: [{ tsUTC: '2026-11-24T06:00:00Z', tag: 'shared-with-krish', text: `SHARED WITH KRISH: ${r.title}\nDATA: ${JSON.stringify({ last: r.last })}` }] };
  assert.equal(sharedRun(shared, r), true);
  assert.equal(shareText(r), `Dipti tapped "Let Krish know" in Holistic.\n\n${r.pattern}\n${r.todo}`);
  assert.equal(datesText([Date.parse('2026-11-28T14:00:00Z'), Date.parse('2026-12-03T14:00:00Z')]), '28 Nov and 3 Dec');
});
