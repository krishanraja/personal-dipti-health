// New in her folder (mock k1, approved by Krish 18 Dec 2026): the files the
// weekly Drive pull read (notes tagged "drive", D85) that she has not looked
// at yet, and what each one can add to her record with one tap. A report's
// results go into her results only when she taps "Looks right, add them"; a
// medicine change a doctor made goes into her list only when she taps
// "Update my list". What she has done is a note of its own (tag
// "drive-done"), so it holds on every phone. Pure; browser and tests.
import { noteData, localDay } from './dipti-model.js';
import { medicines } from './record-model.js';

export const FRESH_DAYS = 21;
export const DONE_TAG = 'drive-done';
const DAY = 86400000;

const firstNum = s => { const m = String(s ?? '').replace(/,/g, '').match(/-?\d+(?:\.\d+)?/); return m ? +m[0] : null; };
const norm = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
const sameMed = (a, b) => { a = norm(a); b = norm(b); return !!a && !!b && (a === b || a.startsWith(b + ' ') || b.startsWith(a + ' ')); };

// A lab's range as written ("5 - 38", "<30", "> 6.5", "Desirable : <200 ...")
// as { low, high }; the first form found wins, nothing when unclear.
export function rangeOf(s) {
  const t = String(s || '').replace(/,/g, '');
  let m = t.match(/(-?\d+(?:\.\d+)?)\s*(?:-|to|–)\s*(-?\d+(?:\.\d+)?)/);
  if (m) return { low: +m[1], high: +m[2] };
  m = t.match(/<\s*=?\s*(\d+(?:\.\d+)?)/);
  if (m) return { low: null, high: +m[1] };
  m = t.match(/>\s*=?\s*(\d+(?:\.\d+)?)/);
  if (m) return { low: +m[1], high: null };
  return null;
}

// high, low or '' for one result: the lab's own mark when it gave one, else
// its range. A value written as ">23.10" is never called out of range.
export function outside(r) {
  if (r?.flag === 'high' || r?.flag === 'low') return r.flag;
  if (/^[<>]/.test(String(r?.value || '').trim())) return '';
  const v = firstNum(r?.value), g = rangeOf(r?.range);
  if (v == null || !g) return '';
  if (g.high != null && v > g.high) return 'high';
  if (g.low != null && v < g.low) return 'low';
  return '';
}
// How far out, so the furthest come first.
const howFar = r => { const v = firstNum(r.value), g = rangeOf(r.range); if (v == null || !g) return 0; return g.high != null && v > g.high ? v / (g.high || 1) : g.low ? g.low / (v || 0.01) : 0; };

// The files from the last three weeks, each with what is left to do.
export function folderItems(canon, now = Date.now()) {
  const done = (canon?.notes || []).filter(n => n.tag === DONE_TAG).map(noteData).filter(Boolean);
  const results = canon?.testResults || [];
  const list = medicines(canon).current;
  const out = [];
  for (const n of canon?.notes || []) {
    if (n.tag !== 'drive') continue;
    if (now - Date.parse(n.tsUTC) > FRESH_DAYS * DAY) continue;
    const d = noteData(n);
    if (!d || !d.fileId) continue;
    const mine = done.filter(x => x.fileId === d.fileId && x.modified === d.modified);
    const read = mine.some(x => x.did === 'read' || x.did === 'added');
    // A result already in her results (same date, same number) is not offered again.
    const have = r => results.some(t => t.date === d.date && firstNum(t.result) != null && firstNum(t.result) === firstNum(r.value));
    const res = (d.results || []).map(r => ({ ...r, out: outside(r), had: !!d.date && have(r) }));
    const toAdd = d.date ? res.filter(r => !r.had) : [];
    const meds = (d.medicines || []).filter(m => m.change).map(m => {
      const on = list.find(x => sameMed(x.name, m.name) || (x.generic && sameMed(x.generic, m.name)));
      const decided = mine.find(x => x.did === 'med' && norm(x.med) === norm(m.name));
      return { ...m, list: on || null, decided: decided?.choice || '' };
    });
    out.push({
      key: `${d.fileId}|${d.modified}`, fileId: d.fileId, modified: d.modified, name: d.name || '', pulled: n.tsUTC,
      kind: d.kind === 'report' || d.drive === 'results' ? 'report' : 'appointment',
      who: d.who || '', date: d.date || '', summary: d.summary || '',
      decided: d.decided || [], tests: d.tests || [], next: d.next || [],
      results: res.slice().sort((a, b) => (!!b.out - !!a.out) || howFar(b) - howFar(a)),
      toAdd, already: res.filter(r => r.had).length, outsideN: res.filter(r => r.out).length,
      meds, openMeds: meds.filter(m => !m.decided), seen: read,
    });
  }
  return out.sort((a, b) => String(a.pulled).localeCompare(String(b.pulled)));
}

export const openItems = (canon, now = Date.now()) => folderItems(canon, now).filter(x => !x.seen);

const dm = d => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : '');
export const dayMonth = dm;

// How one file is named on the Today card.
export function phrase(x) {
  if (x.kind === 'report') return `a report${x.who ? ' from ' + x.who : ''}${x.date ? ', ' + dm(x.date) : ''}`;
  return `notes from your appointment${x.who ? ' with ' + x.who : ''}${x.date ? ', ' + dm(x.date) : ''}`;
}

// The rows a tap on "Looks right, add them" writes.
export function resultRows(x) {
  return x.toAdd.map(r => ({ date: x.date, test: r.test, result: [r.value, r.unit].filter(Boolean).join(' '), range: r.range || '', lab: x.who || '', notes: 'Read by AI from the report file; looked over in Holistic' }));
}

// The medicine write for "Update my list": stopped, or the new dose and
// time; null when the doctor's words do not say which.
export function medUpdate(m) {
  const name = m.list?.name || m.name;
  if (m.stop) return { name, status: 'stopped' };
  if (!m.dose && !m.timing) return null;
  const p = { name };
  if (m.dose) p.dose = m.dose;
  if (m.timing) p.timing = m.timing;
  if (!m.list) p.status = 'check';
  return p;
}

export function doneNote(x, did, extra = {}) {
  const data = { fileId: x.fileId, modified: x.modified, did, ...extra, day: localDay(Date.now()) };
  const what = did === 'added' ? `added ${x.toAdd.length} results from ${x.name}` : did === 'med' ? `${extra.choice} ${extra.med}` : `read ${x.name}`;
  return { tag: DONE_TAG, text: `FROM MY FOLDER: ${what}\nDATA: ${JSON.stringify(data)}` };
}
