// The Map (mock m1, approved by Krish 18 Dec 2026): start from how she feels,
// or from a tablet, and see what in her record runs through the same clues.
// Columns are clue rows in her Sheet (kind "hypothesis"); a dot means the clue
// row names that thing. Nothing here is inferred: every dot is an entity the
// research pack wrote into a clue row, and every sentence is a Plain sentence
// from her Sheet. No counts of problems (D40): days felt are her own notes,
// and the only number on a row is how many of the shown clues it sits in.
// Pure functions; browser and tests.
import { localDay, noteData } from './dipti-model.js';
import { clueRows, cluesList, CLUE_META } from './clues-model.js';
import { labelFor } from './conditions-model.js';
import { medicines } from './record-model.js';

const DAY = 86400000;
export const WINDOW = 14;
export const MAX_COLS = 4;

// One short word per clue, for the column heads.
export const CLUE_SHORT = {
  HYP_ADRENAL: 'Steroid', HYP_SODIUM: 'Salt', HYP_SEDATION: 'Sleepy', HYP_MYOPATHY: 'Muscle',
  HYP_SENSITISATION: 'Pain', HYP_BRUXISM: 'Jaw', HYP_RLS: 'Iron', HYP_OSA: 'Night',
  HYP_MOOD: 'Mood', HYP_HCQPIG: 'Skin', HYP_INSULIN: 'Sugar',
};
const shortOf = (key, row) => CLUE_SHORT[key] || String(row?.title || key).replace(/^Clue:\s*/i, '').split(/[\s,:]+/)[0].replace(/^./, c => c.toUpperCase());

const ents = r => String(r?.entities || '').split(/[\s,;|]+/).filter(Boolean);
const kind = id => /^MED_/.test(id) ? 'med' : /^SYM_/.test(id) ? 'feel' : /^(COND|LAB)_/.test(id) ? 'record' : null;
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
const LOG_FEEL = { tooth: 'SYM_TOOTH', tired: 'SYM_FATIGUE', dizzy: 'SYM_DIZZY', joints: 'SYM_JOINT', sleep: 'SYM_INSOM', diarrhoea: 'SYM_DIARR', abdomen: 'SYM_RUQ' };
const SCORE_FEEL = { fatigue: 'SYM_FATIGUE', tooth: 'SYM_TOOTH', abdomen: 'SYM_RUQ' };

export function feltDays(canon, today = localDay(Date.now())) {
  const start = Date.parse(`${today}T12:00:00Z`) - (WINDOW - 1) * DAY;
  const window = Array.from({ length: WINDOW }, (_, i) => localDay(start + i * DAY));
  const out = {};
  const mark = (key, day, strong) => {
    if (!key || day < window[0] || day > today) return;
    const m = (out[key] ||= {});
    if (strong || !m[day]) m[day] = strong ? 'on' : 'half';
  };
  for (const n of canon?.notes || []) {
    const d = noteData(n);
    if (!d) continue;
    const day = d.day || localDay(n.tsUTC);
    if (n.tag === 'signal') {
      if (!NO.has(String(d.answer || ''))) mark(SIGNAL_FEEL[d.signal], day, STRONG.has(d.answer));
    } else if (n.tag === 'voice') {
      for (const s of d.symptoms || []) mark(s.key, day, !(+s.score >= 0 && +s.score < 4 && s.score !== '' && s.score != null));
      for (const [id, a] of Object.entries(d.signals || {})) if (!NO.has(String(a || ''))) mark(SIGNAL_FEEL[id], day, STRONG.has(a));
    } else if (n.tag === 'symptom-log') {
      mark(LOG_FEEL[d.symptom], day, d.severity !== 'mild');
    }
  }
  for (const c of canon?.checkins || []) {
    const day = localDay(c.tsUTC);
    for (const [area, key] of Object.entries(SCORE_FEEL)) {
      const v = +c[area];
      if (c[area] === '' || isNaN(v) || v < 4) continue;
      mark(key, day, v >= 7);
    }
  }
  return { window, days: Object.fromEntries(Object.entries(out).map(([k, m]) => [k, window.map(d => m[d] || '')])) };
}

// The label a row shows. Results named "Sodium (blood salt)" use the everyday
// words in brackets; anything with no everyday label is left out.
export function rowLabel(canon, id) {
  const l = labelFor(canon, id);
  if (!l) return null;
  if (/^LAB_/.test(id)) {
    const m = String(l).match(/\(([a-z][a-z ]+)\)\s*$/);
    if (m) return m[1].charAt(0).toUpperCase() + m[1].slice(1);
  }
  return String(l).replace(/\s*\((stopped|earlier)\)\s*$/i, '');
}

// Her current medicines that have an entity in the research pack, as
// { id, label, med }. A stopped medicine never appears on the map.
function currentMeds(canon) {
  const cur = medicines(canon).current;
  const out = new Map();
  for (const r of canon?.evidence || []) {
    const id = ents(r)[0];
    if (!/^MED_/.test(id || '') || out.has(id) || r.kind === 'interaction' || r.kind === 'hypothesis') continue;
    const label = rowLabel(canon, id);
    if (!label) continue;
    const med = cur.find(m => sameMed(m.name, label) || sameMed(m.name, r.title) || (m.generic && norm(r.title).includes(norm(m.generic))));
    if (med) out.set(id, { id, label, med });
  }
  return out;
}

// Clues in the order she has felt them most, then the Sheet's order.
function cluesInOrder(canon, today) {
  const rows = clueRows(canon);
  return cluesList(canon, today).map(c => ({ ...c, row: rows[c.key], short: shortOf(c.key, rows[c.key]), title: c.title || (CLUE_META[c.key] || {}).title }));
}

// Every feeling that sits in at least one clue, most felt first, as
// { id, label, days[], felt, clues }.
export function feelings(canon, today = localDay(Date.now())) {
  const { window, days } = feltDays(canon, today);
  const clues = cluesInOrder(canon, today);
  const order = (canon?.evidence || []).filter(r => r.kind === 'symptom_attribution').map(r => ents(r)[0]);
  const seen = new Map();
  for (const c of clues) for (const id of ents(c.row)) {
    if (kind(id) !== 'feel' || seen.has(id)) continue;
    const label = rowLabel(canon, id);
    if (label) seen.set(id, label);
  }
  return [...seen].map(([id, label]) => {
    const d = days[id] || window.map(() => '');
    return { id, label, days: d, felt: d.filter(Boolean).length, clues: clues.filter(c => ents(c.row).includes(id)).length };
  }).sort((a, b) => b.felt - a.felt || (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99));
}

// Her current tablets that sit in at least one clue, in the order of her list.
export function tablets(canon, today = localDay(Date.now())) {
  const meds = currentMeds(canon);
  const clues = cluesInOrder(canon, today);
  const cur = medicines(canon).current;
  return [...meds.values()].filter(m => clues.some(c => ents(c.row).includes(m.id)))
    .map(m => ({ id: m.id, label: m.label, purpose: String(m.med.purpose || '').split(/[.;(]/)[0].trim() }))
    .sort((a, b) => cur.findIndex(m => sameMed(m.name, a.label)) - cur.findIndex(m => sameMed(m.name, b.label)));
}

// The map for one feeling or one tablet: the clues it sits in (most felt
// first, up to cols), and the rows those clues name, each with its dots.
// Starting from a feeling, the rows are tablets and record; from a tablet,
// feelings and record.
export function focusMap(canon, focus, { cols = MAX_COLS, today = localDay(Date.now()) } = {}) {
  const k = kind(focus);
  if (k !== 'feel' && k !== 'med') return null;
  const all = cluesInOrder(canon, today).filter(c => ents(c.row).includes(focus));
  const shown = all.slice(0, Math.max(1, cols));
  const meds = currentMeds(canon);
  const groups = k === 'feel' ? ['med', 'record'] : ['feel', 'record'];
  const rows = new Map();
  shown.forEach((c, ci) => {
    for (const id of ents(c.row)) {
      if (id === focus || !groups.includes(kind(id))) continue;
      if (kind(id) === 'med' && !meds.has(id)) continue;
      const label = kind(id) === 'med' ? meds.get(id).label : rowLabel(canon, id);
      if (!label) continue;
      const r = rows.get(id) || { id, kind: kind(id), label, cols: shown.map(() => false) };
      r.cols[ci] = true;
      rows.set(id, r);
    }
  });
  // A result that only repeats a condition ("Cortisol" beside "Low cortisol") goes.
  const list = [...rows.values()];
  const kept = list.filter(r => !(/^LAB_/.test(r.id) && list.some(o => o !== r && /^COND_/.test(o.id) && o.label.toLowerCase().includes(r.label.toLowerCase()))));
  kept.forEach(r => { r.n = r.cols.filter(Boolean).length; r.first = r.cols.indexOf(true); });
  const sorted = groups.map(g => kept.filter(r => r.kind === g).sort((a, b) => b.n - a.n || a.first - b.first || a.label.localeCompare(b.label)));
  const label = k === 'feel' ? rowLabel(canon, focus) : (meds.get(focus)?.label || rowLabel(canon, focus));
  const felt = k === 'feel' ? feelings(canon, today).find(f => f.id === focus) : null;
  return {
    focus, kind: k, label, felt: felt?.felt || 0, total: all.length,
    clues: shown.map(c => ({ key: c.key, short: c.short, title: c.title, owner: c.owner, count: c.count, row: c.row })),
    groups: groups.map((g, i) => ({ kind: g, title: g === 'med' ? 'Your tablets' : g === 'feel' ? 'How you feel' : 'In your record', rows: sorted[i] })).filter(g => g.rows.length),
  };
}

const NUMW = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
const and = xs => xs.length < 2 ? xs[0] || '' : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

// What stands out: the row or rows in the most of the shown clues.
export function standout(map) {
  const rows = (map?.groups || []).flatMap(g => g.rows);
  const top = Math.max(0, ...rows.map(r => r.n));
  if (top < 2) return null;
  const best = rows.filter(r => r.n === top);
  const n = NUMW[top] || String(top);
  if (best.length === 1) return `${best[0].label} is in ${n} of these clues, more than anything else here.`;
  if (best.length <= 3) return `${and(best.map(r => r.label))} are each in ${n} of these clues.`;
  return `${best.length} things here are each in ${n} of these clues.`;
}

// Why a row sits in each of its clues, in her Sheet's own words: for each
// clue, the research link that names this row and something else in the
// clue (one that also names the focus first), else the clue's own sentence.
// The same sentence twice is told once, under both clue words.
export function rowStory(canon, map, id) {
  const row = (map?.groups || []).flatMap(g => g.rows).find(r => r.id === id);
  if (!row) return null;
  const links = (canon?.evidence || []).filter(r => r.kind === 'interaction' && ents(r).includes(id));
  const SEV = ['critical', 'high', 'moderate', 'low', ''];
  const parts = [];
  let ask = '', askClue = null;
  map.clues.forEach((c, i) => {
    if (!row.cols[i]) return;
    // Feelings run through many clues, so a link counts for a clue by the
    // tablets, conditions and results it shares with it.
    const inClue = new Set(ents(c.row).filter(e => e !== id && !/^(HYP|SYM)_/.test(e)));
    const shared = r => ents(r).filter(e => inClue.has(e)).length;
    const fit = links.filter(r => r.plain && shared(r) > 0)
      .sort((a, b) => shared(b) - shared(a) || (ents(b).includes(map.focus) - ents(a).includes(map.focus)) || SEV.indexOf(a.severity || '') - SEV.indexOf(b.severity || ''))[0];
    const text = fit?.plain || c.row?.plain || '';
    if (!text) return;
    const same = parts.find(p => p.text === text);
    if (same) same.words.push(c.short);
    else parts.push({ words: [c.short], text, ix: fit?.id || c.row?.id || '' });
    if (!ask) { ask = fit?.askPlain || c.row?.askPlain || ''; if (ask) askClue = c; }
  });
  return { id, label: row.label, n: row.n, parts, ask, owner: askClue?.owner || '', clueKey: askClue?.key || map.clues[row.first]?.key || '' };
}
