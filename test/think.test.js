// "Think it through" (lib/think.js): the model may only connect the facts;
// its words are checked, and triage stays with the rules. Invented records.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkThink, thinkThrough, THINK_SYSTEM, thinkUser, recordLevel } from '../lib/think.js';
import { picture } from '../public/js/picture-model.js';
import { mockComplete } from '../scripts/mock-ai.mjs';
import { fixture } from '../scripts/fixture.mjs';

const today = new Date().toISOString().slice(0, 10);
const items = picture(fixture(), today).slice(0, 3);
const scripted = out => async () => ({ text: JSON.stringify(out) });

test('the prompt carries every rule', () => {
  for (const rule of [/diagnosis/, /probability, a risk, a chance/, /caused/, /instruction about any medicine/, /Never reassure/, /mention it to/, /Add no new numbers/]) assert.match(THINK_SYSTEM, rule);
  assert.match(thinkUser(items), /^# Facts from her record/);
});

test('a safe write-up passes; each kind of unsafe one fails', () => {
  const ok = { connects: 'These three things sit in the same few weeks of your record.', ask: ['Dr Sample, could we look at these numbers together?'] };
  assert.deepEqual(checkThink(ok, items), []);
  const cases = {
    probability: 'This will probably settle.', risk: 'Your risk is higher now.', cause: 'Tooth pain eased because of the dose.',
    diagnosis: 'This looks like an infection.', reassurance: 'Nothing to worry about here.', instruction: 'Stop taking Medicine B.',
  };
  for (const [kind, connects] of Object.entries(cases)) assert.ok(checkThink({ connects, ask: [] }, items).includes(kind), kind);
  assert.match(checkThink({ connects: 'GGT could reach 140 next time.', ask: [] }, items).join(), /new numbers: 140/);
  assert.ok(checkThink({ connects: 'Compared with most people, this is high.', ask: [] }, items).includes('compares with others'));
  assert.deepEqual(checkThink(null, items), ['empty']);
});

test('the scripted model write-up is shown; an unsafe one falls back to the plain one', async () => {
  const good = await thinkThrough(fixture(), { complete: mockComplete, today });
  assert.equal(good.source, 'model', JSON.stringify(good.rejected));
  assert.ok(good.text.length > 40 && good.ask.length >= 1);
  const bad = await thinkThrough(fixture(), { complete: scripted({ connects: 'This is probably because of the new dose.', ask: [] }), today });
  assert.equal(bad.source, 'plain');
  assert.ok(bad.rejected.includes('probability') && bad.rejected.includes('cause'));
  assert.equal(bad.text, items.map(x => x.headline).join('\n\n'));
  const broken = await thinkThrough(fixture(), { complete: async () => { throw new Error('down'); }, today });
  assert.equal(broken.source, 'plain');
  const none = await thinkThrough(fixture(), { today });
  assert.equal(none.source, 'plain');
});

test('triage stays with the rules and can only rise', async () => {
  const canon = fixture();
  canon.notes.push({ tsUTC: new Date().toISOString(), by: 'Dipti', tag: 'symptom-log', text: 'SYMPTOM: Fever and chills since this morning' });
  assert.equal(recordLevel(canon).level, 'urgent');
  // The model saying "routine" cannot lower it.
  const r = await thinkThrough(canon, { complete: scripted({ connects: 'These sit in the same few weeks of your record.', ask: [], level: 'routine' }), today });
  assert.equal(r.level, 'urgent');
  // With no red flag in the record, the level is the rules' own.
  assert.equal((await thinkThrough(fixture(), { complete: mockComplete, today })).level, 'routine');
});
