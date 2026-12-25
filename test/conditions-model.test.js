import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../scripts/fixture.mjs';
import { conditionList, zoom, linksFor, groupOf, shortName, countLine, linkStory, labelFor } from '../public/js/conditions-model.js';

const canon = fixture();

test('groups: long-term, being watched, settled; older status words still work', () => {
  assert.equal(groupOf('long-term'), 'long-term');
  assert.equal(groupOf('active'), 'watching');
  assert.equal(groupOf('resolved'), 'settled');
  assert.deepEqual(conditionList(canon).map(g => g.label), ['Long-term', 'Looked after', 'Settled']);
});

test('short name is the first AlsoCalled name, else the name without brackets', () => {
  assert.equal(shortName({ name: 'X', aliases: 'Short; other' }), 'Short');
  assert.equal(shortName({ name: 'Low thing (not formally diagnosed)' }), 'Low thing');
});

test('links come from interaction rows that name the condition, with everyday labels', () => {
  const l = linksFor(canon, 'COND_EX1');
  assert.deepEqual(l.map(x => x.label), ['Medicine A', 'Medicine B', 'Old medicine E (stopped)', 'GGT', 'Liver finding', 'Tiredness']);
  assert.equal(l.find(x => x.id === 'COND_EX2').kind, 'condition');
  assert.equal(countLine(l), '3 medicines · 1 result · 1 condition · 1 symptom');
  // The technical question never shows; the plain one does.
  const s = linkStory(l.find(x => x.id === 'MED_A'));
  assert.match(s.plain, /affect each other/);
  assert.equal(s.ask, 'What should I do with Medicine A when I am unwell?');
});

test('lists of possible causes never become links', () => {
  // MAP_SYM_FATIGUE names SYM_FATIGUE and MED_B, but it is a symptom_attribution row.
  const l = linksFor(canon, 'SYM_FATIGUE');
  assert.ok(!l.some(x => x.id === 'MED_B'));
  assert.deepEqual(l.map(x => x.id), ['MED_A', 'COND_EX1']);
});

test('an entity with no label is left out, never shown as a code', () => {
  const c = { ...canon, evidence: [...canon.evidence, { id: 'IX9', kind: 'interaction', entities: 'COND_EX3 MED_UNKNOWN', plain: 'p' }] };
  assert.equal(labelFor(c, 'MED_UNKNOWN'), null);
  assert.equal(linksFor(c, 'COND_EX3').length, 0);
});

test('zoom: one condition with its medicines, results, doctor, questions and priority', () => {
  const z = zoom(canon, 'COND_EX1');
  assert.equal(z.short, 'Autoimmune example');
  assert.deepEqual(z.meds.map(m => m.med.name), ['Medicine A', 'Medicine B']); // the stopped one is not listed as taken
  assert.deepEqual(z.results.map(r => r.key), ['ggt']);
  const tooth = zoom(canon, 'COND_EX3');
  assert.equal(tooth.priority?.n, 1);
  assert.equal(tooth.links.length, 0);
  assert.equal(zoom(canon, 'nope'), null);
});

test('a condition without a Key still opens, with no links', () => {
  const c = { ...canon, conditions: [{ name: 'Typed in by hand', status: '' }] };
  const [g] = conditionList(c);
  assert.equal(g.label, 'Looked after');
  const z = zoom(c, g.items[0].id);
  assert.equal(z.short, 'Typed in by hand');
  assert.equal(z.links.length, 0);
});

test('care areas: every condition in exactly one area; only live priorities are "now"', async () => {
  const { careAreas, todayLine } = await import('../public/js/care-model.js');
  const c = {
    conditions: [
      { key: 'COND_A', name: 'Tooth pain', status: 'watching', aliases: 'Tooth pain' },
      { key: 'COND_B', name: 'Fatty liver', status: 'watching' },
      { key: 'COND_C', name: 'Vitamin D low', status: 'settled' },
      { key: 'COND_D', name: 'Insomnia', status: 'long-term' },
    ],
    priorities: [{ id: 'P1', rank: '1', title: 'Tooth pain', status: 'now', nextStep: 'Book a specialist' }, { id: 'P2', rank: '2', title: 'Old', status: 'done' }],
    clinicians: [{ name: 'Dr Lab', role: 'Lab', owns: 'Fatty liver tests' }],
  };
  const areas = careAreas(c);
  assert.equal(areas.flatMap(a => a.conditions).length, 4);
  assert.deepEqual(areas.filter(a => a.now).map(a => a.id), ['teeth']);
  assert.equal(areas[0].tag.text, 'Being looked into');
  assert.equal(areas.find(a => a.id === 'gut').doctor, ''); // a lab never "looks after" her
  assert.equal(areas.find(a => a.id === 'everyday').conditions[0].tag.text, 'Settled');
  assert.equal(areas.find(a => a.id === 'mind').conditions[0].tag.text, 'Long-term');
  assert.equal(todayLine(c), 'One thing is being looked into this week. Everything else is known and looked after.');
});

test('the story so far: notes about an area, newest first, whatever form the date is in', async () => {
  const { storyFor } = await import('../public/js/care-model.js');
  const c = {
    conditions: [{ key: 'COND_T', name: 'Tooth pain', status: 'watching', notes: 'Scan showed a hairline crack.', updated: 'Fri Oct 23 2026 00:00:00 GMT+0100' }],
    notes: [
      { tsUTC: '2026-10-24T08:00:00Z', by: 'Dipti', tag: '', text: 'Root canal started; the tooth still hurts. Suspected non-dental pain.' },
      { tsUTC: '2026-10-24T09:00:00Z', by: 'Dipti', tag: 'meds-taken', text: 'MEDS: taken, tooth fine' },
      { tsUTC: '2026-10-22T09:00:00Z', by: 'Dipti', tag: 'concern', text: 'CONCERN: Why does my tooth hurt?' },
      { tsUTC: '2026-10-20T09:00:00Z', by: 'Krish', tag: 'dipti-says', text: 'DIPTI SAYS: Tummy pain after dinner' },
    ],
  };
  const s = storyFor(c, 'teeth');
  assert.deepEqual(s.map(x => x.title), ['You added', 'About tooth pain']);
  assert.match(s[0].text, /^Root canal started/);
  assert.deepEqual(storyFor(c, 'gut').map(x => x.text), ['Tummy pain after dinner']);
});
