// Today (mock s1, approved by Krish 18 Dec 2026; it replaces the deck of
// mock r2): a greeting, the rose Talk to me card, and one thing to do now,
// chosen by now-model.js, with a quiet line saying what comes after. When
// nothing is left it says so. On a wide screen the same column sits beside
// "For your next visit" (visit.js).
import { openTalk, pending } from './talk.js';
import { whyLine, signal } from './clues-model.js';
import { localDay, TZ } from './dipti-model.js';
import { nowQueue, thenLine } from './now-model.js';
import { folderCardFor, openFolder, laterToday, setLater } from './folder.js';
import { visitHtml, wireVisit } from './visit.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MIC = '<svg viewBox="0 0 30 42" aria-hidden="true"><rect x="8" y="2" width="14" height="24" rx="7"/><path d="M2 20c0 7.2 5.8 13 13 13s13-5.8 13-13M15 33v7"/></svg>';
const head = (kick, title, sub = '') => `<div class="bd-head"><div><p class="bd-kick">${esc(kick)}</p><p class="bd-t19 one-t">${esc(title)}</p>${sub ? `<p class="bd-p13 one-s">${esc(sub)}</p>` : ''}</div></div>`;
const acts = (a, b) => `<div class="hc-acts">${a}${b || ''}</div>`;
const firstSentence = t => { const m = String(t || '').match(/^.+?[.!?](\s|$)/); return m ? m[0].trim() : String(t || '').trim(); };
const NOT_NOW = '<button class="bd-btn" data-skip>Not now</button>';

// "Not now" sets a thing aside for the rest of the day, on this phone.
const SKIP = 'dipti.now.skip';
function skipped(today) { try { const s = JSON.parse(localStorage.getItem(SKIP) || '{}'); return s.day === today ? s.ids || [] : []; } catch { return []; } }
function skip(today, id) { try { localStorage.setItem(SKIP, JSON.stringify({ day: today, ids: [...skipped(today), id] })); } catch { /* private mode */ } }

function oneCard(x) {
  if (!x) return `<section class="bd-card one-card one-done" data-one="done"><span class="one-tick" aria-hidden="true">✓</span><div><p class="bd-t19 one-t">That's everything for today.</p><p class="bd-p13 one-s">Talk to me any time something changes.</p></div></section>`;
  const card = (cls, inner) => `<section class="bd-card one-card ${cls}" data-one="${esc(x.id)}">${inner}</section>`;
  switch (x.kind) {
    case 'folder': return card('fo-card bd-grain', `${head(`New in your folder · ${x.fc.n}`, x.fc.title, x.fc.sub)}${acts('<button class="bd-btn ink" data-folder-open>Have a look</button>', '<button class="bd-btn white" data-folder-later>Later</button>')}`);
    case 'run': return card('', `${head('This week', firstSentence(x.run.todo), `${x.run.title}.`)}${acts('<button class="bd-btn ink" data-run-ok>Done</button>', x.you ? '<button class="bd-btn" data-run-share>Let Krish know</button>' : '')}`);
    case 'result': return card('', `${head(x.kick, x.title, x.sub)}${acts('<button class="bd-btn ink" data-now-add>Add to my next visit</button>', NOT_NOW)}`);
    case 'signal': return card('', `${head('One tap', x.signal.q, x.why)}<div class="bd-seg" role="group" aria-label="${esc(x.signal.q)}">${x.signal.options.map(([v, l]) => `<button data-sig="${esc(x.signal.id)}" data-a="${esc(v)}">${esc(l)}</button>`).join('')}</div>`);
    case 'step': return card('', `${head('Your one step', x.title)}${acts(`<button class="bd-btn ink" data-done="${esc(x.priority.id)}">Done</button>`, NOT_NOW)}`);
    case 'due': return card('', `${head('Due', x.due.length === 1 ? `${x.due[0].title} is due.` : `${x.due.length} things are due.`, x.due.slice(0, 3).map(d => d.title).join(', '))}${acts('<button class="bd-btn ink" data-due>Have a look</button>', NOT_NOW)}`);
    case 'facts': return card('', `${head('Still right?', `${x.facts.length} ${x.facts.length === 1 ? 'detail' : 'details'} to check.`, 'A tap each to say yes or change it.')}${acts('<button class="bd-btn ink" data-facts>Check them</button>', NOT_NOW)}`);
    case 'checkin': return card('', `${head('Check-in', 'How is today, in 30 seconds?', 'Tooth, tummy, tiredness, sleep and mood.')}${acts('<button class="bd-btn ink" data-check>Check in</button>', NOT_NOW)}`);
    default: return '';
  }
}

export function renderHome(root, ctx, h) {
  const canon = ctx.canon();
  const you = ctx.me().dipti;
  const wide = ctx.isWide();
  const hour = +new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: TZ });
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
  const name = you ? 'Dipti' : ctx.me().name || '';
  const today = localDay(Date.now());
  const waiting = pending();

  // The folder and a run of bad days lead; the rest is worked out in now-model.js.
  const lead = [];
  const fc = canon && !laterToday(today) ? folderCardFor(canon) : null;
  if (fc) lead.push({ id: 'folder', kind: 'folder', fc, then: 'a look at your folder' });
  const run = canon ? h.visibleRun(canon) : null;
  if (run) lead.push({ id: 'run', kind: 'run', run, you, then: "this week's pattern" });
  const queue = canon ? nowQueue(canon, { today, skip: skipped(today), lead }) : [];
  const now = queue[0], next = queue[1];
  if (now?.kind === 'signal') now.why = whyLine(canon, now.signal);
  const redraw = () => renderHome(root, ctx, h);

  root.innerHTML = `<div class="home2${wide ? ' home-wide' : ''}">
    <div class="h2-col">
      <header class="h2-hello">${wide ? `<p class="bd-kick">${esc(date)}</p>` : ''}<h1 class="bd-h1">${esc(hello)}${name ? `, ${esc(name)}` : ''}.</h1></header>
      <div class="bd-card bd-grain tx-card">
        <button class="tx-main" type="button" data-talk aria-label="${waiting ? 'Finish your note' : 'Talk to me'}">
          <span class="bd-head"><span class="bd-t17">${waiting ? 'Finish your note' : 'Talk to me'}</span><span class="bd-chip on-light"><i></i>${waiting ? 'Kept on this phone' : 'Ready'}</span></span>
          <span class="tx-rings" aria-hidden="true"><span class="tx-ring">${MIC}</span></span>
        </button>
        <div class="tx-foot"><button class="tx-say" type="button" data-talk tabindex="-1">Say how today went, in any language.</button><button class="bd-chip on-light" type="button" data-type>Type instead</button></div>
      </div>
      ${canon ? oneCard(now) : ''}
      ${next ? `<p class="h2-then">${esc(thenLine(next))}</p>` : ''}
    </div>
    ${wide && canon ? `<aside class="h2-side">${visitHtml(canon, { wide: true })}</aside>` : ''}
  </div>`;

  // The "Then" line is the first thing to go when the column has no room.
  const col = root.querySelector('.h2-col'), then = root.querySelector('.h2-then');
  const roomy = () => { if (!col || !then || !col.clientHeight) return; then.hidden = false; if (col.scrollHeight > col.clientHeight + 1) then.hidden = true; };
  requestAnimationFrame(roomy); document.fonts?.ready.then(() => requestAnimationFrame(roomy));
  if (now?.kind === 'run') h.wireRun(root.querySelector('[data-one="run"]'), canon, now.run, redraw);
  if (wide && canon) wireVisit(root.querySelector('.h2-side'), ctx);
  root.onclick = async e => {
    const t = e.target;
    if (t.closest('[data-talk]')) return openTalk(ctx);
    if (t.closest('[data-type]')) return openTalk(ctx, { typed: true });
    if (t.closest('[data-folder-open]')) return openFolder(ctx, redraw);
    if (t.closest('[data-folder-later]')) { setLater(today); return redraw(); }
    if (t.closest('[data-skip]') && now) { skip(today, now.id); return redraw(); }
    const sig = t.closest('[data-sig]');
    if (sig) return answer(ctx, sig.dataset.sig, sig.dataset.a, root, h);
    if (t.closest('[data-now-add]') && now?.kind === 'result') {
      const b = t.closest('[data-now-add]'); b.disabled = true;
      (canon.questions ||= []).push({ id: '', question: now.ask, askWhom: now.askWhom, priority: '2', status: 'open' });
      const r = await ctx.save('question', { question: now.ask, askWhom: now.askWhom, priority: '2' });
      ctx.toast(r?.queued ? 'Added. It will sync when it can.' : 'Added to your next visit ✓');
      return redraw();
    }
    const done = t.closest('[data-done]');
    if (done && now?.kind === 'step') return h.editNextStep(canon, now.priority, true);
    if (t.closest('[data-due]')) return h.openDue();
    if (t.closest('[data-facts]') && now?.kind === 'facts') return h.factFlow(now.facts);
    if (t.closest('[data-check]')) return h.startCheckin();
  };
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
