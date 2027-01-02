import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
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

      server.middlewares.use('/api/ai/taro', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ ok: false, message: 'Method not allowed' }));
          return;
        }
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(Buffer.from(chunk));
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const mode = body.mode === 'batch' ? 'batch' : 'single';
          const prompt = String(body.prompt || '').trim();
          if (!prompt || prompt.length > 32_000) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, message: 'Invalid prompt' }));
            return;
          }
          const geminiKeys = String(process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || '')
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean);
          const groqKey = String(process.env.GROQ_API_KEY || '').trim();
          if (!geminiKeys.length && !groqKey) {
            res.statusCode = 200;
            res.end(JSON.stringify({ ok: false, configured: false }));
            return;
          }
          const timeoutMs = mode === 'batch' ? 9_000 : 7_000;
          for (const apiKey of geminiKeys) {
            for (const model of ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest']) {
              try {
                const up = await fetch(
                  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
                  {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      contents: [{ parts: [{ text: prompt }] }],
                      generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
                    }),
                    signal: AbortSignal.timeout(timeoutMs),
                  }
                );
                if (up.status === 429 || up.status === 403) break;
                if (up.ok) {
                  const data: any = await up.json();
                  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
                  if (typeof raw === 'string' && raw.trim()) {
                    res.statusCode = 200;
                    res.end(JSON.stringify({ ok: true, rawJson: raw, provider: `gemini:${model}`, configured: true }));
                    return;
                  }
                }
              } catch {
                // try next model/key
              }
            }
          }
          if (groqKey) {
            const sysInstruction =
              mode === 'batch'
                ? 'Anda adalah T.A.R.O AI FamilyMart. Balas HANYA dengan JSON valid berisi: summary dan array findings [{title, type, category, auditFinding, idealCondition, operationalImpact, rootCause, actionPlan, expectedResult}]. Bahasa baku operasional, tidak rumit, tidak santai.'
                : 'Anda adalah T.A.R.O AI FamilyMart Indonesia. Balas HANYA dengan JSON valid berisi: category, idealCondition, operationalImpact, rootCause, actionPlan, expectedResult. Bahasa baku operasional, tidak rumit, tidak santai.';
            for (const gModel of ['openai/gpt-oss-120b', 'openai/gpt-oss-20b']) {
              try {
                const gRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${groqKey}` },
                  body: JSON.stringify({
                    model: gModel,
                    messages: [
                      { role: 'system', content: sysInstruction },
                      { role: 'user', content: prompt },
                    ],
                    temperature: 0.2,
                    response_format: { type: 'json_object' },
                  }),
                  signal: AbortSignal.timeout(timeoutMs),
                });
                if (gRes.ok) {
                  const gData: any = await gRes.json();
                  const raw = gData?.choices?.[0]?.message?.content;
                  if (typeof raw === 'string' && raw.trim()) {
                    res.statusCode = 200;
                    res.end(JSON.stringify({ ok: true, rawJson: raw, provider: `groq:${gModel}`, configured: true }));
                    return;
                  }
                }
              } catch {
                // try next Groq model
              }
            }
          }
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: false, configured: true }));
        } catch (err: any) {
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false, message: err?.message || 'TARO dev middleware error' }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const loaded = loadEnv(mode, process.cwd(), '');
  for (const [k, v] of Object.entries(loaded)) {
    if (process.env[k] === undefined) {
      process.env[k] = v;
    }
  }
  return {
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
            if (normalizedId.includes('jspdf')) return 'vendor-jspdf';
            if (normalizedId.includes('html2canvas')) return 'vendor-html2canvas';
            if (normalizedId.includes('jszip')) return 'vendor-jszip';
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
  };
});
