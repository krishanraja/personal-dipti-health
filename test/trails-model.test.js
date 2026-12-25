import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../scripts/fixture.mjs';
import { localDay } from '../public/js/dipti-model.js';
import { visitThings } from '../public/js/visit-model.js';
import { trails, dayAfter, headsUp, nextTest, insight, trailsText } from '../public/js/trails-model.js';
const today = localDay(Date.now()), day = n => localDay(Date.now() - n * 86400000);
const row = (entities, x = {}) => ({ id: 'TR01', kind: 'trail', title: 'Why so tired?', entities, plain: 'Example.', ask: 'A test', askPlain: 'Can we test?', appliesWhen: 'GP', ...x });
const one = (entities, testResults) => { const c = fixture(); c.evidence.push(row(entities)); if (testResults) c.testResults = testResults; return trails(c, today)[0]; };

test('each piece is read from her record as it stands today', () => {
  const t = one('MED_A LAB_NA:low SYM_FATIGUE', [{ date: day(3), test: 'Sodium', result: '130 mmol/L', range: '136-146' }]);
  assert.deepEqual(t.steps.map(s => s.state), ['fits', 'fits', 'fits']);
  assert.equal(t.heat, 'full'); assert.equal(t.fresh.id, 'LAB_NA'); assert.match(t.say, /^All three of these are in your record\. Ask your doctor\.$/);
});
test('a result the other way cools the trail and says so', () => {
  const t = one('MED_A LAB_NA:low SYM_FATIGUE', [{ date: day(3), test: 'Sodium', result: '139 mmol/L', range: '136-146' }]);
  assert.equal(t.heat, 'cooled'); assert.match(t.say, /result does not match, so this looks less likely/);
});
test('a test never done, or long ago, is the missing piece', () => {
  assert.equal(one('MED_A LAB_NA:low SYM_FATIGUE', []).next.id, 'LAB_NA');
  const old = one('MED_A LAB_NA:low SYM_FATIGUE', [{ date: day(300), test: 'Sodium', result: '130', range: '136-146' }]);
  assert.equal(old.heat, 'open'); assert.match(old.say, /Two of these three are in your record\. Blood salt needs checking\./);
});
test('a stopped medicine is never a live piece', () => {
  assert.equal(one('MED_OLD SYM_FATIGUE').steps[0].state, 'against');
});
test('with no approved trails, her clue rows are read as trails, coolest last', () => {
  const l = trails(fixture(), today);
  assert.ok(l.length); assert.ok(l.every(t => !t.approved));
  const heat = l.map(t => t.heat); assert.equal(heat.indexOf('cooled') === -1 || heat.lastIndexOf('open') < heat.indexOf('cooled'), true);
  for (const t of l) assert.doesNotMatch(t.say, /caus|due to|because|risk/i);
  assert.deepEqual(trails(null), []);
});
test('the day after is only spoken of with enough days and a real gap', () => {
  const ci = (n, bad, tired) => ({ tsUTC: new Date(Date.now() - n * 86400000).toISOString(), tooth: '0', abdomen: bad ? '8' : '0', fatigue: tired ? '8' : '0', sleep: 'good' });
  const seq = [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]; // tummy days, oldest first
  const c = { evidence: fixture().evidence, checkins: seq.map((b, i) => ci(seq.length - 1 - i, b, seq[i - 1])) };
  const l = dayAfter(c, today).find(x => x.a === 'SYM_RUQ' && x.b === 'SYM_FATIGUE');
  assert.deepEqual([l.n, l.all, l.other], [4, 4, 0]);
  assert.match(headsUp(c, today).line, /^You had tummy pain today\. After days like this, you had tiredness the next day 4 times out of 4\./);
  assert.deepEqual(dayAfter({ evidence: c.evidence, checkins: c.checkins.slice(-4) }, today), []);
});

test('a test is never called missing when it was done, and an unknown one is left out', () => {
  const na = { date: day(3), test: 'Lymphocytes', result: '30 %', range: '20-40' };
  assert.equal(one('MED_A LAB_LYM:high SYM_FATIGUE', [na]).steps[1].state, 'against');
  assert.deepEqual(one('MED_A LAB_NOPE:high SYM_FATIGUE', []).steps.map(s => s.id), ['MED_A', 'SYM_FATIGUE']);
  assert.equal(one('MED_A LAB_IGG:high SYM_FATIGUE', []).next.label, 'IgG');
});
test('a trail can carry its own line instead of the lab range', () => {
  const f = v => one('MED_A LAB_FERR:<75', [{ date: day(9), test: 'Ferritin', result: `${v} ng/mL`, range: '13-150' }]).steps[1];
  assert.equal(f(40).state, 'fits'); assert.match(f(40).fact, /under 75$/); assert.equal(f(90).state, 'against');
});
test('a feeling is counted against the days she noted, not the calendar', () => {
  const c = fixture(); c.checkins = c.checkins.slice(-4); c.notes = []; c.evidence.push(row('MED_A SYM_FATIGUE'));
  assert.doesNotMatch(trails(c, today)[0].steps[1].fact, /last 14 days/);
});
test('the test that would tell most is the missing piece on the most trails', () => {
  const c = fixture(); c.testResults = [];
  c.evidence.push(row('MED_A LAB_NA:low SYM_FATIGUE'), row('MED_A LAB_NA:low', { id: 'TR02' }), row('MED_A LAB_CK:high', { id: 'TR03' }));
  const l = trails(c, today), n = nextTest(l);
  assert.equal(n.id, 'LAB_NA'); assert.equal(n.trails.length, 2); assert.equal(nextTest([]), null);
});
test('Today leads with the trail a new result touched, and Ellie is told what does not fit', () => {
  const c = fixture(); c.evidence.push(row('MED_A LAB_NA:low SYM_FATIGUE', { text: 'It began earlier' }));
  c.testResults = [{ date: day(3), test: 'Sodium', result: '130 mmol/L', range: '136-146' }];
  const i = insight(c, today); assert.equal(i.kind, 'fresh'); assert.equal(i.trail, 'TR01'); assert.match(i.kick, /^New result: /);
  const t = trailsText(c, today); assert.match(t, /\[TR01\]/); assert.match(t, /Why it might be something else: It began earlier\./);
  assert.equal(insight({ ...c, evidence: [], checkins: [], notes: [] }, today), null);
});
test('up to three things go to the doctor, and a cooled trail stays home', () => {
  const c = fixture(); c.testResults = [{ date: day(3), test: 'Sodium', result: '139 mmol/L', range: '136-146' }];
  c.evidence.push(row('MED_A LAB_NA:low SYM_FATIGUE'), row('MED_A SYM_FATIGUE', { id: 'TR02' }));
  const v = visitThings(c, today); assert.ok(v.length <= 3); assert.deepEqual(v.filter(x => x.trail).map(x => x.trail.id), ['TR02']);
});

test('a trail read from a clue never asks again for a test that is back', () => {
  const c = fixture(), clue = { id: 'HYP_SODIUM', kind: 'hypothesis', title: 'Clue: salt', entities: 'HYP_SODIUM MED_A SYM_FATIGUE' };
  c.evidence.push(clue); c.testResults = [];
  const t = () => trails(c, today).find(x => x.id === 'HYP_SODIUM');
  if (!t()) return assert.fail('no trail from the clue');
  assert.doesNotMatch(t().settle, /view of/);
  c.testResults = [{ date: day(3), test: 'Sodium', result: '139 mmol/L', range: '136-146' }];
  assert.match(t().settle, /^Your doctor’s view of Sodium 139/);
});
