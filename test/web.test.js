import test from 'node:test';
import assert from 'node:assert/strict';
import { toolsets, BLOCKED_DOMAINS, isTrusted, hostOf } from '../lib/ai.js';

test('search is open, minus forums, social media, sellers and misinformation sites', () => {
  const [first] = toolsets();
  for (const t of first.tools) {
    assert.equal(t.allowed_domains, undefined, `${t.type} must not be limited to a list`);
    assert.deepEqual(t.blocked_domains, BLOCKED_DOMAINS);
  }
  for (const d of ['reddit.com', 'quora.com', 'facebook.com', 'amazon.in', 'mercola.com']) assert.ok(BLOCKED_DOMAINS.includes(d), d);
  assert.ok(BLOCKED_DOMAINS.length <= 64, 'the API takes at most 64 domains');
});
test('plain web tools first (no code-execution sifting), falling back to plainer ones, then none', () => {
  const sets = toolsets();
  assert.deepEqual(sets[0].tools.map(t => t.type), ['web_search_20250305', 'web_fetch_20250910']);
  assert.ok(!sets.flatMap(s => s.tools).some(t => /2026/.test(t.type)), 'no dynamic-filtering versions');
  assert.deepEqual(sets.at(-1).tools, []);
  assert.equal(sets[0].tools[0].max_uses, 3);
  assert.equal(sets[0].tools[1].max_uses, 1);
  assert.equal(sets[0].tools[0].user_location.country, 'IN');
});
test('trusted means a health body, government, university, major hospital or journal', () => {
  for (const u of ['https://www.nhs.uk/a', 'https://pubmed.ncbi.nlm.nih.gov/1', 'https://main.mohfw.gov.in/', 'https://www.who.int/x', 'https://www.apollohospitals.com/y', 'https://www.ox.ac.uk/z']) assert.ok(isTrusted(u), u);
  for (const u of ['https://www.healthline.com/a', 'https://example.org/b', 'not a url']) assert.ok(!isTrusted(u), u);
  assert.equal(hostOf('https://www.nice.org.uk/guidance'), 'nice.org.uk');
});
