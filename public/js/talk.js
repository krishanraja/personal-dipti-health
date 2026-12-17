// Talk to me (mock r1, approved 17 Dec 2026): she taps the big button and
// speaks freely, in any language; the note is transcribed on the server,
// sorted into "What I heard" (api/hear.js), and nothing is saved until she
// taps "Looks right, save it". Red-flag rules run on her words first.
// Her words are kept on the phone until they are saved, so they are never lost.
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

const TICK = '<svg viewBox="0 0 26 26" aria-hidden="true"><path d="M6 13.5l4.5 4.5L20 8"/></svg>';
const PAUSE = '<svg viewBox="0 0 18 18" aria-hidden="true"><rect x="4" y="3" width="3.5" height="12" rx="1"/><rect x="10.5" y="3" width="3.5" height="12" rx="1"/></svg>';
const PLAY = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M5 3l10 6-10 6z"/></svg>';
const CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const SMALL_TICK = '<span class="tk"><svg viewBox="0 0 8 8" aria-hidden="true"><path d="M1.5 4.2l1.7 1.6L6.6 2"/></svg></span>';
const COLS = 28, ROWS = 9;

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
  let rec = null, timer = 0, levels = Array(COLS).fill(0), last = 0;
  open(`<div class="orb" aria-hidden="true"></div>
    <div class="talk-in">
      <div class="talk-top"><button class="icon-btn" data-x aria-label="Close">${CLOSE}</button><span></span></div>
      <div class="listen-row"><p class="kick ink" data-state>Getting the microphone ready</p><span data-t>${dotNumber('0:00', { d: 4, gap: 1.8, space: 5 })}</span></div>
      <div class="eq" aria-hidden="true">${Array.from({ length: COLS }, () => `<span>${'<b></b>'.repeat(ROWS)}</span>`).join('')}</div>
      <p class="listen-say">Tell me about today, however it comes out.</p>
      <p class="listen-hint">Take your time. Any language is fine.<br>I'll show you what I heard before anything is saved.</p>
      <div class="ctrl">
        <div class="c"><button class="ghost-round" data-pause aria-label="Pause">${PAUSE}</button><small data-pl>Pause</small></div>
        <div class="c"><button class="done-round" data-done aria-label="I'm done">${TICK}</button><small>I'm done</small></div>
        <div class="c"><button class="txt-btn" data-type>Type</button></div>
      </div>
    </div>`, l => {
    const eq = [...l.querySelectorAll('.eq span')];
    const draw = () => eq.forEach((c, i) => { const h = Math.round(levels[i] * ROWS); [...c.children].forEach((b, j) => b.classList.toggle('on', j < h)); });
    const stop = () => { clearInterval(timer); rec?.stop?.(); };
    l.querySelector('[data-x]').onclick = () => { stop(); close(); };
    l.querySelector('[data-type]').onclick = () => { stop(); typeFlow(); };
    l.querySelector('[data-pause]').onclick = () => {
      if (!rec) return;
      const p = rec.paused();
      p ? rec.resume() : rec.pause();
      l.querySelector('[data-pause]').innerHTML = p ? PAUSE : PLAY;
      l.querySelector('[data-pl]').textContent = p ? 'Pause' : 'Carry on';
      l.querySelector('[data-state]').textContent = p ? 'Listening' : 'Paused';
    };
    const done = async () => {
      if (!rec) return;
      clearInterval(timer);
      const r = rec; rec = null;
      const blob = await r.stop();
      if (r.silent()) { ctx.toast("I couldn't hear anything. Try again a little closer, or type it."); return listenFlow(); }
      working('Writing down what you said');
      try {
        const text = await transcribeBlob(blob);
        if (!text.trim()) throw new Error('empty');
        keep({ text });
        heardFlow(text);
      } catch {
        ctx.toast("That didn't come through. You can type it instead.", 4000);
        typeFlow();
      }
    };
    l.querySelector('[data-done]').onclick = done;
    startRecording({
      maxMs: 300000,
      onLevel: v => { const now = performance.now(); if (now - last > 90) { last = now; levels = [...levels.slice(1), Math.min(1, v * 1.4)]; draw(); } },
      onAutoStop: done,
    }).then(r => {
      rec = r;
      l.querySelector('[data-state]').textContent = 'Listening';
      timer = setInterval(() => { if (rec) l.querySelector('[data-t]').innerHTML = dotNumber(fmt(rec.elapsed()), { d: 4, gap: 1.8, space: 5 }); }, 500);
    }).catch(() => { ctx.toast('The microphone is not available. You can type instead.', 4000); typeFlow(); });
  });
}

function typeFlow(text = '') {
  open(`<div class="talk-in">
      <div class="talk-top"><button class="icon-btn" data-x aria-label="Close">${CLOSE}</button><span></span></div>
      <p class="kick">Write it down</p>
      <h2 class="serif t-h">However it comes out.</h2>
      <textarea class="talk-ta" maxlength="6000" aria-label="What happened today" placeholder="How you feel, what you did, what hurts, what is on your mind…">${esc(text)}</textarea>
      <div class="talk-foot"><button class="btn-ink" data-show>Show me what you heard</button></div>
    </div>`, l => {
    const ta = l.querySelector('textarea');
    ta.focus();
    ta.oninput = () => keep(ta.value.trim() ? { text: ta.value } : null);
    l.querySelector('[data-x]').onclick = close;
    l.querySelector('[data-show]').onclick = () => { const t = ta.value.trim(); if (!t) return ctx.toast('Write a few words first'); keep({ text: t }); heardFlow(t); };
  });
}

function working(msg) {
  open(`<div class="orb" aria-hidden="true"></div><div class="talk-in center"><div class="pulse" aria-hidden="true">${dotRow(3, 3)}</div><p class="kick ink" role="status">${esc(msg)}</p></div>`);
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
  const row = (k, body, cls = '') => `<div class="hr ${cls}"><div class="hk">${esc(k)}</div><div class="hv">${body}</div></div>`;
  const chip = (id, inner) => `<button class="hchip" data-i="${esc(id)}">${inner}</button>`;
  const sym = (s, i) => `<button class="hsym" data-i="s${i}"><span><b>${esc(s.label)}</b>${s.detail || s.said ? `<small>${esc([s.detail, s.said ? `"${s.said}"` : ''].filter(Boolean).join(' · '))}</small>` : ''}</span>${s.score != null ? `<span class="hscore">${dotNumber(s.score, { d: 4.6, gap: 1.6 })}<small>/10</small></span>` : ''}</button>`;
  const items = [
    h.feelings.length && row('Feeling', h.feelings.map((f, i) => chip('f' + i, esc(f))).join('')),
    // Two symptoms to a row, so each row fits a page on the smallest phone.
    ...Array.from({ length: Math.ceil(h.symptoms.length / 2) }, (_, k) => row('Body', h.symptoms.slice(k * 2, k * 2 + 2).map((s, j) => sym(s, k * 2 + j)).join(''), 'hcol')),
    h.tablets.length && row('Tablets', h.tablets.map((t, i) => chip('t' + i, `${t.taken ? SMALL_TICK : ''}${esc(t.name)}${t.time ? ` <small>${esc(t.time)}</small>` : ''}${t.taken ? '' : ' <small>missed</small>'}`)).join('')),
    h.worries.length && row('On your mind', h.worries.map((w, i) => `<button class="hworry" data-i="w${i}"><span>${esc(w.text)}</span><small>Saved for ${esc(w.askWhom ? 'your ' + w.askWhom.replace(/^(your|her)\s+/i, '') : 'your next appointment')}</small></button>`).join(''), 'hcol'),
  ].filter(Boolean);
  const lastBody = items.map(x => /hsym/.test(x)).lastIndexOf(true);
  const bodyAt = lastBody >= 0 ? lastBody : items.findIndex(x => /Feeling/.test(x));
  const empty = !h.feelings.length && !h.symptoms.length && !h.tablets.length && !h.worries.length;
  open(`<div class="talk-in heard">
      <div class="talk-top"><button class="icon-btn" data-x aria-label="Close">${CLOSE}</button><button class="txt-btn" data-words>Your words</button></div>
      <p class="kick">What I heard · tap anything to leave it out</p>
      <h2 class="serif t-h2">${esc(h.reflection)}</h2>
      ${flag ? `<div class="hflag" role="alert"><b>${esc(flag.title)}</b>${flag.lines.map(x => `<p>${esc(x)}</p>`).join('')}</div>` : ''}
      <div class="hstack"></div>
      <div class="talk-foot"><button class="btn-ink" data-save>Looks right, save it</button></div>
    </div>`, l => {
    const extra = [
      ...(empty ? ['<p class="hnone">I didn\'t catch anything to sort. Your words will still be saved as a note.</p>'] : []),
      ...(clue ? [`<div class="hclue"><p class="kick">This adds to a clue</p><p class="hcl">${esc(clueLine(h, clue))}</p>
          <div class="hgauge">${dotRow(clue.dots)}<em>${clue.count === 1 ? 'the first sign in your notes to fit this' : `${clue.count} signs in your last two weeks fit this`}</em></div>
          ${clue.ask ? '<button class="hadd" data-addq>+ Add to my next appointment</button>' : ''}</div>`] : []),
    ];
    // Long notes page (Back, Next) instead of scrolling; choices are kept.
    const order = [...items.slice(0, bodyAt + 1), ...extra.filter(x => /hclue/.test(x)), ...items.slice(bodyAt + 1), ...extra.filter(x => !/hclue/.test(x))];
    pager(l.querySelector('.hstack'), order.map(html => ({ html })), {
      label: 'What I heard',
      onRender: body => {
        body.querySelectorAll('[data-i]').forEach(b => { b.classList.toggle('out', off.has(b.dataset.i)); b.onclick = () => { const id = b.dataset.i; off.has(id) ? off.delete(id) : off.add(id); b.classList.toggle('out', off.has(id)); b.setAttribute('aria-pressed', off.has(id)); }; });
        body.querySelector('[data-addq]')?.addEventListener('click', async e => {
          const b = e.currentTarget; if (added) return; added = true; b.disabled = true;
          await ctx.save('question', { question: clue.ask, askWhom: '', priority: '2' });
          b.textContent = 'Added to your questions ✓';
        });
        const b = body.querySelector('[data-addq]'); if (b && added) { b.disabled = true; b.textContent = 'Added to your questions ✓'; }
      },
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
  const names = h.symptoms.filter(s => (clue.fits || []).includes(s.key)).map(s => s.label).filter(Boolean).slice(0, 2).map((s, i) => (i ? s.charAt(0).toLowerCase() + s.slice(1) : s));
  const what = names.length ? names.join(' and ') : 'What you said today';
  return `${what} ${names.length > 1 ? 'fit' : 'fits'} your ${clue.word} clue. ${clue.plain}`.trim();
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
