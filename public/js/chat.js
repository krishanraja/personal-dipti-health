// Ask the doctor: a chat with an animated young English GP. Talk, type, tap
// a suggested reply, or send a photo of a test result. Every message is
// answered from her record, the research pack and the evidence corpus, and
// logged to the sheet; facts the doctor learns go into the knowledge bank.
import { whatIs, under } from './test-names.js';
import { triage, CONTACTS, CONTACTS_SELF } from './triage.js';
import { createAvatar } from './avatar.js';
import { DOCTOR } from './persona.js';
import { priorities, newQuestions } from './record-model.js';
import { canRecord, startRecording, transcribeBlob, fmtTime } from './recorder.js';
import { pickPhoto, shrink } from './photo.js';
import { bank, bankItems, bankSize, forgetNote } from './knowledge-bank.js';
import { fmtDate } from './metrics.js';
import { pictureFor, drawPicture } from './ellie-picture.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const linkify = s => esc(s).replace(/\b(112|108|999|111)\b/g, m => `<a href="tel:${m}">${m}</a>`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const LEVEL = { emergency: 'Emergency', urgent: 'Get seen today', soon: 'This week' };

const ICON = {
  cam: '<svg viewBox="0 0 24 24"><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.4-2h5.8l1.4 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.6"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  compose: '<svg viewBox="0 0 24 24"><path d="M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"/><path d="M17.5 3.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/></svg>',
};

let ctx, el, head, chat, recording = null, asking = false;
const images = new WeakMap(); // photos kept in memory for a retry, never in storage

// Each person on a device has their own conversation with the doctor.
const key = () => 'dipti.chat.' + ctx.me().id;
function load() {
  try {
    const c = JSON.parse(localStorage.getItem(key()) || 'null');
    if (c && Array.isArray(c.msgs)) return c;
  } catch { /* fresh */ }
  return { id: newId(), msgs: [] };
}
function persist() {
  chat.msgs = chat.msgs.slice(-40);
  try { localStorage.setItem(key(), JSON.stringify(chat)); }
  catch { chat.msgs.forEach(m => { delete m.thumb; }); try { localStorage.setItem(key(), JSON.stringify(chat)); } catch { /* full */ } }
}

const isDipti = () => ctx.me().dipti;
const isBot = m => m.role === 'doctor' || m.role === 'leffy';
// The doctor has not been told who she is talking to.
const unknown = () => !ctx.me().dipti && !ctx.me().name;
const contacts = () => (isDipti() ? CONTACTS_SELF : CONTACTS);

export function mountChat(root, context) {
  ctx = context; el = root; chat = load();
  // A reply still marked as coming from an earlier visit either gets
  // recovered (checkPending) or offers Try again; it never spins forever.
  let p = null; try { p = JSON.parse(localStorage.getItem('dipti.pendingAsk') || 'null'); } catch { /* none */ }
  chat.msgs.forEach(m => { if (m.pending && !(p && p.id === m.id && Date.now() - p.ts < 15 * 60000)) { m.pending = false; m.failed = true; } });
  el.innerHTML = `
    <header class="chat-head">
      <div class="lf-stage"><span class="lf-halo"></span><div id="lfHead"></div></div>
      <button class="chat-title" id="lfTitle" type="button" aria-label="What ${DOCTOR.name} knows"><b>${DOCTOR.name}</b><span id="lfStatus" class="idle" aria-live="polite"></span></button>
      <button class="icon-btn" id="newChat" type="button" aria-label="Start a new chat">${ICON.compose}</button>
    </header>
    <div class="thread" id="thread" role="log" aria-label="Chat with ${DOCTOR.name}"></div>
    <div class="dock">
      <div class="suggest" id="suggest" aria-label="Suggested replies"></div>
      <div id="chatFlag" class="flag" hidden></div>
      <form class="composer" id="composer" autocomplete="off">
        <button type="button" class="cbtn" id="camBtn" aria-label="Send a photo of a test result">${ICON.cam}</button>
        <div class="field">
          <label class="sr" for="msg">Message ${DOCTOR.name}</label>
          <textarea id="msg" rows="1" maxlength="2000" placeholder="Message ${DOCTOR.name}" enterkeyhint="send"></textarea>
          <div class="recbar" id="recbar" hidden><i class="recdot"></i><span id="recTime">0:00</span><span class="wave" id="wave"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span><button type="button" class="rec-x" id="recCancel" aria-label="Cancel recording">${ICON.x}</button></div>
        </div>
        <button type="button" class="cbtn mic" id="micBtn" aria-label="Talk to ${DOCTOR.name}">${ICON.mic}</button>
        <button type="submit" class="cbtn send" id="sendBtn" aria-label="Send" hidden>${ICON.send}</button>
      </form>
    </div>`;
  head = createAvatar($('#lfHead', el));
  wireComposer();
  $('#newChat', el).onclick = () => { if (asking) return; chat = { id: newId(), msgs: [] }; persist(); renderAll(); greet(true); };
  $('#lfTitle', el).onclick = bankSheet;
  renderAll();
  greet(!chat.msgs.length);
}

// The tab became visible: land on the newest message.
export function showChat() { if (el) { scrollDown(true); $('#msg', el).dispatchEvent(new Event('input')); } }

// Called when the record changes (new logs, facts, photos).
export function refreshChat() {
  if (!el) return;
  if (busy === null) status();
  if (!chat.msgs.length) renderSuggest();
}

/* ---------- rendering ---------- */
// One line under her name: what she is doing right now, or (when idle) how
// much she knows, which opens the knowledge bank.
let busy = null;
function knows() {
  const n = ctx.canon() ? bankSize(bank(ctx.canon())) : 0;
  return n ? `Knows ${n} thing${n === 1 ? '' : 's'} about ${ctx.me().doc}` : (isDipti() ? 'Your doctor, on your side' : "Dipti's doctor");
}
function status(t) {
  busy = t || null;
  const s = $('#lfStatus', el);
  s.textContent = busy || knows();
  s.className = busy ? 'busy' : 'idle';
}

function greeting() {
  const me = ctx.me();
  if (me.dipti) return `Hello Dipti, I'm ${DOCTOR.first}. I know your whole record, so you never have to repeat yourself. What would help most today?`;
  if (unknown()) return `Hello, I'm ${DOCTOR.first}, Dipti's doctor in this app. Who am I talking to?`;
  return `Hello ${me.name}, I'm ${DOCTOR.first}. I know Dipti's record. How can I help?`;
}

function greet(animate) {
  const g = $('[data-greet] .btext', el);
  if (!g) return;
  if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { g.textContent = greeting(); return; }
  // He says hello: the words type out while he talks.
  const words = greeting().split(' ');
  g.textContent = '';
  let i = 0;
  const tick = () => {
    if (!g.isConnected || i >= words.length) { head.done(); return; }
    g.textContent += (i ? ' ' : '') + words[i++]; head.speak();
    setTimeout(tick, 70);
  };
  setTimeout(tick, 250);
}

function avatar() { return '<div class="mini-lf" aria-hidden="true"><div></div></div>'; }
function mountMinis(scope) { scope.querySelectorAll('.mini-lf > div:empty').forEach(d => { createAvatar(d); d.classList.add('still'); }); }

function dayLine(ts, prev) {
  const d = new Date(ts), p = prev ? new Date(prev) : null;
  if (p && d - p < 3600000 && d.toDateString() === p.toDateString()) return '';
  const today = new Date().toDateString() === d.toDateString();
  return `<p class="when">${today ? 'Today' : esc(d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }))} ${esc(d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' }))}</p>`;
}

function list(items) { return `<ol class="blist">${items.map(t => `<li><span>${linkify(t)}</span></li>`).join('')}</ol>`; }

// The fuller picture: paragraphs, each led by a short label ("What is going on:").
function paras(text) {
  return String(text || '').split(/\n\s*\n|\n/).map(p => p.trim()).filter(Boolean).map(p => {
    const m = /^([^:.!?]{2,40}):\s+(.+)$/s.exec(p);
    return m && m[1].split(/\s+/).length <= 6 ? `<p class="dpara"><b>${esc(m[1])}.</b> ${linkify(m[2][0].toUpperCase() + m[2].slice(1))}</p>` : `<p class="dpara">${linkify(p)}</p>`;
  }).join('');
}

// The reply in short paragraphs (a blank line between them in the text).
// live: the last paragraph carries the typing caret.
function replyParas(text, live = false) {
  const ps = String(text || '').split(/\n\s*\n/).map(t => t.trim()).filter(Boolean);
  return ps.map((t, i) => `<p class="btext${live && i === ps.length - 1 ? ' stream' : ''}">${linkify(t)}</p>`).join('');
}

// One answer, written once: while it is being written it already sits in its
// final bubble (same tag, colour and paragraphs), and the sections under it
// fade in when it is done. Nothing is replaced by a different-looking copy.
function leffyBody(m) {
  if (m.pending) {
    if (!m.text) return '<div class="bubble typing"><span class="dots"><i></i><i></i><i></i></span></div>';
    const lv = m.level, hot = lv === 'emergency' || lv === 'urgent';
    return `<div class="bubble writing ${hot ? 'hot ' + lv : ''}">
      ${LEVEL[lv] ? `<span class="utag ${lv}">${LEVEL[lv]}</span>` : ''}
      <div class="breply">${replyParas(m.text, true)}</div>
    </div>`;
  }
  if (m.failed) return `<div class="bubble failed"><span class="btext">That didn't come through. Your words are kept.</span><button class="pill" data-retry="${esc(m.id)}">Try again</button></div>`;
  const a = m.answer || { reply: m.text };
  const lvl = a.urgency, pic = lvl === 'emergency' || lvl === 'urgent' ? null : pictureFor(ctx.canon(), m.ask);
  const c = contacts()[lvl];
  const hot = lvl === 'emergency' || lvl === 'urgent';
  return `${pic ? `<figure class="el-pic ${pic.kind}"><figcaption>${esc(pic.title)}</figcaption>${pic.html || `<svg role="img" aria-label="${esc(pic.title)}"></svg>`}</figure>` : ''}<div class="bubble ${hot ? 'hot ' + lvl : ''}${m.fresh ? ' fresh' : ''}">
      ${LEVEL[lvl] ? `<span class="utag ${lvl}">${LEVEL[lvl]}</span>` : ''}
      <div class="breply">${replyParas(a.reply)}</div>
      ${a.doNow?.length ? `<div class="bsec"><p class="bk">Do this</p>${list(a.doNow)}</div>` : ''}
      ${hot && c ? `<div class="bsec who"><p class="bk">${esc(c.title)}</p>${c.lines.map(l => `<p>${linkify(l)}</p>`).join('')}</div>` : ''}
      ${a.worthKnowing && !hot ? `<div class="bsec worth"><p class="bk">Also worth knowing</p><p>${linkify(a.worthKnowing)}</p></div>` : ''}
    </div>
    ${a.results?.length ? resultsCard(m) : ''}
    ${a.updates?.length ? updatesCard(m) : ''}
    ${m.answer && (a.detail || a.helps?.length || a.watchFor?.length || a.askTheDoctor?.length || a.evidence?.length || a.limits) ? `<div class="bmeta${m.fresh ? ' fresh' : ''}">
      ${a.detail || a.helps?.length || a.watchFor?.length ? '<button data-more="detail">More detail</button>' : ''}
      ${a.askTheDoctor?.length ? '<button data-more="doctor">Ask the doctor</button>' : ''}
      ${a.evidence?.length || a.limits ? '<button data-more="src">Sources</button>' : ''}
    </div><div class="bmore" hidden></div>` : ''}`;
}

// Ellie's proposed updates: nothing reaches the Sheet until a tap on Yes.
function updatesCard(m) {
  const done = m.updatesDone || {};
  return `<div class="rcard upd"><p class="bk">Update ${isDipti() ? 'your' : "Dipti's"} Sheet?</p>
    ${m.answer.updates.map((u, i) => done[i] ? `<p class="upd-done">${done[i] === 'yes' ? '✓ ' + esc(u.say.replace(/\?$/, '')) + ': saved' : 'Left as it was'}</p>`
      : `<div class="upd-row"><p>${esc(u.say)}</p><div class="row"><button class="btn" data-upd-no="${i}">Not now</button><button class="btn primary" data-upd-yes="${i}">Yes, update</button></div></div>`).join('')}
  </div>`;
}

async function answerUpdate(m, i, yes) {
  const u = m.answer.updates[i];
  (m.updatesDone ||= {})[i] = yes ? 'yes' : 'no';
  persist(); updateMsg(m);
  if (!yes) return;
  const r = await ctx.save(u.action, { ...u.payload, checked: true });
  ctx.toast(r.ok ? 'Saved to the Sheet' : 'Saved on this phone, will sync');
  ctx.reload?.();
}

function resultsCard(m) {
  const rows = m.answer.results;
  if (m.resultsSaved) return `<div class="rcard saved"><p>Saved ${m.resultsSaved} result${m.resultsSaved === 1 ? '' : 's'} to ${isDipti() ? 'your' : "Dipti's"} record ✓</p></div>`;
  const fresh = rows.filter(r => !r.duplicate).length;
  return `<div class="rcard">
    <p class="bk">From the photo</p>
    ${rows.map((r, i) => `<label class="rrow ${r.duplicate ? 'dup' : ''}"><input type="checkbox" data-r="${i}" ${r.duplicate ? 'disabled' : 'checked'}><span><b>${esc(r.test)}</b> ${esc(r.result)}${under(whatIs(r.test))}<small>${esc(fmtDate(r.date, { year: true }) || r.date)}${r.dateGuessed ? ' (no date on photo)' : ''}${r.lab ? ' · ' + esc(r.lab) : ''}${r.duplicate ? ' · already in the record' : ''}</small></span></label>`).join('')}
    ${fresh ? `<button class="btn primary" data-saveres>Save ${fresh} to ${isDipti() ? 'my' : "Dipti's"} record</button>` : ''}
    <p class="meta">Check them against the paper first. The photo itself is not kept.</p>
  </div>`;
}

function msgHtml(m, prev) {
  const when = dayLine(m.ts, prev?.ts);
  if (m.role === 'note') return `${when}<p class="sys">${esc(m.text)}</p>`;
  if (m.role === 'user') {
    return `${when}<div class="cm me" data-id="${esc(m.id)}">${m.thumb ? `<img class="mphoto" src="${m.thumb}" alt="Photo sent to ${DOCTOR.name}">` : m.photo ? '<p class="bubble">📷 Photo</p>' : ''}${m.text && !m.auto ? `<p class="bubble">${esc(m.text)}</p>` : ''}</div>`;
  }
  return `${when}<div class="cm bot" data-id="${esc(m.id)}">${avatar()}<div class="mcol">${leffyBody(m)}</div></div>`;
}

function renderAll() {
  const t = $('#thread', el);
  t.innerHTML = `<div class="cm bot" data-greet>${avatar()}<div class="mcol"><div class="bubble"><p class="btext">${esc(greeting())}</p></div></div></div>`
    + chat.msgs.map((m, i) => msgHtml(m, chat.msgs[i - 1])).join('');
  mountMinis(t);
  t.querySelectorAll('.cm.bot[data-id]').forEach(n => wireMsg(n));
  renderSuggest();
  scrollDown(true);
  refreshChat();
}

function updateMsg(m) {
  const n = $(`.cm[data-id="${m.id}"]`, el);
  if (!n) { renderAll(); return; }
  const col = n.querySelector('.mcol');
  col.innerHTML = leffyBody(m);
  wireMsg(n);
}

function appendMsg(m, quiet = false) {
  const t = $('#thread', el);
  t.insertAdjacentHTML('beforeend', msgHtml(m, chat.msgs[chat.msgs.indexOf(m) - 1]));
  mountMinis(t);
  const n = t.lastElementChild;
  if (n?.classList.contains('bot')) wireMsg(n);
  if (!quiet) scrollDown(true);
}

// Keep a reply in view while it is written: follow it down until it fills
// the screen, then hold its first line at the top so it reads from the start.
function follow(m) {
  const t = $('#thread', el), n = $(`.cm[data-id="${m.id}"]`, el);
  if (!t || !n) return;
  const top = n.getBoundingClientRect().top - t.getBoundingClientRect().top + t.scrollTop - 8;
  t.scrollTop = n.offsetHeight > t.clientHeight - 16 ? top : t.scrollHeight;
}
// After layout settles (the reply pills change the thread's height).
const followSoon = m => requestAnimationFrame(() => requestAnimationFrame(() => follow(m)));

function scrollDown(force) {
  const t = $('#thread', el);
  const near = t.scrollHeight - t.scrollTop - t.clientHeight < 160;
  if (force || near) requestAnimationFrame(() => t.scrollTo({ top: t.scrollHeight, behavior: force ? 'auto' : 'smooth' }));
}

function wireMsg(n) {
  const fig = n.querySelector('.el-pic svg'), msg = fig && chat.msgs.find(x => x.id === n.dataset.id);
  if (msg) drawPicture(fig, pictureFor(ctx.canon(), msg.ask));
  const m = chat.msgs.find(x => x.id === n.dataset.id);
  if (!m) return;
  n.querySelector('[data-retry]')?.addEventListener('click', () => retry(m));
  n.querySelectorAll('[data-upd-yes]').forEach(b => b.onclick = () => answerUpdate(m, +b.dataset.updYes, true));
  n.querySelectorAll('[data-upd-no]').forEach(b => b.onclick = () => answerUpdate(m, +b.dataset.updNo, false));
  n.querySelectorAll('[data-more]').forEach(b => b.onclick = () => {
    const box = n.querySelector('.bmore'), kind = b.dataset.more, open = b.getAttribute('aria-expanded') === 'true';
    n.querySelectorAll('[data-more]').forEach(x => x.setAttribute('aria-expanded', 'false'));
    if (open) { box.hidden = true; return; }
    b.setAttribute('aria-expanded', 'true');
    box.innerHTML = moreHtml(m.answer, kind); box.hidden = false;
    box.querySelector('[data-addq]')?.addEventListener('click', ev => addQuestions(m.answer.askTheDoctor, ev.target));
    // Bring what opened into view: a long panel starts at its buttons.
    const t = $('#thread', el);
    requestAnimationFrame(() => {
      const top = b.closest('.bmeta').getBoundingClientRect().top - t.getBoundingClientRect().top + t.scrollTop - 8;
      const fit = t.scrollHeight - t.clientHeight;
      t.scrollTo({ top: Math.min(fit, box.offsetHeight + 60 > t.clientHeight ? top : Math.max(t.scrollTop, top + box.offsetHeight + 60 - t.clientHeight)), behavior: 'smooth' });
    });
  });
  const save = n.querySelector('[data-saveres]');
  if (save) save.onclick = () => saveResults(m, n);
}

function moreHtml(a, kind) {
  // The fuller picture, what she can do herself, then the signs to act on.
  if (kind === 'detail') return `${a.detail ? `<p class="bk">The fuller picture</p>${paras(a.detail)}` : ''}${a.helps?.length ? `<p class="bk">What helps</p>${list(a.helps)}` : ''}${a.watchFor?.length ? `<p class="bk">Watch for</p>${list(a.watchFor)}` : ''}`;
  if (kind === 'doctor') return `<p class="bk">Ask the doctor</p>${list(a.askTheDoctor)}<button class="pill" data-addq>Add to ${isDipti() ? 'my' : "Dipti's"} questions</button>`;
  return `<p class="bk">Where this comes from</p>
    ${a.evidence?.length ? `<ul class="srcs">${a.evidence.map(e => `<li>${esc(e.point)}${e.url ? ` <a href="${esc(e.url)}" target="_blank" rel="noopener"><span>${esc(String(e.title || 'source').split(/[-|:]/)[0].trim().slice(0, 48))}</span>${e.host ? ` <small>${esc(e.host)}</small>` : ''}</a>` : e.ref && e.ref !== 'general' ? ` <small>${esc(e.title || e.ref)}</small>` : ' <small>general medical knowledge</small>'}${e.grade ? ` <small>${e.url ? 'Grade' : '· grade'} ${esc(e.grade)}</small>` : ''}</li>`).join('')}</ul>` : ''}
    ${a.usedFromRecord?.length ? `<p class="meta">From your record: ${esc(a.usedFromRecord.join(' · '))}</p>` : ''}
    ${a.limits ? `<p class="meta">${esc(a.limits)}</p>` : ''}`;
}

/* ---------- suggestions ---------- */
// Openers from her priorities and her latest check-in, in her own voice.
function starters() {
  const canon = ctx.canon() || {};
  const mine = isDipti(), out = [];
  const pr = priorities(canon).filter(p => p.status !== 'done');
  // These three answer with a picture from her own days.
  out.push(mine ? 'Why am I tired?' : 'Why is Dipti tired?', mine ? 'Is my tooth better?' : 'Is her tooth better?', 'What changed?');
  if (pr[0]) out.push(`What's my next step for ${mine ? 'my' : "Dipti's"} ${pr[0].title.toLowerCase()}?`.replace(/my (my|her) /i, 'my '));
  // Ellie looks across the web for what has changed for her medicines and priorities.
  out.push(mine ? 'Anything new I should know?' : 'Anything new Dipti should know?');
  out.push(mine ? 'What should I ask at my next appointment?' : 'What should Dipti ask her doctors?');
  if (pr[1]) out.push(`Tell me about ${mine ? 'my' : "Dipti's"} ${pr[1].title.toLowerCase()}`);
  return out.slice(0, 4);
}

function renderSuggest() {
  const box = $('#suggest', el);
  if (asking || recording) { box.innerHTML = ''; return; }
  const last = [...chat.msgs].reverse().find(m => m.role !== 'note');
  if (!last && unknown()) {
    // The doctor asks who she is talking to: one tap for anyone on the family list.
    const names = ctx.people().filter(p => !p.patient).map(p => p.name);
    box.innerHTML = names.map(n => `<button type="button" class="spill" data-me="${esc(n)}">I'm ${esc(n)}</button>`).join('')
      + `<button type="button" class="spill" data-me="">${names.length ? 'Someone else' : 'Say who I am'}</button>`;
    box.querySelectorAll('[data-me]').forEach(b => b.onclick = () => (b.dataset.me ? ctx.choose(b.dataset.me) : ctx.setSomeone()));
    return;
  }
  let pills;
  if (!last) pills = starters();
  else if (isBot(last) && last.answer) pills = (last.answer.replies?.length ? last.answer.replies : ['Tell me more', 'What should I do next?']).slice(0, 3);
  else pills = [];
  box.innerHTML = pills.map(p => `<button type="button" class="spill" data-pill>${esc(p)}</button>`).join('')
    + (!last ? `<button type="button" class="spill photo" data-photo>${ICON.cam}<span>Read a test result</span></button>` : '');
  // One row that scrolls sideways; a soft edge shows when there is more.
  const edge = () => box.classList.toggle('more', box.scrollLeft + box.clientWidth < box.scrollWidth - 4);
  box.scrollLeft = 0; box.onscroll = edge; requestAnimationFrame(edge);
  const unsaved = last && isBot(last) && last.answer?.results?.some(r => !r.duplicate) && !last.resultsSaved ? last : null;
  box.querySelectorAll('[data-pill]').forEach(b => b.onclick = () => {
    navigator.vibrate?.(8);
    // "Yes, save them" after a photo means the Save button, not a new message.
    if (unsaved && /^(yes|ok|okay|sure)\b.*\bsave|^save\b/i.test(b.textContent)) { const n = $(`.cm[data-id="${unsaved.id}"]`, el); if (n) return saveResults(unsaved, n); }
    send(b.textContent);
  });
  box.querySelector('[data-photo]')?.addEventListener('click', () => photo());
}

/* ---------- composer ---------- */
function wireComposer() {
  const ta = $('#msg', el), form = $('#composer', el);
  const sync = () => {
    ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 132) + 'px';
    const has = ta.value.trim().length > 0;
    $('#sendBtn', el).hidden = !has; $('#micBtn', el).hidden = has;
    flag(ta.value);
    try { localStorage.setItem('dipti.chatDraft', ta.value); } catch { /* private mode */ }
  };
  ta.value = localStorage.getItem('dipti.chatDraft') || '';
  ta.addEventListener('input', sync);
  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer: fine)').matches) { e.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener('submit', e => { e.preventDefault(); const t = ta.value.trim(); if (t) send(t); });
  $('#micBtn', el).onclick = () => recording ? stopRec(true) : startRec();
  $('#recCancel', el).onclick = () => stopRec(false);
  $('#camBtn', el).onclick = () => photo();
  sync();
}

function flag(text, keep) {
  const f = $('#chatFlag', el);
  const { level, reasons } = triage(text);
  if (level === 'routine') { if (!keep) f.hidden = true; return level; }
  const c = contacts()[level];
  f.className = 'flag ' + level;
  f.innerHTML = `<b>${esc(c.title)}.</b> ${esc(reasons[0] || '')}${level === 'emergency' ? '. ' + linkify(c.lines[0]) : ''}`;
  f.hidden = false;
  return level;
}

async function startRec() {
  if (!canRecord()) {
    // Browser recogniser fallback: fills the box as you speak.
    const ta = $('#msg', el), base = ta.value ? ta.value.trim() + ' ' : '';
    const stop = ctx.listen(t => { ta.value = base + t; ta.dispatchEvent(new Event('input')); }, on => { head.set(on === true ? 'listening' : 'idle'); $('#micBtn', el).setAttribute('aria-pressed', String(on === true)); if (on === false) recording = null; });
    if (stop) recording = { stop };
    return;
  }
  let h;
  const bars = [...el.querySelectorAll('#wave i')];
  try {
    h = await startRecording({
      onLevel: v => bars.forEach((b, i) => { b.style.transform = `scaleY(${Math.max(.15, Math.min(1, v * (0.6 + ((i * 37) % 7) / 10)))})`; }),
      onAutoStop: () => stopRec(true),
    });
  } catch (e) {
    ctx.toast(e?.name === 'NotAllowedError' ? 'Microphone blocked. Allow it in settings, or type.' : 'Could not start the microphone. Type instead.', 4000);
    return;
  }
  recording = h;
  navigator.vibrate?.(15);
  el.classList.add('recording');
  $('#recbar', el).hidden = false; $('#msg', el).hidden = true;
  $('#micBtn', el).innerHTML = ICON.stop; $('#micBtn', el).setAttribute('aria-label', 'Stop and write it down');
  $('#suggest', el).innerHTML = '';
  head.set('listening'); status('Listening');
  const timer = setInterval(() => { if (recording === h) $('#recTime', el).textContent = fmtTime(h.elapsed()); else clearInterval(timer); }, 250);
}

async function stopRec(keep) {
  const h = recording; recording = null;
  if (!h) return;
  if (h.stop && !h.elapsed) { h.stop(); return; } // browser recogniser
  el.classList.remove('recording');
  $('#recbar', el).hidden = true; $('#msg', el).hidden = false; $('#recTime', el).textContent = '0:00';
  const mic = $('#micBtn', el); mic.innerHTML = ICON.mic; mic.setAttribute('aria-label', `Talk to ${DOCTOR.name}`);
  if (!keep) { h.stop(); head.set('idle'); status(); renderSuggest(); return; }
  head.set('thinking'); status('Writing down what you said');
  mic.disabled = true;
  try {
    const blob = await h.stop();
    if (h.silent()) ctx.toast("I didn't hear anything. Try again, closer to the phone.", 3500);
    else {
      const text = await transcribeBlob(blob);
      if (text) { const ta = $('#msg', el); ta.value = (ta.value ? ta.value.trim() + ' ' : '') + text; ta.dispatchEvent(new Event('input')); }
      else ctx.toast("Didn't catch that. Try again.");
    }
  } catch { ctx.toast("Couldn't turn that into words. Try again, or type.", 3500); }
  mic.disabled = false;
  head.set('idle'); status(); renderSuggest();
}

/* ---------- sending ---------- */
export function sendToChat(text) { if (text) send(text); }

async function send(text, image = null) {
  if (asking) { ctx.toast(`${DOCTOR.name} is still answering`); return; }
  const ta = $('#msg', el);
  ta.value = ''; ta.dispatchEvent(new Event('input'));
  const user = { id: newId(), role: 'user', text, ts: Date.now(), ...(image ? { thumb: image.thumb, photo: true, auto: !image.typed } : {}) };
  chat.msgs.push(user); appendMsg(user);
  const level = flag(text, false);
  const m = { id: newId(), role: 'doctor', text: '', ts: Date.now(), pending: true, rid: newId(), ask: text, level };
  if (image) images.set(m, image);
  chat.msgs.push(m); appendMsg(m); persist();
  await ask(m, image, level);
}

async function ask(m, image, level) {
  asking = true; renderSuggest();
  head.set('thinking'); status(image ? 'Looking at the photo' : 'Thinking');
  try { localStorage.setItem('dipti.pendingAsk', JSON.stringify({ rid: m.rid, id: m.id, ts: Date.now() })); } catch { /* private mode */ }
  keepAwake(true);
  const thread = chat.msgs.filter(x => x !== m && (x.role === 'user' || (isBot(x) && x.answer))).slice(-13, -1)
    .map(x => ({ role: x.role, text: x.role === 'user' ? (x.photo ? '[photo] ' : '') + x.text : x.answer.reply }));
  let res = null;
  const body = { message: m.ask, thread, rid: m.rid, threadId: chat.id, by: ctx.who(), ...(image ? { image: { data: image.data, type: image.type } } : {}) };
  const onDelta = d => { m.text += d; const r = $(`.cm[data-id="${m.id}"] .breply`, el); if (r) r.innerHTML = replyParas(m.text, true); else updateMsg(m); head.speak(); status('Typing'); follow(m); };
  // A draft the server withdrew (a later search replaced it): back to thinking.
  const onReset = () => { m.text = ''; updateMsg(m); head.set('thinking'); };
  const onLearned = ev => {
    if (!ev.facts?.length) return;
    const note = { id: newId(), role: 'note', ts: Date.now(), text: `${DOCTOR.first} will remember: ${ev.facts.map(f => f.fact).join(' · ')}` };
    chat.msgs.push(note); appendMsg(note, true); persist();
    ctx.reload?.();
  };
  try {
    res = await streamAsk(body, t => status(t), onDelta, onLearned, onReset);
  } catch (e) {
    if (e.status === 401) { asking = false; keepAwake(false); return; }
    if (/^HTTP 5/.test(e.message) && !m.text) { status('Trying again'); try { res = await streamAsk(body, t => status(t), onDelta, onLearned, onReset); } catch { /* recover below */ } }
    if (!res) { status('Getting your answer'); res = await recoverAnswer(m.rid); }
  }
  keepAwake(false);
  asking = false;
  try { localStorage.removeItem('dipti.pendingAsk'); } catch { /* private mode */ }
  if (res) finish(m, res);
  else {
    m.pending = false; m.failed = true; updateMsg(m); persist(); followSoon(m);
    head.set('idle'); status();
    if (level === 'emergency') ctx.toast('No connection. If this is happening now: call 112 (India) or 999 (UK).', 6000);
    renderSuggest();
  }
}

function finish(m, res) {
  m.pending = false; m.failed = false; m.answer = res.answer; m.text = res.answer.reply; m.saved = res.saved;
  // The reply stays exactly where it was; only the sections under it fade in.
  m.fresh = true; updateMsg(m); delete m.fresh; persist();
  if (head.state !== 'speaking') head.done(); else setTimeout(() => head.done(), 500);
  status(res.source?.kind === 'rules' ? 'Offline answer' : res.saved ? 'Saved to the record' : null);
  setTimeout(() => { if (!asking && !recording) status(); }, 3000);
  // The reply now carries the verdict and who to call, right where it is read.
  $('#chatFlag', el).hidden = true;
  renderSuggest();
  followSoon(m);
  if (res.saved) ctx.reload?.();
}

function retry(m) {
  if (asking) return;
  m.failed = false; m.pending = true; m.text = ''; m.rid = newId();
  updateMsg(m); scrollDown(true); ask(m, images.get(m) || null, triage(m.ask).level);
}

async function streamAsk(body, onStage, onDelta, onLearned, onReset = () => {}) {
  const r = await fetch('/api/ask', {
    method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(310000),
  });
  if (r.status === 401) { ctx.showLogin(); throw Object.assign(new Error('login required'), { status: 401 }); }
  if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
  const reader = r.body.getReader(), dec = new TextDecoder();
  let buf = '', answer = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line) continue;
      let ev; try { ev = JSON.parse(line); } catch { continue; }
      if (ev.type === 'stage') onStage(ev.text);
      else if (ev.type === 'delta') onDelta(ev.text);
      else if (ev.type === 'reset') onReset();
      else if (ev.type === 'answer') answer = ev;
      else if (ev.type === 'learned') onLearned(ev);
      else if (ev.type === 'error') throw new Error(ev.error);
    }
  }
  if (answer) return answer;
  throw new Error('connection closed before the answer');
}

async function recoverAnswer(rid, tries = 8) {
  for (let i = 0; i < tries; i++) {
    await sleep(i === 0 ? 2000 : 8000);
    try {
      const r = await fetch('/api/answer?rid=' + encodeURIComponent(rid), { credentials: 'same-origin', signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.json();
    } catch { /* keep trying */ }
  }
  return null;
}

// Back on the app after switching away: collect a reply that finished meanwhile.
export async function checkPending() {
  let p; try { p = JSON.parse(localStorage.getItem('dipti.pendingAsk') || 'null'); } catch { p = null; }
  if (!p || asking || Date.now() - p.ts > 15 * 60000) return;
  const m = chat.msgs.find(x => x.id === p.id);
  const res = await recoverAnswer(p.rid, 2);
  if (asking || !m) return;
  try { localStorage.removeItem('dipti.pendingAsk'); } catch { /* private mode */ }
  if (res) finish(m, res);
  else if (m.pending) { m.pending = false; m.failed = true; updateMsg(m); persist(); head.set('idle'); renderSuggest(); }
}

let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener?.('release', () => { wakeLock = null; }); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { wakeLock = null; }
}

/* ---------- photo ---------- */
export function photoToChat() { photo(); }
async function photo() {
  if (asking) { ctx.toast(`${DOCTOR.name} is still answering`); return; }
  const file = await pickPhoto();
  if (!file) return;
  let img;
  try { img = await shrink(file); } catch { ctx.toast("Couldn't open that photo. Try another."); return; }
  const typed = $('#msg', el).value.trim();
  img.typed = Boolean(typed);
  send(typed || `Here's a photo of ${isDipti() ? 'my' : "Dipti's"} test result. What does it show?`, img);
}

async function saveResults(m, n) {
  const picks = [...n.querySelectorAll('[data-r]')].filter(c => c.checked && !c.disabled).map(c => m.answer.results[+c.dataset.r]);
  if (!picks.length) { ctx.toast('Tick the results to save'); return; }
  const btn = n.querySelector('[data-saveres]'); btn.disabled = true; btn.textContent = 'Saving';
  let ok = 0;
  for (const r of picks) {
    const out = await ctx.save('testResult', { date: r.date, test: r.test, result: r.result, lab: r.lab, notes: r.notes });
    if (out.ok) ok++;
  }
  m.resultsSaved = picks.length; persist(); updateMsg(m);
  ctx.toast(ok === picks.length ? 'Saved to the record' : 'Saved on this phone, will sync');
  ctx.reload?.();
}

async function addQuestions(qs, btn) {
  btn.disabled = true; btn.textContent = 'Adding';
  const fresh = newQuestions(ctx.canon(), qs);
  if (!fresh.length) { btn.textContent = 'Already on your list ✓'; return; }
  let ok = true;
  for (const q of fresh) ok = (await ctx.save('question', { question: q, askWhom: 'Any doctor', priority: '2' })).ok && ok;
  btn.textContent = ok ? 'Added to the record ✓' : 'Will save when online';
  ctx.reload?.();
}

/* ---------- what the doctor knows ---------- */
function bankSheet() {
  ctx.openSheet('<div class="bank"></div>', (sheet, close) => {
    const draw = () => {
      const canon = ctx.canon();
      const b = canon ? bank(canon) : null;
      const groups = b ? bankItems(b) : [];
      sheet.querySelector('.bank').innerHTML = `
        <div class="bank-top"><div class="bank-lf" aria-hidden="true"></div><div><p class="kicker">What ${DOCTOR.name} knows</p>
        <h3 class="sheet-title">${groups.length ? `${bankSize(b)} things about ${ctx.me().doc}` : 'Nothing logged yet'}</h3></div></div>
        <p class="soft">Built from every log, check-in, photo and chat since ${b?.since ? esc(fmtDate(b.since, { year: true })) : 'the start'}. It gets sharper with each one.</p>
        <div class="bank-list">${groups.map(g => `<section><p class="kicker">${esc(g.title)}${g.learned ? ' <small>learned in chats</small>' : ''}</p><ul>${g.items.map(i => `<li>${g.learned ? `<span>${esc(i)}</span><button class="forget" data-forget="${esc(i)}" data-topic="${esc(g.topic)}" aria-label="Forget this">Forget</button>` : esc(i)}</li>`).join('')}</ul></section>`).join('')}</div>
        <button class="btn primary" data-done>Done</button>`;
      createAvatar(sheet.querySelector('.bank-lf'));
      sheet.querySelector('[data-done]').onclick = close;
      sheet.querySelectorAll('[data-forget]').forEach(btn => btn.onclick = async () => {
        const n = forgetNote(btn.dataset.forget, btn.dataset.topic);
        const canon = ctx.canon();
        (canon.notes || (canon.notes = [])).push({ tsUTC: new Date().toISOString(), by: ctx.who(), ...n });
        draw(); refreshChat();
        const r = await ctx.save('note', n);
        ctx.toast(r.ok ? `${DOCTOR.first} has forgotten that` : 'Saved on this device, will sync');
      });
    };
    draw();
  });
}
