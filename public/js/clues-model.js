// Clues: the questions her doctors could test, and the small daily signals
// that bear on them. The clues themselves live in her Sheet (Evidence rows of
// kind "hypothesis", each tagged with a HYP_ key as its first entity); this
// file only knows which everyday signal bears on which key, and counts what
// her own notes say. It never names a diagnosis and never scores a risk: a
// clue's dots are a count of her own recent notes that fit it, nothing more.
// Pure functions; browser, server and tests.
import { localDay, noteData } from './dipti-model.js';

const DAY = 86400000;
export const WINDOW_DAYS = 14;
export const MAX_DOTS = 10;

// Everyday names for each clue key, used in "This helps with your … clue".
export const CLUE_WORD = {
  HYP_ADRENAL: 'your steroid dose', HYP_SODIUM: 'your blood salt', HYP_SEDATION: 'your sleepy tablets', HYP_MYOPATHY: 'your leg strength',
  HYP_SENSITISATION: 'your tooth pain', HYP_BRUXISM: 'teeth grinding', HYP_RLS: 'your restless legs', HYP_OSA: 'your breathing at night',
  HYP_MOOD: 'your mood', HYP_HCQPIG: 'your skin', HYP_INSULIN: 'your blood sugar',
};

// One-tap signals. Each answer that "fits" counts once towards the clues it
// names. Order is the order of priority when two are due on the same day.
export const SIGNALS = [
  { id: 'dizzy_standing', q: 'Did you feel dizzy when you stood up today?', options: [['yes', 'Yes'], ['little', 'A little'], ['no', 'No']], fits: { yes: ['HYP_SODIUM', 'HYP_ADRENAL'], little: ['HYP_SODIUM', 'HYP_ADRENAL'] } },
  { id: 'morning_fog', q: 'How groggy were you this morning?', options: [['none', 'Not at all'], ['some', 'A bit'], ['very', 'Very']], fits: { some: ['HYP_SEDATION', 'HYP_OSA'], very: ['HYP_SEDATION', 'HYP_OSA'] } },
  { id: 'afternoon_dip', q: 'Did your energy drop badly this afternoon?', options: [['yes', 'Yes'], ['little', 'A little'], ['no', 'No']], fits: { yes: ['HYP_ADRENAL'], little: ['HYP_ADRENAL'] } },
  { id: 'headache', q: 'Any headache today?', options: [['yes', 'Yes'], ['little', 'A little'], ['no', 'No']], fits: { yes: ['HYP_SODIUM', 'HYP_BRUXISM'], little: ['HYP_SODIUM'] } },
  { id: 'jaw_tight', q: 'Was your jaw tight or sore when you woke up?', options: [['yes', 'Yes'], ['little', 'A little'], ['no', 'No']], fits: { yes: ['HYP_BRUXISM'], little: ['HYP_BRUXISM'] } },
  { id: 'tooth_trigger', q: 'What sets the tooth off most today?', options: [['bite', 'Biting'], ['temp', 'Hot or cold'], ['constant', 'It never stops']], fits: { constant: ['HYP_SENSITISATION'] } },
  { id: 'leg_urge', q: 'Did your legs feel restless this evening?', options: [['yes', 'Yes'], ['no', 'No']], fits: { yes: ['HYP_RLS'] } },
  { id: 'hair_pull', q: 'Did you pull your hair today?', options: [['no', 'No'], ['little', 'A little'], ['lot', 'A lot']], fits: {} },
];
export const signal = id => SIGNALS.find(s => s.id === id);

// What a voice note's symptom keys say about the signals above.
const SYMPTOM_SIGNAL = {
  SYM_DIZZY: ['dizzy_standing', 'yes'], SYM_HEADACHE: ['headache', 'yes'], SYM_DROWSY: ['morning_fog', 'some'],
  SYM_RESTLESS: ['leg_urge', 'yes'], SYM_HAIRPULL: ['hair_pull', 'little'],
};

// Every signal her notes hold: one-tap answers (tag "signal") and what was
// heard in a voice note (tag "voice"), each as { id, answer, day, from }.
export function signalsFrom(canon) {
  const out = [];
  for (const n of canon?.notes || []) {
    if (n.tag !== 'signal' && n.tag !== 'voice') continue;
    const d = noteData(n);
    if (!d) continue;
    const day = d.day || localDay(n.tsUTC);
    if (n.tag === 'signal' && signal(d.signal)) out.push({ id: d.signal, answer: d.answer, day, from: 'tap' });
    if (n.tag === 'voice') {
      for (const [id, answer] of Object.entries(d.signals || {})) if (signal(id) && answer) out.push({ id, answer, day, from: 'voice' });
      for (const s of d.symptoms || []) {
        const m = SYMPTOM_SIGNAL[s.key];
        if (m && !(d.signals || {})[m[0]]) out.push({ id: m[0], answer: m[1], day, from: 'voice' });
      }
    }
  }
  return out;
}

// The clue rows in her Sheet, keyed by their HYP_ tag.
export function clueRows(canon) {
  const out = {};
  for (const r of canon?.evidence || []) {
    if (r.kind !== 'hypothesis') continue;
    const key = String(r.entities || '').split(/[\s,;|]+/).find(e => /^HYP_/.test(e));
    if (key) out[key] = r;
  }
  return out;
}

// How many of her notes in the last two weeks fit a clue (one per signal per
// day, so saying the same thing twice in a day counts once).
export function support(canon, key, today = localDay(Date.now())) {
  const from = localDay(Date.parse(`${today}T12:00:00Z`) - (WINDOW_DAYS - 1) * DAY);
  const seen = new Set();
  for (const s of signalsFrom(canon)) {
    if (s.day < from || s.day > today) continue;
    if (!(signal(s.id).fits[s.answer] || []).includes(key)) continue;
    seen.add(`${s.id}|${s.day}`);
  }
  return seen.size;
}
export const dots = n => Math.max(0, Math.min(MAX_DOTS, n));

// Today's one-tap questions: signals not yet answered today that bear on a
// clue in her Sheet, rotated by day so the same one does not always lead.
// Hair pulling is asked only once she has mentioned it.
export function dueSignals(canon, today = localDay(Date.now()), n = 2) {
  const rows = clueRows(canon);
  const all = signalsFrom(canon);
  const answered = new Set(all.filter(s => s.day === today).map(s => s.id));
  const pulled = all.some(s => s.id === 'hair_pull');
  const live = SIGNALS.filter(s => !answered.has(s.id) && (s.id === 'hair_pull' ? pulled : Object.values(s.fits).flat().some(k => rows[k])));
  if (!live.length) return [];
  const shift = Math.floor(Date.parse(`${today}T12:00:00Z`) / DAY) % live.length;
  return [...live.slice(shift), ...live.slice(0, shift)].slice(0, n);
}

// The word for the clue a signal helps with, for the line under the question.
export function whyLine(canon, s) {
  const rows = clueRows(canon);
  const key = Object.values(s.fits).flat().find(k => rows[k]);
  return key && CLUE_WORD[key] ? `This helps your doctors look into ${CLUE_WORD[key]}.` : 'This helps your doctors see what is going on.';
}

// After a voice note: the clue it adds most to, if any, with how many of her
// recent notes now fit it (counting this one).
export function clueForNote(canon, heard, today = localDay(Date.now())) {
  const rows = clueRows(canon);
  const pairs = [...Object.entries(heard?.signals || {})];
  for (const s of heard?.symptoms || []) { const m = SYMPTOM_SIGNAL[s.key]; if (m) pairs.push(m); }
  const tally = {};
  for (const [id, answer] of pairs) for (const k of signal(id)?.fits[answer] || []) if (rows[k]) tally[k] = (tally[k] || 0) + 1;
  const key = Object.keys(tally).sort((a, b) => tally[b] - tally[a] || Object.keys(CLUE_WORD).indexOf(a) - Object.keys(CLUE_WORD).indexOf(b))[0];
  if (!key) return null;
  const row = rows[key];
  const before = support(canon, key, today);
  const fresh = pairs.filter(([id, a]) => (signal(id)?.fits[a] || []).includes(key)).map(([id]) => id);
  const counted = new Set(signalsFrom(canon).filter(s => s.day === today && (signal(s.id).fits[s.answer] || []).includes(key)).map(s => s.id));
  const n = before + new Set(fresh.filter(id => !counted.has(id))).size;
  // The symptoms she named that fit this clue (for "Dizziness fits your … clue").
  const fitting = (heard?.symptoms || []).filter(s => { const m = SYMPTOM_SIGNAL[s.key]; return m && (signal(m[0])?.fits[m[1]] || []).includes(key); }).map(s => s.key);
  return { key, id: row.id, word: CLUE_WORD[key] || '', plain: row.plain || '', ask: row.askPlain || row.ask || '', count: n, dots: dots(n), fits: fitting };
}

// How each clue reads to her: a plain question, who settles it, and the test
// that would. General wording only; her own facts stay in the Sheet row.
export const CLUE_META = {
  HYP_SODIUM: { title: 'Is your blood salt low?', owner: 'GP', test: 'A sodium blood test' },
  HYP_ADRENAL: { title: 'Is your steroid dose too low?', owner: 'Endocrinologist', test: 'A morning blood test of your own steroid (cortisol), and a steroid card' },
  HYP_SEDATION: { title: 'Are your tablets together making you sleepy?', owner: 'Psychiatrist', test: 'One review of all your sleepy tablets' },
  HYP_MYOPATHY: { title: 'Are steroids weakening your legs?', owner: 'Rheumatologist', test: 'A strength check, and a muscle blood test (CK)' },
  HYP_SENSITISATION: { title: 'Are your nerves making the pain feel stronger?', owner: 'Orofacial pain specialist', test: 'A face-pain specialist exam' },
  HYP_BRUXISM: { title: 'Could teeth grinding be hurting your tooth?', owner: 'Dentist', test: 'A jaw check, and a night guard' },
  HYP_RLS: { title: 'Are your legs restless at night?', owner: 'GP', test: 'A blood test of your iron stores (ferritin)' },
  HYP_OSA: { title: 'Is your breathing at night getting worse?', owner: 'Sleep physician', test: 'A home sleep test' },
  HYP_MOOD: { title: 'Is low mood part of the tiredness?', owner: 'Psychiatrist', test: 'A short mood check every two weeks' },
  HYP_HCQPIG: { title: 'Is a tablet darkening your skin?', owner: 'Dermatologist', test: 'A skin check' },
  HYP_INSULIN: { title: 'Is blood sugar darkening your skin?', owner: 'Endocrinologist', test: 'An afternoon sugar check' },
};
const SIGNAL_LABEL = {
  dizzy_standing: 'Dizzy on standing', morning_fog: 'Groggy in the morning', afternoon_dip: 'Afternoon energy drop', headache: 'Headache',
  jaw_tight: 'Tight jaw on waking', tooth_trigger: 'Tooth pain that never stops', leg_urge: 'Restless legs', hair_pull: 'Hair pulling',
};
// The result that speaks to a clue, when one comes back: its test, matched
// by name in her results, and the short word to show it by.
export const CLUE_RESULT = {
  HYP_SODIUM: { re: /sodium/i, label: 'Sodium' },
  HYP_ADRENAL: { re: /cortisol/i, label: 'Cortisol' },
  HYP_RLS: { re: /ferritin/i, label: 'Ferritin' },
  HYP_MYOPATHY: { re: /\bCK\b|creatine kinase/i, label: 'CK' },
  HYP_INSULIN: { re: /hba1c/i, label: 'HbA1c' },
};
export const RESULT_DAYS = 60;
const num = s => { const m = String(s ?? '').replace(/,/g, '').match(/-?\d+(?:\.\d+)?/); return m ? +m[0] : null; };
function rangeOf(s) {
  const t = String(s || '').replace(/,/g, '');
  let m = t.match(/(-?\d+(?:\.\d+)?)\s*(?:-|to|–)\s*(-?\d+(?:\.\d+)?)/);
  if (m) return { low: +m[1], high: +m[2] };
  m = t.match(/<\s*=?\s*(\d+(?:\.\d+)?)/); if (m) return { low: null, high: +m[1] };
  m = t.match(/>\s*=?\s*(\d+(?:\.\d+)?)/); if (m) return { low: +m[1], high: null };
  return null;
}
const dayMon = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

// Her latest result for a clue's test in the last two months, told plainly:
// { label, result, date, where: 'in range' | 'above range' | 'below range' | '', line }.
// Where the range is not given, nothing is said about it.
export function latestFor(canon, key, today = localDay(Date.now())) {
  const t = CLUE_RESULT[key];
  if (!t) return null;
  const from = localDay(Date.parse(`${today}T12:00:00Z`) - RESULT_DAYS * DAY);
  const rows = (canon?.testResults || []).filter(r => t.re.test(r.test || '') && /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') && r.date >= from && r.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date));
  const r = rows[0];
  if (!r) return null;
  const v = num(r.result), g = rangeOf(r.range);
  const where = /^[<>]/.test(String(r.result).trim()) || v == null || !g ? '' : g.high != null && v > g.high ? 'above range' : g.low != null && v < g.low ? 'below range' : 'in range';
  return { label: t.label, result: String(r.result).trim(), date: r.date, where, line: `${t.label} ${String(r.result).trim()} on ${dayMon(r.date)}${where ? `, ${where}` : ''}` };
}

const STRONG = new Set(['yes', 'very', 'lot', 'constant']);
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Every clue in her Sheet with what her last two weeks say about it, most
// signs first, then the order of the Sheet (its most serious first).
export function cluesList(canon, today = localDay(Date.now())) {
  const rows = clueRows(canon);
  const start = Date.parse(`${today}T12:00:00Z`) - (WINDOW_DAYS - 1) * DAY;
  const window = Array.from({ length: WINDOW_DAYS }, (_, i) => localDay(start + i * DAY));
  const all = signalsFrom(canon).filter(s => s.day >= window[0] && s.day <= today);
  const asked = new Set((canon?.questions || []).filter(q => q.status !== 'answered').map(q => norm(q.question)));
  const order = Object.keys(rows);
  return order.map((key, i) => {
    const row = rows[key];
    const meta = CLUE_META[key] || { title: String(row.title || '').replace(/^Clue:\s*/i, ''), owner: '', test: '' };
    const fitting = all.filter(s => (signal(s.id).fits[s.answer] || []).includes(key));
    const days = window.map(d => { const f = fitting.filter(s => s.day === d); return !f.length ? '' : f.some(s => STRONG.has(s.answer)) ? 'on' : 'half'; });
    const byId = {};
    for (const s of fitting) (byId[s.id] ||= new Set()).add(s.day);
    const fits = Object.entries(byId).map(([id, set]) => ({ id, label: SIGNAL_LABEL[id] || id, days: set.size })).sort((a, b) => b.days - a.days);
    const ask = row.askPlain || row.ask || '';
    const latest = latestFor(canon, key, today);
    return { key, id: row.id, row, ...meta, plain: row.plain || '', ask, onList: !!ask && asked.has(norm(ask)), count: support(canon, key, today), days, window, fits, rank: i, latest };
  // A clue whose test has come back in range goes after the others; it stays
  // on the list, as one result does not close a question.
  }).sort((a, b) => b.count - a.count || (a.latest?.where === 'in range') - (b.latest?.where === 'in range') || a.rank - b.rank);
}
