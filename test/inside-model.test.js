import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../scripts/fixture.mjs';
import { localDay } from '../public/js/dipti-model.js';
import { feltDays, graph, web, insideSay, firstFocus, choices, shared, whyLine, NOT_CAUSE, seenLine, hitFor, MAX_NODES, MAX_LINKS, MAX_DIRECT } from '../public/js/inside-model.js';
import { labelFor } from '../public/js/conditions-model.js';
const today = localDay(Date.now()), at = n => new Date(Date.now() - n * 86400000).toISOString();

test('felt days count answers she gave, never a no', () => {
  const f = feltDays({ notes: [{ tsUTC: at(1), tag: 'signal', text: 'x\nDATA: {"signal":"dizzy_standing","answer":"no"}' }, { tsUTC: at(2), tag: 'signal', text: 'x\nDATA: {"signal":"dizzy_standing","answer":"very"}' }], checkins: [{ tsUTC: at(3), tooth: '8', abdomen: '', fatigue: '5', sleep: 'poor' }] }, today);
  assert.equal(f.days.SYM_DIZZY.filter(Boolean).length, 1);
  assert.ok(f.days.SYM_TOOTH.includes('on')); assert.ok(f.days.SYM_FATIGUE.includes('half'));
  assert.ok(f.days.SYM_INSOM.includes('on')); assert.equal(f.days.SYM_RUQ, undefined); assert.equal(f.noted.size, 1);
});
test('no effect is ever shown without an approved row in the Sheet', () => {
  const c = fixture();
  assert.equal(graph(c, today).links.filter(l => l.type === 'effect').length, 2);
  c.evidence = c.evidence.filter(r => r.kind !== 'effect');
  const g = graph(c, today);
  assert.equal(g.links.filter(l => l.type === 'effect').length, 0);
  assert.ok(g.links.some(l => l.type === 'linked'));
  for (const l of g.links) if (l.type === 'linked') { const e = l.row.entities.split(' '); assert.ok(e.includes(l.a) && e.includes(l.b)); }
});
test('an effect row never renames the thing it acts from', () => {
  const c = fixture(); c.evidence = [c.evidence.find(r => r.kind === 'effect'), ...c.evidence];
  assert.equal(labelFor(c, 'MED_A'), 'Medicine A');
});
test('stopped medicines and settled conditions stay out', () => {
  const g = graph(fixture(), today);
  assert.ok(!g.nodes.has('MED_OLD')); assert.ok(!g.nodes.has('COND_EX4')); assert.ok(g.nodes.has('MED_A'));
});
test('two feelings are joined only when they land together more than otherwise', () => {
  const day = (n, fatigue, sleep) => ({ tsUTC: at(n), tooth: '0', abdomen: '0', fatigue: String(fatigue), sleep });
  const base = { evidence: fixture().evidence.filter(r => r.kind === 'symptom_attribution') };
  const yes = graph({ ...base, checkins: [day(1, 8, 'poor'), day(2, 8, 'poor'), day(3, 9, 'poor'), day(4, 2, 'good'), day(5, 2, 'good')] }, today);
  const l = yes.links.find(x => x.type === 'seen');
  assert.ok(l); assert.deepEqual(hitFor(l, 'SYM_FATIGUE'), { of: 'SYM_FATIGUE', n: 3, all: 3, other: 0, rest: 2 });
  assert.match(seenLine(yes, l, 'SYM_FATIGUE'), /^Look at your 3 worst days for tiredness\. You also had poor sleep on 3 of them\. On your other 2 days, you had poor sleep on 0\./);
  assert.equal(graph({ ...base, checkins: [day(1, 8, 'poor'), day(2, 8, 'poor'), day(4, 2, 'good'), day(5, 2, 'good')] }, today).links.length, 0, 'two days are too few');
  assert.equal(graph({ ...base, checkins: [day(1, 8, 'poor'), day(2, 8, 'poor'), day(3, 9, 'poor'), day(4, 2, 'poor'), day(5, 2, 'poor')] }, today).links.length, 0, 'always there is not a link');
});
test('the picture stays inside what the drawing can hold, and linked is never followed on', () => {
  const g = graph(fixture(), today);
  for (const id of g.nodes.keys()) {
    const w = web(g, id);
    assert.ok(w.ids.length <= MAX_NODES && w.lit.length <= MAX_LINKS && w.direct.length <= MAX_DIRECT);
    assert.equal(new Set(w.ids).size, w.ids.length);
    for (const x of w.lit) if (x.o === 2) assert.notEqual(x.l.type, 'linked');
    assert.doesNotMatch(insideSay(g, w).h + insideSay(g, w).s.replace(NOT_CAUSE, ''), /caus(es|ed)|due to|because/i);
  }
  assert.ok(g.nodes.has(firstFocus(g))); assert.ok(choices(g).length);
});
test('an empty record says so', () => {
  const g = graph(null, today);
  assert.equal(firstFocus(g), null); assert.equal(insideSay(g, web(g, null)).h, 'No links yet.');
});

test('a test joins only through an approved effect of a tablet she takes', () => {
  const c = fixture(), lab = { id: 'LAB_X', kind: 'lab', title: 'Test X', entities: 'LAB_X' };
  const med = c.evidence.find(r => r.kind === 'effect').entities.split(' ')[0];
  c.evidence.push(lab); assert.ok(!graph(c, today).nodes.has('LAB_X'));
  c.evidence.push({ id: 'EFX', kind: 'effect', entities: 'MED_NOPE LAB_X', plain: 'Can raise it' }); assert.ok(!graph(c, today).nodes.has('LAB_X'));
  c.evidence.push({ id: 'EFY', kind: 'effect', entities: `${med} LAB_X`, plain: 'Can raise it' });
  const g = graph(c, today); assert.equal(g.nodes.get('LAB_X').kind, 'lab'); assert.ok(g.links.some(l => l.row?.id === 'EFY'));
});

test('the thing she came from stays in reach, and what only it touches stays behind', () => {
  const g = graph(fixture(), today);
  for (const id of g.nodes.keys()) for (const l of web(g, id).all) {
    const to = l.a === id ? l.b : l.a, w = web(g, to, id);
    assert.ok(w.direct.includes(id)); assert.equal(new Set(w.direct).size, w.direct.length);
    assert.ok(!w.via.some(v => v.through === id)); assert.ok(w.ids.length <= MAX_NODES && w.lit.length <= MAX_LINKS);
    const why = whyLine(l, to), say = insideSay(g, w, id), both = shared(g, id, to);
    assert.ok(why); assert.doesNotMatch(why + say.h, /caus(es|ed)|due to|because/i);
    if (w.all.some(x => x.type === 'seen')) assert.equal(say.s, NOT_CAUSE);
    else if (both.length) assert.match(say.s, /of them (is|are) also linked to /);
  }
});
