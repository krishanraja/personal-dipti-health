// One thing today and For your next visit (mock s1, D87): Today shows one
// thing at a time in a fixed order, "Not now" sets one aside for the day,
// and the Doctors tab gathers three things to take. Invented records only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nowQueue, thenLine, resultThing } from '../public/js/now-model.js';
import { visitThings, movedMost, visitText } from '../public/js/visit-model.js';
import { cardLabel } from '../public/js/metrics.js';
import { fixture } from '../scripts/fixture.mjs';
import { localDay } from '../public/js/dipti-model.js';

const today = localDay(Date.now());

test('the queue runs in a fixed order, a result first when one has moved away', () => {
  const q = nowQueue(fixture(), { today });
  assert.deepEqual(q.map(x => x.kind), ['result', 'signal', 'signal', 'step', 'due', 'facts', 'checkin']);
  assert.equal(q[0].title, 'Your liver tests went up again on 5 Oct.');
  assert.equal(q[0].sub, 'Worth showing Dr Sample soon.');
  assert.equal(thenLine(q[1]), 'Then one quick question, when you like.');
});

test('the folder and a bad run lead; "Not now" sets one aside for the day', () => {
  const lead = [{ id: 'folder', kind: 'folder', then: 'a look at your folder' }];
  const q = nowQueue(fixture(), { today, lead, skip: ['result:ggt', 'signal:afternoon_dip'] });
  assert.deepEqual(q.slice(0, 3).map(x => x.id), ['folder', 'signal:dizzy_standing', 'step:P1']);
});

test('a result already on her questions is not asked again', () => {
  const c = fixture();
  const r = nowQueue(c, { today })[0];
  c.questions.push({ question: r.ask, askWhom: r.askWhom, status: 'open' });
  assert.notEqual(nowQueue(c, { today })[0].kind, 'result');
});

test('a result moving towards its range is never "one thing today"', () => {
  assert.equal(resultThing({ kind: 'trajectory', direction: 'towards', id: 'result:ggt', title: 'GGT: down' }), null);
  assert.equal(resultThing({ kind: 'after', id: 'after:1' }), null);
});

test('three things to take: the result that moved, then her trails', () => {
  const things = visitThings(fixture(), today);
  assert.deepEqual(things.map(t => t.kind), ['result', 'trail']);
  assert.equal(things[0].title, 'Your liver tests went up again');
  assert.equal(things[0].fact, 'GGT 100 on 5 Oct, up at each of 3 tests.');
  assert.equal(things[0].test.key, 'ggt');
  // The fixture's sodium came back in range, so that trail has cooled and stays home.
  assert.ok(things.every(t => t.key !== 'HYP_SODIUM'));
  const m = movedMost(fixture(), today);
  assert.equal(m.line, '80 in April, 90 in June, and 100 in October.');
  assert.match(visitText(things, { date: '2026-12-30', with: 'Dr Sample' }), /^For my visit on 2026-12-30 with Dr Sample:\n1\. Your liver tests went up again\. GGT 100 on 5 Oct, up at each of 3 tests\. Can we look at my liver tests\?/);
});

test('a result still outside its range is never labelled "Improving"', () => {
  const lab = cardLabel({ flag: 'low', direction: 'better', trend: 'up' });
  assert.equal(lab.text, 'Below range');
});
