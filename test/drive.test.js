// The weekly Drive pull (D85): the Apps Script reads each new file once, sends
// its text to the app with the shared secret, and remembers it in _Drive; the
// app keeps only what the file backs. Invented files only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSheetApi } from '../scripts/gas-emulator.mjs';
import { cleanDigest, plainDigest, noteFor, digest, TAG } from '../lib/digest.js';
import { secretOk } from '../api/digest.js';

const files = () => ({
  T1: [{ id: 'doc1', name: 'Visit notes', mime: 'application/vnd.google-apps.document', text: 'The doctor said to keep Medicine A at 10 mg.', updated: '2026-12-15T09:00:00Z' }],
  R1: [
    { id: 'pdf1', name: 'Report.pdf', mime: 'application/pdf', text: 'Example Labs 12/12/2026 Sodium 133 mmol/L (135-145) L', updated: '2026-12-16T09:00:00Z' },
    { id: 'bad1', name: 'Broken.pdf', mime: 'application/pdf', text: null, updated: '2026-12-16T10:00:00Z' },
  ],
});
const api = (opts = {}) => {
  const a = createSheetApi({ secret: 's3', drive: files(), ...opts });
  a.setup();
  a.props.TRANSCRIPTS_FOLDER = 'T1'; a.props.RESULTS_FOLDER = 'R1';
  return a;
};
const driveRows = a => a.tabs._Drive.getDataRange().getValues().slice(1).map(r => ({ id: r[0], status: r[5] }));

test('the pull needs its folders in Script properties, and the weekly trigger is set once', () => {
  const a = createSheetApi({ secret: 's3' });
  a.setup();
  assert.equal(a.call('pullDrive').ok, false);
  assert.throws(() => a.run('setupDrivePull'), /TRANSCRIPTS_FOLDER/);
  a.props.TRANSCRIPTS_FOLDER = 'T1';
  a.run('setupDrivePull'); a.run('setupDrivePull');
  assert.equal(a.triggers.length, 1);
  assert.deepEqual([a.triggers[0].fn, a.triggers[0].weekDay, a.triggers[0].hour, a.triggers[0].tz], ['pullDrive', 'MONDAY', 7, 'Asia/Kolkata']);
  a.run('stopDrivePull');
  assert.equal(a.triggers.length, 0);
});

test('each new file is read once and sent with the secret; a file it cannot read is retried', () => {
  const a = api();
  const out = a.call('pullDrive');
  assert.equal(out.read, 2);
  assert.equal(a.fetches.length, 2);
  assert.equal(a.fetches[0].headers['x-holistic-secret'], 's3');
  assert.deepEqual(a.fetches.map(f => [f.body.folder, f.body.name]), [['transcripts', 'Visit notes'], ['results', 'Report.pdf']]);
  assert.match(a.fetches[1].body.text, /Sodium 133/);
  assert.equal(a.copies.length, 0, 'the temporary Google Doc copy is deleted');
  assert.deepEqual(driveRows(a).map(r => r.status), ['done', 'done', 'failed']);
  // Next week: nothing new to send; the broken one is tried again.
  a.call('pullDrive');
  assert.equal(a.fetches.length, 2);
  assert.equal(driveRows(a).filter(r => r.id === 'bad1').length, 2);
});

test('a changed file is read again; a failed send is retried next time', () => {
  const d = files();
  let fail = true;
  const a = createSheetApi({ secret: 's3', drive: d, fetch: () => (fail ? { ok: false, error: 'model busy' } : { ok: true, source: 'ai' }) });
  a.setup(); a.props.TRANSCRIPTS_FOLDER = 'T1';
  a.call('pullDrive');
  assert.deepEqual(driveRows(a).map(r => r.status), ['failed']);
  fail = false;
  a.call('pullDrive');
  assert.deepEqual(driveRows(a).map(r => r.status), ['failed', 'done']);
  d.T1[0].updated = '2026-12-20T09:00:00Z';
  a.call('pullDrive');
  assert.equal(a.fetches.length, 3);
});

test('a note the app already wrote is not sent again', () => {
  const a = api({ fetch: () => new Error('timed out') });
  a.post({ secret: 's3', action: 'note', by: 'Holistic (from Drive)', payload: { tag: TAG, text: 'FROM AN APPOINTMENT. x\nDATA: {"fileId":"doc1","modified":"2026-12-15T09:00:00.000Z"}' } });
  a.call('pullDrive');
  assert.deepEqual(a.fetches.map(f => f.body.name), ['Report.pdf']);
  assert.equal(driveRows(a).find(r => r.id === 'doc1').status, 'done');
});

const DOC = 'Dr Example, Example Clinic, 15 Dec 2026. Medicine A continue 10 mg. Sodium 133 mmol/L (135-145). Repeat sodium in 2 weeks.';

test('the digest keeps only what the file backs', () => {
  const d = cleanDigest({
    kind: 'appointment', date: '2026-12-15', who: 'Dr Example',
    summary: 'The doctor reviewed your sodium of 133 and kept Medicine A at 10 mg.',
    decided: ['Keep Medicine A at 10 mg', 'Add 50 mg of something'],
    medicines: [{ name: 'Medicine A', change: 'continue 10 mg' }, { name: 'Medicine Z', change: 'start' }],
    tests: ['Repeat sodium in 2 weeks'],
    results: [{ test: 'Sodium', value: '133', unit: 'mmol/L', range: '135-145', flag: 'low' }, { test: 'Potassium', value: '4.1', unit: 'mmol/L' }],
    next: [],
  }, DOC);
  assert.equal(d.date, '2026-12-15', 'a date counts when its year and day are in the text');
  assert.deepEqual(d.decided, ['Keep Medicine A at 10 mg']);
  assert.deepEqual(d.medicines.map(m => m.name), ['Medicine A']);
  assert.deepEqual(d.results.map(r => r.test), ['Sodium']);
  assert.equal(cleanDigest({ summary: 'Your sodium was 128.' }, DOC), null, 'an invented number and nothing else: no digest');
  const kept = cleanDigest({ kind: 'report', summary: 'A report with 40 results.', results: [{ test: 'Sodium', value: '133', unit: 'mmol/L', range: '135-145' }] }, DOC);
  assert.equal(kept.results.length, 1, 'the checked results survive a loose summary');
  assert.equal(kept.summary, 'A report. The results it holds are below.');
  assert.equal(cleanDigest({ summary: 'A visit.', date: '2026-11-03' }, DOC).date, '');
});

test('the note reads plainly, says nothing changed in her list, and carries its data', () => {
  const d = cleanDigest({ kind: 'appointment', who: 'Dr Example', date: '2026-12-15', summary: 'The doctor kept Medicine A at 10 mg.', medicines: [{ name: 'Medicine A', change: 'continue 10 mg' }], results: [{ test: 'Sodium', value: '133', unit: 'mmol/L', range: '135-145', flag: 'low' }] }, DOC);
  const n = noteFor({ folder: 'transcripts', name: 'Visit notes', fileId: 'doc1', modified: 'm1' }, d, 'ai');
  assert.equal(n.tag, 'drive');
  assert.match(n.text, /^FROM AN APPOINTMENT: Dr Example, 15 Dec 2026\. The doctor kept/);
  assert.match(n.text, /Not changed in your list until you confirm\./);
  assert.match(n.text, /Sodium 133 mmol\/L \(range 135-145\) low/);
  assert.match(n.text, /check against the report/);
  const data = JSON.parse(n.text.split('\nDATA: ')[1]);
  assert.equal(data.fileId, 'doc1');
  assert.equal(data.source, 'ai');
});

test('with no model, or a reply that fails the checks, a plain note still lands', async () => {
  const doc = { folder: 'results', name: 'Report.pdf', text: DOC, fileId: 'pdf1', modified: 'm' };
  const bad = await digest(doc, { complete: async () => ({ text: '{"summary":"Sodium 120."}' }) });
  assert.equal(bad.source, 'plain');
  assert.match(bad.note.text, /^FROM A REPORT\. A new report is in your folder/);
  const down = await digest(doc, { complete: async () => { throw new Error('no AI'); } });
  assert.equal(down.source, 'plain');
  assert.match(plainDigest({ folder: 'transcripts', text: '' }).summary, /no text could be read/);
});

test('only the Apps Script secret opens the digest endpoint', () => {
  assert.equal(secretOk('abc', 'abc'), true);
  assert.equal(secretOk('abd', 'abc'), false);
  assert.equal(secretOk('', 'abc'), false);
  assert.equal(secretOk('abc', ''), false);
});

test('her Record shows a pulled file as from an appointment or a report', async () => {
  const { historyEvents } = await import('../public/js/record-model.js');
  const note = (text) => ({ tsUTC: '2026-12-18T02:00:00.000Z', by: 'Holistic (from Drive)', tag: 'drive', text: `${text}\nFILE: x\nDATA: {}` });
  const ev = historyEvents({ notes: [note('FROM A REPORT: Example Labs. Sodium was read.'), note('FROM AN APPOINTMENT. The doctor kept Medicine A.')] });
  assert.deepEqual(ev.map(e => [e.title, e.detail]).sort(), [['From a report', 'Example Labs. Sodium was read.'], ['From your appointment', 'The doctor kept Medicine A.']]);
});

test('the manifest keeps the V8 runtime that Code.gs is written for', async () => {
  const fs = await import('node:fs');
  const m = JSON.parse(fs.readFileSync(new URL('../apps-script/appsscript.json', import.meta.url), 'utf8'));
  assert.equal(m.runtimeVersion, 'V8');
  assert.ok(m.dependencies.enabledAdvancedServices.some(s => s.serviceId === 'drive'));
});

test('list items keep one full stop, and Ellie sees every result a report held', async () => {
  const d = cleanDigest({ kind: 'report', summary: 'A report.', decided: ['Kindly correlate clinically.'], next: ['Repeat sodium in 2 weeks.'], results: Array.from({ length: 14 }, () => ({ test: 'Sodium', value: '133', unit: 'mmol/L' })) }, DOC + ' Kindly correlate clinically.');
  const n = noteFor({ folder: 'results', name: 'r.pdf', fileId: 'f', modified: 'm' }, d, 'ai');
  assert.match(n.text, /Decided: Kindly correlate clinically\.\n/);
  assert.doesNotMatch(n.text, /\.\./);
  assert.match(n.text, /and 2 more/);
  const { patientContext } = await import('../api/ask.js');
  const ctx = patientContext({ notes: [{ tsUTC: '2026-12-18T10:00:00Z', by: 'Holistic (from Drive)', tag: 'drive', text: n.text }] });
  assert.equal((ctx.match(/Sodium 133 mmol\/L/g) || []).length, 14);
});

test('reports by email: a trusted sender\'s attachment is filed and read; a stranger\'s is left alone', () => {
  const gmail = [
    { messages: [{ from: 'Dipti <her@example.com>', to: 'inbox+reports@example.com', date: '2026-12-19T08:00:00Z', subject: 'Fwd: report', attachments: [{ name: 'Report.pdf', type: 'application/pdf', text: 'Example Labs Sodium 140 mmol/L' }, { name: 'logo.png', type: 'image/png', size: 900, text: '' }] }] },
    { messages: [{ from: 'Someone <spam@example.net>', to: 'inbox+reports@example.com', subject: 'Win', body: 'Click here to claim a prize that is waiting for you now.' }] },
    { messages: [{ from: 'krish@example.com', to: 'inbox+reports@example.com', subject: 'Results in the email', body: 'Dear patient, your HbA1c is 5.8 percent, done on 15 Dec 2026.' }] },
  ];
  const drive = { R1: [] };
  const a = createSheetApi({ secret: 's3', drive, gmail });
  a.setup();
  assert.equal(a.call('pullMail').ok, false, 'needs the Results folder');
  a.props.RESULTS_FOLDER = 'R1'; a.props.MAIL_TO = 'inbox+reports@example.com'; a.props.REMINDER_TO = 'her@example.com'; a.props.SHARE_TO = 'krish@example.com';
  const out = a.call('pullMail');
  assert.equal(out.filed, 2);
  assert.equal(out.ignored, 1);
  assert.deepEqual(drive.R1.map(f => f.name), ['2026-12-19 Report.pdf', '2026-12-19 Results in the email.txt']);
  assert.match(drive.R1[1].text, /HbA1c is 5\.8/);
  assert.deepEqual(a.fetches.map(f => f.body.name), ['2026-12-19 Report.pdf', '2026-12-19 Results in the email.txt'], 'both read straight away');
  assert.deepEqual(gmail.map(t => t.labels), [['Holistic/filed'], ['Holistic/ignored'], ['Holistic/filed']]);
  // Next run: nothing new.
  assert.equal(a.call('pullMail').filed, 0);
  a.run('setupMailPull'); a.run('setupMailPull');
  assert.deepEqual(a.triggers.filter(t => t.fn === 'pullMail').map(t => t.minutes), [15]);
});

const REPORT = (id, name, date) => ({ id, from: 'her@example.com', to: 'inbox+reports@example.com', date, subject: 'Fwd: report', attachments: [{ name, type: 'application/pdf', text: 'Example Labs Sodium 140 mmol/L' }] });
const mailScript = (drive, gmail) => {
  const a = createSheetApi({ secret: 's3', drive, gmail });
  a.setup();
  Object.assign(a.props, { RESULTS_FOLDER: 'R1', MAIL_TO: 'inbox+reports@example.com', REMINDER_TO: 'her@example.com' });
  return a;
};
const names = drive => drive.R1.map(f => f.name);

test('a second report in the same email conversation is filed, once', () => {
  const thread = { messages: [REPORT('a', 'First.pdf', '2026-12-19T08:00:00Z')] };
  const drive = { R1: [] };
  const a = mailScript(drive, [thread]);
  assert.equal(a.call('pullMail').filed, 1);
  thread.messages.push(REPORT('b', 'Second.pdf', '2026-12-20T08:00:00Z'));
  assert.equal(a.call('pullMail').filed, 1);
  assert.equal(a.call('pullMail').filed, 0);
  assert.deepEqual(names(drive), ['2026-12-19 First.pdf', '2026-12-20 Second.pdf']);
  assert.deepEqual(a.fetches.map(f => f.body.name), names(drive), 'each report is read once');
});

test('the first run after the update keeps what the old script filed and finds what it missed', () => {
  // Labelled by the old script, which kept no ids. The second email came later.
  const thread = { labels: ['Holistic/filed'], messages: [REPORT('a', 'First.pdf', '2026-12-19T08:00:00Z'), REPORT('b', 'Second.pdf', '2026-12-20T08:00:00Z')] };
  const drive = { R1: [{ id: 'old', name: '2026-12-19 First.pdf', text: 'Example Labs Sodium 140 mmol/L' }] };
  const a = mailScript(drive, [thread]);
  assert.equal(a.call('pullMail').filed, 1);
  assert.deepEqual(names(drive), ['2026-12-19 First.pdf', '2026-12-20 Second.pdf']);
  // From then on the id decides, so the same file name on the same day is a new report.
  thread.messages.push(REPORT('c', 'Second.pdf', '2026-12-20T09:00:00Z'));
  assert.equal(a.call('pullMail').filed, 1);
  assert.equal(a.call('pullMail').filed, 0);
});

// Newest first, as Gmail returns them.
const inbox = n => Array.from({ length: n }, (_, i) => ({ messages: [REPORT(`r${n - i}`, `Report ${n - i}.pdf`, '2026-12-19T08:00:00Z')] }));

test('every report is filed when more than one page of conversations is waiting', () => {
  for (const n of [20, 25, 40, 45]) {
    const drive = { R1: [] };
    const a = mailScript(drive, inbox(n));
    assert.equal(a.call('pullMail').filed, n);
    assert.equal(a.call('pullMail').filed, 0);
    assert.equal(new Set(names(drive)).size, n);
  }
});

test('a late reply in a conversation beyond the first page is filed', () => {
  const gmail = inbox(30), drive = { R1: [] };
  const a = mailScript(drive, gmail);
  a.call('pullMail');
  gmail[28].messages.push(REPORT('late', 'Late.pdf', '2026-12-20T08:00:00Z'));
  assert.equal(a.call('pullMail').filed, 1);
  assert.equal(names(drive).at(-1), '2026-12-20 Late.pdf');
});

test('a backlog is read over the next mail runs, each file once, and then the runs stop', () => {
  const a = mailScript({ R1: [] }, inbox(25));
  const read = [];
  for (let i = 0; i < 7; i++) read.push(a.call('pullMail').read?.read ?? null);
  assert.deepEqual(read, [6, 6, 6, 6, 1, null, null]);
  assert.equal(new Set(a.fetches.map(f => f.body.name)).size, 25);
  assert.equal(a.fetches.length, 25);
});

test('when the app is down, the mail run does not keep asking it', () => {
  const a = createSheetApi({ secret: 's3', drive: { R1: [] }, gmail: inbox(9), fetch: () => ({ ok: false, error: 'down' }) });
  a.setup();
  Object.assign(a.props, { RESULTS_FOLDER: 'R1', MAIL_TO: 'inbox+reports@example.com', REMINDER_TO: 'her@example.com' });
  a.call('pullMail');
  assert.equal(a.fetches.length, 9);
  assert.equal(a.call('pullMail').read, null);
  assert.equal(a.fetches.length, 9);
});

test('junk mail never pushes a filed report out of the list, and is labelled once', () => {
  const junk = Array.from({ length: 450 }, (_, i) => ({ messages: [{ id: `junk${i}`, from: 'spam@example.net', to: 'inbox+reports@example.com', subject: 'Win', body: 'Click here to claim a prize that is waiting for you now.' }] }));
  const drive = { R1: [] };
  // A stranger also wrote into the conversation that holds the report.
  const gmail = [{ messages: [REPORT('a', 'First.pdf', '2026-12-19T08:00:00Z'), junk[0].messages[0]] }, ...junk];
  const a = mailScript(drive, gmail);
  assert.deepEqual([a.call('pullMail')].map(o => [o.filed, o.ignored]), [[1, 450]]);
  assert.deepEqual([a.call('pullMail')].map(o => [o.filed, o.ignored]), [[0, 0]]);
  assert.equal(a.props.MAIL_DONE, 'a');
  assert.deepEqual(gmail[0].labels, ['Holistic/filed']);
});

test('the list of emails already dealt with stays inside one script property', () => {
  const a = mailScript({ R1: [] }, [{ messages: [REPORT('new', 'New.pdf', '2026-12-20T08:00:00Z')] }]);
  a.props.MAIL_DONE = Array.from({ length: 400 }, (_, i) => String(i).padStart(16, '0')).join(',');
  assert.equal(a.call('pullMail').filed, 1);
  const ids = a.props.MAIL_DONE.split(',');
  assert.equal(ids.length, 400);
  assert.equal(ids.at(-1), 'new');
  assert.ok(a.props.MAIL_DONE.length < 9000);
});

// The clock moves by hand, so the search's "last 3 days" and "last 60 days" are real.
const clocked = gmail => {
  const at = { ms: Date.parse('2026-12-22T00:05:00+05:30') };
  const drive = { R1: [] };
  const a = createSheetApi({ secret: 's3', drive, gmail, clock: () => at.ms });
  a.setup();
  Object.assign(a.props, { RESULTS_FOLDER: 'R1', MAIL_TO: 'inbox+reports@example.com', REMINDER_TO: 'her@example.com' });
  return { a, drive, wait: minutes => { at.ms += minutes * 60e3; }, date: () => new Date(at.ms).toISOString() };
};

test('a day of mail runs stays far inside Gmail\'s daily allowance', () => {
  const junk = Array.from({ length: 450 }, (_, i) => ({ messages: [{ id: `junk${i}`, from: 'spam@example.net', to: 'inbox+reports@example.com', date: new Date(Date.parse('2026-12-21T12:00:00Z') - (i * 59 / 450) * 864e5).toISOString(), subject: 'Win', body: 'Click here to claim a prize that is waiting for you now.' }] }));
  const { a, wait } = clocked(junk);
  for (let i = 0; i < 96; i++) { a.call('pullMail'); wait(15); }
  // Opening all 60 days on every run came to 43,200; a personal account allows 20,000 reads.
  assert.ok(a.threadsOpened < 4000, `${a.threadsOpened} conversations opened in a day`);
  assert.ok(junk.every(t => t.labels.length === 1));
});

test('a new report, and a late reply in an old conversation, are filed on the next ordinary run', () => {
  const gmail = [{ messages: [REPORT('a', 'First.pdf', '2026-11-20T08:00:00Z')] }];
  const { a, drive, wait, date } = clocked(gmail);
  assert.equal(a.call('pullMail').filed, 1);
  wait(15);
  gmail[0].messages.push(REPORT('b', 'Late.pdf', date()));
  gmail.unshift({ messages: [REPORT('c', 'New.pdf', date())] });
  assert.equal(a.call('pullMail').filed, 2);
  assert.equal(names(drive).length, 3);
  wait(15);
  assert.equal(a.call('pullMail').filed, 0);
});

test('a report the ordinary runs missed is filed by the next day\'s long look', () => {
  const gmail = [];
  const { a, wait } = clocked(gmail);
  a.call('pullMail');
  gmail.push({ messages: [REPORT('old', 'Old.pdf', '2026-12-01T08:00:00Z')] });
  wait(15);
  assert.equal(a.call('pullMail').filed, 0);
  wait(24 * 60);
  assert.equal(a.call('pullMail').filed, 1);
});

test('a long look cut short is tried again the next hour, not on every run', () => {
  const cut = { messages: [{ ...REPORT('b', 'Cut.pdf', '2026-12-01T08:00:00Z'), get attachments() { throw new Error('time is up'); } }] };
  const stuck = clocked([cut]);
  stuck.a.props.MAIL_DONE = 'x';
  assert.throws(() => stuck.a.call('pullMail'), /time is up/);
  stuck.wait(15);
  assert.equal(stuck.a.call('pullMail').filed, 0, 'the ordinary run still works');
  stuck.wait(60);
  assert.throws(() => stuck.a.call('pullMail'), /time is up/);
});
