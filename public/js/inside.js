// Inside (five tabs, approved by Krish 25 Dec 2026; it replaces the Map). It
// opens on a trail: a question, and the pieces of her record that lead to it,
// drawn as one living path, with the missing piece left open (trails-model.js).
// Tap a piece and the picture turns to everything that touches it
// (inside-model.js). The move itself says something: she travels along the
// thread she tapped, the reason written on it; what both things share stays,
// the rest drains back, and each new thing grows out of what it is joined to.
// The liquid is ink.js; without WebGL plain lines carry it.
import { whatOf, under } from './test-names.js';
import { mountInk } from './ink.js';
import { graph, web, insideSay, hitFor, seenLine, firstFocus, choices, whyLine, ASK_BOTH, NOT_CAUSE, MAX_NODES, MAX_LINKS } from './inside-model.js';
import { trails, trailsThrough } from './trails-model.js';
import { sourcesFor } from './evidence.js';
import { addToVisit } from './todo.js';
import { localDay } from './dipti-model.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const PART_AT = { tooth: [0, .205], liver: [-.075, .495], tummy: [-.02, .715] };
export const MARK = { fits: 'In your record', against: 'Does not match', missing: 'Needs checking', quiet: 'Not clear yet' };

let root, ctx, list = [], g = null, at = 0, focus = null, tapped = false, wanted = null;
let ink = null, inkTried = false, size = [0, 0], top = 0, now = 0, ready = false;
let from = null, key = '', clk = 0, last = 0, raf = 0, T = new Map(), buds = [], late = [], why = null;
const GROW = .7, EACH = .09, SAY = 2.1; // seconds: new things start, one by one, and how long the reason stays
const slots = Array.from({ length: MAX_NODES }, () => ({ id: null, x: 0, y: .5, r: .004, vx: 0, vy: 0, vr: 0, tx: 0, ty: .5, tr: .004, lit: 0, me: 0, tl: 0, tm: 0, rose: 0, k: 90, z: .72, bye: 0 }));
const wires = Array.from({ length: MAX_LINKS }, () => ({ key: null, a: 0, b: 0, w: 0, t: 0, full: 1, t0: 0, delay: 0, o: 1, thick: .006, to: .006, rose: 0 }));
const F = { body: 0, bt: 0, centre: null, N: new Float32Array(36), K: new Float32Array(36), A: new Float32Array(48), B: new Float32Array(48), C: new Float32Array(48) };
const $ = s => root.querySelector(s);

export function mountInside(el, context) { root = el; ctx = context; }
export function refreshInside() { if (root && !root.closest('.view').hidden) showInside(); }
export function insideHome() { focus = null; from = null; tapped = false; at = 0; if (root) showInside(); }
// Opens one trail, or one thing, from another tab.
export function insideOpen({ trail, thing }) { wanted = { trail, thing }; }

export function showInside() {
  const canon = ctx.canon();
  if (!canon) { root.innerHTML = '<div class="f5"><h1 class="f5-h">Loading your record.</h1></div>'; ink = null; inkTried = false; return; }
  const today = localDay(Date.now()), was = list[at]?.id;
  list = trails(canon, today); g = graph(canon, today);
  at = Math.max(0, list.findIndex(t => t.id === was));
  if (wanted) { if (wanted.trail) { at = Math.max(0, list.findIndex(t => t.id === wanted.trail)); focus = null; } from = null; if (wanted.thing && g.nodes.has(wanted.thing)) focus = wanted.thing; wanted = null; }
  if (focus && !g.nodes.has(focus)) focus = null; if (from && !g.nodes.has(from)) from = null;
  if (!list.length && !focus) focus = firstFocus(g);
  if (!$('.in-box')) {
    root.innerHTML = `<div class="f5 in5"><header class="in-top"><h1 class="f5-h" aria-live="polite"></h1><p class="f5-s"></p></header>
      <div class="in-box"><div class="vs-ink-fluid" aria-hidden="true"><canvas class="vs-ink-fluid-canvas"></canvas></div><svg class="in-wires" aria-hidden="true"></svg><div class="in-nds"></div><p class="in-why" aria-hidden="true"></p></div>
      <div class="in-rows"></div><div class="f5-foot in-foot"></div></div>`;
    ink = null; inkTried = false; ready = false; key = '';
    new ResizeObserver(resized).observe($('.in-box'));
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
    nodes = t.steps.map(x => ({ id: x.id, label: x.label, what: what(x.id, x.label), state: x.state }));
    links = t.steps.slice(1).map((x, i) => { const p = t.steps[i], open = [p, x].some(y => y.state !== 'fits'); return { key: `${p.id}>${x.id}`, a: p.id, b: x.id, o: open ? 2 : 1, thick: open ? .0042 : .016, full: open ? .5 : 1, delay: i * .7 }; });
  } else if (focus) {
    const w = web(g, focus, from); ({ h, s } = insideSay(g, w, from));
    const on = new Set(w.ids), rest = [...g.nodes.keys()].filter(id => !on.has(id)).slice(0, Math.max(0, MAX_NODES - w.ids.length));
    nodes = [...w.ids, ...(w.ids.length > 1 ? [] : rest.slice(0, 5))].map(id => ({ id, label: g.nodes.get(id).label.replace(/\s*\([^)]*\)\s*$/, ''), what: id === focus || (w.direct.includes(id) && !/^COND_/.test(id)) ? what(id, g.nodes.get(id).label) : '', part: g.nodes.get(id).part, state: id === focus ? 'me' : on.has(id) ? 'fits' : 'off', o: id === focus ? 0 : w.direct.includes(id) ? 1 : 2, through: w.via.find(v => v.id === id)?.through }));
    links = w.lit.map(({ l, o }) => ({ key: `${l.a}>${l.b}`, a: l.a, b: l.b, o, thick: l.type === 'seen' ? (o === 1 ? .021 : .013) : l.type === 'effect' ? (o === 1 ? .0115 : .007) : .0042, full: l.type === 'linked' ? .6 : 1, delay: o === 2 ? 1.5 : 0 }));
  } else { nodes = []; links = []; h = 'No links yet.'; s = 'They show up here as you add more to your record.'; }
  const k = t ? `t:${t.id}` : `w:${focus}`, turn = k !== key && !!key && ready; key = k;
  $('.f5-h').textContent = h; $('.f5-s').textContent = s;
  box.dataset.mode = t ? 'trail' : 'web';
  rows(t); foot(t);
  // The picture keeps its room: with large text the rows under it go first.
  for (const need = t ? nodes.length * 34 + 10 : 205; box.clientHeight < need && $('.in-rows').lastElementChild;) $('.in-rows').lastElementChild.remove();
  if (turn && !calm.matches) for (const e of [$('.f5-h'), $('.f5-s'), ...$('.in-rows').children]) come(e, e.matches('.in-row') ? 200 + 55 * [...e.parentNode.children].indexOf(e) : 60);
  T = seats(nodes, turn); assign(nodes, links, turn && !calm.matches); place(); run();
  if (!inkTried && box.clientHeight) { inkTried = true; ink = mountInk($('.vs-ink-fluid'), paths, step, () => F); if (ink) { $('.in-wires').innerHTML = ''; ink.redraw(); } }
}

const come = (e, delay) => e.animate?.([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
const slotOf = id => slots.find(x => x.id === id && !x.bye);
const lights = n => ({ tl: n.state === 'fits' || n.state === 'me' ? 1 : n.state === 'missing' || n.state === 'quiet' ? .3 : 0, tm: +(n.state === 'me') });

// A thing that stays keeps its drop and travels. One that goes drains into the
// neighbour that stays. One that comes waits, then grows out of what it joins.
let shown = [], shownLinks = [];
function assign(nodes, links, move) {
  const ids = new Set(nodes.map(n => n.id)), hub = slots.find(x => x.id && !x.bye && x.tm)?.id;
  buds = []; late = []; why = null;
  for (const x of slots) if (x.id && !x.bye && !ids.has(x.id)) {
    const l = shownLinks.filter(y => y.a === x.id || y.b === x.id).map(y => (y.a === x.id ? y.b : y.a)), to = [focus, hub, ...l].find(y => y && l.includes(y) && ids.has(y));
    Object.assign(x, { bye: 1, into: to || null, tr: .001, tl: 0, tm: 0, k: 90, z: 1, end: clk + .6 });
    if (!move) x.id = null;
  }
  shown = nodes; shownLinks = links;
  // Each new thing's parent: the thing already there that it is joined to.
  const there = new Set(slots.filter(x => x.id && !x.bye).map(x => x.id)), wait = nodes.filter(n => !there.has(n.id));
  if (!there.has(focus) && ids.has(focus)) wait.sort((a, b) => (b.id === focus) - (a.id === focus));
  let i = 0;
  for (let went = 1; wait.length && went;) {
    went = 0;
    for (const n of [...wait]) {
      const p = links.find(l => (l.a === n.id && there.has(l.b)) || (l.b === n.id && there.has(l.a)));
      if (!p && there.size && wait.some(y => y !== n && links.some(l => (l.a === n.id && l.b === y.id) || (l.b === n.id && l.a === y.id))) && went === 0 && n !== wait[wait.length - 1]) continue;
      buds.push({ n, up: p ? (p.a === n.id ? p.b : p.a) : null, at: clk + (move ? (there.size ? GROW : .15) + EACH * i++ : 0) });
      there.add(n.id); wait.splice(wait.indexOf(n), 1); went = 1;
    }
  }
  for (const n of nodes) { const x = slotOf(n.id); if (x) Object.assign(x, lights(n), move ? { k: 34, z: .92 } : {}); }
  const keys = new Set(links.map(l => l.key));
  for (const w of wires) if (w.key && !keys.has(w.key)) { w.t = 0; w.gone = 1; if (!move) w.key = null; }
  const trip = move && focus && links.find(l => [l.a, l.b].includes(focus) && [l.a, l.b].includes(from));
  for (const l of links) {
    const w = wires.find(y => y.key === l.key && !y.gone), full = l === trip ? { thick: Math.max(l.thick * 1.7, .017), to: l.thick } : { to: l.thick };
    if (w) Object.assign(w, { t: l.full, o: l.o, delay: 0 }, full); else late.push({ l, full });
  }
  labels(nodes);
  if (trip) sayWhy(web(g, focus, from).all.find(l => l.a === from || l.b === from));
  if (!move) born();
}

// Things whose moment has come take a free drop; a thread follows its two ends.
function born() {
  for (const x of slots) if (x.bye && x.id && clk >= x.end) Object.assign(x, { id: null, bye: 0 });
  for (const w of wires) if (w.gone && (w.w < .03 || !slots[w.a]?.id || !slots[w.b]?.id)) Object.assign(w, { key: null, w: 0, gone: 0 });
  buds = buds.filter(b => {
    if (clk < b.at) return true;
    const x = slots.find(y => !y.id); if (!x) return true;
    const p = slotOf(b.up), to = T.get(b.n.id) || { tx: 0, ty: .5, tr: .05 };
    Object.assign(x, { id: b.n.id, bye: 0, rose: +kindRose(b.n.id), lit: ready ? 1 : 0, me: 0, vx: 0, vy: 0, vr: 0, r: .004, k: 60, z: .78, ...lights(b.n), ...to, x: p ? p.x : to.tx, y: p ? p.y : to.ty });
    const e = labelOf(b.n.id); if (e) e.classList.remove('wait');
    return false;
  });
  late = late.filter(({ l, full }) => {
    const a = slots.findIndex(x => x.id === l.a && !x.bye), b = slots.findIndex(x => x.id === l.b && !x.bye); if (a < 0 || b < 0) return true;
    const w = wires.find(y => !y.key); if (!w) return true;
    Object.assign(w, { key: l.key, a, b, w: 0, t: l.full, o: l.o, thick: l.thick, delay: l.delay, t0: now + .3, rose: +kindRose(l.a), gone: 0 }, full);
    return false;
  });
}

const labelOf = id => [...$('.in-nds').children].find(e => e.dataset.n === id && !e.classList.contains('bye'));
function labels(nodes) {
  const box = $('.in-nds'), had = document.activeElement?.dataset?.n;
  const have = new Map([...box.children].filter(e => !e.classList.contains('bye')).map(e => [e.dataset.n, e]));
  for (const n of nodes) {
    let e = have.get(n.id);
    if (!e) { e = document.createElement('button'); e.type = 'button'; e.dataset.n = n.id; e.innerHTML = '<span></span>'; box.append(e); }
    have.delete(n.id);
    e.className = `in-nd ${n.state}${buds.some(b => b.n.id === n.id) && buds[0].at > clk ? ' wait' : ''}`;
    const html = `<u>${esc(n.label)}</u>${under(n.what)}`; if (e.said !== html) { e.said = html; e.firstChild.innerHTML = html; }
    e.setAttribute('aria-label', `${n.label}${n.what ? `, ${n.what}` : ''}${MARK[n.state] && trail() ? `. ${MARK[n.state]}` : ''}`);
    e.disabled = !g.nodes.has(n.id) && !trail();
  }
  have.forEach(e => { e.classList.add('bye'); e.disabled = true; setTimeout(() => e.remove(), ready && !calm.matches ? 220 : 0); });
  if (had) labelOf(had)?.focus({ preventScroll: true });
}

// The reason, written on the thread she is travelling, clear of the names.
function sayWhy(l) {
  const e = $('.in-why'), a = T.get(from), b = T.get(focus), [, h] = size; if (!l || !a || !b || !h) return;
  e.textContent = whyLine(l, focus);
  const hw = e.offsetWidth / 2 / h, hh = e.offsetHeight / 2 / h, X = size[0] / h / 2 - hw - 6 / h, m = [(a.tx + b.tx) / 2, (a.ty + b.ty) / 2];
  let best = null, bs = 1e9;
  for (const dx of [0, -.12, .12, -.24, .24]) for (const dy of [0, -.12, .12, -.2, .2, -.28, .28]) {
    const x = Math.max(-X, Math.min(X, m[0] + dx)), y = Math.max(hh, Math.min(1 - hh, m[1] + dy)); let c = Math.hypot(x - m[0], y - m[1]) * 4;
    for (const [id, n] of T) { const w = (labelOf(id)?.offsetWidth || 90) / 2 / h, ox = hw + w - Math.abs(x - n.tx), oy = hh + 16 / h - Math.abs(y - n.ty); if (ox > 0 && oy > 0) c += id === from || id === focus ? 4 : 1; }
    if (c < bs) { bs = c; best = [x, y]; }
  }
  why = { x: best[0], y: best[1], end: clk + SAY }; e.classList.add('on');
}

/* ---------- where everything sits ---------- */
// The box changed height (a longer headline): every drop keeps its place on the
// screen and glides on from there. Only a turned phone starts afresh.
function resized() {
  const box = $('.in-box'), w = box?.clientWidth, h = box?.clientHeight; if (!w || !h) { ready = false; return; }
  const y0 = box.getBoundingClientRect().top;
  if (ready && size[0] === w && size[1] !== h) { const k = size[1] / h, d = (top - y0) / h; for (const s of slots) { s.x *= k; s.y = s.y * k + d; s.r *= k; } } else if (size[0] !== w) ready = false;
  size = [w, h]; top = y0; T = seats(shown); place(); run();
}
function seats(nodes, turn) {
  const box = $('.in-box'), w = box?.clientWidth, h = box?.clientHeight, out = new Map();
  if (!w || !h) return out;
  if (!ready) { size = [w, h]; top = box.getBoundingClientRect().top; }
  const X = w / h / 2, put = (id, x, y, r) => out.set(id, { tx: x, ty: y, tr: r });
  F.bt = 0;
  if (trail()) {
    // One path, top to bottom, swinging side to side.
    const n = nodes.length, swing = Math.min(X - 74 / h, .26);
    nodes.forEach((x, i) => put(x.id, (i % 2 ? 1 : -1) * swing * (n < 3 ? .5 : 1), n === 1 ? .5 : .13 + i * (.74 / (n - 1)), x.state === 'fits' ? Math.min(.092, .36 / n + .01) : x.state === 'against' ? .03 : .058));
  } else if (focus) {
    const me = g.nodes.get(focus), direct = nodes.filter(x => x.o === 1), far = nodes.filter(x => x.o === 2), part = PART_AT[me?.part];
    // As if the picture slid under her finger: where each thing now on it would
    // land once the tapped one reaches the middle. New seats go by that.
    const mine = slotOf(focus), aim = part || [0, .48], land = id => { if (!turn) { const t = T.get(id); return t && [t.tx, t.ty]; } const s = slotOf(id); return s && [mine ? s.x - mine.x + aim[0] : s.x, mine ? s.y - mine.y + aim[1] : s.y]; };
    if (part) {
      F.bt = 1;
      put(focus, ...part, .088);
      // Tablets on the left, what they touch on the right, each second step
      // right under the thing it comes through, so threads stay on their side.
      const order = direct.slice().sort((p, q) => (land(p.id)?.[1] ?? .5) - (land(q.id)?.[1] ?? .5)), fam = x => [x, ...far.filter(y => y.through === x.id)], some = direct.some(y => kindRose(y.id)) && direct.some(y => !kindRose(y.id));
      const L = [], R = []; order.forEach((x, i) => (some ? (kindRose(x.id) ? L : R) : i % 2 ? L : R).push(fam(x)));
      const len = a => a.reduce((n, x) => n + x.length, 0);
      for (const [a, b] of [[L, R], [R, L]]) for (let i = a.length - 1; i >= 0 && a.length > 1; i--) if (a[i][0].id !== from && len(a) - len(b) > a[i].length) b.push(...a.splice(i, 1)); // she never crosses what she came from
      const col = (a, sx) => a.flat().forEach((x, i, { length }) => put(x.id, sx * (X - (x.o === 1 ? 50 : 42) / h), length === 1 ? .42 : .1 + i * Math.min(.25, .8 / (length - 1)), x.o === 1 ? .07 : .042));
      col(L, -1); col(R, 1);
    } else {
      put(focus, 0, .48, .15);
      const taken = [[0, .48, .2]], n = direct.length, rx = Math.min(X - 46 / h, Math.max(.42, 104 / h)), ry = Math.max(.335, Math.min(n === 4 ? .5 : .38, (n === 4 ? 86 : 56) / h)); // a short box spreads wider
      const ang = { 1: [0], 2: [180, 0], 3: [205, 335, 90], 4: [218, 322, 142, 38], 5: [200, 270, 340, 140, 40] }[n] || [];
      const free = ang.map(a => [Math.cos(a * Math.PI / 180) * rx, .48 + Math.sin(a * Math.PI / 180) * ry]).sort((p, q) => p[0] - q[0]);
      // The five nearest seats overall; a new tablet leans left, as before.
      const cost = (x, p) => { const at = land(x.id); return at ? Math.hypot(at[0] - p[0], at[1] - p[1]) * 3 : kindRose(x.id) ? p[0] * .5 : 0; };
      let best = null, bs = 1e9;
      (function sit(i, left, got, c) { if (c >= bs) return; if (i === n) { bs = c; best = got; return; } left.forEach((p, j) => sit(i + 1, left.filter((_, k) => k !== j), [...got, p], c + cost(direct[i], p))); })(0, free, [], 0);
      direct.forEach((x, i) => { put(x.id, ...best[i], .09); taken.push([...best[i], .13]); });
      const spots = []; for (const sx of [-1, -.5, 0, .5, 1]) for (const y of [.06, .27, .48, .69, .9]) if (Math.abs(sx) === 1 || y < .1 || y > .8) spots.push([sx * (X - 42 / h), y]);
      for (const x of far.concat(nodes.filter(y => y.state === 'off'))) {
        const near = out.get(x.through) || { tx: 0, ty: .9 };
        let best = spots[0], bs = 1e9;
        for (const p of spots) { let c = Math.hypot(p[0] - near.tx, p[1] - near.ty); for (const t of taken) { const dx = Math.abs(p[0] - t[0]), dy = Math.abs(p[1] - t[1]); if (dx < 78 / h && dy < 50 / h) c += 9; if (Math.hypot(dx, dy) < t[2] + .05) c += 5; } if (c < bs) { bs = c; best = p; } }
        put(x.id, ...best, x.state === 'off' ? .02 : .055); taken.push([...best, .06]);
      }
    }
  }
  return out;
}
function place() {
  if (!size[0]) return;
  slots.forEach(s => { if (s.id && !s.bye && T.has(s.id)) Object.assign(s, T.get(s.id)); });
  if (!ready || calm.matches) {
    buds.forEach(b => { b.at = -1; }); slots.forEach(s => { if (s.bye) s.end = -1; }); why = null; $('.in-why').classList.remove('on');
    wires.forEach(w => { if (w.gone) w.w = 0; }); born(); born(); if (T.size) ready = true;
    slots.forEach(s => Object.assign(s, { x: s.tx, y: s.ty, r: s.tr, lit: s.tl, me: s.tm, vx: 0, vy: 0, vr: 0 }));
    wires.forEach(w => { w.w = w.t; w.thick = w.to; }); F.body = F.bt; paint(now); if (ink) ink.redraw();
  } else paint(now);
}

/* ---------- motion ---------- */
const bow = (a, b, i) => { const dx = b.x - a.x, dy = b.y - a.y, k = i % 2 ? .16 : -.16; return [(a.x + b.x) / 2 - dy * k, (a.y + b.y) / 2 + dx * k + 1e-3]; };
// Without the liquid the plain lines need their own clock while things move.
function run() { if (ink || calm.matches || raf || !ready) return; const f = () => { raf = 0; step(0, now + 1 / 60); if (!ink && (buds.length || late.length || why || slots.some(s => s.id && (s.bye || Math.hypot(s.vx, s.vy, s.vr) > .004)) || wires.some(w => w.key && Math.abs(w.w - w.t) > .02))) raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); }
function step(_, t) {
  // Real time, so a slow phone sees the same journey in fewer frames.
  const at = performance.now() / 1000, dt = Math.min(.12, last ? at - last : 1 / 60); last = at; clk += dt; now = t;
  born();
  const m = Math.max(4, Math.ceil(dt * 240)), d = dt / m;
  for (const n of slots) if (n.id) {
    const p = n.bye && n.into ? slotOf(n.into) : null; if (p) { n.tx = p.x; n.ty = p.y; } else if (n.bye) { n.tx = n.x; n.ty = n.y; }
    const K = n.k, C = 2 * n.z * Math.sqrt(K);
    for (let k = 0; k < m; k++) { n.vx += ((n.tx - n.x) * K - n.vx * C) * d; n.x += n.vx * d; n.vy += ((n.ty - n.y) * K - n.vy * C) * d; n.y += n.vy * d; n.vr += ((n.tr - n.r) * K - n.vr * C) * d; n.r += n.vr * d; }
  } else { n.x = 9; n.r = .004; n.lit = 0; n.me = 0; }
  const e = 1 - Math.exp(-dt * 5);
  for (const n of slots) if (n.id) { n.lit += ((n.bye ? 1 : n.tl) - n.lit) * e; n.me += (n.tm - n.me) * e; }
  for (const w of wires) { w.w += (w.t - w.w) * (1 - Math.exp(-dt * (w.t ? 4.5 : 7))); if (!why || clk > why.end - 1) w.thick += (w.to - w.thick) * (1 - Math.exp(-dt * 2.5)); }
  F.body += (F.bt - F.body) * (1 - Math.exp(-dt * 3));
  if (why && clk > why.end) { why = null; $('.in-why')?.classList.remove('on'); }
  paint(t);
}
function paint(t) {
  const [w, h] = size; if (!w) return;
  const a = calm.matches ? 0 : 1;
  const where = slots.map((n, i) => ({ x: n.x + a * .006 * Math.sin(t * .7 + i * 2.1), y: n.y + a * .007 * Math.sin(t * .9 + i * 1.3) }));
  const els = $('.in-nds').children;
  slots.forEach((n, i) => {
    F.N.set([where[i].x, where[i].y, Math.max(.004, n.r)], i * 3); F.K.set([n.rose, n.lit, n.me], i * 3);
    if (n.id && !n.bye) for (const e of els) if (e.dataset.n === n.id && !e.classList.contains('bye')) {
      // A name stays whole inside the picture, however long it is or large the text.
      const hw = e.offsetWidth / 2 + 3, hh = e.offsetHeight / 2 + 3, x = w / 2 + where[i].x * h, y = where[i].y * h;
      e.style.transform = `translate(${hw * 2 > w ? w / 2 : Math.max(hw, Math.min(w - hw, x))}px,${Math.max(hh, Math.min(h - hh, y))}px) translate(-50%,-50%)`;
    }
  });
  wires.forEach((x, i) => {
    if (!x.key || x.a < 0 || x.b < 0) { F.A.set([9, 9, 0], i * 3); F.B.set([9.1, 9, 0], i * 3); F.C.set([9.05, 9, .001], i * 3); return; }
    const p = where[x.a], q = where[x.b], c = bow(p, q, i);
    F.A.set([p.x, p.y, x.w], i * 3); F.B.set([q.x, q.y, x.rose], i * 3); F.C.set([c[0], c[1], x.thick], i * 3);
  });
  if (why) $('.in-why').style.transform = `translate(${w / 2 + why.x * h}px,${why.y * h}px) translate(-50%,-50%)`;
  const m = slots.findIndex(n => n.id && !n.bye && n.tm);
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
const linkText = (l) => (l.type === 'seen' ? `${dots(hitFor(l, focus))}<small>${hitFor(l, focus).n} of ${hitFor(l, focus).all} days</small>` : `<small>${esc(l.type === 'effect' ? l.row.plain : ASK_BOTH)}</small>`);
const other = (l, id) => (l.a === id ? l.b : l.a);
const what = (id, label) => whatOf(ctx.canon(), id, label);
const room = () => (innerHeight < 620 ? 2 : innerHeight < 700 ? 3 : 4);

function rows(t) {
  const box = $('.in-rows');
  if (t) {
    const order = { missing: 0, against: 1 }, lead = t.steps.slice().sort((a, b) => (order[a.state] ?? (a.id === t.fresh?.id ? 0 : 2)) - (order[b.state] ?? (b.id === t.fresh?.id ? 0 : 2)));
    const pick = t.steps.length > room() ? t.steps.filter(x => lead.slice(0, room()).includes(x)) : t.steps;
    box.innerHTML = pick.map(x => `<button type="button" class="in-row" data-step="${esc(x.id)}"><i class="in-st ${x.state}"></i><b>${esc(x.label)}${under(what(x.id, x.label))}</b><small>${esc(x.fact)}</small></button>`).join('');
    return;
  }
  const w = focus ? web(g, focus, from) : { all: [] }, first = l => other(l, focus) === from;
  const n = w.all.length > room() ? room() - 1 : room();
  box.innerHTML = [...w.all.filter(first), ...w.all.filter(l => !first(l))].slice(0, n).map(l => `<button type="button" class="in-row" data-link="${w.all.indexOf(l)}"><i class="in-ln ${l.type}"></i><b>${esc(g.nodes.get(other(l, focus)).label)}${under(what(other(l, focus), g.nodes.get(other(l, focus)).label))}</b><em>${linkText(l)}</em></button>`).join('')
    + (w.all.length > n ? `<button type="button" class="in-row more" data-all><i></i><b>All ${w.all.length}</b><small>›</small></button>` : '');
}

function foot(t) {
  const onList = t?.ask && (ctx.canon().questions || []).some(q => q.question === t.ask && q.status !== 'answered');
  $('.in-foot').innerHTML = t
    ? `<button class="f5-btn lite" data-next ${list.length < 2 ? 'disabled' : ''} aria-label="Next question, ${at + 1} of ${list.length}">Next</button><button class="f5-btn" data-why>${onList ? 'On your list ✓' : 'What to ask'}</button>`
    : `${list.length ? '<button class="f5-btn lite" data-trails>Questions</button>' : ''}<button class="f5-btn" data-choose ${g.nodes.size ? '' : 'disabled'}>Choose another</button>`;
}

/* ---------- taps ---------- */
function follow(id) { if (!g.nodes.has(id)) return false; if (id !== focus) from = focus; focus = id; tapped = true; draw(); return true; }
function click(e) {
  const t = e.target, q = s => t.closest(s);
  const n = q('[data-n]');
  if (n) { const tr = trail(); if (!follow(n.dataset.n) && tr) stepSheet(tr, tr.steps.find(x => x.id === n.dataset.n)); return; }
  const st = q('[data-step]'); if (st) { const tr = trail(); return stepSheet(tr, tr.steps.find(x => x.id === st.dataset.step)); }
  const l = q('[data-link]'); if (l) return linkSheet(web(g, focus).all[+l.dataset.link]);
  if (q('[data-all]')) return allSheet();
  if (q('[data-next]')) { at = (at + 1) % list.length; return draw(); }
  if (q('[data-trails]')) { focus = null; from = null; return draw(); }
  if (q('[data-why]')) return trailSheet(trail());
  if (q('[data-choose]')) return chooseSheet();
}

const srcHtml = row => { const s = sourcesFor(row, ctx.canon().sources || []).slice(0, 3); return s.length ? `<p class="in-src">${s.map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>`).join('')}</p>` : ''; };

// The whole trail in words: what it asks, what would settle it, one button.
export function trailSheet(t, context = ctx) {
  if (context && !ctx) ctx = context;
  const onList = (ctx.canon().questions || []).some(q => q.question === t.ask && q.status !== 'answered');
  ctx.openSheet(`<p class="kicker">A question for your doctor</p><h3>${esc(t.title)}</h3>
    ${t.plain ? `<p>${esc(t.plain)}</p>` : ''}
    <div class="in-cells" data-pages="Trail">${t.against ? `<div class="in-cell"><small>Why it might be something else</small><b>${esc(t.against)}</b></div>` : ''}${t.settle ? `<div class="in-cell"><small>What would answer it</small><b>${esc(t.settle)}</b>${t.owner ? `<span>${esc(t.owner)}</span>` : ''}</div>` : ''}
    ${t.ask ? `<div class="in-cell"><small>What to ask</small><b>${esc(t.ask)}</b></div>` : ''}
    <p class="f5-note">This is a question, not an answer. Keep taking your tablets as prescribed.</p>
    ${srcHtml(t.row)}</div>
    ${t.ask ? `<button class="f5-btn" data-add ${onList ? 'disabled' : ''}>${onList ? 'On your list ✓' : 'Add to my next visit'}</button>` : ''}`, (sheet, close) => {
    const b = sheet.querySelector('[data-add]');
    if (b) b.onclick = async () => { b.disabled = true; await addToVisit(ctx, t.ask, t.owner || 'her doctor'); close(); ctx.refresh(); };
  });
}

function stepSheet(t, s) {
  if (!s) return;
  const more = trailsThrough(list, s.id).filter(x => x.id !== t.id).slice(0, 3);
  ctx.openSheet(`<p class="kicker">${esc(MARK[s.state])}</p><h3>${esc(s.label)}${under(what(s.id, s.label))}</h3><p>${esc(s.fact)}.</p>
    ${s.unsure ? '<p class="f5-note">Your medicine list and your last prescription say different things. Check the packet, or ask your doctor.</p>' : ''}
    ${s.state === 'missing' && t.settle ? `<div class="in-cell"><small>What would answer it</small><b>${esc(t.settle)}</b>${t.owner ? `<span>${esc(t.owner)}</span>` : ''}</div>` : ''}
    ${more.length ? `<div class="in-more"><small>Also part of</small>${more.map(x => `<button type="button" data-t="${esc(x.id)}">${esc(x.title)}<span>›</span></button>`).join('')}</div>` : ''}
    ${g.nodes.has(s.id) ? '<button class="f5-btn" data-f>See everything linked to it</button>' : ''}`, (sheet, close) => {
    sheet.addEventListener('click', e => {
      const x = e.target.closest('[data-t]'); if (x) { close(); from = null; at = list.findIndex(y => y.id === x.dataset.t); return draw(); }
      if (e.target.closest('[data-f]')) { close(); follow(s.id); }
    });
  });
}

function linkSheet(l) {
  const id = other(l, focus), n = g.nodes.get(id), m = g.nodes.get(focus);
  const ask = l.row?.askPlain || '';
  ctx.openSheet(`<p class="kicker">${l.type === 'seen' ? 'From your check-ins' : l.type === 'effect' ? 'Known effect of this medicine' : ASK_BOTH}</p><h3>${esc(m.label)} and ${esc(/^[A-Z][a-z]/.test(n.label) && n.kind !== 'med' ? n.label.charAt(0).toLowerCase() + n.label.slice(1) : n.label)}</h3>${[m, n].map(x => [x.label, what(x.id, x.label)]).filter(x => x[1]).map(x => `<p class="wh-line"><b>${esc(x[0])}</b>: ${esc(x[1])}</p>`).join('')}
    <p>${esc(l.type === 'seen' ? seenLine(g, l, focus) : l.row.plain)}</p><p class="f5-note">${NOT_CAUSE}</p>${l.row ? srcHtml(l.row) : ''}
    <div class="f5-two"><button class="f5-btn lite" data-f>See its links</button>${ask ? '<button class="f5-btn" data-add>Add to my next visit</button>' : ''}</div>`, (sheet, close) => {
    sheet.querySelector('[data-f]').onclick = () => { close(); follow(id); };
    const b = sheet.querySelector('[data-add]'); if (b) b.onclick = async () => { b.disabled = true; await addToVisit(ctx, ask); close(); };
  });
}

const pageRows = r => `<div class="in-list" data-pages="Things">${r.join('')}</div>`;
function allSheet() {
  const all = web(g, focus).all;
  ctx.openSheet(`<p class="kicker">Everything linked to it</p><h3>${esc(g.nodes.get(focus).label)}${under(what(focus, g.nodes.get(focus).label))}</h3>${pageRows(all.map((l, i) => `<button type="button" data-i="${i}"><span>${esc(g.nodes.get(other(l, focus)).label)}${under(what(other(l, focus), g.nodes.get(other(l, focus)).label))}</span><small>${esc(l.type === 'seen' ? `${hitFor(l, focus).n} of ${hitFor(l, focus).all} days` : l.type === 'effect' ? l.row.plain : ASK_BOTH)}</small></button>`))}`, (sheet, close) => {
    sheet.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { close(); linkSheet(all[+b.dataset.i]); } });
  });
}
function chooseSheet() {
  ctx.openSheet(`<p class="kicker">Your record</p><h3>What do you want to look at?</h3>${pageRows(choices(g).flatMap(([h, xs]) => xs.map(x => `<button type="button" data-id="${esc(x.id)}"><span>${esc(x.label)}${under(what(x.id, x.label))}</span><small>${esc(x.n ? `${x.n} ${x.n === 1 ? 'link' : 'links'}` : h)}</small></button>`)))}`, (sheet, close) => {
    sheet.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) { close(); follow(b.dataset.id); } });
  });
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => root?.querySelector('.vs-ink-fluid')?.dispatchEvent(new Event('vs-ink-fluid:refresh')));
