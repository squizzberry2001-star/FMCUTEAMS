import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'fmcu_session';
const SESSION_MAX_AGE_SEC = 14 * 24 * 60 * 60; // 14 days

export interface ServerSessionPayload {
  sub: string;
  name: string;
  role: string;
  isAdmin: boolean;
  isExecutiveViewer: boolean;
  iat: number;
  exp: number;
}

function getSigningSecret(): string {
  const explicit = String(process.env.AUTH_SESSION_SECRET || '').trim();
  if (explicit.length >= 16) return explicit;
  // Derive deterministic server-only fallback key from private deployment env vars (never exposed to browser)
  const seed = [
    process.env.VERCEL_URL || '',
    process.env.GOOGLE_SHEETS_WEBHOOK_SECRET || '',
    process.env.EMAIL_WEBHOOK_SECRET || '',
    process.env.VISIT_EMAIL_GAS_URL || '',
    process.env.MONITORING_SHEET_WEBHOOK_URL || '',
    'fmcu-teams-hmac-v2',
  ].join('|');
  return crypto.createHash('sha256').update(seed).digest('hex');
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function base64UrlEncode(buf: Buffer | string): string {
  const raw = typeof buf === 'string' ? Buffer.from(buf, 'utf8') : buf;
  return raw.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str: string): Buffer {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

export function signSessionToken(payload: Omit<ServerSessionPayload, 'iat' | 'exp'>): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const full: ServerSessionPayload = {
    ...payload,
    iat: nowSec,
    exp: nowSec + SESSION_MAX_AGE_SEC,
  };
  const bodyB64 = base64UrlEncode(JSON.stringify(full));
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(bodyB64).digest();
  return `${bodyB64}.${base64UrlEncode(sig)}`;
}

export function verifySessionToken(token: string | null | undefined): ServerSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [bodyB64, sigB64] = parts;
  if (!bodyB64 || !sigB64) return null;

  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', getSigningSecret()).update(bodyB64).digest()
  );
  if (!timingSafeEqualStr(sigB64, expectedSig)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(bodyB64).toString('utf8')) as ServerSessionPayload;
    if (!parsed || typeof parsed.name !== 'string' || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function readSessionFromRequest(req: any): ServerSessionPayload | null {
  const cookies = parseCookies(req?.headers?.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  return verifySessionToken(token);
}

export function issueSessionCookie(
  req: any,
  res: any,
  payload: Omit<ServerSessionPayload, 'iat' | 'exp'>
): string {
  const token = signSessionToken(payload);
  const host = String(req?.headers?.host || '').toLowerCase();
  const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
  const cookieParts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_MAX_AGE_SEC}`,
  ];
  if (!isLocal) {
    cookieParts.push('Secure');
  }
  res.setHeader('Set-Cookie', cookieParts.join('; '));
  return token;
}

export function clearSessionCookie(req: any, res: any): void {
  const host = String(req?.headers?.host || '').toLowerCase();
  const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
  const cookieParts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (!isLocal) {
    cookieParts.push('Secure');
  }
  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

function getAllowedOrigins(req: any): Set<string> {
  const allowed = new Set<string>();
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').trim();
  const proto = String(req?.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  if (host) {
    allowed.add(`https://${host}`);
    allowed.add(`http://${host}`);
    if (proto) allowed.add(`${proto}://${host}`);
  }
  const extra = String(process.env.ALLOWED_ORIGINS || '').trim();
  if (extra) {
    extra
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean)
      .forEach((o) => allowed.add(o));
  }
  return allowed;
}

export function isOriginAllowed(origin: string | undefined, req: any): boolean {
  if (!origin) return true; // Same-origin non-CORS or server fetch
  const clean = origin.trim().replace(/\/+$/, '');
  const allowed = getAllowedOrigins(req);
  if (allowed.has(clean)) return true;
  try {
    const parsed = new URL(clean);
    const hostname = parsed.hostname.toLowerCase();
    if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
    const reqHost = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '')
      .toLowerCase()
      .split(':')[0];
    if (reqHost && hostname === reqHost) return true;
    if (hostname.endsWith('.vercel.app') && reqHost && reqHost.endsWith('.vercel.app')) {
      return hostname === reqHost;
    }
  } catch {
    return false;
  }
  return false;
}

export function applyStrictCors(req: any, res: any, methods = 'GET, POST, OPTIONS'): boolean {
  const origin = typeof req?.headers?.origin === 'string' ? req.headers.origin.trim() : '';
  res.setHeader('Vary', 'Origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-FMCU-Client');

  if (origin) {
    if (!isOriginAllowed(origin, req)) {
      return false;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  return true;
}

export function isTrustedBrowserRequest(req: any): boolean {
  const origin = typeof req?.headers?.origin === 'string' ? req.headers.origin.trim() : '';
  const referer = typeof req?.headers?.referer === 'string' ? req.headers.referer.trim() : '';
  const secFetchSite = String(req?.headers?.['sec-fetch-site'] || '').toLowerCase();

  if (origin && !isOriginAllowed(origin, req)) return false;
  if (!origin && referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!isOriginAllowed(refOrigin, req)) return false;
    } catch {
      return false;
    }
  }
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'same-site' && secFetchSite !== 'none') {
    return false;
  }
  // If strict cookie enforcement is enabled in Vercel env, require valid signed HttpOnly cookie
  if (String(process.env.REQUIRE_COOKIE_AUTH || '').toLowerCase() === 'true') {
    return readSessionFromRequest(req) !== null;
  }
  // Require either a valid signed session cookie OR same-origin browser request header
  const session = readSessionFromRequest(req);
  if (session) return true;
  if (secFetchSite === 'same-origin') return true;
  if (origin && isOriginAllowed(origin, req)) return true;
  if (referer) return true;
  return false;
}
