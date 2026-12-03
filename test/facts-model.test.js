import test from 'node:test';
import assert from 'node:assert/strict';
import { factsDue, factsToday, writesFor, needsEdit, appointments, nextAppointment, whenText, PER_DAY } from '../public/js/facts-model.js';

const TODAY = '2026-10-23';
const canon = {
  medications: [
    { name: 'Medicine A', generic: 'alpha', purpose: 'Example', dose: '10 mg', timing: 'morning', status: 'current', checked: '2026-10-01' }, // checked 22 days ago: resting
    { name: 'Medicine B', generic: 'beta', purpose: 'Example', dose: '20 mg', timing: 'night', status: 'check', rx: 'Same: 10 mg', checked: '' }, // never checked, list differs
    { name: 'Medicine C', generic: 'gamma', purpose: 'Example', dose: '5 mg', status: 'current', checked: '2026-09-01' },
    { name: 'Old D', status: 'stopped' },
  ],
  priorities: [
    { id: 'P1', rank: '1', title: 'Tooth pain (upper example)', status: 'now', checked: '2026-09-10' },
    { id: 'P2', rank: '2', title: 'Sorted thing', status: 'done' },
  ],
  appointments: [
    { id: 'A1', date: '2026-10-21', time: '10:30', with: 'Dr Example', status: 'booked' }, // in the past, still booked
    { id: 'A2', date: '2026-10-25', time: '', with: 'Dentist', status: 'booked', checked: '2026-10-20' }, // in 2 days
    { id: 'A3', date: '2026-11-20', with: 'Later doctor', status: 'booked' },
    { id: 'A4', date: '2026-10-08', with: 'Past doctor', status: 'done' },
  ],
};

test('due facts: a medicine the two lists disagree on first, as a real choice; then appointments, symptoms, stale medicines', () => {
  const f = factsDue(canon, TODAY);
  assert.deepEqual(f.map(x => x.id), ['Medications:Medicine B', 'Appointments:A1', 'Appointments:A2', 'Priorities:P1', 'Medications:Medicine C']);
  assert.equal(f[0].question, 'How do you take Medicine B now?');
  assert.deepEqual(f[0].answers.map(a => a[1]), ['Yes, 20 mg, night', 'What the prescription says: 10 mg', 'Something else', 'I stopped it', 'Not sure']);
  assert.equal(f[1].question, 'Did you see Dr Example Wed 21 Oct 10:30?');
  assert.equal(f[2].question, 'Still on: Dentist, Sun 25 Oct?');
  assert.equal(f[3].question, 'How is your tooth pain now?');
  assert.equal(factsToday(canon, TODAY).length, PER_DAY);
});

test('Still right: a confirmed fact rests 30 days, and three a day counts those already answered today', () => {
  const c = structuredClone(canon);
  c.medications[2].checked = '2026-09-24'; // 29 days ago
  assert.ok(!factsDue(c, TODAY).some(f => f.key === 'Medicine C'));
  assert.ok(factsDue(c, '2026-10-24').some(f => f.key === 'Medicine C'));
  c.priorities[0].checked = TODAY; // answered one already today
  assert.equal(factsToday(c, TODAY).length, PER_DAY - 1);
  c.medications[0].checked = TODAY; c.appointments[3].checked = TODAY;
  assert.equal(factsToday(c, TODAY).length, 0);
  // Oldest check first within the same kind.
  const old = { medications: [
    { name: 'Newer', generic: 'g', purpose: 'p', status: 'current', checked: '2026-08-01' },
    { name: 'Oldest', generic: 'g', purpose: 'p', status: 'current', checked: '2026-06-01' },
  ] };
  assert.deepEqual(factsDue(old, TODAY).map(f => f.key), ['Oldest', 'Newer']);
});

test('a medicine with no generic name or purpose gets one follow-up, saved through the medicine row', () => {
  const c = { medications: [{ name: 'New one', generic: '', purpose: '', status: 'current', updated: '2026-10-20', checked: '2026-10-20' }] };
  const [f] = factsDue(c, TODAY);
  assert.equal(f.kind, 'medInfo');
  assert.equal(f.question, 'What is New one for?');
  assert.ok(needsEdit(f, 'info'));
  assert.deepEqual(writesFor(f, 'info', { generic: 'oxo', purpose: 'Nerve pain' }).writes, [{ action: 'medication', payload: { name: 'New one', checked: true, generic: 'oxo', purpose: 'Nerve pain' } }]);
  assert.equal(writesFor(f, 'unsure').writes[0].action, 'check');
  // Added today: the console asks right away, so Today does not.
  assert.deepEqual(factsDue(c, '2026-10-20'), []);
  // Once answered on a later day, it rests.
  c.medications[0].checked = '2026-10-23';
  assert.deepEqual(factsDue(c, '2026-10-24'), []);
});

test('a fact checked recently, a stopped medicine and a sorted priority are not asked about', () => {
  const ids = factsDue(canon, TODAY).map(x => x.id);
  assert.ok(!ids.includes('Medications:Medicine A'));
  assert.ok(!ids.includes('Medications:Old D'));
  assert.ok(!ids.includes('Priorities:P2'));
  assert.ok(!ids.includes('Appointments:A3')); // weeks away
});

test('answers become Sheet writes; changes carry checked so they count as checked', () => {
  const [med, past, soon, sym] = factsDue(canon, TODAY);
  assert.deepEqual(writesFor(med, 'unsure').writes, [{ action: 'check', payload: { tab: 'Medications', key: 'Medicine B' } }]);
  assert.deepEqual(writesFor(med, 'list').writes[0].payload, { name: 'Medicine B', status: 'current', checked: true });
  assert.deepEqual(writesFor(med, 'rx').writes[0].payload, { name: 'Medicine B', dose: '10 mg', status: 'current', checked: true });
  assert.deepEqual(writesFor(med, 'stopped').writes[0], { action: 'medication', payload: { name: 'Medicine B', status: 'stopped', checked: true } });
  assert.deepEqual(writesFor(med, 'changed', { dose: '15 mg' }).writes[0].payload, { name: 'Medicine B', checked: true, status: 'current', dose: '15 mg' });
  assert.equal(writesFor(past, 'done').writes[0].payload.status, 'done');
  assert.deepEqual(writesFor(soon, 'moved', { date: '2026-10-30', time: '09:00' }).writes[0].payload, { id: 'A2', status: 'booked', checked: true, date: '2026-10-30', time: '09:00' });
  assert.equal(writesFor(sym, 'better').writes[0].payload.status, 'better');
  const worse = writesFor(sym, 'worse');
  assert.equal(worse.worse, true);
  assert.equal(worse.writes[1].action, 'note');
  assert.ok(needsEdit(med, 'changed') && needsEdit(soon, 'moved') && !needsEdit(med, 'still'));
});

test('appointments: upcoming in order, overdue, and the next one', () => {
  const a = appointments(canon, TODAY);
  assert.deepEqual(a.upcoming.map(x => x.id), ['A2', 'A3']);
  assert.deepEqual(a.overdue.map(x => x.id), ['A1']);
  assert.deepEqual(a.earlier.map(x => x.id), ['A4']);
  assert.equal(nextAppointment(canon, TODAY).id, 'A2');
  assert.equal(whenText('2026-10-24', '9:00', TODAY), 'tomorrow 9:00');
});

test('after answering, the same fact is not asked again today', async () => {
  const { applyLocal } = await import('../public/js/facts-model.js');
  const c = structuredClone(canon);
  for (const f of factsDue(c, TODAY)) applyLocal(c, writesFor(f, f.kind === 'apptPast' ? 'done' : 'still').writes, TODAY);
  assert.deepEqual(factsDue(c, TODAY), []);
  assert.equal(c.appointments.find(a => a.id === 'A1').status, 'done');
});

test('dates the Sheet returns as full date strings still work', () => {
  const c = { appointments: [{ id: 'A9', date: 'Thu Oct 08 2026 00:00:00 GMT+0100 (British Summer Time)', with: 'Dr Y', status: 'done' }] };
  assert.equal(appointments(c, TODAY).earlier[0].date, '2026-10-08');
});

test('a row never checked counts from when it was added or changed', () => {
  const canon = { medications: [
    { name: 'Just added', generic: 'g', purpose: 'p', status: 'current', checked: '', updated: '2026-11-07' },
    { name: 'From the import', generic: 'g', purpose: 'p', status: 'current', checked: '', updated: '2026-10-01' },
    { name: 'Never dated', generic: 'g', purpose: 'p', status: 'current', checked: '', updated: '' },
  ] };
  const asked = factsDue(canon, '2026-11-08').map(f => f.key);
  assert.ok(!asked.includes('Just added'));
  assert.ok(asked.includes('From the import'));
  assert.ok(asked.includes('Never dated'));
});
