// What's new: shown once, newest only, never weeks late, and in plain calm words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dueNews, NEWS } from '../public/js/whatsnew.js';
import { unsafeWords } from '../public/js/picture-model.js';

const at = d => Date.parse(`${d}T09:00:00Z`);
const news = [{ id: '2026-12-06', title: 'T', items: [] }];

test('shown when never seen', () => assert.equal(dueNews({ seenId: '', now: at('2026-12-07'), news })?.id, '2026-12-06'));
test('not shown again once seen', () => assert.equal(dueNews({ seenId: '2026-12-06', now: at('2026-12-07'), news }), null));
test('a newer note shows after an older one was seen', () => assert.equal(dueNews({ seenId: '2026-11-01', now: at('2026-12-07'), news })?.id, '2026-12-06'));
test('dropped after two weeks rather than shown late', () => assert.equal(dueNews({ seenId: '', now: at('2026-12-25'), news }), null));
test('the newest note is first and dated', () => assert.match(NEWS[0].id, /^\d{4}-\d{2}-\d{2}$/));
test('the words are plain: no dashes between clauses, nothing unsafe', () => {
  for (const n of NEWS) for (const [, h, b] of n.items) {
    const t = `${h} ${b}`;
    assert.doesNotMatch(t, /[—–]/, t);
    assert.deepEqual(unsafeWords(t), [], t);
  }
});
