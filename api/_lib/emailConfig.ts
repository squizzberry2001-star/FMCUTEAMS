const GAS_WEBAPP_REGEX = /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec(\?.*)?$/i;

export function isValidGasUrl(url: string): boolean {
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
