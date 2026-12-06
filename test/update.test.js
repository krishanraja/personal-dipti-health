// Quiet updates: reload only for a real newer version, and never mid-task.
import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldReload } from '../public/js/update.js';

test('a newer version reloads when nothing is open', () => assert.equal(shouldReload({ current: 'a1', latest: 'b2', busy: false }), true));
test('the same version does not reload', () => assert.equal(shouldReload({ current: 'a1', latest: 'a1', busy: false }), false));
test('never in the middle of something', () => assert.equal(shouldReload({ current: 'a1', latest: 'b2', busy: true }), false));
test('an unknown or local version never reloads', () => {
  assert.equal(shouldReload({ current: null, latest: 'b2', busy: false }), false);
  assert.equal(shouldReload({ current: 'dev', latest: 'b2', busy: false }), false);
  assert.equal(shouldReload({ current: 'a1', latest: null, busy: false }), false);
});
