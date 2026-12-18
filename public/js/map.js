// The Map (mock m1, approved by Krish 18 Dec 2026), inside the Clues tab:
// start with how she feels (or a tablet), then a dot matrix of what in her
// record runs through the same clues, with what stands out under it, and a
// sheet that tells each row in her Sheet's own words. All from the signal
// board's primitives; the data rules are in map-model.js.
import { feelings, tablets, focusMap, standout, rowStory, MAX_COLS } from './map-model.js';
import { localDay } from './dipti-model.js';
import { pager } from './pager.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9"/></svg>';
const NUMW = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const felt = n => (n > 1 ? `felt ${n} days` : n === 1 ? 'felt 1 day' : 'not this fortnight');
export const segHtml = on => `<div class="bd-seg cl-seg" role="tablist" aria-label="Clues or map"><button role="tab" data-mode="list" aria-selected="${on === 'list'}" class="${on === 'list' ? 'on' : ''}">Clues</button><button role="tab" data-mode="map" aria-selected="${on === 'map'}" class="${on === 'map' ? 'on' : ''}">Map</button></div>`;

// Start: her feelings (or her tablets), most felt first, two to a row.
export function mapHome(root, ctx, nav, from = 'feel') {
  const canon = ctx.canon(), today = localDay(Date.now());
  const items = from === 'med' ? tablets(canon, today) : feelings(canon, today);
  const lead = from === 'feel' && items[0]?.felt > 0;
  const cell = (f, i) => from === 'med'
    ? `<button class="mp-cell" data-focus="${esc(f.id)}"><b>${esc(f.label)}</b>${f.purpose ? `<em>${esc(f.purpose)}</em>` : ''}</button>`
    : `<button class="mp-cell${i === 0 && lead ? ' lead bd-grain' : ''}" data-focus="${esc(f.id)}" aria-label="${esc(f.label)}, ${felt(f.felt)}"><b>${esc(f.label)}</b><span><span class="mp-mini" aria-hidden="true">${f.days.map(d => `<i class="${d}"></i>`).join('')}</span><em>${felt(f.felt)}</em></span></button>`;
  root.innerHTML = `<div class="cl6 mp6">
    <div class="talk-top"><button class="bd-round" data-home aria-label="Back to your next visit">${BACK}</button></div>
    <p class="bd-kick mp-k">Your map</p>
    <h1 class="bd-h1">${from === 'med' ? 'Start with a tablet.' : 'Start with how you feel.'}</h1>
    ${items.length ? '<div class="mp-deck"></div>' : '<p class="bd-p cl-empty">Nothing to map yet. It comes from the clues in your Sheet.</p>'}
    <button class="mp-alt" data-alt>${from === 'med' ? 'Start with how you feel instead' : 'Start from a tablet instead'} ›</button>
  </div>`;
  const deck = root.querySelector('.mp-deck');
  if (deck) pager(deck, items.map((f, i) => ({ html: cell(f, i) })), { label: from === 'med' ? 'Tablets' : 'Feelings' });
  root.onclick = e => {
    if (e.target.closest('[data-home]')) return nav({ name: 'doctors' });
    if (e.target.closest('[data-alt]')) return nav({ name: 'map', from: from === 'med' ? 'feel' : 'med' });
    const f = e.target.closest('[data-focus]'); if (f) nav({ name: 'focus', id: f.dataset.focus, from });
  };
}

// One feeling or tablet: the matrix, what stands out, and the way on.
export function focusScreen(root, ctx, nav, id, from = 'feel', cols = MAX_COLS) {
  const canon = ctx.canon(), today = localDay(Date.now());
  const map = focusMap(canon, id, { cols, today });
  if (!map) return nav({ name: 'map', from });
  const rows = map.groups.flatMap(g => g.rows);
  const out = standout(map);
  const top = rows.slice().sort((a, b) => b.n - a.n)[0];
  const story = top ? rowStory(canon, map, top.id) : null;
  const asked = new Set((canon.questions || []).filter(q => q.status !== 'answered').map(q => norm(q.question)));
  const onList = !!story?.ask && asked.has(norm(story.ask));
  const n = map.clues.length;
  const heads = map.clues.map((c, i) => `<span style="grid-column:${i + 2}" title="${esc(c.title)}">${esc(c.short)}</span>`).join('');
  const row = r => {
    const on = r.cols.map((x, i) => (x ? i : -1)).filter(i => i >= 0);
    const line = on.length > 1 ? `<span class="mp-ln" style="grid-column:${on[0] + 2}/${on[on.length - 1] + 3}"></span>` : '';
    const where = map.clues.filter((_, i) => r.cols[i]).map(c => c.short.toLowerCase());
    return `<button class="mp-row" data-row="${esc(r.id)}" aria-label="${esc(r.label)}: in the ${esc(where.join(', '))} ${where.length === 1 ? 'clue' : 'clues'}"><span class="mp-lb">${esc(r.label)}</span>${line}${r.cols.map((x, i) => `<span class="mp-d${x ? ' on' : ''}" style="grid-column:${i + 2}"><i></i></span>`).join('')}</button>`;
  };
  const items = map.groups.flatMap(g => [{ html: `<p class="mp-grp">${esc(g.title)}</p>`, keep: true }, ...g.rows.map(r => ({ html: row(r) }))]);
  const more = map.total > n ? ` These are ${NUMW[n] || n} of the ${NUMW[map.total] || map.total} clues it is in, most felt first.` : '';
  root.innerHTML = `<div class="cl6 cl-one mp-one" style="--mp-n:${n}">
    <div class="talk-top"><button class="bd-round" data-back aria-label="Back to your map">${BACK}</button>${map.kind === 'feel' && map.felt ? `<span class="bd-chip"><i></i>Felt ${map.felt} ${map.felt === 1 ? 'day' : 'days'} of 14</span>` : ''}</div>
    <p class="bd-kick cl-k">What connects to</p>
    <h1 class="bd-h1 cl-h">${esc(map.label)}</h1>
    <p class="bd-p13 mp-sub">Each column is a clue your doctors can test. Tap a row to see why.${esc(more)}</p>
    ${rows.length ? `<div class="mp-mx"><div class="mp-hd" aria-hidden="true">${heads}</div><div class="mp-rows"></div></div>` : '<p class="bd-p cl-empty">Nothing on your list runs through these clues.</p>'}
    ${out ? `<div class="bd-card mp-out"><p class="bd-kick">What stands out</p><p class="mp-say">${esc(out)}</p></div>` : ''}
    <div class="talk-foot"><button class="bd-btn" data-ellie>Ask Ellie</button>${story?.ask ? `<button class="bd-btn ink grow" data-add ${onList ? 'disabled' : ''}>${onList ? 'On your list ✓' : `Add to appointment ${UP}`}</button>` : ''}</div>
  </div>`;
  const box = root.querySelector('.mp-rows');
  // Fewer columns when the heads or the row names would not fit.
  const tight = () => {
    const hd = root.querySelector('.mp-hd');
    if (!hd || n < 2) return false;
    const spill = [...hd.children].some(s => s.scrollWidth > s.clientWidth + 1);
    const lb = root.querySelector('.mp-lb');
    return spill || (lb && lb.getBoundingClientRect().width < 84);
  };
  if (box) {
    pager(box, items, { label: map.label });
    if (tight()) return focusScreen(root, ctx, nav, id, from, n - 1);
    // One column left and its head still wider than the column: widen it.
    const hd1 = n === 1 && root.querySelector('.mp-hd span');
    if (hd1 && hd1.scrollWidth > hd1.clientWidth + 1) { root.querySelector('.mp-mx').style.setProperty('--mc', `${hd1.scrollWidth + 12}px`); pager(box, items, { label: map.label }); }
  }
  root.onclick = async e => {
    if (e.target.closest('[data-back]')) return nav({ name: 'map', from });
    if (e.target.closest('[data-ellie]')) return ctx.openAsk(`What in my record connects to ${map.kind === 'feel' ? 'my ' + map.label.toLowerCase() : map.label}?`);
    const add = e.target.closest('[data-add]');
    if (add && !add.disabled) { add.disabled = true; await addAsk(ctx, canon, story); return focusScreen(root, ctx, nav, id, from, cols); }
    const r = e.target.closest('[data-row]');
    if (r) rowSheet(ctx, nav, map, rows, rows.findIndex(x => x.id === r.dataset.row), () => focusScreen(root, ctx, nav, id, from, cols));
  };
}

async function addAsk(ctx, canon, s) {
  const who = s.owner || 'her doctor';
  (canon.questions ||= []).push({ id: '', question: s.ask, askWhom: who, priority: '2', status: 'open' });
  const r = await ctx.save('question', { question: s.ask, askWhom: who, priority: '2' });
  ctx.toast(r?.queued ? 'Added. It will sync when it can.' : 'Added to your questions ✓');
}

// One row, told in her Sheet's words, with Before and Next to walk them all.
function rowSheet(ctx, nav, map, rows, i, redraw) {
  ctx.openSheet('<div class="mp-sheet"></div>', (sheet, close) => {
    const box = sheet.querySelector('.mp-sheet');
    const show = j => {
      i = (j + rows.length) % rows.length;
      const r = rows[i], s = rowStory(ctx.canon(), map, r.id);
      document.querySelectorAll('.mp-row').forEach(x => x.classList.toggle('sel', x.dataset.row === r.id));
      const asked = new Set((ctx.canon().questions || []).filter(q => q.status !== 'answered').map(q => norm(q.question)));
      const onList = !!s.ask && asked.has(norm(s.ask));
      box.innerHTML = `<p class="bd-kick mp-sk">${esc(r.label)} · in ${NUMW[r.n] || r.n} ${r.n === 1 ? 'clue' : 'clues'}</p>
        ${rows.length > 1 ? `<div class="mp-nav"><button class="bd-btn" data-prev>${BACK}Before</button><span>${i + 1} of ${rows.length}</span><button class="bd-btn" data-next>Next<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div>` : ''}
        <div class="mp-parts">${s.parts.map(p => `<div class="hcell"><p class="bd-kick">${esc(p.words.join(' · '))}</p><p class="mp-why">${esc(p.text)}</p></div>`).join('')}</div>
        ${s.ask ? `<p class="bd-kick mp-ak">Worth asking</p><p class="mp-ask">${esc(s.ask)}</p>` : ''}
        <div class="talk-foot">${s.clueKey ? '<button class="bd-btn" data-open>Open the clue</button>' : ''}${s.ask ? `<button class="bd-btn ink grow" data-add ${onList ? 'disabled' : ''}>${onList ? 'On your list ✓' : `Add to appointment ${UP}`}</button>` : ''}</div>`;
      pager(box.querySelector('.mp-parts'), s.parts.map(p => ({ html: `<div class="hcell"><p class="bd-kick">${esc(p.words.join(' · '))}</p><p class="mp-why">${esc(p.text)}</p></div>` })), { pin: true, label: r.label });
      box.querySelector('[data-prev]')?.addEventListener('click', () => show(i - 1));
      box.querySelector('[data-next]')?.addEventListener('click', () => show(i + 1));
      box.querySelector('[data-open]')?.addEventListener('click', () => { close(); nav({ name: 'clue', key: s.clueKey }); });
      box.querySelector('[data-add]')?.addEventListener('click', async ev => {
        const b = ev.currentTarget; if (b.disabled) return;
        b.disabled = true; await addAsk(ctx, ctx.canon(), s); show(i); redraw();
      });
    };
    show(i);
  });
}
