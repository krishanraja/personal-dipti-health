// For your next visit (mock s1, approved by Krish 18 Dec 2026): the three
// things to take, numbered, then the way to the map and to every clue, and
// on a wide screen the result that moved most. The Doctors tab shows it on
// its own (clues.js); wide Today shows it beside the day (home.js). The
// rules are in visit-model.js.
import { visitThings, movedMost, visitText } from './visit-model.js';
import { cluesList } from './clues-model.js';
import { nextAppointment } from './facts-model.js';
import { localDay } from './dipti-model.js';
import { sparkSvg } from './picture.js';
import { pager } from './pager.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NUM = ['Nothing', 'One thing', 'Two things', 'Three things'];
const apptLabel = a => new Date(`${a.date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const item = (t, i) => `<button class="vs-item" data-thing="${esc(t.kind)}:${esc(t.key)}"><span class="vs-n" aria-hidden="true">${i + 1}</span><span class="vs-t">${esc(t.title)}</span><span class="vs-s">${esc(t.sub)}</span></button>`;

export function visitHtml(canon, { wide = false } = {}) {
  const today = localDay(Date.now());
  const things = visitThings(canon, today);
  const appt = nextAppointment(canon);
  const all = cluesList(canon, today).length + (canon.questions || []).filter(q => q.status !== 'answered').length;
  const m = wide ? movedMost(canon, today) : null;
  return `<div class="vs">
    <p class="bd-kick vs-k">${appt ? `Your next visit · ${esc(apptLabel(appt))}` : 'For your next visit'}</p>
    <h2 class="bd-h1 vs-h">${NUM[things.length] || `${things.length} things`} to take.</h2>
    ${things.length ? `<div class="vs-deck" data-things="${esc(JSON.stringify(things.map((t, i) => item(t, i))))}"></div>` : '<p class="bd-p vs-none">Nothing yet. Your clues and results gather here as they come in.</p>'}
    ${m ? `<section class="bd-card vs-moved"><p class="bd-kick">The result that moved most</p><div class="vs-mv"><b>${esc(m.figure)}</b><span>${esc([m.label + ', ' + m.unit, m.range].filter(Boolean).join(' · '))}</span>${sparkSvg(m.values, { w: 180, h: 44 })}</div>${m.line ? `<p class="bd-p13">${esc(m.line)}</p>` : ''}</section>` : ''}
    <div class="vs-links"><button class="vs-link" data-map>How it all connects<span>Map ›</span></button>${wide ? '' : `<button class="vs-link" data-allclues>Every clue and question<span>${all} ›</span></button>`}</div>
    ${wide ? '' : `<div class="talk-foot vs-foot"><button class="bd-btn" data-visit>${appt ? 'Questions' : 'Add a visit'}</button><button class="bd-btn ink grow" data-copyvisit ${things.length ? '' : 'disabled'}>Copy for the visit</button></div>`}
  </div>`;
}

// nav(screen) opens a screen in the Doctors tab; without it (wide Today) the
// app switches to that tab first.
export function wireVisit(box, ctx, nav = null) {
  const canon = ctx.canon();
  // The three things page on a short screen rather than push past the nav.
  const deck = box.querySelector('.vs-deck');
  if (deck) pager(deck, JSON.parse(deck.dataset.things).map(html => ({ html })), { label: 'To take' });
  const open = s => { if (nav) return nav(s); ctx.go('clues'); ctx.doctors?.(s); };
  box.onclick = async e => {
    const t = e.target.closest('[data-thing]');
    if (t) {
      const [kind, key] = t.dataset.thing.split(/:(.+)/);
      if (kind === 'clue') return open({ name: 'clue', key, from: 'doctors' });
      ctx.go('record'); return ctx.recordSpoke('results');
    }
    if (e.target.closest('[data-map]')) return open({ name: 'map', from: 'doctors' });
    if (e.target.closest('[data-allclues]')) return open({ name: 'list', from: 'doctors' });
    if (e.target.closest('[data-visit]')) return nextAppointment(canon) ? open({ name: 'appt', from: 'doctors' }) : ctx.openConsole('appt');
    if (e.target.closest('[data-copyvisit]')) {
      const text = visitText(visitThings(canon, localDay(Date.now())), nextAppointment(canon));
      try { await navigator.clipboard.writeText(text); ctx.toast('Copied. Paste it into WhatsApp or an email ✓'); } catch { ctx.toast('Could not copy on this phone'); }
    }
  };
}
