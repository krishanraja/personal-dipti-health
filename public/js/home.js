// Today on a phone (mock r2, approved 17 Dec 2026): a greeting, the rose
// Talk to me card, and below it one card at a time: today's one-tap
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
import { folderCardFor, openFolder, laterToday, setLater } from './folder.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MIC = '<svg viewBox="0 0 30 42" aria-hidden="true"><rect x="8" y="2" width="14" height="24" rx="7"/><path d="M2 20c0 7.2 5.8 13 13 13s13-5.8 13-13M15 33v7"/></svg>';
const ARROW = '<span class="bd-arrow" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 17L17 7M8 7h9v9"/></svg></span>';
// The board's Head: kicker, title, a line under it; an arrow when the card opens something.
const head = (kick, title, sub = '', arrow = false) => `<div class="bd-head"><div><p class="bd-kick">${esc(kick)}</p><p class="bd-t19">${esc(title)}</p>${sub ? `<p class="bd-p13">${esc(sub)}</p>` : ''}</div>${arrow ? ARROW : ''}</div>`;
const card = (attrs, inner) => `<section class="bd-card hc" ${attrs}>${inner}</section>`;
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
    // New files from her Drive folder (D86) lead: they wait on her.
    const fc = laterToday(today) ? null : folderCardFor(canon);
    if (fc) cards.push({ html: `<section class="bd-card hc fo-card bd-grain" data-folder>${head(`New in your folder · ${fc.n}`, fc.title, fc.sub)}
      <div class="hc-acts"><button class="bd-btn ink" data-folder-open>Have a look</button><button class="bd-btn white" data-folder-later>Later</button></div></section>` });
    // A run of bad days is today's, so it leads.
    const run = h.visibleRun(canon);
    if (run) cards.push({ html: card('data-run', `${head('This week', firstSentence(run.todo), `${run.title}.`)}
      <div class="hc-acts"><button class="bd-btn ink" data-run-ok>Done</button>${you ? '<button class="bd-btn" data-run-share>Let Krish know</button>' : ''}</div>`), run });
    for (const s of dueSignals(canon, today, 2)) cards.push({ html: card('', `${head('One tap', s.q, whyLine(canon, s))}
      <div class="bd-seg" role="group" aria-label="${esc(s.q)}">${s.options.map(([v, l]) => `<button data-sig="${esc(s.id)}" data-a="${esc(v)}">${esc(l)}</button>`).join('')}</div>`) });
    const pr = priorities(canon).filter(p => p.status !== 'done');
    const lead = pr.find(p => { const st = stepState(canon, p, today); return st?.state !== 'paused' && st?.state !== 'done'; });
    if (lead?.nextStep) cards.push({ html: card(`data-p="${esc(lead.id)}"`, `${head('Your one step', firstSentence(lead.nextStep))}
      <div class="hc-acts"><button class="bd-btn ink" data-done="${esc(lead.id)}">Done</button><button class="bd-btn" data-notnow="${esc(lead.id)}">Not now</button></div>`) });
    const due = dueItems(canon, today);
    if (due.length) cards.push({ html: card('data-due', head('Due', due.length === 1 ? `${due[0].title} is due.` : `${due.length} things are due.`, due.slice(0, 3).map(d => d.title).join(', '), true)) });
    const facts = factsToday(canon);
    if (facts.length) cards.push({ html: card('data-facts', head('Still right?', `${facts.length} ${facts.length === 1 ? 'detail' : 'details'} to check.`, 'A tap each to say yes or change it.', true)) });
    const pics = pictureItems(canon).filter(x => x.kind !== 'run');
    if (pics.length) cards.push({ html: card('data-picture', head('Your picture', pics.length === 1 ? 'One thing stands out in your record.' : `${pics.length} things stand out in your record.`, 'See them, and think them through.', true)) });
    const ci = lastCheckin(canon);
    if (!(ci && localDay(ci.ts) === today)) cards.push({ html: card('data-check', head('Check-in', 'How is today, in 30 seconds?', 'Tooth, tummy, tiredness, sleep and mood.', true)) });
    cards.push({ html: card('data-more', head('Something specific', 'A medicine change, a result or an appointment?', '', true)) });
  }

  root.innerHTML = `<div class="home2">
    <header class="h2-hello"><p class="bd-kick">${esc(date)}</p><h1 class="bd-h1">${esc(hello)}${name ? `, ${esc(name)}` : ''}.</h1>
      <p class="bd-p">${you ? "Tell me about today, however it comes out. I'll file it and look for clues." : `Tell me how Dipti is doing today. I'll file it and look for clues.`}</p></header>
    <div class="bd-card bd-grain tx-card">
      <button class="tx-main" type="button" data-talk aria-label="${waiting ? 'Finish your note' : 'Talk to me'}">
        <span class="bd-head"><span class="bd-t17">${waiting ? 'Finish<br>your note' : 'Talk<br>to me'}</span><span class="bd-chip on-light"><i></i>${waiting ? 'Kept on this phone' : 'Ready'}</span></span>
        <span class="tx-rings" aria-hidden="true"><span class="tx-ring">${MIC}</span></span>
      </button>
      <div class="tx-foot"><button class="tx-say" type="button" data-talk tabindex="-1">Tap and speak, in any language.</button><button class="bd-chip on-light" type="button" data-type>Type instead</button></div>
    </div>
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
    if (t.closest('[data-folder-open]')) return openFolder(ctx, () => renderHome(root, ctx, h));
    if (t.closest('[data-folder-later]')) { setLater(today); return renderHome(root, ctx, h); }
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
  root.querySelectorAll(`[data-sig="${id}"]`).forEach(b => { b.disabled = true; b.classList.toggle('on', b.dataset.a === a); b.setAttribute('aria-pressed', b.dataset.a === a); });
  await ctx.addNote('signal', `SIGNAL: ${s?.q || id} ${label}\nDATA: ${JSON.stringify({ signal: id, answer: a, day: localDay(Date.now()) })}`);
  ctx.toast('Noted ✓');
  setTimeout(() => renderHome(root, ctx, h), 450);
}
