// Doctors (five tabs, approved by Krish 25 Dec 2026): up to three things to
// take, each a picture, one open at a time; one button turns them into a page
// to hand over. A thing is a trail (its pieces in order) or the result that
// moved most (its line against the normal range). visit-model.js chooses.
import { whatOf, under } from './test-names.js';
import { visitThings, visitText } from './visit-model.js';
import { nextAppointment } from './facts-model.js';
import { localDay } from './dipti-model.js';
import { trails } from './trails-model.js';
import { drawTest, keepDrawn, shed } from './draw.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const NUM = ['Nothing to ask yet.', 'One thing to ask.', 'Two things to ask.', 'Three things to ask.'];
export const apptLabel = a => [new Date(`${a.date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }), a.with].filter(Boolean).join(', ');
const crumbs = (t, canon) => `<ol class="f5-crumbs">${t.steps.map(s => `<li class="${s.state}"><b>${esc(s.label)}${under(whatOf(canon, s.id, s.label))}</b><small>${esc(s.fact)}</small></li>`).join('')}</ol>`;
const mini = x => (x.trail ? `<span class="f5-mini" aria-hidden="true">${x.trail.steps.map(s => `<i class="${s.state}"></i>`).join('')}</span>` : '<svg class="f5-mini d" aria-hidden="true"></svg>');
const pic = (x, canon) => (x.trail ? crumbs(x.trail, canon) : '<svg aria-hidden="true"></svg>');

// The accordion: springs from vs-accordion-gallery (K 170, bounce .25).
const HEAD = 62, K = 170, C = 2 * (1 - .62 * .25) * Math.sqrt(K);
let openAt = 0;
export function mountThree(el, ctx, list = trails(ctx.canon())) {
  const things = visitThings(ctx.canon(), localDay(Date.now()), 3, list);
  if (!things.length) { el.innerHTML = '<p class="f5-s">Questions for your doctor will show here.</p>'; return things; }
  openAt = Math.min(openAt, things.length - 1);
  el.innerHTML = things.map((x, i) => `<div class="f5-pan"><button type="button" aria-expanded="${i === openAt}" data-pan="${i}"><span>${esc(x.title)}</span>${mini(x)}</button><div class="f5-in"><div class="f5-pic">${pic(x, ctx.canon())}</div>${x.ask ? `<p class="f5-ask">${esc(x.ask)}</p>` : ''}</div></div>`).join('');
  const pans = [...el.querySelectorAll('.f5-pan')].map((p, i) => ({ el: p, x: +(i === openAt), v: 0, t: +(i === openAt), inn: p.querySelector('.f5-in'), mini: p.querySelector('.f5-mini') }));
  const size = () => {
    const h = el.clientHeight - 8 * (pans.length - 1); if (h <= 0) return;
    const full = Math.max(HEAD, h - HEAD * (pans.length - 1));
    for (const p of pans) {
      const w = Math.max(0, p.x);
      p.el.style.flexBasis = `${HEAD + w * (full - HEAD)}px`; p.inn.style.height = `${full - HEAD - 12}px`; if (full - HEAD < 150) p.inn.classList.add('tight');
      p.inn.style.opacity = Math.min(1, Math.max(0, (p.x - .35) / .5)); p.inn.inert = !p.t; p.inn.style.visibility = p.x < .36 && !p.t ? 'hidden' : ''; p.mini.style.opacity = 1 - Math.min(1, Math.max(0, p.x * 2));
    }
  };
  // A trail's pieces drop to their names, then the question goes, when the text is large.
  const fit = () => pans.forEach(p => { const ol = p.inn.querySelector('.f5-crumbs'); if (ol && p.t) shed(p.inn, () => ol.scrollHeight > ol.clientHeight + 1 || [...ol.querySelectorAll('li')].some(li => li.firstElementChild.offsetHeight > li.clientHeight || (li.querySelector('small')?.offsetHeight || 0) > li.clientHeight), ['no-facts', 'tight']); });
  let raf = 0, last = 0;
  const tick = n => {
    const dt = Math.min(.05, (n - last) / 1000); last = n;
    for (let k = 0; k < 8; k++) for (const p of pans) { p.v += (-K * (p.x - p.t) - C * p.v) * dt / 8; p.x += p.v * dt / 8; }
    if (pans.every(p => Math.abs(p.x - p.t) < .001 && Math.abs(p.v) < .01)) { for (const p of pans) { p.x = p.t; p.v = 0; } size(); return fit(); }
    size(); raf = requestAnimationFrame(tick);
  };
  el.onclick = e => {
    const b = e.target.closest('[data-pan]'); if (!b) return;
    openAt = +b.dataset.pan;
    pans.forEach((p, j) => { p.t = +(j === openAt); p.el.querySelector('button').setAttribute('aria-expanded', j === openAt); });
    if (calm.matches) { pans.forEach(p => { p.x = p.t; }); size(); return fit(); }
    last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  };
  things.forEach((x, i) => { if (!x.test) return; const p = pans[i].el, a = p.querySelector('.f5-pic svg'), m = p.querySelector('svg.f5-mini'); keepDrawn(a, () => drawTest(a, x.test)); keepDrawn(m, () => drawTest(m, x.test, true)); });
  keepDrawn(el, () => { size(); if (pans.every(p => p.x === p.t)) fit(); });
  return things;
}

export function doctorsScreen(root, ctx, nav) {
  const canon = ctx.canon(), appt = nextAppointment(canon);
  root.innerHTML = `<div class="f5 dr5"><header><h1 class="f5-h"></h1><button type="button" class="f5-sub" data-visit>${appt ? esc(apptLabel(appt)) : 'Add your next visit'} ›</button></header>
    <div class="f5-acc"></div><div class="f5-foot"><button type="button" class="f5-btn" data-show>Show my doctor</button></div>
    <div class="f5-links"><button type="button" data-allclues>See all my questions</button></div></div>`;
  const things = mountThree(root.querySelector('.f5-acc'), ctx);
  root.querySelector('.f5-h').textContent = NUM[things.length];
  root.querySelector('[data-show]').disabled = !things.length;
  root.onclick = e => {
    if (e.target.closest('[data-visit]')) return appt ? nav({ name: 'appt', from: 'doctors' }) : ctx.openConsole('appt');
    if (e.target.closest('[data-allclues]')) return nav({ name: 'list', from: 'doctors' });
    if (e.target.closest('[data-show]')) return handOver(ctx, things, appt);
  };
}

// The page her doctor reads: plain, dated, and only what is in her record.
function handOver(ctx, things, appt) {
  const back = document.activeElement, e = document.createElement('div');
  e.className = 'f5-hand'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', 'For your doctor');
  e.innerHTML = `<div class="f5-handin"><h2 class="f5-h">${appt?.with ? `For ${esc(appt.with)}` : 'For my doctor'}</h2><p class="f5-s">From ${ctx.me().dipti ? 'my' : "Dipti's"} own record, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>
    <div class="f5-hands">${things.map(x => `<section${x.test ? ' class="t"' : ''}><div><b>${esc(x.title)}</b><span>${esc(x.fact)}</span>${x.ask ? `<em>${esc(x.ask)}</em>` : ''}</div>${x.test ? '<svg aria-hidden="true"></svg>' : ''}</section>`).join('')}</div>
    <div class="f5-two"><button type="button" class="f5-btn lite" data-x>Close</button><button type="button" class="f5-btn" data-copy>Copy as text</button></div></div>`;
  document.body.append(e);
  things.forEach((x, i) => { if (x.test) { const s = e.querySelectorAll('section')[i].querySelector('svg'); keepDrawn(s, () => drawTest(s, x.test, true)); } });
  const shut = () => { e.remove(); removeEventListener('keydown', key); back?.focus?.(); };
  const key = v => { if (v.key === 'Escape') shut(); if (v.key === 'Tab') { const b = [...e.querySelectorAll('button')], i = b.indexOf(document.activeElement); v.preventDefault(); b[(i + (v.shiftKey ? b.length - 1 : 1)) % b.length].focus(); } };
  addEventListener('keydown', key);
  e.querySelector('[data-x]').onclick = shut; e.querySelector('[data-x]').focus({ preventScroll: true });
  e.querySelector('[data-copy]').onclick = async () => {
    try { await navigator.clipboard.writeText(visitText(things, appt)); ctx.toast('Copied. Paste it into WhatsApp or an email ✓'); } catch { ctx.toast('Could not copy on this phone'); }
  };
}
