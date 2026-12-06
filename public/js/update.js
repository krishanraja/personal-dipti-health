// Quiet updates. A page left open in the background keeps running the old
// app; when she comes back to it and a newer version is live, it reloads,
// but only when she is not in the middle of something. Her drafts and
// waiting writes are kept on the phone, so a reload loses nothing.

// Pure, for the tests: reload when a known newer version is live and
// nothing is open or half typed.
export function shouldReload({ current, latest, busy }) {
  return Boolean(current && latest && current !== 'dev' && latest !== current && !busy);
}

// Something she is doing that a reload would interrupt.
export function busyNow(doc = document) {
  if (doc.querySelector('.flow, .sheet-wrap, .panel-wrap')) return true;
  const el = doc.activeElement;
  if (el && /^(INPUT|TEXTAREA)$/.test(el.tagName)) return true;
  // Words typed but not sent, anywhere on the page.
  return [...doc.querySelectorAll('textarea, input[type="text"], input:not([type])')].some(t => t.value && t.value.trim() && !t.closest('[hidden]'));
}

const ask = async () => {
  try {
    const r = await fetch('/api/version', { cache: 'no-store', signal: AbortSignal.timeout(6000) });
    return r.ok ? (await r.json()).v : null;
  } catch { return null; }
};

let watching = false;
export function watchForUpdates({ every = 30 * 60000, idle = 60000 } = {}) {
  if (watching) return; // start-up can run twice (after choosing who you are)
  watching = true;
  let current = null, waiting = false;
  ask().then(v => { current = v; });
  const check = async () => {
    if (document.visibilityState !== 'visible' || !current || current === 'dev') return;
    const latest = waiting ? 'new' : await ask();
    if (!latest || latest === current) return;
    waiting = true;
    if (shouldReload({ current, latest: latest === 'new' ? `${current}+` : latest, busy: busyNow() })) location.reload();
  };
  document.addEventListener('visibilitychange', check);
  addEventListener('focus', check);
  setInterval(check, every);
  // Once a new version is known but she was busy: try again every minute.
  setInterval(() => { if (waiting) check(); }, idle);
}
