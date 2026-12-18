// The weekly Drive pull (D85): Apps Script reads each new file in her
// Transcripts and Results folders and sends its text here; this turns it into
// one Notes row she and Ellie can read. The model only reports what the file
// says, and every number and medicine name it gives back must be in the
// file's own text, or that piece is left out. Nothing here changes her
// medicine list or her results: a change a doctor made stays a note until she
// or Krish confirms it.
export const MARK = 'DRIVE_DIGEST';
export const TAG = 'drive';
export const BY = 'Holistic (from Drive)';
export const MAX_TEXT = 60000;

export const DIGEST_SYSTEM = `${MARK}. You read one document from a patient's own health folder: either a transcript of a doctor's appointment, or a test or scan report. Report only what the document itself says, in plain, calm British English, for the patient to read.

Rules, all of them strict:
- Use only the document. Add no facts, numbers, dates, names, tests or medicines that are not written in it.
- Copy every number, unit and medicine name exactly as written.
- Say who said a thing when the document says so ("The doctor said ..."). Never add your own opinion, diagnosis, cause, risk or advice.
- Never tell the patient to start, stop or change anything. Report a change only as what the doctor said.
- If a part is unclear, leave it out rather than guess.
- No dashes between clauses; use full stops and commas.

Return JSON only:
{"kind": "appointment" | "report" | "other",
 "date": "YYYY-MM-DD if the document states it, else empty",
 "who": "the doctor, clinic or lab as written, else empty",
 "summary": "two to four short sentences on what the document says",
 "decided": ["what the doctor decided or advised, as said"],
 "medicines": [{"name": "as written", "change": "what was said about it, in a few words", "dose": "the new dose as written, only if a new dose was said, else empty", "timing": "when to take it as written, only if said, else empty", "stop": true only if the doctor said to stop it}],
 "tests": ["tests or scans ordered or planned"],
 "results": [{"test": "as written", "value": "as written", "unit": "as written", "range": "reference range as written, else empty", "flag": "high, low or empty, only if the report marks it"}],
 "next": ["next steps and follow-up dates, as said"]}
Keep each list to the items the document has; at most 40 results.`;

export function digestUser({ folder, name, text }) {
  return `# Folder\n${folder === 'results' ? 'Results (test and scan reports)' : 'Transcripts (doctor appointments)'}\n\n# File name\n${name}\n\n# Document text\n${String(text).slice(0, MAX_TEXT)}`;
}

const json = t => { try { const m = String(t).match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : null; } catch { return null; } };
const str = (v, n = 400) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const list = (v, n) => (Array.isArray(v) ? v : []).slice(0, n);
const nums = s => String(s).match(/\d+(?:[.,]\d+)?/g) || [];
const squash = s => String(s).toLowerCase().replace(/[^a-z0-9.]+/g, ' ').replace(/\s+/g, ' ').trim();

// The numbers the document holds, in both 1,000 and 1000 forms.
function numbersIn(text) {
  const set = new Set();
  for (const n of nums(text)) { set.add(n); set.add(n.replace(/,/g, '')); set.add(n.replace(',', '.')); }
  return set;
}

// Keep only what the document backs: a line with a number the document does
// not have, or a medicine the document does not name, is left out.
export function cleanDigest(raw, text) {
  if (!raw || typeof raw !== 'object') return null;
  const have = numbersIn(text);
  const body = squash(text);
  const backed = s => nums(s).every(n => have.has(n) || have.has(n.replace(/,/g, '')));
  const named = s => { const w = squash(s); return !!w && body.includes(w); };
  const lines = (v, n, len = 240) => list(v, n).map(x => str(x, len)).filter(x => x && backed(x));
  const out = {
    kind: ['appointment', 'report', 'other'].includes(raw.kind) ? raw.kind : 'other',
    date: /^\d{4}-\d{2}-\d{2}$/.test(raw.date || '') ? raw.date : '',
    who: str(raw.who, 120),
    summary: str(raw.summary, 700),
    decided: lines(raw.decided, 12),
    medicines: list(raw.medicines, 20).map(m => ({ name: str(m?.name, 80), change: str(m?.change, 160), dose: str(m?.dose, 60), timing: str(m?.timing, 80), stop: m?.stop === true }))
      .filter(m => m.name && named(m.name) && backed(m.change))
      // A dose has to be in the document too; a time with no words from it goes.
      .map(m => ({ ...m, dose: m.dose && backed(m.dose) && nums(m.dose).length ? m.dose : '', timing: m.timing && squash(m.timing).split(' ').some(w => w.length > 3 && body.includes(w)) ? m.timing : '' })),
    tests: lines(raw.tests, 12, 160),
    results: list(raw.results, 40).map(r => ({ test: str(r?.test, 80), value: str(r?.value, 40), unit: str(r?.unit, 30), range: str(r?.range, 60), flag: /^(high|low)$/i.test(r?.flag || '') ? String(r.flag).toLowerCase() : '' }))
      .filter(r => r.test && r.value && named(r.test) && backed(r.value) && backed(r.range)),
    next: lines(raw.next, 8),
  };
  // A date the document does not hold, or a who it does not name, is dropped.
  // A date counts when its year and day are in the document (the month may be a word).
  if (out.date) { const [y, , dd] = out.date.split('-'); if (!have.has(y) || !(have.has(dd) || have.has(String(+dd)))) out.date = ''; }
  if (out.who && !named(out.who)) out.who = '';
  // A summary with a number the file does not hold is replaced, not the
  // whole digest: one loose sentence should not cost forty checked results.
  if (!out.summary || !backed(out.summary)) {
    const has = out.results.length || out.decided.length || out.medicines.length || out.tests.length || out.next.length;
    if (!has) return null;
    out.summary = out.kind === 'appointment' || (!out.results.length && out.decided.length)
      ? 'Notes from an appointment. What was decided is below.'
      : `A report. ${out.results.length ? 'The results it holds are below.' : 'What it says is below.'}`;
    out.summaryReplaced = true;
  }
  return out;
}

// When the model is not available or its reply fails the checks.
export function plainDigest({ folder, name, text }) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  return {
    kind: folder === 'results' ? 'report' : 'appointment',
    date: '', who: '', decided: [], medicines: [], tests: [], results: [], next: [],
    summary: words ? `A new ${folder === 'results' ? 'report' : 'appointment transcript'} is in your folder (${words} words). Open it in Drive to read it.` : `A new file is in your folder, but no text could be read from it. Open it in Drive to see it.`,
  };
}

const dateText = d => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
// Items often end in their own full stop; the line adds one, so drop theirs.
const bare = x => String(x).replace(/[\s.;]+$/, '');
const join = xs => xs.map(bare).join('; ');

// The Notes row: plain lines first (what Ellie and the Record read), then the
// structured DATA. Results are listed in full in DATA and the first twelve in
// the text.
export function noteFor({ folder, name, fileId, modified }, d, source) {
  const head = d.kind === 'report' || folder === 'results' ? 'FROM A REPORT' : 'FROM AN APPOINTMENT';
  const where = [d.who, dateText(d.date)].filter(Boolean).join(', ');
  const out = [`${head}${where ? ': ' + where : ''}. ${d.summary}`];
  if (d.decided.length) out.push(`Decided: ${join(d.decided)}.`);
  if (d.medicines.length) out.push(`Medicines mentioned: ${join(d.medicines.map(m => m.change ? `${m.name} (${m.change})` : m.name))}. Not changed in your list until you confirm.`);
  if (d.tests.length) out.push(`Tests: ${join(d.tests)}.`);
  if (d.results.length) out.push(`Results read: ${join(d.results.slice(0, 12).map(r => `${r.test} ${r.value}${r.unit ? ' ' + r.unit : ''}${r.range ? ' (range ' + r.range + ')' : ''}${r.flag ? ' ' + r.flag : ''}`))}${d.results.length > 12 ? `; and ${d.results.length - 12} more` : ''}. Read by AI from the file: check against the report.`);
  if (d.next.length) out.push(`Next: ${join(d.next)}.`);
  out.push(`FILE: ${name}`);
  const data = { drive: folder, fileId, name, modified, source, ...d };
  return { tag: TAG, text: `${out.join('\n')}\nDATA: ${JSON.stringify(data)}` };
}

export async function digest({ folder, name, text, fileId = '', modified = '' }, { complete, req } = {}) {
  const doc = { folder: folder === 'results' ? 'results' : 'transcripts', name: str(name, 200) || 'Untitled', text: String(text || '').slice(0, MAX_TEXT) };
  let d = null, source = 'plain';
  if (doc.text.trim().length >= 40) {
    try {
      const res = await complete({ system: DIGEST_SYSTEM, user: digestUser(doc), req, web: false, effort: 'low', maxTokens: 4000 });
      const raw = json(res.text);
      d = cleanDigest(raw, doc.text);
      if (d) source = 'ai';
      else console.error(JSON.stringify({ digest: raw ? 'reply failed the checks' : 'reply was not JSON', name: doc.name.slice(0, 60) }));
    } catch (e) { console.error(JSON.stringify({ digest: 'model failed', message: String(e.message).slice(0, 160) })); }
  }
  if (!d) d = plainDigest(doc);
  return { digest: d, source, note: noteFor({ ...doc, fileId, modified }, d, source) };
}
