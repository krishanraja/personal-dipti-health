import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rivers, pos, resultsSay, storyLine, everyResult, namedTest, questionFor } from '../public/js/results-model.js';
const r = (date, test, result, range) => ({ date, test, result, range });
const rows = [
  r('2026-10-05', 'GGT', '100 U/L', '5-38'), r('2026-12-05', 'GGT', '80 U/L', '5-38'),
  r('2026-10-05', 'Haemoglobin (Hb)', '11 g/dL', '12-15'), r('2026-12-05', 'Haemoglobin (Hb)', '13 g/dL', '12-15'),
  r('2026-12-05', 'Cortisol, morning', '<0.4 ug/dL', '6.6-22.6'), r('2026-12-05', 'Scan of the example part', 'Normal study, 14 cm', ''),
  r('2026-12-05', 'Mystery', '12', ''), r('2026-12-05', 'Blood pressure', '120/80', ''),
];
test('only tests with a number and a printed range sit on the river, furthest out first', () => {
  const l = rivers(rows);
  assert.deepEqual(l.map(t => t.name), ['Cortisol', 'GGT', 'Haemoglobin']);
  assert.equal(l[0].last.text, '<0.4');
  assert.deepEqual(resultsSay(l), { h: 'Look at Cortisol first.', s: 'Cortisol is your body’s own steroid. Tap a test to see more.' });
});
test('places stay on the river and on the right side of the band', () => {
  for (const [v, side] of [[38, 0], [39, 1], [4000, 1], [5, 0], [4, -1], [0, -1]]) {
    const p = pos({ value: v, range: { low: 5, high: 38 } });
    assert.ok(p >= 5 && p <= 95); assert.equal(p > 65 ? 1 : p < 35 ? -1 : 0, side, String(v));
  }
});
test('out of range is never called better', () => {
  const l = rivers(rows), by = n => l.find(t => t.name === n);
  assert.equal(storyLine(by('GGT')), 'Above the normal range, closer to normal than last time.');
  assert.equal(storyLine(by('Haemoglobin')), 'Back in the normal range.');
  for (const t of l) assert.doesNotMatch(storyLine(t), /improv|better|good/i);
  assert.match(questionFor(by('GGT')), /^My GGT test was 80 U\/L on 5 Dec\. Normal is 5 to 38\./);
});
test('written reports are kept in the full list, newest first', () => {
  const e = everyResult([...rows, r('2026-12-24', 'Example scan', 'Normal study', '')]);
  assert.equal(e[0].test, 'Example scan'); assert.equal(e.length, rows.length + 1);
});
test('a question finds the test it names', () => {
  const l = rivers(rows);
  assert.equal(namedTest(l, 'what is my GGT doing?').key, 'ggt');
  assert.equal(namedTest(l, 'is my haemoglobin okay').name, 'Haemoglobin');
  assert.equal(namedTest(l, 'why am I tired'), null);
});
