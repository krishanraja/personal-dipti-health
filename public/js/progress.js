// My progress: one chart per score (small multiples, one line each, 0 to 10),
// her mood as a strip of days, every medicine change as a numbered marker on
// the same days, and the before/after table. All of it pages; nothing
// scrolls. Every point and marker has a tooltip, and the table carries the
// same facts in words. Data: progress-model.js.
import { daySeries, medEvents, beforeAfter, NOT_CAUSE, SCORES, dayText } from './progress-model.js';
import { localDay } from './dipti-model.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAY = 86400000;
const RANGE = 60; // days shown
const W = 320, H = 96, L = 18, R = 8, T = 14, B = 16;
const t = d => Date.parse(`${d}T12:00:00Z`);

function chart(rows, key, label, events, from, to) {
  const span = Math.max(1, t(to) - t(from));
  const x = d => L + ((t(d) - t(from)) / span) * (W - L - R);
  const y = v => T + (1 - v / 10) * (H - T - B);
  const pts = rows.filter(r => r[key] != null);
  // A gap of more than four days breaks the line: no line through days with
  // no check-in.
  let d = '';
  pts.forEach((p, i) => { d += `${!i || t(p.day) - t(pts[i - 1].day) > 4 * DAY ? 'M' : 'L'}${x(p.day).toFixed(1)} ${y(p[key]).toFixed(1)}`; });
  const vals = pts.map(p => p[key]);
  const sum = vals.length ? `${vals.length} day${vals.length === 1 ? '' : 's'} with a check-in. Latest ${vals[vals.length - 1]}, lowest ${Math.min(...vals)}, highest ${Math.max(...vals)}.` : 'No check-ins in this time.';
  return `<figure class="pchart">
    <figcaption><b>${esc(label)}</b><small>${esc(sum)}</small></figcaption>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${label}, 0 to 10, ${dayText(from)} to ${dayText(to)}. ${sum}`)}" preserveAspectRatio="none">
      ${[0, 5, 10].map(v => `<line class="pc-grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="pc-ax" x="${L - 4}" y="${y(v) + 3}" text-anchor="end">${v}</text>`).join('')}
      ${events.map(e => `<g class="pc-ev"><title>${esc(`${e.n}. ${dayText(e.day)}: ${e.items.map(i => i.text).join('; ')}`)}</title><line x1="${x(e.day).toFixed(1)}" x2="${x(e.day).toFixed(1)}" y1="${T - 2}" y2="${H - B}"/><text x="${x(e.day).toFixed(1)}" y="${T - 4}" text-anchor="middle">${e.n}</text></g>`).join('')}
      <path class="pc-line" d="${d}"/>
      ${pts.map(p => `<circle class="pc-dot" cx="${x(p.day).toFixed(1)}" cy="${y(p[key]).toFixed(1)}" r="4"><title>${esc(`${dayText(p.day)}: ${p[key]} out of 10`)}</title></circle>`).join('')}
      <text class="pc-ax" x="${L}" y="${H - 3}">${esc(dayText(from))}</text><text class="pc-ax" x="${W - R}" y="${H - 3}" text-anchor="end">${esc(dayText(to))}</text>
    </svg></figure>`;
}

const MOOD = { ok: ['Okay', 'm-ok'], low: ['A bit low', 'm-low'], 'very-low': ['Very low', 'm-vlow'] };
function moodStrip(rows, events, from, to) {
  const span = Math.max(1, t(to) - t(from));
  const x = d => L + ((t(d) - t(from)) / span) * (W - L - R);
  const days = rows.filter(r => r.mood);
  const low = days.filter(r => r.mood !== 'ok').length;
  return `<figure class="pchart pmood">
    <figcaption><b>How you were in yourself</b><small>${days.length ? `${low} of ${days.length} days low or very low. Darker is lower.` : 'No check-ins in this time.'}</small></figcaption>
    <svg viewBox="0 0 ${W} 30" role="img" aria-label="${esc(`Mood by day: ${low} of ${days.length} days low or very low.`)}" preserveAspectRatio="none">
      ${events.map(e => `<line class="pc-evl" x1="${x(e.day).toFixed(1)}" x2="${x(e.day).toFixed(1)}" y1="0" y2="24"/>`).join('')}
      ${days.map(r => `<rect class="${MOOD[r.mood][1]}" x="${(x(r.day) - 3).toFixed(1)}" y="6" width="6" height="14" rx="2"><title>${esc(`${dayText(r.day)}: ${MOOD[r.mood][0]}`)}</title></rect>`).join('')}
    </svg></figure>`;
}

export function openProgress(ctx) {
  const canon = ctx.canon() || {};
  const you = ctx.me().dipti;
  const to = localDay(Date.now());
  const all = daySeries(canon);
  const first = all[0]?.day || to;
  const from = [first, new Date(t(to) - RANGE * DAY).toISOString().slice(0, 10)].sort()[1];
  const rows = all.filter(r => r.day >= from && r.day <= to);
  const events = medEvents(canon).filter(e => e.day >= from && e.day <= to);
  const table = beforeAfter(canon, events);
  const blocks = [
    ...SCORES.map(s => chart(rows, s.key, s.label, events, from, to)),
    moodStrip(rows, events, from, to),
    `<p class="kicker">Medicine changes</p>`,
    ...(events.length ? events.map(e => `<p class="qline"><span class="prio-n">${e.n}</span><span><b>${esc(dayText(e.day))}</b> ${esc(e.items.map(i => i.text).join('; '))}</span></p>`) : ['<p class="soft">No medicine changes in this time.</p>']),
    `<p class="kicker">The week before and after each change</p>`,
    `<p class="soft small">Average score out of 10, with the number of days it rests on. Low days: days marked a bit low or very low.</p>`,
    ...table.map(r => `<table class="ba"><caption><span class="prio-n">${r.n}</span>${esc(dayText(r.day))}: ${esc(r.change)}</caption>
      <thead><tr><th scope="col"></th><th scope="col">Week before</th><th scope="col">Week after</th></tr></thead><tbody>
      ${SCORES.map(s => `<tr><th scope="row">${esc(s.label)}</th>${cells(r[s.key])}</tr>`).join('')}
      <tr><th scope="row">Low days</th><td>${r.lowDays.nb ? `${r.lowDays.before} of ${r.lowDays.nb}` : 'none'}</td><td>${r.lowDays.na ? `${r.lowDays.after} of ${r.lowDays.na}` : 'none'}</td></tr>
      </tbody></table>`),
    `<p class="soft">${esc(NOT_CAUSE)}</p>`,
  ];
  ctx.openSheet(`<p class="kicker">My progress</p><h3 class="sheet-title">${you ? 'Your' : "Dipti's"} scores over time</h3>
    <div class="progress" data-pages="My progress">${blocks.join('')}</div>
    <div class="row"><button class="btn primary grow" data-close>Done</button></div>`);
}

function cells(c) {
  if (c.before == null && c.after == null) return '<td>none</td><td>none</td>';
  const f = (v, n) => (v == null ? 'none' : `${v}<small> (${n})</small>`);
  return `<td>${f(c.before, c.nb)}</td><td>${f(c.after, c.na)}</td>`;
}
