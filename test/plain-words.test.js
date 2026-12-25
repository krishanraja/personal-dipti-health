// Krish, 25 Dec 2026: "Everything needs to be able to be understood easily by
// anyone with no context." The words that failed him stay out of the screens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const RIDDLES = ['proof of cause', 'has cooled', 'pieces fit', 'missing piece', 'A trail to', '>Trails<', 'would settle it', 'settles it', 'What does not fit<', 'Looked at together', 'touches it', 'things touch', 'stands out most', 'for its story', 'waiting on it', 'Shorter is easier', 'Today is in.', ' clue.`', " clue.'", 'Clues for', 'Open clues', 'Every clue', 'research pack links', 'The story so far', 'in hand this week'];

test('no screen says a riddle Krish has thrown out', () => {
  const dir = new URL('../public/js/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) {
    const said = readFileSync(new URL(f, dir), 'utf8').split('\n').filter(l => !/^\s*(\/\/|\*)/.test(l)).join('\n');
    for (const r of RIDDLES) assert.ok(!said.includes(r), `${f} says "${r}"`);
  }
});
