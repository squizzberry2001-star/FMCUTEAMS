import { applyStrictCors, clearSessionCookie } from '../_lib/auth.js';

export default async function handler(req: any, res: any) {
  const corsAllowed = applyStrictCors(req, res, 'POST, OPTIONS');
  if (!corsAllowed) {
    res.status(403).json({ ok: false, message: 'Origin tidak diizinkan.' });
    return;
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, message: 'Method not allowed' });
    return;
  }

  clearSessionCookie(req, res);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ ok: true });
}
