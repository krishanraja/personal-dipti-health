// To do (it was Today's card queue until the five tabs, 25 Dec 2026): the small
// things her record still needs, one at a time, opened from My file. Which one
// comes first is worked out in now-model.js. "Not now" sets one aside for today.
import { whyLine, signal } from './clues-model.js';
import { localDay } from './dipti-model.js';
import { nowQueue, thenLine } from './now-model.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const head = (kick, title, sub = '') => `<div class="bd-head"><div><p class="bd-kick">${esc(kick)}</p><p class="bd-t19 one-t">${esc(title)}</p>${sub ? `<p class="bd-p13 one-s">${esc(sub)}</p>` : ''}</div></div>`;
const acts = (a, b) => `<div class="hc-acts">${a}${b || ''}</div>`;
const NOT_NOW = '<button class="bd-btn" data-skip>Not now</button>';

// "Not now" sets a thing aside for the rest of the day, on this phone.
const SKIP = 'dipti.now.skip';
function skipped(today) { try { const s = JSON.parse(localStorage.getItem(SKIP) || '{}'); return s.day === today ? s.ids || [] : []; } catch { return []; } }
function skip(today, id) { try { localStorage.setItem(SKIP, JSON.stringify({ day: today, ids: [...skipped(today), id] })); } catch { /* private mode */ } }

function oneCard(x) {
  if (!x) return `<section class="bd-card one-card one-done" data-one="done"><span class="one-tick" aria-hidden="true">✓</span><div><p class="bd-t19 one-t">That's everything for today.</p><p class="bd-p13 one-s">Talk to me any time something changes.</p></div></section>`;
  const card = (cls, inner) => `<section class="bd-card one-card ${cls}" data-one="${esc(x.id)}">${inner}</section>`;
  switch (x.kind) {
    case 'result': return card('', `${head(x.kick, x.title, x.sub)}${acts('<button class="bd-btn ink" data-now-add>Add to my next visit</button>', NOT_NOW)}`);
    case 'signal': return card('', `${head('One tap', x.signal.q, x.why)}<div class="bd-seg" role="group" aria-label="${esc(x.signal.q)}">${x.signal.options.map(([v, l]) => `<button data-sig="${esc(x.signal.id)}" data-a="${esc(v)}">${esc(l)}</button>`).join('')}</div>`);
    case 'step': return card('', `${head('Your one step', x.title)}${acts(`<button class="bd-btn ink" data-done="${esc(x.priority.id)}">Done</button>`, NOT_NOW)}`);
    case 'due': return card('', `${head('Due', x.due.length === 1 ? `${x.due[0].title} is due.` : `${x.due.length} things are due.`, x.due.slice(0, 3).map(d => d.title).join(', '))}${acts('<button class="bd-btn ink" data-due>Have a look</button>', NOT_NOW)}`);
    case 'facts': return card('', `${head('Still right?', `${x.facts.length} ${x.facts.length === 1 ? 'detail' : 'details'} to check.`, 'A tap each to say yes or change it.')}${acts('<button class="bd-btn ink" data-facts>Check them</button>', NOT_NOW)}`);
    case 'checkin': return card('', `${head('Check-in', 'How is today, in 30 seconds?', 'Tooth, tummy, tiredness, sleep and mood.')}${acts('<button class="bd-btn ink" data-check>Check in</button>', NOT_NOW)}`);
    default: return '';
  }
}

export function openTodo(ctx, h) {
  ctx.openSheet('<p class="kicker">To do</p><div class="f5-todo"></div>', (sheet, close) => {
    const box = sheet.querySelector('.f5-todo');
    let now = null;
    const draw = () => {
      const canon = ctx.canon(), today = localDay(Date.now());
      const q = nowQueue(canon, { today, skip: skipped(today) });
      now = q[0];
      if (now?.kind === 'signal') now.why = whyLine(canon, now.signal);
      box.innerHTML = `${oneCard(now)}${q[1] ? `<p class="h2-then">${esc(thenLine(q[1]))}</p>` : ''}`;
    };
    draw();
    box.onclick = async e => {
      const t = e.target, canon = ctx.canon();
      if (t.closest('[data-skip]') && now) { skip(localDay(Date.now()), now.id); return draw(); }
      const sig = t.closest('[data-sig]');
      if (sig) {
        const id = sig.dataset.sig, a = sig.dataset.a, s = signal(id), label = s?.options.find(o => o[0] === a)?.[1] || a;
        box.querySelectorAll('[data-sig]').forEach(b => { b.disabled = true; b.classList.toggle('on', b === sig); b.setAttribute('aria-pressed', b === sig); });
        await ctx.addNote('signal', `SIGNAL: ${s?.q || id} ${label}\nDATA: ${JSON.stringify({ signal: id, answer: a, day: localDay(Date.now()) })}`);
        ctx.toast('Noted ✓'); ctx.refresh();
        return setTimeout(draw, 450);
      }
      const add = t.closest('[data-now-add]');
      if (add && now?.kind === 'result') { add.disabled = true; await addToVisit(ctx, now.ask, now.askWhom); return draw(); }
      if (t.closest('[data-done]') && now?.kind === 'step') { close(); return h.editNextStep(canon, now.priority, true); }
      if (t.closest('[data-due]')) { close(); return h.openDue(); }
      if (t.closest('[data-facts]') && now?.kind === 'facts') { close(); return h.factFlow(now.facts); }
      if (t.closest('[data-check]')) { close(); return h.startCheckin(); }
    };
  });
}

// One question for her next visit, used by every screen that offers it.
export async function addToVisit(ctx, question, askWhom = 'her doctor') {
  const c = ctx.canon();
  if ((c.questions || []).some(q => q.question === question && q.status !== 'answered')) return ctx.toast('Already on your list ✓');
  (c.questions ||= []).push({ id: '', question, askWhom, priority: '2', status: 'open' });
  const r = await ctx.save('question', { question, askWhom, priority: '2' });
  ctx.toast(r?.queued ? 'Added. It will sync when it can.' : 'Added to your next visit ✓');
}
