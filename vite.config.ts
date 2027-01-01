import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Stamp dist/sw.js with a unique build ID on every production build so open tabs/PWAs auto-reload onto fresh bundles */
function swAutoVersionPlugin(): Plugin {
  return {
    name: 'fmcu-sw-auto-version',
    closeBundle() {
      const swPath = path.resolve(__dirname, 'dist', 'sw.js');
      if (!fs.existsSync(swPath)) return;
      const buildId = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
      const src = fs.readFileSync(swPath, 'utf8');
      const stamped = src.replace(/__FMCU_BUILD_ID__/g, buildId);
      if (stamped !== src) {
        fs.writeFileSync(swPath, stamped, 'utf8');
      }
    },
  };
}

/** Local dev mirror for Vercel Serverless API routes (/api/proxy and /api/sheets/sync) */
function nsoLocalApiPlugin(): Plugin {
  return {
    name: 'nso-local-api-middleware',
    configureServer(server) {
      server.middlewares.use('/api/proxy', async (req, res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }
        try {
          const parsed = new URL(req.url || '', 'http://localhost');
          const targetUrl = parsed.searchParams.get('url');
          if (!targetUrl) {
            res.statusCode = 400;
            res.end('Missing url');
            return;
          }
          const targetParsed = new URL(targetUrl);
          const host = targetParsed.hostname.toLowerCase();
          const hostOk =
            targetParsed.protocol === 'https:' &&
            (host === 'drive.google.com' ||
              host === 'drive.usercontent.google.com' ||
              host === 'docs.google.com' ||
              host === 'storage.googleapis.com' ||
              host === 'firebasestorage.googleapis.com' ||
              host.endsWith('.googleusercontent.com'));
          if (!hostOk) {
            res.statusCode = 403;
            res.end('Host not permitted');
            return;
          }
          // Upgrade bare lh3.googleusercontent.com/d/<ID> (which defaults to 512px) to full HD =w2400
          let fetchUrl = targetUrl;
          const lh3Match = targetUrl.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})(?:=([a-z]\d+))?/i);
          if (lh3Match && lh3Match[1] && !lh3Match[2]) {
            fetchUrl = `https://lh3.googleusercontent.com/d/${lh3Match[1]}=w2400`;
          }
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 12_000);
          try {
            const upstream = await fetch(fetchUrl, {
              redirect: 'follow',
              signal: controller.signal,
              headers: {
                'User-Agent':
                  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                Accept: 'image/webp,image/png,image/jpeg,image/gif,*/*;q=0.5',
              },
            });
            if (!upstream.ok) {
              res.statusCode = upstream.status;
              res.end('Fetch failed');
              return;
            }
            const buf = Buffer.from(await upstream.arrayBuffer());
            if (buf.length > 10 * 1024 * 1024) {
              res.statusCode = 413;
              res.end('Image exceeds 10 MB');
              return;
            }
            let mime = '';
            if (buf.length >= 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) mime = 'image/jpeg';
            else if (buf.length >= 12 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) mime = 'image/png';
            else if (buf.length >= 12 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) mime = 'image/gif';
            else if (buf.length >= 12 && buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50) mime = 'image/webp';
            if (!mime) {
              res.statusCode = 422;
              res.end('Unsupported image format');
              return;
            }
            res.setHeader('Content-Type', mime);
            res.setHeader('Cache-Control', 'public, max-age=86400');
            res.statusCode = 200;
            res.end(buf);
          } finally {
            clearTimeout(timeout);
          }
        } catch {
          res.statusCode = 500;
          res.end('Error fetching image');
        }
      });

      server.middlewares.use('/api/sheets/sync', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, message: 'Method not allowed' }));
          return;
        }
        const webhook = process.env.GOOGLE_SHEETS_WEBHOOK_URL;
        const secret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET;
        res.setHeader('Content-Type', 'application/json');
        if (!webhook) {
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: false, message: 'GOOGLE_SHEETS_WEBHOOK_URL is not configured.' }));
          return;
        }
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(Buffer.from(chunk));
          const payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const upstream = await fetch(webhook, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ secret, payload }),
          });
          res.statusCode = upstream.ok ? 200 : 502;
          res.end(JSON.stringify({ ok: upstream.ok }));
        } catch (err: any) {
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false, message: err?.message || 'Sync error' }));
        }
      });

      server.middlewares.use('/api/nso/time', (_req, res) => {
        const nowMs = Date.now();
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, nowMs, iso: new Date(nowMs).toISOString() }));
      });

      server.middlewares.use('/api/email/config', (_req, res) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Content-Type', 'application/json');
        const gasUrl = String(
          process.env.VISIT_EMAIL_GAS_URL || process.env.VITE_VISIT_EMAIL_GAS_URL || ''
        ).trim();
        res.statusCode = 200;
        res.end(
          JSON.stringify({
            ok: Boolean(gasUrl),
            gasUrl,
            fromAddress: 'regional.bestie@familymartindonesia.com',
            trialModeDefault: true,
          })
        );
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), nsoLocalApiPlugin(), swAutoVersionPlugin()],
  resolve: {
    alias: {
      '@nso': path.resolve(__dirname, 'src/nso'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalizedId = id.replace(/\\/g, '/');
          if (normalizedId.includes('/src/data/masterStoresData.ts')) {
            return 'data-master-stores';
          }
          if (normalizedId.includes('/src/services/scheduleExcelService.ts')) {
            return 'service-schedule-excel';
          }
          if (normalizedId.includes('node_modules')) {
            if (normalizedId.includes('firebase')) return 'vendor-firebase';
            if (normalizedId.includes('xlsx')) return 'vendor-xlsx';
            if (normalizedId.includes('jspdf') || normalizedId.includes('html2canvas') || normalizedId.includes('jszip')) {
              return 'vendor-pdf';
            }
            if (normalizedId.includes('recharts') || normalizedId.includes('d3-')) return 'vendor-charts';
            if (normalizedId.includes('react-dom') || normalizedId.includes('/react/')) {
              return 'vendor-react';
            }
            if (normalizedId.includes('lucide-react')) return 'vendor-icons';
          }
          return undefined;
        },
      },
    },
  },
});
