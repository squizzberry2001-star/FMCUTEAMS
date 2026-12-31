import { applyStrictCors } from '../_lib/auth.js';

/**
 * Lightweight server time calibration endpoint so running timers and multi-device
 * conflict timestamps stay synchronized across phones/laptops regardless of local clock skew.
 */
export default async function handler(req: any, res: any) {
  const corsAllowed = applyStrictCors(req, res, 'GET, OPTIONS');
  if (!corsAllowed) {
    res.status(403).json({ ok: false, message: 'Origin tidak diizinkan.' });
    return;
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, message: 'Method not allowed' });
    return;
  }

  const nowMs = Date.now();
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.status(200).json({
    ok: true,
    nowMs,
    iso: new Date(nowMs).toISOString(),
  });
}
