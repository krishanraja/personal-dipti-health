// New in her folder (public/js/folder-model.js, D86): what a pulled file can
// add with one tap, what is already in her record, and what she has done.
// Invented records only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rangeOf, outside, folderItems, openItems, resultRows, medUpdate, doneNote, phrase } from '../public/js/folder-model.js';
import { fixture } from '../scripts/fixture.mjs';

test('a lab range as written becomes low and high', () => {
  assert.deepEqual(rangeOf('5 - 38'), { low: 5, high: 38 });
  assert.deepEqual(rangeOf('6.6 to 22.6'), { low: 6.6, high: 22.6 });
  assert.deepEqual(rangeOf('<30'), { low: null, high: 30 });
  assert.deepEqual(rangeOf('> 6.5'), { low: 6.5, high: null });
  assert.deepEqual(rangeOf('Desirable : <200 Borderline: 200-239'), { low: 200, high: 239 }, 'the first span found wins');
  assert.equal(rangeOf(''), null);
});

test('out of range: the lab\'s own mark first, a ">" value never', () => {
  assert.equal(outside({ value: '387.7', range: '5 - 38' }), 'high');
  assert.equal(outside({ value: '4.04', range: '6.6 - 22.6' }), 'low');
  assert.equal(outside({ value: '141', range: '136 - 146' }), '');
  assert.equal(outside({ value: '>23.10', range: '> 6.5' }), '');
  assert.equal(outside({ value: '10', range: '5 - 38', flag: 'high' }), 'high');
});

test('the fixture\'s report offers its results, furthest out first; the appointment its medicine change', () => {
  const [rep, appt] = openItems(fixture());
  assert.equal(rep.kind, 'report');
  assert.equal(rep.toAdd.length, 6);
  assert.equal(rep.outsideN, 3);
  assert.equal(rep.results[0].test, 'GGT', 'GGT is 2.5 times its top, the furthest out');
  assert.deepEqual(rep.results.slice(0, 3).map(r => r.out), ['high', 'low', 'high']);
  assert.equal(appt.kind, 'appointment');
  assert.deepEqual(appt.openMeds.map(m => [m.name, m.list?.name, m.list?.dose]), [['Medicine B', 'Medicine B', '20 mg']]);
});

test('results already in her record are not offered again', () => {
  const c = fixture();
  c.testResults.push({ date: '2026-12-09', test: 'Gamma GT', result: '95 U/L' }, { date: '2026-12-09', test: 'HbA1c', result: '5.80 %' });
  const rep = openItems(c).find(x => x.kind === 'report');
  assert.equal(rep.toAdd.length, 4);
  assert.equal(rep.already, 2);
});

test('the rows "Looks right, add them" writes', () => {
  const rep = openItems(fixture()).find(x => x.kind === 'report');
  const rows = resultRows(rep);
  assert.equal(rows.length, 6);
  assert.deepEqual(rows.find(r => r.test === 'GGT'), { date: '2026-12-09', test: 'GGT', result: '95 U/L', range: '5 - 38', lab: 'Example Labs', notes: 'Read by AI from the report file; looked over in Holistic' });
});

test('"Update my list" writes a dose and time, a stop, or nothing it cannot back', () => {
  const on = { name: 'Medicine B', dose: '20 mg' };
  assert.deepEqual(medUpdate({ name: 'Medicine B', list: on, dose: '10 mg', timing: 'night' }), { name: 'Medicine B', dose: '10 mg', timing: 'night' });
  assert.deepEqual(medUpdate({ name: 'medicine b', list: on, stop: true }), { name: 'Medicine B', status: 'stopped' });
  assert.equal(medUpdate({ name: 'Medicine B', list: on, change: 'review it' }), null);
  assert.deepEqual(medUpdate({ name: 'Medicine Q', list: null, dose: '5 mg' }), { name: 'Medicine Q', dose: '5 mg', status: 'check' }, 'a new name goes on the list to check');
});

test('what she has done holds: a file read or added is no longer waiting', () => {
  const c = fixture();
  const [rep, appt] = openItems(c);
  for (const n of [doneNote(rep, 'added', { n: 6 }), doneNote(appt, 'med', { med: 'Medicine B', choice: 'updated' })]) c.notes.push({ tsUTC: new Date().toISOString(), by: 'Dipti', ...n });
  const left = openItems(c);
  assert.deepEqual(left.map(x => x.kind), ['appointment']);
  assert.equal(left[0].openMeds.length, 0);
  assert.equal(left[0].meds[0].decided, 'updated');
  c.notes.push({ tsUTC: new Date().toISOString(), by: 'Dipti', ...doneNote(appt, 'read') });
  assert.equal(openItems(c).length, 0);
  assert.match(doneNote(rep, 'added').text, /^FROM MY FOLDER: added 6 results from Example report\.pdf/);
});

test('files older than three weeks are left alone, and each file is named plainly', () => {
  const c = fixture();
  c.notes.forEach(n => { if (n.tag === 'drive') n.tsUTC = '2026-01-01T00:00:00.000Z'; });
  assert.equal(folderItems(c).length, 0);
  assert.equal(phrase({ kind: 'report', who: 'Example Labs', date: '2026-12-09' }), 'a report from Example Labs, 9 Dec');
  assert.equal(phrase({ kind: 'appointment', who: '', date: '' }), 'notes from your appointment');
});
