// Inside (five tabs, approved by Krish 25 Dec 2026; it replaces the Map): what
// in her record touches what. Three kinds of link, and nothing is inferred:
// - seen: two feelings (or a bad night) that landed on the same days in her own
//   notes, more often than on her other days. Counted, with the count shown.
// - effect: a row of kind "effect" in her Sheet that Krish approved. Its first
//   entity acts on its second, and Plain is the short phrase shown.
// - linked: a research row ("interaction") that names both. It says only that
//   the two are looked at together, and opens to the row's own plain sentence.
// Seen and effect may be followed one step further; linked never is, because
// naming two things in one row is not a road between them. Pure.
import { localDay, noteData } from './dipti-model.js';
import { labelFor, groupOf } from './conditions-model.js';
import { medicines } from './record-model.js';

const DAY = 86400000;
export const WINDOW = 14;
export const SEEN_WINDOW = 60;
export const MAX_NODES = 12, MAX_LINKS = 16, MAX_DIRECT = 5;
export const BAD_NIGHT = 'SYM_INSOM';

const ents = r => String(r?.entities || '').split(/[\s,;|]+/).filter(Boolean);
export const kind = id => (/^MED_/.test(id) ? 'med' : /^SYM_/.test(id) ? 'feel' : /^COND_/.test(id) ? 'cond' : /^LAB_/.test(id) ? 'lab' : null);
const norm = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
const sameMed = (name, label) => { const a = norm(name), b = norm(label); return !!a && !!b && (a === b || a.startsWith(b + ' ') || b.startsWith(a + ' ')); };

// What her own notes say she felt, by symptom key: one-tap answers, voice
// notes, symptom logs and check-in scores. 'on' for a strong day, 'half' for
// a little. Answers of no feed nothing.
const SIGNAL_FEEL = {
  dizzy_standing: 'SYM_DIZZY', headache: 'SYM_HEADACHE', morning_fog: 'SYM_DROWSY', afternoon_dip: 'SYM_FATIGUE',
  leg_urge: 'SYM_RESTLESS', hair_pull: 'SYM_HAIRPULL', tooth_trigger: 'SYM_TOOTH',
};
const NO = new Set(['no', 'none', '']);
const STRONG = new Set(['yes', 'very', 'lot', 'constant', 'bite', 'temp']);
const LOG_FEEL = { tooth: 'SYM_TOOTH', tired: 'SYM_FATIGUE', dizzy: 'SYM_DIZZY', joints: 'SYM_JOINT', sleep: BAD_NIGHT, diarrhoea: 'SYM_DIARR', abdomen: 'SYM_RUQ' };
const SCORE_FEEL = { fatigue: 'SYM_FATIGUE', tooth: 'SYM_TOOTH', abdomen: 'SYM_RUQ' };

// { window: [days], noted: Set, days: { SYM_X: ['on'|'half'|''] } }
export function feltDays(canon, today = localDay(Date.now()), n = WINDOW) {
  const start = Date.parse(`${today}T12:00:00Z`) - (n - 1) * DAY;
  const window = Array.from({ length: n }, (_, i) => localDay(start + i * DAY));
  const out = {}, noted = new Set();
  const note = day => { if (day >= window[0] && day <= today) noted.add(day); };
  const mark = (key, day, strong) => {
    if (!key || day < window[0] || day > today) return;
    const m = (out[key] ||= {});
    if (strong || !m[day]) m[day] = strong ? 'on' : 'half';
  };
  for (const x of canon?.notes || []) {
    const d = noteData(x);
    if (!d) continue;
    const day = d.day || localDay(x.tsUTC);
    if (x.tag === 'signal') {
      if (!NO.has(String(d.answer || ''))) mark(SIGNAL_FEEL[d.signal], day, STRONG.has(d.answer));
    } else if (x.tag === 'voice') {
      note(day);
      for (const s of d.symptoms || []) mark(s.key, day, !(+s.score >= 0 && +s.score < 4 && s.score !== '' && s.score != null));
      for (const [id, a] of Object.entries(d.signals || {})) if (!NO.has(String(a || ''))) mark(SIGNAL_FEEL[id], day, STRONG.has(a));
    } else if (x.tag === 'symptom-log') {
      mark(LOG_FEEL[d.symptom], day, d.severity !== 'mild');
    }
  }
  for (const c of canon?.checkins || []) {
    const day = localDay(c.tsUTC);
    note(day);
    if (/poor|bad/i.test(c.sleep || '')) mark(BAD_NIGHT, day, true);
    for (const [area, key] of Object.entries(SCORE_FEEL)) {
      const v = +c[area];
      if (c[area] === '' || c[area] == null || isNaN(v) || v < 4) continue;
      mark(key, day, v >= 7);
    }
  }
  return { window, noted, days: Object.fromEntries(Object.entries(out).map(([k, m]) => [k, window.map(d => m[d] || '')])) };
}

// Everyday label; "(stopped)" and "(earlier)" are dropped.
export function rowLabel(canon, id) {
  const l = labelFor(canon, id);
  return l ? String(l).replace(/\s*\((stopped|earlier)\)\s*$/i, '').replace(/^(.+?)\s*\((.+)\)$/, (m, a, b) => (a.toLowerCase() === b.toLowerCase() ? a : m)) : null;
}

// Her current medicines that have an entity in the research pack.
export function currentMeds(canon) {
  const cur = medicines(canon).current, out = new Map();
  for (const r of canon?.evidence || []) {
    const id = ents(r)[0];
    if (!/^MED_/.test(id || '') || out.has(id) || ['interaction', 'hypothesis', 'effect', 'trail'].includes(r.kind)) continue;
    const label = rowLabel(canon, id);
    if (!label) continue;
    const med = cur.find(m => sameMed(m.name, label) || sameMed(m.name, r.title) || (m.generic && norm(r.title).includes(norm(m.generic))));
    if (med) out.set(id, { id, label, med });
  }
  return out;
}

// On the days a felt strong, how often was b there too, beside her other days?
function together(f, a, b) {
  const A = f.days[a], B = f.days[b];
  if (!A || !B) return null;
  const idx = f.window.map((d, i) => i).filter(i => f.noted.has(f.window[i]));
  const strong = idx.filter(i => A[i] === 'on'), hard = strong.length >= 3 ? strong : idx.filter(i => A[i]);
  const rest = idx.filter(i => !hard.includes(i));
  const n = hard.filter(i => B[i]).length, o = rest.filter(i => B[i]).length;
  if (hard.length < 3 || rest.length < 2 || n < 2) return null;
  if (n / hard.length - o / rest.length < .2) return null;
  return { of: a, n, all: hard.length, other: o, rest: rest.length };
}

const SEV = ['critical', 'high', 'moderate', 'low'];
const sevRank = s => (SEV.indexOf(s) + 1) || 5;
const PART = [['tooth', /tooth|teeth|dental|gum\b/i], ['liver', /liver|hepat/i], ['tummy', /tummy|stomach|belly|bowel|loose|gastr|reflux|heartburn/i]];
export const partOf = label => (PART.find(([, re]) => re.test(label || '')) || [null])[0];
const pair = (a, b) => [a, b].sort().join('|');

// Every thing she has and every link between them.
export function graph(canon, today = localDay(Date.now())) {
  const nodes = new Map(), links = new Map();
  if (!canon) return { nodes, links: [], noted: 0 };
  const add = (id, label, extra = {}) => { if (label && !nodes.has(id)) nodes.set(id, { id, kind: kind(id), label, ...extra }); };
  const f60 = feltDays(canon, today, SEEN_WINDOW);
  for (const m of currentMeds(canon).values()) add(m.id, m.label);
  for (const c of canon.conditions || []) if (/^COND_/.test(c.key || '') && groupOf(c.status) !== 'settled') add(c.key, rowLabel(canon, c.key));
  for (const r of canon.evidence || []) if (r.kind === 'symptom_attribution') { const id = ents(r)[0]; if (kind(id) === 'feel') add(id, rowLabel(canon, id)); }
  for (const id of Object.keys(f60.days)) add(id, id === BAD_NIGHT ? rowLabel(canon, id) || 'Poor sleep' : rowLabel(canon, id));
  // A test joins only when an approved effect of something she has names it.
  for (const r of canon.evidence || []) if (r.kind === 'effect') { const [a, b] = ents(r); if (nodes.has(a) && kind(b) === 'lab') add(b, rowLabel(canon, b)); }
  for (const n of nodes.values()) { n.part = partOf(n.label); if (n.kind === 'feel') n.felt = (f60.days[n.id] || []).filter(Boolean).length; }

  for (const r of canon.evidence || []) {
    if (r.kind === 'interaction') {
      const e = [...new Set(ents(r))].filter(id => nodes.has(id));
      for (let i = 0; i < e.length; i++) for (let j = i + 1; j < e.length; j++) {
        if (nodes.get(e[i]).kind === nodes.get(e[j]).kind) continue;
        const k = pair(e[i], e[j]), was = links.get(k), rank = sevRank(r.severity) * 10 + e.length;
        if (!r.plain || (was && was.rank <= rank)) continue;
        links.set(k, { a: e[i], b: e[j], type: 'linked', rank, row: r });
      }
    }
  }
  const feel = [...nodes.values()].filter(n => n.kind === 'feel').map(n => n.id);
  for (let i = 0; i < feel.length; i++) for (let j = i + 1; j < feel.length; j++) {
    const x = together(f60, feel[i], feel[j]), y = together(f60, feel[j], feel[i]);
    if (x || y) links.set(pair(feel[i], feel[j]), { a: feel[i], b: feel[j], type: 'seen', rank: 0, hits: { [feel[i]]: x || y, [feel[j]]: y || x } });
  }
  for (const r of canon.evidence || []) {
    if (r.kind !== 'effect') continue;
    const [a, b] = ents(r);
    if (!nodes.has(a) || !nodes.has(b) || a === b || !r.plain) continue;
    links.set(pair(a, b), { a, b, type: 'effect', rank: 1, row: r });
  }
  return { nodes, links: [...links.values()], noted: f60.noted.size };
}

const other = (l, id) => (l.a === id ? l.b : l.a);
const ORDER = { effect: 0, seen: 1, linked: 2 };

// What is lit when one thing is chosen: up to five things it touches, the
// links among them, and one step further along seen and effect links. `from` is
// the thing she came from: if the two are joined it is always one of the five.
export function web(g, focus, from = null) {
  const all = g.links.filter(l => l.a === focus || l.b === focus).sort((x, y) => ORDER[x.type] - ORDER[y.type] || x.rank - y.rank || g.nodes.get(other(x, focus)).label.localeCompare(g.nodes.get(other(y, focus)).label));
  const direct = all.slice(0, MAX_DIRECT), back = from && all.find(l => other(l, focus) === from);
  if (back && !direct.includes(back)) direct[MAX_DIRECT - 1] = back;
  const near = direct.map(l => other(l, focus));
  const lit = direct.map(l => ({ l, o: 1 })), ids = [focus, ...near];
  const more = g.links.filter(l => l.type !== 'linked' && l.a !== focus && l.b !== focus && (near.includes(l.a) || near.includes(l.b))).sort((x, y) => ORDER[x.type] - ORDER[y.type]);
  const via = [];
  for (const l of more) {
    if (lit.length >= MAX_LINKS) break;
    const far = [l.a, l.b].find(id => !ids.includes(id));
    if (far) {
      // What only the last thing touches was seen there; it stays behind. Two
      // second steps through any one thing are enough to follow.
      const through = near.includes(l.a) ? l.a : l.b;
      if (ids.length >= MAX_NODES || through === from || via.filter(v => v.through === through).length > 1) continue;
      ids.push(far); via.push({ id: far, through });
    }
    lit.push({ l, o: 2 });
  }
  return { focus, all, direct: near, lit, ids, via };
}

const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const nOf = n => `${NUM[n] || n} ${n === 1 ? 'thing is' : 'things are'}`;
const lower = s => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

// What two things have in common: everything joined to both.
export function shared(g, a, b) {
  const near = id => new Set(g.links.filter(l => l.a === id || l.b === id).map(l => other(l, id))), B = near(b);
  return [...near(a)].filter(id => B.has(id));
}
// What a test is, for someone who has never heard its name.
const LAB_WHAT = { LAB_GGT: 'a liver test', LAB_ALT: 'a liver test', LAB_AST: 'a liver test', LAB_ALP: 'a liver and bone test', LAB_IGG: 'a blood protein', LAB_GLOB: 'a blood protein', LAB_CORT: 'your body’s own steroid', LAB_HBA1C: 'your average blood sugar', LAB_HCY: 'a blood test linked to B vitamins', LAB_FERR: 'your iron stores', LAB_TIBC: 'an iron test', LAB_DHEAS: 'a hormone', LAB_FSH: 'a hormone', LAB_T3: 'a thyroid test', LAB_CK: 'a muscle test', LAB_LYM: 'a type of white blood cell', LAB_NEU: 'a type of white blood cell', LAB_EOS: 'a type of white blood cell', LAB_RDW: 'a red blood cell test', LAB_RENAL: 'a kidney test', LAB_HOMA: 'an insulin test', LAB_RF: 'a joint disease test' };
export const plainLab = (id, label) => (LAB_WHAT[id] ? `${label}, ${LAB_WHAT[id]}` : label);
export const ASK_BOTH = 'Ask your doctor about both';
export const NOT_CAUSE = 'A link does not mean one causes the other.';
// Why two things are joined, in a few words, for the thread between them.
export function whyLine(l, focus) {
  if (!l) return '';
  if (l.type === 'effect') return l.row.plain;
  if (l.type === 'linked') return ASK_BOTH;
  const h = l.hits[focus]; return `You had both on ${h.n} of ${h.all} days`;
}

export function insideSay(g, w, from = null) {
  const n = g.nodes.get(w.focus);
  if (!n) return { h: 'No links yet.', s: 'They show up here as you add more to your record.' };
  const name = n.kind === 'med' ? n.label : lower(n.label);
  if (!w.all.length) return { h: `Nothing is linked to ${name} yet.`, s: 'A few more check-ins may show a link.' };
  const h = `${nOf(w.all.length)} linked to ${plainLab(n.id, name)}.`;
  const both = from && g.nodes.has(from) && from !== w.focus ? shared(g, w.focus, from).length : 0;
  // The caution always wins where the link is only two things on the same days.
  if (w.all.some(l => l.type === 'seen')) return { h, s: NOT_CAUSE };
  return { h, s: both ? `${NUM[both] || both} of them ${both === 1 ? 'is' : 'are'} also linked to ${g.nodes.get(from).kind === 'med' ? g.nodes.get(from).label : lower(g.nodes.get(from).label)}.` : 'Tap a name to see what it is linked to.' };
}

// "6 of 7 tired days": a seen link told from the chosen thing's side.
export function hitFor(l, focus) { return l.hits ? l.hits[focus] : null; }
export function seenLine(g, l, focus) {
  const h = hitFor(l, focus), of = lower(g.nodes.get(h.of).label), and = lower(g.nodes.get(other(l, h.of)).label);
  return `Look at your ${h.all} worst days for ${of}. You also had ${and} on ${h.n} of them. On your other ${h.rest} days, you had ${and} on ${h.other}. This counts the last ${SEEN_WINDOW} days.`;
}

// Where the tab opens: the feeling she noted most that has a link, tiredness
// winning a tie; else anything with a link.
export function firstFocus(g) {
  const has = id => g.links.some(l => l.a === id || l.b === id);
  const feel = [...g.nodes.values()].filter(n => n.kind === 'feel' && has(n.id)).sort((a, b) => b.felt - a.felt || (b.id === 'SYM_FATIGUE') - (a.id === 'SYM_FATIGUE'));
  return feel[0]?.id || [...g.nodes.keys()].find(has) || [...g.nodes.keys()][0] || null;
}

export function choices(g) {
  const by = k => [...g.nodes.values()].filter(n => n.kind === k).map(n => ({ ...n, n: g.links.filter(l => l.a === n.id || l.b === n.id).length }));
  return [
    ['How you feel', by('feel').sort((a, b) => b.felt - a.felt)],
    ['Your tablets', by('med')],
    ['Your conditions', by('cond')],
    ['Your tests', by('lab')],
  ].filter(x => x[1].length);
}
