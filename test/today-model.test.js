import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayRows, load, scored, trendOf, nights, todaySay, notedDays } from '../public/js/today-model.js';

const today = '2026-12-25', at = n => new Date(Date.parse(`${today}T06:00:00Z`) - n * 86400000).toISOString();
const ci = (n, tooth, abdomen, fatigue, sleep = 'ok') => ({ tsUTC: at(n), tooth, abdomen, fatigue, sleep });
const voice = (n, symptoms) => ({ tsUTC: at(n), tag: 'voice', text: `VOICE: x\nDATA: ${JSON.stringify({ day: at(n).slice(0, 10), symptoms })}` });

test('days come from check-ins, voice notes and logs, and empty days stay empty', () => {
  const r = dayRows({ checkins: [ci(3, '5', '2', '6', 'poor')], notes: [voice(1, [{ key: 'SYM_TOOTH', score: 4 }, { key: 'SYM_DIZZY', score: null }]), { tsUTC: at(2), tag: 'symptom-log', text: 'x\nDATA: {"symptom":"tooth","severity":"bad"}' }] }, today);
  assert.equal(r.length, 14); assert.equal(notedDays(r), 3);
  assert.deepEqual([r[10].tooth, r[10].tummy, r[10].tired, r[10].bad], [5, 2, 6, true]);
  assert.equal(r[12].tooth, 4); assert.equal(r[12].tired, null);
  assert.equal(scored(r[11]), null, 'a thing she named without a number is never given one');
  assert.equal(load(r[11]), 8); assert.equal(r[0].noted, false);
});
test('a quiet fortnight never claims a pattern', () => {
  const r = dayRows({ checkins: [ci(1, '9', '9', '9'), ci(9, '1', '1', '1')] }, today);
  assert.equal(trendOf(r, 'tooth').word, 'Too few days');
  assert.match(todaySay(r).s, /^2 of the last 14 days noted/);
  assert.equal(todaySay(r, { you: false }).h, 'How is Dipti today?');
  assert.equal(todaySay(dayRows(null, today)).state, 'few');
});
test('the week line follows the numbers', () => {
  const mk = f => dayRows({ checkins: Array.from({ length: 13 }, (_, i) => ci(i + 1, String(f(i + 1)), '1', '1')) }, today);
  assert.equal(todaySay(mk(n => (n > 6 ? 8 : 3))).h, 'An easier week than last week.');
  assert.equal(todaySay(mk(n => (n > 6 ? 3 : 8))).h, 'A harder week than last week.');
  assert.equal(todaySay(mk(() => 5)).h, 'About the same as last week.');
});
test('bad nights are compared only with three on each side and a real gap', () => {
  const c = (n, bad, t) => ci(n, '1', '1', String(t), bad ? 'poor' : 'good');
  const yes = dayRows({ checkins: [c(0, 1, 8), c(1, 1, 8), c(2, 1, 7), c(3, 0, 4), c(4, 0, 5), c(5, 0, 5)] }, today);
  assert.ok(nights(yes)); assert.equal(todaySay(yes).state, 'nights');
  assert.equal(nights(dayRows({ checkins: [c(0, 1, 8), c(1, 1, 8), c(3, 0, 4), c(4, 0, 5), c(5, 0, 5)] }, today)), null);
  assert.equal(nights(dayRows({ checkins: [c(0, 1, 5), c(1, 1, 5), c(2, 1, 5), c(3, 0, 5), c(4, 0, 5), c(5, 0, 5)] }, today)), null);
});
