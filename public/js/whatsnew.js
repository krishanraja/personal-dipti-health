// What's new: once, on Dipti's phone, the next time she opens the app after
// a change she would notice. A drawer from the bottom, closed with "Got it",
// a swipe down or a tap outside. Seen once per device; after two weeks an
// unseen note is dropped rather than shown late.
import { icon } from './glyphs.js';

const KEY = 'dipti.seenNew';
const KEEP_DAYS = 14;

// Newest first. Plain words, about what she will see.
export const NEWS = [{
  id: '2026-12-25',
  title: 'Five tabs, one job each',
  items: [
    ['sparkle', 'Today', 'Tap the orb and tell me how today is. Around it, each bar is one of your last 14 days.'],
    ['ask', 'Inside', 'See how things in your record are linked, with one question at a time to ask your doctor. Tap a name to see what it is linked to.'],
    ['check', 'Doctors and Results', 'What to take to your next visit, as a page you can hand over. Every test sits on its normal range.'],
    ['tidy', 'My file', 'Your record, medicines and appointments are all still there, at the top of the screen.'],
  ],
}, {
  id: '2026-12-19',
  title: 'Send a report by email',
  items: [
    ['check', 'Just forward it', 'Forward a report or a doctor\'s email to the address Krish gave you. It arrives here within about 15 minutes, ready for you to look over.'],
  ],
}, {
  id: '2026-12-18',
  title: 'Calmer, one thing at a time',
  items: [
    ['sparkle', 'One thing today', 'Today shows one thing at a time, and tells you when you are done for the day.'],
    ['ask', 'Doctors', 'A new tab with the three things to take to your next visit, and all your questions.'],
    ['check', 'New in your folder', 'When a report or appointment notes reach your folder, I read them. One tap adds the results, or updates your medicine list.'],
    ['tidy', 'Where to find things', 'Add, a note for a doctor and feedback are in settings. My care is in Record.'],
  ],
}, {
  id: '2026-12-17',
  title: 'Talk to me',
  items: [
    ['sparkle', 'Just talk', 'Tap the big button on Today and say how your day went, in any language. Take as long as you like.'],
    ['check', 'What I heard', 'You see what I picked out before anything is saved. Tap anything to leave it out.'],
    ['star', 'One tap a day', 'A quick question or two each day helps your doctors see the pattern.'],
    ['ask', 'Questions for your doctors', 'When what you say may help your doctors, you can add it to your next appointment.'],
  ],
}, {
  id: '2026-12-08',
  title: 'Ellie looks further for you',
  items: [
    ['sparkle', 'Ellie looks things up', 'When it helps, Ellie now checks current guidance across the web, then checks it against your record and your medicines.'],
    ['tidy', 'More detail when you want it', 'Under an answer, tap More detail for the fuller picture, everyday things that help, and what to watch for.'],
    ['star', 'One more useful thing', 'Ellie may add one thing worth knowing that you did not ask about.'],
    ['ask', 'Anything new?', 'Ask Ellie "Anything new I should know?" for the latest on your medicines and your priorities.'],
  ],
}, {
  id: '2026-12-06',
  title: 'Holistic is calmer',
  items: [
    ['sparkle', 'It opens calmly', 'Holistic now waits until everything is up to date before showing you anything, so nothing jumps around.'],
    ['check', 'Today is simpler', 'Your week of check-ins in one ring, your one step for today, then the highlights one at a time.'],
    ['drop', 'Your record at a glance', 'Each part shows what is inside: your medicines, your latest result, your next appointment.'],
    ['tidy', 'Larger text fits', 'With your phone’s text set large, everything still fits. Nothing spills or gets cut off.'],
    ['star', 'Add from the top', 'The + button now sits at the top of the screen, so it never covers anything.'],
  ],
}];

const seen = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
const mark = id => { try { localStorage.setItem(KEY, id); } catch { /* private mode */ } };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// The note to show, if any: the newest, unseen, and not too old.
export function dueNews({ seenId = '', now = Date.now(), news = NEWS } = {}) {
  const n = news[0];
  if (!n || seenId >= n.id) return null;
  if (now - Date.parse(`${n.id}T00:00:00Z`) > KEEP_DAYS * 86400000) return null;
  return n;
}

// force: show it anyway (?whatsnew=1), for Krish to preview.
export function maybeWhatsNew(ctx, { force = false } = {}) {
  if (!force && !ctx.me().dipti) return;
  const n = force ? NEWS[0] : dueNews({ seenId: seen() });
  if (!n || document.querySelector('.sheet-wrap, .flow')) return;
  mark(n.id); // shown once, however it is closed
  ctx.openSheet(`<p class="kicker">What's new</p><h3 class="sheet-title">${esc(n.title)}</h3>
    <div class="wn-list" data-pages="What's new">${n.items.map(([ic, h, b]) => `<div class="wn-item">${icon(ic)}<span><b>${esc(h)}</b><small>${esc(b)}</small></span></div>`).join('')}</div>
    <div class="pic-acts"><button class="btn primary" type="button" data-close>Got it</button></div>`);
}
