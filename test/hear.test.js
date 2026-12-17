// "What I heard" (lib/hear.js): the model only sorts what she said; every
// field is checked, tablets must be on her list, triage stays with the rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanHeard, hear, HEAR_SYSTEM, hearUser, plainHeard, PLAIN_REFLECTION } from '../lib/hear.js';
import { mockComplete } from '../scripts/mock-ai.mjs';
import { fixture } from '../scripts/fixture.mjs';

const canon = fixture();
const said = 'Tooth was eight when I bit. Chakkar aaya jab utthi. I took Medicine A at nine.';

test('the prompt carries the rules and her tablet list', () => {
  for (const rule of [/Use only what she said/, /chakkar/, /No advice/, /only names from her list/]) assert.match(HEAR_SYSTEM, rule);
  assert.match(hearUser(said, canon), /Medicine A/);
});

test('unknown keys, bad scores and tablets she did not mention are dropped', () => {
  const out = cleanHeard({
    reflection: 'You should stop Medicine B.',
    feelings: ['Worn out', 'Worried', 'Tired', 'Low', 'Extra'],
    symptoms: [{ key: 'SYM_TOOTH', label: 'Tooth', score: 14 }, { key: 'SYM_MADE_UP', label: 'x' }, { key: 'SYM_TOOTH', label: 'again' }, { key: 'SYM_DIZZY', label: 'Dizzy', score: 'n/a' }],
    tablets: [{ name: 'Medicine A', time: '9:00' }, { name: 'Medicine B' }, { name: 'Wonderpill' }],
    worries: [{ text: 'Will they take the tooth out?', askWhom: 'tooth doctor' }],
    signals: { dizzy_standing: 'yes', leg_urge: 'maybe', unknown: 'yes' },
  }, canon, said);
  assert.equal(out.reflection, PLAIN_REFLECTION, 'unsafe reflection replaced');
  assert.equal(out.feelings.length, 4);
  assert.deepEqual(out.symptoms.map(s => [s.key, s.score]), [['SYM_TOOTH', 10], ['SYM_DIZZY', null]]);
  assert.deepEqual(out.tablets.map(t => t.name), ['Medicine A'], 'B was not said; Wonderpill is not on her list');
  assert.deepEqual(out.signals, { dizzy_standing: 'yes' });
  assert.equal(out.worries[0].askWhom, 'tooth doctor');
});

test('end to end with the scripted model, triage from her words', async () => {
  const out = await hear(said, canon, { complete: mockComplete });
  assert.equal(out.source, 'ai');
  assert.ok(out.symptoms.some(s => s.key === 'SYM_DIZZY' && s.said === 'chakkar'));
  assert.equal(out.triage.level, 'routine');
  const urgent = await hear('my face is swelling up near the eye from the tooth', canon, { complete: mockComplete });
  assert.notEqual(urgent.triage.level, 'routine');
});

test('when the model fails, her words still become a plain note', async () => {
  const out = await hear('headache and chakkar today', canon, { complete: async () => { throw new Error('down'); } });
  assert.equal(out.source, 'rules');
  assert.deepEqual(out.symptoms.map(s => s.key).sort(), ['SYM_DIZZY', 'SYM_HEADACHE']);
  assert.deepEqual(plainHeard('').symptoms, []);
});
