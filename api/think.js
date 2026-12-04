// "Think it through": an on-demand write-up of the top of her picture. The
// record is read here, on the server, and the items are worked out by rules;
// the model only connects them, and its words are checked (lib/think.js).
import { requireAuth } from '../lib/auth.js';
import { readCanon } from '../lib/sheet.js';
import { complete } from '../lib/ai.js';
import { thinkThrough } from '../lib/think.js';
import { localDay } from '../public/js/dipti-model.js';

export default async function handler(req, res) {
  if (!requireAuth(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  let canon;
  try { canon = await readCanon({ timeoutMs: 12000 }); }
  catch { return res.status(200).json({ ok: false, error: 'Your record could not be loaded just now.' }); }
  const out = await thinkThrough(canon, { complete, req, today: localDay(Date.now()) });
  return res.status(200).json({ ok: true, ...out });
}
