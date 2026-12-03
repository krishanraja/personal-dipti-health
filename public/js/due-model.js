// What is due, worked out from her own record, never typed in twice:
//  - a test a step or note says to repeat ("check X in 1 month"), due from
//    the day that step was written;
//  - a test result she was told about (ordered, taken, sent) over two weeks
//    ago, with no matching row in her test results;
//  - a visit that was cancelled, with nothing booked since.
// Each one clears itself when the record answers it (a matching result, a
// new booking), or when she says it is not needed (a `due-cleared` note).
// The Sheet's evening email runs a copy of these rules (apps-script/Code.gs,
// dueLines_), held equal by a test. Pure; unit tested.
import { noteSummary, noteData, localDay } from './dipti-model.js';

export const CLEARED = 'due-cleared';
export const WAIT_DAYS = 14; // a result is "awaited" after this long
export const SOON_DAYS = 7; // a test shows this long before it is due

// Tests by the words her doctors and labs use for them.
export const TESTS = [
  { key: 'liver', label: 'liver test', re: /\b(lft|lfts|liver|sgpt|sgot|alt|ast|ggt|bilirubin)\b/i },
  { key: 'blood', label: 'blood count', re: /\b(hmg|hemogram|haemogram|cbc|blood count|hb|haemoglobin|hemoglobin|platelets?)\b/i },
  { key: 'sugar', label: 'sugar test', re: /\b(hba1c|sugar|glucose)\b/i },
  { key: 'thyroid', label: 'thyroid test', re: /\b(tsh|thyroid|t3|t4)\b/i },
  { key: 'kidney', label: 'kidney test', re: /\b(kft|rft|kidney|creatinine|urea)\b/i },
  { key: 'cortisol', label: 'cortisol test', re: /\bcortisol\b/i },
  { key: 'vitd', label: 'vitamin D test', re: /\bvit(amin)?\.? ?d\b/i },
  { key: 'b12', label: 'B12 test', re: /\b(b12|cobalamin)\b/i },
  { key: 'stool', label: 'stool test', re: /\bstool\b/i },
  { key: 'urine', label: 'urine test', re: /\burine\b/i },
];
const testsIn = s => TESTS.filter(x => x.re.test(s));

const DAY = 86400000;
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, six: 6 };
const REPEAT = /\b(?:check|re-?check|repeat|redo|re-?do|retest|re-?test)\s+([a-z0-9 ,&/+.-]{2,50}?)\s+(?:again\s+)?(?:in|after)\s+(?:about\s+)?(\d+|an?|one|two|three|four|six)\s+(day|week|month)s?\b/ig;
const ORDERED = /\b([a-z0-9][a-z0-9 .-]{1,30}?)\s+tests?\s+(?:were\s+|was\s+|have been\s+|has been\s+)?(ordered|taken|sent|given)\b/ig;
const VISIT = /\b(consult|consultation|appointment|visit|see|seeing|review|follow[- ]?up|meet|check-?up)\b/i;
const CANCEL = /\bcancel(l?ed|s)?\b/i;
const BOOKED = /\b(booked|appointment (on|for|at))\b/i;

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayText = d => { const [, m, dd] = String(d).split('-').map(Number); return m ? `${dd} ${MON[m - 1]}` : ''; };
const dayOfTs = s => { const t = Date.parse(s); return Number.isFinite(t) ? localDay(t) : /^\d{4}-\d{2}-\d{2}/.test(String(s)) ? String(s).slice(0, 10) : ''; };
const addDays = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
function addUnit(d, n, unit) {
  if (unit !== 'month') return addDays(d, n * (unit === 'week' ? 7 : 1));
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCMonth(x.getUTCMonth() + n);
  return x.toISOString().slice(0, 10);
}
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY);
const join = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// Every dated piece of text in her record: steps and plans (dated by when
// the Changelog says they were written), and her notes.
export function textsOf(canon = {}) {
  const out = [];
  const log = (canon.changelog || []).filter(r => r.tab === 'Priorities' && /\.(nextStep|plan)$/.test(r.key));
  for (const r of log) if (String(r.new || '').trim()) out.push({ text: String(r.new), day: dayOfTs(r.ts), from: 'step' });
  for (const p of canon.priorities || []) for (const field of ['nextStep', 'plan']) {
    const v = String(p[field] || '').trim();
    if (!v || log.some(r => r.key === `${p.id}.${field}` && String(r.new).trim() === v)) continue;
    const day = dayOfTs(p.updated);
    if (day) out.push({ text: v, day, from: 'step' });
  }
  for (const n of canon.notes || []) {
    if (!/^(fact|dipti-says|record|journal|found-out|symptom-log)$/.test(n.tag)) continue;
    const day = dayOfTs(n.tsUTC);
    if (day) out.push({ text: noteSummary(n), day, from: 'note' });
  }
  return out.filter(x => x.day).sort((a, b) => a.day.localeCompare(b.day));
}

const clearedIds = canon => new Set((canon.notes || []).filter(n => n.tag === CLEARED).map(n => noteData(n)?.id).filter(Boolean));
const resultSince = (canon, test, day) => (canon.testResults || []).some(r => test.re.test(`${r.test} ${r.notes || ''}`) && dayOfTs(r.date) >= day);

// Tests a step or note says to repeat. One item per set of tests, from the
// latest instruction; tests with a result since then drop out of it.
function testsDue(canon, today, texts, cleared) {
  const by = new Map();
  for (const x of texts) {
    for (const m of x.text.matchAll(REPEAT)) {
      const tests = testsIn(m[1]);
      if (!tests.length) continue;
      const n = /^\d+$/.test(m[2]) ? +m[2] : NUM[m[2].toLowerCase()] || 1;
      const id = `test:${tests.map(t => t.key).join('+')}`;
      by.set(id, { id, tests, from: x.day, due: addUnit(x.day, n, m[3].toLowerCase()) });
    }
  }
  const out = [];
  for (const it of by.values()) {
    if (cleared.has(it.id)) continue;
    const left = it.tests.filter(t => !resultSince(canon, t, it.from));
    if (!left.length) continue;
    const toGo = daysBetween(today, it.due);
    if (toGo > SOON_DAYS || toGo < -60) continue;
    const what = cap(join(left.map(t => t.label)));
    out.push({
      id: it.id, kind: 'test', due: it.due, title: what,
      line: toGo < 0 ? `Was due about ${dayText(it.due)}` : toGo === 0 ? 'Due about today' : `Due about ${dayText(it.due)}`,
      email: `${what}: due about ${dayText(it.due)}`,
      actions: [['result', 'Add the result'], ['clear', 'Done or not needed']],
    });
  }
  return out;
}

// Results she was told were on their way, over two weeks ago, with none in
// her test results since. Worded as a question: the record cannot know
// whether the test was ever done.
function resultsAwaited(canon, today, texts, cleared) {
  const by = new Map();
  for (const x of texts) {
    for (const m of x.text.matchAll(ORDERED)) {
      if (/^no\b/i.test(m[1].trim())) continue;
      for (const t of testsIn(m[1])) {
        const id = `result:${t.key}`;
        if (!by.has(id)) by.set(id, { id, t, from: x.day });
      }
    }
  }
  const out = [];
  for (const it of by.values()) {
    if (cleared.has(it.id) || resultSince(canon, it.t, it.from)) continue;
    const waited = daysBetween(it.from, today);
    if (waited < WAIT_DAYS || waited > 120) continue;
    const what = cap(`${it.t.label} result`);
    out.push({
      id: it.id, kind: 'result', due: it.from, title: what,
      line: `Asked for around ${dayText(it.from)}. Any result yet?`,
      email: `${what}: asked for around ${dayText(it.from)}, none in your record yet`,
      actions: [['result', 'Add the result'], ['clear', 'Not needed']],
    });
  }
  return out;
}

// A visit that was cancelled (its step went from the visit to "Cancelled"),
// with no appointment and no booked step since.
function visitsCancelled(canon, today, cleared) {
  const rows = (canon.changelog || []).filter(r => r.tab === 'Priorities' && /\.nextStep$/.test(r.key))
    .map(r => ({ pid: r.key.split('.')[0], text: String(r.new || '').trim(), day: dayOfTs(r.ts), t: Date.parse(r.ts) || 0 }))
    .filter(r => r.day).sort((a, b) => a.t - b.t);
  const out = [];
  const pids = [...new Set(rows.map(r => r.pid))];
  for (const pid of pids) {
    const steps = rows.filter(r => r.pid === pid);
    let prev = '';
    steps.forEach((r, i) => {
      if (r.text && CANCEL.test(r.text)) {
        const visit = VISIT.test(r.text) && r.text.length > 12 ? r.text : prev;
        const id = `visit:${pid}:${r.day}`;
        const later = steps.slice(i + 1).some(s => s.text && BOOKED.test(s.text) && !CANCEL.test(s.text));
        const appt = (canon.appointments || []).some(a => dayOfTs(a.date) >= r.day && a.status !== 'cancelled');
        const age = daysBetween(r.day, today);
        if (VISIT.test(visit) && !later && !appt && !cleared.has(id) && age >= 0 && age <= 60) {
          out.push({
            id, kind: 'visit', due: r.day, title: 'A new visit',
            line: `"${visit.replace(/\.$/, '')}" was cancelled on ${dayText(r.day)}. Nothing new is booked.`,
            email: `A new visit: the last one was cancelled on ${dayText(r.day)}`,
            actions: [['appt', 'Add an appointment'], ['clear', 'Not needed']],
          });
        }
      }
      if (r.text && !CANCEL.test(r.text)) prev = r.text;
    });
  }
  // One per priority: the latest cancellation.
  const seen = new Set();
  return out.reverse().filter(x => { const k = x.id.split(':')[1]; if (seen.has(k)) return false; seen.add(k); return true; }).reverse();
}

// Everything due, soonest first.
export function dueItems(canon = {}, today = localDay(Date.now())) {
  const texts = textsOf(canon), cleared = clearedIds(canon);
  return [...testsDue(canon, today, texts, cleared), ...resultsAwaited(canon, today, texts, cleared), ...visitsCancelled(canon, today, cleared)]
    .sort((a, b) => a.due.localeCompare(b.due));
}

// The lines for the evening email: due within the week, at most two.
export function emailLines(canon, today) {
  return dueItems(canon, today).filter(x => x.kind !== 'test' || daysBetween(today, x.due) <= SOON_DAYS).slice(0, 2).map(x => x.email);
}

// The Notes row for "not needed".
export const clearNote = item => ({ tag: CLEARED, text: `NOT NEEDED: ${item.title}\nDATA: ${JSON.stringify({ id: item.id })}` });
