// Results (five tabs, approved by Krish 25 Dec 2026): every test that printed a
// number and a normal range, against that range, furthest out first. Ranges are
// her lab's own; a test without one is never placed or called normal. Wording
// stays with where a result is: closer to the range is still outside it, so
// nothing out of range is ever called better (18 Dec). Pure.
import { whatIs } from './test-names.js';
import { MEASURES, measureOf, readValue, readRange, dateKey, flag, fmtDate } from './metrics.js';

const EVERY = { ggt: 'GGT', alt: 'ALT', hba1c: 'HbA1c', vitd: 'Vitamin D', ferritin: 'Ferritin', ldl: 'LDL cholesterol', cortisol: 'Cortisol', homocysteine: 'Homocysteine' };
const tidy = t => String(t || '').replace(/\s*\(.*?\)\s*/g, ' ').split(/[,;:]/)[0].replace(/\s+/g, ' ').trim();
const isNumber = r => /^\s*[<>]?\s*=?\s*-?\d+(\.\d+)?\s*(?![\d.]*\s*(x|×|-|to)\s*\d)/i.test(String(r || ''));
const unitOf = r => String(r || '').replace(/^\s*[<>]?\s*=?\s*-?[\d,.]+\s*/, '').split(/[(;,]/)[0].trim();

export const riverId = r => measureOf(r) || tidy(r.test).toLowerCase();

export function rivers(testResults = []) {
  const by = new Map();
  for (const r of testResults) {
    const key = measureOf(r), id = key || tidy(r.test).toLowerCase(), v = readValue(r.result);
    const range = readRange(r.range) || (key ? MEASURES[key].range : null);
    if (!id || !v || !range || !isNumber(r.result) || !dateKey(r.date)) continue;
    const t = by.get(id) || { id, key, name: EVERY[key] || tidy(r.test), full: key ? MEASURES[key].label : String(r.test).trim(), plain: key ? MEASURES[key].plain : '', points: [] };
    t.points.push({ date: r.date, key: dateKey(r.date), ...v, range, text: `${v.below ? '<' : v.above ? '>' : ''}${v.value}`, unit: unitOf(r.result) || (key ? MEASURES[key].unit : '') });
    by.set(id, t);
  }
  return [...by.values()].map(t => {
    // One reading a day: the last one filed for that day.
    const pts = [...new Map(t.points.map(p => [p.key, p])).values()].sort((a, b) => a.key - b.key);
    const last = pts[pts.length - 1], f = flag(last);
    return { ...t, points: pts, last, prev: pts[pts.length - 2] || null, flag: f, out: outBy(last) };
  }).sort((a, b) => b.out - a.out || !!b.key - !!a.key || b.last.key - a.last.key || a.name.localeCompare(b.name));
}

// How far outside, as a multiple of the nearest edge; 0 inside.
export function outBy(p) {
  const f = flag(p), { low, high } = p.range;
  if (f === 'high') return high ? Math.max(p.value / high, 1.001) : 1.001;
  if (f === 'low') return Math.max(low / Math.max(p.value, low / 50), 1.001);
  return 0;
}

// Place on the river, 0 to 100: the normal band is the middle 30, and what is
// outside is squeezed so nothing falls off the edge.
export function pos(p) {
  const f = flag(p), { low, high } = p.range, v = p.value;
  if (f === 'high') return Math.min(95, 68.5 + 27 * (1 - (high || 0) / Math.max(v, high || 1e-6)));
  if (f === 'low') return Math.max(5, 31.5 - 27 * (1 - v / low));
  if (high == null || low == null) return 50;
  return 37 + (v - low) / (high - low) * 26;
}

export function resultsSay(list) {
  if (!list.length) return { h: 'No numbers yet.', s: 'Add a report to see each test next to its normal range.' };
  const ok = list.filter(t => t.flag === 'ok').length, first = list[0];
  // Which one to look at, never how many are out (D40).
  return { h: ok === list.length ? (list.length === 1 ? 'Your test is normal.' : 'Every test is normal.') : `Look at ${first.name} first.`, s: ok === list.length || !whatIs(first.name) ? 'Tap a test to see more.' : `${first.name} is ${whatIs(first.name)}. Tap a test to see more.` };
}

const gap = p => { const { low, high } = p.range; return high != null && p.value > high ? p.value - high : low != null && p.value < low ? low - p.value : 0; };
export function storyLine(t) {
  const { last, prev } = t;
  if (t.flag === 'ok') return prev && flag(prev) !== 'ok' ? 'Back in the normal range.' : 'In the normal range.';
  const side = t.flag === 'high' ? 'Above the normal range' : 'Below the normal range';
  if (!prev) return `${side}.`;
  const m = gap(last) - gap(prev);
  return m > 0 ? `${side}, further from normal than last time.` : m < 0 ? `${side}, closer to normal than last time.` : `${side}, same as last time.`;
}
export const rangeText = r => (r.low != null && r.high != null ? `${r.low} to ${r.high}` : r.high != null ? `below ${r.high}` : `above ${r.low}`);
export const questionFor = t => `My ${/^[A-Z][a-z]/.test(t.name) ? t.name.charAt(0).toLowerCase() + t.name.slice(1) : t.name} test was ${t.last.text}${t.last.unit ? ' ' + t.last.unit : ''} on ${fmtDate(t.last.date)}. Normal is ${rangeText(t.last.range)}. What should we do about it?`;

// Every dated line in her results, newest first: numbers and written reports.
export function everyResult(testResults = []) {
  return testResults.map((r, i) => ({ r, i, k: dateKey(r.date) })).sort((a, b) => b.k - a.k || a.i - b.i)
    .map(({ r }) => ({ date: fmtDate(r.date, { year: true }), test: String(r.test || ''), result: String(r.result || ''), range: String(r.range || ''), id: riverId(r) }));
}

// The test a question names, for Ellie's picture.
export function namedTest(list, q) {
  const t = String(q || '').toLowerCase();
  return list.find(x => (x.key && MEASURES[x.key].re.test(t)) || x.name.toLowerCase().split(/,\s*/).some(w => w.length > 3 && new RegExp(`\\b${w.replace(/[^a-z0-9 ]/g, '.')}\\b`).test(t))) || null;
}
