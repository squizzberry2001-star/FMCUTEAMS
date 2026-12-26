import { applyStrictCors, isTrustedBrowserRequest, readSessionFromRequest } from '../_lib/auth.js';
import { resolveServerEmailGasUrls } from '../_lib/emailConfig.js';

function matchProfileKeyFromName(name?: string | null): string {
  const norm = String(name || '').toLowerCase().trim();
  if (norm.includes('widia') && norm.includes('astuti')) return 'widia_astuti';
  if (norm.includes('marisa') && norm.includes('giselina')) return 'marisa_giselina';
  return '';
}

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

  res.setHeader('Cache-Control', 'no-store');

  if (!isTrustedBrowserRequest(req)) {
    res.status(401).json({
      ok: false,
      status: 'UNAUTHORIZED',
      error: 'Sesi login FMCU Teams diperlukan untuk mengirim email laporan.',
    });
    return;
  }

  try {
    const rawBody = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const urls = resolveServerEmailGasUrls();
    const session = readSessionFromRequest(req);

    // Determine target GAS URL STRICTLY server-side:
    // If signed session exists, only allow personal GAS matching that exact authenticated user (Admin can never hijack Widia/Marisa Gmail!).
    const requestedProfileKey = String(rawBody.senderProfileKey || '').trim().toLowerCase();
    const forceRegional = rawBody.forceRegional === true;

    let resolvedProfileKey = '';
    if (!forceRegional) {
      if (session) {
        const sessionProfileKey = matchProfileKeyFromName(session.name);
        if (sessionProfileKey && (!requestedProfileKey || requestedProfileKey === sessionProfileKey)) {
          resolvedProfileKey = sessionProfileKey;
        }
      } else if (requestedProfileKey && urls.personal[requestedProfileKey]) {
        resolvedProfileKey = requestedProfileKey;
      }
    }

    const targetGasUrl =
      (resolvedProfileKey && urls.personal[resolvedProfileKey]) || urls.regional;

    if (!targetGasUrl) {
      res.status(503).json({
        ok: false,
        status: 'NOT_CONFIGURED',
        error: 'Backend Email GAS (VISIT_EMAIL_GAS_URL) belum dikonfigurasi di server Vercel.',
      });
      return;
    }

    // Build clean payload forwarded to GAS & inject server-only EMAIL_WEBHOOK_SECRET
    const forwardPayload: Record<string, any> = {
      ...rawBody,
      action: 'sendVisitEmail',
    };
    delete forwardPayload.senderProfileKey;
    delete forwardPayload.forceRegional;
    delete forwardPayload.gasUrl;

    const emailSecret = String(process.env.EMAIL_WEBHOOK_SECRET || '').trim();
    if (emailSecret) {
      forwardPayload.secret = emailSecret;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 55_000);
    try {
      const sep = targetGasUrl.includes('?') ? '&' : '?';
      const gasRes = await fetch(`${targetGasUrl}${sep}t=${Date.now()}`, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(forwardPayload),
        signal: controller.signal,
      });

      const rawText = await gasRes.text().catch(() => '');
      let gasJson: any = null;
      try {
        gasJson = JSON.parse(rawText || '{}');
      } catch {
        gasJson = null;
      }

      if (!gasRes.ok) {
        res.status(502).json({
          ok: false,
          status: 'UPSTREAM_ERROR',
          error: `Backend email GAS merespons HTTP ${gasRes.status}.`,
        });
        return;
      }

      if (!gasJson || gasJson.ok !== true || gasJson.status !== 'SENT') {
        res.status(200).json({
          ok: false,
          status: gasJson?.status || 'ERROR',
          error: gasJson?.error || gasJson?.message || 'GAS gagal mengirim email.',
        });
        return;
      }

      res.status(200).json(gasJson);
    } finally {
      clearTimeout(timer);
    }
  } catch (err: any) {
    res.status(err?.name === 'AbortError' ? 504 : 500).json({
      ok: false,
      status: 'ERROR',
      error:
        err?.name === 'AbortError'
          ? 'Timeout saat mengirim email melalui server proxy (>55 dtk).'
          : err?.message || 'Server email proxy error.',
    });
  }
}
