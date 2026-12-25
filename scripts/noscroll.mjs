// No-scroll proof. Walks every screen, list page, sheet, panel and flow at
// phone, tablet and desktop sizes (portrait and landscape) and fails if
// anything scrolls, is cut off, or sits outside the window; if text is cut
// outside a deliberate line clamp; if a tap target is under 44px; or if text
// is under 12px. Two places may scroll: the chat thread, and the long-note
// editor (a spoken update can run for pages).
//
// Usage: node scripts/noscroll.mjs <base url> [shots dir] [--quick] [--core] [--only=320x568,844x390]
//        node scripts/noscroll.mjs --self-test   (proves each rule catches a planted fault)
// --core checks the seven sizes the calm reskin promises: 320x640, 390x844,
// 412x915, 844x390, 1280x800, 1440x900 and 1920x1080.
// Run it against the dev server: MOCK_SHEET=1 MOCK_AI=1 node scripts/dev-server.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || '/opt/node-tools/node_modules/playwright');

const SELF = process.argv.includes('--self-test');
const BASE = (!SELF && process.argv[2] && !process.argv[2].startsWith('--') && process.argv[2]) || 'http://localhost:3000';
const SHOTS = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : null;
const QUICK = process.argv.includes('--quick');
const ALLOW_CLAMP = process.argv.includes('--allow-clamp');
// --text-scale=1.3: a phone with its system font size turned up (Android's
// Font size, iOS Larger Text). Every font size and fixed line height in the
// page's styles is multiplied, as the phone does. --core checks every phone
// size at 1 and at 1.3.
const TEXT_SCALE = +((process.argv.find(a => a.startsWith('--text-scale=')) || '').slice(13) || 0);
function scaleText(k) {
  const fix = st => {
    // scaleShorthand: "600 16px/1.2 var(--sans)" keeps its other parts.
    const f = st.getPropertyValue('font');
    if (f && !st.__fontDone) { const nf = f.replace(/(^|\s)(\d+(?:\.\d+)?px)(\/(\d+(?:\.\d+)?px))?/, (m, sp, size, lh, lhv) => `${sp}calc(${size} * ${k})${lh ? (lhv ? `/calc(${lhv} * ${k})` : lh) : ''}`); if (nf !== f) { st.setProperty('font', nf, st.getPropertyPriority('font')); st.__fontDone = 1; return; } }
    for (const prop of ['font-size', 'line-height']) {
      const v = st.getPropertyValue(prop).trim();
      if (!v || /^(inherit|initial|unset|normal)$/.test(v) || /^[\d.]+$/.test(v) || /(em|%)$/.test(v) && !/px/.test(v)) continue;
      st.setProperty(prop, `calc((${v}) * ${k})`, st.getPropertyPriority(prop));
    }
  };
  const walk = rules => { for (const r of rules) { if (r.style) fix(r.style); if (r.cssRules) walk(r.cssRules); } };
  const run = () => {
    for (const sh of document.styleSheets) { if (sh.__scaled) continue; try { walk(sh.cssRules); sh.__scaled = 1; } catch { /* a font sheet from another site */ } }
    if (!document.documentElement.__scaled) { document.documentElement.style.fontSize = `${16 * k}px`; document.documentElement.__scaled = 1; }
  };
  document.addEventListener('DOMContentLoaded', run);
  addEventListener('load', run);
}
const CORE = [[320, 640], [390, 844], [412, 915], [844, 390], [1280, 800], [1440, 900], [1920, 1080]];
const VIEWPORTS = [
  [320, 568], [320, 640], [360, 640], [375, 667], [390, 844], [412, 915], [430, 932], [568, 320], [844, 390],
  [768, 1024], [1024, 768], [1280, 800], [1440, 900], [1920, 1080],
  // Laptops with the browser's own bars taking height.
  [1366, 657], [1440, 760], [1280, 680],
  // A phone with larger text or page zoom on (about 115%): the page is
  // smaller in CSS pixels. Her phone, 9 Nov.
  [358, 644],
].filter((_, i) => !QUICK || [1, 7, 10, 17].includes(i));
if (process.argv.includes('--core')) VIEWPORTS.splice(0, VIEWPORTS.length, ...CORE, ...CORE.filter(v => v[0] < 1024).map(v => [...v, 1.3]));
// --only=320x568,844x390 checks just those sizes.
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
if (ONLY.length) VIEWPORTS.splice(0, VIEWPORTS.length, ...ONLY.map(v => v.split('x').map(Number)));

// Runs in the page: every way content can fail to fit.
function audit(ALLOW_CLAMP = false) {
  const out = [];
  const name = el => el.id ? '#' + el.id : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '');
  const path = el => { const p = []; for (let e = el; e && e !== document.body && p.length < 4; e = e.parentElement) p.unshift(name(e)); return p.join(' > '); };
  const se = document.scrollingElement;
  if (se.scrollHeight > innerHeight + 1 || se.scrollWidth > innerWidth + 1) out.push('page scrolls');
  // With a sheet, panel or flow open, only that layer is checked: it is what she sees.
  const layer = [...document.querySelectorAll('.flow, .sheet-wrap, .panel-wrap, .f5-hand')].pop();
  const visible = el => { for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false; } return true; };
  for (const el of (layer || document.body).querySelectorAll('*')) {
    if (el.closest('.thread, .sr, svg, template, .jbox')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    if (!visible(el)) continue;
    if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) out.push('scrolls: ' + path(el));
    if (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) out.push('scrolls sideways: ' + path(el));
    const leaf = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || /^(BUTTON|INPUT|TEXTAREA|IMG|A|SELECT)$/.test(el.tagName) || el.matches('svg.map');
    if (!leaf) continue;
    if (el.closest('.pg-over')) { out.push('too tall for a page: ' + path(el.closest('.pg-over'))); continue; }
    if (r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.left < -1 || r.top < -1) { out.push('outside the window: ' + path(el)); continue; }
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const ac = getComputedStyle(a);
      if (ac.overflowX === 'visible' && ac.overflowY === 'visible') continue;
      const ar = a.getBoundingClientRect();
      if (r.bottom > ar.bottom + 2 || r.top < ar.top - 2 || r.right > ar.right + 2 || r.left < ar.left - 2) { out.push('cut off: ' + path(el)); break; }
    }
    // Text cut off. A line clamp or an ellipsis that actually cuts words
    // counts too (Krish, 4 Dec: "no cut off components"); with --allow-clamp
    // a deliberate clamp passes, as the first brief allowed.
    const clamped = ALLOW_CLAMP && ((cs.webkitLineClamp && cs.webkitLineClamp !== 'none') || cs.textOverflow === 'ellipsis');
    const cutBelow = cs.overflowY !== 'visible' && el.scrollHeight > el.clientHeight + 2;
    const cutSide = cs.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 2;
    if ((cutBelow || cutSide) && !clamped && !/^(TEXTAREA|INPUT|SELECT)$/.test(el.tagName) && !/(auto|scroll)/.test(cs.overflowY + cs.overflowX)) out.push('text cut: ' + path(el));
    // Text under 12px, after any zoom the pager applied (0px is hidden on purpose).
    const hasText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    const px = parseFloat(cs.fontSize) * (el.currentCSSZoom || 1);
    if (hasText && px > 0 && px < 11.95) out.push(`text under 12px (${px.toFixed(1)}px): ` + path(el));
  }
  // Overlap: two separate pieces of text or controls drawn over each other.
  const scope = layer || document.body;
  const leaves = [...scope.querySelectorAll('*')].filter(el => {
    if (el.closest('.sr, svg, template, .thread, .jbox, .pg-in-l, .pg-in-r, #toast') || !visible(el)) return false;
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || /^(BUTTON|INPUT|TEXTAREA|SELECT|IMG)$/.test(el.tagName);
    if (!own) return false;
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  }).slice(0, 1500);
  const boxes = leaves.map(el => ({ el, r: el.getBoundingClientRect() }));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > 3 && h > 3) out.push(`overlap: ${path(a.el)} over ${path(b.el)}`);
  }
  // Spills: text or a control that reaches outside the card it sits in (the
  // nearest box that paints a background, a border or a shadow).
  const painted = el => {
    if (/^(HTML|BODY)$/.test(el.tagName) || el.matches('#app, .stage, .view, .pg, .pg-body, .pg-item')) return false;
    const c = getComputedStyle(el);
    const bg = c.backgroundColor, a = bg.match(/rgba?\(([^)]+)\)/);
    const hasBg = a && (a[1].split(',')[3] === undefined || parseFloat(a[1].split(',')[3]) > 0.02) && bg !== 'rgba(0, 0, 0, 0)';
    return hasBg || parseFloat(c.borderTopWidth) > 0 || parseFloat(c.borderBottomWidth) > 0 || (c.boxShadow && c.boxShadow !== 'none');
  };
  for (const { el, r } of boxes) {
    let card = el.parentElement;
    while (card && card !== scope && !painted(card)) card = card.parentElement;
    if (!card || card === scope || card === document.body) continue;
    const cr = card.getBoundingClientRect();
    if (r.bottom > cr.bottom + 2 || r.top < cr.top - 2 || r.right > cr.right + 2 || r.left < cr.left - 2) out.push(`spills out of its card: ${path(el)} out of ${path(card)}`);
  }
  // Nothing may sit under a fixed bar or button (the nav, the + button):
  // what is under it can be neither read nor tapped.
  // With a layer open, only bars inside it count (the layer covers the rest).
  const isFixed = el => getComputedStyle(el).position === 'fixed';
  const inFixed = el => { for (let e = el; e && e !== document.body; e = e.parentElement) if (isFixed(e)) return e; return null; };
  const bars = [...scope.querySelectorAll('*')].filter(el => isFixed(el) && el !== layer && !el.closest('#toast, .sr') && visible(el) && painted(el) && el.getBoundingClientRect().width > 20);
  for (const bar of bars) {
    const br = bar.getBoundingClientRect();
    for (const { el, r } of boxes) {
      const own = inFixed(el);
      if (own && own !== layer) continue; // part of a bar itself
      const w = Math.min(r.right, br.right) - Math.max(r.left, br.left), h = Math.min(r.bottom, br.bottom) - Math.max(r.top, br.top);
      if (w > 3 && h > 3) out.push(`under a fixed bar: ${path(el)} under ${path(bar)}`);
    }
  }
  // Cards side by side must not overlap each other.
  const cards = [...scope.querySelectorAll('*')].filter(el => !el.closest('.sr, svg, #toast, .fab') && getComputedStyle(el).position !== 'fixed' && visible(el) && painted(el) && el.getBoundingClientRect().width > 20);
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) {
    const a = cards[i], b = cards[j];
    if (a.parentElement !== b.parentElement) continue;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (w > 2 && h > 2) out.push(`cards overlap: ${path(a)} and ${path(b)}`);
  }
  // Alignment: in a row marked data-align=".selector", the matching part of
  // each child must sit at the same height (figures in a row of tiles).
  for (const row of (layer || document.body).querySelectorAll('[data-align]')) {
    if (!visible(row)) continue;
    const kids = [...row.children].filter(c => visible(c));
    const lines = new Map(); kids.forEach(c => { const t = Math.round(c.getBoundingClientRect().top); if (!lines.has(t)) lines.set(t, []); lines.get(t).push(c); });
    const tops = [...lines.values()].sort((a, b) => b.length - a.length)[0]?.map(c => c.querySelector(row.dataset.align)).filter(Boolean).map(e => e.getBoundingClientRect().bottom) || [];
    if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > 1.5) out.push(`misaligned (${Math.round(Math.max(...tops) - Math.min(...tops))}px): ` + path(row));
  }
  // Every tap target 44px or more each way.
  for (const el of (layer || document.body).querySelectorAll('button, a[href], select, input:not([type="hidden"]), [role="button"], [tabindex="0"]')) {
    if (el.closest('.sr, template') || el.disabled) continue;
    const cs = getComputedStyle(el);
    if (!visible(el) || cs.pointerEvents === 'none') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.width < 43.5 || r.height < 43.5) out.push(`tap target under 44px (${Math.round(r.width)}x${Math.round(r.height)}): ` + path(el));
    if (el.matches('.f5-btn') && r.height > 110) out.push(`a button swollen to ${Math.round(r.height)}px: ` + path(el));
  }
  return [...new Set(out)];
}

const browser = await chromium.launch();
const failures = [];

// --self-test: a page with one planted fault per rule, and one clean page.
// Every rule must catch its fault, and the clean page must pass.
if (SELF) {
  const PLANTED = {
    'page scrolls': '<div style="height:3000px">tall</div>',
    'scrolls:': '<div id="box" style="height:80px;overflow:auto"><p style="height:400px">a long list</p></div>',
    'text cut': '<p id="cut" style="height:20px;overflow:hidden;font-size:16px;line-height:20px;width:200px">One line of text that runs on to a second and a third line here</p>',
    'outside the window': '<button style="position:fixed;left:-200px;top:10px;width:60px;height:60px">Hidden</button>',
    'tap target under 44px': '<button style="width:30px;height:30px;padding:0">x</button>',
    'text under 12px': '<p style="font-size:10px">Tiny words</p>',
    'overlap': '<p style="font-size:16px;margin:0">Words underneath</p><p style="font-size:16px;margin:-14px 0 0">Words on top</p>',
    'spills out of its card': '<div style="background:#eee;height:40px;width:200px;margin:20px"><p style="font-size:16px;margin:0;padding-top:30px">Words that fall out of the card below</p></div>',
    'cards overlap': '<div style="display:grid;grid-template-columns:100px 100px;gap:0"><div style="background:#ddd;width:150px;height:60px"></div><div style="background:#bbb;height:60px"></div></div>',
    'under a fixed bar': '<nav style="position:fixed;left:0;right:0;bottom:0;height:70px;background:#222"><button style="width:60px;height:60px;color:#fff">Tab</button></nav><div style="position:absolute;left:100px;top:790px"><button style="width:140px;height:48px">Under the bar</button></div>',
    'misaligned': '<div data-align="b" style="display:flex;gap:8px"><div style="width:100px;height:80px"><b>6</b></div><div style="width:100px;height:80px;padding-top:20px"><b>2</b></div></div>',
    'text cut (a clamp that cuts)': '<p style="font-size:16px;width:200px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden">A clamp that cuts these words off after two lines, which Krish has ruled out for good</p>',
  };
  const CLEAN = '<p style="font-size:16px">Calm words</p><button style="width:120px;height:48px">Done it</button><div data-align="b" style="display:flex;gap:8px"><div><b>6</b></div><div><b>2</b></div></div>';
  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const shell = body => `<!doctype html><html><head><style>html,body{margin:0}</style></head><body>${body}</body></html>`;
  const missed = [];
  for (const [rule, html] of Object.entries(PLANTED)) {
    await p.setContent(shell(CLEAN + html));
    const bad = await p.evaluate(audit, false);
    const hit = bad.some(b => b.startsWith(rule.split(' (')[0]));
    console.log(`${hit ? 'caught' : 'MISSED'}: ${rule}`);
    if (!hit) missed.push(rule);
  }
  await p.setContent(shell(CLEAN));
  const clean = await p.evaluate(audit, false);
  console.log(clean.length ? `clean page flagged: ${clean.join('; ')}` : 'clean page: passes');
  await browser.close();
  if (missed.length || clean.length) { console.log('Self-test failed.'); process.exit(1); }
  console.log('Self-test passed: every rule catches its planted fault.');
  process.exit(0);
}
let checks = 0;
const wait = (p, ms = 350) => p.waitForTimeout(ms);

async function login(vp, code) {
  const ctx = await browser.newContext({ viewport: { width: vp[0], height: vp[1] }, hasTouch: vp[0] < 1024, isMobile: false });
  const k = vp[2] || TEXT_SCALE;
  if (k && k !== 1) await ctx.addInitScript(scaleText, k);
  const p = await ctx.newPage();
  p.setDefaultTimeout(4000);
  p.on('pageerror', e => failures.push(`${vp.join('x')} page error: ${e.message}`));
  await p.goto(BASE);
  await p.fill('#code', code); await p.click('#loginForm .btn');
  await p.waitForSelector('#app:not([hidden]), #loginWho:not([hidden])', { timeout: 10000 });
  await p.waitForFunction(() => document.querySelector('#sync')?.classList.contains('ok') || document.querySelector('#sync')?.classList.contains('warn'), null, { timeout: 8000 }).catch(() => {});
  // The opening screen clears, then What's new (once per device) is checked
  // and closed.
  await p.waitForSelector('#splash[hidden]', { state: 'attached', timeout: 20000 }).catch(() => failures.push(`${vp.join('x')} the opening screen never cleared`));
  if (await p.waitForSelector('.sheet .wn-list', { timeout: 1500 }).catch(() => null)) { await pages(p, vp, "what's new", '.sheet'); await closeLayer(p); }
  await wait(p, 500);
  return p;
}
async function check(p, vp, label) {
  where = `${vp.join('x')} after ${label}`;
  await wait(p, 420);
  checks++;
  const bad = await p.evaluate(audit, ALLOW_CLAMP);
  if (bad.length) {
    failures.push(`${vp.join('x')} ${label}:\n    ${bad.slice(0, 6).join('\n    ')}`);
    if (process.env.STREAM) console.log(failures[failures.length - 1]);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/fail-${vp.join('x')}-${label.replace(/[^a-z0-9]+/gi, '-')}.png` });
  } else if (SHOTS && process.env.ALL_SHOTS) await p.screenshot({ path: `${SHOTS}/${vp.join('x')}-${label.replace(/[^a-z0-9]+/gi, '-')}.png` });
}
const count = (p, s) => p.locator(s).count();
// Taps the first visible match. Something covering it counts as a failure.
let where = '';
const visibleClick = async (p, s) => {
  const l = p.locator(s).filter({ visible: true }).first();
  if (!(await l.count())) return false;
  try { await l.click({ timeout: 2500 }); return true; } catch (e) {
    const by = /<([a-z]+)[^>]*class="([^"]*)"[^>]*>[^\n]*intercepts pointer events/.exec(e.message);
    failures.push(`${where} could not tap ${s}${by ? ` (covered by ${by[1]}.${by[2].split(' ').join('.')})` : ''}`);
    return false;
  }
};

// Every page of the pager inside `scope`, checked one by one.
// The Back and Next row must not move as the pages turn (Krish, 7 Dec).
async function pages(p, vp, label, scope = '.view:not([hidden])') {
  const footSel = scope.split(',').map(x => `${x.trim()} .pg-foot:not([hidden])`).join(', ');
  const tops = new Set();
  for (let i = 0; i < 12; i++) {
    await check(p, vp, `${label} page ${i + 1}`);
    const f = p.locator(footSel).filter({ visible: true }).first();
    if (await f.count()) { const bb = await f.boundingBox(); if (bb) tops.add(Math.round(bb.y)); }
    const sel = scope.split(',').map(x => `${x.trim()} .pg-foot:not([hidden]) [data-next]:not([disabled])`).join(', ');
    if (!(await visibleClick(p, sel))) break;
  }
  if (tops.size > 1) failures.push(`${vp.join('x')} ${label}: Back and Next move as the pages turn (${[...tops].join(', ')})`);
}
const closeLayer = async p => {
  await p.keyboard.press('Escape'); await wait(p, 120);
  // Whatever is still open is removed, so one failure does not block the rest.
  await p.evaluate(() => document.querySelectorAll('.panel-wrap, .sheet-wrap, .flow, .f5-hand').forEach(e => e.remove()));
};

// Today's folder: a run of bad days comes first, then the files, walked in
// place. Writes are answered here so the next size starts with the same record.
const V = '.view:not([hidden])';
async function folderWalk(p, vp) {
  await p.route('**/api/write', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  if (await visibleClick(p, `${V} [data-run-ok]`)) { await wait(p, 300); await check(p, vp, 'today: after the run card'); }
  if (await visibleClick(p, `${V} [data-folder-open]`)) {
    await wait(p, 400); await pages(p, vp, 'folder: a report', '.fo-stack');
    await visibleClick(p, '.fo-in [data-ok]');
    await p.waitForSelector('.fo-med', { timeout: 20000 }).catch(() => {});
    await wait(p, 300); await pages(p, vp, 'folder: an appointment', '.fo-stack');
    await visibleClick(p, '.fo-in [data-x]'); await wait(p, 300);
  } else failures.push(`${vp.join('x')} no folder card on Today`);
  await p.unroute('**/api/write');
  if (await visibleClick(p, `${V} [data-folder-later]`)) { await wait(p, 300); await check(p, vp, 'today: the insight'); }
  if (!(await count(p, `${V} [data-tip]`))) failures.push(`${vp.join('x')} no insight on Today`);
}
// To do: one card at a time, each checked, then set aside, until it is empty.
async function todoWalk(p, vp, nav) {
  const one = '.sheet .one-card', seen = new Set();
  if (!(await visibleClick(p, `${V} [data-todo]`))) { failures.push(`${vp.join('x')} no way to To do`); return; }
  for (let i = 0; i < 12; i++) {
    await wait(p, 300);
    const id = await p.locator(one).first().getAttribute('data-one').catch(() => null);
    if (!id || seen.has(id)) break;
    seen.add(id);
    await check(p, vp, `to do: ${id.replace(/:.*/, '')}`);
    if (id === 'done') break;
    if (/^signal:/.test(id)) { await visibleClick(p, `${one} [data-sig]`); await wait(p, 900); continue; }
    if (!(await visibleClick(p, `${one} [data-skip]`))) { failures.push(`${vp.join('x')} to do: no way past ${id}`); break; }
  }
  if (!seen.has('done')) failures.push(`${vp.join('x')} To do never reached its end`);
  await closeLayer(p);
  await nav('today');
  if (await visibleClick(p, `${V} [data-check]`)) { await flowWalk(p, vp, 'check-in'); await nav('today'); } else failures.push(`${vp.join('x')} no check-in on Today`);
}
// Inside, Doctors and Results (D95), every sheet each one opens.
async function fiveWalk(p, vp, nav) {
  const must = async (sel, what) => { const ok = await visibleClick(p, sel); if (!ok) failures.push(`${vp.join('x')} ${what}`); await wait(p, 350); return ok; };
  await nav('inside'); await wait(p, 900);
  if (await count(p, `${V} .in-nd.off`)) await check(p, vp, 'inside'); else await check(p, vp, 'inside: a trail');
  if (await must(`${V} [data-step]`, 'no step to open on a trail')) { await pages(p, vp, 'inside: a step', '.sheet'); await closeLayer(p); }
  if (await must(`${V} [data-why]`, 'no way to follow a trail up')) { await pages(p, vp, 'inside: a trail explained', '.sheet'); await closeLayer(p); }
  if (await visibleClick(p, `${V} [data-next]:not([disabled])`)) { await wait(p, 900); await check(p, vp, 'inside: the next trail'); }
  if (await must(`${V} [data-step]`, 'no step on the next trail') && await must('.sheet [data-f]', 'could not follow one thing')) {
    await wait(p, 2600); await check(p, vp, 'inside: one thing');
    // The tapped thing must travel to its new place, never land there in a frame.
    const first = await p.evaluate(() => new Promise(done => {
      const e = [...document.querySelectorAll('.in-nd:not(.me):not(.wait):not(.bye):not(:disabled)')][0]; if (!e || matchMedia('(prefers-reduced-motion: reduce)').matches) return done(0);
      const at = () => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, a = at(); let one;
      e.click(); requestAnimationFrame(() => requestAnimationFrame(() => { one = at(); }));
      setTimeout(() => { const z = at(), far = Math.hypot(z[0] - a[0], z[1] - a[1]); done(far < 30 ? 0 : Math.hypot(one[0] - a[0], one[1] - a[1]) / far); }, 2600);
    }));
    if (first > .7) failures.push(`${vp.join('x')} inside: the tapped thing jumped instead of travelling`);
    await check(p, vp, 'inside: after travelling');
    if (await visibleClick(p, `${V} [data-link]`)) { await wait(p, 300); await pages(p, vp, 'inside: a link', '.sheet'); await closeLayer(p); }
    if (await visibleClick(p, `${V} [data-all]`)) { await wait(p, 300); await pages(p, vp, 'inside: everything that touches it', '.sheet'); await closeLayer(p); }
    if (await must(`${V} [data-choose]`, 'no way to choose a thing')) { await pages(p, vp, 'inside: choose a thing', '.sheet'); await closeLayer(p); }
  }
  await nav('clues'); await wait(p, 600); await check(p, vp, 'doctors');
  if (await visibleClick(p, `${V} [data-pan="1"]`)) { await wait(p, 1200); await check(p, vp, 'doctors: the second thing'); }
  if (await must(`${V} [data-show]`, 'no page to hand over')) { await wait(p, 500); await check(p, vp, 'doctors: the page to hand over'); await closeLayer(p); }
  if (await must(`${V} [data-allclues]`, 'no way to every clue')) {
    await pages(p, vp, 'clues', `${V} .cl-deck`);
    if (await findIn(p, `${V} .cl-card`, `${V} .cl-deck`) && await visibleClick(p, `${V} .cl-card`)) {
      await wait(p, 250); await pages(p, vp, 'clue', `${V} .cl-stack`);
      await visibleClick(p, `${V} [data-back]`); await wait(p, 200);
    } else failures.push(`${vp.join('x')} could not open a clue`);
    if (await visibleClick(p, `${V} [data-appt]`)) { await wait(p, 250); await pages(p, vp, 'clues: appointment', `${V} .cl-stack`); await visibleClick(p, `${V} [data-back]`); await wait(p, 200); }
    await visibleClick(p, `${V} [data-home]`); await wait(p, 200);
  }
  await nav('results'); await wait(p, 300); await pages(p, vp, 'results', `${V} .rs5`);
  if (await must(`${V} .rs-row`, 'no test to open')) { await wait(p, 300); await pages(p, vp, 'results: a story', '.sheet'); await closeLayer(p); }
  if (await must(`${V} [data-every]`, 'no way to every result')) { await pages(p, vp, 'results: every result', '.sheet'); await closeLayer(p); }
}

async function phoneRun(p, vp) {
  const nav = name => visibleClick(p, `.nav-btn[data-go="${name}"]`);
  await nav('today'); await check(p, vp, 'today');
  await folderWalk(p, vp);
  await todoWalk(p, vp, nav);
  // Talk to me, typed (no microphone here): the page, then What I heard.
  await nav('today');
  // With large text on a small phone the link folds away: Talk to me falls
  // back to typing when there is no microphone, as here.
  if (await visibleClick(p, '.view:not([hidden]) [data-type]') || await visibleClick(p, '.view:not([hidden]) [data-talk]')) {
    await p.waitForSelector('.talk-ta', { timeout: 8000 }).catch(() => {});
    await wait(p, 300); await check(p, vp, 'talk: write it down');
    await p.fill('.talk-ta', 'The tooth was eight when I bit the roti. Chakkar aaya jab utthi, twice. Headache since morning. I took Medicine A at nine. I am worried they will pull the tooth out.');
    await visibleClick(p, '.talk [data-show]'); await p.waitForSelector('.talk .heard', { timeout: 15000 }).catch(() => {});
    await wait(p, 300); await pages(p, vp, 'talk: what I heard', '.talk .hstack');
    await visibleClick(p, '.talk [data-x]'); await wait(p, 200);
    await p.evaluate(() => localStorage.removeItem('dipti.talk.pending'));
  } else failures.push(`${vp.join('x')} no way to type a note on Today`);
  if (await findIn(p, '.rt6-home [data-go="appointments"]', '.view:not([hidden]) .rt6-home') && await visibleClick(p, '.rt6-home [data-go="appointments"]') && await visibleClick(p, '[data-add-appt]')) { await check(p, vp, 'add an appointment'); await closeLayer(p); }
  await fiveWalk(p, vp, nav);
  // My care sits behind Record now (mock s1). A second tap on Record goes to its home.
  await visibleClick(p, '.file-btn'); await visibleClick(p, '.view:not([hidden]) .back[data-home]'); await wait(p, 200);
  if (!(await findIn(p, '.rt6-home [data-go="conditions"]', '.view:not([hidden]) .rt6-home') && (await wait(p, 400), await visibleClick(p, '.rt6-home [data-go="conditions"]')))) failures.push(`${vp.join('x')} no way to My care from Record`);
  await wait(p, 200);
  if (await visibleClick(p, '.view:not([hidden]) .back[data-home]')) await wait(p, 150);
  await pages(p, vp, 'conditions list');
  await conditionsWalk(p, vp, false);
  await nav('today');
  await consoleWalk(p, vp, async () => (await visibleClick(p, '#gearBtn')) && (await wait(p, 300), await visibleClick(p, '.sheet [data-add]')));
  await nav('ask'); await check(p, vp, 'ask');
  await feedbackWalk(p, vp, nav);
  await nav('today');
  await layers(p, vp);
}
// The confirm card Ellie shows when she hears a fact has changed.
async function chatUpdate(p, vp) {
  await visibleClick(p, '[data-go="ask"]'); await wait(p, 500);
  if (!(await p.locator('#msg').count())) return;
  // A medicine that is on this record's list, so the proposal is a real one.
  const med = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem('dipti.canon')).medications.find(m => m.status !== 'stopped').name; } catch { return ''; } });
  if (!med) return;
  await p.fill('#msg', `I stopped ${med} today.`);
  await visibleClick(p, '#sendBtn');
  await p.waitForSelector('[data-upd-yes]', { timeout: 15000 }).catch(() => failures.push(`${vp.join('x')} no confirm card after a change was reported`));
  await check(p, vp, 'ask: confirm an update');
  // The picture above an answer (D95), drawn from her own days.
  await p.fill('#msg', 'Why am I tired?'); await visibleClick(p, '#sendBtn');
  await p.waitForSelector('#thread .el-pic svg *', { timeout: 15000, state: 'attached' }).catch(() => failures.push(`${vp.join('x')} no picture with a tiredness answer`));
  await p.waitForSelector('.cm.bot:last-child [data-more]', { timeout: 15000 }).catch(() => {});
  await check(p, vp, 'ask: a picture');
  // A health question: the answer's fuller picture, what helps and its sources open below it.
  // Worded so it never counts as a repeat (one content word), so every size
  // gets the full answer: worth knowing, More detail and Sources.
  await p.fill('#msg', 'What about my tooth?');
  await visibleClick(p, '#sendBtn');
  const more = await p.waitForSelector('.cm.bot:last-child [data-more="detail"]', { timeout: 15000 }).catch(() => null);
  if (!more) { failures.push(`${vp.join('x')} no More detail after a health question`); return; }
  for (const kind of ['detail', 'src']) {
    const btn = p.locator(`.cm.bot:last-child [data-more="${kind}"]`);
    if (!(await btn.count())) { failures.push(`${vp.join('x')} no ${kind === 'detail' ? 'More detail' : 'Sources'} after a health question`); continue; }
    await btn.click(); await wait(p, 500);
    await check(p, vp, `ask: ${kind === 'detail' ? 'more detail' : 'sources'}`);
  }
}

async function flowWalk(p, vp, label) {
  for (let step = 0; step < 9; step++) {
    await check(p, vp, `${label} step ${step + 1}`);
    if (!(await p.locator('.flow').count())) return;
    // Answer the step with its first choice, else move on.
    const choice = p.locator('.flow .o, .flow .tile2, .flow [data-opt]').first();
    const next = p.locator('.flow [data-next], .flow .btn.primary').filter({ visible: true }).first();
    if (await choice.count()) { if (!(await visibleClick(p, '.flow .o, .flow .tile2, .flow [data-opt]'))) break; }
    else if (await next.count()) { if (!(await visibleClick(p, '.flow [data-next], .flow .btn.primary'))) break; }
    else break;
    await wait(p, 200);
  }
  await closeLayer(p);
}

async function conditionsWalk(p, vp, wide) {
  // My care: every area, then every condition inside it.
  const areaIds = await p.evaluate(() => [...document.querySelectorAll('#conds [data-area]')].map(b => b.dataset.area));
  for (let i = 0; i < 6; i++) {
    if (!(await visibleClick(p, '#conds :is(.cv-list, .care6-pages) .pg-foot:not([hidden]) [data-next]:not([disabled])'))) break;
    await wait(p, 120);
    (await p.evaluate(() => [...document.querySelectorAll('#conds [data-area]')].map(b => b.dataset.area))).forEach(x => areaIds.includes(x) || areaIds.push(x));
  }
  const all = new Set();
  for (const a of areaIds) {
    await p.evaluate(() => window.__careHome?.());
    for (let i = 0; i < 6 && !(await p.locator(`#conds [data-area="${a}"]`).isVisible()); i++) {
      if (!(await visibleClick(p, '#conds :is(.cv-list, .care6-pages) .pg-foot:not([hidden]) [data-next]:not([disabled])'))) break;
    }
    if (!(await visibleClick(p, `#conds [data-area="${a}"]`))) continue;
    await wait(p, 150);
    await pages(p, vp, `care area ${a}`, wide ? '#conds .area-col' : '#conds');
    (await p.evaluate(() => [...document.querySelectorAll('#conds [data-c]')].map(b => b.dataset.c))).forEach(x => all.add(x));
    // Phones: each card of the area opens its drawer; the conditions are in one.
    if (!wide) for (const t of ['conds', 'meds', 'results', 'qs', 'story']) {
      if (!(await findIn(p, `#conds [data-t="${t}"]`, '#conds')) || !(await visibleClick(p, `#conds [data-t="${t}"]`))) continue;
      await wait(p, 300);
      await pages(p, vp, `care area ${a}: ${t}`, '.sheet');
      (await p.evaluate(() => [...document.querySelectorAll('.sheet [data-c]')].map(b => b.dataset.c))).forEach(x => all.add(x));
      await closeLayer(p);
    }
    for (let i = 0; i < 6; i++) {
      if (!(await visibleClick(p, '#conds .area-list .pg-foot:not([hidden]) [data-next]:not([disabled])'))) break;
      (await p.evaluate(() => [...document.querySelectorAll('#conds [data-c]')].map(b => b.dataset.c))).forEach(x => all.add(x));
    }
  }
  const list = [...all].slice(0, QUICK ? 4 : 99);
  for (const id of list) {
    await p.evaluate(id => window.__openCondition?.(id), id);
    await wait(p, 200);
    if (!wide) {
      await pages(p, vp, `condition ${id} on its own`, '#conds');
      for (const t of ['facts', 'notes', 'meds', 'results', 'qs']) {
        if (!(await findIn(p, `#conds .cond6 [data-t="${t}"]`, '#conds')) || !(await visibleClick(p, `#conds .cond6 [data-t="${t}"]`))) continue;
        await wait(p, 300); await pages(p, vp, `condition ${id}: ${t}`, '.sheet'); await closeLayer(p);
      }
      if ((await findIn(p, '#conds [data-tab="map"], #conds [data-t="map"]', '#conds')) && await visibleClick(p, '#conds [data-tab="map"], #conds [data-t="map"]')) {
        await check(p, vp, `condition ${id} map`);
        if (await visibleClick(p, '#conds .mn')) {
          await check(p, vp, `condition ${id} link sheet`);
          if (await visibleClick(p, '.ls-nav [data-next]')) await check(p, vp, `condition ${id} link sheet, next`);
          await closeLayer(p);
        }
        if (await visibleClick(p, '#conds [data-f="all"]')) await check(p, vp, `condition ${id} map, all`);
      }
    } else {
      await pages(p, vp, `condition ${id}`, '#conds .cond-col');
      if (await visibleClick(p, '#conds .mn')) await check(p, vp, `condition ${id}, a dot tapped`);
    }
  }
}

// Feedback: a chip, some words, then sent.
async function feedbackWalk(p, vp, go) {
  // On a phone Feedback lives in settings (D83); wide screens keep its tab.
  const opened = (await go('feedback')) || ((await visibleClick(p, '#gearBtn')) && (await wait(p, 300), await visibleClick(p, '.sheet [data-feedback]')));
  if (!opened) { failures.push(`${vp.join('x')} no way to open Feedback`); return; }
  await wait(p, 300);
  await check(p, vp, 'feedback');
  if (!(await visibleClick(p, '#fb [data-chip]'))) { failures.push(`${vp.join('x')} feedback chip not tappable`); return; }
  await check(p, vp, 'feedback: chip picked');
  await p.fill('#fbText', 'The map was hard to read on my phone. '.repeat(6));
  await check(p, vp, 'feedback: written');
  if (!(await visibleClick(p, '#fb [data-send]'))) { failures.push(`${vp.join('x')} feedback send not tappable`); return; }
  await p.waitForSelector('#fb [data-again]', { timeout: 10000 }).catch(() => failures.push(`${vp.join('x')} feedback did not reach sent`));
  await check(p, vp, 'feedback: sent');
  if (await visibleClick(p, '#fb [data-again]')) await check(p, vp, 'feedback: send another');
}

// The input console and every entry in it.
// Turns the console's pages until `sel` is in view (back to the first page,
// then forward).
async function findIn(p, sel, scope = '.flow') {
  for (let i = 0; i < 16 && await p.locator(`${scope} .pg-foot:not([hidden]) [data-prev]:not([disabled])`).count(); i++) { await p.locator(`${scope} .pg-foot:not([hidden]) [data-prev]`).first().click(); await wait(p, 120); }
  for (let i = 0; i < 16; i++) {
    if (await p.locator(sel).filter({ visible: true }).count()) return true;
    const next = p.locator(`${scope} .pg-foot:not([hidden]) [data-next]:not([disabled])`);
    if (!(await next.count())) return false;
    await next.first().click(); await wait(p, 150);
  }
  return false;
}
async function consoleWalk(p, vp, open) {
  const back = () => visibleClick(p, '.flow [data-back]');
  const tap = async sel => (await findIn(p, sel)) && visibleClick(p, sel);
  if (!(await open())) { failures.push(`${vp.join('x')} no way to open the console`); return; }
  await pages(p, vp, 'console', '.flow');
  if (await tap('.flow [data-c="med"]')) {
    await pages(p, vp, 'console: which medicine', '.flow');
    if (await visibleClick(p, '.flow [data-m]:not([data-m=""])')) { await check(p, vp, 'console: what changed');
      if (await visibleClick(p, '.flow [data-ch="dose"]')) { await check(p, vp, 'console: new dose'); await back(); }
      await back(); }
    if (await visibleClick(p, '.flow .pg-foot:not([hidden]) [data-next]:not([disabled])')) await wait(p, 150);
    if (await visibleClick(p, '.flow [data-m=""]')) { await check(p, vp, 'console: a new medicine'); await back(); }
    await back();
  }
  if (await tap('.flow [data-c="result"]')) {
    await check(p, vp, 'console: a test result');
    if (await visibleClick(p, '.flow [data-r="type"]')) { await check(p, vp, 'console: type a result');
      await p.fill('#rTest', 'HbA1c'); await p.fill('#rVal', '5.6 %');
      if (await visibleClick(p, '.flow [data-save]')) { await wait(p, 600); await check(p, vp, 'console: saved'); await visibleClick(p, '.flow [data-again]'); }
    }
  }
  if (await tap('.flow [data-c="question"]')) { await check(p, vp, 'console: a question'); await back(); }
  if (await tap('.flow [data-c="journal"]')) {
    await check(p, vp, 'console: long note');
    await p.fill('#jText', 'Woke up tired and the tooth throbbed all morning. '.repeat(80));
    await check(p, vp, 'console: long note, very long');
    if (await visibleClick(p, '.flow [data-save]')) { await wait(p, 600); await check(p, vp, 'console: long note saved'); }
  }
  await closeLayer(p);
}

// The picture sheet, every page of it, then "Think it through".
async function pictureWalk(p, vp, opener) {
  if (!(await visibleClick(p, opener))) { failures.push(`${vp.join('x')} could not open the picture`); return; }
  await wait(p, 300);
  await pages(p, vp, 'your picture', '.sheet');
  if (await visibleClick(p, '.sheet [data-think]')) {
    await p.waitForSelector('.sheet [data-think-out]:not([hidden])', { timeout: 15000 }).catch(() => failures.push(`${vp.join('x')} no write-up after Think it through`));
    await check(p, vp, 'your picture: thought through');
  } else failures.push(`${vp.join('x')} no Think it through`);
  await closeLayer(p);
}

async function layers(p, vp) {
  if (await visibleClick(p, '#gearBtn')) { await check(p, vp, 'settings sheet'); await closeLayer(p); }
  if ((await visibleClick(p, '#gearBtn')) && (await wait(p, 300), await visibleClick(p, '.sheet [data-brief]'))) {
    await pages(p, vp, 'summary: pick a doctor', '.sheet');
    if (await visibleClick(p, '.sheet [data-doc]')) await pages(p, vp, 'summary text', '.sheet');
    await closeLayer(p);
  }
}

async function wideRun(p, vp) {
  const tab = name => visibleClick(p, `.tt[data-go="${name}"]`);
  await tab('today'); await check(p, vp, 'today (wide)');
  if (!(await count(p, '.td-side .f5-pan'))) failures.push(`${vp.join('x')} no things to take beside Today`);
  await folderWalk(p, vp);
  await todoWalk(p, vp, tab);
  await fiveWalk(p, vp, tab);
  await visibleClick(p, '.file-btn'); await check(p, vp, 'record');
  for (const s of ['priorities', 'medicines', 'results', 'questions', 'gaps', 'appointments', 'doctors', 'history']) {
    await visibleClick(p, '.file-btn');
    if (await visibleClick(p, '.back[data-home]')) await wait(p, 150);
    if (await visibleClick(p, `.rec-tiles [data-go="${s}"]`)) await pages(p, vp, `record ${s}`);
  }
  await visibleClick(p, '.file-btn');
  if (await visibleClick(p, '.rec-actions [data-care]')) { await wait(p, 300); await check(p, vp, 'conditions'); }
  else failures.push(`${vp.join('x')} no way to My care from Record`);
  await conditionsWalk(p, vp, true);
  await visibleClick(p, '.file-btn');
  await consoleWalk(p, vp, () => visibleClick(p, '#addTop'));
  await tab('ask'); await check(p, vp, 'ask');
  await feedbackWalk(p, vp, tab);
  await tab('today');
  await layers(p, vp);
}

for (const vp of VIEWPORTS) {
  for (const code of QUICK ? ['dipti-local'] : ['dipti-local', 'local']) {
    let p;
    try {
    p = await login(vp, code);
    if (code === 'local') {
      // Family code: the who-picker first, then a quick pass.
      await check(p, vp, 'who is using this');
      await visibleClick(p, '[data-who="Krish"], [data-who]');
      await p.waitForSelector('#app:not([hidden])'); await wait(p, 600);
      await check(p, vp, 'family: first screen');
      await p.context().close();
      continue;
    }
    if (vp[0] >= 1024) await wideRun(p, vp); else await phoneRun(p, vp);
    await chatUpdate(p, vp);
    await p.context().close();
    } catch (e) {
      // A step that could not run is a failure too, never a silent pass.
      failures.push(`${vp.join('x')} ${code}: run stopped: ${String(e.message).split('\n')[0]}`);
      await p?.context().close().catch(() => {});
    }
  }
}
await browser.close();
console.log(`${checks} screens checked at ${VIEWPORTS.length} sizes`);
if (failures.length) {
  console.log(`${failures.length} failed:\n  ` + failures.join('\n  '));
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(`${SHOTS}/failures.txt`, failures.join("\n")); }
  process.exit(1);
}
console.log('No scrolling, nothing cut off, nothing outside the window.');
