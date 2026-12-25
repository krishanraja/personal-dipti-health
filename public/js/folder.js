// New in her folder (mock k1, approved by Krish 18 Dec 2026): one file at a
// time over the whole screen, on the signal board's primitives. A report
// shows its results, those outside the lab's range first, with "Looks right,
// add them"; an appointment shows each medicine change beside her list, with
// "Update my list" and "Not yet"; anything else is read and "Got it". The
// rules are in folder-model.js.
import { whatIs, under } from './test-names.js';
import { openItems, resultRows, medUpdate, doneNote, dayMonth, phrase } from './folder-model.js';
import { pager } from './pager.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
const LATER = 'dipti.folder.later', SNOOZE = 'dipti.folder.snooze';
const fileUrl = id => `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`;
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

// "Later" on the Today card hides it for the rest of the day.
export const laterToday = today => get(LATER, '') === today;
export const setLater = today => put(LATER, today);
// "Not yet" on a medicine asks again in a week, on this phone.
const snoozed = (x, m) => (get(SNOOZE, {})[`${x.key}|${m.name}`] || 0) > Date.now();
const snooze = (x, m) => { const s = get(SNOOZE, {}); s[`${x.key}|${m.name}`] = Date.now() + 7 * 86400000; put(SNOOZE, s); };

// What is waiting on this phone: the files not looked over, less an
// appointment whose medicine changes are all set to "Not yet" this week.
export function waiting(canon) {
  return openItems(canon).filter(x => !(x.kind === 'appointment' && x.openMeds.length && x.openMeds.every(m => snoozed(x, m)) && !x.toAdd.length));
}

// The Today card, from what is waiting on this phone; null when nothing is.
export function folderCardFor(canon) {
  const open = waiting(canon);
  if (!open.length) return null;
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const title = open.length === 1 ? `${cap(phrase(open[0]))}.` : `${cap(phrase(open[0]))}, and ${open.length - 1} more.`;
  const ask = open.some(x => x.toAdd.length || x.openMeds.length);
  return { n: open.length, title, sub: ask ? 'I read them for you. Have a look before they go into your record.' : 'I read them for you. Have a look.' };
}

let layer = null;
function close() { layer?.remove(); layer = null; document.body.classList.remove('talking'); }

export function openFolder(ctx, onClose = () => {}) {
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'talk fo';
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-modal', 'true');
    document.body.appendChild(layer);
    document.body.classList.add('talking');
  }
  const done = () => { close(); onClose(); };
  const items = waiting(ctx.canon());
  if (!items.length) { done(); ctx.toast('All in your record ✓'); return; }
  const x = items[0];
  if (x.kind === 'report') return reportScreen(ctx, x, items.length, done);
  return apptScreen(ctx, x, items.length, done);
}

const top = (x, n) => `<div class="talk-top"><button class="bd-round" data-x aria-label="Close">${CLOSE}</button><span class="bd-chip">${esc([x.who, dayMonth(x.date)].filter(Boolean).join(' · ') || (x.kind === 'report' ? 'A report' : 'An appointment'))}${n > 1 ? ` · 1 of ${n}` : ''}</span></div>`;
const openBtn = (x, label) => `<a class="bd-btn" href="${fileUrl(x.fileId)}" target="_blank" rel="noopener">${label}</a>`;

async function mark(ctx, x, did, extra) {
  const note = doneNote(x, did, extra);
  const canon = ctx.canon();
  (canon.notes ||= []).push({ tsUTC: new Date().toISOString(), by: ctx.who?.() || 'Dipti', tag: note.tag, text: note.text });
  return ctx.save('note', note);
}

function reportScreen(ctx, x, n, done) {
  const add = x.toAdd.length;
  const rows = (add ? x.toAdd : x.results).slice().sort((a, b) => (!!b.out - !!a.out));
  const title = add ? `${add} ${add === 1 ? 'result' : 'results'}.${x.outsideN ? ` ${x.outsideN} outside the lab's range.` : ''}`
    : x.already ? 'Already in your record.' : 'A report to read.';
  const sub = add ? 'Read by AI from the file. Those outside the range first.'
    : x.already ? `Its ${x.already} results are in your results. Here is what it says.` : 'Read by AI from the file. Here is what it says.';
  const row = r => `<div class="fo-row"><b>${esc(r.test)}${under(whatIs(r.test))}</b><span class="fo-v">${esc(r.value)}${r.unit ? `<small>${esc(r.unit)}</small>` : ''}</span><span class="fo-r">${r.range ? `Lab range ${esc(r.range)}` : 'No range given'}</span>${r.out ? `<span class="fo-f"><i></i>${r.out}</span>` : '<span></span>'}</div>`;
  const cells = add ? rows.map(r => ({ html: row(r) })) : readCells(x);
  layer.innerHTML = `<div class="talk-in fo-in">
    ${top(x, n)}
    <p class="bd-kick fo-k">From a report</p>
    <h1 class="bd-h1 fo-h">${esc(title)}</h1>
    <p class="bd-p13 fo-sub">${esc(sub)}</p>
    <div class="hstack fo-stack"></div>
    <div class="talk-foot">${openBtn(x, 'Open the report')}<button class="bd-btn ink grow" data-ok>${add ? 'Looks right, add them' : 'Got it'}</button></div>
  </div>`;
  pager(layer.querySelector('.fo-stack'), cells, { label: 'Results' });
  layer.querySelector('[data-x]').onclick = done;
  layer.querySelector('[data-ok]').onclick = async e => {
    const b = e.currentTarget; b.disabled = true;
    if (add) {
      const list = resultRows(x);
      const canon = ctx.canon();
      let queued = false;
      for (let i = 0; i < list.length; i++) {
        b.textContent = `Adding ${i + 1} of ${list.length}`;
        const r = await ctx.save('testResult', list[i]);
        if (r?.queued) queued = true;
        if (r?.rejected) { b.disabled = false; b.textContent = 'Try again'; return; }
        (canon.testResults ||= []).push({ ...list[i], source: ctx.who?.() || 'Dipti' });
      }
      await mark(ctx, x, 'added', { n: list.length });
      ctx.toast(queued ? 'Added. Some will sync when they can.' : `${list.length} results added to your record ✓`);
    } else await mark(ctx, x, 'read');
    ctx.refresh?.();
    openFolder(ctx, done);
  };
}

function readCells(x) {
  const out = [];
  if (x.summary) out.push({ html: `<div class="hcell"><p class="bd-kick">What it says</p><p class="fo-p">${esc(x.summary)}</p></div>` });
  const also = [...x.decided, ...x.tests, ...x.next];
  if (also.length) out.push({ html: `<div class="hcell"><p class="bd-kick">Also</p><p class="fo-p">${esc(also.map(a => String(a).replace(/[\s.;]+$/, '')).join('. ') + '.')}</p></div>` });
  return out;
}

function apptScreen(ctx, x, n, done) {
  const meds = x.openMeds.filter(m => !snoozed(x, m));
  const title = meds.length ? `${NUM[meds.length] || meds.length} ${meds.length === 1 ? 'change to a medicine' : 'changes to your medicines'}.` : 'Notes from your appointment.';
  const medCell = m => {
    const up = medUpdate(m);
    const was = m.list ? [m.list.dose, m.list.timing].filter(Boolean).join(' ') || 'on your list' : 'not on your list';
    return `<div class="hcell fo-med" data-med="${esc(m.name)}"><p class="bd-kick">${esc(m.name)}</p>
      <div class="fo-chg"><div><span>Your list says</span><b>${esc(was)}</b></div><div class="now"><span>The doctor said</span><b>${esc(m.change)}</b></div></div>
      <div class="fo-acts"><button class="bd-btn ink" data-up>${up ? (m.list ? 'Update my list' : 'Add to my list') : 'Mark to check'}</button><button class="bd-btn" data-nyet>Not yet</button></div></div>`;
  };
  const also = [...x.decided, ...x.tests, ...x.next];
  const cells = [...meds.map(m => ({ html: medCell(m) })), ...(also.length || !meds.length ? readCells(x).slice(meds.length ? 1 : 0) : [])];
  layer.innerHTML = `<div class="talk-in fo-in">
    ${top(x, n)}
    <p class="bd-kick fo-k">From your appointment</p>
    <h1 class="bd-h1 fo-h">${esc(title)}</h1>
    <div class="hstack fo-stack"></div>
    <p class="fo-mini">Read by AI from the transcript. Nothing changes until you tap.</p>
    <div class="talk-foot">${meds.length ? '<button class="bd-btn" data-ellie>Ask Ellie</button>' : ''}${openBtn(x, 'Open the transcript')}${meds.length ? '' : '<button class="bd-btn ink grow" data-ok>Got it</button>'}</div>
  </div>`;
  pager(layer.querySelector('.fo-stack'), cells, { label: 'From your appointment' });
  layer.querySelector('[data-x]').onclick = done;
  layer.querySelector('[data-ellie]')?.addEventListener('click', () => { done(); ctx.openAsk(`My doctor changed ${meds.map(m => m.name).join(' and ')} at my appointment. What should I know?`); });
  layer.querySelector('[data-ok]')?.addEventListener('click', async e => { e.currentTarget.disabled = true; await mark(ctx, x, 'read'); ctx.refresh?.(); openFolder(ctx, done); });
  layer.onclick = async e => {
    const cell = e.target.closest('[data-med]');
    if (!cell) return;
    const m = meds.find(q => q.name === cell.dataset.med);
    if (!m) return;
    if (e.target.closest('[data-nyet]')) {
      snooze(x, m);
      ctx.refresh?.(); return openFolder(ctx, done);
    }
    const b = e.target.closest('[data-up]');
    if (!b || b.disabled) return;
    b.disabled = true;
    const up = medUpdate(m);
    const write = up || { name: m.list?.name || m.name, status: 'check' };
    const r = await ctx.save('medication', write);
    if (r?.rejected) { b.disabled = false; return; }
    const canon = ctx.canon();
    const row = (canon.medications || []).find(q => q.name === write.name);
    if (row) Object.assign(row, write); else (canon.medications ||= []).push({ ...write, status: write.status || 'current' });
    await mark(ctx, x, 'med', { med: m.name, choice: up ? (up.status === 'stopped' ? 'stopped' : m.list ? 'updated' : 'added') : 'marked to check' });
    if (meds.length === 1) await mark(ctx, x, 'read');
    ctx.toast(up ? 'Your list is updated ✓' : 'Marked to check with your doctor ✓');
    ctx.refresh?.();
    openFolder(ctx, done);
  };
}
