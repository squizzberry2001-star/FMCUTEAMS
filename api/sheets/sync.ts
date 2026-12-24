const FIRESTORE_CONFIG_DOC_URL =
  'https://firestore.googleapis.com/v1/projects/nso-system/databases/(default)/documents/app_config/monitoring_sheet_v1';

const GAS_WEBAPP_REGEX = /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec(\?.*)?$/i;

let cachedFirestoreWebhookUrl = '';
let cachedFirestoreFetchedAt = 0;

function isValidGasUrl(url: unknown): url is string {
  return typeof url === 'string' && GAS_WEBAPP_REGEX.test(url.trim());
}

async function fetchSharedWebhookFromFirestore(force = false): Promise<string> {
  const now = Date.now();
  if (!force && cachedFirestoreFetchedAt > 0 && now - cachedFirestoreFetchedAt < 60_000) {
    return cachedFirestoreWebhookUrl;
  }
  try {
    const res = await fetch(FIRESTORE_CONFIG_DOC_URL, { method: 'GET' });
    cachedFirestoreFetchedAt = now;
    if (!res.ok) return cachedFirestoreWebhookUrl;
    const doc = await res.json();
    const url = String(doc?.fields?.webhookUrl?.stringValue || '').trim();
    if (isValidGasUrl(url)) {
      cachedFirestoreWebhookUrl = url;
      return url;
    }
  } catch {
    // ignore transient Firestore read errors
  }
  return cachedFirestoreWebhookUrl;
}

async function resolveTargetWebhook(explicitOverride?: string, forceFresh = false): Promise<{
  url: string;
  source: 'override' | 'env' | 'firestore' | 'none';
}> {
  if (explicitOverride && isValidGasUrl(explicitOverride)) {
    return { url: explicitOverride.trim(), source: 'override' };
  }
  const envUrl = String(
    process.env.MONITORING_SHEET_WEBHOOK_URL ||
      process.env.VITE_MONITORING_SHEET_WEBHOOK_URL ||
      process.env.GOOGLE_SHEETS_WEBHOOK_URL ||
      ''
  ).trim();
  if (isValidGasUrl(envUrl)) {
    return { url: envUrl, source: 'env' };
  }
  const sharedUrl = await fetchSharedWebhookFromFirestore(forceFresh);
  if (isValidGasUrl(sharedUrl)) {
    return { url: sharedUrl, source: 'firestore' };
  }
  return { url: '', source: 'none' };
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  // GET /api/sheets/sync -> check configuration & optionally ping GAS Web App live
  if (req.method === 'GET') {
    const queryWebhook = typeof req.query?.webhookUrl === 'string' ? req.query.webhookUrl.trim() : '';
    const shouldPing = req.query?.ping === '1' || req.query?.ping === 'true';
    const resolved = await resolveTargetWebhook(queryWebhook, true);

    if (!resolved.url) {
      res.status(200).json({
        ok: false,
        configured: false,
        online: false,
        source: 'none',
        webhookUrl: '',
        message: 'MONITORING_SHEET_WEBHOOK_URL belum dikonfigurasi.',
      });
      return;
    }

    if (!shouldPing) {
      res.status(200).json({
        ok: true,
        configured: true,
        source: resolved.source,
        webhookUrl: resolved.url,
      });
      return;
    }

    try {
      const sep = resolved.url.includes('?') ? '&' : '?';
      const pingRes = await fetch(`${resolved.url}${sep}action=status&t=${Date.now()}`, {
        method: 'GET',
        redirect: 'follow',
      });
      const rawText = await pingRes.text();
      let parsed: any = null;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }

      const isOnline = Boolean(
        pingRes.ok &&
          parsed &&
          (parsed.status === 'ONLINE' || parsed.ok === true) &&
          /FMCU Monitoring/i.test(String(parsed.service || ''))
      );

      res.status(200).json({
        ok: isOnline,
        configured: true,
        online: isOnline,
        source: resolved.source,
        webhookUrl: resolved.url,
        version: parsed?.version || '1.0.0',
        service: parsed?.service || '',
        spreadsheetId: parsed?.spreadsheetId || '',
        spreadsheetName: parsed?.spreadsheetName || '',
        supportedEvents: Array.isArray(parsed?.supportedEvents) ? parsed.supportedEvents : [],
        message: isOnline
          ? 'Koneksi Spreadsheet Monitoring Realtime aktif.'
          : 'URL GAS aktif, tetapi belum berisi script MonitoringAutoSync.gs atau akses belum diatur "Anyone".',
      });
      return;
    } catch (err: any) {
      res.status(200).json({
        ok: false,
        configured: true,
        online: false,
        source: resolved.source,
        webhookUrl: resolved.url,
        message: err?.message || 'Gagal menghubungi Google Apps Script MonitoringAutoSync.gs.',
      });
      return;
    }
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, message: 'Method not allowed' });
    return;
  }

  try {
    const rawBody = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const overrideUrl = typeof rawBody.webhookUrl === 'string' ? rawBody.webhookUrl.trim() : '';
    const resolved = await resolveTargetWebhook(overrideUrl, false);
    const secret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET;

    if (!resolved.url) {
      res.status(200).json({
        ok: false,
        configured: false,
        message: 'MONITORING_SHEET_WEBHOOK_URL belum dikonfigurasi.',
      });
      return;
    }

    // Strip internal routing field before forwarding to GAS
    const cleanPayload = { ...rawBody };
    delete cleanPayload.webhookUrl;

    const isMonitoringEvent = Boolean(cleanPayload && typeof cleanPayload.event === 'string');
    const forwardBody = isMonitoringEvent ? cleanPayload : { secret, payload: cleanPayload };
    const sep = resolved.url.includes('?') ? '&' : '?';

    const response = await fetch(`${resolved.url}${sep}t=${Date.now()}`, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'content-type': isMonitoringEvent ? 'text/plain;charset=utf-8' : 'application/json' },
      body: JSON.stringify(forwardBody),
    });

    const text = await response.text().catch(() => '');
    let gasJson: any = null;
    try {
      gasJson = JSON.parse(text);
    } catch {
      gasJson = null;
    }

    if (!response.ok) {
      res.status(502).json({
        ok: false,
        status: response.status,
        message: 'Spreadsheet webhook gagal merespons (HTTP ' + response.status + ').',
      });
      return;
    }

    const gasOk = Boolean(
      gasJson && (gasJson.status === 'SUCCESS' || gasJson.ok === true)
    );
    res.status(200).json({
      ok: gasOk,
      status: gasJson?.status || (gasOk ? 'SUCCESS' : 'ERROR'),
      event: gasJson?.event || cleanPayload.event || '',
      result: gasJson?.result || gasJson?.summary || null,
      message: gasJson?.message || (gasOk ? 'Synced' : 'GAS mengembalikan error.'),
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, message: err?.message || 'Sheets sync error' });
  }
}
