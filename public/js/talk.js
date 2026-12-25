// Talk to me (mock r1, approved 17 Dec 2026): she taps the big button and
// speaks freely, in any language; the note is transcribed on the server,
// sorted into "What I heard" (api/hear.js), and nothing is saved until she
// taps "Looks right, save it". Red-flag rules run on her words first.
// Her words are kept on the phone until they are saved, so they are never lost.
import { mountOrb } from './orb.js';
import { canRecord, startRecording, transcribeBlob } from './recorder.js';
import { dotNumber, dotRow } from './dots.js';
import { clueForNote } from './clues-model.js';
import { localDay } from './dipti-model.js';
import { CONTACTS_SELF, CONTACTS } from './triage.js';
import { pager } from './pager.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEEP = 'dipti.talk.pending';
const keep = v => { try { v ? localStorage.setItem(KEEP, JSON.stringify(v)) : localStorage.removeItem(KEEP); } catch { /* private mode */ } };
export const pending = () => { try { return JSON.parse(localStorage.getItem(KEEP) || 'null'); } catch { return null; } };

const CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const SMALL_TICK = '✓ ';
const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9"/></svg>';
const top = chip => `<div class="talk-top"><button class="bd-round" data-x aria-label="Close">${CLOSE}</button>${chip}</div>`;

let ctx, layer;
const fmt = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function open(html, mount) {
  layer?.remove();
  layer = document.createElement('div');
  layer.className = 'talk sm';
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.innerHTML = html;
  document.body.appendChild(layer);
  document.body.classList.add('talking');
  mount?.(layer);
  return layer;
}
function close() { layer?.remove(); layer = null; document.body.classList.remove('talking'); }

// Entry point: speak, or type when she chooses (or the phone cannot record).
export async function openTalk(context, { typed = false } = {}) {
  ctx = context;
  const was = pending();
  if (was?.text) return heardFlow(was.text, was.heard);
  if (typed || !canRecord()) return typeFlow();
  listenFlow();
}

function listenFlow() {
  let rec = null, timer = 0, last = 0;
  open(`<div class="talk-in">
      ${top('<span class="bd-chip"><i></i><span data-state>Getting ready</span></span>')}
      <div class="listen-head"><div><p class="bd-kick">Talk to me</p><p class="bd-t19">Take your time.</p></div><span data-t>${dotNumber('0:00', { d: 4, gap: 1.8, space: 6 })}</span></div>
      <div class="talk-orb"><div class="vs-voice-orb" data-manual><button class="vs-voice-orb-orb" type="button" data-done aria-label="I'm done"><canvas class="vs-voice-orb-canvas" aria-hidden="true"></canvas><span class="vs-voice-orb-fallback"></span><span class="orbin">Done</span></button></div></div>
      <p class="listen-say">Tell me about today, however it comes out: how you feel, what hurts, what you did, what is on your mind.</p>
      <p class="bd-p13 listen-hint">Any language is fine. Nothing is saved until you check it.</p>
      <div class="talk-foot"><button class="bd-btn" data-pause>Pause</button><button class="bd-btn" data-type>Type</button><button class="bd-btn ink" data-done>I'm done</button></div>
    </div>`, l => {
    const orb = mountOrb(l.querySelector('.vs-voice-orb'));
    orb?.setState?.('listening');
    const stop = () => { orb?.destroy?.(); clearInterval(timer); rec?.stop?.(); };
    l.querySelector('[data-x]').onclick = () => { stop(); close(); };
    l.querySelector('[data-type]').onclick = () => { stop(); typeFlow(); };
    l.querySelector('[data-pause]').onclick = () => {
      if (!rec) return;
      const p = rec.paused();
      p ? rec.resume() : rec.pause();
      l.querySelector('[data-pause]').textContent = p ? 'Pause' : 'Carry on';
      l.querySelector('[data-state]').textContent = p ? 'Listening' : 'Paused';
    };
    const done = async () => {
      if (!rec) return;
      clearInterval(timer);
      const r = rec; rec = null; orb?.destroy?.();
      const blob = await r.stop();
      if (r.silent()) { ctx.toast("I couldn't hear anything. Try again a little closer, or type it."); return listenFlow(); }
      sendFlow(blob);
    };
    l.querySelectorAll('[data-done]').forEach(b => { b.onclick = done; });
    startRecording({
      maxMs: 300000,
      onLevel: v => { const now = performance.now(); if (now - last > 90) { last = now; orb?.setLevel?.(Math.min(1, v * 1.4)); } },
      onAutoStop: done,
    }).then(r => {
      rec = r;
      l.querySelector('[data-state]').textContent = 'Listening';
      timer = setInterval(() => { if (rec) l.querySelector('[data-t]').innerHTML = dotNumber(fmt(rec.elapsed()), { d: 4, gap: 1.8, space: 6 }); }, 500);
    }).catch(() => { ctx.toast('The microphone is not available. You can type instead.', 4000); typeFlow(); });
  });
}

// Turn a recording into words. If it does not come through, the recording
// is kept here so "Try again" sends the same words again: nothing she said
// is lost to a slow connection.
async function sendFlow(blob, tries = 0) {
  working('Writing down what you said');
  try {
    const text = await transcribeBlob(blob);
    if (!text.trim()) throw new Error('nothing came back');
    keep({ text });
    heardFlow(text);
  } catch (e) {
    const why = e?.status === 504 || /timeout|abort/i.test(String(e?.message)) ? 'It took too long.' : e?.status === 401 ? 'You need to sign in again.' : '';
    open(`<div class="talk-in">
        ${top('<span class="bd-chip">Nothing is saved yet</span>')}
        <div class="talk-retry">
        <p class="bd-kick">Your recording is safe</p>
        <p class="bd-t19">That didn't come through.</p>
        <p class="bd-p13">${esc(why || 'The connection may have dropped.')} Try again and I'll send the same recording.</p>
        </div>
        <div class="talk-foot"><button class="bd-btn" data-type>Type instead</button><button class="bd-btn ink grow" data-again>Try again</button></div>
      </div>`, l => {
      l.querySelector('[data-x]').onclick = close;
      l.querySelector('[data-again]').onclick = () => sendFlow(blob, tries + 1);
      l.querySelector('[data-type]').onclick = () => typeFlow();
    });
    console.error(JSON.stringify({ transcribe: 'failed', status: e?.status || 0, message: String(e?.message || '').slice(0, 160), tries }));
  }
}

function typeFlow(text = '') {
  open(`<div class="talk-in">
      ${top('<span class="bd-chip">Nothing is saved yet</span>')}
      <div class="listen-head"><div><p class="bd-kick">Write it down</p><p class="bd-t19">However it comes out.</p></div></div>
      <textarea class="talk-ta" maxlength="6000" aria-label="What happened today" placeholder="How you feel, what you did, what hurts, what is on your mind…">${esc(text)}</textarea>
      <div class="talk-foot"><button class="bd-btn ink grow" data-show>Show me what you heard</button></div>
    </div>`, l => {
    const ta = l.querySelector('textarea');
    ta.focus();
    ta.oninput = () => keep(ta.value.trim() ? { text: ta.value } : null);
    l.querySelector('[data-x]').onclick = close;
    l.querySelector('[data-show]').onclick = () => { const t = ta.value.trim(); if (!t) return ctx.toast('Write a few words first'); keep({ text: t }); heardFlow(t); };
  });
}

function working(msg) {
  open(`<div class="talk-in center"><div class="pulse" aria-hidden="true">${dotRow(3, 3)}</div><p class="bd-kick" role="status">${esc(msg)}</p></div>`);
}

async function heardFlow(text, ready) {
  let h = ready;
  if (!h) {
    working('Sorting out what I heard');
    try { h = await ctx.hear(text); }
    catch { h = { reflection: 'Thank you for telling me. Here is what I heard.', feelings: [], symptoms: [], tablets: [], doing: [], worries: [], signals: {}, triage: { level: 'routine', reasons: [] }, offline: true }; }
    keep({ text, heard: h });
  }
  render(text, h);
}

function render(text, h) {
  const canon = ctx.canon() || {};
  const off = new Set();
  let added = false;
  const you = ctx.me().dipti;
  const level = h.triage?.level || 'routine';
  const flag = level === 'urgent' || level === 'emergency' ? (you ? CONTACTS_SELF : CONTACTS)[level] : null;
  const clue = clueForNote(canon, h);
  const cell = (k, body) => `<div class="hcell">${k ? `<p class="bd-kick">${esc(k)}</p>` : ''}${body}</div>`;
  const chip = (id, inner) => `<button class="bd-chip hchip" data-i="${esc(id)}">${inner}</button>`;
  const right = s => s.score != null ? `<b>${s.score}</b> /10` : esc([s.detail, s.said ? `"${s.said}"` : ''].filter(Boolean).join(' · '));
  const row = (s, i) => `<button class="hrr" data-i="s${i}"><span>${esc(s.label)}</span><small>${right(s)}</small></button>`;
  const whom = w => (w.askWhom ? `for your ${w.askWhom.replace(/^(your|her)\s+/i, '')}` : 'for your next appointment');
  const cells = [
    h.feelings.length && cell('Feeling', `<div class="hchips">${h.feelings.map((f, i) => chip('f' + i, esc(f))).join('')}</div>`),
    // Two symptoms to a cell, so each cell fits a page on the smallest phone.
    ...Array.from({ length: Math.ceil(h.symptoms.length / 2) }, (_, k) => cell(k ? '' : 'Body', h.symptoms.slice(k * 2, k * 2 + 2).map((s, j) => row(s, k * 2 + j)).join(''))),
    (h.tablets.length || h.worries.length) && cell(h.tablets.length && h.worries.length ? 'Tablets and worries' : h.tablets.length ? 'Tablets' : 'On your mind', `<div class="hchips">${[
      ...h.tablets.map((t, i) => chip('t' + i, `${t.taken ? SMALL_TICK : ''}${esc(t.name)}${t.time ? ` <small>${esc(t.time)}</small>` : ''}${t.taken ? '' : ' <small>missed</small>'}`)),
      ...h.worries.map((w, i) => chip('w' + i, `${esc(w.text)} <small>${esc(whom(w))}</small>`)),
    ].join('')}</div>`),
  ].filter(Boolean);
  const empty = !cells.length;
  const said = String(h.reflection || '');
  const first = (said.match(/^.+?[.!?](\s|$)/) || [said])[0].trim();
  open(`<div class="talk-in heard">
      ${top('<span class="bd-chip">Tap to leave out</span>')}
      <h1 class="bd-h1 heard-h${first.length > 44 ? ' long' : ''}">${esc(first)}</h1>
      ${flag ? `<div class="hflag" role="alert"><b>${esc(flag.title)}</b>${flag.lines.map(x => `<p>${esc(x)}</p>`).join('')}</div>` : ''}
      <div class="hstack"></div>
      ${clue ? `<div class="bd-card bd-grain hclue"><p class="bd-kick">Adds to a clue</p><p class="bd-t17">${esc(clueLine(h, clue))}</p>
        <div class="hgauge">${dotRow(clue.dots)}<em>${clue.count === 1 ? 'the first sign to fit this' : `${clue.count} signs in two weeks`}</em></div>
        ${clue.ask ? `<button class="bd-btn white" data-addq>Add to my next appointment ${ARROW}</button>` : ''}</div>` : ''}
      <div class="talk-foot"><button class="bd-btn" data-words>Your words</button><button class="bd-btn ink grow" data-save>Looks right, save it</button></div>
    </div>`, l => {
    // Long notes page (Back, Next) instead of scrolling; choices are kept.
    pager(l.querySelector('.hstack'), (empty ? ['<p class="bd-p13 hnone">I didn\'t catch anything to sort. Your words will still be saved as a note.</p>'] : cells).map(html => ({ html })), {
      label: 'What I heard',
      onRender: body => body.querySelectorAll('[data-i]').forEach(b => {
        b.classList.toggle('out', off.has(b.dataset.i));
        b.setAttribute('aria-pressed', off.has(b.dataset.i));
        b.onclick = () => { const id = b.dataset.i; off.has(id) ? off.delete(id) : off.add(id); b.classList.toggle('out', off.has(id)); b.setAttribute('aria-pressed', off.has(id)); };
      }),
    });
    l.querySelector('[data-addq]')?.addEventListener('click', async e => {
      const b = e.currentTarget; if (added) return; added = true; b.disabled = true;
      await ctx.save('question', { question: clue.ask, askWhom: '', priority: '2' });
      b.textContent = 'Added to your questions ✓';
    });
    l.querySelector('[data-x]').onclick = () => { close(); ctx.toast('Kept on this phone. Tap Talk to me to finish it.'); };
    l.querySelector('[data-words]').onclick = () => typeFlow(text);
    l.querySelector('[data-save]').onclick = async e => {
      e.currentTarget.disabled = true;
      await save(text, h, off);
    };
  });
}

// "Dizzy on standing and headache fit your sodium clue."
export function clueLine(h, clue) {
  const NOUN = { SYM_DIZZY: 'Dizziness', SYM_HEADACHE: 'Headache', SYM_DROWSY: 'Sleepiness', SYM_RESTLESS: 'Restless legs', SYM_HAIRPULL: 'Hair pulling' };
  const names = h.symptoms.filter(s => (clue.fits || []).includes(s.key)).map(s => NOUN[s.key] || s.label).filter(Boolean).slice(0, 2).map((s, i) => (i ? s.charAt(0).toLowerCase() + s.slice(1) : s));
  const what = names.length ? names.join(' and ') : 'What you said today';
  return `${what} ${names.length > 1 ? 'fit' : 'fits'} your ${clue.word} clue.`;
}

async function save(text, h, off) {
  const keepIf = (p, arr) => arr.filter((_, i) => !off.has(p + i));
  const data = {
    day: localDay(Date.now()),
    feelings: keepIf('f', h.feelings), symptoms: keepIf('s', h.symptoms), tablets: keepIf('t', h.tablets),
    doing: h.doing, worries: keepIf('w', h.worries), signals: h.signals || {}, level: h.triage?.level || 'routine',
  };
  const r = await ctx.addNote('voice', `VOICE: ${text}\nDATA: ${JSON.stringify(data)}`);
  for (const w of data.worries) await ctx.save('question', { question: w.text, askWhom: w.askWhom || 'her doctor', priority: '3' });
  keep(null);
  close();
  ctx.toast(r?.queued ? 'Saved on this phone. It will sync when it can.' : 'Saved to your record ✓');
  ctx.refresh();
}
