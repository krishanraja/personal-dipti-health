// The picture on screen: small tiles for the top of picture-model.js, each
// with one big figure and a small built-in visual (a sparkline, bars or a
// ring), and the sheet that shows them in full with "Think it through".
import { top } from './picture-model.js';
import { dayOf } from './facts-model.js';
import { pager } from './pager.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// A sparkline: values on a fixed or own scale, an optional range band.
export function sparkSvg(values = [], { w = 100, h = 40, min = null, max = null, band = null } = {}) {
  const v = values.filter(Number.isFinite);
  if (!v.length) return '';
  const lo = min ?? Math.min(...v, band?.low ?? Infinity), hi = max ?? Math.max(...v, band?.high ?? -Infinity);
  const span = hi - lo || 1;
  const x = i => (v.length === 1 ? w / 2 : 4 + i * (w - 8) / (v.length - 1));
  const y = n => h - 4 - (n - lo) / span * (h - 8);
  const d = v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join(' ');
  const b = band && band.high != null ? `<rect class="v-band" x="0" width="${w}" y="${y(Math.min(band.high, hi)).toFixed(1)}" height="${Math.max(1, y(Math.max(band.low ?? lo, lo)) - y(Math.min(band.high, hi))).toFixed(1)}" rx="3"/>` : '';
  return `<svg class="v v-spark" viewBox="0 0 ${w} ${h}" aria-hidden="true">${b}<path class="v-line" d="${d}"/><circle class="v-dot" cx="${x(v.length - 1).toFixed(1)}" cy="${y(v[v.length - 1]).toFixed(1)}" r="3.5"/></svg>`;
}
// Bars: a few values side by side, the last one in the accent.
export function barsSvg(values = [], { w = 100, h = 40, max = null } = {}) {
  const v = values.filter(Number.isFinite);
  if (!v.length) return '';
  const top = max ?? Math.max(...v, 1), gap = 6, bw = Math.min(18, (w - gap * (v.length - 1)) / v.length);
  const x0 = (w - (bw * v.length + gap * (v.length - 1))) / 2;
  return `<svg class="v v-bars" viewBox="0 0 ${w} ${h}" aria-hidden="true">${v.map((n, i) => { const bh = Math.max(3, n / top * (h - 2)); return `<rect class="${i === v.length - 1 ? 'v-on' : 'v-off'}" x="${(x0 + i * (bw + gap)).toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="3"/>`; }).join('')}</svg>`;
}
// A ring: how far through something (0 to 1).
export function ringSvg(value = 0, { s = 40 } = {}) {
  const r = s / 2 - 4, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, value));
  return `<svg class="v v-ring" viewBox="0 0 ${s} ${s}" width="${s}" height="${s}" aria-hidden="true"><circle class="v-track" cx="${s / 2}" cy="${s / 2}" r="${r}"/><circle class="v-arc" cx="${s / 2}" cy="${s / 2}" r="${r}" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${s / 2} ${s / 2})"/></svg>`;
}
export function visualSvg(v) {
  if (!v) return '';
  if (v.type === 'spark') return sparkSvg(v.values, { min: v.min, max: v.max, band: v.band });
  if (v.type === 'bars') return barsSvg(v.values, { max: v.max });
  if (v.type === 'ring') return ringSvg(v.value);
  return '';
}

// One tile for one picture item.
export function picTile(x) {
  return `<button class="pic-tile" data-pic="${esc(x.id)}" type="button">
    <span class="pic-top"><i class="hz hz-${x.horizon}">${esc(x.horizonText)}</i>${visualSvg(x.visual)}</span>
    <span class="pic-fig"><b>${esc(x.figure)}</b><small>${esc(x.unit || '')}</small></span>
    <span class="pic-h">${esc(x.title || x.headline)}</span>
  </button>`;
}

// The picture can never stop the app loading: if it fails, Today simply
// shows without it.
export const pictureItems = canon => { try { return top(canon || {}, dayOf(), 3); } catch (e) { console.error('picture', e); return []; } };

// The sheet: the top items in full, then "Think it through" on demand.
export function openPicture(ctx, focusId) {
  const canon = ctx.canon() || {};
  const items = pictureItems(canon);
  if (!items.length) return;
  const order = focusId ? [...items.filter(x => x.id === focusId), ...items.filter(x => x.id !== focusId)] : items;
  ctx.openSheet(`<p class="kicker">From your own record</p><h3 class="sheet-title">Your picture</h3>
    <div class="pic-body" data-pages="Your picture">${order.map(x => `<div class="pic-row"><span class="pic-row-top"><i class="hz hz-${x.horizon}">${esc(x.horizonText)}</i><span class="pic-row-fig"><b>${esc(x.figure)}</b> <small>${esc(x.unit || '')}</small></span></span><p>${esc(x.headline)}</p><small class="soft">Rests on ${x.evidence.length} ${x.evidence.length === 1 ? 'entry' : 'entries'} in your record</small></div>`).join('')}</div>
    <div class="think" data-think-out hidden></div>
    <div class="pic-acts"><button class="btn primary" type="button" data-think>Think it through</button></div>`, (sheet, close) => {
    sheet.querySelector('[data-think]').addEventListener('click', async e => {
      const b = e.currentTarget, out = sheet.querySelector('[data-think-out]');
      b.disabled = true; b.textContent = 'Thinking it through…';
      let r;
      try { r = await ctx.think(); } catch { r = null; }
      if (!r || !r.text) { b.disabled = false; b.textContent = 'Try again'; ctx.toast('Could not do that just now.'); return; }
      sheet.querySelector('.pic-body').hidden = true;
      out.hidden = false;
      // The write-up pages like everything else: nothing scrolls, nothing is cut.
      const parts = [
        ...String(r.text).split(/\n\n+/).map(t => ({ html: `<p class="think-text">${esc(t)}</p>` })),
        ...(r.ask?.length ? [{ html: '<p class="lbl">You could ask</p>', keep: true }, ...r.ask.map(a => ({ html: `<p class="think-ask">${esc(a)}</p>` }))] : []),
        { html: '<p class="meta">Worked out from your own record. It never says what caused what, and it is not a diagnosis.</p>' },
      ];
      pager(out, parts, { pin: true, label: 'Thought through' });
      b.textContent = 'Done'; b.disabled = false;
      b.onclick = close;
    });
  });
}

// The deck is exactly as tall as its tallest card (plus Back and Next when
// there is more than one), measured at the width it has now. Cards never
// stretch into an empty box; any spare screen height goes between the
// sections instead. Re-measures when the width changes.
export function fitDeck(slidesEl, htmls, after = () => {}) {
  if (!slidesEl || !htmls.length) return;
  const measure = () => {
    const probe = document.createElement('div');
    probe.className = slidesEl.className.replace(/\bpg\b/, '') + ' pg-probe';
    probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;left:0;top:0;width:${slidesEl.clientWidth}px;height:auto;display:block`;
    probe.innerHTML = htmls.map(h => `<div class="pg-item">${h}</div>`).join('');
    slidesEl.parentElement.appendChild(probe);
    const tallest = Math.max(...[...probe.children].map(c => c.getBoundingClientRect().height));
    probe.remove();
    const foot = htmls.length > 1 ? 50 : 0;
    slidesEl.style.height = `${Math.ceil(tallest + foot + 4)}px`;
    after();
  };
  let w = 0;
  const ro = new ResizeObserver(() => {
    if (!slidesEl.isConnected) return ro.disconnect();
    if (slidesEl.clientWidth === w) return;
    w = slidesEl.clientWidth;
    requestAnimationFrame(measure);
  });
  ro.observe(slidesEl);
  document.fonts?.ready.then(() => slidesEl.isConnected && measure());
}
