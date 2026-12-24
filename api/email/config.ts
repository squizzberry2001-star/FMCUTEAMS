export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, message: 'Method not allowed' });
    return;
  }

  const gasUrl = String(
    process.env.VISIT_EMAIL_GAS_URL ||
      process.env.VITE_VISIT_EMAIL_GAS_URL ||
      ''
  ).trim();

  const userGasUrls: Record<string, string> = {};
  const widiaUrl = String(
    process.env.VISIT_EMAIL_GAS_URL_WIDIA_ASTUTI ||
      process.env.VITE_VISIT_EMAIL_GAS_URL_WIDIA_ASTUTI ||
      ''
  ).trim();
  if (widiaUrl) {
    userGasUrls.widia_astuti = widiaUrl;
  }

  const marisaUrl = String(
    process.env.VISIT_EMAIL_GAS_URL_MARISA_GISELINA ||
      process.env.VITE_VISIT_EMAIL_GAS_URL_MARISA_GISELINA ||
      ''
  ).trim();
  if (marisaUrl) {
    userGasUrls.marisa_giselina = marisaUrl;
  }

  res.status(200).json({
    ok: Boolean(gasUrl || Object.keys(userGasUrls).length > 0),
    gasUrl,
    userGasUrls,
    fromAddress: 'regional.bestie@familymartindonesia.com',
    trialModeDefault: false,
  });
}
