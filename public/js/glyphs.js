// Small line icons for Today and My record, drawn on a 24 grid with the
// stroke set in CSS. Abstract shapes only: no faces.
const g = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const GLYPH = {
  tick: g('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  step: g('<path d="M5 20V4"/><path d="M5 4.5h11l-2.5 4 2.5 4H5"/>'),
  alert: g('<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.5v.01"/>'),
  trend: g('<path d="M4 18l5-6 4 3 7-8"/><path d="M15 7h5v5"/>'),
  due: g('<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/><path d="M9 14.5l2 2 4-4"/>'),
  check: g('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5l3 2"/>'),
  link: g('<circle cx="7" cy="12" r="3"/><circle cx="17" cy="12" r="3"/><path d="M10 12h4"/>'),
  pill: g('<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-40 12 12)"/><path d="M9.5 9l5 5"/>'),
  drop: g('<path d="M12 3.5s6 6.5 6 10.5a6 6 0 0 1-12 0c0-4 6-10.5 6-10.5z"/>'),
  cal: g('<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>'),
  ask: g('<path d="M4 5.5h16v10H9l-5 4z"/><path d="M10 9.2a2 2 0 1 1 3 1.7c-.6.4-1 .8-1 1.6"/>'),
  star: g('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>'),
  team: g('<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5"/><circle cx="17" cy="9.5" r="2.4"/><path d="M15.5 14.6c2.3 0 4.1 1.4 4.8 3.9"/>'),
  history: g('<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4.5v4h4"/><path d="M12 8v4.5l3 1.5"/>'),
  tidy: g('<path d="M5 7h14M5 12h10M5 17h7"/>'),
  sparkle: g('<path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z"/><path d="M18.5 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>'),
  chev: g('<path d="M9 5l7 7-7 7"/>'),
};
// One tint per kind of thing, used the same way on every screen.
export const TINT = { step: 'amber', alert: 'amber', trend: 'sky', due: 'clay', check: 'mint', link: 'lilac', pill: 'mint', drop: 'sky', cal: 'clay', ask: 'lilac', star: 'amber', team: 'mint', history: 'sky', tidy: 'lilac', sparkle: 'mint' };
export const icon = (name, tint = TINT[name] || 'mint') => `<span class="g6 g6-${tint}">${GLYPH[name] || ''}</span>`;
