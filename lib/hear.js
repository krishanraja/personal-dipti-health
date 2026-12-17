// "What I heard": turns a voice note (her stream of consciousness, in any mix
// of English, Hindi and Marathi) into a few things she can confirm with a
// tap: how she feels, what her body is doing, which tablets she took, what is
// on her mind, and the everyday signals the clues count (clues-model.js).
// The model only sorts what she said. Its output is checked field by field:
// unknown keys are dropped, scores are clamped, tablets must be on her list,
// and the opening line must pass the same word rules as Think it through.
// Triage stays deterministic and runs on her own words first (triage.js).
import { triage } from '../public/js/triage.js';
import { unsafeWords } from '../public/js/picture-model.js';
import { medicines } from '../public/js/record-model.js';
import { SIGNALS, signal } from '../public/js/clues-model.js';

export const MARK = 'WHAT_I_HEARD';

// Symptom keys the app understands, with an everyday label.
export const SYMPTOMS = {
  SYM_TOOTH: 'Tooth pain', SYM_GUMS: 'Gums', SYM_HEADACHE: 'Headache', SYM_DIZZY: 'Dizziness', SYM_FATIGUE: 'Tiredness',
  SYM_DROWSY: 'Sleepy in the day', SYM_FOG: 'Brain fog', SYM_BODYPAIN: 'Body pain', SYM_JOINT: 'Joint pain or swelling',
  SYM_RUQ: 'Pain under the right ribs', SYM_ABDO: 'Belly', SYM_DIARR: 'Loose stools', SYM_CONSTIP: 'Constipation',
  SYM_NAUSEA: 'Feeling sick', SYM_VOMIT: 'Vomiting', SYM_INSOM: 'Poor sleep', SYM_UNREF: 'Woke up tired', SYM_RESTLESS: 'Restless legs',
  SYM_MOOD: 'Low mood', SYM_ANXIETY: 'Worry or panic', SYM_HAIR: 'Hair fall', SYM_HAIRPULL: 'Hair pulling', SYM_SOB: 'Breathless',
  SYM_ANKLE: 'Ankle swelling', SYM_WEAK: 'Weak legs', SYM_SKIN: 'Skin change', SYM_NAIL: 'Nail change', SYM_FEVER: 'Fever',
};

// Everyday words she may use, in any language (general, no patient data).
const VOCAB = `weakness / kamzori / ashaktpana = SYM_FATIGUE or SYM_WEAK (tiredness all over, or muscles that will not lift); thakaan / thakva = SYM_FATIGUE; acidity / aamlapitta = SYM_RUQ or SYM_ABDO; gas / pet phoolna / potat gas = SYM_ABDO; BP low / chakkar / chakkar aaya / chakkar yene = SYM_DIZZY; nas kheenchna / nasa odhlya / nerves pulling = SYM_BODYPAIN or SYM_RESTLESS; bhaaripan / jadpana / heaviness = SYM_WEAK (limbs), SYM_FOG (head), SYM_SOB (chest); sar bhaari / doke jad = SYM_HEADACHE or SYM_FOG; dimaag sunn = SYM_FOG; ghabrahat = SYM_ANXIETY; tension = SYM_ANXIETY or SYM_MOOD; neend nahi aati / jhop na yene = SYM_INSOM; neend poori nahi hoti = SYM_UNREF; baal jhadna / kes galne = SYM_HAIR; baal nochna / kes odhne = SYM_HAIRPULL; saans phoolna / dhap lagne = SYM_SOB; sujan / suj = SYM_ANKLE or SYM_JOINT; dant dard / daat dukhne = SYM_TOOTH; masude / hirdya = SYM_GUMS; ang dard / anga dukhne = SYM_BODYPAIN; ji michlana / malmal = SYM_NAUSEA; ulti = SYM_VOMIT; kabz = SYM_CONSTIP; loose motion = SYM_DIARR; bukhar / taap = SYM_FEVER.`;

export const HEAR_SYSTEM = `${MARK}. Dipti has just spoken freely about her day into her health app. Sort what she said into a few small pieces she will confirm with a tap. You are a careful listener, not a doctor.

Rules, all strict:
- Use only what she said. Never add a symptom, number, time, tablet or worry she did not say. If unsure, leave it out.
- She mixes English, Hindi and Marathi. Everyday words: ${VOCAB}
- "reflection": one or two short, warm sentences in plain British English that show you heard how she feels. No advice, no medical words, no reassurance, no reasons, no dashes.
- "feelings": up to 4 feelings in her own sense, one or two words each, capitalised ("Worn out", "Worried").
- "symptoms": up to 6. "key" must be one of: ${Object.keys(SYMPTOMS).join(', ')}. "label" is 2 to 4 everyday words ("Tooth, on biting"). "score" is her own 0 to 10 number only if she gave one or clearly said a number in words, else null. "detail" is a few words of when or what set it off, from her words. "said" is the exact non-English word she used for it, else "".
- "tablets": only ones she said she took or missed, and only names from her list below. "time" as she said it ("9:00", "morning") or "". "taken" true or false.
- "doing": up to 3 short things she did (walked, slept, ate), from her words.
- "worries": up to 3 things on her mind, each as a short question in her voice ("Will they take the tooth out?"), with "askWhom" as the kind of doctor it is for ("tooth doctor", "liver doctor", "endocrinologist", "psychiatrist", "GP"), or "".
- "signals": only these keys and answers, and only if her words clearly say so: ${SIGNALS.map(s => `${s.id} (${s.options.map(o => o[0]).join('|')})`).join(', ')}.

Return JSON only: {"reflection": "", "feelings": [], "symptoms": [{"key": "", "label": "", "score": null, "detail": "", "said": ""}], "tablets": [{"name": "", "time": "", "taken": true}], "doing": [], "worries": [{"text": "", "askWhom": ""}], "signals": {}}`;

export function hearUser(text, canon) {
  const meds = medicines(canon).current.map(m => [m.name, m.generic].filter(Boolean).join(' / ')).filter(Boolean);
  return `# Her tablets (names she may use)\n${meds.join('\n') || '(none listed)'}\n\n# What she said\n${String(text).slice(0, 6000)}`;
}

const json = t => { try { const m = String(t).match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : null; } catch { return null; } };
const str = (v, n) => String(v ?? '').replace(/[—–]/g, ',').replace(/\s+/g, ' ').trim().slice(0, n);
const arr = (v, n) => (Array.isArray(v) ? v : []).slice(0, n);
const COMMON = new Set(['medicine', 'tablet', 'tablets', 'vitamin', 'supplement', 'capsule', 'injection', 'drops', 'cream', 'example']);
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const PLAIN_REFLECTION = 'Thank you for telling me. Here is what I heard.';

// Keep only what is safe and well formed. Returns the cleaned note.
export function cleanHeard(raw, canon, text = '') {
  const out = { reflection: PLAIN_REFLECTION, feelings: [], symptoms: [], tablets: [], doing: [], worries: [], signals: {} };
  if (!raw || typeof raw !== 'object') return out;
  const r = str(raw.reflection, 220);
  if (r && !unsafeWords(r).length) out.reflection = r;
  out.feelings = arr(raw.feelings, 4).map(f => str(f, 24)).filter(Boolean);
  const seen = new Set();
  out.symptoms = arr(raw.symptoms, 6).filter(s => s && SYMPTOMS[s.key] && !seen.has(s.key) && seen.add(s.key)).map(s => {
    const n = Number(s.score);
    return { key: s.key, label: str(s.label, 32) || SYMPTOMS[s.key], score: s.score === null || s.score === '' || !Number.isFinite(n) ? null : Math.max(0, Math.min(10, Math.round(n))), detail: str(s.detail, 40), said: str(s.said, 30) };
  });
  // Tablets: only names on her list (by brand or generic), never new ones.
  const list = medicines(canon).current;
  const said = norm(text);
  out.tablets = arr(raw.tablets, 8).map(t => {
    const want = norm(t?.name);
    const m = list.find(x => want && (norm(x.name) === want || norm(x.generic) === want || norm(x.name).startsWith(want) || want.startsWith(norm(x.name))));
    if (!m) return null;
    // She must have said it: its full name, its generic name, or a first word
    // that is a real name, not a common word ("medicine").
    const first = x => { const w = norm(x).split(' ')[0]; return w.length >= 4 && !COMMON.has(w) ? w : null; };
    const heardIt = [norm(m.name), norm(m.generic), first(m.name), first(m.generic)].some(w => w && said.includes(w));
    if (said && !heardIt) return null;
    return { name: m.name, time: str(t.time, 16), taken: t.taken !== false };
  }).filter(Boolean).filter((t, i, a) => a.findIndex(x => x.name === t.name) === i);
  out.doing = arr(raw.doing, 3).map(d => str(d, 40)).filter(Boolean);
  out.worries = arr(raw.worries, 3).map(w => ({ text: str(w?.text ?? w, 120), askWhom: str(w?.askWhom, 30) })).filter(w => w.text);
  for (const [k, v] of Object.entries(raw.signals || {})) {
    const s = signal(k);
    if (s && s.options.some(o => o[0] === v)) out.signals[k] = v;
  }
  return out;
}

// When the model is unavailable: a plain fallback from her own words, so a
// note is never lost and she can still fix it by hand.
export function plainHeard(text) {
  const t = String(text || '').toLowerCase();
  const symptoms = [];
  const add = (key, re) => { if (re.test(t)) symptoms.push({ key, label: SYMPTOMS[key], score: null, detail: '', said: '' }); };
  add('SYM_TOOTH', /tooth|teeth|dant|daat/); add('SYM_HEADACHE', /headache|sar (dard|bhaari)/); add('SYM_DIZZY', /dizzy|chakkar/);
  add('SYM_FATIGUE', /tired|exhausted|kamzori|thak/); add('SYM_INSOM', /can'?t sleep|couldn'?t sleep|neend nahi|no sleep/);
  return { reflection: PLAIN_REFLECTION, feelings: [], symptoms: symptoms.slice(0, 6), tablets: [], doing: [], worries: [], signals: {} };
}

export async function hear(text, canon, { complete, req } = {}) {
  const words = String(text || '').trim();
  const level = triage(words);
  let heard, source = 'rules';
  try {
    const res = await complete({ system: HEAR_SYSTEM, user: hearUser(words, canon), req, web: false, effort: 'low', maxTokens: 2000 });
    const raw = json(res.text);
    if (raw) { heard = cleanHeard(raw, canon, words); source = 'ai'; }
  } catch (e) { console.error(JSON.stringify({ hear: 'model failed', message: String(e.message).slice(0, 160) })); }
  if (!heard) heard = plainHeard(words);
  return { ...heard, triage: level, source };
}
