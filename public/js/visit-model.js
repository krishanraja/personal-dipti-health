// For your next visit (mock s1, approved by Krish 18 Dec 2026): the three
// things worth taking, the result that moved most, and the words to copy.
// One result moving away from its range comes first, then her clues in the
// order she has felt them (the Sheet's order on a quiet fortnight). Shared
// by the Doctors tab and the right column of Today on a wide screen. Pure.
import { top } from './picture-model.js';
import { trails } from './trails-model.js';
import { rivers } from './results-model.js';
import { resultThing } from './now-model.js';
import { localDay } from './dipti-model.js';

const MONTH = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });

// The first result moving away from its range, with its points.
export function movedMost(canon, today = localDay(Date.now())) {
  const x = top(canon, today, 6).find(p => p.kind === 'trajectory' && p.direction === 'away');
  if (!x) return null;
  const vals = x.visual?.values || [];
  const dates = (x.evidence || []).map(e => String(e).split(':').pop()).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
  const pts = vals.map((v, i) => ({ v, d: dates[i] || '' }));
  const band = x.visual?.band || null;
  return {
    x, label: x.bears?.label || '', figure: x.figure, unit: x.unit, when: String(x.figureLabel || '').split(', ')[1] || '',
    values: vals, band,
    line: pts.length > 1 ? `${pts.map(p => `${p.v}${p.d ? ` in ${MONTH(p.d)}` : ''}`).join(', ').replace(/, ([^,]*)$/, ', and $1')}.` : '',
    range: band ? `range ${band.low} to ${band.high}` : '',
  };
}

// Up to three things to take: { kind, key, title, fact, ask, owner, test, trail }.
// A cooled trail stays home; one whose pieces already fit comes first.
export function visitThings(canon, today = localDay(Date.now()), n = 3, list = trails(canon, today)) {
  const out = [];
  const m = movedMost(canon, today);
  const r = m ? resultThing(m.x) : null;
  if (r) {
    const test = rivers(canon.testResults || []).find(t => t.key && r.id === `result:${t.key}`) || null;
    const how = String(m.x.title).replace(/^[^:]+:\s*/, '');
    out.push({ kind: 'result', key: r.id, title: r.title.replace(/ on [^.]+\.$/, '').replace(/\.$/, ''), fact: `${m.label} ${m.figure}${m.when ? ` on ${m.when}` : ''}, ${how}.`, ask: r.ask, owner: r.askWhom, test });
  }
  for (const t of list) {
    if (out.length >= n) break;
    if (t.heat === 'cooled') continue;
    out.push({ kind: 'trail', key: t.id, title: t.title, fact: t.steps.filter(s => s.state !== 'quiet').map(s => `${s.label}: ${s.fact}`).join('. ') + '.', ask: t.ask, owner: t.owner, trail: t });
  }
  return out.slice(0, n);
}

// The note she copies for the visit.
export function visitText(things, appt) {
  const head = appt ? `For my visit on ${appt.date}${appt.with ? ' with ' + appt.with : ''}:` : 'For my next visit:';
  return [head, ...things.map((t, i) => `${i + 1}. ${[t.title, t.fact, t.ask].filter(Boolean).map(x => (/[.?!]$/.test(x) ? x : `${x}.`)).join(' ')}`)].join('\n');
}
