// The version of the app now live, so a page left open can tell it is out
// of date (public/js/update.js). The commit id is public anyway (the repo is).
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ ok: true, v: process.env.APP_VERSION || process.env.VERCEL_GIT_COMMIT_SHA || 'dev' });
}
