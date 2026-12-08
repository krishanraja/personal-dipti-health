import test from 'node:test';
import assert from 'node:assert/strict';

// The chat endpoint end to end, with a scripted model and no Sheet: she must
// only ever see the one answer being written (D76).
process.env.SESSION_SECRET = 'x'.repeat(40);
process.env.ACCESS_CODE = 'Test-Code-9!';
delete process.env.SHEET_API_URL; delete process.env.SHEET_API_SECRET;
const auth = await import('../lib/auth.js');
const { default: handler } = await import('../api/ask.js');

const signedIn = () => { const r = { h: {}, setHeader(k, v) { this.h[k] = v; } }; auth.issueCookie(r, 'dipti', 'a'); return r.h['Set-Cookie'].split(';')[0]; };

async function ask(message, model) {
  globalThis.__mockComplete = model;
  const out = [];
  const res = {
    statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v; }, flushHeaders() {},
    on() {}, write(chunk) { out.push(...String(chunk).split('\n').filter(Boolean).map(l => JSON.parse(l))); return true; }, end() {},
    status(c) { this.statusCode = c; return this; }, json(b) { out.push({ type: 'json', ...b }); },
  };
  await handler({ method: 'POST', headers: { cookie: signedIn() }, body: { message } }, res);
  delete globalThis.__mockComplete;
  return out;
}
const answerJson = reply => JSON.stringify({ reply, urgency: 'routine', doNow: [], watchFor: [], askTheDoctor: [], evidence: [], usedFromRecord: [], replies: [], learned: [] });
const write = async (onText, text) => { for (let i = 0; i < text.length; i += 7) onText(text.slice(i, i + 7)); };
const shown = events => {
  let text = '';
  for (const e of events) { if (e.type === 'delta') text += e.text; if (e.type === 'reset') text = ''; }
  return text;
};

test('a draft written before another search is withdrawn; only the final answer is shown', async () => {
  const events = await ask('My tooth hurts when I bite', async ({ onText, onProgress }) => {
    await write(onText, answerJson('A first draft that will be replaced.'));
    onText(null); onProgress({ kind: 'search' });
    const final = answerJson('The final answer, written once.');
    await write(onText, final);
    return { text: final, model: 'mock', tools: 'search', sources: [] };
  });
  assert.ok(events.some(e => e.type === 'reset'), 'the phone is told to drop the draft');
  assert.equal(shown(events), 'The final answer, written once.');
  assert.equal(events.find(e => e.type === 'answer').answer.reply, 'The final answer, written once.');
});

test('an answer written straight through streams once, with no reset', async () => {
  const events = await ask('My tooth hurts when I bite', async ({ onText, onProgress }) => {
    onProgress({ kind: 'search' });
    onText(null); // a search before any text: nothing to withdraw
    const final = answerJson('Written once, straight through.');
    await write(onText, final);
    return { text: final, model: 'mock', tools: 'search', sources: [] };
  });
  assert.equal(events.filter(e => e.type === 'reset').length, 0);
  assert.equal(shown(events), 'Written once, straight through.');
});

test('progress never flips back to "Typing" between searches', async () => {
  const events = await ask('My tooth hurts when I bite', async ({ onText, onProgress }) => {
    onProgress({ kind: 'search' }); onProgress({ kind: 'results', n: 5 }); onProgress({ kind: 'writing' });
    const final = answerJson('Done.');
    await write(onText, final);
    return { text: final, model: 'mock', tools: 'search', sources: [] };
  });
  assert.ok(!events.some(e => e.type === 'stage' && e.text === 'Typing'));
});
