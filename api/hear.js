// "What I heard": sorts a voice note into pieces she confirms with a tap
// (lib/hear.js). Nothing is written here; saving happens through
// /api/write only after she taps "Looks right, save it".
import { requireAuth } from '../lib/auth.js';
import { readCanon } from '../lib/sheet.js';
import { complete } from '../lib/ai.js';
import { hear } from '../lib/hear.js';

export default async function handler(req, res) {
  if (!requireAuth(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  const text = String(req.body?.text || '').trim().slice(0, 8000);
  if (!text) return res.status(400).json({ ok: false, error: 'Nothing to hear yet.' });
  let canon = null;
  try { canon = await readCanon({ timeoutMs: 10000 }); } catch { /* her tablet list is a help, not a must */ }
  const out = await hear(text, canon, { complete, req });
  return res.status(200).json({ ok: true, ...out });
}
