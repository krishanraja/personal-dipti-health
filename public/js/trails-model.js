// Trails (Krish, 25 Dec 2026: "insight, not just data"): an ordered path from
// one thing in her record to the next, each piece checked against her latest
// record every time it is read, with the missing piece named. A trail comes
// from a row of kind "trail" in her Sheet that Krish approved: Title is the
// question, Entities the path in order, a test carrying the direction that
// would fit ("LAB_X:low"), Plain what it says, AskPlain the question to take,
// AskYourDoctor what would settle it, Text what does not fit, AppliesWhen the
// doctor. Until there are
// some, the clue rows already in her Sheet are read as trails.
// A piece either fits, does not fit, is quiet, or is missing. A test that came
// back the other way cools the trail, and says so: a trail that can only get
// warmer is not an investigation. Pieces are counted, never scored as a risk
// (D79), and no trail says one thing caused another. Pure.
import { plainTest } from './test-names.js';
import { localDay } from './dipti-model.js';
import { feltDays, currentMeds, rowLabel, BAD_NIGHT } from './inside-model.js';
import { clueRows, CLUE_META, CLUE_RESULT, latestFor } from './clues-model.js';
import { dateKey, fmtDate, readValue, readRange, flag } from './metrics.js';
import { riverId } from './results-model.js';
import { medicines } from './record-model.js';

const DAY = 86400000;
export const STALE = 180;    // days before a test counts as due again
export const FRESH = 21;     // days a new piece is called new
const LAB_RE = {
  LAB_CORT: /cortisol/i, LAB_NA: /\bsodium\b/i, LAB_FERR: /ferritin/i, LAB_CK: /\bCK\b|\bCPK\b|creatine kinase/i, LAB_HBA1C: /hba1c|glycated/i,
  LAB_GGT: /\bGGT\b|gamma/i, LAB_ALT: /\bALT\b|SGPT/i, LAB_AST: /\bAST\b|SGOT/i, LAB_ALP: /\bALP\b|alkaline phos/i, LAB_HCY: /homocyst/i, LAB_B12: /\bB-?12\b/i,
  LAB_FOL: /folate|folic/i, LAB_VITD: /vitamin d|25.?oh/i, LAB_DHEAS: /dhea/i, LAB_TIBC: /tibc|iron.binding/i, LAB_RF: /rheumatoid/i, LAB_RENAL: /creatinine|egfr/i,
  LAB_T3: /\bT3\b/i, LAB_LIPID: /\bLDL\b/i, LAB_FSH: /\bFSH\b/i, LAB_INFL: /\bCRP\b|\bESR\b/i,
  LAB_LYM: /lymphocyte/i, LAB_NEU: /neutrophil count/i, LAB_EOS: /eosinophil/i, LAB_RDW: /\bRDW\b/i, LAB_GLOB: /globulin(?!.*ig)/i, LAB_IGG: /\bIgG\b|immunoglobulin g/i, LAB_HOMA: /homa/i,
};
// Tests a trail may name that have no row of their own in her Sheet.
const LAB_NAME = { LAB_IGG: 'IgG', LAB_NEU: 'Neutrophils', LAB_CK: 'CK' };
const FITS = { HYP_SODIUM: 'low', HYP_ADRENAL: 'low', HYP_RLS: '<75', HYP_MYOPATHY: 'high', HYP_INSULIN: 'high' };
// A direction is high, low, or a line of its own: restless legs are looked at
// against a ferritin of 75, well inside the lab's normal range.
const split = r => String(r?.entities || '').split(/[\s,;|]+/).filter(Boolean);
const iso = s => { const k = String(dateKey(s) || ''); return k ? `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6)}` : ''; };
const ago = (d, today) => Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${d}T12:00:00Z`)) / DAY);
const lower = s => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const bare = l => { const m = String(l).match(/\(([a-z][a-z ]+)\)\s*$/); const x = m ? m[1] : String(l).replace(/\s*\(.*?\)/g, ''); return x.charAt(0).toUpperCase() + x.slice(1); };

function labStep(canon, id, dir, today, re, name) {
  const label = bare(name || rowLabel(canon, id) || LAB_NAME[id] || id.replace(/^LAB_/, ''));
  const rx = re || LAB_RE[id];
  // A test this file cannot look up is left out, never called missing.
  if (!rx) return { id, kind: 'lab', label: '' };
  const rows = (canon.testResults || []).filter(r => rx.test(r.test || '') && !/ratio/i.test(r.test || '') && iso(r.date) && iso(r.date) <= today)
    .map(r => ({ day: iso(r.date), v: readValue(r.result), range: readRange(r.range), raw: String(r.result || '').trim(), river: riverId(r) })).filter(r => r.v).sort((a, b) => b.day.localeCompare(a.day));
  const last = rows[0];
  const base = { id, kind: 'lab', label, day: last?.day || '', river: last?.river || '' };
  if (!last) return { ...base, state: 'missing', fact: 'No result in your record' };
  const f = flag({ ...last.v, range: last.range }), said = `${last.raw.split(/[;(]/)[0].trim()} on ${fmtDate(last.day)}`;
  if (ago(last.day, today) > STALE) return { ...base, state: 'missing', fact: `Last checked ${fmtDate(last.day, { year: true })}` };
  const line = /^([<>])([\d.]+)$/.exec(dir || ''), n = parseFloat(last.v.value ?? last.v.n ?? last.v);
  if (line && Number.isFinite(n)) { const under = n < +line[2]; return { ...base, state: under === (line[1] === '<') ? 'fits' : 'against', fact: `${said}, ${under ? 'under' : 'over'} ${line[2]}` }; }
  if (f === 'none') return { ...base, state: 'quiet', fact: said };
  const where = { ok: 'normal', high: 'high', low: 'low' }[f];
  return { ...base, state: dir ? (f === dir ? 'fits' : 'against') : f === 'ok' ? 'against' : 'fits', fact: `${said}, ${where}` };
}

function medStep(canon, id, meds, today) {
  const m = meds.get(id);
  if (!m) return { id, kind: 'med', label: rowLabel(canon, id) || id, state: 'against', fact: 'Not on your list now', day: '' };
  const name = m.med.name.toLowerCase();
  const ch = (canon.changelog || []).filter(c => c.tab === 'Medications' && String(c.key || '').toLowerCase().startsWith(name) && c.ts).map(c => localDay(c.ts)).filter(d => d <= today).sort().pop();
  const dose = String(m.med.dose || '').trim();
  return { id, kind: 'med', label: m.label, state: 'fits', fact: [dose, ch && ago(ch, today) <= 90 ? `list changed ${fmtDate(ch)}` : 'on your list'].filter(Boolean).join(', '), day: ch || '', unsure: !!m.med.differs };
}

function feelStep(canon, id, f14, f60) {
  const label = rowLabel(canon, id) || (id === BAD_NIGHT ? 'Poor sleep' : id), d14 = (f14.days[id] || []).filter(Boolean).length, a = f60.days[id] || [];
  const n = a.filter(Boolean).length, last = f60.window[a.reduce((k, x, i) => (x ? i : k), -1)] || '';
  const on = f14.window.filter(d => f14.noted.has(d)).length;
  if (d14) return { id, kind: 'feel', label, state: 'fits', fact: on >= 12 ? `${d14} of the last 14 days` : on === 1 ? `Last noted ${fmtDate(last)}` : `${d14} of ${on} days noted lately`, day: last };
  if (n) return { id, kind: 'feel', label, state: 'fits', fact: `Last noted ${fmtDate(last)}`, day: last };
  return { id, kind: 'feel', label, state: 'quiet', fact: 'Not noted lately', day: '' };
}

const NUM = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
function finish(t, today) {
  const at = s => t.steps.filter(x => x.state === s), fits = at('fits').length, all = t.steps.length;
  const cold = at('against'), gaps = at('missing');
  const fresh = t.steps.filter(s => s.kind === 'lab' && s.day && ago(s.day, today) <= FRESH).sort((a, b) => b.day.localeCompare(a.day))[0] || null;
  const heat = cold.length ? 'cooled' : gaps.length ? 'open' : fits === all ? 'full' : 'thin';
  const say = cold.length ? (cold[0].kind === 'lab' ? `Your ${lower(cold[0].label)} result does not match, so this looks less likely.` : `${cold[0].label} is not on your list now, so this may not apply.`)
    : gaps.length ? `${NUM[fits]} of these ${NUM[all].toLowerCase()} ${fits === 1 ? 'is' : 'are'} in your record. ${gaps[0].label} needs checking.`
      : fits === all ? `${all === 2 ? 'Both' : `All ${NUM[all].toLowerCase()}`} of these are in your record. Ask your doctor.` : `${NUM[fits]} of these ${NUM[all].toLowerCase()} ${fits === 1 ? 'is' : 'are'} in your record so far.`;
  return { ...t, fits, all, heat, fresh, say, next: gaps[0] || null };
}

export function trails(canon, today = localDay(Date.now())) {
  if (!canon) return [];
  const meds = currentMeds({ ...canon }), f14 = feltDays(canon, today, 14), f60 = feltDays(canon, today, 60);
  const step = (e, re, name) => { const [id, dir] = e.split(':'); return /^LAB_/.test(id) ? labStep(canon, id, dir, today, re, name) : /^MED_/.test(id) ? medStep(canon, id, meds, today) : /^SYM_/.test(id) ? feelStep(canon, id, f14, f60) : { id, kind: 'cond', label: rowLabel(canon, id) || '', state: 'fits', fact: 'In your record', day: '' }; };
  const differs = new Set(medicines(canon).current.filter(m => m.differs).map(m => m.name));
  const own = (canon.evidence || []).filter(r => r.kind === 'trail').map(r => ({
    id: r.id, title: String(r.title || '').replace(/^Trail:\s*/i, ''), plain: r.plain || '', ask: r.askPlain || '', settle: r.ask || '', against: r.text || '', owner: /^(both|)$/i.test(r.appliesWhen || '') ? '' : r.appliesWhen, sources: r.sources || '', row: r, approved: true,
    steps: split(r).slice(0, 6).map(e => step(e)).filter(s => s.label),
  }));
  const rows = own.length ? {} : clueRows(canon);
  const clues = Object.entries(rows).map(([key, r]) => {
    const e = split(r).filter(x => !/^HYP_/.test(x)), meta = CLUE_META[key] || {}, test = CLUE_RESULT[key];
    const med = e.filter(x => meds.has(x)).slice(0, 2), felt = e.filter(x => /^SYM_/.test(x)).map(x => feelStep(canon, x, f14, f60));
    // The feeling the clue names first always shows, noted or not; choosing only the ones that fit would flatter every trail.
    const feel = [felt[0], felt.slice(1).find(x => x.state === 'fits') || felt[1]].filter(Boolean);
    const lab = test ? [labStep(canon, `LAB_${test.label}`, FITS[key], today, test.re, test.label)] : [];
    // Once its test is back, asking for it again would be wrong (D88).
    const back = latestFor(canon, key, today);
    return { id: key, title: meta.title || String(r.title || '').replace(/^Clue:\s*/i, ''), plain: r.plain || '', ask: r.askPlain || r.ask || '', settle: back ? `Your doctor’s view of ${back.line}` : meta.test || '', owner: meta.owner || '', sources: r.sources || '', row: r, approved: false, steps: [...med.map(x => step(x)), ...lab, ...feel] };
  });
  // Cooled last. A trail a new result has just touched leads, if at least half
  // of it fits; then the fullest, and two pieces alone never count as full.
  const rank = t => (t.heat === 'cooled' ? 9 : (t.fresh && t.fits / t.all >= .5 ? 0 : 4) + (t.heat === 'full' && t.all > 2 ? 0 : t.heat === 'open' ? 1 : 2));
  return [...own, ...clues].filter(t => t.steps.length >= 2).map(t => { t.steps.forEach(s => { if (s.kind === 'med' && differs.has(meds.get(s.id)?.med.name)) s.unsure = true; }); return finish(t, today); })
    .map((t, i) => ({ t, i })).sort((a, b) => rank(a.t) - rank(b.t) || b.t.fits / b.t.all - a.t.fits / a.t.all || b.t.all - a.t.all || a.i - b.i).map(x => x.t);
}
export const trailsThrough = (list, id) => list.filter(t => t.steps.some(s => s.id === id));

// What tends to come the day after: on days following `a`, how often `b`
// was there, beside days following none. Needs a real gap and enough days.
export function dayAfter(canon, today = localDay(Date.now())) {
  const f = feltDays(canon, today, 60), keys = Object.keys(f.days), out = [];
  const pairs = f.window.map((d, i) => i).filter(i => i + 1 < f.window.length && f.noted.has(f.window[i]) && f.noted.has(f.window[i + 1]));
  for (const a of keys) for (const b of keys) {
    if (a === b) continue;
    const yes = pairs.filter(i => f.days[a][i]), no = pairs.filter(i => !f.days[a][i]), B = i => !!f.days[b][i + 1];
    const n = yes.filter(B).length, o = no.filter(B).length;
    if (yes.length < 4 || no.length < 4 || n < 3 || n / yes.length - o / no.length < .4) continue;
    out.push({ a, b, n, all: yes.length, other: o, rest: no.length, gap: n / yes.length - o / no.length, from: lower(rowLabel(canon, a) || (a === BAD_NIGHT ? 'poor sleep' : '')), to: lower(rowLabel(canon, b) || (b === BAD_NIGHT ? 'poor sleep' : '')) });
  }
  return out.filter(x => x.from && x.to).sort((x, y) => y.gap - x.gap || y.all - x.all);
}

// If today holds something that has tended to come before something else.
export function headsUp(canon, today = localDay(Date.now())) {
  const f = feltDays(canon, today, 14), last = f.window.length - 1;
  const x = dayAfter(canon, today).find(l => f.days[l.a]?.[last]);
  return x ? { ...x, line: `You had ${x.from} today. After days like this, you had ${x.to} the next day ${x.n} times out of ${x.all}. Try to keep tomorrow light.` } : null;
}

// The test that would tell her most: the missing piece on the most trails,
// weighted by how much of each trail already fits.
export function nextTest(list) {
  const by = new Map();
  for (const t of list) for (const s of t.steps) {
    if (t.heat !== 'open' || s.kind !== 'lab' || s.state !== 'missing') continue;
    const x = by.get(s.id) || { id: s.id, label: s.label, fact: s.fact, trails: [], w: 0 };
    x.trails.push(t); x.w += t.fits / t.all; by.set(s.id, x);
  }
  return [...by.values()].filter(x => x.w >= .3).sort((a, b) => b.w - a.w)[0] || null;
}

// The one insight Today leads with: what may follow, then a trail a new
// result has just moved, then the fullest trail still open.
export function insight(canon, today = localDay(Date.now()), list = trails(canon, today)) {
  const up = headsUp(canon, today);
  if (up) return { kind: 'ahead', kick: 'Tomorrow', line: up.line, thing: up.b };
  const f = list.find(t => t.fresh);
  if (f) { const cold = f.heat === 'cooled' && f.fresh.state === 'against'; return { kind: 'fresh', kick: `New result: ${plainTest(f.fresh.label)}`, line: cold ? `This looks less likely now: ${f.title}` : f.title, trail: f.id }; }
  const t = list.find(x => x.heat !== 'cooled' && x.fits >= 1);
  return t ? { kind: 'open', kick: t.say, line: t.title, trail: t.id } : null;
}

// The trails as text for Ellie, with where each piece stands today.
export function trailsText(canon, today = localDay(Date.now())) {
  const l = trails(canon, today).slice(0, 8);
  if (!l.length) return '(No trails yet.)';
  const n = nextTest(l), a = dayAfter(canon, today).slice(0, 3);
  return [...l.map(t => `[${t.row.id}] ${t.title} ${t.say} Pieces in order: ${t.steps.map(s => `${s.kind === 'lab' ? plainTest(s.label) : s.label} (${({ fits: 'in her record', against: 'does not match', missing: 'needs checking', quiet: 'not clear yet' })[s.state]}: ${s.fact})`).join(' > ')}.${t.against ? ` Why it might be something else: ${t.against.replace(/\.$/, '')}.` : ''}${t.settle ? ` What would answer it: ${t.settle.replace(/\.$/, '')}.` : ''}${t.owner ? ` Doctor: ${t.owner}.` : ''}`),
    ...(n ? [`Most useful test to ask for: ${plainTest(n.label)} (${n.fact}), still to be checked for ${n.trails.length} of her questions.`] : []),
    ...a.map(x => `Counted in her days: the day after ${x.from}, ${x.to} was there ${x.n} of ${x.all} times, and ${x.other} of ${x.rest} times otherwise.`)].join('\n');
}
