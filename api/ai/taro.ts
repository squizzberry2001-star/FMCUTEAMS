import { applyStrictCors, isTrustedBrowserRequest } from '../_lib/auth.js';

const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-flash-latest',
];

const GROQ_MODELS = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
];

const MAX_PROMPT_CHARS = 32_000;

function getGeminiKeys(): string[] {
  const pool = String(process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  return pool;
}

function getGroqKey(): string {
  return String(process.env.GROQ_API_KEY || '').trim();
}

export async function runTaroServerCompletion(params: {
  mode: 'single' | 'batch';
  prompt: string;
}): Promise<{ ok: boolean; rawJson?: string; provider?: string; configured: boolean }> {
  const geminiKeys = getGeminiKeys();
  const groqKey = getGroqKey();
  if (geminiKeys.length === 0 && !groqKey) {
    return { ok: false, configured: false };
  }

  const timeoutMs = params.mode === 'batch' ? 9_000 : 7_000;

  for (let keyIdx = 0; keyIdx < geminiKeys.length; keyIdx++) {
    const apiKey = geminiKeys[keyIdx];
    for (const model of GEMINI_MODELS) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: params.prompt }] }],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json',
            },
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (res.status === 429 || res.status === 403) {
          break;
        }
        if (res.ok) {
          const data: any = await res.json();
          const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (typeof raw === 'string' && raw.trim()) {
            return { ok: true, rawJson: raw, provider: `gemini:${model}`, configured: true };
          }
        }
      } catch {
        // try next model/key
      }
    }
  }

  if (groqKey) {
    const sysInstruction =
      params.mode === 'batch'
        ? 'Anda adalah T.A.R.O AI FamilyMart. Balas HANYA dengan JSON valid berisi: summary dan array findings [{title, type, category, auditFinding, idealCondition, operationalImpact, rootCause, actionPlan, expectedResult}]. Bahasa baku operasional, tidak rumit, tidak santai.'
        : 'Anda adalah T.A.R.O AI FamilyMart Indonesia. Balas HANYA dengan JSON valid berisi: category, idealCondition, operationalImpact, rootCause, actionPlan, expectedResult. Bahasa baku operasional, tidak rumit, tidak santai.';

    for (const gModel of GROQ_MODELS) {
      try {
        const gRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: gModel,
            messages: [
              { role: 'system', content: sysInstruction },
              { role: 'user', content: params.prompt },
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
            return { ok: true, rawJson: raw, provider: `groq:${gModel}`, configured: true };
          }
        }
      } catch {
        // try next Groq model
      }
    }
  }

  return { ok: false, configured: true };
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

  if (!isTrustedBrowserRequest(req)) {
    res.status(403).json({ ok: false, message: 'Permintaan tidak terotorisasi.' });
    return;
  }

  res.setHeader('Cache-Control', 'no-store');

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const mode = body.mode === 'batch' ? 'batch' : 'single';
    const prompt = String(body.prompt || '').trim();

    if (!prompt || prompt.length > MAX_PROMPT_CHARS) {
      res.status(400).json({ ok: false, message: 'Prompt kosong atau melebihi batas karakter.' });
      return;
    }

    const result = await runTaroServerCompletion({ mode, prompt });
    res.status(200).json(result);
  } catch (err: any) {
    res.status(500).json({ ok: false, message: err?.message || 'TARO AI server error' });
  }
}
