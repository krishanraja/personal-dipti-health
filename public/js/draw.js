// The five tabs' drawings (mock v3, approved by Krish 25 Dec 2026), as plain
// SVG. Every colour is a class (public/five.css), so dark mode follows the
// tokens. Each function draws into an <svg> at its real size; keepDrawn redraws
// it when that size changes. The smooth line is the monotone cubic from
// vs-line-chart: it never bends past a real reading.
import { flag } from './metrics.js';
import { load, one, nights } from './today-model.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const redraw = new Map();
const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(es => es.forEach(e => redraw.get(e.target)?.()));
// Takes away one named detail at a time (a class on `el`) until it fits: large
// system text on a small phone keeps the picture and the action, and drops the rest.
export function shed(el, over, names) {
  el.classList.remove(...names);
  for (const n of names) { if (!over()) return; el.classList.add(n); }
}
export function keepDrawn(el, f) {
  for (const k of redraw.keys()) if (!k.isConnected) { ro?.unobserve(k); redraw.delete(k); }
  if (!el) return;
  redraw.set(el, f); ro?.observe(el); f();
}
const box = s => { const W = s.clientWidth, H = s.clientHeight; if (!W || !H) return null; s.setAttribute('viewBox', `0 0 ${W} ${H}`); return [W, H]; };

const tang = y => {
  const n = y.length, m = Array(n).fill(0), s = y.slice(1).map((v, i) => v - y[i]);
  for (let i = 1; i < n - 1; i++) { const a = s[i - 1], b = s[i], p = (a + b) / 2; m[i] = (Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), .5 * Math.abs(p)) || 0; }
  m[0] = n > 2 ? (3 * s[0] - m[1]) / 2 : s[0]; m[n - 1] = n > 2 ? (3 * s[n - 2] - m[n - 2]) / 2 : s[0];
  return m;
};
export const curve = (x, y) => {
  if (y.length < 2) return '';
  const m = tang(y); let d = `M${x[0]},${y[0]}`;
  for (let i = 0; i < y.length - 1; i++) { const w = (x[i + 1] - x[i]) / 3; d += `C${x[i] + w},${y[i] + m[i] / 3} ${x[i + 1] - w},${y[i + 1] - m[i + 1] / 3} ${x[i + 1]},${y[i + 1]}`; }
  return d;
};

const mon = d => new Date(`${String(d.key).replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3')}T12:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });

// One test over time against its normal range. Points sit evenly, last eight.
export function rangeLine(svg, t, { small = false, pick = null } = {}) {
  const b = box(svg); if (!b) return null;
  const [W, H] = b, pts = t.points.slice(-8), v = pts.map(p => p.value), { low, high } = t.last.range;
  const L = small ? 6 : 14, R = small ? 16 + t.last.text.length * 8 : 24 + t.last.text.length * 11, TP = small ? 14 : 24, B = small ? 8 : 26;
  const mx = Math.max(high ?? low * 1.3, ...v), mn = Math.min(low ?? 0, ...v), pad = (mx - mn) * .08 || 1;
  const Y = a => TP + (1 - (a - mn + pad) / (mx - mn + 2 * pad)) * (H - TP - B), X = i => (v.length === 1 ? W * .45 : L + i / (v.length - 1) * (W - L - R));
  const xs = v.map((_, i) => X(i)), ys = v.map(Y), by = Y(high ?? mx + pad), bh = Y(low ?? mn - pad) - by, last = v.length - 1, on = pick ?? last;
  const lab = small ? [last] : pick == null ? [...new Set([0, last])] : [pick];
  svg.innerHTML = `<rect class="d-band" x="0" y="${by}" width="${W}" height="${Math.max(3, bh)}" rx="${Math.min(10, Math.max(3, bh) / 2)}"/>${!small && bh > 20 ? `<text x="10" y="${by + bh / 2 + 5}">Normal</text>` : ''}
    ${v.length > 1 ? `<path class="d-line wire" pathLength="1" d="${curve(xs, ys)}" stroke-width="${small ? 2.5 : 3.5}"/>` : ''}
    ${xs.map((x, i) => `<circle class="d-dot${flag(pts[i]) === 'ok' ? '' : ' o'}" cx="${x}" cy="${ys[i]}" r="${i === on ? (small ? 5 : 8) : small ? 0 : 4.5}"/>${!small && (v.length < 6 || i === 0 || i === last || i === on) && !(v.length >= 6 && i !== on && Math.abs(i - on) < 2) ? `<text x="${x}" y="${H - 5}" text-anchor="${i ? 'middle' : 'start'}">${mon(pts[i])}</text>` : ''}`).join('')}
    ${lab.map(i => { const e = i === last; return `<text class="d-num" x="${e ? xs[i] + (small ? 10 : 14) : xs[i]}" y="${e ? ys[i] + 6 : Math.max(16, ys[i] - 13)}" font-size="${small ? 14 : 19}">${esc(pts[i].text)}</text>`; }).join('')}`;
  return { X, n: v.length };
}

// One reading on its range.
export function gauge(svg, t, small = false) {
  const b = box(svg); if (!b) return;
  const [W, H] = b, { low, high } = t.last.range, v = t.last.value, top = Math.max(high ?? low * 2, v) * 1.12 || 1;
  const X = a => Math.max(12, Math.min(W - 12, a / top * (W - 4) + 2)), y = H * (small ? .58 : .5), h = small ? 18 : 34, a = X(low ?? 0), z = X(high ?? top), right = X(v) > W * .7;
  svg.innerHTML = `<rect class="d-mute" x="0" y="${y - h / 2}" width="${W}" height="${h}" rx="${h / 2}"/><rect class="d-band s" x="${a}" y="${y - h / 2}" width="${Math.max(8, z - a)}" height="${h}" rx="${h / 2}"/>
    ${!small && z - a > 80 ? `<text class="d-ink" x="${(a + z) / 2}" y="${y + 5}" text-anchor="middle">Normal</text>` : ''}
    <circle class="d-dot${t.flag === 'ok' ? '' : ' o'}" cx="${X(v)}" cy="${y}" r="${small ? 8 : 14}"/><text class="d-num" x="${X(v)}" text-anchor="${right ? 'end' : 'start'}" dx="${right ? 8 : small ? -6 : -12}" y="${y - h / 2 - (small ? 8 : 12)}" font-size="${small ? 16 : 24}">${esc(t.last.text)}</text>`;
}
export const drawTest = (svg, t, small) => (t.points.length > 1 ? rangeLine(svg, t, { small }) : gauge(svg, t, small));

// Fourteen days round the orb. Longer is harder; `pattern` colours the days
// that came after a bad night and shows tiredness alone.
export function ring(svg, rows, orbSize, { pattern = false } = {}) {
  const b = box(svg); if (!b) return;
  const [W, H] = b, R = Math.min(W, H) / 2 - 20, r0 = orbSize / 2 * .82 + 14, cx = W / 2, cy = H / 2, n = rows.length;
  const P = (a, r) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r], w = Math.min(17, 2 * Math.PI * r0 / n * .6);
  const val = x => (pattern ? x.tired ?? 0 : load(x)), room = Math.max(4, R - r0 - w);
  svg.innerHTML = rows.map((x, i) => {
    const a = -Math.PI / 2 + (i - (n - 1)) / n * 2 * Math.PI, now = i === n - 1, [x1, y1] = P(a, r0 + w / 2);
    if (!x.noted) return `<circle class="${now ? 'd-now' : 'd-none'}" cx="${x1}" cy="${y1}" r="${now ? w / 2 + 1 : 3.5}"/>`;
    const [x2, y2] = P(a, r0 + w / 2 + Math.max(1, val(x) / 10 * room));
    return `<line class="d-bar wire${pattern ? (x.bad ? ' bad' : '') : now ? ' now' : ''}" pathLength="1" style="animation-delay:${i * 35}ms" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${w}"/>`;
  }).join('') + (() => { const t = rows[n - 1], [, y] = P(-Math.PI / 2, r0 + w + (t.noted ? val(t) / 10 * room : 0) + 10); return `<text class="d-ink" x="${cx}" y="${Math.max(12, y)}" text-anchor="middle">Today</text>`; })();
}

export function sparkline(rows, key) {
  const p = rows.map((d, i) => [i, d[key]]).filter(x => x[1] != null), x = p.map(a => 4 + a[0] / (rows.length - 1) * 92), y = p.map(a => 31 - a[1] / 10 * 28);
  const dot = i => `<path class="d-line" d="M${x[i]},${y[i]}h.01" stroke-width="7" vector-effect="non-scaling-stroke"/>`;
  return `<svg viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true">${p.length >= 5 ? `<path class="d-line" d="${curve(x, y)}" stroke-width="2.5" vector-effect="non-scaling-stroke"/>${dot(p.length - 1)}` : p.map((_, i) => dot(i)).join('')}</svg>`;
}

export const cmpBars = n => `<div class="f5-cmp">${[['After a bad night', n.bad, ' bad'], ['After other nights', n.good, '']].map(([l, v, c]) => `<p>${l}<i class="f5-cb${c}" style="width:${v * 10}%"></i><b>${one(v)}</b></p>`).join('')}</div>`;

// ---------- Ellie's pictures ----------
const short = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const ends = (rows, W, H, right = 0) => `<text x="0" y="${H - 6}">${short(rows[0].day)}</text><text x="${W - right}" y="${H - 6}" text-anchor="end">Today</text>`;

export function nightBars(svg, rows) {
  const b = box(svg); if (!b) return;
  const [W, H] = b, n = rows.length, g = W / n, w = Math.min(17, g * .62), base = H - 30, split = !!nights(rows);
  svg.innerHTML = rows.map((x, i) => {
    const X = g * (i + .5);
    if (x.tired == null) return `<circle class="d-none" cx="${X}" cy="${base - 4}" r="3.5"/>`;
    return `<line class="d-bar wire${split && x.bad ? ' bad' : ''}" pathLength="1" style="animation-delay:${i * 35}ms" x1="${X}" x2="${X}" y1="${base - w / 2}" y2="${base - Math.max(w / 2 + 1, x.tired / 10 * (base - 34))}" stroke-width="${w}"/>`;
  }).join('') + ends(rows, W, H) + (split ? '<circle class="d-bad" cx="7" cy="11" r="6"/><text x="20" y="16">After a bad night</text>' : '');
}

export function dayLine(svg, rows, key) {
  const b = box(svg); if (!b) return;
  const [W, H] = b, p = rows.map((d, i) => [i, d[key]]).filter(a => a[1] != null), base = H - 30, e = p.length - 1;
  const x = p.map(a => 14 + a[0] / (rows.length - 1) * (W - 60)), y = p.map(a => 30 + (1 - a[1] / 10) * (base - 40));
  const num = (i, dx, dy, z) => `<text class="d-num" x="${x[i] + dx}" y="${y[i] + dy}" font-size="${z}">${one(p[i][1])}</text>`;
  svg.innerHTML = `<path class="d-area" d="${curve(x, y)}L${x[e]},${base}L${x[0]},${base}Z"/><path class="d-line wire" pathLength="1" d="${curve(x, y)}" stroke-width="4"/><circle class="d-end" cx="${x[e]}" cy="${y[e]}" r="8"/>${num(0, -2, -12, 22)}${num(e, 14, 8, 26)}${ends(rows, W, H, 46)}`;
}

// Last week and this week, for the things with enough numbers.
export function weekShift(svg, list) {
  const b = box(svg); if (!b) return;
  const [W, H] = b, x0 = 92, x = v => x0 + v / 10 * (W - x0 - 22), gap = H / list.length;
  svg.innerHTML = list.map(({ label, from, to }, i) => {
    const y = gap * (i + .4), far = Math.abs(x(from) - x(to)) > 40;
    return `<text class="d-ink" x="0" y="${y + 5}" font-size="15">${esc(label)}</text><line class="d-track" x1="${x(0)}" x2="${x(10)}" y1="${y}" y2="${y}" stroke-width="10"/><line class="d-shift wire" pathLength="1" x1="${x(from)}" x2="${x(to)}" y1="${y}" y2="${y}" stroke-width="10"/><circle class="d-was" cx="${x(from)}" cy="${y}" r="7"/><circle class="d-is" cx="${x(to)}" cy="${y}" r="11"/><text class="d-num" x="${x(to)}" y="${y + 30}" text-anchor="middle" font-size="16">${one(to)}</text>${far ? `<text x="${x(from)}" y="${y + 30}" text-anchor="middle">${one(from)}</text>` : ''}`;
  }).join('');
}
