// "Think it through": an on-demand write-up that connects the top items of
// her picture (public/js/picture-model.js) and says what to ask next. The
// items are worked out by rules; the model may only connect and word them.
// Its text is checked before it is shown, and the plain write-up stands in
// whenever it fails a check. Triage stays deterministic: the level comes from
// the record by rule (triage.js) and the model cannot change it.
import { unsafeWords, plainWriteUp, picture } from '../public/js/picture-model.js';
import { triage, maxLevel } from '../public/js/triage.js';
import { checkinRows } from '../public/js/insights-model.js';
import { noteSummary } from '../public/js/dipti-model.js';

const DAY = 86400000;
export const MARK = 'THINK_IT_THROUGH';

export const THINK_SYSTEM = `${MARK}. You help Dipti see how a few facts from her own health record connect, so she can take better questions to her doctors. The facts below were worked out by rules from her record. You may only connect them and say what she could ask next.

Rules, all of them strict:
- Use only the facts given. Add no new numbers, dates, names, tests, medicines or symptoms. Every number you write must appear in the facts.
- Compare her only with herself. Never with other people.
- Never name or suggest a diagnosis, a condition or a cause. Never say one thing caused, led to or was due to another; things come "after" or "together", nothing more.
- Never give a probability, a risk, a chance or a likelihood, and never words like likely, probably or possibly.
- Never give an instruction about any medicine, dose, test or treatment. Never tell her to start, stop or change anything.
- Never reassure ("nothing to worry about", "you are fine") and never alarm. Plain, calm, warm British English.
- A rise only ever says "mention it to" the doctor named in the facts.
- No dashes of any kind between clauses; use full stops and commas.

Return JSON only: {"connects": "three or four short sentences on how these facts sit together", "ask": ["one question she could ask, naming the doctor from the facts", "at most one more"]}`;

// The user message: the facts, numbered, with what each bears on and when.
export function thinkUser(items) {
  return `# Facts from her record (rules, not guesses)\n${items.map((x, i) => `${i + 1}. ${x.headline} (bears on: ${x.bears?.label || 'her record'}; when it matters: ${x.horizonText || x.horizon})`).join('\n')}`;
}

const nums = s => String(s).match(/\d+(?:\.\d+)?/g) || [];
const json = t => { try { const m = String(t).match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : null; } catch { return null; } };

// Is the model's write-up safe to show? Returns the reasons it is not.
export function checkThink(out, items) {
  const why = [];
  if (!out || typeof out.connects !== 'string' || !out.connects.trim()) return ['empty'];
  const ask = Array.isArray(out.ask) ? out.ask.filter(a => typeof a === 'string' && a.trim()) : [];
  const all = `${out.connects} ${ask.join(' ')}`;
  why.push(...unsafeWords(all));
  const allowed = new Set(items.flatMap(x => nums(x.headline)));
  const extra = nums(all).filter(n => !allowed.has(n));
  if (extra.length) why.push(`new numbers: ${extra.join(', ')}`);
  if (out.connects.length > 900 || ask.length > 2 || ask.some(a => a.length > 200)) why.push('too long');
  if (/\b(other people|most people|average person|normal range for)\b/i.test(all)) why.push('compares with others');
  return [...new Set(why)];
}

// The deterministic level for the record as it stands: her notes, logs and
// check-in notes from the last week, read by the red-flag rules.
export function recordLevel(canon = {}, now = Date.now()) {
  const recent = [
    ...(canon.notes || []).filter(n => now - Date.parse(n.tsUTC) <= 7 * DAY).map(noteSummary),
    ...checkinRows(canon).filter(c => now - c.t <= 7 * DAY).map(c => c.notes || ''),
  ].join('\n');
  return triage(recent);
}

// The whole write-up. complete: the repo's AI path (lib/ai.js), injected so
// tests can script it. Never throws: the plain write-up is the fallback.
export async function thinkThrough(canon, { complete, req, today, now = Date.now() } = {}) {
  const items = picture(canon || {}, today).slice(0, 3);
  const rules = recordLevel(canon, now);
  const plain = plainWriteUp(items);
  const base = { items: items.map(x => ({ id: x.id, headline: x.headline, horizon: x.horizon, evidence: x.evidence })), level: rules.level, reasons: rules.reasons };
  if (!items.length || !complete) return { ...base, ...plain, source: 'plain' };
  try {
    const res = await complete({ req, system: THINK_SYSTEM, user: thinkUser(items), web: false, effort: 'medium', maxTokens: 1200 });
    const out = json(res.text);
    const bad = checkThink(out, items);
    if (bad.length) return { ...base, ...plain, source: 'plain', rejected: bad };
    // The model never sets the level; were it ever to carry one, the rules'
    // level is the floor and it can only rise.
    const level = out.level ? maxLevel(rules.level, String(out.level)) : rules.level;
    return { ...base, level, text: out.connects.trim(), ask: out.ask.filter(Boolean).slice(0, 2), source: 'model' };
  } catch {
    return { ...base, ...plain, source: 'plain' };
  }
}
