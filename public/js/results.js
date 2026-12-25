// Results (five tabs, approved by Krish 25 Dec 2026): the river. Every test on
// its own normal range, furthest out first; a tap tells its story and names the
// trails it speaks to. The line on top is the test that would tell her most.
import { whatIs, plainTest, under } from './test-names.js';
import { rivers, pos, resultsSay, storyLine, rangeText, questionFor, everyResult } from './results-model.js';
import { trails, nextTest } from './trails-model.js';
import { rangeLine, gauge, keepDrawn, shed } from './draw.js';
import { addToVisit } from './todo.js';
import { fmtDate } from './metrics.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WORD = { ok: 'normal', high: 'high', low: 'low' };
let root, ctx, list = [], paths = [];
export function mountResults(el, context) { root = el; ctx = context; }
export function refreshResults() { if (root && !root.closest('.view').hidden) showResults(); }

export function showResults() {
  const canon = ctx.canon();
  if (!canon) { root.innerHTML = '<div class="f5"><h1 class="f5-h">Loading your record.</h1></div>'; return; }
  list = rivers(canon.testResults || []); paths = trails(canon);
  const say = resultsSay(list), next = nextTest(paths);
  root.innerHTML = `<div class="f5 rs5"><header><h1 class="f5-h">${esc(say.h)}</h1><p class="f5-s">${esc(say.s)}</p></header>
    ${next ? `<button type="button" class="f5-tip" data-tip><span><small>The most useful test to ask for</small><b>${esc(plainTest(next.label))}. It would help answer ${next.trails.length === 1 ? 'one question' : `${next.trails.length} questions`}.</b></span><i aria-hidden="true">›</i></button>` : ''}
    ${list.length ? '<div class="rs-head" aria-hidden="true"><i></i><span><b>Low</b><b>Normal</b><b>High</b></span><i></i></div><div class="rs-river"></div>' : '<div class="rs-none"></div>'}
    <div class="f5-foot"><button type="button" class="f5-btn" data-add>Add a report</button></div>
    <div class="f5-links"><button type="button" data-every ${canon.testResults?.length ? '' : 'disabled'}>Every result</button></div></div>`;
  const box = root.querySelector('.rs-river');
  // As many as fit, furthest out first: the rest are behind "Every result".
  if (box) keepDrawn(box, () => {
    box.innerHTML = list.map((t, i) => {
      const z = pos(t.last), a = t.prev ? pos(t.prev) : z;
      return `<button type="button" class="rs-row" data-t="${i}" aria-label="${esc(`${plainTest(t.name)}, ${t.last.text} ${t.last.unit}, ${WORD[t.flag]}. See more.`)}"><b>${esc(t.name)}${under(whatIs(t.name))}</b><span class="rs-trk"><u style="left:${Math.min(a, z)}%;width:${Math.abs(z - a)}%"></u><i class="${t.flag === 'ok' ? '' : 'past'}" style="left:${z}%"></i></span><em>${esc(t.last.text)}</em></button>`;
    }).join('');
    const end = box.getBoundingClientRect().bottom + .5;
    [...box.children].filter((r, i) => i && r.getBoundingClientRect().bottom > end).forEach(r => r.remove());
  });
  root.onclick = e => {
    const r = e.target.closest('[data-t]'); if (r) return story(list[+r.dataset.t]);
    if (e.target.closest('[data-tip]')) return ctx.inside({ trail: next.trails[0].id });
    if (e.target.closest('[data-add]')) return ctx.openConsole('result');
    if (e.target.closest('[data-every]')) return every(canon);
  };
}

function story(t) {
  const pts = t.points.slice(-8), last = pts.length - 1; let at = last;
  const on = paths.filter(p => p.steps.some(s => s.kind === 'lab' && s.river === t.id)).slice(0, 2);
  ctx.openSheet(`<p class="kicker">${esc(plainTest(t.name))}</p><h3>${esc(storyLine(t))}</h3><p class="rs-big"><b data-v>${esc(t.last.text)}</b> <span>${esc(t.last.unit)}, <span data-w>${esc(fmtDate(t.last.date, { year: true }))}</span></span></p>
    <div class="rs-story" tabindex="0" role="group" aria-label="${esc(`${t.name}: ${pts.map(p => `${fmtDate(p.date, { year: true })} ${p.text}`).join(', ')}. Normal is ${rangeText(t.last.range)}.`)}"><svg aria-hidden="true"></svg></div>
    <p class="f5-note">Normal is ${esc(rangeText(t.last.range))}.${last ? ' Slide your finger along the line to see each result.' : ''}</p>
    ${on.length ? `<div class="in-more"><small>Part of these questions</small>${on.map(p => `<button type="button" data-p="${esc(p.id)}">${esc(p.title)}<span>›</span></button>`).join('')}</div>` : ''}
    ${t.flag === 'ok' ? '' : '<button class="f5-btn" data-q>Add to my next visit</button>'}`, (sheet, close) => {
    const s = sheet.querySelector('.rs-story svg'), box = sheet.querySelector('.rs-story'); let geo = null;
    const paint = () => { geo = last ? rangeLine(s, t, { pick: at }) : (gauge(s, t), null); };
    const go = i => { i = Math.max(0, Math.min(last, i)); if (i === at) return; at = i; paint(); s.querySelector('.wire')?.classList.remove('wire'); sheet.querySelector('[data-v]').textContent = pts[i].text; sheet.querySelector('[data-w]').textContent = fmtDate(pts[i].date, { year: true }); };
    const move = x => { if (!geo) return; const p = x - s.getBoundingClientRect().left; go(pts.reduce((b, _, i) => (Math.abs(geo.X(i) - p) < Math.abs(geo.X(b) - p) ? i : b), 0)); };
    box.onpointerdown = e => { e.stopPropagation(); move(e.clientX); }; box.onpointermove = e => { if (e.pointerType === 'mouse' || e.buttons) move(e.clientX); };
    box.onkeydown = e => { if (e.key === 'ArrowLeft') go(at - 1); if (e.key === 'ArrowRight') go(at + 1); };
    requestAnimationFrame(() => { shed(sheet, () => sheet.scrollHeight > sheet.clientHeight + 1, ['st-low', 'st-bare']); keepDrawn(s, paint); });
    sheet.addEventListener('click', async e => {
      const p = e.target.closest('[data-p]'); if (p) { close(); return ctx.inside({ trail: p.dataset.p }); }
      const q = e.target.closest('[data-q]'); if (q) { q.disabled = true; await addToVisit(ctx, questionFor(t)); close(); }
    });
  });
}

// Every result, newest first. One with a normal range opens its story.
function every(canon) {
  const cut = x => esc(x.length > 90 ? `${x.slice(0, 88)}…` : x);
  ctx.openSheet(`<p class="kicker">Every result</p><h3>Newest first.</h3><div class="in-list" data-pages="Results">${everyResult(canon.testResults).map(r => {
    const i = list.findIndex(t => t.id === r.id), b = `<span>${esc(r.test)}<small>${esc([r.date, whatIs(r.test)].filter(Boolean).join(' · '))}</small></span><small>${cut(r.result)}</small>`;
    return i < 0 ? `<div>${b}</div>` : `<button type="button" data-s="${i}">${b}</button>`;
  }).join('')}</div>`, (sheet, close) => {
    sheet.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) { close(); story(list[+b.dataset.s]); } });
  });
}
