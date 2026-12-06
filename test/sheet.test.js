import test from 'node:test';
import assert from 'node:assert/strict';
import { createSheetApi } from '../scripts/gas-emulator.mjs';

const OLD_CONDITIONS = ['Condition', 'Status', 'Since', 'Evidence', 'Notes', 'Source', 'UpdatedAt'];

test('setup() adds new columns to a Sheet made by an older Code.gs, keeping its rows', () => {
  const api = createSheetApi({ secret: 's', oldHeaders: { Conditions: OLD_CONDITIONS } });
  api.tabs.Conditions.appendRow(['Invented condition', 'active', '2024-01-01', 'Doc', 'a note', 'seed', '2026-10-01']);
  // Before setup, reads still work and the new keys are blank.
  let c = api.get({ secret: 's', action: 'read' });
  assert.equal(c.conditions[0].notes, 'a note');
  assert.equal(c.conditions[0].plain, '');
  delete api.tabs.Notes;
  api.setup();
  assert.deepEqual(api.tabs.Conditions.rows[0], [...OLD_CONDITIONS, 'Key', 'AlsoCalled', 'Plain']);
  assert.ok(api.tabs.Notes, 'missing tab is created');
  assert.ok(api.logs.some(l => /Added to Conditions: Key, AlsoCalled, Plain/.test(l)));
  // Setup again changes nothing.
  api.setup();
  assert.equal(api.tabs.Conditions.rows[0].length, 10);
  const w = api.post({ secret: 's', action: 'condition', by: 'Dipti', payload: { name: 'invented condition', plain: 'Plain words.' } });
  assert.equal(w.ok, true);
  c = api.get({ secret: 's', action: 'read' });
  assert.equal(c.conditions.length, 1);
  assert.equal(c.conditions[0].plain, 'Plain words.');
  assert.equal(c.conditions[0].notes, 'a note');
});

test('columns are found by header, so a column moved by hand still lines up', () => {
  const moved = ['TimestampUTC', 'Text', 'By', 'Tag'];
  const api = createSheetApi({ secret: 's', oldHeaders: { Notes: moved } });
  api.post({ secret: 's', action: 'note', by: 'Krish', payload: { text: 'hello', tag: 'fact' } });
  const row = api.tabs.Notes.rows[1];
  assert.equal(row[1], 'hello'); assert.equal(row[2], 'Krish');
  const c = api.get({ secret: 's', action: 'read' });
  assert.equal(c.notes[0].text, 'hello'); assert.equal(c.notes[0].by, 'Krish');
});

test('a write to a column that is missing says to run setup()', () => {
  const api = createSheetApi({ secret: 's', oldHeaders: { Conditions: OLD_CONDITIONS } });
  api.tabs.Conditions.appendRow(['X', 'active', '', '', '', '', '']);
  const w = api.post({ secret: 's', action: 'condition', payload: { name: 'X', plain: 'p' } });
  assert.equal(w.ok, false);
  assert.match(w.error, /run setup\(\)/);
});

test('fact checker writes: appointments, a check, and a change that counts as checked', () => {
  const api = createSheetApi({ secret: 's' });
  const post = (action, payload, by = 'Dipti') => api.post({ secret: 's', action, by, payload });
  assert.equal(post('appointment', { with: 'Dr X' }).ok, false); // a date is needed
  const a = post('appointment', { date: '2026-11-02', time: '10:30', with: 'Dr X', for: 'Tooth' });
  assert.equal(a.id, 'A1');
  assert.equal(post('appointment', { id: 'A1', status: 'nope' }).ok, false);
  assert.equal(post('appointment', { id: 'A1', date: '2026-11-04', checked: true }).ok, true);
  post('medication', { name: 'Med Q', dose: '5 mg' });
  const c = post('check', { tab: 'Medications', key: 'med q' });
  assert.equal(c.ok, true);
  assert.equal(post('check', { tab: 'Notes', key: 'x' }).ok, false);
  const canon = api.get({ secret: 's', action: 'read' });
  assert.equal(canon.appointments[0].date.slice(0, 10).length, 10);
  assert.ok(canon.appointments[0].checked);
  assert.ok(canon.medications[0].checked);
  // The tick is logged in the Sheet, and left out of what the app reads.
  assert.ok(api.tabs.Changelog.rows.some(r => r[2] === 'Med Q.checked' && r[5] === 'Dipti'));
  assert.ok(!canon.changelog.some(x => /\.checked$/.test(x.key)));
});

test('a Sheet without the new Appointments tab still reads, and setup() adds it', () => {
  const api = createSheetApi({ secret: 's' });
  delete api.tabs.Appointments;
  assert.deepEqual(api.get({ secret: 's', action: 'read' }).appointments, []);
  api.setup();
  assert.ok(api.tabs.Appointments);
});

test('a write sent twice with the same opId is applied once, and returns the first result', () => {
  const api = createSheetApi({ secret: 's' });
  const send = () => api.post({ secret: 's', action: 'appointment', by: 'Dipti', opId: 'op-1', payload: { date: '2026-11-02', with: 'Dr X' } });
  const a = send(), b = send();
  assert.equal(a.id, 'A1');
  assert.equal(b.id, 'A1');
  assert.equal(b.duplicate, true);
  assert.equal(api.tabs.Appointments.rows.length, 2); // header + one row
  // A different op is a new row.
  api.post({ secret: 's', action: 'appointment', by: 'Dipti', opId: 'op-2', payload: { date: '2026-11-03', with: 'Dr Y' } });
  assert.equal(api.tabs.Appointments.rows.length, 3);
  assert.ok(api.locks.released >= 3, 'the write lock is always released');
});

test('a refused write is not recorded, so a corrected retry with the same op can still apply', () => {
  const api = createSheetApi({ secret: 's' });
  const bad = api.post({ secret: 's', action: 'appointment', opId: 'op-9', payload: { with: 'Dr X' } });
  assert.equal(bad.ok, false);
  assert.equal(api.tabs._Ops.rows.length, 1);
});

test('the op ledger keeps only its newest rows; no other tab is ever trimmed', () => {
  const api = createSheetApi({ secret: 's' });
  for (let i = 0; i < 2250; i++) api.tabs._Ops.appendRow([`old-${i}`, '', 'note', '{"ok":true}']);
  api.post({ secret: 's', action: 'note', opId: 'fresh', payload: { text: 'hello' } });
  assert.equal(api.tabs._Ops.rows.length - 1, 2000);
  assert.equal(api.tabs._Ops.rows.at(-1)[0], 'fresh');
  assert.equal(api.tabs.Notes.rows.length, 2);
});

test('a chat is a short Notes row plus its full data in _Chats, and the reply can be recovered', () => {
  const api = createSheetApi({ secret: 's' });
  const data = JSON.stringify({ answer: { reply: 'Hello', urgency: 'routine' }, threadId: 't1' });
  const text = 'CONCERN: hi\nURGENCY: routine\nANSWER: Hello\nRID: r1';
  assert.equal(api.post({ secret: 's', action: 'chat', by: 'Dipti', opId: 'chat-r1', payload: { rid: 'r1', threadId: 't1', text, data } }).ok, true);
  assert.equal(api.post({ secret: 's', action: 'chat', by: 'Dipti', opId: 'chat-r1', payload: { rid: 'r1', threadId: 't1', text, data } }).duplicate, true);
  assert.equal(api.tabs.Notes.rows.length, 2);
  assert.equal(api.tabs._Chats.rows.length, 2);
  const canon = api.get({ secret: 's', action: 'read' });
  assert.ok(!('_chats' in canon) && !JSON.stringify(canon).includes('"threadId":"t1"'));
  const ans = api.get({ secret: 's', action: 'answer', rid: 'r1' });
  assert.equal(JSON.parse(ans.data).answer.reply, 'Hello');
  assert.match(ans.note, /^CONCERN: hi/);
});

test('older chat notes are read without their data, and can still be recovered', () => {
  const api = createSheetApi({ secret: 's' });
  api.tabs.Notes.appendRow(['2026-10-01T00:00:00.000Z', 'Dipti', 'CONCERN: old\nURGENCY: soon\nANSWER: Old reply\nRID: r0\nDATA: {"answer":{"reply":"Old reply"}}', 'concern']);
  const canon = api.get({ secret: 's', action: 'read' });
  assert.equal(canon.notes[0].text, 'CONCERN: old\nURGENCY: soon\nANSWER: Old reply\nRID: r0');
  assert.equal(JSON.parse(api.get({ secret: 's', action: 'answer', rid: 'r0' }).data).answer.reply, 'Old reply');
});

test('feedback: a chip alone is enough; it lands in the Feedback tab', () => {
  const api = createSheetApi({ secret: 's' });
  assert.equal(api.post({ secret: 's', action: 'feedback', by: 'Dipti', payload: {} }).ok, false);
  assert.equal(api.post({ secret: 's', action: 'feedback', by: 'Dipti', payload: { chip: 'Too much to read', screen: 'today' } }).ok, true);
  assert.deepEqual([...api.tabs.Feedback.rows[1]].slice(1), ['Dipti', 'Too much to read', '', 'today', 'new']);
});
test('a long note: every word kept in _Journal, a short preview in Notes, reads stay small', () => {
  const api = createSheetApi({ secret: 's' });
  const text = 'I woke up tired and my tooth throbbed. '.repeat(500); // about 20,000 characters
  const post = () => api.post({ secret: 's', action: 'journal', by: 'Dipti', opId: 'j-1', payload: { jid: 'J1', text } });
  assert.equal(post().ok, true);
  assert.equal(post().duplicate, true); // a replay writes nothing
  assert.equal(api.tabs._Journal.rows.length, 2);
  const note = api.get({ secret: 's', action: 'read' }).notes.find(n => n.tag === 'journal');
  assert.ok(note.text.length < 450 && /\nJID: J1$/.test(note.text));
  const full = api.get({ secret: 's', action: 'journal', jid: 'J1' });
  assert.equal(full.text, text.slice(0, 45000));
});
test('ping says which script version is deployed and what it can do', () => {
  const api = createSheetApi({ secret: 's' });
  const p = api.get({ secret: 's', action: 'ping' });
  assert.match(p.version, /^\d{4}-\d{2}-\d{2}/);
  for (const a of ['feedback', 'journal', 'chat']) assert.ok([...p.actions].includes(a), a);
});
test('the app expects the same script version Code.gs reports', async () => {
  const fs = await import('node:fs');
  const gs = fs.readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');
  const { SHEET_VERSION } = await import('../api/status.js');
  assert.equal(/var VERSION = '([^']+)'/.exec(gs)[1], SHEET_VERSION);
});

// Her Sheet turns typed text into dates and times, on its own clock. The
// emulator does the same; on a machine whose clock differs from the Sheet's,
// so a date read back without the Sheet's time zone would show the day before.
test('dates and times come back exactly as typed, on the Sheet clock', () => {
  const api = createSheetApi({ secret: 's' });
  api.post({ secret: 's', action: 'appointment', by: 'Dipti', payload: { date: '2026-11-12', time: '14:30', with: 'Dr Invented' } });
  api.post({ secret: 's', action: 'testResult', by: 'Dipti', payload: { date: '2026-11-05', test: 'Invented test', result: '2.1' } });
  api.post({ secret: 's', action: 'checkin', by: 'Dipti', payload: { answers: { tooth: 3, abdomen: 2, fatigue: 5, sleep: 'ok', bowels: 'normal', mood: 'ok' } } });
  const c = api.get({ secret: 's', action: 'read' });
  assert.equal(c.appointments[0].date, '2026-11-12');
  assert.equal(c.appointments[0].time, '14:30');
  assert.match(c.appointments[0].checked, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(c.testResults[0].date, '2026-11-05');
  assert.match(c.checkins[0].tsLocal, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  assert.match(c.checkins[0].tsUTC, /Z$/);
  // Moving it to the same time logs nothing; a real move logs plain dates.
  api.post({ secret: 's', action: 'appointment', by: 'Dipti', payload: { id: 'A1', time: '14:30', date: '2026-11-13' } });
  const log = api.get({ secret: 's', action: 'read' }).changelog.filter(x => x.tab === 'Appointments');
  assert.deepEqual(log.slice(1).map(x => [x.key, x.old, x.new]), [['A1.date', '2026-11-12', '2026-11-13']]);
});

test('a medicine or priority she has just added is not asked about straight away', () => {
  const api = createSheetApi({ secret: 's' });
  api.post({ secret: 's', action: 'medication', by: 'Dipti', payload: { name: 'Invented medicine', dose: '5 mg' } });
  api.post({ secret: 's', action: 'priority', by: 'Dipti', payload: { title: 'Invented priority' } });
  const c = api.get({ secret: 's', action: 'read' });
  assert.match(c.medications[0].checked, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(c.priorities[0].checked, /^\d{4}-\d{2}-\d{2}$/);
});

test('the server repairs dates an older Code.gs sent as long date strings', async () => {
  const { cleanCell, cleanCanon } = await import('../lib/sheet.js');
  assert.equal(cleanCell('Thu Nov 12 2026 00:00:00 GMT-0800 (Pacific Standard Time)', 'date'), '2026-11-12');
  assert.equal(cleanCell('Sat Dec 30 1899 14:30:00 GMT-0752 (Pacific Standard Time)', 'time'), '14:30');
  assert.equal(cleanCell('Sun Nov 08 2026 14:30:00 GMT-0800 (Pacific Standard Time)', 'tsLocal'), '2026-11-08 14:30');
  assert.equal(cleanCell('Sun Nov 08 2026 01:00:00 GMT-0800 (Pacific Standard Time)', 'tsUTC'), '2026-11-08T09:00:00.000Z');
  assert.equal(cleanCell('Plain text', 'notes'), 'Plain text');
  const c = cleanCanon({ ok: true, appointments: [{ date: 'Thu Nov 12 2026 00:00:00 GMT+0530 (India Standard Time)', with: 'X' }], meta: { a: 'b' }, sheetUrl: 'u' });
  assert.deepEqual(c.appointments[0], { date: '2026-11-12', with: 'X' });
  assert.equal(c.sheetUrl, 'u');
});

test('daily reminder: off until armed, never twice, only on a day without a check-in', () => {
  const api = createSheetApi({ secret: 's' });
  assert.deepEqual(JSON.parse(JSON.stringify(api.run('dailyReminder'))), { sent: false, why: 'no REMINDER_TO' });
  assert.throws(() => api.run('setupReminder'), /REMINDER_TO/);
  api.props.REMINDER_TO = 'someone@example.com';
  api.run('setupReminder'); api.run('setupReminder');
  assert.equal(api.triggers.length, 1);
  assert.deepEqual([api.triggers[0].fn, api.triggers[0].hour, api.triggers[0].tz, api.triggers[0].days], ['dailyReminder', 19, 'Asia/Kolkata', 1]);
  assert.equal(api.run('dailyReminder').sent, true);
  assert.equal(api.mail.length, 1);
  assert.match(api.mail[0].htmlBody, /https:\/\/www\.xrds\.au\/\?checkin=1/);
  assert.doesNotMatch(api.mail[0].body, /tooth|tummy|pain|medicine/i); // nothing about her health in an email
  api.post({ secret: 's', action: 'checkin', by: 'Dipti', payload: { answers: { tooth: 1, abdomen: 1, fatigue: 1, sleep: 'ok', bowels: 'normal', mood: 'ok' } } });
  assert.equal(api.run('dailyReminder').why, 'checked in today');
  assert.equal(api.mail.length, 1);
  api.run('stopReminder');
  assert.equal(api.triggers.length, 0);
});

// Invented record with a test to repeat, a result awaited and a cancelled visit.
const DUE_SEED = {
  priorities: [
    { id: 'P1', rank: '1', title: 'Example tooth pain', status: 'waiting', nextStep: 'Starting medicine X today. Check lft and hmg in 1 month', updated: '2026-12-03' },
    { id: 'P2', rank: '2', title: 'Example tummy pain', status: 'waiting', plan: 'Get the stool test results', updated: '2026-10-26' },
  ],
  changelog: [
    { ts: '2026-10-26T10:00:00.000Z', tab: 'Priorities', key: 'P1.nextStep', old: '', new: 'Consult with Dr Example', by: 'Dipti', source: 'app' },
    { ts: '2026-11-10T09:01:00.000Z', tab: 'Priorities', key: 'P1.nextStep', old: '', new: 'Cancelled', by: 'Dipti', source: 'app' },
    { ts: '2026-11-12T09:00:00.000Z', tab: 'Priorities', key: 'P1.nextStep', old: '', new: 'Starting medicine X today. Check lft and hmg in 1 month', by: 'Dipti', source: 'app' },
  ],
  notes: [{ tsUTC: '2026-10-17T08:00:00.000Z', by: 'Krish', tag: 'record', text: 'REPORTED: Tummy pain, current; stool tests ordered.' }],
  testResults: [{ date: '2026-10-05', test: 'SGPT', result: '40' }],
};

test('due list: the Sheet\'s copy of the rules gives the same lines as the app\'s', async () => {
  const { emailLines } = await import('../public/js/due-model.js');
  const api = createSheetApi({ secret: 's', seed: DUE_SEED });
  const canon = api.get({ secret: 's', action: 'read' });
  for (const today of ['2026-11-05', '2026-11-20', '2026-12-06', '2026-12-20', '2027-01-30']) {
    assert.deepEqual(api.call('dueLines_', canon, today), emailLines(canon, today), today);
  }
  assert.equal(api.call('dueLines_', canon, '2026-12-06').length, 2);
});

test('let Krish know: nothing is sent without her tap, nothing without SHARE_TO, and the note follows the send', () => {
  const api = createSheetApi({ secret: 's', seed: DUE_SEED });
  api.props.REMINDER_TO = 'her@example.com';
  // Reading, checking in and a fact check send nothing.
  api.get({ secret: 's', action: 'read' });
  api.post({ secret: 's', action: 'checkin', by: 'Dipti', payload: { answers: { tooth: 9, abdomen: 2, fatigue: 8, sleep: 'poor', bowels: 'normal', mood: 'very-low' } } });
  api.post({ secret: 's', action: 'note', by: 'Dipti', payload: { tag: 'dipti-says', text: 'Example: worse than before (fact check)' } });
  assert.equal(api.mail.length, 0);
  // Her tap, before Krish has set SHARE_TO: refused, nothing sent, no note.
  const body = { secret: 's', action: 'share', by: 'Dipti', payload: { text: 'Example pattern.\nExample step.', last: '2026-11-23T14:00:00Z', title: 'Example', kind: 'mood' } };
  const r1 = api.post(body);
  assert.equal(r1.ok, false);
  assert.match(r1.error, /^not set up/);
  assert.equal(api.mail.length, 0);
  assert.ok(!api.get({ secret: 's', action: 'read' }).notes.some(n => n.tag === 'shared-with-krish'));
  // With SHARE_TO: one email to that address only, then the note.
  api.props.SHARE_TO = 'krish@example.com';
  assert.equal(api.post({ ...body, opId: 'op-share-1' }).ok, true);
  assert.equal(api.mail.length, 1);
  assert.equal(api.mail[0].to, 'krish@example.com');
  assert.match(api.mail[0].body, /^Example pattern\.\nExample step\./);
  const shared = api.get({ secret: 's', action: 'read' }).notes.filter(n => n.tag === 'shared-with-krish');
  assert.equal(shared.length, 1);
  assert.match(shared[0].text, /"last":"2026-11-23T14:00:00Z"/);
  // The same tap sent twice (a lost reply) sends once.
  api.post({ ...body, opId: 'op-share-1' });
  assert.equal(api.mail.length, 1);
});

test('daily reminder: carries at most two due lines, and still nothing about how she feels', () => {
  const api = createSheetApi({ secret: 's', seed: DUE_SEED });
  api.props.REMINDER_TO = 'someone@example.com';
  const r = api.run('dailyReminder');
  assert.equal(r.sent, true);
  assert.ok(r.due <= 2);
  assert.doesNotMatch(api.mail[0].body, /tooth|tummy|pain|medicine|mood|tired/i);
  assert.equal((api.mail[0].body.match(/^- /gm) || []).length, r.due);
});

test('reads are cached, and every write, typed edit and setup() drops the cached copy', () => {
  const api = createSheetApi({ secret: 's' });
  const read = (extra = {}) => api.get({ secret: 's', action: 'read', ...extra });
  assert.equal(read().cached, undefined, 'the first read goes to the Sheet');
  assert.equal(read().cached, true, 'the second comes from the cache');
  // A write through the app: the next read sees it.
  api.post({ secret: 's', action: 'note', by: 'Dipti', payload: { text: 'invented note', tag: 'fact' } });
  const after = read();
  assert.equal(after.cached, undefined);
  assert.ok(after.notes.some(n => n.text === 'invented note'));
  // An edit typed into the Sheet (the onEdit trigger).
  api.tabs.Notes.appendRow(['2026-12-06T10:00:00Z', 'Krish', 'typed by hand', '']);
  assert.equal(read().cached, true, 'until the trigger runs, the cached copy stands');
  api.run('onEdit');
  assert.ok(read().notes.some(n => n.text === 'typed by hand'));
  api.setup();
  assert.equal(read().cached, undefined, 'setup() drops it too');
  assert.equal(read({ fresh: '1' }).cached, undefined, 'fresh=1 always reads the Sheet');
});

test('a record bigger than one cache entry is cached in chunks and read back whole', () => {
  const api = createSheetApi({ secret: 's' });
  for (let i = 0; i < 400; i++) api.post({ secret: 's', action: 'note', by: 'Dipti', payload: { text: `Invented note ${i} µ `.repeat(20), tag: 'fact' } });
  const first = api.get({ secret: 's', action: 'read' });
  const second = api.get({ secret: 's', action: 'read' });
  assert.equal(second.cached, true);
  assert.ok(JSON.stringify(first).length > 100000, 'big enough to need chunks');
  assert.deepEqual(second.notes, first.notes);
});
