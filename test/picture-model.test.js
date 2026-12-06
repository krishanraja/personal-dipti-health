// The picture (public/js/picture-model.js): one ranked view of her record.
// Invented records only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { picture, top, slope, together, lastContact, unsafeWords, plainWriteUp, UNSAFE } from '../public/js/picture-model.js';
import { fixture } from '../scripts/fixture.mjs';

const TODAY = '2026-12-04';
const DAY = 86400000;
const at = (daysAgo, h = 9) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - daysAgo * DAY + h * 3600000).toISOString();
const ci = (daysAgo, s = {}) => ({ tsUTC: at(daysAgo), tsLocal: '', by: 'Dipti', tooth: '3', abdomen: '3', fatigue: '5', sleep: 'ok', bowels: 'normal', mood: 'ok', verdict: '', notes: '', ...s });
const base = extra => ({ priorities: [], clinicians: [], questions: [], notes: [], changelog: [], testResults: [], checkins: [], medications: [], appointments: [], ...extra });

test('slope is the least-squares line', () => {
  assert.equal(slope([{ x: 0, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 3 }]), 1);
  assert.equal(slope([{ x: 0, y: 5 }]), 0);
});

test('an easing score is projected a week on, by arithmetic, in her own words', () => {
  const checkins = [12, 10, 8, 6, 4, 2].map((d, i) => ci(d, { tooth: String(8 - i) }));
  const [it] = picture(base({ checkins }), TODAY).filter(x => x.id === 'trend:tooth');
  assert.ok(it, 'a trajectory');
  assert.match(it.headline, /^Tooth pain has come down about \d points? a week\. If this pace holds, it would be near \d+ by 11 Dec\.$/);
  assert.equal(it.horizon, 'week');
  assert.equal(it.evidence.length, 6);
  assert.ok(it.evidence.every(e => e.startsWith('checkin:')));
  assert.equal(it.figure, '3');
});

test('a rising score says only to mention it, to the doctor who looks after it', () => {
  const checkins = [12, 10, 8, 6, 4, 2].map((d, i) => ci(d, { fatigue: String(3 + i) }));
  const priorities = [{ id: 'P3', title: 'Tiredness', status: 'now', askWhom: 'Dr Placeholder (endocrine)' }];
  const it = picture(base({ checkins, priorities }), TODAY).find(x => x.id === 'trend:fatigue');
  assert.match(it.headline, /has gone up about \d points? a week\. If this pace holds, it would be near \d+ by 11 Dec\. Mention it to Dr Placeholder\.$/);
  assert.equal(it.horizon, 'now');
  assert.equal(it.bears.priority, 'P3');
});

test('a small wobble is not a trajectory', () => {
  const checkins = [12, 10, 8, 6, 4, 2].map((d, i) => ci(d, { tooth: String(4 + (i % 2)) }));
  assert.equal(picture(base({ checkins }), TODAY).filter(x => x.kind === 'trajectory').length, 0);
});

test('a result moving away from its range: the next is the last plus the average step', () => {
  const testResults = [['2026-04-10', '80'], ['2026-06-10', '90'], ['2026-10-05', '100']].map(([date, v]) => ({ date, test: 'GGT', result: `${v} U/L`, range: '5-38' }));
  const clinicians = [{ name: 'Dr Sample', role: 'Gastroenterologist', owns: 'Tummy pain, liver' }];
  const it = picture(base({ testResults, clinicians }), TODAY).find(x => x.id === 'result:ggt');
  assert.match(it.headline, /^GGT has gone up at each of your last 3 tests \(80 to 100\)\. If this pace holds, the next would be near 110; the usual range is 5 to 38\. Mention it to Dr Sample\.$/);
  assert.equal(it.horizon, 'appointment');
  assert.equal(it.consequence, 3);
  assert.deepEqual(it.evidence, ['result:GGT:2026-04-10', 'result:GGT:2026-06-10', 'result:GGT:2026-10-05']);
});

test('things that come within two days of each other, three times or more', () => {
  const days = [26, 20, 14, 8, 2];
  const checkins = [];
  for (let d = 27; d >= 1; d--) checkins.push(ci(d, { sleep: days.includes(d) ? 'poor' : 'ok', fatigue: days.includes(d + 1) || days.includes(d) ? '8' : '5' }));
  const items = together(base({ checkins }), TODAY);
  const it = items.find(x => x.id === 'together:high-fatigue+sleep');
  assert.ok(it);
  assert.match(it.headline, /^Higher tiredness and poor sleep have come within 2 days of each other \d times in the last 4 weeks\.$/);
  // Twice is not a pattern.
  const two = checkins.map(c => ({ ...c, sleep: 'ok', fatigue: '5' }));
  two[1] = { ...two[1], sleep: 'poor', fatigue: '8' }; two[10] = { ...two[10], sleep: 'poor', fatigue: '8' };
  assert.equal(together(base({ checkins: two }), TODAY).length, 0);
});

test('before and after a medicine change: "after", never "because"', () => {
  const checkins = [];
  for (let d = 20; d >= 1; d--) checkins.push(ci(d, { tooth: d > 10 ? '7' : '4' }));
  const changelog = [{ ts: at(10, 12), tab: 'Medications', key: 'Medicine B.dose', old: '10 mg', new: '20 mg' }];
  const medications = [{ name: 'Medicine B', generic: 'betamine', status: 'current' }];
  const it = picture(base({ checkins, changelog, medications }), TODAY).find(x => x.kind === 'after');
  assert.match(it.headline, /^After the Medicine B dose went from 10 mg to 20 mg on 24 Nov, tooth pain averaged 4 over the next week, from 7 the week before \(7 and 7 check-ins\)\. Other things change too\.$/);
  assert.ok(it.evidence.includes(`med:2026-11-24`));
  assert.doesNotMatch(it.headline, /because|caused/i);
});

test('what has changed since she last saw a doctor', () => {
  const clinicians = [{ name: 'Dr Sample', role: 'Gastroenterologist', owns: 'Tummy pain, liver', lastSeen: '2026-10-20' }];
  const testResults = [{ date: '2026-11-02', test: 'GGT', result: '96 U/L', range: '5-38' }];
  const appointments = [{ id: 'A1', date: '2026-12-16', time: '10:30', with: 'Dr Sample (gastro)', status: 'booked' }];
  const checkins = [9, 7, 5, 3].map(d => ci(d, { abdomen: '4' }));
  const it = picture(base({ clinicians, testResults, appointments, checkins }), TODAY).find(x => x.kind === 'since');
  assert.equal(it.headline, 'Since you last saw Dr Sample (20 Oct): 1 new result and tummy pain has averaged 4 over 4 check-ins. Worth taking to your visit on 16 Dec.');
  assert.equal(it.horizon, 'appointment');
  assert.equal(lastContact(base({ clinicians, appointments: [{ id: 'A0', date: '2026-11-01', with: 'Dr Sample', status: 'done' }] }), 'Dr Sample', TODAY), '2026-11-01');
});

test('a question waiting on a result, and questions with no visit booked', () => {
  const questions = [
    { id: 'Q3', question: 'What did the stool tests show?', askWhom: 'Dr Sample (gastro)', priority: '2', status: 'open' },
    { id: 'Q1', question: 'Would a crown protect the tooth?', askWhom: 'Dr Example (dentist)', priority: '1', status: 'open' },
  ];
  const notes = [{ tsUTC: at(20), by: 'Krish', tag: 'record', text: 'REPORTED: Example tummy check; stool tests ordered.' }];
  const items = picture(base({ questions, notes }), TODAY);
  const q3 = items.find(x => x.id === 'blocked:Q3');
  assert.match(q3.headline, /^Your question "What did the stool tests show\?" is waiting on the stool test result\./);
  assert.deepEqual(q3.evidence, ['question:Q3', 'due:result:stool']);
  const dr = items.find(x => x.id === 'blocked:Dr Example');
  assert.equal(dr.headline, '1 question is waiting for Dr Example, and no visit with them is booked.');
});

test('every item carries a headline, evidence, what it bears on, a horizon and a score', () => {
  const items = picture(fixture(), new Date().toISOString().slice(0, 10));
  assert.ok(items.length >= 3);
  for (const x of items) {
    assert.ok(x.headline && x.evidence.length && x.bears && ['now', 'week', 'appointment'].includes(x.horizon), x.id);
    assert.equal(x.score, Math.round(x.consequence * x.novelty * x.quality * 10) / 10, x.id);
  }
  // Ranked by score, and the top three are about three different things.
  items.slice(1).forEach((x, i) => assert.ok(items[i].score >= x.score));
  const t = top(fixture(), new Date().toISOString().slice(0, 10));
  assert.equal(new Set(t.map(x => x.area || x.id)).size, t.length);
});

test('a run of bad days leads the picture', () => {
  const checkins = [5, 3, 1].map(d => ci(d, { tooth: '9' }));
  const [first] = picture(base({ checkins }), TODAY);
  assert.equal(first.kind, 'run');
  assert.equal(first.horizon, 'now');
});

test('an empty record has an empty picture', () => {
  assert.deepEqual(picture({}, TODAY), []);
  assert.equal(plainWriteUp([]).text, 'Nothing in your record stands out right now.');
});

/* ---------- wording ---------- */
const BAD = {
  diagnosis: ['This could be a diagnosis of something', 'It looks like an infection', 'A sign of liver disease'],
  risk: ['Your risk is higher', 'There is some danger here'],
  probability: ['There is a chance it will rise', 'It is likely to fall', 'It will probably settle', 'About 40% of people', 'The odds are low'],
  cause: ['It went down because of the dose', 'The new tablet caused this', 'This is due to sleep'],
  reassurance: ['Nothing to worry about', "Don't worry, you're fine"],
  instruction: ['Stop taking Medicine A for now', 'Increase the dose to 20 mg', 'You should book a scan', 'Make sure you rest'],
  dash: ['Tooth pain — easing'],
};
test('the wording check catches every banned kind of word', () => {
  for (const [kind, lines] of Object.entries(BAD)) for (const l of lines) assert.ok(unsafeWords(l).includes(kind), `${kind}: ${l}`);
  assert.ok(UNSAFE.length >= 7);
  assert.deepEqual(unsafeWords('Tooth pain has come down about 2 points a week. Mention it to Dr Example.'), []);
});

test('no item in any record ever uses a banned word', () => {
  const records = [fixture()];
  // A busy record: every kind of item at once.
  const checkins = [];
  for (let d = 27; d >= 1; d--) checkins.push(ci(d, { sleep: d % 6 === 2 ? 'poor' : 'ok', fatigue: String(d % 6 === 2 || d % 6 === 1 ? 8 : 3 + Math.floor((27 - d) / 6)), tooth: String(Math.max(1, 9 - Math.floor((27 - d) / 3))), mood: d < 4 ? 'very-low' : 'ok' }));
  records.push(base({
    checkins,
    changelog: [{ ts: at(10, 12), tab: 'Medications', key: 'Medicine B.dose', old: '10 mg', new: '20 mg' }, { ts: at(15, 12), tab: 'Medications', key: 'Medicine C', old: '(none)', new: 'current' }],
    medications: [{ name: 'Medicine B', generic: 'betamine', status: 'current' }, { name: 'Medicine C', generic: 'gammacet', status: 'current' }],
    testResults: [['2026-04-10', '6.4'], ['2026-07-10', '6.1'], ['2026-10-05', '5.9']].map(([date, v]) => ({ date, test: 'HbA1c', result: `${v} %`, range: '4.2-5.7' })),
    clinicians: [{ name: 'Dr Placeholder', role: 'Endocrinologist', owns: 'Steroids, sugar, tiredness', lastSeen: '2026-10-01' }],
    questions: [{ id: 'Q4', question: 'Should I have an adrenal test?', askWhom: 'Dr Placeholder (endocrine)', status: 'open' }],
  }));
  for (const r of records) for (const today of [TODAY, new Date().toISOString().slice(0, 10)]) {
    const items = picture(r, today);
    for (const x of items) assert.deepEqual(unsafeWords(x.headline), [], x.headline);
    const w = plainWriteUp(items.slice(0, 3));
    assert.deepEqual(unsafeWords(`${w.text} ${w.ask.join(' ')}`), []);
  }
});

test('names and words with pattern characters never break the picture', () => {
  const f = fixture();
  f.clinicians.push({ name: 'Dr C++ (ENT', role: 'ENT [head] & neck', owns: 'Ears (left), *throat*, ?', lastSeen: '2026-10-01' });
  f.priorities[0].askWhom = 'Dr Example (dentist) / Dr B+ (oral surgeon)';
  f.questions.push({ id: 'Q9', question: 'What about the scan (CT)?', askWhom: 'Dr C++ (ENT', status: 'open' });
  f.appointments.push({ id: 'A9', date: '2026-12-20', time: '', with: 'Dr C++ (ENT', status: 'booked' });
  assert.doesNotThrow(() => picture(f, TODAY));
  assert.ok(picture(f, TODAY).length > 0);
});

test('one part failing leaves the rest of the picture', () => {
  const f = fixture();
  f.clinicians = [{ get name() { throw new Error('bad row'); } }];
  assert.doesNotThrow(() => picture(f, new Date().toISOString().slice(0, 10)));
});
