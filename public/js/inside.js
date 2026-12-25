// Inside (five tabs, approved by Krish 25 Dec 2026; it replaces the Map). It
// opens on a trail: a question, and the pieces of her record that lead to it,
// drawn as one living path, with the missing piece left open (trails-model.js).
// Tap a piece and the picture turns to everything that touches it
// (inside-model.js). The liquid is ink.js; without WebGL plain lines carry it.
import { mountInk } from './ink.js';
import { graph, web, insideSay, hitFor, seenLine, firstFocus, choices, MAX_NODES, MAX_LINKS } from './inside-model.js';
import { trails, trailsThrough } from './trails-model.js';
import { sourcesFor } from './evidence.js';
import { addToVisit } from './todo.js';
import { localDay } from './dipti-model.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const PART_AT = { tooth: [0, .205], liver: [-.075, .495], tummy: [-.02, .715] };
export const MARK = { fits: 'Fits', against: 'Does not fit', missing: 'Missing piece', quiet: 'Quiet for now' };

let root, ctx, list = [], g = null, at = 0, focus = null, tapped = false, wanted = null;
let ink = null, inkTried = false, size = [0, 0], now = 0, ready = false;
const slots = Array.from({ length: MAX_NODES }, () => ({ id: null, x: 0, y: .5, r: .004, vx: 0, vy: 0, vr: 0, tx: 0, ty: .5, tr: .004, lit: 0, me: 0, tl: 0, tm: 0, rose: 0 }));
const wires = Array.from({ length: MAX_LINKS }, () => ({ key: null, a: 0, b: 0, w: 0, t: 0, full: 1, t0: 0, delay: 0, o: 1, thick: .006, rose: 0 }));
const F = { body: 0, bt: 0, centre: null, N: new Float32Array(36), K: new Float32Array(36), A: new Float32Array(48), B: new Float32Array(48), C: new Float32Array(48) };
const $ = s => root.querySelector(s);

export function mountInside(el, context) { root = el; ctx = context; }
export function refreshInside() { if (root && !root.closest('.view').hidden) showInside(); }
export function insideHome() { focus = null; tapped = false; at = 0; if (root) showInside(); }
// Opens one trail, or one thing, from another tab.
export function insideOpen({ trail, thing }) { wanted = { trail, thing }; }

export function showInside() {
  const canon = ctx.canon();
  if (!canon) { root.innerHTML = '<div class="f5"><h1 class="f5-h">Loading your record.</h1></div>'; ink = null; inkTried = false; return; }
  const today = localDay(Date.now()), was = list[at]?.id;
  list = trails(canon, today); g = graph(canon, today);
  at = Math.max(0, list.findIndex(t => t.id === was));
  if (wanted) { if (wanted.trail) { at = Math.max(0, list.findIndex(t => t.id === wanted.trail)); focus = null; } if (wanted.thing && g.nodes.has(wanted.thing)) focus = wanted.thing; wanted = null; }
  if (focus && !g.nodes.has(focus)) focus = null;
  if (!list.length && !focus) focus = firstFocus(g);
  if (!$('.in-box')) {
    root.innerHTML = `<div class="f5 in5"><header class="in-top"><h1 class="f5-h" aria-live="polite"></h1><p class="f5-s"></p></header>
      <div class="in-box"><div class="vs-ink-fluid" aria-hidden="true"><canvas class="vs-ink-fluid-canvas"></canvas></div><svg class="in-wires" aria-hidden="true"></svg><div class="in-nds"></div></div>
      <div class="in-rows"></div><div class="f5-foot in-foot"></div></div>`;
    ink = null; inkTried = false;
    new ResizeObserver(() => { ready = false; place(); }).observe($('.in-box'));
    root.onclick = click;
  }
  draw();
}

/* ---------- what is on the picture ---------- */
const trail = () => (focus ? null : list[at]);
const kindRose = id => /^MED_/.test(id);

function draw() {
  const t = trail(), box = $('.in-box');
  let nodes, links, h, s;
  if (t) {
    h = t.title; s = t.say;
    nodes = t.steps.map(x => ({ id: x.id, label: x.label, state: x.state }));
    links = t.steps.slice(1).map((x, i) => { const p = t.steps[i], open = [p, x].some(y => y.state !== 'fits'); return { key: `${p.id}>${x.id}`, a: p.id, b: x.id, o: open ? 2 : 1, thick: open ? .0042 : .016, full: open ? .5 : 1, delay: i * .7 }; });
  } else if (focus) {
    const w = web(g, focus); ({ h, s } = insideSay(g, w));
    if (tapped && !s.startsWith('A few')) s = 'Going together is not proof of cause.';
    const on = new Set(w.ids), rest = [...g.nodes.keys()].filter(id => !on.has(id)).slice(0, Math.max(0, MAX_NODES - w.ids.length));
    nodes = [...w.ids, ...(w.ids.length > 1 ? [] : rest.slice(0, 5))].map(id => ({ id, label: g.nodes.get(id).label, part: g.nodes.get(id).part, state: id === focus ? 'me' : on.has(id) ? 'fits' : 'off', o: id === focus ? 0 : w.direct.includes(id) ? 1 : 2, through: w.via.find(v => v.id === id)?.through }));
    links = w.lit.map(({ l, o }) => ({ key: `${l.a}>${l.b}`, a: l.a, b: l.b, o, thick: l.type === 'seen' ? (o === 1 ? .021 : .013) : l.type === 'effect' ? (o === 1 ? .0115 : .007) : .0042, full: l.type === 'linked' ? .6 : 1, delay: o === 2 ? 1.5 : 0 }));
  } else { nodes = []; links = []; h = 'Nothing to follow yet.'; s = 'Links appear as your record grows.'; }
  $('.f5-h').textContent = h; $('.f5-s').textContent = s;
  box.dataset.mode = t ? 'trail' : 'web';
  assign(nodes, links); labels(nodes); rows(t); foot(t);
  // The picture keeps its room: with large text the rows under it go first.
  for (const need = t ? nodes.length * 34 + 10 : 205; box.clientHeight < need && $('.in-rows').lastElementChild;) $('.in-rows').lastElementChild.remove();
  place(); ink?.redraw();
  if (!inkTried && box.clientHeight) { inkTried = true; ink = mountInk($('.vs-ink-fluid'), paths, step, () => F); if (ink) { $('.in-wires').innerHTML = ''; ink.redraw(); } }
}

// A thing that stays on the picture keeps its drop, so it travels, not blinks.
let shown = [], shownLinks = [];
function assign(nodes, links) {
  shown = nodes; shownLinks = links;
  const ids = new Set(nodes.map(n => n.id));
  for (const x of slots) if (x.id && !ids.has(x.id)) x.id = null;
  for (const n of nodes) {
    let x = slots.find(y => y.id === n.id);
    if (!x) { x = slots.find(y => !y.id); if (!x) continue; x.id = n.id; x.rose = +kindRose(n.id); x.lit = 0; x.me = 0; if (ready) { x.r = .004; x.fresh = 1; } }
    x.tl = n.state === 'fits' || n.state === 'me' ? 1 : n.state === 'missing' || n.state === 'quiet' ? .3 : 0; x.tm = +(n.state === 'me');
  }
  const keys = new Set(links.map(l => l.key));
  for (const w of wires) if (w.key && !keys.has(w.key)) { w.key = null; w.w = 0; w.t = 0; }
  for (const l of links) {
    let w = wires.find(y => y.key === l.key);
    if (!w) { w = wires.find(y => !y.key); if (!w) continue; w.w = 0; }
    Object.assign(w, { key: l.key, a: slots.findIndex(x => x.id === l.a), b: slots.findIndex(x => x.id === l.b), t: l.full, o: l.o, thick: l.thick, delay: l.delay, t0: now + .3, rose: +kindRose(l.a) });
  }
}

function labels(nodes) {
  const box = $('.in-nds'), had = document.activeElement?.dataset?.n;
  const have = new Map([...box.children].map(e => [e.dataset.n, e]));
  for (const n of nodes) {
    let e = have.get(n.id);
    if (!e) { e = document.createElement('button'); e.type = 'button'; e.dataset.n = n.id; box.append(e); }
    have.delete(n.id);
    e.className = `in-nd ${n.state}`; e.innerHTML = `<span>${esc(n.label)}</span>`;
    e.setAttribute('aria-label', `${n.label}${MARK[n.state] && trail() ? `. ${MARK[n.state]}` : ''}`);
    e.disabled = !g.nodes.has(n.id) && !trail();
  }
  have.forEach(e => e.remove());
  if (had) [...box.children].find(e => e.dataset.n === had)?.focus({ preventScroll: true });
}

/* ---------- where everything sits ---------- */
function place() {
  const box = $('.in-box'), w = box?.clientWidth, h = box?.clientHeight;
  if (!w || !h) return;
  size = [w, h];
  const X = w / h / 2, put = (id, x, y, r) => { const s = slots.find(k => k.id === id); if (s) { Object.assign(s, { tx: x, ty: y, tr: r }); if (s.fresh) { s.x = x; s.y = y; s.fresh = 0; } } };
  F.bt = 0;
  if (trail()) {
    // One path, top to bottom, swinging side to side.
    const n = shown.length, swing = Math.min(X - 74 / h, .26);
    shown.forEach((x, i) => put(x.id, (i % 2 ? 1 : -1) * swing * (n < 3 ? .5 : 1), n === 1 ? .5 : .13 + i * (.74 / (n - 1)), x.state === 'fits' ? Math.min(.092, .36 / n + .01) : x.state === 'against' ? .03 : .058));
  } else if (focus) {
    const me = g.nodes.get(focus), direct = shown.filter(x => x.o === 1), far = shown.filter(x => x.o === 2);
    if (me?.part && PART_AT[me.part]) {
      F.bt = 1;
      put(focus, ...PART_AT[me.part], .088);
      const others = [...direct, ...far], L = others.filter((x, i) => kindRose(x.id) || (!others.some(y => kindRose(y.id)) && i % 2)), R = others.filter(x => !L.includes(x));
      while (L.length > R.length + 1) R.push(L.pop()); while (R.length > L.length + 1) L.push(R.pop());
      const col = (a, sx) => a.forEach((x, i) => put(x.id, sx * (X - 46 / h), a.length === 1 ? .42 : .12 + i * Math.min(.25, .76 / (a.length - 1)), x.o === 1 ? .07 : .045));
      col(L, -1); col(R, 1);
    } else {
      put(focus, 0, .48, .15);
      const taken = [[0, .48, .2]], n = direct.length, rx = Math.min(X - 46 / h, Math.max(.42, 104 / h)), ry = Math.max(.335, Math.min(n === 4 ? .5 : .38, (n === 4 ? 86 : 56) / h)); // a short box spreads wider
      const ang = { 1: [0], 2: [180, 0], 3: [205, 335, 90], 4: [218, 322, 142, 38], 5: [200, 270, 340, 140, 40] }[n] || [];
      const seats = ang.map(a => [Math.cos(a * Math.PI / 180) * rx, .48 + Math.sin(a * Math.PI / 180) * ry]).sort((p, q) => p[0] - q[0]);
      direct.slice().sort((p, q) => kindRose(q.id) - kindRose(p.id)).forEach((x, i) => { put(x.id, ...seats[i], .09); taken.push([...seats[i], .13]); });
      const spots = []; for (const sx of [-1, -.5, 0, .5, 1]) for (const y of [.06, .27, .48, .69, .9]) if (Math.abs(sx) === 1 || y < .1 || y > .8) spots.push([sx * (X - 42 / h), y]);
      for (const x of far.concat(shown.filter(y => y.state === 'off'))) {
        const near = slots.find(s => s.id && s.id === x.through) || { tx: 0, ty: .9 };
        let best = spots[0], bs = 1e9;
        for (const p of spots) { let c = Math.hypot(p[0] - near.tx, p[1] - near.ty); for (const t of taken) { const dx = Math.abs(p[0] - t[0]), dy = Math.abs(p[1] - t[1]); if (dx < 78 / h && dy < 50 / h) c += 9; if (Math.hypot(dx, dy) < t[2] + .05) c += 5; } if (c < bs) { bs = c; best = p; } }
        put(x.id, ...best, x.state === 'off' ? .02 : .055); taken.push([...best, .06]);
      }
    }
  }
  slots.forEach(s => { if (!s.id) Object.assign(s, { tx: 9, x: 9, tr: .004, r: .004, tl: 0, tm: 0, lit: 0, me: 0, vx: 0, vy: 0, vr: 0 }); });
  if (!ready || calm.matches || !ink) {
    ready = true;
    slots.forEach(s => Object.assign(s, { x: s.tx, y: s.ty, r: s.tr, lit: s.tl, me: s.tm, vx: 0, vy: 0, vr: 0 }));
    wires.forEach(w => { w.w = w.t; }); F.body = F.bt; paint(now); if (ink) ink.redraw();
  }
}

/* ---------- motion ---------- */
const bow = (a, b, i) => { const dx = b.x - a.x, dy = b.y - a.y, k = i % 2 ? .16 : -.16; return [(a.x + b.x) / 2 - dy * k, (a.y + b.y) / 2 + dx * k + 1e-3]; };
function step(dt, t) {
  now = t;
  const K = 90, C = 2 * .72 * Math.sqrt(K), d = dt / 4;
  for (let k = 0; k < 4; k++) for (const n of slots) if (n.id) { n.vx += ((n.tx - n.x) * K - n.vx * C) * d; n.x += n.vx * d; n.vy += ((n.ty - n.y) * K - n.vy * C) * d; n.y += n.vy * d; n.vr += ((n.tr - n.r) * K - n.vr * C) * d; n.r += n.vr * d; }
  const e = 1 - Math.exp(-dt * 5);
  for (const n of slots) { n.lit += (n.tl - n.lit) * e; n.me += (n.tm - n.me) * e; }
  for (const w of wires) w.w += (w.t - w.w) * (1 - Math.exp(-dt * (w.t ? 3.2 : 9)));
  F.body += (F.bt - F.body) * (1 - Math.exp(-dt * 3));
  paint(t);
}
function paint(t) {
  const [w, h] = size; if (!w) return;
  const a = calm.matches ? 0 : 1;
  const where = slots.map((n, i) => ({ x: n.x + a * .006 * Math.sin(t * .7 + i * 2.1), y: n.y + a * .007 * Math.sin(t * .9 + i * 1.3) }));
  const els = $('.in-nds').children;
  slots.forEach((n, i) => {
    F.N.set([where[i].x, where[i].y, Math.max(.004, n.r)], i * 3); F.K.set([n.rose, n.lit, n.me], i * 3);
    if (n.id) for (const e of els) if (e.dataset.n === n.id) e.style.transform = `translate(${w / 2 + where[i].x * h}px,${where[i].y * h}px) translate(-50%,-50%)`;
  });
  wires.forEach((x, i) => {
    if (!x.key || x.a < 0 || x.b < 0) { F.A.set([9, 9, 0], i * 3); F.B.set([9.1, 9, 0], i * 3); F.C.set([9.05, 9, .001], i * 3); return; }
    const p = where[x.a], q = where[x.b], c = bow(p, q, i);
    F.A.set([p.x, p.y, x.w], i * 3); F.B.set([q.x, q.y, x.rose], i * 3); F.C.set([c[0], c[1], x.thick], i * 3);
  });
  const m = slots.findIndex(n => n.id && n.tm);
  F.centre = m < 0 ? null : [where[m].x * h / w + .5, where[m].y, slots[m].r];
  if (!ink) $('.in-wires').innerHTML = `${wires.map((x, i) => (x.key && x.a >= 0 && x.b >= 0 ? `<line class="${x.rose ? 'r' : ''}" x1="${w / 2 + where[x.a].x * h}" y1="${where[x.a].y * h}" x2="${w / 2 + where[x.b].x * h}" y2="${where[x.b].y * h}" stroke-width="${x.thick > .012 ? 7 : x.thick > .006 ? 4 : 2}"${x.o === 2 ? ' stroke-dasharray="2 7"' : ''}/>` : '')).join('')}${slots.map((n, i) => (n.id ? `<circle class="${n.rose ? 'r' : ''}" cx="${w / 2 + where[i].x * h}" cy="${where[i].y * h}" r="${n.r * h}" opacity="${.25 + .75 * n.tl}"/>` : '')).join('')}`;
}
const paths = () => {
  const [w, h] = size, u = v => v * h / w + .5, o = [];
  wires.forEach((x, i) => { if (x.key && x.t && x.w > .3) { const j = i * 3; o.push({ a: [u(F.A[j]), F.A[j + 1]], b: [u(F.B[j]), F.B[j + 1]], c: [u(F.C[j]), F.C[j + 1]], rose: x.rose > .5, w: x.o === 1 ? (x.thick > .01 ? 1.15 : .8) : .6, delay: x.delay + .13 * (i % 5), t0: x.t0 }); } });
  return o;
};

/* ---------- the lines under the picture ---------- */
const dots = h => { const n = Math.min(10, h.all), on = Math.round(h.n / h.all * n); return `<span class="in-dots" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i${i < on ? ' class="h"' : ''}></i>`).join('')}</span>`; };
const linkText = (l) => (l.type === 'seen' ? `${dots(hitFor(l, focus))}<small>${hitFor(l, focus).n} of ${hitFor(l, focus).all} days</small>` : `<small>${esc(l.type === 'effect' ? l.row.plain : 'Looked at together')}</small>`);
const other = (l, id) => (l.a === id ? l.b : l.a);
const room = () => (innerHeight < 620 ? 2 : innerHeight < 700 ? 3 : 4);

function rows(t) {
  const box = $('.in-rows');
  if (t) {
    const order = { missing: 0, against: 1 }, lead = t.steps.slice().sort((a, b) => (order[a.state] ?? (a.id === t.fresh?.id ? 0 : 2)) - (order[b.state] ?? (b.id === t.fresh?.id ? 0 : 2)));
    const pick = t.steps.length > room() ? t.steps.filter(x => lead.slice(0, room()).includes(x)) : t.steps;
    box.innerHTML = pick.map(x => `<button type="button" class="in-row" data-step="${esc(x.id)}"><i class="in-st ${x.state}"></i><b>${esc(x.label)}</b><small>${esc(x.fact)}</small></button>`).join('');
    return;
  }
  const w = focus ? web(g, focus) : { all: [] };
  const n = w.all.length > room() ? room() - 1 : room();
  box.innerHTML = w.all.slice(0, n).map((l, i) => `<button type="button" class="in-row" data-link="${i}"><i class="in-ln ${l.type}"></i><b>${esc(g.nodes.get(other(l, focus)).label)}</b><em>${linkText(l)}</em></button>`).join('')
    + (w.all.length > n ? `<button type="button" class="in-row more" data-all><i></i><b>All ${w.all.length}</b><small>›</small></button>` : '');
}

function foot(t) {
  const onList = t?.ask && (ctx.canon().questions || []).some(q => q.question === t.ask && q.status !== 'answered');
  $('.in-foot').innerHTML = t
    ? `<button class="f5-btn lite" data-next ${list.length < 2 ? 'disabled' : ''} aria-label="Next trail, ${at + 1} of ${list.length}">${at + 1} of ${list.length} ›</button><button class="f5-btn" data-why>${onList ? 'On your list ✓' : 'Follow it up'}</button>`
    : `${list.length ? '<button class="f5-btn lite" data-trails>Trails</button>' : ''}<button class="f5-btn" data-choose ${g.nodes.size ? '' : 'disabled'}>Choose a thing</button>`;
}

/* ---------- taps ---------- */
function follow(id) { if (!g.nodes.has(id)) return false; focus = id; tapped = true; draw(); return true; }
function click(e) {
  const t = e.target, q = s => t.closest(s);
  const n = q('[data-n]');
  if (n) { const tr = trail(); if (!follow(n.dataset.n) && tr) stepSheet(tr, tr.steps.find(x => x.id === n.dataset.n)); return; }
  const st = q('[data-step]'); if (st) { const tr = trail(); return stepSheet(tr, tr.steps.find(x => x.id === st.dataset.step)); }
  const l = q('[data-link]'); if (l) return linkSheet(web(g, focus).all[+l.dataset.link]);
  if (q('[data-all]')) return allSheet();
  if (q('[data-next]')) { at = (at + 1) % list.length; return draw(); }
  if (q('[data-trails]')) { focus = null; return draw(); }
  if (q('[data-why]')) return trailSheet(trail());
  if (q('[data-choose]')) return chooseSheet();
}

const srcHtml = row => { const s = sourcesFor(row, ctx.canon().sources || []).slice(0, 3); return s.length ? `<p class="in-src">${s.map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>`).join('')}</p>` : ''; };

// The whole trail in words: what it asks, what would settle it, one button.
export function trailSheet(t, context = ctx) {
  if (context && !ctx) ctx = context;
  const onList = (ctx.canon().questions || []).some(q => q.question === t.ask && q.status !== 'answered');
  ctx.openSheet(`<p class="kicker">A trail to test</p><h3>${esc(t.title)}</h3>
    ${t.plain ? `<p>${esc(t.plain)}</p>` : ''}
    <div class="in-cells" data-pages="Trail">${t.against ? `<div class="in-cell"><small>What does not fit</small><b>${esc(t.against)}</b></div>` : ''}${t.settle ? `<div class="in-cell"><small>What would settle it</small><b>${esc(t.settle)}</b>${t.owner ? `<span>${esc(t.owner)}</span>` : ''}</div>` : ''}
    ${t.ask ? `<div class="in-cell"><small>What to ask</small><b>${esc(t.ask)}</b></div>` : ''}
    <p class="f5-note">A question for your doctor, never an answer. Keep taking your tablets as they were prescribed.</p>
    ${srcHtml(t.row)}</div>
    ${t.ask ? `<button class="f5-btn" data-add ${onList ? 'disabled' : ''}>${onList ? 'On your list ✓' : 'Add to my next visit'}</button>` : ''}`, (sheet, close) => {
    const b = sheet.querySelector('[data-add]');
    if (b) b.onclick = async () => { b.disabled = true; await addToVisit(ctx, t.ask, t.owner || 'her doctor'); close(); ctx.refresh(); };
  });
}

function stepSheet(t, s) {
  if (!s) return;
  const more = trailsThrough(list, s.id).filter(x => x.id !== t.id).slice(0, 3);
  ctx.openSheet(`<p class="kicker">${esc(MARK[s.state])}</p><h3>${esc(s.label)}</h3><p>${esc(s.fact)}.</p>
    ${s.unsure ? '<p class="f5-note">Your list and your last written prescription differ here. Worth checking the strip.</p>' : ''}
    ${s.state === 'missing' && t.settle ? `<div class="in-cell"><small>What would settle it</small><b>${esc(t.settle)}</b>${t.owner ? `<span>${esc(t.owner)}</span>` : ''}</div>` : ''}
    ${more.length ? `<div class="in-more"><small>Also on</small>${more.map(x => `<button type="button" data-t="${esc(x.id)}">${esc(x.title)}<span>›</span></button>`).join('')}</div>` : ''}
    ${g.nodes.has(s.id) ? '<button class="f5-btn" data-f>See everything it touches</button>' : ''}`, (sheet, close) => {
    sheet.addEventListener('click', e => {
      const x = e.target.closest('[data-t]'); if (x) { close(); at = list.findIndex(y => y.id === x.dataset.t); return draw(); }
      if (e.target.closest('[data-f]')) { close(); follow(s.id); }
    });
  });
}

function linkSheet(l) {
  const id = other(l, focus), n = g.nodes.get(id), m = g.nodes.get(focus);
  const ask = l.row?.askPlain || '';
  ctx.openSheet(`<p class="kicker">${l.type === 'seen' ? 'Seen in your days' : l.type === 'effect' ? 'Known effect' : 'Looked at together'}</p><h3>${esc(m.label)} and ${esc(/^[A-Z][a-z]/.test(n.label) && n.kind !== 'med' ? n.label.charAt(0).toLowerCase() + n.label.slice(1) : n.label)}</h3>
    <p>${esc(l.type === 'seen' ? seenLine(g, l, focus) : l.row.plain)}</p><p class="f5-note">Going together is not proof of cause.</p>${l.row ? srcHtml(l.row) : ''}
    <div class="f5-two"><button class="f5-btn lite" data-f>Follow it</button>${ask ? '<button class="f5-btn" data-add>Add to my next visit</button>' : ''}</div>`, (sheet, close) => {
    sheet.querySelector('[data-f]').onclick = () => { close(); follow(id); };
    const b = sheet.querySelector('[data-add]'); if (b) b.onclick = async () => { b.disabled = true; await addToVisit(ctx, ask); close(); };
  });
}

const pageRows = r => `<div class="in-list" data-pages="Things">${r.join('')}</div>`;
function allSheet() {
  const all = web(g, focus).all;
  ctx.openSheet(`<p class="kicker">Everything that touches it</p><h3>${esc(g.nodes.get(focus).label)}</h3>${pageRows(all.map((l, i) => `<button type="button" data-i="${i}"><span>${esc(g.nodes.get(other(l, focus)).label)}</span><small>${esc(l.type === 'seen' ? `${hitFor(l, focus).n} of ${hitFor(l, focus).all} days` : l.type === 'effect' ? l.row.plain : 'Looked at together')}</small></button>`))}`, (sheet, close) => {
    sheet.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { close(); linkSheet(all[+b.dataset.i]); } });
  });
}
function chooseSheet() {
  ctx.openSheet(`<p class="kicker">Follow one thing</p><h3>Where shall we start?</h3>${pageRows(choices(g).flatMap(([h, xs]) => xs.map(x => `<button type="button" data-id="${esc(x.id)}"><span>${esc(x.label)}</span><small>${esc(x.n ? `${x.n} ${x.n === 1 ? 'link' : 'links'}` : h)}</small></button>`)))}`, (sheet, close) => {
    sheet.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) { close(); follow(b.dataset.id); } });
  });
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => root?.querySelector('.vs-ink-fluid')?.dispatchEvent(new Event('vs-ink-fluid:refresh')));
