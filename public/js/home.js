// Today (five tabs, approved by Krish 25 Dec 2026): one thing to do, tell it.
// The orb sits in a ring of her last 14 days (today-model.js), the headline
// says what those days add up to, and one line says what it may mean next
// (trails-model.js). A folder waiting to be read, or a run of bad days, takes
// that line's place. The small things live in To do (todo.js).
import { openTalk, pending } from './talk.js';
import { localDay } from './dipti-model.js';
import { nowQueue } from './now-model.js';
import { folderCardFor, openFolder, laterToday, setLater } from './folder.js';
import { dayRows, todaySay, trendOf } from './today-model.js';
import { insight, trails } from './trails-model.js';
import { ring, sparkline, cmpBars, keepDrawn, shed } from './draw.js';
import { mountOrb } from './orb.js';
import { openTodo } from './todo.js';
import { mountThree } from './visit.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
export const orbHtml = (inner, attrs = '') => `<div class="vs-voice-orb" data-manual><button class="vs-voice-orb-orb" type="button" ${attrs}><canvas class="vs-voice-orb-canvas" aria-hidden="true"></canvas><span class="vs-voice-orb-fallback"></span><span class="orbin">${inner}</span></button></div>`;
const firstSentence = t => { const m = String(t || '').match(/^.+?[.!?](\s|$)/); return m ? m[0].trim() : String(t || '').trim(); };

let orb = null;
export function renderHome(root, ctx, h) {
  const canon = ctx.canon(), me = ctx.me(), today = localDay(Date.now()), wide = ctx.isWide();
  const rows = dayRows(canon, today), say = todaySay(rows, { you: me.dipti }), waiting = pending();
  const fc = laterToday(today) ? null : folderCardFor(canon), run = h.visibleRun(canon), list = trails(canon, today);
  const tip = insight(canon, today, list), todo = nowQueue(canon, { today, skip: [] }).some(x => x.kind !== 'checkin');
  const redraw = () => renderHome(root, ctx, h);
  // A run of bad days is the headline: the picture never argues with the card.
  if (run) { say.h = /[.?!]$/.test(run.title) ? run.title : `${run.title}.`; say.s = 'Each bar is one day. A shorter bar is a better day.'; say.nights = null; }

  const lead = run ? `<section class="f5-lead" data-one="run"><p><small>One thing for today</small><b>${esc(firstSentence(run.todo))}</b></p><span><button class="f5-pill ink" data-run-ok>Done</button>${me.dipti ? '<button class="f5-pill" data-run-share>Let Krish know</button>' : ''}</span></section>`
    : fc ? `<section class="f5-lead"><p><small>New in your folder</small><b>${esc(fc.title)}</b></p><span><button class="f5-pill ink" data-folder-open>Have a look</button><button class="f5-pill" data-folder-later>Later</button></span></section>`
      : tip ? `<button type="button" class="f5-tip" data-tip><span><small>${esc(tip.kick)}</small><b>${esc(tip.line)}</b></span><i aria-hidden="true">›</i></button>` : '';
  // With too few days to compare, what her record already says comes first.
  const known = ['tooth', 'tummy', 'tired'].some(k => trendOf(rows, k).known);
  const tipHtml = tip ? `<button type="button" class="f5-tip" data-tip><span><small>${esc(tip.kick)}</small><b>${esc(tip.line)}</b></span><i aria-hidden="true">›</i></button>` : '';
  const sparks = !known ? (lead && !run && !fc ? '' : tipHtml) : `<div class="f5-three">${[['tooth', 'Tooth'], ['tummy', 'Tummy'], ['tired', 'Tiredness']].map(([k, l]) => `<div><b>${l}</b>${sparkline(rows, k)}<small>${trendOf(rows, k).word}</small></div>`).join('')}</div>`;

  orb?.destroy?.(); orb = null;
  root.innerHTML = `<div class="f5 td5${wide ? ' wide' : ''}"><div class="td-main">
      <header><h1 class="f5-h">${esc(say.h)}</h1><p class="f5-s">${esc(say.s)}</p></header>
      <div class="td-ring"><svg role="img" aria-label="Your last 14 days, one bar a day. ${esc(say.s)}"></svg>${orbHtml(`${MIC}${waiting ? 'Finish' : 'Tell me'}`, `data-talk aria-label="${waiting ? 'Finish your note' : 'Tell me how today is'}"`)}</div>
      <div class="td-foot">${say.nights ? cmpBars(say.nights) : sparks}${lead}
        <div class="f5-links"><button type="button" data-type>Type instead</button><button type="button" data-check>Tap instead</button>${todo ? '<button type="button" data-todo>To do</button>' : ''}</div></div>
    </div>${wide ? '<aside class="td-side"><p class="f5-kick">For your next visit</p><div class="f5-acc"></div></aside>' : ''}</div>`;

  const svg = root.querySelector('.td-ring > svg'), o = root.querySelector('.vs-voice-orb');
  const f5 = root.querySelector('.f5'), space = root.querySelector('.td-ring');
  shed(f5, () => space.clientHeight < o.offsetHeight + 34, ['no-three', 'no-say']);
  keepDrawn(svg, () => ring(svg, rows, o.offsetWidth, { pattern: !!say.nights }));
  orb = mountOrb(o);
  if (run) h.wireRun(root.querySelector('[data-one="run"]'), canon, run, redraw);
  if (wide) mountThree(root.querySelector('.f5-acc'), ctx, list);
  root.onclick = e => {
    const t = e.target;
    if (t.closest('[data-talk]')) return openTalk(ctx);
    if (t.closest('[data-type]')) return openTalk(ctx, { typed: true });
    if (t.closest('[data-check]')) return h.startCheckin();
    if (t.closest('[data-todo]')) return openTodo(ctx, h);
    if (t.closest('[data-folder-open]')) return openFolder(ctx, redraw);
    if (t.closest('[data-folder-later]')) { setLater(today); return redraw(); }
    if (t.closest('[data-tip]')) return ctx.inside({ trail: tip.trail, thing: tip.thing });
  };
}
