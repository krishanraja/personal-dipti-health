// Today on a phone (mock r1, approved 17 Dec 2026): a greeting, one big
// "Talk to me" button, and below it one card at a time: today's one-tap
// questions for her clues, then her one step, anything due, things to check
// and the check-in. Wide screens keep the overview (dashboard.js).
import { openTalk, pending } from './talk.js';
import { dueSignals, whyLine, signal } from './clues-model.js';
import { priorities } from './record-model.js';
import { localDay, lastCheckin, TZ } from './dipti-model.js';
import { factsToday } from './facts-model.js';
import { dueItems } from './due-model.js';
import { stepState } from './pause-model.js';
import { pager } from './pager.js';
import { pictureItems, openPicture } from './picture.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MIC = '<svg width="30" height="42" viewBox="0 0 30 42" aria-hidden="true"><rect x="8" y="2" width="14" height="24" rx="7"/><path d="M2 20c0 7.2 5.8 13 13 13s13-5.8 13-13M15 33v7"/></svg>';
const firstSentence = t => { const m = String(t || '').match(/^.+?[.!?](\s|$)/); return m ? m[0].trim() : String(t || '').trim(); };

export function renderHome(root, ctx, h) {
  const canon = ctx.canon();
  const you = ctx.me().dipti;
  const hour = +new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: TZ });
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
  const name = you ? 'Dipti' : ctx.me().name || '';
  const today = localDay(Date.now());
  const waiting = pending();

  const cards = [];
  if (canon) {
    // A run of bad days is today's, so it leads.
    const run = h.visibleRun(canon);
    if (run) cards.push({ html: `<section class="hc" data-run><p class="kick">This week</p><p class="hq">${esc(firstSentence(run.todo))}</p><p class="hwhy">${esc(run.title)}.</p>
      <div class="hp"><button class="pl on" data-run-ok>Done</button>${you ? '<button class="pl" data-run-share>Let Krish know</button>' : ''}</div></section>`, run });
    for (const s of dueSignals(canon, today, 2)) cards.push({ html: `<section class="hc"><p class="kick">One tap</p><p class="hq">${esc(s.q)}</p>
      <div class="hp">${s.options.map(([v, l]) => `<button class="pl" data-sig="${esc(s.id)}" data-a="${esc(v)}">${esc(l)}</button>`).join('')}</div>
      <p class="hwhy">${esc(whyLine(canon, s))}</p></section>` });
    const pr = priorities(canon).filter(p => p.status !== 'done');
    const lead = pr.find(p => { const st = stepState(canon, p, today); return st?.state !== 'paused' && st?.state !== 'done'; });
    if (lead?.nextStep) cards.push({ html: `<section class="hc" data-p="${esc(lead.id)}"><p class="kick">Your one step</p><p class="hq">${esc(firstSentence(lead.nextStep))}</p>
      <div class="hp"><button class="pl on" data-done="${esc(lead.id)}">Done</button><button class="pl" data-notnow="${esc(lead.id)}">Not now</button></div></section>` });
    const due = dueItems(canon, today);
    if (due.length) cards.push({ html: `<section class="hc" data-due><p class="kick">Due</p><p class="hq">${esc(due.length === 1 ? `${due[0].title} is due.` : `${due.length} things are due.`)}</p><p class="hwhy">${esc(due.slice(0, 3).map(d => d.title).join(', '))}</p></section>` });
    const facts = factsToday(canon);
    if (facts.length) cards.push({ html: `<section class="hc" data-facts><p class="kick">Still right?</p><p class="hq">${facts.length} ${facts.length === 1 ? 'detail' : 'details'} to check.</p><p class="hwhy">A tap each to say yes or change it.</p></section>`, facts });
    const pics = pictureItems(canon).filter(x => x.kind !== 'run');
    if (pics.length) cards.push({ html: `<section class="hc" data-picture><p class="kick">Your picture</p><p class="hq">${pics.length === 1 ? 'One thing stands out in your record.' : `${pics.length} things stand out in your record.`}</p><p class="hwhy">Tap to see them, and to think them through.</p></section>` });
    const ci = lastCheckin(canon);
    if (!(ci && localDay(ci.ts) === today)) cards.push({ html: `<section class="hc" data-check><p class="kick">Check-in</p><p class="hq">How is today, in 30 seconds?</p><p class="hwhy">Tooth, tummy, tiredness, sleep and mood.</p></section>` });
    cards.push({ html: `<section class="hc" data-more><p class="kick">Something specific</p><p class="hq">A medicine change, a result or an appointment?</p><p class="hwhy">Tap to add it.</p></section>` });
  }

  root.innerHTML = `<div class="home2">
    <header class="h2-hello"><p class="kick">${esc(date)}</p><h1 class="serif">${esc(hello)},${name ? ` <br><em>${esc(name)}.</em>` : ''}</h1>
      <p class="h2-lede">${you ? "Tell me about today, however it comes out. I'll file it and look for clues." : `Tell me how ${name === 'Dipti' ? 'she' : 'Dipti'} is doing today. I'll file it and look for clues.`}</p></header>
    <div class="tx-wrap"><button class="tx" type="button" data-talk aria-label="${waiting ? 'Finish your note' : 'Talk to me'}">
      <span class="tx-in">${MIC}<b>${waiting ? 'Finish your note' : 'Talk to me'}</b><span>${waiting ? 'It is kept on this phone' : 'Tap and speak'}</span></span></button>
      <button class="type-link" type="button" data-type>or type instead</button></div>
    ${cards.length ? '<div class="h2-deck"></div>' : ''}
  </div>`;

  root.onclick = e => {
    const t = e.target;
    if (t.closest('[data-talk]')) return openTalk(ctx);
    if (t.closest('[data-type]')) return openTalk(ctx, { typed: true });
    const sig = t.closest('[data-sig]');
    if (sig) return answer(ctx, sig.dataset.sig, sig.dataset.a, root, h);
    const done = t.closest('[data-done]'), nn = t.closest('[data-notnow]');
    const pr = canon ? priorities(canon) : [];
    if (done) { const p = pr.find(x => x.id === done.dataset.done); if (p) h.editNextStep(canon, p, true); return; }
    if (nn) { const p = pr.find(x => x.id === nn.dataset.notnow); if (p) h.notNow(p); return; }
    if (t.closest('[data-run-ok], [data-run-share]')) return;
    if (t.closest('[data-p]')) return h.openPriority(t.closest('[data-p]').dataset.p);
    if (t.closest('[data-due]')) return h.openDue();
    if (t.closest('[data-facts]')) return h.factFlow(factsToday(canon));
    if (t.closest('[data-check]')) return h.startCheckin();
    if (t.closest('[data-picture]')) return openPicture(ctx);
    if (t.closest('[data-more]')) return ctx.openConsole();
  };
  const deck = root.querySelector('.h2-deck');
  if (deck) pager(deck, cards.map(c => ({ html: c.html })), {
    label: 'Today', dots: true, one: true,
    onRender: body => { const c = cards.find(x => x.run); const host = body.querySelector('[data-run]'); if (c && host) h.wireRun(host, canon, c.run); },
  });
}

// A one-tap answer: a note she adds herself, then the next card.
async function answer(ctx, id, a, root, h) {
  const s = signal(id);
  const label = s?.options.find(o => o[0] === a)?.[1] || a;
  root.querySelectorAll(`[data-sig="${id}"]`).forEach(b => { b.disabled = true; b.classList.toggle('on', b.dataset.a === a); });
  await ctx.addNote('signal', `SIGNAL: ${s?.q || id} ${label}\nDATA: ${JSON.stringify({ signal: id, answer: a, day: localDay(Date.now()) })}`);
  ctx.toast('Noted ✓');
  setTimeout(() => renderHome(root, ctx, h), 450);
}
