// Ellie's pictures (five tabs, 25 Dec 2026): when a question is about something
// her days or tests can show, the picture comes first and the words after. Only
// drawn from numbers in her record, and only when there are enough of them.
import { whatOf, plainTest, under } from './test-names.js';
import { dayRows, trendOf, ENOUGH } from './today-model.js';
import { rivers, namedTest } from './results-model.js';
import { trails } from './trails-model.js';
import { nightBars, dayLine, weekShift, drawTest, keepDrawn } from './draw.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const THINGS = [['tooth', 'Tooth'], ['tummy', 'Tummy'], ['tired', 'Tiredness']];
const enough = (rows, k) => rows.filter(r => r[k] != null).length >= ENOUGH;

export function pictureFor(canon, ask) {
  const q = String(ask || '').toLowerCase();
  if (!canon || !q || q.length > 200) return null;
  const rows = dayRows(canon);
  if (/what('s| has| have)? changed|this week|last week/.test(q)) {
    const list = THINGS.map(([k, label]) => ({ label, ...trendOf(rows, k) })).filter(x => x.known);
    if (list.length) return { kind: 'week', title: 'Last week to this week, out of 10', draw: s => weekShift(s, list) };
  }
  // A clue she asks about by name is drawn as its trail.
  const t = trails(canon).find(x => q.includes(x.title.toLowerCase().replace(/\?$/, '')));
  if (t) return { kind: 'trail', title: t.say, html: `<ol class="f5-crumbs">${t.steps.map(s => `<li class="${s.state}"><b>${esc(s.label)}${under(whatOf(canon, s.id, s.label))}</b><small>${esc(s.fact)}</small></li>`).join('')}</ol>` };
  const test = namedTest(rivers(canon.testResults || []), q);
  if (test) return { kind: 'test', title: `${plainTest(test.name)}, next to its normal range`, draw: s => drawTest(s, test) };
  if (/tired|fatigue|exhaust|energy/.test(q) && enough(rows, 'tired')) return { kind: 'nights', title: 'Tiredness, last 14 days', draw: s => nightBars(s, rows) };
  if (/tooth|teeth/.test(q) && enough(rows, 'tooth')) return { kind: 'line', title: 'Tooth, last 14 days', draw: s => dayLine(s, rows, 'tooth') };
  if (/tummy|stomach|belly/.test(q) && enough(rows, 'tummy')) return { kind: 'line', title: 'Tummy, last 14 days', draw: s => dayLine(s, rows, 'tummy') };
  return null;
}
export function drawPicture(svg, pic) { if (svg && pic?.draw) keepDrawn(svg, () => pic.draw(svg)); }
