// Clues (public/js/clues-model.js): one-tap signals count towards the clues in
// her Sheet, honestly: one per signal per day, only in the last two weeks,
// and a clue's dots are that count. Invented records only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { signalsFrom, support, dueSignals, clueForNote, whyLine, signal, clueRows } from '../public/js/clues-model.js';
import { fixture } from '../scripts/fixture.mjs';

const day = '2026-12-10';
const tap = (id, answer, d = day) => ({ tsUTC: `${d}T06:00:00.000Z`, by: 'Dipti', tag: 'signal', text: `SIGNAL: ${id}\nDATA: ${JSON.stringify({ signal: id, answer, day: d })}` });
const voice = (data, d = day) => ({ tsUTC: `${d}T06:00:00.000Z`, by: 'Dipti', tag: 'voice', text: `VOICE: words\nDATA: ${JSON.stringify({ day: d, ...data })}` });
const withNotes = notes => ({ ...fixture(), notes });

test('the fixture carries clue rows keyed by their HYP_ tag', () => {
  const rows = clueRows(fixture());
  assert.ok(rows.HYP_SODIUM && rows.HYP_ADRENAL && rows.HYP_BRUXISM);
});

test('taps and voice notes both become signals', () => {
  const c = withNotes([tap('dizzy_standing', 'yes'), voice({ symptoms: [{ key: 'SYM_HEADACHE' }], signals: { jaw_tight: 'little' } })]);
  const s = signalsFrom(c).map(x => `${x.id}:${x.answer}:${x.from}`).sort();
  assert.deepEqual(s, ['dizzy_standing:yes:tap', 'headache:yes:voice', 'jaw_tight:little:voice']);
});

test('support counts one per signal per day, inside two weeks, and only fitting answers', () => {
  const c = withNotes([
    tap('dizzy_standing', 'yes'), tap('dizzy_standing', 'yes'), // same day twice: once
    tap('dizzy_standing', 'no', '2026-12-09'),                   // does not fit
    tap('headache', 'yes', '2026-12-08'),                        // fits sodium
    tap('dizzy_standing', 'yes', '2026-11-20'),                  // too old
  ]);
  assert.equal(support(c, 'HYP_SODIUM', day), 2);
  assert.equal(support(c, 'HYP_ADRENAL', day), 1);
  assert.equal(support(c, 'HYP_RLS', day), 0);
});

test("today's questions skip what she already answered and only ask about clues she has", () => {
  const due = dueSignals(withNotes([tap('dizzy_standing', 'yes')]), day, 10).map(s => s.id);
  assert.ok(!due.includes('dizzy_standing'));
  assert.ok(!due.includes('leg_urge'), 'no restless-legs clue in the fixture');
  assert.ok(!due.includes('hair_pull'), 'hair pulling is asked only once mentioned');
  assert.ok(due.includes('headache'));
  assert.deepEqual(dueSignals({ ...fixture(), evidence: [] }, day), []);
});

test('the why line names the clue in everyday words', () => {
  assert.equal(whyLine(fixture(), signal('dizzy_standing')), 'This helps your doctors look into your blood salt.');
});

test('a voice note adds to the clue it fits most, and names only fitting symptoms', () => {
  const heard = { symptoms: [{ key: 'SYM_TOOTH', label: 'Tooth' }, { key: 'SYM_DIZZY', label: 'Dizzy on standing' }, { key: 'SYM_HEADACHE', label: 'Headache' }], signals: { dizzy_standing: 'yes' } };
  const c = clueForNote(withNotes([tap('headache', 'yes', '2026-12-08')]), heard, day);
  assert.equal(c.key, 'HYP_SODIUM');
  assert.deepEqual(c.fits.sort(), ['SYM_DIZZY', 'SYM_HEADACHE']);
  assert.equal(c.count, 3); // the earlier headache, plus dizziness and headache today
  assert.equal(c.dots, 3);
  assert.equal(clueForNote(fixture(), { symptoms: [{ key: 'SYM_TOOTH' }], signals: {} }, day), null);
});

test('the clue list: plain titles, most signs first, the two-week strip, what fits, already asked', async () => {
  const { cluesList } = await import('../public/js/clues-model.js');
  const base = fixture();
  const c = { ...base, notes: [tap('dizzy_standing', 'yes'), tap('dizzy_standing', 'little', '2026-12-09'), tap('jaw_tight', 'yes', '2026-12-08')],
    questions: [...(base.questions || []), { id: 'Q99', question: 'Could I be grinding more?', askWhom: 'Dentist', status: 'open' }] };
  const list = cluesList(c, day);
  assert.deepEqual(list.map(x => [x.key, x.count]), [['HYP_SODIUM', 2], ['HYP_ADRENAL', 2], ['HYP_BRUXISM', 1]]);
  const s = list[0];
  assert.equal(s.title, 'Is your blood salt low?');
  assert.equal(s.days.length, 14);
  assert.equal(s.days[13], 'on'); assert.equal(s.days[12], 'half'); assert.equal(s.days[0], '');
  assert.deepEqual(s.fits, [{ id: 'dizzy_standing', label: 'Dizzy on standing', days: 2 }]);
  assert.equal(list.find(x => x.key === 'HYP_BRUXISM').onList, true);
  assert.equal(s.onList, false);
});

test('a recent result speaks for its clue, and an in-range one moves the clue down', async () => {
  const { cluesList, latestFor } = await import('../public/js/clues-model.js');
  const { visitThings } = await import('../public/js/visit-model.js');
  const c = withNotes([]);
  c.testResults = c.testResults.filter(r => !/sodium/i.test(r.test));
  const today = '2026-12-18';
  assert.equal(latestFor(c, 'HYP_SODIUM', today), null);
  c.testResults.push({ date: '2026-12-12', test: 'Sodium', result: '141 mmol/L', range: '136-146' },
    { date: '2026-08-01', test: 'Sodium', result: '130 mmol/L', range: '136-146' },
    { date: '2026-12-12', test: 'Cortisol (time of draw not stated)', result: '4.04 µg/dL', range: '6.6-22.6' });
  assert.deepEqual(latestFor(c, 'HYP_SODIUM', today), { label: 'Sodium', result: '141 mmol/L', date: '2026-12-12', where: 'in range', line: 'Sodium 141 mmol/L on 12 Dec, in range' });
  assert.equal(latestFor(c, 'HYP_ADRENAL', today).line, 'Cortisol 4.04 µg/dL on 12 Dec, below range');
  assert.equal(latestFor(c, 'HYP_SODIUM', '2027-03-01'), null, 'older than two months says nothing');
  const keys = cluesList(c, today).map(x => x.key);
  assert.ok(keys.indexOf('HYP_SODIUM') > keys.indexOf('HYP_ADRENAL'), 'the in-range clue goes after');
  const things = visitThings(c, today);
  const adrenal = things.find(t => t.key === 'HYP_ADRENAL');
  assert.match(adrenal.fact, /Cortisol: 4\.04 µg\/dL on 12 Dec, low/);
  assert.ok(!things.some(t => t.key === 'HYP_SODIUM'), 'a cooled trail is not taken to the doctor');
});
