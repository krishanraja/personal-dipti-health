// The Map (public/js/map-model.js): columns are the clue rows in her Sheet,
// a dot only where a clue row names the thing, stopped medicines never
// appear, and every sentence is a Plain sentence from her Sheet. Invented
// records only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { feltDays, feelings, tablets, focusMap, standout, rowStory, rowLabel } from '../public/js/map-model.js';
import { fixture } from '../scripts/fixture.mjs';

const today = '2026-12-18';
const ev = (id, kind, entities, plain = '', askPlain = '', severity = 'high') => ({ id, kind, entities, plain, askPlain, severity, title: id });
const base = () => ({
  conditions: [{ name: 'Example low hormone', key: 'COND_LOW', aliases: 'Low hormone', status: 'watching' }],
  medications: [
    { name: 'Alpha', status: 'current', purpose: 'Sleep / mood' },
    { name: 'Beta XR', status: 'current', purpose: 'Nerves' },
    { name: 'Gamma', status: 'check', purpose: 'Pain' },
    { name: 'Delta', status: 'stopped', purpose: 'Old' },
  ],
  evidence: [
    ev('MED_A', 'medication', 'MED_A', 'Alpha'), ev('MED_B', 'medication', 'MED_B', 'Beta'),
    ev('MED_G', 'medication', 'MED_G', 'Gamma'), ev('MED_D', 'name', 'MED_D', 'Delta (stopped)'),
    ev('LAB_NA', 'lab', 'LAB_NA', 'Sodium (blood salt)'), ev('LAB_LOW', 'lab', 'LAB_LOW', 'Hormone'),
    ev('MAP_SYM_T', 'symptom_attribution', 'SYM_T', 'Tiredness'), ev('MAP_SYM_F', 'symptom_attribution', 'SYM_F', 'Brain fog'),
    ev('IX1', 'interaction', 'MED_B MED_A LAB_LOW COND_LOW SYM_T', 'Beta changes how Alpha works (invented).', 'Could Beta change my Alpha dose?'),
    ev('IX2', 'interaction', 'MED_B MED_G LAB_NA SYM_T', 'Beta and Gamma can lower salt (invented).', 'Can my salt be checked?'),
    ev('HY1', 'hypothesis', 'HYP_ADRENAL COND_LOW LAB_LOW MED_A MED_B SYM_T', 'Invented hormone clue.', 'Could it be the hormone?'),
    ev('HY2', 'hypothesis', 'HYP_SODIUM LAB_NA MED_B MED_G MED_D SYM_T SYM_F', 'Invented salt clue.', 'Can I have a salt test?'),
  ],
  notes: [], checkins: [], questions: [],
});

test('a result named with everyday words in brackets uses them', () => {
  assert.equal(rowLabel(base(), 'LAB_NA'), 'Blood salt');
  assert.equal(rowLabel(base(), 'MED_D'), 'Delta');
  assert.equal(rowLabel(base(), 'SYM_NOPE'), null);
});

test('the matrix: clues as columns, dots only where a clue row names the thing', () => {
  const m = focusMap(base(), 'SYM_T', { today });
  assert.deepEqual(m.clues.map(c => c.short), ['Steroid', 'Salt']);
  const rows = Object.fromEntries(m.groups.flatMap(g => g.rows).map(r => [r.label, r.cols]));
  assert.deepEqual(rows.Beta, [true, true]);
  assert.deepEqual(rows.Alpha, [true, false]);
  assert.deepEqual(rows.Gamma, [false, true]);
  assert.deepEqual(rows['Blood salt'], [false, true]);
  assert.equal(rows.Delta, undefined, 'a stopped medicine never appears');
  assert.equal(rows.Hormone, undefined, 'a result that repeats a condition goes');
  assert.deepEqual(m.groups.map(g => g.title), ['Your tablets', 'In your record']);
  assert.equal(m.groups[0].rows[0].label, 'Beta', 'the row in most clues leads');
});

test('columns can be capped, and the total says how many there are', () => {
  const m = focusMap(base(), 'SYM_T', { today, cols: 1 });
  assert.equal(m.clues.length, 1);
  assert.equal(m.total, 2);
});

test('starting from a tablet shows feelings and record', () => {
  const m = focusMap(base(), 'MED_B', { today });
  assert.deepEqual(m.groups.map(g => g.title), ['How you feel', 'In your record']);
  assert.ok(m.groups[0].rows.some(r => r.label === 'Tiredness'));
});

test('what stands out names the row in the most clues, or nothing', () => {
  assert.equal(standout(focusMap(base(), 'SYM_T', { today })), 'Beta is in two of these clues, more than anything else here.');
  assert.equal(standout(focusMap(base(), 'SYM_T', { today, cols: 1 })), null);
});

test('a row is told per clue in the Sheet\'s own words, by what it shares with the clue', () => {
  const m = focusMap(base(), 'SYM_T', { today });
  const s = rowStory(base(), m, 'MED_B');
  assert.deepEqual(s.parts.map(p => [p.words.join(' '), p.ix]), [['Steroid', 'IX1'], ['Salt', 'IX2']]);
  assert.equal(s.ask, 'Could Beta change my Alpha dose?');
  assert.equal(s.owner, 'Endocrinologist');
  // With no link of its own, a row falls back to the clue's sentence.
  const g = rowStory(base(), m, 'LAB_NA');
  assert.equal(g.parts[0].text, 'Beta and Gamma can lower salt (invented).');
});

test('days felt come from her own notes and scores, inside two weeks', () => {
  const c = base();
  const d = (n, tag, data, day) => ({ tsUTC: `${day}T06:00:00.000Z`, by: 'Dipti', tag, text: `X\nDATA: ${JSON.stringify(data)}` });
  c.notes = [
    d(1, 'signal', { signal: 'afternoon_dip', answer: 'yes', day: '2026-12-17' }, '2026-12-17'),
    d(2, 'signal', { signal: 'afternoon_dip', answer: 'no', day: '2026-12-16' }, '2026-12-16'),
    d(3, 'voice', { day: '2026-12-15', symptoms: [{ key: 'SYM_F', score: 2 }] }, '2026-12-15'),
    d(4, 'symptom-log', { symptom: 'tired', severity: 'mild' }, '2026-12-14'),
    d(5, 'signal', { signal: 'afternoon_dip', answer: 'yes', day: '2026-11-01' }, '2026-11-01'),
  ];
  c.checkins = [{ tsUTC: '2026-12-18T06:00:00.000Z', fatigue: '8' }, { tsUTC: '2026-12-13T06:00:00.000Z', fatigue: '2' }];
  const { days } = feltDays(c, today);
  assert.equal(days.SYM_FATIGUE.filter(Boolean).length, 3);
  assert.equal(days.SYM_FATIGUE[13], 'on');
  assert.equal(days.SYM_FATIGUE[9], 'half');
  assert.equal(days.SYM_F[10], 'half');
});

test('feelings list only what sits in a clue, most felt first; tablets only current ones', () => {
  const c = base();
  c.notes = [{ tsUTC: '2026-12-17T06:00:00.000Z', tag: 'voice', text: `X\nDATA: ${JSON.stringify({ day: '2026-12-17', symptoms: [{ key: 'SYM_F' }] })}` }];
  assert.deepEqual(feelings(c, today).map(f => [f.label, f.felt]), [['Brain fog', 1], ['Tiredness', 0]]);
  assert.deepEqual(tablets(c, today).map(t => t.label).sort(), ['Alpha', 'Beta', 'Gamma']);
});

test('the dev fixture maps without a code showing', () => {
  const m = focusMap(fixture(), 'SYM_TIRED', { today });
  assert.ok(m && m.groups.length);
  for (const r of m.groups.flatMap(g => g.rows)) assert.doesNotMatch(r.label, /^[A-Z]+_/);
});
