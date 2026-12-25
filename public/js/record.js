// My record: a hub of tiles, each opening one list. Everything is read from
// her Google Sheet, and each list links to its tab so she can read it there.
import { priorities, medicines, questionsByDoctor, openGaps, historyEvents } from './record-model.js';
import { resultCards, fmtDate, cardLabel } from './metrics.js';
import { pager, autoPages } from './pager.js';
import { appointments, whenText, nextAppointment } from './facts-model.js';
import { ICO } from './today.js';
import { icon, GLYPH } from './glyphs.js';
import { sparkSvg } from './picture.js';
import { STATUS } from './record-model.js';

let ctx, root, view = 'home', recCompact = false;
addEventListener('resize', () => { recCompact = false; });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BACK = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>';
const CHEV = '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';

export function mountRecord(el, context) { root = el; ctx = context; render(); }
export function refreshRecord() { if (root) render(); }
export function recordHome() { view = 'home'; if (root) render(); }
export function recordSpoke(v) { view = v; if (root) render(); }

// A sheet from the bottom (centred on wide screens). Always a way out: the
// close button, a tap outside, Escape, or a swipe down on a phone.
export function openSheet(html, mount) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="sheet-x" type="button" data-close aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>${html}</div>`;
  document.body.appendChild(wrap);
  autoPages(wrap); // any [data-pages] block pages instead of scrolling
  const sheet = wrap.querySelector('.sheet');
  const onKey = e => { if (e.key === 'Escape') close(); };
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    removeEventListener('keydown', onKey);
    sheet.style.transform = 'translateY(110%)'; wrap.style.transition = 'opacity .2s'; wrap.style.opacity = '0';
    setTimeout(() => wrap.remove(), 220);
  };
  addEventListener('keydown', onKey);
  wrap.onclick = e => { if (e.target === wrap) close(); };
  wrap.querySelectorAll('[data-close]').forEach(b => b.onclick = close);
  // Swipe down to close: follows the finger, closes past a short distance or a quick flick.
  let y0 = null, x0 = 0, t0 = 0, dy = 0;
  sheet.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || e.target.closest('input, textarea, select, .pg-body')) return;
    y0 = e.clientY; x0 = e.clientX; t0 = Date.now(); dy = 0;
  });
  sheet.addEventListener('pointermove', e => {
    if (y0 === null) return;
    const d = e.clientY - y0;
    if (Math.abs(e.clientX - x0) > Math.abs(d) && !dy) { y0 = null; return; }
    dy = Math.max(0, d);
    if (dy > 4) { sheet.classList.add('dragging'); sheet.style.transform = `translateY(${dy}px)`; }
  });
  const end = () => {
    if (y0 === null) return;
    const fast = dy > 40 && Date.now() - t0 < 250;
    y0 = null; sheet.classList.remove('dragging');
    if (dy > 90 || fast) close(); else sheet.style.transform = '';
  };
  sheet.addEventListener('pointerup', end);
  sheet.addEventListener('pointercancel', end);
  mount?.(sheet, close);
  return close;
}

const you = () => ctx.me().dipti;
const sheetUrl = () => ctx.canon()?.sheetUrl || '';
// One list. items: [{html, keep}] or html strings; the list pages, never scrolls.
// wire(body) attaches handlers each time a page is drawn.
function spoke(title, tab, items, wire) {
  root.innerHTML = `<div class="spoke">
    <div class="spoke-head"><button class="back" data-home>${BACK}Record</button><h2>${esc(title)}</h2>
    ${sheetUrl() && tab ? `<a class="sheet-tab" href="${esc(sheetUrl())}" target="_blank" rel="noopener" aria-label="Open the ${esc(tab)} tab in your Sheet">In your Sheet ${CHEV}</a>` : ''}</div>
    <div class="spoke-list"></div></div>`;
  root.querySelector('[data-home]').onclick = recordHome;
  const list = items.map(i => (typeof i === 'string' ? { html: i } : i));
  pager(root.querySelector('.spoke-list'), list.length ? list : [{ html: '<p class="soft">Nothing here yet.</p>' }], {
    label: title,
    onRender: body => {
      body.querySelectorAll('[data-brief]').forEach(b => { b.onclick = () => briefFor(b.dataset.brief); });
      wire?.(body);
    },
  });
}
function briefFor(name) {
  const doc = (ctx.canon()?.clinicians || []).find(c => name && (name.toLowerCase().includes(c.name.toLowerCase()) || c.name.toLowerCase().includes(name.toLowerCase())));
  ctx.shareBrief(doc ? doc.name : '');
}

// One compact row per thing: what it is, one line, a status dot, and a tap
// that opens the whole of it in a drawer. Everything on one screen; only a
// very long list pages, and then by whole rows.
// row: { title, sub, tone, status, right, detail, wire(sheet, close), group }
function rowList(title, tab, rows, { lede = '', top = '', wire } = {}) {
  root.innerHTML = `<div class="spoke rl6-spoke">
    <div class="spoke-head"><button class="back" data-home>${BACK}${you() ? 'My' : "Dipti's"} record</button>
    ${sheetUrl() && tab ? `<a class="sheet-tab" href="${esc(sheetUrl())}" target="_blank" rel="noopener" aria-label="Open the ${esc(tab)} tab in your Sheet">In your Sheet ${CHEV}</a>` : ''}</div>
    <h1 class="rl6-title">${esc(title)}</h1>${lede ? `<p class="rl6-lede">${esc(lede)}</p>` : ''}${top}
    <div class="rl6-pages"></div></div>`;
  root.querySelector('[data-home]').onclick = recordHome;
  wire?.(root);
  const row = (r, i) => `<button class="rl6-row" type="button" data-row="${i}"><span class="rl6-t"><b>${esc(r.title)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}${r.status ? `<span class="st6 t-${r.tone || 'quiet'}"><i></i>${esc(r.status)}</span>` : ''}</span>${r.right || ''}${CHEV}</button>`;
  const items = [];
  let g = null;
  rows.forEach((r, i) => {
    if (r.group && r.group !== g) { g = r.group; items.push({ html: `<p class="rl6-sec">${esc(g)}</p>`, keep: true }); }
    items.push({ html: `<div class="rl6-card">${row(r, i)}</div>` });
  });
  pager(root.querySelector('.rl6-pages'), items.length ? items : [{ html: '<p class="soft">Nothing here yet.</p>' }], {
    label: title, dots: true,
    onRender: body => body.querySelectorAll('[data-row]').forEach(b => b.onclick = () => {
      const r = rows[+b.dataset.row];
      openSheet(`<p class="kicker">${esc(title)}</p><h3 class="sheet-title">${esc(r.title)}</h3><div class="rl6-detail" data-pages="${esc(r.title)}">${r.detail || ''}</div>`, (sheet, close) => {
        // Listened for on the drawer: its content redraws as it pages.
        const on = (sel, fn) => sheet.addEventListener('click', e => { const x = e.target.closest(sel); if (x) fn(x); });
        on('[data-brief]', x => { close(); briefFor(x.dataset.brief); });
        r.wire?.(on, close);
      });
    }),
  });
}
const firstOf = t => { const x = String(t || '').trim(); const m = x.match(/^.*?[.?!](?=\s|$)/); return m ? m[0] : x; };
const mini = (vals, tone) => { const v = vals.filter(Number.isFinite); return v.length > 1 ? `<span class="rl6-spark t-${tone}">${sparkSvg(v, { w: 60, h: 26 })}</span>` : ''; };

const SPOKES = {
  priorities: canon => {
    const pr = priorities(canon);
    rowList(you() ? 'My priorities' : "Dipti's priorities", 'Priorities', pr.map((p, i) => ({
      title: p.title, sub: p.nextStep ? `Next: ${firstOf(p.nextStep)}` : '', tone: p.statusInfo.tone, status: p.statusInfo.label,
      detail: `${p.nextStep ? `<p><b>Next step:</b> ${esc(p.nextStep)}</p>` : ''}${p.askWhom ? `<p class="meta">Who to ask: ${esc(p.askWhom)}</p>` : ''}${p.why ? `<p class="soft why">${esc(p.why)}</p>` : ''}${p.steps.map((x, j) => `<p class="qline step"><span class="prio-n">${j + 1}</span>${esc(x)}</p>`).join('')}`,
    })), { lede: `${pr.length} ${pr.length === 1 ? 'thing' : 'things'}, most important first.` });
  },
  medicines: canon => {
    const m = medicines(canon);
    rowList('Medicines', 'Medications', [
      ...m.current.map(x => ({
        title: x.name, sub: `${x.dose} ${x.timing}`.trim(), tone: x.differs ? 'warm' : 'ok', status: x.differs ? 'To confirm' : 'On the list',
        detail: `${x.generic ? `<p class="soft">${esc(x.generic)}</p>` : ''}<p>${esc(`${x.dose} ${x.timing}`.trim())}</p>${x.purpose ? `<p class="soft">${esc(x.purpose)}</p>` : ''}${x.differs ? `<p class="answer-box">Last written prescription: ${esc(x.rx || 'not on it')}. Ask the prescriber to confirm. No dose changes until they do.</p>` : ''}`,
      })),
      ...(m.stopped.length ? [{ title: 'Stopped medicines', sub: `${m.stopped.length} no longer taken`, detail: m.stopped.map(x => `<p class="stopped">${esc(x.name)} <small>${esc(`${x.dose} ${x.timing}`.trim())}</small></p>`).join('') }] : []),
    ], { lede: m.differ ? `${m.current.length} on the list. ${m.differ} to confirm with the prescriber.` : `${m.current.length} on the list.` });
  },
  results: canon => {
    const cards = resultCards(canon.testResults || []);
    rowList('Results', 'TestResults', cards.map(c => {
      const l = cardLabel(c);
      return {
        title: c.def.label, tone: l.tone || 'quiet', status: l.text,
        right: `${mini(c.points.map(x => x.value), l.tone || 'quiet')}<span class="rl6-val"><b>${c.last.below ? '<' : ''}${esc(c.last.value)}</b><small>${esc(c.def.unit)}</small></span>`,
        detail: `<p class="series">${c.points.slice(-6).map(x => `<span><b>${x.below ? '<' : ''}${x.value}</b><small>${esc(fmtDate(x.date))}</small></span>`).join('<i>→</i>')} <small>${esc(c.def.unit)}</small></p><p class="soft">${esc(c.def.plain)}</p>`,
      };
    }), { lede: `${cards.length} ${cards.length === 1 ? 'test' : 'tests'}. The latest of each, and which way it is going.` });
  },
  questions: canon => {
    const g = questionsByDoctor(canon);
    rowList('Questions for doctors', 'Questions', g.flatMap(x => x.questions.map(q => ({
      group: x.who, title: firstOf(q.question), sub: q.question === firstOf(q.question) ? '' : 'Tap to read it all', tone: q.status === 'asked' ? 'warm' : 'quiet', status: q.status === 'asked' ? 'Asked, waiting' : '',
      detail: `<p>${esc(q.question)}</p><div class="row"><button class="btn" data-brief="${esc(x.who)}">Write a note</button><button class="btn primary grow" data-answer>It was answered</button></div>`,
      wire: (on, close) => on('[data-answer]', () => { close(); answerSheet(canon, q.id); }),
    }))), { lede: `${g.reduce((n, x) => n + x.questions.length, 0)} ready, by doctor.` });
  },
  gaps: canon => {
    const g = openGaps(canon);
    rowList('Details to check', 'KnowledgeGaps', g.map(x => ({
      title: firstOf(x.gap), sub: x.whatAnswersIt ? `Settled by: ${x.whatAnswersIt}` : '',
      detail: `<p>${esc(x.gap)}</p>${x.stepToClose ? `<p class="soft">${esc(x.stepToClose)}</p>` : ''}<button class="btn primary" data-clear>Cleared up</button>`,
      wire: (on, close) => on('[data-clear]', async () => {
        close(); x.status = 'closed';
        const r = await ctx.save('gap', { id: x.id, status: 'closed' });
        ctx.toast(r.ok ? 'Marked as cleared up' : 'Saved on this device, will sync'); render();
      }),
    })), { lede: `Places where ${you() ? 'your' : 'her'} records disagree or something is not known yet.` });
  },
  appointments: canon => {
    const a = appointments(canon);
    const up = [...a.overdue, ...a.upcoming];
    const ask = f => ctx.factFlow([{ id: 'Appointments:' + f.id, tab: 'Appointments', key: f.id, kind: 'apptSoon', row: f, question: `${f.with}, ${whenText(f.date, f.time)}: still on?`, says: f.for || '', answers: [['still', 'Yes, still on'], ['moved', 'It moved'], ['done', 'Done, I went'], ['cancelled', 'It was cancelled']] }]);
    rowList('Appointments', 'Appointments', [
      ...up.map(x => ({ group: 'Coming up', title: x.with, sub: [whenText(x.date, x.time), x.where].filter(Boolean).join(' · '), tone: 'accent', status: x.for || '',
        detail: `<p>${esc([whenText(x.date, x.time), x.where, x.for].filter(Boolean).join(' · '))}</p>${x.notes && x.notes !== 'From the record' ? `<p class="soft">${esc(x.notes)}</p>` : ''}<button class="btn primary" data-moved>Moved or done?</button>`,
        wire: (on, close) => on('[data-moved]', () => { close(); ask(x); }) })),
      ...a.earlier.slice(0, 12).map(x => ({ group: 'Earlier', title: x.with, sub: whenText(x.date, x.time), tone: x.status === 'cancelled' ? 'quiet' : 'ok', status: { done: 'Done', cancelled: 'Cancelled', moved: 'Moved' }[x.status] || x.status,
        detail: `<p>${esc([whenText(x.date, x.time), x.where, x.for].filter(Boolean).join(' · '))}</p>${x.notes && x.notes !== 'From the record' ? `<p class="soft">${esc(x.notes)}</p>` : ''}` })),
    ], { top: '<button class="btn primary rl6-add" data-add-appt>Add an appointment</button>', wire: r => r.querySelector('[data-add-appt]').onclick = () => addAppointment(canon) });
  },
  doctors: canon => rowList('Doctors', 'Clinicians', (canon.clinicians || []).map(c => ({
    title: c.name, sub: c.role,
    detail: `${c.owns ? `<p class="soft">${esc(c.owns)}</p>` : ''}${c.contact ? `<p>${esc(c.contact)}</p>` : ''}<button class="btn primary" data-brief="${esc(c.name)}">Write a note</button>`,
  })), { lede: `Who looks after what.` }),
  history: canon => {
    // A month to a row; the month's entries open in the drawer.
    const ev = historyEvents(canon).slice(0, 300);
    const months = [];
    ev.forEach(e => { const k = String(e.date).replace(/^\d+\s/, ''); let m = months.find(x => x.k === k); if (!m) months.push(m = { k, list: [] }); m.list.push(e); });
    const kind = k => ({ result: 'Result', asked: 'Asked', symptom: 'Symptom', checkin: 'Check-in', answer: 'Answer', note: 'Note' }[k] || 'Note');
    rowList('History', 'Notes', months.map(m => ({
      title: m.k || 'Earlier', sub: [...new Set(m.list.map(e => kind(e.kind)))].slice(0, 3).join(', '), status: `${m.list.length} ${m.list.length === 1 ? 'entry' : 'entries'}`, tone: 'quiet',
      detail: m.list.map(e => `<div class="ev"><i class="ev-kind">${esc(kind(e.kind))}</i><div class="ev-body"><b>${esc(e.title)}</b><span>${esc(e.date)}${e.detail ? ` · ${esc(e.detail)}` : ''}</span></div></div>`).join(''),
    })), { lede: `What ${you() ? "you've" : "she's"} added, month by month.` });
  },
};

export function addAppointment(canon) {
  const docs = (canon.clinicians || []).map(c => c.name);
  openSheet(`<p class="kicker">New appointment</p><h3 class="sheet-title">Who is it with?</h3>
    <input id="apWith" list="apDocs" maxlength="80" placeholder="e.g. Dentist, or a doctor's name"><datalist id="apDocs">${docs.map(d => `<option value="${esc(d)}">`).join('')}</datalist>
    <div class="row"><input id="apDate" type="date" aria-label="Date"><input id="apTime" maxlength="10" placeholder="Time" aria-label="Time"></div>
    <input id="apFor" maxlength="120" placeholder="What for (optional)">
    <div class="row"><button class="btn ghost" data-close>Cancel</button><button class="btn primary grow" data-save>Save</button></div>`, (sheet, close) => {
    sheet.querySelector('[data-save]').onclick = async () => {
      const v = id => sheet.querySelector(id).value.trim();
      const p = { with: v('#apWith'), date: v('#apDate'), time: v('#apTime'), for: v('#apFor') };
      if (!p.with || !/^\d{4}-\d{2}-\d{2}$/.test(p.date)) { ctx.toast('Add who it is with, and the date'); return; }
      close();
      const r = await ctx.save('appointment', p);
      (canon.appointments ||= []).push({ ...p, id: r.out?.id || 'new', status: 'booked', checked: new Date().toISOString().slice(0, 10) });
      ctx.toast(r.ok ? 'Saved to your Sheet' : 'Saved on this device, will sync');
      render(); if (r.ok) ctx.reload();
    };
  });
}

function answerSheet(canon, id) {
  const q = (canon.questions || []).find(x => x.id === id);
  if (!q) return;
  openSheet(`<p class="kicker">${esc(q.askWhom)}</p><h3 class="sheet-title">${esc(q.question)}</h3>
    <label class="kicker" for="ans">What did they say?</label><textarea id="ans" rows="4" maxlength="1000"></textarea>
    <div class="row"><button class="btn ghost" data-close>Cancel</button><button class="btn primary grow" data-save>Save answer</button></div>`, (sheet, close) => {
    sheet.querySelector('[data-save]').onclick = async () => {
      const answer = sheet.querySelector('#ans').value.trim();
      if (!answer) return;
      Object.assign(q, { status: 'answered', answer });
      close();
      const r = await ctx.save('question', { id, status: 'answered', answer });
      ctx.toast(r.ok ? 'Saved to your Sheet' : 'Saved on this device, will sync'); render();
    };
  });
}

function render() {
  const canon = ctx.canon();
  if (!canon) {
    root.innerHTML = `<div class="rec-empty"><p class="kicker">Record</p><h3>${ctx.session().sheetConfigured === false ? 'The Sheet is not connected yet' : 'Loading your record'}</h3></div>`;
    return;
  }
  if (SPOKES[view]) return SPOKES[view](canon);
  const pr = priorities(canon).filter(p => p.status !== 'done');
  const m = medicines(canon);
  const qn = questionsByDoctor(canon).reduce((n, g) => n + g.questions.length, 0);
  const gaps = openGaps(canon).length;
  const rc = resultCards(canon.testResults || []);
  const lastEv = historyEvents(canon)[0];
  // Words, not counts: a big number reads as a big problem. The preview
  // lines (wide screens) show what is inside.
  const tile = (go, h, title, sub, more = [], tone = '') => `<button class="tile ${tone}" data-go="${go}"><span class="tile-h">${esc(h)}</span><span class="tile-title">${esc(title)}</span><span class="tile-sub drop">${esc(sub)}</span>${more.length ? `<span class="tile-more">${more.slice(0, 3).map(x => `<span>${esc(x)}</span>`).join('')}</span>` : ''}</button>`;
  const short = t => String(t || '').replace(/\s*\(.*\)\s*$/, '');
  const qs = questionsByDoctor(canon);
  const ap = appointments(canon).upcoming;
  const latest = rc.slice().sort((a, b) => String(b.last?.date || '').localeCompare(String(a.last?.date || '')));
  const ev3 = historyEvents(canon).slice(0, 3);
  const checked = m.current.map(x => x.checked).filter(Boolean).sort();
  const n = nextAppointment(canon);
  const tileList = [
      tile('priorities', 'Priorities', pr.length ? 'What you are working on' : 'Nothing open', pr[0] ? short(pr[0].title) : 'All sorted', pr.slice(1, 4).map(p => short(p.title))),
      tile('medicines', 'Medicines', 'Your daily list', m.differ ? 'A few to confirm' : checked.length ? `Checked ${fmtDate(checked[checked.length - 1])}` : 'Kept up to date', m.current.slice(0, 3).map(x => [x.name, x.dose].filter(Boolean).join(' · '))),
      tile('results', 'Results', 'Blood tests', latest[0] ? `Latest ${fmtDate(latest[0].last.date)}` : 'None yet', latest.slice(0, 3).map(r => r.def.short)),
      tile('questions', 'Questions', 'Ready for visits', qs[0] ? `${qs[0].questions.length > 2 ? 'Some' : qs[0].questions.length} for ${short(qs[0].who)}` : 'None yet', qs.slice(0, 3).map(g => short(g.who))),
      tile('appointments', 'Appointments', n ? short(n.with) : 'Nothing booked', n ? whenText(n.date, n.time) : 'Add one with +', ap.slice(1, 4).map(a => `${whenText(a.date, a.time)} · ${a.with}`)),
      tile('doctors', 'Doctors', 'Your team', 'Who looks after what', (canon.clinicians || []).slice(0, 3).map(c => short(c.name))),
      tile('history', 'History', "What you've added", lastEv ? `Latest ${lastEv.date.replace(/ \d{4}$/, '')}` : 'Nothing yet', ev3.map(e => e.title)),
      tile('gaps', 'Details to check', gaps ? 'A few details' : 'All checked', gaps ? 'Nothing urgent. Ask at a visit.' : 'Nothing to confirm', [], 'quiet-tile'),
  ];
  if (!ctx.isWide()) return phoneHome(canon, { pr, m, qs, qn, rc: latest, n, gaps, checked, short });
  const tilesHtml = ctx.isWide()
    ? `<div class="tiles rec-tiles">${tileList.join('')}</div>`
    : '<div class="rec-pages"></div>';
  root.innerHTML = `<div class="rec-home fit">
    <div class="rec-head"><div class="hello"><h1>${you() ? 'Your' : "Dipti's"} record</h1><p>Everything in ${you() ? 'your' : 'her'} Sheet, kept tidy.</p></div>
      <div class="rec-actions">${sheetUrl() ? `<a class="btn" href="${esc(sheetUrl())}" target="_blank" rel="noopener">${ICO.sheet}Open my Sheet</a>` : ''}<button class="btn" data-brief="">${ICO.share}Note for a doctor</button><button class="btn" data-progress>${ICO.chart}My progress</button><button class="btn" data-care>My care</button></div></div>
    ${tilesHtml}
    <button class="facts-line rec-progress" data-progress><span>${ICO.chart}My progress over time</span>${'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>'}</button>
  </div>`.replace('for her doctors', you() ? 'for your doctors' : "for Dipti's doctors");
  root.querySelectorAll('.rec-home > .rec-tiles [data-go]').forEach(b => b.onclick = () => (b.dataset.go === 'conditions' ? ctx.go('conditions') : recordSpoke(b.dataset.go)));
  root.querySelector('[data-brief]').onclick = () => ctx.shareBrief();
  root.querySelector('[data-care]').onclick = () => ctx.go('conditions');
  root.querySelectorAll('[data-progress]').forEach(b => b.onclick = () => ctx.openProgress());
  // Text gets the room it needs; only if all eight tiles cannot fit does it
  // shrink a little (never below the floor), so nothing is cut mid-line.
  const recPages = root.querySelector('.rec-pages');
  if (recPages) {
    const rows = [];
    for (let i = 0; i < tileList.length; i += 2) rows.push({ html: `<div class="tiles rec-tiles rec-row">${tileList.slice(i, i + 2).join('')}</div>` });
    pager(recPages, rows, { label: 'Your record' });
    recPages.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) recordSpoke(b.dataset.go); });
  }
  requestAnimationFrame(() => ctx.fit(root.querySelector('.rec-home')));
}


// Phones: six tiles that show what is inside (a count, a line, a date, a
// small chart), then My progress, History and To tidy up. With large text
// the tiles page in pairs instead of shrinking.
function phoneHome(canon, { pr, m, qs, qn, rc, n, gaps, checked, short }) {
  const t = (go, ic, k, body) => `<button class="rt6 c6" data-go="${go}" type="button"><span class="rt6-k">${icon(ic)}<span>${esc(k)}</span></span><span class="rt6-v">${body}</span></button>`;
  const big = (num, unit) => `<span class="rt6-big"><b>${esc(num)}</b><small>${esc(unit)}</small></span>`;
  const sub = (x, cls = '') => x ? `<span class="rt6-sub ${cls}">${esc(x)}</span>` : '';
  const r0 = rc[0];
  const lab = r0 ? cardLabel(r0) : null;
  const d = n ? new Date(`${n.date}T12:00:00Z`) : null;
  const mon = d ? d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }).toUpperCase() : '';
  const docs = (canon.clinicians || []).filter(c => c.name);
  const initial = name => (String(name).replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, '').trim()[0] || '?').toUpperCase();
  const p0 = pr[0];
  const tiles = [
    t('medicines', 'pill', 'Medicines', m.current.length
      ? `${big(m.current.length, 'on the list')}<span class="rt6-pills" aria-hidden="true">${m.current.slice(0, 8).map(x => `<i class="${x.differs ? 'w' : ''}"></i>`).join('')}</span>${m.differ ? sub(`${m.differ} to confirm`, 'warm') : sub(checked.length ? `Checked ${fmtDate(checked[checked.length - 1])}` : 'Kept up to date')}`
      : sub('None on the list yet')),
    t('results', 'drop', 'Results', r0
      ? `<span class="rt6-chart">${sparkSvg(r0.points.map(x => x.value), { w: 150, h: 40, })}</span>${sub(`${r0.def.short}${lab?.text ? `, ${lab.text.toLowerCase()}` : ''}`)}${sub(`Latest ${fmtDate(r0.last.date)}`)}`
      : sub('None yet')),
    t('appointments', 'cal', 'Appointments', n
      ? `<span class="rt6-cal"><span class="rt6-day"><b>${esc(mon)}</b><span>${d.getUTCDate()}</span></span><span class="rt6-sub">${esc(short(n.with))}<br>${esc(d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }) + (n.time ? `, ${n.time}` : ''))}</span></span>`
      : `${sub('Nothing booked', 'strong')}${sub('Add one with +')}`),
    t('questions', 'ask', 'Questions', qn
      ? `${big(qn, 'ready')}${sub(`${qs[0].questions.length} for ${short(qs[0].who)}`)}`
      : sub('None yet')),
    t('priorities', 'star', 'Priorities', p0
      ? `${sub(short(p0.title), 'strong')}${pr.length > 1 ? sub(`and ${pr.length - 1} more`) : ''}<span class="rt6-badge t-${(STATUS[p0.status] || STATUS.now).tone}">${esc((STATUS[p0.status] || STATUS.now).label)}</span>`
      : sub('Nothing open')),
    t('conditions', 'link', 'My care', sub('Your conditions and how they connect')),
    t('doctors', 'team', 'Doctors', docs.length
      ? `<span class="rt6-av" aria-hidden="true">${docs.slice(0, 3).map((c, i) => `<i class="a${i}">${esc(initial(c.name))}</i>`).join('')}${docs.length > 3 ? `<i class="more">+${docs.length - 3}</i>` : ''}</span>${sub(`${docs.length} in ${you() ? 'your' : 'her'} team`)}`
      : sub('Add them as you go')),
  ];
  const extras = `<button class="rt6-prog c6" data-progress type="button">${icon('trend')}<span class="rt6-pt"><b>My progress over time</b><small>Check-ins, results, steps</small></span>${GLYPH.chev}</button>
    <div class="rt6-links"><button class="rt6-link" data-go="history" type="button">${GLYPH.history}History</button><button class="rt6-link" data-go="gaps" type="button">${GLYPH.tidy}${gaps ? `Details to check (${gaps})` : 'All checked'}</button></div>`;
  root.innerHTML = `<div class="rec-home rt6-home fit">
    <h1 class="rt6-title">${you() ? 'My' : "Dipti's"} record</h1>
    ${recCompact ? '<div class="rt6-pages"></div>' : `<div class="rt6-grid">${tiles.join('')}</div>${extras}`}
  </div>`;
  root.querySelector('.rt6-home').onclick = e => {
    const b = e.target.closest('[data-go], [data-progress]');
    if (!b) return;
    if (b.hasAttribute('data-progress')) return ctx.openProgress();
    if (b.dataset.go === 'conditions') return ctx.go('conditions');
    recordSpoke(b.dataset.go);
  };
  const pages = root.querySelector('.rt6-pages');
  if (pages) {
    const rows = [];
    for (let i = 0; i < tiles.length; i += 2) rows.push({ html: `<div class="rt6-grid">${tiles.slice(i, i + 2).join('')}</div>` });
    rows.push({ html: extras });
    pager(pages, rows, { label: 'Your record', dots: true });
  }
  // Too tall for the screen (large text): draw again with the tiles paged.
  const check = () => { const f = root.querySelector('.rt6-home'); if (document.fonts && document.fonts.status !== 'loaded') return; if (!recCompact && f && f.clientHeight && f.scrollHeight > f.clientHeight + 1) { recCompact = true; render(); } };
  // Drawn while hidden (start-up opens on another tab): check once it shows.
  const home = root.querySelector('.rt6-home');
  const ro = new ResizeObserver(() => { if (!home.isConnected) return ro.disconnect(); if (home.clientHeight) requestAnimationFrame(check); });
  ro.observe(home);
  document.fonts?.ready.then(() => requestAnimationFrame(check));
}
