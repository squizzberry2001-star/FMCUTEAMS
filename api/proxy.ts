const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': '*',
};

function extractGoogleDriveFileId(url: string): string | null {
  const m1 = url.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m1) return m1[1];
  const m2 = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m2) return m2[1];
  const m3 = url.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (m3) return m3[1];
  return null;
}

function detectImageMimeFromBytes(buf: Buffer): string | null {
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

async function fetchValidImageBuffer(
  targetUrl: string,
  signal: AbortSignal
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const response = await fetch(targetUrl, {
    redirect: 'follow',
    signal,
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
    },
  });
  if (!response.ok) return null;

  const rawCt = (response.headers.get('content-type') || '').toLowerCase();
  const arrayBuffer = await response.arrayBuffer();
  const buf = Buffer.from(arrayBuffer);
  const sniffedMime = detectImageMimeFromBytes(buf);

  // CRITICAL: Reject HTML login pages (e.g. private Drive redirects) so they are NEVER cached or returned as images!
  if (rawCt.includes('text/html') && !sniffedMime) {
    return null;
  }
  if (!rawCt.startsWith('image/') && !sniffedMime) {
    return null;
  }

  return {
    buffer: buf,
    contentType: sniffedMime || rawCt.split(';')[0] || 'image/jpeg',
  };
}

export default async function handler(req: any, res: any) {
  Object.entries(corsHeaders).forEach(([k, v]) => res.setHeader(k, v));

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const rawUrl = Array.isArray(req.query?.url) ? req.query.url[0] : req.query?.url;
  if (!rawUrl || typeof rawUrl !== 'string') {
    res.setHeader('Cache-Control', 'no-store');
    res.status(400).send('Missing url');
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14_000);

  try {
    const candidates: string[] = [rawUrl];
    const driveId = extractGoogleDriveFileId(rawUrl);
    if (driveId) {
      const altUrls = [
        `https://lh3.googleusercontent.com/d/${driveId}=w1600`,
        `https://drive.google.com/thumbnail?id=${driveId}&sz=w1600`,
        `https://drive.usercontent.google.com/download?id=${driveId}&export=view`,
      ];
      for (const alt of altUrls) {
        if (!candidates.includes(alt)) candidates.push(alt);
      }
    }

    for (const candidateUrl of candidates) {
      try {
        const result = await fetchValidImageBuffer(candidateUrl, controller.signal);
        if (result && result.buffer.length > 0) {
          res.setHeader('Content-Type', result.contentType);
          res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
          res.status(200).send(result.buffer);
          return;
        }
      } catch {
        // try next candidate
      }
    }

    // Never cache error / private-login responses on CDN edge!
    res.setHeader('Cache-Control', 'no-store');
    res.status(422).send('Upstream did not return a valid public image');
  } catch (err: any) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(err?.name === 'AbortError' ? 504 : 500).send('Error fetching image');
  } finally {
    clearTimeout(timeout);
  }
}
