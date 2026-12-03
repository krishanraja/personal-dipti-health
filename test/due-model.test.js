import test from 'node:test';
import assert from 'node:assert/strict';
import { dueItems, emailLines, clearNote, textsOf } from '../public/js/due-model.js';

// Invented record in the shape of the real one.
const canon = () => ({
  priorities: [
    { id: 'P1', title: 'Example tooth pain', status: 'waiting', nextStep: 'Starting medicine X today for gum pain. Check lft and hmg in 1 month. Monitor pain levels', plan: '', updated: '2026-12-03' },
    { id: 'P2', title: 'Example tummy pain', status: 'waiting', nextStep: '', plan: 'Get the stool test results', updated: '2026-10-26' },
  ],
  changelog: [
    { ts: '2026-10-26T10:00:00Z', tab: 'Priorities', key: 'P1.nextStep', old: '', new: 'Consult with Dr Example' },
    { ts: '2026-11-10T09:00:00Z', tab: 'Priorities', key: 'P1.nextStep', old: 'Consult with Dr Example', new: '' },
    { ts: '2026-11-10T09:01:00Z', tab: 'Priorities', key: 'P1.nextStep', old: '', new: 'Cancelled' },
    { ts: '2026-11-11T09:00:00Z', tab: 'Priorities', key: 'P1.nextStep', old: 'Cancelled', new: '' },
    { ts: '2026-11-12T09:00:00Z', tab: 'Priorities', key: 'P1.nextStep', old: '', new: 'Starting medicine X today for gum pain. Check lft and hmg in 1 month. Monitor pain levels' },
    { ts: '2026-11-12T09:00:00Z', tab: 'Medications', key: 'Medicine X.checked', old: '', new: 'still right' },
  ],
  notes: [
    { tsUTC: '2026-10-17T08:00:00Z', by: 'Krish', tag: 'record', text: 'REPORTED: Tummy pain and diarrhoea, current; stool tests ordered.' },
  ],
  testResults: [{ date: '2026-10-05', test: 'SGPT', result: '40', range: '', lab: 'Example Labs' }],
  appointments: [{ id: 'A1', date: '2026-10-01', with: 'Dr Example', status: 'done', updated: '2026-11-20' }],
});

test('due: a test the step says to repeat is due a month after the day the step was written', () => {
  const items = dueItems(canon(), '2026-12-05');
  const t = items.find(x => x.kind === 'test');
  assert.equal(t.title, 'Liver test and blood count');
  assert.equal(t.due, '2026-12-12');
  assert.equal(t.line, 'Due about 12 Dec');
  // Not shown until a week before; shown as late after.
  assert.ok(!dueItems(canon(), '2026-12-04').some(x => x.kind === 'test'));
  assert.equal(dueItems(canon(), '2026-12-20').find(x => x.kind === 'test').line, 'Was due about 12 Dec');
});

test('due: a matching result after the step clears that test; an older one does not', () => {
  const c = canon();
  c.testResults.push({ date: '2026-12-11', test: 'Liver function (ALT)', result: '35' });
  assert.equal(dueItems(c, '2026-12-12').find(x => x.kind === 'test').title, 'Blood count');
  c.testResults.push({ date: '2026-12-11', test: 'CBC', result: 'normal' });
  assert.ok(!dueItems(c, '2026-12-12').some(x => x.kind === 'test'));
});

test('due: a result awaited over two weeks, asked as a question; a result or "not needed" clears it', () => {
  const r = dueItems(canon(), '2026-11-20').find(x => x.kind === 'result');
  assert.equal(r.title, 'Stool test result');
  assert.equal(r.line, 'Asked for around 17 Oct. Any result yet?');
  assert.ok(!dueItems(canon(), '2026-10-25').some(x => x.kind === 'result')); // only eight days
  const c = canon();
  c.notes.push({ tsUTC: '2026-11-21T08:00:00Z', tag: clearNote(r).tag, text: clearNote(r).text });
  assert.ok(!dueItems(c, '2026-11-22').some(x => x.kind === 'result'));
  const d = canon();
  d.testResults.push({ date: '2026-11-01', test: 'Stool routine', result: 'normal' });
  assert.ok(!dueItems(d, '2026-11-22').some(x => x.kind === 'result'));
});

test('due: a cancelled visit with nothing booked since; a new appointment clears it', () => {
  const v = dueItems(canon(), '2026-11-20').find(x => x.kind === 'visit');
  assert.equal(v.line, '"Consult with Dr Example" was cancelled on 10 Nov. Nothing new is booked.');
  assert.ok(dueItems(canon(), '2026-11-20').every(x => x.kind !== 'visit' || x.id === 'visit:P1:2026-11-10'));
  const c = canon();
  c.appointments.push({ id: 'A2', date: '2026-12-01', with: 'Dr Example', status: 'booked', updated: '2026-11-15' });
  assert.ok(!dueItems(c, '2026-11-20').some(x => x.kind === 'visit'));
});

test('due: the evening email gets at most two lines, none with a value or a symptom', () => {
  const lines = emailLines(canon(), '2026-12-06');
  assert.equal(lines.length, 2);
  for (const l of lines) assert.doesNotMatch(l, /pain|diarrh|\d+ ?(mg|u\/l)/i);
  assert.ok(textsOf(canon()).length >= 3);
});
