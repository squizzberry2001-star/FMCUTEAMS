import { applyStrictCors } from './_lib/auth.js';

const MAX_PROXY_BYTES = 10 * 1024 * 1024; // 10 MB hard cap against OOM/DoS
const MAX_REDIRECT_HOPS = 4;

// Strict allowlist of public Google image / Drive / Firebase Storage hosts (blocks SSRF to internal/private IPs)
const ALLOWED_UPSTREAM_HOSTS = new Set<string>([
  'lh3.googleusercontent.com',
  'lh4.googleusercontent.com',
  'lh5.googleusercontent.com',
  'lh6.googleusercontent.com',
  'drive.google.com',
  'drive.usercontent.google.com',
  'docs.google.com',
  'storage.googleapis.com',
  'firebasestorage.googleapis.com',
]);

function isAllowedUpstreamUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_UPSTREAM_HOSTS.has(host)) return true;
    // Allow *.googleusercontent.com image CDN subdomains (e.g. lh3-rt, doc-08-24-docs)
    if (host.endsWith('.googleusercontent.com')) return true;
    return false;
  } catch {
    return false;
  }
}

function extractGoogleDriveFileId(url: string): string | null {
  const m1 = url.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m1) return m1[1];
  const m2 = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m2) return m2[1];
  const m3 = url.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (m3) return m3[1];
  return null;
}

/**
 * STRICT raster-only magic-bytes sniffing (JPEG / PNG / GIF / WEBP).
 * Explicitly rejects SVG (image/svg+xml), HTML, XML, and JavaScript to eliminate same-origin XSS!
 */
function detectRasterImageMimeFromBytes(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  // GIF: 47 49 46 38
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return 'image/gif';
  // WEBP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

async function readStreamWithLimit(response: Response, maxBytes: number): Promise<Buffer | null> {
  const contentLenHeader = response.headers.get('content-length');
  if (contentLenHeader) {
    const declared = Number(contentLenHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
  }

  if (!response.body) {
    const ab = await response.arrayBuffer();
    if (ab.byteLength > maxBytes) throw new Error('PAYLOAD_TOO_LARGE');
    return Buffer.from(ab);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {}
        throw new Error('PAYLOAD_TOO_LARGE');
      }
      chunks.push(value);
    }
  }

  return Buffer.concat(chunks);
}

async function fetchValidRasterImageBuffer(
  initialUrl: string,
  signal: AbortSignal
): Promise<{ buffer: Buffer; contentType: string } | null> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    if (!isAllowedUpstreamUrl(currentUrl)) {
      return null;
    }

    const response = await fetch(currentUrl, {
      redirect: 'manual',
      signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'image/webp,image/png,image/jpeg,image/gif,*/*;q=0.5',
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (!loc) return null;
      try {
        currentUrl = new URL(loc, currentUrl).toString();
      } catch {
        return null;
      }
      continue;
    }

    if (!response.ok) return null;

    const rawCt = (response.headers.get('content-type') || '').toLowerCase();
    // Explicitly reject SVG or HTML responses immediately
    if (rawCt.includes('svg') || rawCt.includes('text/html') || rawCt.includes('javascript')) {
      return null;
    }

    const buf = await readStreamWithLimit(response, MAX_PROXY_BYTES);
    if (!buf || buf.length === 0) return null;

    // REQUIRE proven raster magic bytes — NEVER fall back to untrusted upstream Content-Type!
    const sniffedMime = detectRasterImageMimeFromBytes(buf);
    if (!sniffedMime) {
      return null;
    }

    return {
      buffer: buf,
      contentType: sniffedMime,
    };
  }

  return null;
}

export default async function handler(req: any, res: any) {
  const corsAllowed = applyStrictCors(req, res, 'GET, OPTIONS');
  if (!corsAllowed) {
    res.status(403).send('Forbidden origin');
    return;
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).send('Method not allowed');
    return;
  }

  const rawUrl = Array.isArray(req.query?.url) ? req.query.url[0] : req.query?.url;
  if (!rawUrl || typeof rawUrl !== 'string') {
    res.setHeader('Cache-Control', 'no-store');
    res.status(400).send('Missing url');
    return;
  }

  if (!isAllowedUpstreamUrl(rawUrl)) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(403).send('Upstream host is not permitted');
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14_000);

  try {
    const candidates: string[] = [];
    const driveId = extractGoogleDriveFileId(rawUrl);
    if (driveId) {
      // Bare lh3.googleusercontent.com/d/<ID> without =w/=s defaults to a tiny 512px thumbnail!
      // Always prioritize full-HD (=w2400) variants first unless caller already asked for >=1600px or =s0.
      const explicitSizeMatch = rawUrl.match(/=(?:w|s)(\d+)\b/i);
      const explicitSize = explicitSizeMatch ? Number(explicitSizeMatch[1]) : -1;
      const isAlreadyFullRes = explicitSize === 0 || explicitSize >= 1600;

      const prioritized = isAlreadyFullRes
        ? [
            rawUrl,
            `https://lh3.googleusercontent.com/d/${driveId}=w2400`,
            `https://drive.google.com/thumbnail?id=${driveId}&sz=w2400`,
            `https://drive.usercontent.google.com/download?id=${driveId}&export=view`,
            `https://lh3.googleusercontent.com/d/${driveId}=w1600`,
          ]
        : [
            `https://lh3.googleusercontent.com/d/${driveId}=w2400`,
            `https://drive.google.com/thumbnail?id=${driveId}&sz=w2400`,
            `https://drive.usercontent.google.com/download?id=${driveId}&export=view`,
            `https://lh3.googleusercontent.com/d/${driveId}=w1600`,
            rawUrl,
          ];
      for (const alt of prioritized) {
        if (!candidates.includes(alt)) candidates.push(alt);
      }
    } else {
      candidates.push(rawUrl);
    }

    for (const candidateUrl of candidates) {
      try {
        const result = await fetchValidRasterImageBuffer(candidateUrl, controller.signal);
        if (result && result.buffer.length > 0) {
          res.setHeader('Content-Type', result.contentType);
          res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
          res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
          res.status(200).send(result.buffer);
          return;
        }
      } catch (err: any) {
        if (err?.message === 'PAYLOAD_TOO_LARGE') {
          res.setHeader('Cache-Control', 'no-store');
          res.status(413).send('Image exceeds 10 MB limit');
          return;
        }
      }
    }

    res.setHeader('Cache-Control', 'no-store');
    res.status(422).send('Upstream did not return a valid public raster image');
  } catch (err: any) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(err?.name === 'AbortError' ? 504 : 500).send('Error fetching image');
  } finally {
    clearTimeout(timeout);
  }
}
