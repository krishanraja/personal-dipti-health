// Clues (mock c1, approved by Krish 18 Dec 2026): the questions her doctors
// can test, from the clue rows in her Sheet. Three screens, all from the
// signal board's primitives: the list (most signs first), one clue (her last
// two weeks, what fits, what would settle it), and the questions to take to
// her next appointment, ready to copy. Signs are counts of her own notes,
// never a risk score (clues-model.js).
import { cluesList } from './clues-model.js';
import { nextAppointment } from './facts-model.js';
import { medicines } from './record-model.js';
import { localDay } from './dipti-model.js';
import { pager } from './pager.js';
import { mapHome, focusScreen } from './map.js';
import { visitHtml, wireVisit } from './visit.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ARROW = '<span class="bd-arrow" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 17L17 7M8 7h9v9"/></svg></span>';
const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9"/></svg>';
const dotRow = n => `<span class="dotrow" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('')}</span>`;
const signs = n => (n > 1 ? `${n} signs in two weeks` : n === 1 ? '1 sign in two weeks' : 'No signs yet');
const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];
const short = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const apptDay = a => (a ? new Date(`${a.date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : '');
const apptLabel = a => a ? [new Date(`${a.date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }), a.with].filter(Boolean).join(' · ') : '';

let root, ctx, screen = { name: 'doctors' };
export function mountClues(el, context) { root = el; ctx = context; render(); }
export function refreshClues() { if (root) render(); }
export function cluesHome() { screen = { name: 'doctors' }; if (root) render(); }
// Opens one screen of the tab from elsewhere (wide Today).
export function cluesOpen(s) { screen = s; if (root) render(); }
const nav = s => { screen = s; render(); };

function render() {
  const canon = ctx.canon();
  if (!canon) { root.innerHTML = '<div class="cl6"><p class="bd-kick">Clues</p><h1 class="bd-h1">Loading your record.</h1></div>'; return; }
  if (screen.name === 'doctors') return doctorsScreen();
  if (screen.name === 'map') return mapHome(root, ctx, nav, screen.from);
  if (screen.name === 'focus') return focusScreen(root, ctx, nav, screen.id, screen.from);
  const list = cluesList(canon, localDay(Date.now()));
  if (screen.name === 'clue') { const c = list.find(x => x.key === screen.key); if (c) return clueScreen(canon, c); }
  if (screen.name === 'appt') return apptScreen(canon, list);
  listScreen(canon, list);
}

function listScreen(canon, list) {
  const appt = nextAppointment(canon);
  const total = list.reduce((n, c) => n + c.count, 0);
  const card = (c, i) => `<button class="bd-card cl-card${i === 0 && c.count ? ' bd-grain lead' : ''}" data-clue="${esc(c.key)}">
      <span class="bd-head"><span><span class="bd-kick">${esc(c.owner)}${c.test && i === 0 ? `<span class="cl-test"> · ${esc(c.test.toLowerCase())}</span>` : ''}</span><span class="cl-t">${esc(c.title)}</span></span>${ARROW}</span>
      <span class="cl-m">${dotRow(c.count)}<em>${signs(c.count)}</em></span></button>`;
  root.innerHTML = `<div class="cl6">
    <div class="cl-top"><button class="bd-round" data-home aria-label="Back to your next visit">${BACK}</button>${appt ? `<button class="bd-chip" data-appt aria-label="Questions for ${esc(apptLabel(appt))}">${esc(apptDay(appt))} ›</button>` : ''}</div>
    <p class="bd-kick cl-k2">Every clue</p>
    <h1 class="bd-h1">What we're testing.</h1>
    ${list.length ? `<div class="cl-sum"><div><span>Open clues</span><b>${list.length}</b></div><div><span>Signs, 2 weeks</span><b>${total}</b></div><div><span>On your list</span><b>${list.filter(c => c.onList).length}</b></div></div>
    <div class="cl-deck"></div>` : '<p class="bd-p cl-empty">No clues yet. They come from the research pack in your Sheet.</p>'}
    ${list.length && !appt ? '<button class="bd-btn cl-qs" data-appt>Questions for your next appointment</button>' : ''}
  </div>`;
  root.onclick = e => {
    if (e.target.closest('[data-home]')) return nav({ name: 'doctors' });
    const c = e.target.closest('[data-clue]'); if (c) { screen = { name: 'clue', key: c.dataset.clue, from: 'list' }; return render(); }
    if (e.target.closest('[data-appt]')) { screen = { name: 'appt', from: 'list' }; render(); }
  };
  const deck = root.querySelector('.cl-deck');
  if (deck) pager(deck, list.map((c, i) => ({ html: card(c, i) })), { label: 'Clues' });
}

function clueScreen(canon, c) {
  const cells = [
    `<div class="hcell"><p class="bd-kick">Your last two weeks</p><div class="cl-days" role="img" aria-label="${esc(signs(c.count))}">${c.days.map(d => `<i class="${d}"></i>`).join('')}</div><div class="cl-dl"><span>${esc(short(c.window[0]))}</span><span>Today</span></div></div>`,
    `<div class="hcell"><p class="bd-kick">What fits</p>${c.fits.length ? c.fits.map(f => `<div class="hrr"><span>${esc(f.label)}</span><small><b>${f.days}</b> ${f.days === 1 ? 'day' : 'days'}</small></div>`).join('') : '<p class="bd-p13 cl-none">Nothing yet. The one-tap questions on Today and your voice notes count here.</p>'}</div>`,
    ...(c.test ? [`<div class="hcell"><p class="bd-kick">What would settle it</p><div class="hrr"><span>${esc(c.test)}</span><small>${esc(c.owner)}</small></div></div>`] : []),
    ...(c.latest ? [`<div class="hcell"><p class="bd-kick">Your latest</p><p class="cl-latest">${esc(c.latest.line)}.</p></div>`] : []),
  ];
  root.innerHTML = `<div class="cl6 cl-one">
    <div class="talk-top"><button class="bd-round" data-back aria-label="Back to clues">${BACK}</button>${c.owner ? `<span class="bd-chip cl-own"><i></i><span class="cl-own-pre">Owner: your </span>${esc(/^[A-Z][a-z]/.test(c.owner) ? c.owner.charAt(0).toLowerCase() + c.owner.slice(1) : c.owner)}</span>` : ''}</div>
    <p class="bd-kick cl-k">Clue</p>
    <h1 class="bd-h1 cl-h">${esc(c.title)}</h1>
    ${c.plain ? `<p class="bd-p cl-sub">${esc(c.plain)}</p>` : ''}
    <div class="hstack cl-stack"></div>
    <div class="talk-foot"><button class="bd-btn" data-ellie>Ask Ellie</button>${c.ask ? `<button class="bd-btn ink grow" data-add ${c.onList ? 'disabled' : ''}>${c.onList ? 'On your list ✓' : `Add to appointment ${UP}`}</button>` : ''}</div>
  </div>`;
  pager(root.querySelector('.cl-stack'), cells.map(html => ({ html })), { label: 'This clue' });
  root.onclick = async e => {
    if (e.target.closest('[data-back]')) { screen = { name: screen.from || 'list' }; return render(); }
    if (e.target.closest('[data-ellie]')) return ctx.openAsk(`Tell me about my clue: ${c.title}`);
    const add = e.target.closest('[data-add]');
    if (add && !add.disabled) {
      add.disabled = true;
      await addQuestion(canon, c);
      screen = { name: 'appt', from: screen.from || 'list' }; render();
    }
  };
}

// For your next visit (mock s1): the home of the Doctors tab.
function doctorsScreen() {
  const canon = ctx.canon();
  root.innerHTML = `<div class="cl6 dr6">${visitHtml(canon)}</div>`;
  wireVisit(root.querySelector('.dr6'), ctx, nav);
  root.onclick = null;
}

async function addQuestion(canon, c) {
  (canon.questions ||= []).push({ id: '', question: c.ask, askWhom: c.owner || 'her doctor', priority: '2', status: 'open' });
  const r = await ctx.save('question', { question: c.ask, askWhom: c.owner || 'her doctor', priority: '2' });
  ctx.toast(r?.queued ? 'Added. It will sync when it can.' : 'Added to your questions ✓');
}

function apptScreen(canon, list) {
  const appt = nextAppointment(canon);
  const picks = list.filter(c => c.ask).slice(0, 5);
  const ticked = picks.filter(c => c.onList);
  const differ = medicines(canon).differ;
  const rows = picks.map(c => `<button class="cl-check" data-tick="${esc(c.key)}" aria-pressed="${c.onList}"><span class="cl-box${c.onList ? ' on' : ''}">${c.onList ? '✓' : ''}</span><span><b>${esc(c.ask)}</b><small>${esc(c.title)} · ${esc(signs(c.count))}</small></span></button>`);
  root.innerHTML = `<div class="cl6 cl-one">
    <div class="talk-top"><button class="bd-round" data-back aria-label="Back to clues">${BACK}</button>${appt ? `<span class="bd-chip">${esc(apptDay(appt))}</span>` : ''}</div>
    <p class="bd-kick cl-k">${appt ? 'Your next appointment' : 'Questions to take'}</p>
    <h1 class="bd-h1 cl-h">${picks.length ? `${NUM[picks.length] || picks.length} ${picks.length === 1 ? 'thing' : 'things'} to ask.` : 'Nothing to ask yet.'}</h1>
    <p class="bd-p cl-sub">${appt?.with ? `With ${esc(appt.with)}. ` : ''}From your clues, in the order they matter most. Tap one to add it.</p>
    <div class="hstack cl-stack"></div>
    <div class="talk-foot"><button class="bd-btn" data-mine>Questions</button><button class="bd-btn ink grow" data-copy ${ticked.length ? '' : 'disabled'}>Copy as a note</button></div>
  </div>`;
  // One card per question, so the pager can turn them a page at a time.
  const items = [...rows, ...(differ ? ['<div class="hcell"><p class="bd-kick">Also bring</p><p class="cl-bring">Your medicine strips, so the exact names can be checked.</p></div>'] : [])];
  pager(root.querySelector('.cl-stack'), items.map(html => ({ html })), { label: 'Questions' });
  root.onclick = async e => {
    if (e.target.closest('[data-back]')) { screen = { name: screen.from || 'list' }; return render(); }
    if (e.target.closest('[data-mine]')) { ctx.go('record'); return ctx.recordSpoke('questions'); }
    const t = e.target.closest('[data-tick]');
    if (t) { const c = picks.find(x => x.key === t.dataset.tick); if (c && !c.onList) { t.disabled = true; await addQuestion(canon, c); render(); } return; }
    if (e.target.closest('[data-copy]')) {
      const text = [`Questions for ${appt ? apptLabel(appt) : 'my next appointment'}:`, ...ticked.map((c, i) => `${i + 1}. ${c.ask}`)].join('\n');
      try { await navigator.clipboard.writeText(text); ctx.toast('Copied. Paste it into WhatsApp or an email ✓'); } catch { ctx.toast('Could not copy on this phone'); }
    }
  };
}
