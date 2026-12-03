import test from 'node:test';
import assert from 'node:assert/strict';
import { medEvents, beforeAfter, daySeries, cellText, NOT_CAUSE } from '../public/js/progress-model.js';

const DAY = 86400000;
const at = (day, h = 14) => new Date(Date.parse(`${day}T00:00:00Z`) + h * 3600000).toISOString();
const plus = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
// Tooth pain 8 for the week before the change on 10 Nov, 4 the week after.
const checkins = [];
for (let i = -8; i <= 8; i++) checkins.push({ tsUTC: at(plus('2026-11-10', i)), tooth: String(i < 0 ? 8 : 4), abdomen: '3', fatigue: i < 0 ? '6' : '7', mood: i === 2 ? 'very-low' : 'ok' });
const canon = {
  medications: [{ name: 'Alphazol', generic: 'alphazole' }, { name: 'Betamol xr', generic: '' }, { name: 'Gammacet', generic: 'gammacetol' }],
  checkins,
  changelog: [
    { ts: at('2026-11-10', 5), tab: 'Medications', key: 'Alphazol.dose', old: '10 mg', new: '20 mg' },
    { ts: at('2026-11-10', 5), tab: 'Medications', key: 'Alphazol.checked', old: '', new: 'still right' },
    { ts: at('2026-11-14', 5), tab: 'Medications', key: 'Gammacet.status', old: 'current', new: 'stopped' },
    { ts: at('2026-11-15', 5), tab: 'Priorities', key: 'P1.nextStep', old: '', new: 'Starting betamol er today for gum pain. Check bloods in 1 month' },
  ],
  notes: [
    { tsUTC: at('2026-11-16', 5), tag: 'dipti-says', text: 'DIPTI SAYS: Done: Starting betamol er today for gum pain' },
  ],
};

test('progress: medicine changes come from the Changelog and from her own words, one marker a day', () => {
  const ev = medEvents(canon);
  assert.deepEqual(ev.map(e => [e.n, e.day, e.items.map(i => i.text)]), [
    [1, '2026-11-10', ['Alphazol dose changed (10 mg to 20 mg)']],
    [2, '2026-11-14', ['Gammacet stopped']],
    [3, '2026-11-15', ['Betamol xr started']],
  ]);
  const restart = { ...canon, checkins: [{ tsUTC: at('2026-11-20'), tooth: '3', notes: 'Started gammacet again today' }] };
  assert.ok(medEvents(restart).some(e => e.items.some(i => i.text === 'Gammacet restarted')));
});

test('progress: the before/after table is the week each side, the day itself left out, with no claim of cause', () => {
  const [row] = beforeAfter(canon);
  assert.equal(row.day, '2026-11-10');
  assert.deepEqual(row.tooth, { before: 8, after: 4, nb: 7, na: 7 });
  assert.deepEqual(row.fatigue, { before: 6, after: 7, nb: 7, na: 7 });
  assert.deepEqual(row.lowDays, { before: 0, after: 1, nb: 7, na: 7 });
  assert.equal(cellText(row.tooth), '8 → 4');
  assert.equal(cellText({ before: null, after: null }), 'no check-ins');
  assert.equal(cellText({ before: 5, after: null }), '5 → none');
  assert.doesNotMatch(NOT_CAUSE, /because|helped|worked/i);
  assert.equal(daySeries(canon).length, 17);
});

test('progress: her two requests are marked answered by what she asked, once each', async () => {
  const { answeredFeedback } = await import('../public/js/progress-model.js');
  const c = { feedback: [
    { chip: "Something's missing", text: 'I would like a chart of my progress over time' },
    { chip: "Something's missing", text: 'A table of medicines changing over time against symptoms' },
    { chip: "Something's missing", text: 'Graphs please' },
    { chip: 'I like this', text: 'The check-in is quick' },
  ] };
  assert.deepEqual(answeredFeedback(c).map(a => a.id), ['charts', 'meds']);
  assert.deepEqual(answeredFeedback({ feedback: [{ chip: 'I like this', text: 'Lovely' }] }), []);
  assert.deepEqual(answeredFeedback({}), []);
});
