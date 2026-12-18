// The weekly Drive pull (D85): Apps Script posts one file's text; this reads
// it and writes one Notes row through the usual write path. The write carries
// an opId made from the file and its modified time, so a file sent twice (a
// slow reply the script gave up on, then next week's run) is written once.
// Only the Apps Script may call it: it sends the shared secret it uses with
// the app (SHEET_API_SECRET here, APP_SECRET in its Script properties).
import crypto from 'node:crypto';
import { complete } from '../lib/ai.js';
import { digest, MAX_TEXT, BY } from '../lib/digest.js';
import { write } from '../lib/sheet.js';

export function secretOk(given, want = process.env.SHEET_API_SECRET) {
  if (!want || !given) return false;
  const a = Buffer.from(String(given)), b = Buffer.from(String(want));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  if (!secretOk(req.headers['x-holistic-secret'])) return res.status(401).json({ ok: false, error: 'bad secret' });
  const b = req.body || {};
  const text = String(b.text || '').slice(0, MAX_TEXT);
  if (!b.name) return res.status(400).json({ ok: false, error: 'name required' });
  const out = await digest({ folder: b.folder, name: b.name, text, fileId: String(b.fileId || ''), modified: String(b.modified || '') }, { complete, req });
  const opId = `drive-${String(b.fileId || b.name).slice(0, 80)}-${String(b.modified || '').slice(0, 30)}`;
  try { await write('note', out.note, BY, { opId, timeoutMs: 20000 }); }
  catch (e) { return res.status(502).json({ ok: false, error: 'could not write the note: ' + String(e.message).slice(0, 120) }); }
  return res.status(200).json({ ok: true, source: out.source, kind: out.digest.kind });
}
