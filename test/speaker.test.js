import test from 'node:test';
import assert from 'node:assert/strict';
import { speakerContext, repeatNote, systemPrompt, withSources, clean } from '../api/ask.js';
import { person, parseRoster } from '../public/js/people.js';

const roster = parseRoster([{ name: 'Krish' }]);

test('the doctor talks to Dipti directly', () => {
  assert.match(speakerContext(person({ role: 'dipti' })), /Talk to her directly as "you"/);
});
test('family hear "Dipti", by name', () => {
  const t = speakerContext(person({ role: 'family', who: 'krish', roster }));
  assert.match(t, /^Krish, family helping Dipti/);
  assert.match(t, /"Dipti's tooth"/);
});
test('a repeated question gets the back-to-the-plan note, never mentioned to her', () => {
  assert.equal(repeatNote(0), '');
  assert.match(repeatNote(2), /do not mention it[\s\S]*came up 2 times/i);
});
test('the prompt keeps worry in proportion and never names anxiety', () => {
  const p = systemPrompt({ evidence: [], sources: [] });
  assert.match(p, /Keep worry in proportion/);
  assert.match(p, /Never list possible diagnoses/);
  assert.match(p, /Do not mention anxiety/);
  assert.match(p, /never play down a real red flag/i);
});
test('pack ids cite their source; invented links are dropped', () => {
  const canon = { evidence: [{ id: 'IX01', title: 'Crisis risk', grade: 'A', sources: 'S1' }], sources: [{ id: 'S1', url: 'https://example.org/s1' }] };
  const a = withSources(clean({ reply: 'x', evidence: [{ point: 'p', ref: 'IX01' }, { point: 'q', ref: 'https://made.up/' }] }), [], canon);
  assert.deepEqual(a.evidence[0], { point: 'p', ref: 'IX01', title: 'Crisis risk', grade: 'A', url: 'https://example.org/s1' });
  assert.deepEqual(a.evidence[1], { point: 'q', ref: 'general' });
});

test('Ellie researches when it adds something, quickly, and is told how to weigh sources', () => {
  const p = systemPrompt({ evidence: [], sources: [] });
  assert.match(p, /Search the web when it would add something her record and the corpus do not/);
  assert.match(p, /Do not search for small talk, thanks, or questions her record already answers/);
  assert.match(p, /One or two focused searches; read one page in full only when the exact detail matters/);
  assert.match(p, /Do all your searching first, then write the JSON once/);
  assert.match(p, /Never rely on forums, social media, sellers or a single blog/);
  assert.match(p, /Check everything you find against her record/);
  assert.doesNotMatch(p, /only when they would make the reply better/);
});
test('Ellie goes a step ahead without alarm, and keeps depth behind a tap', () => {
  const p = systemPrompt({ evidence: [], sources: [] });
  assert.match(p, /"worthKnowing"[\s\S]*Never a new possible diagnosis/);
  assert.match(p, /"detail" is the fuller picture/);
  assert.match(p, /"helps"[\s\S]*No medicines, doses or supplements here/);
  assert.match(p, /When she asks what is new/);
  assert.match(p, /reply at most 70 words/);
});
test('the reply is short paragraphs; lists of questions and steps go in their own fields', () => {
  const p = systemPrompt({ evidence: [], sources: [] });
  assert.match(p, /One or two short paragraphs separated by a blank line/);
  assert.match(p, /Never a list, several questions or several steps in here: questions go in askTheDoctor, steps in doNow/);
});
test('a repeated question does not trigger fresh research', () => {
  assert.match(repeatNote(1), /search the web again/);
});
test('depth fields are kept and capped', () => {
  const a = clean({ reply: 'x', detail: 'd'.repeat(5000), helps: ['a', 'b', 'c', 'd', 'e', 7], worthKnowing: 'w'.repeat(900), evidence: Array.from({ length: 9 }, (_, i) => ({ point: 'p' + i, ref: 'general' })) });
  assert.equal(a.detail.length, 3000);
  assert.deepEqual(a.helps, ['a', 'b', 'c', 'd']);
  assert.equal(a.worthKnowing.length, 400);
  assert.equal(a.evidence.length, 6);
  const empty = clean({ reply: 'x' });
  assert.equal(empty.detail, '');
  assert.deepEqual(empty.helps, []);
  assert.equal(empty.worthKnowing, '');
});
test('web citations carry their site and whether it is a trusted body', () => {
  const web = [{ url: 'https://www.nhs.uk/conditions/x/', title: 'NHS page' }, { url: 'https://www.healthline.com/y', title: 'Blog' }];
  const a = withSources(clean({ reply: 'x', evidence: [{ point: 'p', ref: 'https://www.nhs.uk/conditions/x' }, { point: 'q', ref: 'https://www.healthline.com/y' }] }), web, null);
  assert.equal(a.evidence[0].host, 'nhs.uk');
  assert.equal(a.evidence[0].trusted, true);
  assert.equal(a.evidence[1].host, 'healthline.com');
  assert.equal(a.evidence[1].trusted, false);
});
