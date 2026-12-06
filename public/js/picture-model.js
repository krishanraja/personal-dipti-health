// The picture: one ranked view of what her record says right now, stitched
// together from the other models (insights, patterns, progress, metrics, due,
// facts). Better, not more: each item is one plain sentence about her own
// numbers, the evidence it rests on, what it bears on, when it matters, and a
// score. The front end shows the top one to three.
//
// What it looks for:
//  - trajectory: her own scores and results, extrapolated by arithmetic only
//    ("if this pace holds"), never as a probability;
//  - together: two things in her record that tend to come within a few days
//    of each other;
//  - after: her scores in the week before and after a medicine change (the
//    word is "after", never "because");
//  - since: what has changed since she last saw a doctor;
//  - blocked: what stands between an open question and its answer.
//
// Rules it keeps (D14, D38 to D45): compare her only with herself; never
// list causes; a rise only says "mention it to" the doctor who looks after
// it. Triage stays in triage.js: this model never sets or lowers a level.
// Pure; unit tested (test/picture-model.test.js).
import { checkinRows, SCORES } from './insights-model.js';
import { medEvents, beforeAfter } from './progress-model.js';
import { resultCards, MEASURES } from './metrics.js';
import { dueItems, TESTS } from './due-model.js';
import { appointments } from './facts-model.js';
import { badRun } from './patterns-model.js';
import { noteSummary, noteData, localDay } from './dipti-model.js';

const DAY = 86400000;
// Text from her record goes into patterns escaped, so a name such as
// "Dr C++" or "(ENT" can never break one.
const rx = t => String(t ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const HORIZONS = { now: 'Now', week: 'This week', appointment: 'For your next visit' };
const dayText = d => { const [, m, dd] = String(d).split('-').map(Number); return m ? `${dd} ${MON[m - 1]}` : ''; };
const addDays = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY);
const round1 = v => Math.round(v * 10) / 10;
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = v => (v === '' || v == null ? NaN : +v);
const iso = s => { const t = String(s || '').trim(); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : (Number.isFinite(Date.parse(t)) ? localDay(Date.parse(t)) : ''); };
const short = t => String(t || '').replace(/\s*\(.*\)\s*$/, '');
const nice = v => (Math.abs(v) >= 20 ? Math.round(v) : round1(v));

// Least-squares slope (per day) of points [{x: day number, y}].
export function slope(points) {
  const n = points.length;
  if (n < 2) return 0;
  const mx = points.reduce((a, p) => a + p.x, 0) / n, my = points.reduce((a, p) => a + p.y, 0) / n;
  const sxx = points.reduce((a, p) => a + (p.x - mx) ** 2, 0);
  return sxx ? points.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / sxx : 0;
}

// Who looks after a score or a test: the priority that names it, else the
// clinician whose "owns" names it.
const AREA_RE = { tooth: /\b(tooth|teeth|dental|gum|jaw)/i, abdomen: /(tummy|abdom|stomach|liver|\bgut\b|bowel)/i, fatigue: /(tired|fatigue|energy|exhaust)/i };
// Who a test belongs to, by the words her doctors' roles use.
const TEST_RE = { ggt: /liver/i, alt: /liver/i, hba1c: /sugar/i, cortisol: /(steroid|cortisol|adrenal|endocr)/i, vitd: /vitamin/i, ferritin: /(iron|tired)/i, homocysteine: /vitamin/i, ldl: /(heart|cholesterol)/i };
function owner(canon, re) {
  const p = (canon.priorities || []).find(x => x.status !== 'done' && re.test(`${x.title} ${x.why || ''}`));
  const fromP = String(p?.askWhom || '').trim();
  const c = (canon.clinicians || []).find(x => re.test(`${x.owns || ''} ${x.role || ''}`));
  const who = fromP ? short(fromP) : c ? c.name : '';
  return { priority: p?.id || '', who };
}
const mention = who => (who ? `Mention it to ${who}.` : 'Mention it to your doctor.');

// How new the newest evidence is: fresher counts for more.
function novelty(today, day) {
  const age = day ? daysBetween(day, today) : 99;
  return age <= 3 ? 1.5 : age <= 7 ? 1.2 : age <= 14 ? 1 : 0.7;
}
const quality = (n, full) => round1(clamp(n / full, 0.3, 1));
// title: the first sentence, for a small tile; the headline is the whole.
export const firstSentence = t => (String(t).match(/^.*?[.?!](?=\s|$)/) || [String(t)])[0];
function item(x) {
  const score = round1(x.consequence * x.novelty * x.quality);
  return { ...x, title: x.title || firstSentence(x.headline), score, horizonText: HORIZONS[x.horizon] };
}

/* ---------- trajectories: her own scores ---------- */
// Over the last 14 days, a move of a point a week or more. Projected seven
// days on, clamped to 0 to 10.
function scoreTrajectories(canon, today) {
  const t = Date.parse(`${today}T23:59:59Z`);
  const rows = checkinRows(canon).filter(c => c.t <= t && t - c.t <= 14 * DAY);
  const out = [];
  for (const s of SCORES) {
    const pts = rows.map(c => ({ x: (c.t - t) / DAY, y: num(c[s.key]), ts: c.tsUTC })).filter(p => Number.isFinite(p.y));
    if (pts.length < 4) continue;
    const perWeek = slope(pts) * 7;
    if (Math.abs(perWeek) < 1) continue;
    const last = pts[pts.length - 1].y;
    const ahead = clamp(Math.round(last + perWeek), 0, 10);
    if (ahead === last) continue;
    const easing = perWeek < 0;
    const { priority, who } = owner(canon, AREA_RE[s.key]);
    const by = addDays(today, 7);
    const step = Math.max(1, Math.round(Math.abs(perWeek)));
    out.push(item({
      id: `trend:${s.key}`, kind: 'trajectory', area: s.key,
      headline: easing
        ? `${s.label} has come down about ${step} point${step === 1 ? '' : 's'} a week. If this pace holds, it would be near ${ahead} by ${dayText(by)}.`
        : `${s.label} has gone up about ${step} point${step === 1 ? '' : 's'} a week. If this pace holds, it would be near ${ahead} by ${dayText(by)}. ${mention(who)}`,
      figure: String(last), unit: '/10', figureLabel: `${s.label} now`,
      visual: { type: 'spark', values: pts.map(p => p.y), min: 0, max: 10 },
      evidence: pts.map(p => `checkin:${p.ts}`),
      bears: { priority, label: lower(s.label) },
      horizon: easing ? 'week' : 'now',
      consequence: easing ? 1 : last >= 7 ? 3 : 2,
      novelty: novelty(today, localDay(Date.parse(pts[pts.length - 1].ts))),
      quality: quality(pts.length, 7),
      direction: easing ? 'easing' : 'rising',
    }));
  }
  return out;
}

/* ---------- trajectories: her results ---------- */
// Three or more readings of one test that all moved the same way. The next
// reading is the last plus the average step between readings.
function resultTrajectories(canon, today) {
  const out = [];
  for (const c of resultCards(canon.testResults || [])) {
    const pts = c.points.slice(-4);
    if (pts.length < 3) continue;
    const steps = pts.slice(1).map((p, i) => p.value - pts[i].value);
    const up = steps.every(d => d > 0), down = steps.every(d => d < 0);
    if (!up && !down) continue;
    const avg = steps.reduce((a, b) => a + b, 0) / steps.length;
    const last = pts[pts.length - 1];
    const next = nice(last.value + avg);
    const range = last.range || {};
    const outside = c.flag === 'high' || c.flag === 'low';
    const away = (c.flag === 'high' && up) || (c.flag === 'low' && down);
    const def = MEASURES[c.key];
    const { priority, who } = owner(canon, TEST_RE[c.key] || new RegExp(`\\b${rx(def.short)}\\b`, 'i'));
    const values = pts.map(p => p.value);
    out.push(item({
      id: `result:${c.key}`, kind: 'trajectory', area: c.key,
      title: `${def.short}: ${up ? 'up' : 'down'} at each of ${pts.length} tests`,
      headline: `${def.short} has gone ${up ? 'up' : 'down'} at each of your last ${pts.length} tests (${values[0]} to ${last.value}). If this pace holds, the next would be near ${next}${outside ? `; the usual range is ${range.low ?? 0} to ${range.high ?? ''}` : ''}.${away ? ` ${mention(who)}` : ''}`,
      figure: String(last.value), unit: def.unit, figureLabel: `${def.short}, ${dayText(iso(last.date))}`,
      visual: { type: 'spark', values, band: range },
      evidence: pts.map(p => `result:${def.short}:${iso(p.date)}`),
      bears: { priority, label: def.short },
      horizon: away ? 'appointment' : 'week',
      consequence: away ? 3 : outside ? 2 : 1,
      novelty: novelty(today, iso(last.date)),
      quality: quality(pts.length, 3),
      direction: away ? 'away' : outside ? 'towards' : 'in range',
    }));
  }
  return out;
}

/* ---------- what tends to come together ---------- */
// Days in her record when something stood out: a score at least two points
// above her own usual, a very low mood, poor sleep, or a symptom she logged.
export function signalDays(canon = {}) {
  const rows = checkinRows(canon);
  const usual = {};
  for (const s of SCORES) {
    const v = rows.map(c => num(c[s.key])).filter(Number.isFinite).sort((a, b) => a - b);
    usual[s.key] = v.length ? v[Math.floor(v.length / 2)] : null;
  }
  const ev = [];
  for (const c of rows) {
    const day = localDay(c.t);
    for (const s of SCORES) if (usual[s.key] != null && num(c[s.key]) >= usual[s.key] + 2) ev.push({ day, sig: `high-${s.key}`, label: `higher ${lower(s.label)}`, id: `checkin:${c.tsUTC}` });
    if (c.mood === 'very-low') ev.push({ day, sig: 'mood', label: 'a very low mood', id: `checkin:${c.tsUTC}` });
    if (c.sleep === 'poor') ev.push({ day, sig: 'sleep', label: 'poor sleep', id: `checkin:${c.tsUTC}` });
  }
  for (const n of canon.notes || []) {
    if (n.tag !== 'symptom-log') continue;
    const d = noteData(n), t = Date.parse(n.tsUTC);
    if (!d?.symptom || !Number.isFinite(t)) continue;
    ev.push({ day: localDay(t), sig: `log-${d.symptom}`, label: `${String(noteSummary(n).replace(/^SYMPTOM:\s*/, '').split(',')[0]).toLowerCase()} logged`, id: `note:${n.tsUTC}` });
  }
  return ev;
}
const WITHIN = 2; // days apart, either way
export function together(canon = {}, today) {
  const from = addDays(today, -28);
  const ev = signalDays(canon).filter(e => e.day >= from && e.day <= today);
  const sigs = [...new Set(ev.map(e => e.sig))];
  const out = [];
  for (let i = 0; i < sigs.length; i++) for (let j = i + 1; j < sigs.length; j++) {
    const A = ev.filter(e => e.sig === sigs[i]), B = ev.filter(e => e.sig === sigs[j]);
    const aDays = [...new Set(A.map(e => e.day))], bDays = [...new Set(B.map(e => e.day))];
    // Counted from the rarer of the two: each of its days with the other near.
    const [rare, other] = aDays.length <= bDays.length ? [aDays, bDays] : [bDays, aDays];
    const hits = rare.filter(d => other.some(b => Math.abs(daysBetween(d, b)) <= WITHIN));
    const fewer = rare.length;
    if (hits.length < 3 || hits.length / Math.max(1, fewer) < 0.6) continue;
    const latest = [...hits].sort().pop();
    const first = A[0].label, second = B[0].label;
    out.push(item({
      id: `together:${sigs[i]}+${sigs[j]}`, kind: 'together',
      title: `${first.charAt(0).toUpperCase() + first.slice(1)} and ${second} came together`,
      headline: `${first.charAt(0).toUpperCase() + first.slice(1)} and ${second} have come within ${WITHIN} days of each other ${hits.length} times in the last 4 weeks.`,
      figure: String(hits.length), unit: 'times in 4 weeks', figureLabel: 'In 4 weeks',
      visual: null,
      evidence: [...A, ...B].map(e => e.id),
      bears: { priority: '', label: `${first} and ${second}` },
      horizon: 'week', consequence: 2,
      novelty: novelty(today, latest), quality: quality(hits.length, 5),
    }));
  }
  return out;
}

/* ---------- counts before and after a medicine change ---------- */
// "Medicine B dose changed (10 mg to 20 mg)" reads as "the Medicine B dose
// went from 10 mg to 20 mg"; several changes on one day join with "and".
const changeWords = c => String(c).split('; ').map(x => x
  .replace(/^(.+) dose changed \((.+)\)$/, 'the $1 dose went from $2')
  .replace(/^(.+) timing changed \((.+)\)$/, 'the $1 timing went from $2')
  .replace(/^(.+) added to the list$/, '$1 was added to your list')).join(' and ');
// The check-ins the before and after averages rest on (the day itself left out).
const windowIds = (canon, day) => checkinRows(canon).filter(c => { const d = localDay(c.t); return d !== day && Math.abs(daysBetween(day, d)) <= 7; }).map(c => `checkin:${c.tsUTC}`);
function afterChanges(canon, today) {
  const out = [];
  const events = medEvents(canon).filter(e => daysBetween(e.day, today) >= 3 && daysBetween(e.day, today) <= 45);
  for (const r of beforeAfter(canon, events)) {
    for (const s of SCORES) {
      const c = r[s.key];
      if (c.nb < 2 || c.na < 2 || c.before == null || c.after == null) continue;
      const diff = round1(c.after - c.before);
      if (Math.abs(diff) < 1) continue;
      const { priority } = owner(canon, AREA_RE[s.key]);
      out.push(item({
        id: `after:${r.n}:${s.key}`, kind: 'after', area: s.key,
        title: `${s.label} in the week after a medicine change`,
        headline: `After ${changeWords(r.change)} on ${dayText(r.day)}, ${lower(s.label)} averaged ${c.after} over the next week, from ${c.before} the week before (${c.nb} and ${c.na} check-ins). Other things change too.`,
        figure: String(c.after), unit: `/10, from ${c.before}`, figureLabel: `${s.label}, week after`,
        visual: null,
        evidence: [`med:${r.day}`, ...windowIds(canon, r.day)],
        bears: { priority, label: lower(s.label) },
        horizon: 'appointment', consequence: 2,
        novelty: novelty(today, r.day), quality: quality(Math.min(c.nb, c.na), 4),
      }));
    }
  }
  return out;
}

/* ---------- what has changed since the last clinician contact ---------- */
// Her last contact with each doctor: a visit she said she went to (status
// "done" in the Appointments tab), or their "last seen" date.
export function lastContact(canon = {}, name, today) {
  const re = new RegExp(`\\b${rx(name)}\\b`, 'i');
  const ap = appointments(canon, today);
  const seen = ap.earlier.filter(a => a.status === 'done' && re.test(a.with)).map(a => a.date);
  const c = (canon.clinicians || []).find(x => x.name === name);
  if (c && iso(c.lastSeen)) seen.push(iso(c.lastSeen));
  return seen.filter(d => d <= today).sort().pop() || '';
}
function sinceContact(canon, today) {
  const out = [];
  const t = Date.parse(`${today}T23:59:59Z`);
  const rows = checkinRows(canon);
  const meds = medEvents(canon);
  const up = appointments(canon, today).upcoming;
  for (const c of canon.clinicians || []) {
    const since = lastContact(canon, c.name, today);
    if (!since || daysBetween(since, today) < 7) continue;
    const re = new RegExp(`(${String(c.owns || '').split(/[,;]\s*/).filter(Boolean).map(w => rx(w.split(/\s+/)[0])).filter(Boolean).join('|') || '^$'})`, 'i');
    const results = (canon.testResults || []).filter(r => iso(r.date) > since);
    const changes = meds.filter(e => e.day > since).flatMap(e => e.items);
    const area = SCORES.find(s => AREA_RE[s.key].test(`${c.owns} ${c.role}`));
    let scoreLine = '', scoreIds = [];
    if (area) {
      const before = rows.filter(r => localDay(r.t) <= since && Date.parse(`${since}T23:59:59Z`) - r.t <= 14 * DAY).map(r => num(r[area.key])).filter(Number.isFinite);
      const after = rows.filter(r => localDay(r.t) > since && r.t <= t);
      const av = after.map(r => num(r[area.key])).filter(Number.isFinite);
      scoreIds = after.map(r => `checkin:${r.tsUTC}`);
      if (av.length >= 3) {
        const m = round1(av.reduce((a, b) => a + b, 0) / av.length);
        const b = before.length ? round1(before.reduce((a, x) => a + x, 0) / before.length) : null;
        scoreLine = b == null ? `${lower(area.label)} has averaged ${m} over ${av.length} check-ins` : `${lower(area.label)} has averaged ${m}, from ${b} before`;
      }
    }
    const bits = [
      results.length ? `${results.length} new result${results.length === 1 ? '' : 's'}` : '',
      changes.length ? `${changes.length} medicine change${changes.length === 1 ? '' : 's'}` : '',
      scoreLine,
    ].filter(Boolean);
    if (!bits.length) continue;
    const next = up.find(a => new RegExp(`\\b${rx(c.name)}\\b`, 'i').test(a.with));
    const list = bits.length === 1 ? bits[0] : `${bits.slice(0, -1).join(', ')} and ${bits[bits.length - 1]}`;
    const owned = (canon.priorities || []).find(p => p.status !== 'done' && new RegExp(`\\b${rx(c.name)}\\b`, 'i').test(p.askWhom || ''));
    out.push(item({
      id: `since:${c.name}`, kind: 'since',
      title: `Since you last saw ${c.name}`,
      headline: `Since you last saw ${c.name} (${dayText(since)}): ${list}.${next ? ` Worth taking to your visit on ${dayText(next.date)}.` : ''}`,
      figure: String(daysBetween(since, today)), unit: 'days ago', figureLabel: `Since ${c.name}`,
      visual: null,
      evidence: [`clinician:${c.name}:${since}`, ...results.map(r => `result:${r.test}:${iso(r.date)}`), ...meds.filter(e => e.day > since).map(e => `med:${e.day}`), ...scoreIds],
      bears: { priority: owned?.id || '', label: c.name },
      horizon: next ? 'appointment' : 'week',
      consequence: next ? 2 : 1.5,
      novelty: novelty(today, [...results.map(r => iso(r.date)), ...meds.map(e => e.day)].filter(d => d > since).sort().pop() || since),
      quality: quality(bits.length + (results.length ? 1 : 0), 3),
    }));
  }
  return out;
}

/* ---------- what is blocking an open question ---------- */
function blocked(canon, today) {
  const out = [];
  const due = dueItems(canon, today);
  const up = appointments(canon, today).upcoming;
  const open = (canon.questions || []).filter(q => q.status !== 'answered' && q.question);
  const used = new Set();
  // A question about a test, and that test's result is still awaited.
  for (const q of open) {
    const tests = TESTS.filter(x => x.re.test(q.question)).map(x => x.key);
    const d = due.find(x => x.kind === 'result' && tests.some(k => x.id.includes(k)));
    if (!d) continue;
    used.add(q.id);
    out.push(item({
      id: `blocked:${q.id}`, kind: 'blocked',
      title: `A question waits on the ${d.title.toLowerCase()}`,
      headline: `Your question "${q.question}" is waiting on the ${d.title.toLowerCase()}. ${d.line}`,
      figure: String(daysBetween(d.due, today)), unit: 'days waiting', figureLabel: 'Waiting',
      visual: null,
      evidence: [`question:${q.id}`, `due:${d.id}`],
      bears: { priority: q.priority ? `P${String(q.priority).replace(/^P/i, '')}` : '', label: short(q.askWhom) || 'your doctor' },
      horizon: 'week', consequence: 2,
      novelty: novelty(today, d.due), quality: 1,
    }));
  }
  // Questions for a doctor, with no visit booked with them.
  const by = new Map();
  for (const q of open) {
    if (used.has(q.id)) continue;
    const who = short(q.askWhom);
    if (!who) continue;
    if (!by.has(who)) by.set(who, []);
    by.get(who).push(q);
  }
  for (const [who, qs] of by) {
    if (up.some(a => new RegExp(`\\b${rx(who.split(' ').slice(0, 2).join(' '))}\\b`, 'i').test(a.with))) continue;
    const cancelled = due.find(x => x.kind === 'visit');
    const p = (canon.priorities || []).find(x => x.status !== 'done' && short(x.askWhom) === who);
    const visitLine = cancelled && p && cancelled.id.includes(p.id) ? ' The last visit was cancelled.' : '';
    out.push(item({
      id: `blocked:${who}`, kind: 'blocked',
      title: `${qs.length === 1 ? 'A question waits' : `${qs.length} questions wait`} for ${who}`,
      headline: `${qs.length} question${qs.length === 1 ? ' is' : 's are'} waiting for ${who}, and no visit with them is booked.${visitLine}`,
      figure: String(qs.length), unit: qs.length === 1 ? 'question' : 'questions', figureLabel: `For ${who}`,
      visual: null,
      evidence: qs.map(q => `question:${q.id}`),
      bears: { priority: p?.id || '', label: who },
      horizon: 'appointment', consequence: visitLine ? 2 : 1.5,
      novelty: visitLine ? 1.2 : 0.7, quality: quality(qs.length, 3),
    }));
  }
  return out;
}

/* ---------- a run of bad days (patterns-model.js) ---------- */
// The run card's pattern, as the first thing in the picture. Its one thing to
// do today stays on the card itself.
function run(canon, today) {
  const r = badRun(canon, new Date(`${today}T23:59:59Z`));
  if (!r) return [];
  const rows = checkinRows(canon).slice(-3);
  const key = SCORES.find(s => s.key === r.key);
  return [item({
    id: `run:${r.key}`, kind: 'run', area: r.key === 'mood' ? 'mood' : r.key, run: r,
    title: r.title,
    headline: r.pattern,
    figure: r.kind === 'pain' ? String(num(rows[rows.length - 1]?.[r.key])) : r.kind === 'mood' ? '3' : '2', unit: r.kind === 'pain' ? '/10' : 'times', figureLabel: r.title,
    visual: key ? { type: 'spark', values: rows.map(c => num(c[r.key])).filter(Number.isFinite), min: 0, max: 10 } : null,
    evidence: r.kind === 'tired' ? [`note:${r.last}`] : rows.map(c => `checkin:${c.tsUTC}`),
    bears: { priority: owner(canon, AREA_RE[r.key] || /mood/i).priority, label: r.kind === 'mood' ? 'how you feel' : key ? lower(key.label) : 'tiredness' },
    horizon: 'now', consequence: 3, novelty: 1.5, quality: 1,
  })];
}

// Everything, best first. today: 'YYYY-MM-DD' in her time zone.
export function picture(canon = {}, today = localDay(Date.now())) {
  // Each part runs on its own: one that fails on unusual data drops out
  // quietly, and the rest of the picture still shows.
  const safe = fn => { try { return fn(canon, today) || []; } catch { return []; } };
  const all = [run, scoreTrajectories, resultTrajectories, together, afterChanges, sinceContact, blocked]
    .flatMap(safe).filter(x => x.headline && x.evidence?.length);
  // One item per thing it bears on, so the top three are three different things.
  const seen = new Set();
  return all.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).filter(x => {
    const k = x.area || x.id;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
export const top = (canon, today, n = 3) => picture(canon, today).slice(0, n);

/* ---------- the wording rules ---------- */
// Words the picture and the write-up never use: diagnosis words, risk and
// probability, cause, reassurance, and instructions about medicines or tests.
export const UNSAFE = [
  ['diagnosis', /\b(diagnos\w*|syndrome|disease|disorder|cancer|tumou?r|malignan\w*|infection|failure|deficien\w*|condition is)\b/i],
  ['risk', /\b(risks?|risky|danger\w*)\b/i],
  ['probability', /\b(chances?|likel(y|ihood)|unlikely|probabl[ey]|probability|odds|percent|possibly|may be due)\b|\d\s?%/i],
  ['cause', /\b(because|caused?|causing|due to|leads? to|results? in|thanks to)\b/i],
  ['reassurance', /\b(nothing to worry|don'?t worry|no need to worry|reassur\w*|you(?:'re| are) fine|all fine|nothing serious|perfectly normal)\b/i],
  ['instruction', /\b(start|stop|increase|decrease|reduce|double|halve|skip|switch|take|taking more|cut down)\b[^.]{0,40}\b(medicine|tablet|dose|mg|steroid|pred\w*|supplement)/i],
  ['instruction', /\b(you should|you must|you need to|make sure you|try to|be sure to|book a|get a test|have a test)\b/i],
  ['dash', /[—–]/],
];
export function unsafeWords(text) {
  const t = String(text || '');
  return UNSAFE.filter(([, re]) => re.test(t)).map(([k]) => k);
}

// The plain write-up the app shows when the model's own is not available or
// does not pass the rules: the items in order, then what to ask next.
export function plainWriteUp(items = []) {
  if (!items.length) return { text: 'Nothing in your record stands out right now.', ask: [] };
  // The doctors the items name; each gets one question.
  const doctors = [...new Set(items.flatMap(x => String(x.headline).match(/\bDr [A-Z][a-z]+/g) || []))].slice(0, 2);
  const ask = doctors.length ? doctors.map(d => `${d}, could we look at these numbers together at my next visit?`) : ['Could we look at these numbers together at my next visit?'];
  return { text: items.map(x => x.headline).join('\n\n'), ask };
}
