// Chat with the doctor. Each message gets an evidence-grounded reply on the spot.
// Order of operations: deterministic red-flag triage first (never depends on
// the model), then a model reply grounded in her record, the research pack in
// her Sheet and the general evidence corpus, streamed as it is written, then
// the message is logged to the sheet and any new facts go into the bank.
import { cleanUpdates } from '../lib/updates.js';
import { requireAuth, byFor } from '../lib/auth.js';
import { readCanon, write } from '../lib/sheet.js';
import { corpus, retrieve, refsFor } from '../lib/knowledge.js';
import { complete, hostOf, isTrusted } from '../lib/ai.js';
import { replyStream } from '../lib/reply-stream.js';
import { RESULTS_RULES, cleanResults, imageBlock, checkImage } from '../lib/photo.js';
import { triage, maxLevel, LEVELS, CONTACTS, CONTACTS_SELF, SICK_DAY } from '../public/js/triage.js';
import { bank, bankText, facts, factNote, FACT_TOPICS } from '../public/js/knowledge-bank.js';
import { pauseOf, stepState } from '../public/js/pause-model.js';
import { dueItems } from '../public/js/due-model.js';
import { badRun } from '../public/js/patterns-model.js';
import { medEvents, beforeAfter, cellText, SCORES } from '../public/js/progress-model.js';
import { dayOf } from '../public/js/facts-model.js';
import { localDay, repeatAsk } from '../public/js/dipti-model.js';
import { evidenceText, entitiesIn, related } from '../public/js/evidence.js';
import { trailsText } from '../public/js/trails-model.js';
import { person } from '../public/js/people.js';
import { DOCTOR } from '../public/js/persona.js';
import { roster } from '../lib/people.js';

const PII_KEYS = /aadhaar|aadhar|pan\b|passport|nhs number|address|street|phone|mobile|email|dob|birth|pin ?code|postcode|insurance|policy/i;

// One pulled file for Ellie: its plain lines, and every result it read (the
// note's own text lists only the first twelve).
function driveLine(n) {
  const [text, data] = String(n.text).split('\nDATA: ');
  let all = [];
  try { all = JSON.parse(data || '{}').results || []; } catch { /* plain note */ }
  const lines = text.split('\n').filter(l => !/^Results read:/.test(l) || !all.length).join(' ').slice(0, 1500);
  const res = all.map(r => `${r.test} ${r.value}${r.unit ? ' ' + r.unit : ''}${r.range ? ' (range ' + r.range + ')' : ''}`).join('; ');
  return `- pulled ${String(n.tsUTC).slice(0, 10)}: ${lines}${res ? ` Results read by AI from the file (check against the report): ${res.slice(0, 3500)}` : ''}`;
}

export function patientContext(canon) {
  if (!canon) return 'Her live record could not be loaded right now. Answer from the evidence corpus and say that her record was unavailable.';
  const profile = Object.entries(canon.profile || {})
    .filter(([k]) => !PII_KEYS.test(k))
    .map(([k, v]) => `${k}: ${v}`).join('\n');
  const rows = (arr, n, fn) => (arr || []).slice(-n).map(fn).join('\n') || '(none recorded)';
  const routine = /^(meds-taken|fact|concern|drive-done)$/;
  const today = dayOf();
  const meds = (canon.medications || []);
  const run = badRun(canon, new Date());
  const changes = beforeAfter(canon, medEvents(canon)).slice(-6);
  return [
    '## Profile', profile || '(none)',
    '## Her priorities right now (in her order)', rows([...(canon.priorities || [])].sort((a, b) => (+a.rank || 9) - (+b.rank || 9)), 10, p => { const z = pauseOf(canon, p, today); return `- ${p.id} [${p.status}] ${p.title}. Why: ${p.why} Plan: ${String(p.plan).replace(/\n/g, ' / ')} Next step: ${p.nextStep}${stepState(canon, p, today)?.state === 'done' ? ' [SHE HAS DONE THIS STEP; the next one is not set yet]' : ''}${p.askWhom ? ' (' + p.askWhom + ')' : ''}${z ? ` [SHE HAS SET THIS STEP ASIDE ${z.until ? 'until ' + z.until : 'until she brings it back'}${z.reason ? '. Her reason: ' + z.reason : ''}. Respect it: do not push this step. You may help with other parts of the plan, and if she raises it, ask gently whether she wants to bring it back.]` : ''}`; }),
    '## Conditions (Doc = in a report; Stated = she said it)', rows(canon.conditions, 40, c => `- ${c.name} [${c.status}, ${c.evidence || '?'}] since ${c.since}. ${c.notes}`),
    '## Medicines: her current list, with what the last written prescription says', rows(meds.filter(m => m.status !== 'stopped'), 40, m => `- ${m.name}${m.generic ? ' (' + m.generic + ')' : ''}: ${m.dose} ${m.timing}. Prescription: ${m.rx || 'not on it'}. For: ${m.purpose}${m.status === 'check' ? ' [CHECK: differs from the prescription]' : ''}`),
    '## Stopped medicines', rows(meds.filter(m => m.status === 'stopped'), 30, m => `- ${m.name}: ${m.dose} ${m.timing}`),
    '## Test results (oldest first)', rows(canon.testResults, 120, t => `- ${t.date} ${t.test}: ${t.result}${t.range ? ' (range ' + t.range + ')' : ''}${t.notes ? ' ' + t.notes : ''}`),
    '## Recent check-ins, scores 0 to 10 (oldest first)', rows(canon.checkins, 8, c => `- ${c.tsLocal}: tooth=${c.tooth} tummy=${c.abdomen} tiredness=${c.fatigue} sleep=${c.sleep} bowels=${c.bowels} mood=${c.mood} -> ${c.verdict}. ${c.notes}`),
    '## From her appointment transcripts and reports (her Drive folders, read by AI each week; quote them as what the file says, and say to check a number against the report)', rows((canon.notes || []).filter(n => n.tag === 'drive'), 6, driveLine),
    '## Recent logs and notes (oldest first)', rows((canon.notes || []).filter(n => n.by !== 'claude-test' && !routine.test(n.tag) && n.tag !== 'drive'), 20, n => `- ${String(n.tsUTC).slice(0, 10)} [${n.tag}] by ${n.by}: ${String(n.text).replace(/\n(RID|DATA):[\s\S]*$/, '')}`),
    '## Appointments (id, date, with, status)', rows([...(canon.appointments || [])].sort((a, b) => String(a.date).localeCompare(String(b.date))), 20, a => `- ${a.id} ${String(a.date).slice(0, 15)} ${a.time || ''} with ${a.with}${a.for ? ' for ' + a.for : ''} [${a.status || 'booked'}]`),
    '## Her doctors', rows(canon.clinicians, 20, c => `- ${c.name}: ${c.role}. Looks after: ${c.owns}${c.lastSeen ? '. Last seen ' + c.lastSeen : ''}`),
    '## Open questions for her doctors', rows((canon.questions || []).filter(q => q.status !== 'answered'), 25, q => `- ${q.id} (${q.askWhom}, p${q.priority}): ${q.question}`),
    '## Things in her record that disagree or are unknown', rows((canon.gaps || []).filter(g => g.status !== 'closed'), 20, g => `- ${g.id}: ${g.gap}. Settled by: ${g.whatAnswersIt}`),
    '## Due, worked out from her record (raise gently if it fits; never as a lecture)', rows(dueItems(canon, today), 6, d => `- ${d.title}: ${d.line}`),
    '## A run in her recent check-ins (shown to her on Today)', run ? `- ${run.pattern} The one thing suggested today: ${run.todo}` : '(none)',
    '## Medicine changes, with the week before and after (side by side only; never say one caused the other)', rows(changes, 6, r => `- ${r.day}: ${r.change}. ${SCORES.map(sc => `${sc.label.toLowerCase()} ${cellText(r[sc.key])}`).join(', ')}`),
    '## Knowledge bank (distilled from every entry since records began)', bankText(bank(canon)),
  ].join('\n');
}

export function systemPrompt(canon) {
  const { name } = DOCTOR;
  return `You are ${name}, the doctor inside a private health app used by Dipti. Who she is, where she lives and her whole record are in her profile and record below. A family member (usually Krish) sometimes uses it to help her; you are told who is chatting. A graded research pack about her medicines is below too.

Your character: a young English GP, warm, unhurried and steady, trained in the NHS. Plain British English. Kind and a little light when things are fine; clear and direct when something matters. You know her whole record, so she never has to repeat herself.

How to reply (this is what makes you useful):
- This is a chat. Short, warm, direct. Answer the question first, in plain words. A yes or no question gets "Yes" or "No" first. Never dodge.
- Keep worry in proportion. Your first sentence says plainly how much this needs worrying about, and why, using her own results where they help (for example "Your ultrasound on 6 October showed a normal gallbladder, so..."). Reassure when the evidence supports it, and say so with confidence.
- Give ONE clear next step, with who to contact and the exact words to use. Not a menu.
- Never list possible diagnoses or rare causes. Never speculate about conditions her doctors have not diagnosed. The research pack lists suggestions from past chatbot conversations that were never diagnosed; do not raise them. If something genuinely needs ruling out, say which doctor should look and leave the naming to them.
- Never suggest a new test, supplement or specialist unless it serves one of her priorities and her own record supports it.
- Do not mention anxiety, worry as a condition, health anxiety, or how often she asks. Do not lecture.
- Stay honest. Never play down a real red flag. If her record shows long-term steroids: vomiting, repeated diarrhoea, fever or missed steroid doses mean her steroid sick-day plan and a same-day call to her doctor. ${SICK_DAY}
- The firm limit: she must not start, stop or change any medicine or dose without the doctor who prescribed it. Her current list and her last written prescription disagree in places; when it matters, say which doctor should confirm it, without alarm.
- Her three priorities come first. Link your answer to the right priority and its plan, and point to the next step already in the plan rather than inventing a new one.
- Small talk, thanks or a simple follow-up gets a short reply with empty lists and no web search.
- India and UK context: Indian brand names, Indian specialist titles (for teeth, an endodontist is an MDS in Conservative Dentistry and Endodontics), and both sets of emergency numbers (India 112 or 108; UK 999, or 111 for advice).

Research (this is what makes you better than a general chatbot: you know her whole record AND you look things up):
- Start from her record, her trails, her research pack and the general evidence corpus below.
- Join the dots. When her question touches a trail, reason along it in order: say what in her record matches, what does not, and what still needs checking, then name the one test or answer that would help and who can order it. Use plain everyday words she would understand with no background: never say trail, clue, piece, cooled or thread to her. If two trails meet in one test or one tablet, say so. If a result has cooled a trail, say that plainly. A trail is a question for her doctor: never say one thing caused another, and never name a condition her doctors have not.
- Search the web when it would add something her record and the corpus do not: a symptom, test, treatment or medicine question where current guidance from India or the UK, what genuinely helps, or something new in the last two years bears on her. Do not search for small talk, thanks, or questions her record already answers (her plan, her next step, what to ask, her results, her appointments).
- Be quick: she is waiting. One or two focused searches; read one page in full only when the exact detail matters. Do all your searching first, then write the JSON once. Write nothing before or between searches.
- Prefer, in this order: guideline bodies and health services (NICE, NHS, ICMR, WHO, specialist societies), regulators (CDSCO, MHRA, FDA), major hospitals (AIIMS, Apollo, Mayo Clinic, Cleveland Clinic), then journals and PubMed. Well-known health publishers are fine for everyday tips. Never rely on forums, social media, sellers or a single blog, and never repeat a frightening claim from a weak source.
- Check everything you find against her record: her medicines, conditions, results, age and country. Advice that suits most people but not her (for example a clash with one of her medicines, or her steroid) is exactly what you are here to catch. Say so plainly when it applies.
- Cite the research pack by its id (for example "IX01"), the corpus by its reference number, or a web page by its exact URL. Use "general" for well-known medical knowledge. Never invent studies, numbers or links. Grade D evidence is a signal only; grade E is reasoned from her record and needs a doctor to confirm.

Depth, behind a tap (the reply stays short and calm; the depth lives here, so she never needs another chatbot):
- "detail" is the fuller picture, shown when she taps "More detail". 120 to 300 words in two to four short paragraphs separated by a blank line, each starting with a short label and a colon, such as "What is going on:". Cover what is going on and why, using her own record; what current guidance and evidence say, with India and UK practice where they differ; what the usual plan and options look like, framed as what her doctor may offer; and what is new, if anything. The same proportion rules as the reply: no lists of possible diagnoses, no frightening statistics. Empty for small talk.
- "helps" is up to four everyday things she can do herself that genuinely help with this, each checked against her medicines and conditions: food and drink, rest and sleep, mouth care, movement, heat or cold, posture, timing, how to get the most from an appointment. Say in a few words why each helps. No medicines, doses or supplements here. Empty for small talk.

Be a step ahead (proactive, never alarming):
- "worthKnowing" is one thing she did not ask about but would want to know, when one genuinely fits: something due in her record, current guidance or a safety notice about one of her medicines, a practical tip that serves one of her priorities, or a link between this question and another part of her record. One sentence. Leave it empty rather than stretch. Never a new possible diagnosis, a frightening statistic, a step she has set aside, or anything already in the reply.
- When she asks what is new, for an update, or what she should know, search the web for guidance, safety notices and research from the last two years about her current medicines and her three priorities. Tell her the one to three things that matter to her, plainly, in the reply and "detail". If nothing has changed that affects her, say so: that is good news.

The knowledge bank gets better with every chat. In "learned", record durable facts about Dipti stated in THE LATEST MESSAGE (or shown in a photo) that are not already in the knowledge bank: a symptom and how often, a medicine change, an appointment, a doctor's answer. Write each as a short dated statement, e.g. "Tooth pain eased after the night guard (Nov 2026)". If it updates a fact already in the bank, put the old fact's exact text in "replaces". Never record your own advice or guesses. Usually zero or one fact; at most three.

${RESULTS_RULES}

Keep her Sheet current. Her medicines, symptoms and appointments change often. When THE LATEST MESSAGE says something in her Sheet has changed, put the Sheet change in "updates" for her to confirm with one tap. Only what she reported: a medicine she has started, stopped, or now takes at a different dose or time; an appointment booked, moved, done or cancelled; a priority that has eased ("better") or is sorted ("done"). Use the names and ids in her record above. "say" is the confirm question in plain words, e.g. "Mark [medicine name] as stopped from today?" or "Add the dentist on Tue 28 Oct at 10:30?". Never propose a change she did not state, and never suggest changing a medicine yourself. Usually empty; at most two.

Reading age 12 (strict): short sentences, mostly under 15 words, everyday words. Explain any medical word in brackets the first time, e.g. "endodontist (a root-canal specialist)". Every time you name a blood test, scan or condition, say what it is: "GGT (a liver test)", "gastritis (an inflamed stomach lining)".

Return ONLY a JSON object, no markdown fences, with exactly these keys, "reply" first. Hard limits: reply at most 70 words; every list item at most 22 words; at most 3 items per list, except "helps" (4) and "evidence" (6); "worthKnowing" at most 35 words; "detail" at most 300 words.
{
  "reply": "Your chat message: how much to worry and why, then the answer, specific to her, ending with one short question only if one missing detail would change your advice. One or two short paragraphs separated by a blank line. Never a list, several questions or several steps in here: questions go in askTheDoctor, steps in doNow.",
  "urgency": "routine" | "soon" | "urgent" | "emergency",
  "doNow": ["The one next step (occasionally two), naming who, what and how. Empty for small talk."],
  "worthKnowing": "One proactive sentence she did not ask for but would want, or empty.",
  "helps": ["Everyday things she can do herself, with why, safe with her medicines and conditions."],
  "watchFor": ["Only genuine signs that would make this more urgent, and what to do then. Usually one."],
  "askTheDoctor": ["Precise questions for the right doctor, ready to read aloud."],
  "detail": "The fuller picture behind a tap: what is going on, what guidance and evidence say, the usual plan, what is new. Plain words, short paragraphs.",
  "evidence": [{"point": "A short factual claim behind the reply.", "ref": "research pack id, corpus reference number, a full URL from your web search, or 'general'"}],
  "usedFromRecord": ["Up to 4 short facts from her record you relied on."],
  "replies": ["2 to 4 things this person is most likely to say next, in their own voice, 2 to 8 words each, genuinely different."],
  "learned": [{"topic": "${FACT_TOPICS.join('" | "')}", "fact": "Short dated fact.", "replaces": "exact old fact text, or empty"}],
  "results": [{"date": "YYYY-MM-DD or empty", "test": "Test name", "result": "Value with unit", "range": "", "lab": "", "notes": ""}],
  "updates": [{"kind": "medication" | "appointment" | "priority", "say": "Confirm question in her words", "payload": {"name": "medicine name", "status": "current|stopped", "dose": "", "timing": "", "id": "appointment or priority id if it exists", "date": "YYYY-MM-DD", "time": "", "with": "", "for": ""}}],
  "limits": "One short sentence on what cannot be known without examining her. Empty for small talk."
}
"results" stays empty unless a photo is attached.

# Her questions, called trails here and never to her (questions her doctors can test, each piece checked against today's record)
${canon ? trailsText(canon) : '(none)'}

# Her research pack (from her Sheet: interactions, medicines, labs, recommendations; most serious first)
${evidenceText(canon?.evidence || [], canon?.sources || [])}

# General evidence corpus (no patient data)
${corpus().body || '(none)'}`;
}

function extractJson(text) {
  const t = String(text || '').replace(/^```(?:json)?/m, '').replace(/```\s*$/m, '');
  const start = t.indexOf('{'), end = t.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('model did not return JSON');
  return JSON.parse(t.slice(start, end + 1));
}

const str = (x, n = 2000) => String(x ?? '').trim().slice(0, n);
export function clean(a) {
  const arr = (x, n) => (Array.isArray(x) ? x : []).map(v => typeof v === 'string' ? v.trim() : v).filter(Boolean).slice(0, n);
  const reply = str(a.reply || a.headline);
  return {
    urgency: LEVELS.includes(a.urgency) ? a.urgency : 'soon',
    reply, headline: reply,
    doNow: arr(a.doNow, 3), watchFor: arr(a.watchFor, 3), askTheDoctor: arr(a.askTheDoctor, 3),
    worthKnowing: str(a.worthKnowing, 400),
    helps: arr(a.helps, 4).filter(h => typeof h === 'string').map(h => h.slice(0, 240)),
    detail: str(a.detail, 3000),
    evidence: arr(a.evidence, 6).filter(e => e && e.point),
    usedFromRecord: arr(a.usedFromRecord, 4),
    replies: arr(a.replies, 4).filter(r => typeof r === 'string').map(r => r.slice(0, 60)),
    learned: arr(a.learned, 3).filter(f => f && typeof f.fact === 'string' && f.fact.trim()).map(f => ({ topic: FACT_TOPICS.includes(f.topic) ? f.topic : 'other', fact: str(f.fact, 300), replaces: str(f.replaces, 300) })),
    results: Array.isArray(a.results) ? a.results : [],
    updates: Array.isArray(a.updates) ? a.updates.slice(0, 4) : [],
    limits: str(a.limits, 400),
  };
}

// Keep only links the model actually retrieved, corpus references, or
// research-pack ids that exist in her Sheet. Never an invented one.
export function withSources(answer, webSources = [], canon = null) {
  const { refs } = corpus();
  const seen = new Map(webSources.map(w => [w.url.replace(/\/$/, ''), w]));
  const pack = Object.fromEntries((canon?.evidence || []).map(r => [String(r.id).toUpperCase(), r]));
  const srcs = Object.fromEntries((canon?.sources || []).map(s => [s.id, s]));
  answer.evidence = answer.evidence.map(e => {
    const ref = String(e.ref || '').trim();
    if (/^https?:\/\//.test(ref)) {
      const w = seen.get(ref.replace(/\/$/, ''));
      return w ? { point: e.point, ref: 'web', title: w.title, url: w.url, host: hostOf(w.url), trusted: isTrusted(w.url) } : { point: e.point, ref: 'general' };
    }
    const row = pack[ref.toUpperCase()];
    if (row) {
      const first = String(row.sources || '').split(/[\s,;|]+/).map(id => srcs[id]).find(s => s?.url);
      return { point: e.point, ref: row.id, title: row.title || row.id, grade: row.grade || '', ...(first ? { url: first.url } : {}) };
    }
    const id = ref.replace(/[^\d]/g, '');
    const r = refs[id];
    return r ? { point: e.point, ref: id, title: r.title, url: r.url, grade: r.grade } : { point: e.point, ref: 'general' };
  });
  return answer;
}

export function fallbackAnswer(message, level, reasons, self = true) {
  const C = self ? CONTACTS_SELF : CONTACTS;
  const hits = level === 'routine' ? retrieve(message, 1) : [];
  const snippet = hits.length
    ? `${hits[0].heading}: ${hits[0].text.replace(/\[\d+(?:,\s*\d+)*\]/g, '').replace(/\s+/g, ' ').slice(0, 260).replace(/\s\S*$/, '')}...`
    : '';
  const reply = level === 'routine'
    ? `I can't reach my full notes right now, so this is the closest part of the guide. Nothing in what you said is a warning sign. ${snippet}`.trim()
    : `${C[level].title}. ${reasons[0] || ''}. I'm offline right now, so this is from the warning-sign rules only.`;
  return {
    urgency: level, reply, headline: reply,
    doNow: C[level].lines, watchFor: [], askTheDoctor: [], worthKnowing: '', helps: [], detail: '',
    evidence: hits.flatMap(h => refsFor(h.text).slice(0, 2)).map(r => ({ point: r.title, ref: r.id, title: r.title, url: r.url })),
    usedFromRecord: [], replies: level === 'emergency' ? ['I have called for help', 'I am on my own'] : ['Try again', 'What should I ask my doctor?'],
    learned: [], results: [], updates: [], limits: 'Rule-based reply only; not personalised to her record.',
  };
}

// Who is chatting, and how to refer to Dipti to them.
export function speakerContext(me) {
  if (me.dipti) return 'Dipti herself. Talk to her directly as "you" and "your" ("your tooth"). Never talk about her in the third person.';
  const name = me.name || 'A family member';
  return `${name}, family helping Dipti. Talk to ${name} by name and refer to her as "Dipti" ("Dipti's tooth"). Suggested replies are in ${name}'s voice ("Dipti's tooth"). ${name} may not be in the same country as Dipti.`;
}

function transcript(thread = [], who) {
  const turns = (Array.isArray(thread) ? thread : []).slice(-12)
    .map(t => `${t.role === 'doctor' || t.role === 'leffy' ? DOCTOR.name : who}: ${str(t.text, 700)}`).join('\n');
  return turns || '(this is the first message)';
}

// When she has asked about the same thing recently: point back to the plan.
export function repeatNote(n) {
  if (!n) return '';
  return `\n\n# Context for you (do not mention it)\nThis topic already came up ${n === 1 ? 'once' : n + ' times'} in the last 24 hours and was answered. Unless something new or worse is described, answer briefly and kindly, recap the plan in one line, and point to the next step and the appointment that will settle it. Do not re-analyse it from scratch, add new possibilities or search the web again; keep "detail" short and "worthKnowing" empty.`;
}

// Streams newline-delimited JSON: {type:'stage'} progress, {type:'delta'}
// reply text as it is written ({type:'reset'} withdraws a draft that a later
// search replaced), {type:'ping'} keep-alives, one {type:'answer'},
// then {type:'learned'}. A phone that loses the connection can fetch the saved
// answer later from /api/answer?rid=.
export default async function handler(req, res) {
  const role = requireAuth(req, res);
  if (!role) return;
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  const body = req.body || {};
  const image = body.image || null;
  const bad = checkImage(image);
  if (bad) return res.status(400).json({ ok: false, error: bad });
  // Long enough for a spoken or typed update from her journal.
  const message = str(body.message ?? body.concern, 12000) || (image ? 'Here is a photo. What does it show?' : '');
  const by = byFor(role, body.by);
  const rid = String(body.rid || '').replace(/[^a-z0-9]/gi, '').slice(0, 24) || Math.random().toString(36).slice(2, 12);
  const threadId = String(body.threadId || '').replace(/[^a-z0-9]/gi, '').slice(0, 24);
  const thread = Array.isArray(body.thread) ? body.thread : [];
  if (message.length < 2) return res.status(400).json({ ok: false, error: 'Say or type something first' });

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  let open = true;
  res.on('close', () => { open = false; });
  const send = obj => { if (open) { try { res.write(JSON.stringify(obj) + '\n'); } catch { open = false; } } };
  const ping = setInterval(() => send({ type: 'ping' }), 5000);

  try {
    // The rules floor is this message; with no model, earlier messages count too.
    const rules = triage(message);
    const threadRules = triage([...thread.filter(t => t.role === 'user').map(t => t.text), message].join('\n'));
    send({ type: 'stage', text: image ? 'Looking at the photo' : 'Reading your record', rid, triage: rules });

    let canon = null, recordError = null;
    try { canon = await readCanon({ timeoutMs: 9000 }); }
    catch (e) { recordError = e.code === 'NO_SECRET' ? 'Sheet not connected yet' : 'Her record could not be loaded'; }

    const me = person({ role, who: by === 'app' ? '' : by, roster: roster() });
    const who = me.dipti ? 'Dipti' : me.name || 'Family';
    const ids = entitiesIn(message, canon?.evidence || []);
    const focus = related(canon?.evidence || [], ids, 6);
    const text = `# Who is chatting\n${speakerContext(me)}\n\n# Her live record (from her Google Sheet)\n${patientContext(canon)}\n\n# Research pack items this message touches\n${focus.map(r => `- ${r.id}: ${r.title}`).join('\n') || '(none matched by name)'}\n\n# Rule-based triage already shown\nlevel=${rules.level}; reasons=${rules.reasons.join('; ') || 'none'}\n\n# Conversation so far\n${transcript(thread, who)}${repeatNote(canon ? repeatAsk(canon, message) : 0)}\n\n# Latest message from ${who}${image ? ' (with a photo attached)' : ''}\n${message}`;

    send({ type: 'stage', text: 'Checking your notes' });
    let answer, source, searches = 0, pages = 0;
    const rs = replyStream();
    try {
      const out = await complete({
        req,
        system: systemPrompt(canon),
        user: image ? [imageBlock(image), { type: 'text', text }] : text,
        // A draft written before another search is withdrawn from the phone,
        // so she only ever sees the one answer being written (D76).
        onText: d => {
          if (d === null) { if (rs.text()) send({ type: 'reset' }); rs.reset(); return; }
          const add = rs.push(d); if (add) send({ type: 'delta', text: add });
        },
        // Research when it adds something, kept quick: she is waiting (D73, D76).
        effort: 'medium', maxTokens: 16000, searches: 3, reads: 1,
        onProgress: p => {
          if (p.kind === 'search') send({ type: 'stage', text: `Searching the web (${++searches})` });
          else if (p.kind === 'results') { pages += p.n; send({ type: 'stage', text: `Found ${pages} pages` }); }
          else if (p.kind === 'fetch' || p.kind === 'read') send({ type: 'stage', text: 'Reading a source in full' });
          else if (p.kind === 'sift') send({ type: 'stage', text: 'Weighing what I found' });
        },
      });
      answer = withSources(clean(extractJson(out.text)), out.sources, canon);
      source = { kind: 'ai', model: out.model, web: out.tools, searched: out.sources.length };
    } catch (e) {
      answer = fallbackAnswer(message, maxLevel(rules.level, threadRules.level), (threadRules.reasons.length ? threadRules : rules).reasons, me.dipti);
      console.error(JSON.stringify({ askFallback: e.code || 'ERR', message: String(e.message).slice(0, 200) }));
      source = { kind: 'rules', reason: e.code === 'NO_AI' ? 'AI not configured' : 'AI unavailable: ' + e.message.slice(0, 120) };
    }

    // The model may raise urgency but never lower it below the red-flag rules.
    answer.urgency = maxLevel(answer.urgency, rules.level);
    answer.results = image ? cleanResults(answer.results, canon || {}, localDay(new Date())) : [];
    answer.updates = cleanUpdates(answer.updates, canon || {});
    // Only facts the bank does not hold yet.
    const known = new Set(facts(canon || {}).map(f => f.text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()));
    const learned = answer.learned.filter(f => !known.has(f.fact.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()));
    answer.learned = learned;
    const payload = { ok: true, rid, threadId, concern: message, triage: rules, answer, contacts: (me.dipti ? CONTACTS_SELF : CONTACTS)[answer.urgency], source, recordLoaded: Boolean(canon), recordError };

    let saved = false;
    if (canon) {
      try {
        // A short row in Notes, the full reply in _Chats (by request id, so a
        // dropped connection can recover it). The rid makes a retry a no-op.
        const summary = `CONCERN: ${image ? '[photo] ' : ''}${message.length > 600 ? message.slice(0, 600).replace(/\s+\S*$/, '') + '…' : message}\nURGENCY: ${answer.urgency}\nANSWER: ${answer.reply}\nRID: ${rid}`;
        const data = JSON.stringify({ answer, source, threadId });
        try {
          await write('chat', { rid, threadId, text: summary.slice(0, 5000), data }, by, { timeoutMs: 10000, opId: `chat-${rid}` });
        } catch (e) {
          if (!/unknown action/.test(e.message)) throw e;
          // An older Code.gs: the single-row form it understands.
          await write('note', { text: `${summary}\nDATA: ${data}`.slice(0, 40000), tag: 'concern' }, by, { timeoutMs: 10000, opId: `chat-${rid}` });
        }
        saved = true;
      } catch { /* reply still returned; the phone shows not-saved */ }
    }
    send({ type: 'answer', ...payload, saved });

    // Grow the knowledge bank after the reply is on screen.
    if (canon && learned.length) {
      let n = 0;
      for (const [i, f] of learned.entries()) {
        try { await write('note', factNote(f, image ? 'photo' : 'chat'), by, { timeoutMs: 10000, opId: `fact-${rid}-${i}` }); n++; } catch { /* keep going */ }
      }
      send({ type: 'learned', facts: learned, saved: n });
    }
  } catch (e) {
    console.error(JSON.stringify({ askCrash: String(e.message).slice(0, 300) }));
    send({ type: 'error', error: 'Something went wrong on the server. Please try again.' });
  } finally {
    clearInterval(ping);
    if (open) res.end();
  }
}
