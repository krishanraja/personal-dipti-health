// Today: her three priorities, a 30-second check-in, and quick logging.
// On a phone it is one calm screen; on a wide screen the same place shows
// the fuller overview (dashboard.js). Everything comes from her Sheet.
import { priorities, questionsByDoctor, STATUS } from './record-model.js';
import { todayLine } from './care-model.js';
import { SYMPTOMS, WHEN, SEVERITY, TAGS, WORRY, symptomLevel, noteText, localDay, lastCheckin, TZ } from './dipti-model.js';
import { CONTACTS_SELF, CONTACTS, SICK_DAY } from './triage.js';
import { DOCTOR } from './persona.js';
import { renderDashboard } from './dashboard.js';
import { factsToday, writesFor, needsEdit, applyLocal, nextAppointment, whenText, dayOf } from './facts-model.js';
import { afterCheckin, todayTrend, medsMentioned, daysThisWeek } from './insights-model.js';
import { pauseOf, pauseLine, pauseNote, resumeNote, untilFor, stepState, doneNote, REASONS, WHEN as BACK, PAUSE, RESUME } from './pause-model.js';
import { badRun, sharedRun, shareText } from './patterns-model.js';
import { dueItems, clearNote } from './due-model.js';
import { pictureItems, picTile, openPicture, fitDeck } from './picture.js';
import { pager } from './pager.js';

let ctx, root, flowOpen = false, compact = false;
// A new size or text size starts from the full layout again.
addEventListener('resize', () => { compact = false; });
const $ = (s, el = root) => el.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
export const ICO = {
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
  chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/></svg>',
  sheet: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  chart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19h16"/><path d="M5 15l4-5 4 3 6-7"/></svg>',
};
export const MIC = '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
export const CAM = '<svg viewBox="0 0 24 24"><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.4-2h5.8l1.4 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.6"/></svg>';
export const PILL = '<svg viewBox="0 0 24 24"><rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-35 12 12)"/><path d="M9.2 8l5.6 8"/></svg>';
export const PLUS = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';

export function mountToday(el, context) { root = el; ctx = context; render(); }
export function refreshToday() { if (root && !flowOpen) render(); }

const contacts = () => (ctx.me().dipti ? CONTACTS_SELF : CONTACTS);
const you = () => ctx.me().dipti;

function render() {
  const canon = ctx.canon();
  if (ctx.isWide()) { root.classList.add('wide'); return renderDashboard(root, { ...ctx, openPriority, startCheckin, logSymptom, tablets, factFlow, visibleRun, runCard, wireRun, openDue }); }
  root.classList.remove('wide');
  if (!canon) {
    root.innerHTML = `<div class="rec-empty"><p class="kicker">Today</p><h3>${ctx.session().sheetConfigured === false ? 'The Sheet is not connected yet' : 'Loading your record'}</h3></div>`;
    return;
  }
  const pr = priorities(canon).filter(p => p.status !== 'done').slice(0, 3);
  const ci = lastCheckin(canon);
  const day = localDay(new Date());
  const checkedToday = ci && localDay(ci.ts) === day;
  const hour = +new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: TZ });
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
  const name = you() ? 'Dipti' : ctx.me().name || '';
  const next = nextAppointment(canon);
  const facts = factsToday(canon);
  const trend = todayTrend(canon);

  // One calm line, one step for today, the rest in a quiet list. The focus
  // is the first priority's next step; the others say where they stand.
  const short = t => String(t || '').replace(/\s*\(.*\)\s*$/, '');
  // A step she has set aside ("Not now") gives way: the focus is the first
  // step she has not set aside, and the set-aside one waits quietly below.
  // A step she has done gives way too, until she says what comes next.
  const today = dayOf();
  pr.forEach(p => { const st = stepState(canon, p, today); p.paused = st?.state === 'paused' ? st : null; p.stepDone = st?.state === 'done'; });
  const tagOf = p => (p.paused ? ['quiet', 'Set aside'] : p.stepDone ? ['ok', 'Step done'] : p.status === 'waiting' ? ['wait', 'Waiting'] : p.status === 'better' ? ['ok', 'Getting better'] : ['hand', 'In hand']);
  const lead = pr.find(p => !p.paused && !p.stepDone);
  const rest = pr.filter(p => p !== lead);
  const rowLine = p => (p.paused ? pauseLine(p.paused) : p.stepDone ? `Done: ${p.nextStep}. What comes next?` : p.status === 'waiting' ? p.nextStep || 'Waiting on the next step' : p.nextStep ? 'Next: ' + p.nextStep.charAt(0).toLowerCase() + p.nextStep.slice(1) : '');
  const run = visibleRun(canon);
  const due = dueItems(canon, today);
  const pics = pictureItems(canon).filter(x => x.kind !== 'run');
  let picTiles = []; try { picTiles = pics.map(picTile); } catch (e) { console.error('picture tiles', e); }
  const week = daysThisWeek(canon);
  const last7 = [...Array(7)].map((_, i) => localDay(Date.now() - (6 - i) * 86400000));
  const ciDays = new Set((canon.checkins || []).map(c => localDay(c.tsUTC)));
  const stepHtml = lead ? `<div class="focus t5-step" data-p="${esc(lead.id)}" role="button" tabindex="0">
        <span class="lbl">Today's one step</span>
        <span class="focus-acts"><button class="pill on-accent ghost" data-notnow="${esc(lead.id)}">Not now</button><button class="pill on-accent" data-done="${esc(lead.id)}">Done it</button></span>
        <b>${esc(lead.nextStep || short(lead.title))}</b>
        <small class="t5-for" data-shed="3">For ${you() ? 'your' : 'her'} ${esc(short(lead.title).toLowerCase())}</small>
      </div>` : '';
  // On a small screen with large text, today's step joins the deck as its
  // first card, so nothing has to squeeze.
  const slides = [...(run ? [runCard(canon, run)] : []), ...(compact && stepHtml ? [stepHtml] : []), ...picTiles];
  root.innerHTML = `<div class="fit today-home calm5">
    <header class="t5-hello"><p class="lbl" data-shed="2">${esc(next ? `Next: ${next.with}, ${whenText(next.date, next.time)}` : date)}</p><h1>${esc(hello)}${name ? ', ' + esc(name) : ''}.</h1></header>
    ${slides.length ? `<section class="t5-deck" aria-label="Your picture"><div class="t5-deck-head" data-shed="4"><span class="lbl">Your picture</span>${pics.length ? '<button class="pill" type="button" data-think-open>Think it through</button>' : ''}</div><div class="t5-slides"></div></section>` : ''}
    ${lead && !compact ? stepHtml : ''}
    <div class="t5-tiles" data-align=".t5-fig">
      <button class="t5-tile${checkedToday ? ' done' : ' go'}" data-check type="button" data-shed="7"><span class="lbl">${checkedToday ? 'Checked in' : 'Check in'}</span><span class="t5-fig"><b>${week}</b><small>of 7 days</small></span><span class="t5-days" aria-hidden="true">${last7.map(d => `<i class="${ciDays.has(d) ? 'on' : ''}"></i>`).join('')}</span></button>
      ${due.length ? `<button class="t5-tile" data-due type="button" data-shed="6"><span class="lbl">Due</span><span class="t5-fig"><b>${due.length}</b><small>${due.length === 1 ? 'thing' : 'things'}</small></span><span class="t5-days" aria-hidden="true">${due.slice(0, 7).map(() => '<i class="on"></i>').join('')}</span></button>` : ''}
      ${facts.length ? `<button class="t5-tile" data-facts type="button" data-shed="5"><span class="lbl">Still right?</span><span class="t5-fig"><b>${facts.length}</b><small>to check</small></span><span class="t5-days" aria-hidden="true">${facts.slice(0, 7).map(() => '<i class="on"></i>').join('')}</span></button>` : ''}
    </div>
    <p class="t5-also">${rest.map(p => `<button class="link" data-shed="1" data-p="${esc(p.id)}">${esc(short(p.title))}<small>${esc(tagOf(p)[1])}</small></button>`).join('')}</p>
  </div>`;
  root.onclick = e => {
    const t = e.target;
    const done = t.closest('[data-done]'), nn = t.closest('[data-notnow]');
    if (done) { e.stopPropagation(); const p = pr.find(x => x.id === done.dataset.done); if (p) editNextStep(canon, p, true); return; }
    if (nn) { e.stopPropagation(); const p = pr.find(x => x.id === nn.dataset.notnow); if (p) notNow(p); return; }
    const step = t.closest('.t5-step[data-p], .t5-also [data-p]');
    if (step) return openPriority(step.dataset.p);
    if (t.closest('[data-check]')) return startCheckin();
    if (t.closest('[data-facts]')) return factFlow(facts);
    if (t.closest('[data-due]')) return openDue();
  };
  root.querySelector('[data-think-open]')?.addEventListener('click', () => openPicture(ctx));
  const deck = root.querySelector('.t5-slides');
  if (deck) {
    // As many slides as fit, then Back and Next. Taps are delegated: slides
    // are redrawn on every turn.
    pager(deck, slides.map(html => ({ html })), { label: 'Your picture' });
    // The deck takes its tallest card's height; the screen sheds what does
    // not fit and spreads what is left between the sections.
    try { fitDeck(deck, slides, () => { ctx.fit($('.fit')); settle(); }); } catch (e) { console.error('deck', e); }
    deck.addEventListener('click', e => {
      const t = e.target.closest('[data-pic]');
      if (t) openPicture(ctx, t.dataset.pic);
    });
    if (run) wireRun(deck, canon, run);
  }
  requestAnimationFrame(() => { ctx.fit($('.fit')); if (!root.querySelector('.t5-slides')) settle(); });
}

// Once the deck is measured and the fonts are in: if Today still cannot fit
// after shedding, re-draw it with the step inside the deck.
function settle() {
  const f = root?.querySelector('.fit');
  if (compact || !f || (document.fonts && document.fonts.status !== 'loaded')) return;
  if (f.scrollHeight > f.clientHeight + 1) { compact = true; render(); }
}

// "Due: liver test", or "Due: 3 things" when it shares the row.
const dueText = (due, short) => (due.length === 1 ? `Due: ${due[0].title.toLowerCase()}` : short ? `Due: ${due.length} things` : `Due: ${due[0].title.toLowerCase()} and ${due.length - 1} more`);

/* ---------- a run of bad days (patterns-model.js) ---------- */
// One calm card: the pattern in her own numbers, one thing to do today, and
// "Let Krish know". Only her tap sends anything; "Okay" hides this run on
// this device until a new run starts.
const RUN_OK = 'dipti.runOk';
export function visibleRun(canon) {
  const run = badRun(canon, new Date());
  if (!run) return null;
  try { if (localStorage.getItem(RUN_OK) === run.last) return null; } catch { /* private mode */ }
  return run;
}
export function runCard(canon, run) {
  const shared = sharedRun(canon, run);
  return `<section class="run-card" aria-label="${esc(run.title)}">
    <span class="lbl">${esc(run.title)}</span>
    <p class="run-pat drop">${esc(run.pattern)}</p>
    <p class="run-todo">${esc(run.todo)}</p>
    ${run.safety ? `<p class="run-safe">${esc(run.safety)}</p>` : ''}
    <span class="run-acts">${shared ? '<small class="ok-text">Krish knows ✓</small>' : ''}<button class="btn ghost" data-run-ok>Okay</button>${you() && !shared ? '<button class="btn primary" data-run-share>Let Krish know</button>' : ''}</span>
  </section>`;
}
// Taps are caught on the container, so the card's buttons still work after a
// deck redraws them on a page turn.
export function wireRun(el, canon, run, after = render) {
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-run-ok], [data-run-share]');
    if (!b || !el.contains(b)) return;
    e.stopPropagation();
    if (b.hasAttribute('data-run-ok')) {
      try { localStorage.setItem(RUN_OK, run.last); } catch { /* private mode */ }
      return after();
    }
    b.disabled = true; b.textContent = 'Sending…';
    const r = await ctx.share({ text: shareText(run), last: run.last, title: run.title, kind: run.kind });
    if (r.ok) ctx.toast('Krish knows. Only this was sent.', 4000);
    else if (r.notSetUp) ctx.toast('This is not set up yet. Nothing was sent.', 4500);
    else ctx.toast('Could not send just now. Nothing was sent. Try again later.', 4500);
    after();
  });
}

/* ---------- what is due (due-model.js) ---------- */
export function openDue() {
  const canon = ctx.canon() || {};
  const items = dueItems(canon, dayOf());
  if (!items.length) return;
  ctx.openSheet(`<p class="kicker">From your record</p><h3 class="sheet-title">What is due</h3>
    <div data-pages="What is due">${items.map(it => `<div class="due-item"><b>${esc(it.title)}</b><p class="soft">${esc(it.line)}</p>
      <div class="row">${it.actions.map(([k, l]) => `<button class="btn${k === 'clear' ? ' ghost' : ''}" data-due-act="${k}" data-due-id="${esc(it.id)}">${esc(l)}</button>`).join('')}</div></div>`).join('')}</div>
    <p class="meta">From your steps, notes and results. Each one clears itself when a result or a booking is added.</p>`, (sheet, close) => {
    sheet.addEventListener('click', async e => {
      const b = e.target.closest('[data-due-act]');
      if (!b) return;
      const it = items.find(x => x.id === b.dataset.dueId);
      if (!it) return;
      const act = b.dataset.dueAct;
      close();
      if (act === 'result') return ctx.openConsole('result');
      if (act === 'appt') return ctx.openConsole('appt');
      const n = clearNote(it);
      const r = await ctx.addNote(n.tag, n.text);
      ctx.toast(r.ok ? 'Taken off the list' : 'Taken off on this device, will sync');
      refreshToday(); ctx.refresh?.();
    });
  });
}

export async function tablets() {
  const day = localDay(new Date());
  const canon = ctx.canon() || {};
  if ((canon.notes || []).some(n => n.tag === TAGS.meds && localDay(n.tsUTC) === day)) { ctx.toast('Already ticked today ✓'); return; }
  const r = await ctx.addNote(TAGS.meds, noteText('MEDS: taken', { day }));
  ctx.toast(r.ok ? 'Noted ✓' : 'Saved on this device, will sync');
  render();
}

/* ---------- one priority ---------- */
export function openPriority(id) {
  const canon = ctx.canon() || {};
  const p = priorities(canon).find(x => x.id === id);
  if (!p) return;
  const qs = questionsByDoctor(canon).filter(g => p.askWhom && g.who.toLowerCase().includes(p.askWhom.toLowerCase().split(/[,(]/)[0].trim())).flatMap(g => g.questions).slice(0, 4);
  const st = stepState(canon, p, dayOf());
  const pz = st?.state === 'paused' ? st : null, stepDone = st?.state === 'done';
  // What it is and where it stands first; the plan and questions page below;
  // the actions stay fixed at the bottom.
  ctx.openSheet(`<p class="kicker">Priority ${esc(p.rank || '')}</p><h3 class="sheet-title">${esc(p.title)}</h3>
    <div data-pages="${esc(p.title)}">
      ${p.nextStep ? `<div class="answer-box"><p class="kicker">${pz ? esc(pauseLine(pz)) : stepDone ? 'Done ✓ What comes next?' : 'Next step'}</p><p>${esc(p.nextStep)}</p>${pz?.reason ? `<p class="soft">Why: ${esc(pz.reason)}</p>` : ''}</div>` : ''}
      ${p.why ? `<p class="soft">${esc(p.why)}</p>` : ''}
      ${p.steps.length ? `<p class="kicker" data-keep>The plan</p>${p.steps.map((s, i) => `<p class="qline"><span class="prio-n">${i + 1}</span>${esc(s)}</p>`).join('')}` : ''}
      ${qs.length ? `<p class="kicker" data-keep>To ask ${esc(p.askWhom)}</p>${qs.map(q => `<p class="qline dotq">${esc(q.question)}</p>`).join('')}` : ''}
    </div>
    <div class="sheet-foot"><p class="kicker">How is it going?</p><div class="choose" role="group" aria-label="How is it going?">${Object.entries(STATUS).map(([k, v]) => `<button class="st-${k}" data-st="${k}" aria-pressed="${p.status === k}"><i></i>${esc(v.label)}</button>`).join('')}</div>
    <div class="row"><button class="btn" data-edit>${ICO.edit}${stepDone ? 'Next step' : 'Edit step'}</button>${p.nextStep && !stepDone ? `<button class="btn" data-pause>${pz ? 'Bring it back' : 'Not now'}</button>` : ''}<button class="btn" data-ask>${ICO.chat}Ask ${esc(DOCTOR.first)}</button></div></div>`, (sheet, close) => {
    sheet.querySelector('[data-pause]')?.addEventListener('click', () => { close(); pz ? bringBack(p) : notNow(p); });
    sheet.querySelectorAll('[data-st]').forEach(b => b.onclick = async () => {
      if (b.dataset.st === p.status) return;
      sheet.querySelectorAll('[data-st]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      savePriority(canon, p, { status: b.dataset.st });
    });
    sheet.querySelector('[data-ask]').onclick = () => { close(); ctx.openAsk(`About ${you() ? 'my' : "Dipti's"} ${p.title.toLowerCase()}: what is the most useful thing to do next?`); };
    sheet.querySelector('[data-edit]').onclick = () => { close(); editNextStep(canon, p, false, stepDone); };
  });
}

// done: she has just done the step. It goes into her history, and she can
// say what comes next (or leave it for now).
function editNextStep(canon, p, done = false, wasDone = false) {
  const blank = done || wasDone;
  ctx.openSheet(`<p class="kicker">${esc(p.title)}</p><h3 class="sheet-title">${done ? 'Well done. What comes next?' : wasDone ? 'What comes next?' : 'What is the next step?'}</h3>
    ${blank ? `<p class="soft">You did: ${esc(p.nextStep)}</p>` : ''}
    <textarea id="nextStep" rows="3" maxlength="300" placeholder="${blank ? 'e.g. Wait for them to call back' : 'e.g. Appointment booked for Tuesday'}">${blank ? '' : esc(p.nextStep)}</textarea>
    <div class="row"><button class="btn ghost" data-close>${done ? 'Not sure yet' : 'Cancel'}</button><button class="btn primary grow" data-save>Save</button></div>`, (sheet, close) => {
    // The done note names the step, so it stays done however the sheet is
    // closed; "Not sure yet" leaves the step's words in place.
    if (done) { ctx.addNote(TAGS.says, doneNote(p)); refreshToday(); }
    sheet.querySelector('[data-save]').onclick = () => {
      const nextStep = sheet.querySelector('#nextStep').value.trim();
      close();
      if (blank && !nextStep) return; // nothing new yet: the done step stays done
      if (nextStep !== p.nextStep) savePriority(canon, p, { nextStep });
    };
  });
}

/* ---------- "Not now": set a step aside, with her reason if she wants ---------- */
// One sheet: an optional reason (a tap, or her own words), when to bring it
// back, and Save. Nothing is required but Save. It is a Notes row in her
// words, so Ellie, her doctors' notes and the Sheet all see her choice.
export function notNow(p) {
  let reason = '', when = 'week';
  ctx.openSheet(`<p class="kicker">Not now</p><h3 class="sheet-title">Set this step aside?</h3>
    <div data-pages="Not now">
      <p class="soft np-step">${esc(p.nextStep)}</p>
      <p class="kicker" data-keep>Why? (optional)</p>
      <div class="choose np-why" role="group" aria-label="Why">${REASONS.map(r => `<button data-why="${esc(r)}" aria-pressed="false">${esc(r)}</button>`).join('')}</div>
      <div class="np-own"><textarea id="npText" rows="2" maxlength="300" placeholder="Or in your own words"></textarea><button class="micbtn" data-mic aria-pressed="false">${MIC}<span>Speak</span></button></div>
      <p class="kicker" data-keep>Bring it back</p>
      <div class="choose np-when" role="group" aria-label="Bring it back">${BACK.map(([k, t]) => `<button data-when="${k}" aria-pressed="${k === when}">${esc(t)}</button>`).join('')}</div>
    </div>
    <div class="row"><button class="btn ghost" data-close>Cancel</button><button class="btn primary grow" data-save>Set aside</button></div>`, (sheet, close) => {
    // Her choices live here, not in the buttons: on a short screen the middle
    // pages, and a page turn redraws it. Taps are caught on the whole sheet.
    let own = '';
    const sync = () => {
      sheet.querySelectorAll('[data-why]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.why === reason)));
      sheet.querySelectorAll('[data-when]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.when === when)));
      // A box on screen holds the truth (typing and the microphone both write
      // to it); a freshly drawn one gets back what she had written.
      const ta = sheet.querySelector('#npText'), mic = sheet.querySelector('[data-mic]');
      if (ta && ta.dataset.drawn === '1') own = ta.value;
      else if (ta) { ta.dataset.drawn = '1'; ta.value = own; if (mic) wireMic(mic, ta); }
    };
    // Read the box before any page turn redraws it (capture runs first).
    sheet.addEventListener('click', () => { const ta = sheet.querySelector('#npText'); if (ta?.dataset.drawn === '1') own = ta.value; }, true);
    sheet.addEventListener('click', e => {
      const w = e.target.closest('[data-why]'), n = e.target.closest('[data-when]');
      if (w) reason = reason === w.dataset.why ? '' : w.dataset.why;
      if (n) when = n.dataset.when;
      sync();
    });
    sync();
    sheet.querySelector('[data-save]').onclick = async e => {
      e.currentTarget.disabled = true;
      own = (sheet.querySelector('#npText')?.value ?? own).trim();
      const why = [reason, own].filter(Boolean).join('. ');
      const until = untilFor(when, dayOf());
      close();
      const r = await ctx.addNote(PAUSE, pauseNote(p, { reason: why, until }));
      ctx.toast(r.ok ? 'Set aside. It is in your Sheet.' : 'Set aside on this device, will sync');
      refreshToday(); ctx.refresh?.();
    };
  });
}

async function bringBack(p) {
  const r = await ctx.addNote(RESUME, resumeNote(p));
  ctx.toast(r.ok ? 'Back on your list' : 'Back on, will sync');
  refreshToday(); ctx.refresh?.();
}

async function savePriority(canon, p, change) {
  const row = (canon.priorities || []).find(x => x.id === p.id); if (row) Object.assign(row, change);
  Object.assign(p, change);
  const r = await ctx.save('priority', { id: p.id, ...change });
  ctx.toast(r.ok ? 'Saved to your Sheet' : 'Saved on this device, will sync');
  refreshToday(); if (r.ok) ctx.reload();
}

/* ---------- full-screen flows (check-in, log) ---------- */
export function flow(html, mount) {
  flowOpen = true;
  let layer = document.querySelector('.flow');
  if (!layer) { layer = document.createElement('div'); layer.className = 'flow'; document.body.appendChild(layer); }
  layer.innerHTML = `<div class="flow-inner">${html}</div>`;
  mount?.(layer);
  layer.querySelector('[data-x]')?.addEventListener('click', closeFlow);
}
export function closeFlow() { document.querySelector('.flow')?.remove(); flowOpen = false; render(); }
export const head = (step, total) => `<div class="flow-top"><button class="back" data-back aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>Back</button>${total ? `<span>${step} of ${total}</span>` : ''}<button class="icon-btn" data-x aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;

const SCORE_QS = [
  ['tooth', 'Tooth pain today', 'None', 'Worst ever'],
  ['abdomen', 'Right-side tummy pain today', 'None', 'Worst ever'],
  ['fatigue', 'How tired are you today?', 'Full of energy', 'Completely drained'],
];
const CHOICE_QS = [
  ['sleep', 'How did you sleep?', [['good', 'Well'], ['ok', 'Okay'], ['poor', 'Badly']]],
  ['bowels', 'Your tummy today', [['normal', 'Normal'], ['loose', 'A bit loose'], ['diarrhoea', 'Diarrhoea (3 or more times)'], ['constipated', 'Constipated']]],
  ['mood', 'How are you in yourself?', [['ok', 'Okay'], ['low', 'A bit low'], ['very-low', 'Very low']]],
];

export function startCheckin() {
  const prev = lastCheckin(ctx.canon()) || {};
  const a = {}; let i = 0;
  const total = SCORE_QS.length + CHOICE_QS.length + 1;
  const step = () => {
    if (i < SCORE_QS.length) {
      const [k, q, lo, hi] = SCORE_QS[i];
      const v = a[k] ?? (Number.isFinite(prev[k]) ? prev[k] : 0);
      return flow(`${head(i + 1, total)}<h1>${esc(q)}</h1>
        <div class="score"><output id="sv">${v}</output><input id="sr" type="range" min="0" max="10" step="1" value="${v}" aria-label="${esc(q)}, 0 to 10"><div class="score-ends"><span>0 · ${esc(lo)}</span><span>10 · ${esc(hi)}</span></div></div>
        ${Number.isFinite(prev[k]) ? `<p class="soft">Last time: ${prev[k]}</p>` : ''}
        <button class="btn primary" data-next>Next</button>`, layer => {
        const r = layer.querySelector('#sr'), o = layer.querySelector('#sv');
        r.oninput = () => { o.textContent = r.value; };
        layer.querySelector('[data-next]').onclick = () => { a[k] = +r.value; i++; step(); };
        layer.querySelector('[data-back]').onclick = () => { if (i === 0) closeFlow(); else { i--; step(); } };
      });
    }
    const j = i - SCORE_QS.length;
    if (j < CHOICE_QS.length) {
      const [k, q, opts] = CHOICE_QS[j];
      return flow(`${head(i + 1, total)}<h1>${esc(q)}</h1><div class="opts">${opts.map(([v, l]) => `<button class="o" data-v="${v}" aria-pressed="${a[k] === v}">${esc(l)}</button>`).join('')}</div>`, layer => {
        layer.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { a[k] = b.dataset.v; navigator.vibrate?.(10); i++; step(); });
        layer.querySelector('[data-back]').onclick = () => { i--; step(); };
      });
    }
    flow(`${head(total, total)}<h1>Anything else?</h1><p class="soft">Optional. Something you noticed, or a question for later.</p>
      <textarea id="ciNote" maxlength="1000" placeholder="e.g. tooth worse after dinner"></textarea>
      <div class="row"><button class="micbtn" data-mic aria-pressed="false">${MIC}<span>Speak</span></button><button class="btn primary grow" data-save>Save check-in</button></div>`, layer => {
      const ta = layer.querySelector('#ciNote');
      wireMic(layer.querySelector('[data-mic]'), ta);
      layer.querySelector('[data-back]').onclick = () => { i--; step(); };
      layer.querySelector('[data-save]').onclick = async e => {
        e.target.disabled = true;
        const notes = ta.value.trim();
        const r = await ctx.save('checkin', { answers: a, notes });
        const verdict = r.ok ? r.out.verdict : (a.bowels === 'diarrhoea' ? 'Act-today' : 'Saved offline');
        const canon = ctx.canon();
        // Compared with her own recent days, before today's is added.
        const read = { ...afterCheckin(canon || {}, a), meds: medsMentioned(canon || {}, notes).slice(0, 1) };
        // The medicine prompt replaces the days line: it is the one to act on.
        if (read.meds.length) read.lines = [...read.lines.filter(l => !/checked in this week/.test(l) && !/about your usual/.test(l)).slice(0, 3), `Your note mentions ${read.meds[0]}. Dose changed? Put it on your list.`];
        if (canon) (canon.checkins || (canon.checkins = [])).push({ tsUTC: new Date().toISOString(), by: ctx.who(), ...a, verdict, notes });
        checkinResult(verdict, a, r.ok, read);
        if (r.ok) ctx.reload();
      };
    });
  };
  step();
}

function checkinResult(verdict, a, ok, read = { lines: [] }) {
  const map = {
    Steady: ['routine', read.lines.some(l => /lower than/.test(l)) && !read.lines.some(l => /higher than/.test(l)) ? 'Steady, and some of it easing' : 'Steady', 'Nothing has changed for the worse. Keep going with your plan.'],
    Changed: ['soon', 'Something changed', 'Not an emergency. Worth mentioning to the right doctor this week.'],
    'Act-today': ['urgent', 'Call your doctor today', a.bowels === 'diarrhoea' ? SICK_DAY : 'Pain this strong needs a same-day word with your doctor or dentist.'],
  };
  const [lvl, title, body] = map[verdict] || ['soon', 'Saved on this device', 'It will reach your Sheet when you are back online.'];
  const c = contacts()[lvl];
  flow(`<section class="kc level ${lvl}"><h1>${esc(title)}</h1><p>${esc(body)}</p>
    ${read.lines.length ? '<div class="ci-read-pages"></div>' : ''}
    ${lvl === 'urgent' ? `<div class="who">${c.lines.map(l => `<span>${esc(l)}</span>`).join('')}</div>` : ''}
    <p class="meta">${ok ? 'Saved to your Sheet.' : 'Saved on this device. It will send when you are online.'}</p></section>
    <div class="row">${read.meds?.length ? `<button class="btn" data-med>Update my list</button>` : `<button class="btn" data-ask>${ICO.chat}Talk it through</button>`}<button class="btn primary grow" data-x>Done</button></div>`, layer => {
    // Her own trend lines page when large text needs more room.
    const rp = layer.querySelector('.ci-read-pages');
    if (rp) pager(rp, read.lines.map(l => ({ html: `<p class="ci-line">${esc(l)}</p>` })), { label: 'How today compares' });
    layer.querySelector('[data-ask]')?.addEventListener('click', () => { closeFlow(); ctx.openAsk(`I just checked in: tooth ${a.tooth}, tummy ${a.abdomen}, tiredness ${a.fatigue}, sleep ${a.sleep}. Anything I should do today?`); });
    // Her note named a medicine on her list: put the change on the list too.
    layer.querySelector('[data-med]')?.addEventListener('click', () => ctx.openConsole(`med:${read.meds[0]}`));
  });
}

export function logSymptom() {
  const log = {};
  const label = () => SYMPTOMS.find(s => s.id === log.symptom).label;
  const step1 = () => flow(`${head()}<h1>What's happening?</h1><div class="tiles2">${SYMPTOMS.map(s => `<button class="tile2" data-s="${s.id}">${esc(s.label)}</button>`).join('')}</div>`, l => {
    l.querySelector('[data-back]').onclick = closeFlow;
    l.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { log.symptom = b.dataset.s; step2(); });
  });
  const step2 = () => flow(`${head()}<p class="kicker">${esc(label())}</p><h1>When?</h1><div class="opts">${WHEN.map(([v, t]) => `<button class="o" data-w="${v}">${t}</button>`).join('')}</div>`, l => {
    l.querySelector('[data-back]').onclick = step1;
    l.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { log.when = b.dataset.w; step3(); });
  });
  const step3 = () => flow(`${head()}<p class="kicker">${esc(label())}</p><h1>How bad?</h1><div class="opts">${SEVERITY.map(([v, t]) => `<button class="o" data-v="${v}">${t}</button>`).join('')}</div>`, l => {
    l.querySelector('[data-back]').onclick = step2;
    l.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { log.severity = b.dataset.v; step4(); });
  });
  const step4 = () => flow(`${head()}<h1>Anything to add?</h1><p class="soft">What were you doing? How long did it last? Optional.</p>
    <textarea id="note" maxlength="1000" placeholder="e.g. sharp when I bit into bread, lasted a minute"></textarea>
    <div class="row"><button class="micbtn" data-mic aria-pressed="false">${MIC}<span>Speak</span></button><button class="btn primary grow" data-save>Save</button></div>`, l => {
    l.querySelector('[data-back]').onclick = step3;
    const ta = l.querySelector('#note'); wireMic(l.querySelector('[data-mic]'), ta);
    l.querySelector('[data-save]').onclick = async () => {
      log.note = ta.value.trim();
      log.level = symptomLevel(log);
      const w = WHEN.find(x => x[0] === log.when)[1], sev = SEVERITY.find(x => x[0] === log.severity)[1];
      const r = await ctx.addNote(TAGS.symptom, noteText(`SYMPTOM: ${label()}, ${w.toLowerCase()}, ${sev.toLowerCase()}${log.note ? '. ' + log.note : ''}`, log));
      logResult(log, r.ok);
    };
  });
  step1();
}

function logResult(log, ok) {
  const lvl = log.level, wy = WORRY[lvl], c = contacts()[lvl];
  const steroid = ['diarrhoea', 'sick'].includes(log.symptom) && lvl === 'urgent';
  flow(`<section class="kc level ${lvl}"><h1>${esc(wy.title)}</h1><p>${esc(steroid ? SICK_DAY : wy.step)}</p>
    ${lvl === 'urgent' || lvl === 'emergency' ? `<div class="who">${c.lines.map(l => `<span>${esc(l)}</span>`).join('')}</div>` : ''}
    ${lvl === 'emergency' ? '<div class="row"><a class="btn sos" href="tel:112">Call 112</a><a class="btn sos" href="tel:108">Ambulance 108</a></div>' : ''}
    <p class="meta">${ok ? 'Saved to your record.' : 'Saved on this device. It will send when you are online.'}</p></section>
    <div class="row"><button class="btn" data-ask>${ICO.chat}Ask ${esc(DOCTOR.first)}</button><button class="btn primary grow" data-x>Done</button></div>`, l => {
    l.querySelector('[data-ask]').onclick = () => { closeFlow(); ctx.openAsk(`I just logged: ${SYMPTOMS.find(s => s.id === log.symptom).label.toLowerCase()}, ${log.severity}${log.note ? ', ' + log.note : ''}. What should I do?`); };
  });
}

/* ---------- the fact checker: "still right?" ---------- */
// One fact a screen: the question, what the Sheet says, and a tap to answer.
// A change asks for the new details on a second screen. Writes go to the
// Sheet straight away and to the device's copy, so nothing is asked twice.
export function factFlow(list) {
  if (!list?.length) return;
  let i = 0, worse = [];
  const total = list.length;
  // The next question shows at once and the Sheet catches up behind it. A
  // Sheet write takes a few seconds; waiting for it left the old question on
  // screen, so a second tap re-saved it and skipped the next one (seen in her
  // Changelog: one medicine "still right" five times, four others never saved).
  let sending = Promise.resolve(), queued = false;
  const apply = (f, answer, edit) => {
    document.querySelectorAll('.flow [data-a], .flow [data-save]').forEach(b => { b.disabled = true; });
    const { writes, worse: w } = writesFor(f, answer, edit);
    const canon = ctx.canon();
    if (canon) applyLocal(canon, writes);
    if (w) worse.push(f);
    sending = sending.then(async () => {
      for (const x of writes) {
        const r = x.action === 'note' ? await ctx.addNote(x.payload.tag, x.payload.text) : await ctx.save(x.action, x.payload);
        if (!r.ok) queued = true;
      }
    });
    i++; step();
  };
  const step = () => {
    if (i >= total) return done();
    const f = list[i];
    if (f.kind === 'medInfo') return infoStep(f, 'info');
    flow(`${head(i + 1, total)}<p class="kicker">Still right?</p><h1>${esc(f.question)}</h1>
      ${f.says ? `<p class="soft">${esc(f.says)}</p>` : ''}
      <div class="opts${f.answers.length > 4 ? ' many' : ''}">${f.answers.map(([v, l]) => `<button class="o" data-a="${v}">${esc(l)}</button>`).join('')}</div>
      ${f.answers.some(([v]) => v === 'unsure') ? '' : '<button class="btn ghost" data-skip>Not now</button>'}`, l => {
      l.querySelector('[data-back]').onclick = () => { if (i === 0) closeFlow(); else { i--; step(); } };
      l.querySelector('[data-skip]')?.addEventListener('click', () => { i++; step(); });
      l.querySelectorAll('[data-a]').forEach(b => b.onclick = () => (needsEdit(f, b.dataset.a) ? editStep(f, b.dataset.a) : apply(f, b.dataset.a)));
    });
  };
  const editStep = (f, answer) => {
    if (f.kind === 'medInfo') return infoStep(f, answer);
    const med = f.kind === 'med';
    flow(`${head(i + 1, total)}<p class="kicker">${esc(med ? f.key : f.row.with)}</p><h1>${med ? 'What is it now?' : 'When is it now?'}</h1>
      ${med
        ? `<label class="kicker" for="fDose">Dose</label><input id="fDose" class="finput" value="${esc(f.row.dose)}" placeholder="e.g. 20 mg">
           <label class="kicker" for="fTime">When</label><input id="fTime" class="finput" value="${esc(f.row.timing)}" placeholder="e.g. morning and night">`
        : `<label class="kicker" for="fDate">New date</label><input id="fDate" class="finput" type="date" value="${esc(f.row.date)}">
           <label class="kicker" for="fTime">Time (optional)</label><input id="fTime" class="finput" value="${esc(f.row.time)}" placeholder="e.g. 10:30">`}
      <button class="btn primary" data-save>Save</button>`, l => {
      l.querySelector('[data-back]').onclick = step;
      l.querySelector('[data-save]').onclick = () => {
        const v = id => l.querySelector(id)?.value.trim();
        const edit = med ? { dose: v('#fDose'), timing: v('#fTime') } : { date: v('#fDate'), time: v('#fTime') };
        if (!med && !/^\d{4}-\d{2}-\d{2}$/.test(edit.date || '')) { ctx.toast('Pick the new date'); return; }
        apply(f, answer, edit);
      };
    });
  };
  const infoStep = (f, answer) => {
    flow(`${head(i + 1, total)}<p class="kicker">Still right?</p><h1>${esc(f.question)}</h1>${f.says ? `<p class="soft">${esc(f.says)}</p>` : ''}
      <label class="kicker" for="fGen">Its other name</label><input id="fGen" class="finput" value="${esc(f.row.generic)}" placeholder="e.g. paracetamol">
      <label class="kicker" for="fFor">What it treats</label><input id="fFor" class="finput" value="${esc(f.row.purpose)}" placeholder="e.g. pain relief">
      <div class="row"><button class="btn ghost" data-unsure>I do not know</button><button class="btn primary grow" data-save>Save</button></div>`, l => {
      l.querySelector('[data-back]').onclick = () => { if (i === 0) closeFlow(); else { i--; step(); } };
      l.querySelector('[data-unsure]').onclick = () => apply(f, 'unsure');
      l.querySelector('[data-save]').onclick = () => {
        const v = id => l.querySelector(id)?.value.trim();
        const edit = { generic: v('#fGen'), purpose: v('#fFor') };
        apply(f, edit.generic || edit.purpose ? answer : 'unsure', edit);
      };
    });
  };
  const done = () => {
    sending.then(() => ctx.toast(queued ? 'Saved on this device, will sync' : 'Saved to your Sheet ✓'));
    const w = worse[0];
    flow(`<section class="kc level routine"><h1>${w ? 'Thanks. Noted.' : 'All checked ✓'}</h1>
      <p>${w ? `You said ${esc(w.row.title.replace(/\s*\(.*?\)\s*/g, ' ').trim().toLowerCase())} is worse. Logging it gives ${esc(DOCTOR.first)} and your doctors the detail.` : `Your Sheet is up to date. Thank you${you() ? '' : ' for helping'}.`}</p></section>
      <div class="row">${w ? `<button class="btn" data-log2>Log it</button>` : ''}<button class="btn primary grow" data-x>Done</button></div>`, l => {
      l.querySelector('[data-log2]')?.addEventListener('click', () => { closeFlow(); logSymptom(); });
    });
  };
  step();
}

// A mic button that adds what she says to a text box.
let micStop = null;
export function wireMic(btn, ta) {
  btn.onclick = () => {
    if (micStop) { micStop(); micStop = null; return; }
    const base = ta.value ? ta.value.trim() + ' ' : '';
    micStop = ctx.listen(text => { ta.value = base + text; }, on => {
      btn.setAttribute('aria-pressed', String(on === true)); btn.disabled = on === 'busy';
      btn.querySelector('span').textContent = on === true ? 'Stop' : on === 'busy' ? 'Writing…' : 'Speak';
      if (on === false) micStop = null;
    });
  };
}
