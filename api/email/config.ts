import { applyStrictCors, isTrustedBrowserRequest, readSessionFromRequest } from '../_lib/auth';

const GAS_WEBAPP_REGEX = /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec(\?.*)?$/i;

function isValidGasUrl(url: string): boolean {
  return GAS_WEBAPP_REGEX.test(String(url || '').trim());
}

export function resolveServerEmailGasUrls(): {
  regional: string;
  personal: Record<string, string>;
} {
  const regional = String(
    process.env.VISIT_EMAIL_GAS_URL || process.env.VITE_VISIT_EMAIL_GAS_URL || ''
  ).trim();
  const personal: Record<string, string> = {};

  const widiaUrl = String(
    process.env.VISIT_EMAIL_GAS_URL_WIDIA_ASTUTI ||
      process.env.VITE_VISIT_EMAIL_GAS_URL_WIDIA_ASTUTI ||
      ''
  ).trim();
  if (isValidGasUrl(widiaUrl)) personal.widia_astuti = widiaUrl;

  const marisaUrl = String(
    process.env.VISIT_EMAIL_GAS_URL_MARISA_GISELINA ||
      process.env.VITE_VISIT_EMAIL_GAS_URL_MARISA_GISELINA ||
      ''
  ).trim();
  if (isValidGasUrl(marisaUrl)) personal.marisa_giselina = marisaUrl;

  return {
    regional: isValidGasUrl(regional) ? regional : '',
    personal,
  };
}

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

  res.setHeader('Cache-Control', 'no-store');

  if (!isTrustedBrowserRequest(req)) {
    res.status(401).json({ ok: false, message: 'Akses konfigurasi email memerlukan sesi FMCU Teams.' });
    return;
  }

  const urls = resolveServerEmailGasUrls();
  const session = readSessionFromRequest(req);
  const configuredPersonalKeys = Object.keys(urls.personal);
  const hasRegional = Boolean(urls.regional);

  // Optional live server-side status ping (GET /api/email/config?ping=1&profileKey=widia_astuti|marisa_giselina|regional)
  // Checks GAS readiness without EVER exposing raw secret GAS URLs to the browser!
  const shouldPing = req.query?.ping === '1' || req.query?.ping === 'true';
  if (shouldPing) {
    const requestedProfile = String(req.query?.profileKey || '').trim().toLowerCase();
    const targetUrl =
      requestedProfile && requestedProfile !== 'regional' && urls.personal[requestedProfile]
        ? urls.personal[requestedProfile]
        : urls.regional;

    if (!targetUrl) {
      res.status(200).json({
        ok: false,
        emailSenderReady: false,
        proxyEnabled: true,
        error: 'Backend Email GAS belum dikonfigurasi di server Vercel.',
      });
      return;
    }

    try {
      const sep = targetUrl.includes('?') ? '&' : '?';
      const gasRes = await fetch(`${targetUrl}${sep}action=emailStatus&t=${Date.now()}`, {
        method: 'GET',
        redirect: 'follow',
      });
      const parsed = await gasRes.json().catch(() => null);
      const ready = Boolean(
        gasRes.ok &&
          parsed &&
          (parsed.emailSenderReady === true || parsed.status === 'ONLINE' || parsed.ok === true)
      );
      res.status(200).json({
        ok: ready,
        emailSenderReady: ready,
        proxyEnabled: true,
        accountExecuting: parsed?.accountExecuting || 'regional.bestie@familymartindonesia.com',
        remainingDailyQuota:
          typeof parsed?.remainingDailyQuota === 'number' ? parsed.remainingDailyQuota : null,
        service: parsed?.service || 'FMCU Visit Report - Email Sender',
        isPersonalSender: Boolean(parsed?.isPersonalSender),
        ownerKey: parsed?.ownerKey || '',
        ownerName: parsed?.ownerName || '',
        autoCcRegional: parsed?.autoCcRegional || '',
        error: ready ? undefined : parsed?.error || 'Backend email GAS belum merespons status siap.',
      });
      return;
    } catch (err: any) {
      res.status(200).json({
        ok: false,
        emailSenderReady: false,
        proxyEnabled: true,
        error: err?.message || 'Gagal menghubungi backend email GAS.',
      });
      return;
    }
  }

  // SECURITY: Never leak raw GAS Web App URLs (gasUrl / userGasUrls) to the browser!
  // Clients route email delivery securely through POST /api/email/send.
  res.status(200).json({
    ok: hasRegional || configuredPersonalKeys.length > 0,
    proxyEnabled: true,
    configuredRegional: hasRegional,
    configuredPersonalKeys,
    authenticatedUser: session?.name || null,
    fromAddress: 'regional.bestie@familymartindonesia.com',
    trialModeDefault: false,
  });
}
