import * as XLSX from 'xlsx';
import { applyStrictCors } from '../_lib/auth.js';

export const DEFAULT_NSO_PRODUCT_MASTER_SHEET_ID = '1aLJyklypIIpgkoGhPm0szz7mqUI7_A8O';
export const DEFAULT_NSO_PRODUCT_MASTER_GID = '1748400548';

const ALLOWED_GOOGLE_HOSTS = new Set([
  'docs.google.com',
  'drive.google.com',
  'drive.usercontent.google.com',
]);

type ProductCategory = 'Kitchen' | 'Beverage' | 'Grocery';

interface ProductMasterItem {
  id: string;
  category: ProductCategory;
  article: string;
  name: string;
}

function isAllowedGoogleUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_GOOGLE_HOSTS.has(host) || host.endsWith('.googleusercontent.com');
  } catch {
    return false;
  }
}

function makeStableProductId(category: ProductCategory, article: string, name: string): string {
  const cat = category.toLowerCase().slice(0, 3);
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 36);
  return `nso_pm_${cat}_${article}_${slug}`;
}

async function fetchSpreadsheetXlsxBuffer(sheetId: string): Promise<Buffer> {
  let currentUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/export?format=xlsx`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    for (let hop = 0; hop <= 5; hop++) {
      if (!isAllowedGoogleUrl(currentUrl)) {
        throw new Error('Blocked non-Google redirect URL');
      }
      const res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'FMCU-Teams-NSO-MasterSync/1.0',
          Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,*/*',
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) throw new Error('Redirect without location');
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }

      if (!res.ok) {
        throw new Error(`Google Sheets returned HTTP ${res.status}`);
      }

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) {
        throw new Error('Spreadsheet tidak dapat diakses publik (HTML login page dikembalikan). Pastikan akses sharing "Anyone with the link - Viewer".');
      }

      const arrayBuffer = await res.arrayBuffer();
      if (arrayBuffer.byteLength < 512) {
        throw new Error('File spreadsheet kosong atau tidak valid.');
      }
      return Buffer.from(arrayBuffer);
    }
    throw new Error('Terlalu banyak redirect dari Google Sheets.');
  } finally {
    clearTimeout(timeout);
  }
}

function parseNsoMasterWorkbook(buffer: Buffer): ProductMasterItem[] {
  const xlsxLib: any = (XLSX as any)?.read ? XLSX : ((XLSX as any)?.default ?? XLSX);
  const workbook = xlsxLib.read(buffer, { type: 'buffer' });
  const items: ProductMasterItem[] = [];
  const seen = new Set<string>();

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const rows: unknown[][] = xlsxLib.utils.sheet_to_json(sheet, {
      header: 1,
      defval: '',
    });

    const headerIdx = rows.findIndex(
      (row) =>
        Array.isArray(row) &&
        row.some((c) => /artikel|article/i.test(String(c))) &&
        row.some((c) => /nama\s*menu|raw\s*material|description|produk/i.test(String(c)))
    );

    const header = headerIdx >= 0 ? rows[headerIdx].map((c) => String(c).toLowerCase()) : [];
    const articleCol = header.findIndex((c) => c.includes('artikel') || c.includes('article'));
    const nameCol = header.findIndex(
      (c) =>
        c.includes('nama menu') ||
        c.includes('raw material') ||
        c.includes('description') ||
        c.includes('produk')
    );
    const startRow = headerIdx >= 0 ? headerIdx + 1 : 0;

    const lowerSheet = sheetName.toLowerCase();
    const category: ProductCategory = lowerSheet.includes('bev')
      ? 'Beverage'
      : lowerSheet.includes('groc')
        ? 'Grocery'
        : 'Kitchen';

    for (let i = startRow; i < rows.length; i++) {
      const row = rows[i];
      if (!Array.isArray(row)) continue;

      const rawArticle = String((articleCol >= 0 ? row[articleCol] : row[1]) ?? '')
        .replace(/\.0$/, '')
        .trim();
      const rawName = String((nameCol >= 0 ? row[nameCol] : row[2]) ?? '')
        .replace(/\s+/g, ' ')
        .trim();

      if (!rawArticle || !rawName) continue;
      if (!/^\d{4,}$/.test(rawArticle)) continue;
      if (/^(no\.?\s*artikel|nama\s*menu|dibuat|nama\s*:|tanggal\s*:)/i.test(rawName)) continue;

      const dedupeKey = `${category}|${rawArticle}|${rawName.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      items.push({
        id: makeStableProductId(category, rawArticle, rawName),
        category,
        article: rawArticle,
        name: rawName,
      });
    }
  }

  // Keep Grocery default fallback if spreadsheet only has Beverage & Kitchen tabs
  if (!items.some((item) => item.category === 'Grocery')) {
    items.push({
      id: makeStableProductId('Grocery', '000000', 'Grocery Wings'),
      category: 'Grocery',
      article: '000000',
      name: 'Grocery Wings',
    });
  }

  return items;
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

  const sheetId =
    String(process.env.NSO_PRODUCT_MASTER_SHEET_ID || DEFAULT_NSO_PRODUCT_MASTER_SHEET_ID).trim() ||
    DEFAULT_NSO_PRODUCT_MASTER_SHEET_ID;
  const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';

  try {
    const xlsxBuffer = await fetchSpreadsheetXlsxBuffer(sheetId);
    const items = parseNsoMasterWorkbook(xlsxBuffer);

    if (!items.length) {
      res.status(502).json({
        ok: false,
        message: 'Tidak ada data produk valid yang ditemukan di spreadsheet.',
      });
      return;
    }

    const counts = {
      total: items.length,
      Beverage: items.filter((i) => i.category === 'Beverage').length,
      Kitchen: items.filter((i) => i.category === 'Kitchen').length,
      Grocery: items.filter((i) => i.category === 'Grocery').length,
    };

    res.setHeader(
      'Cache-Control',
      forceRefresh
        ? 'no-store'
        : 'public, s-maxage=300, stale-while-revalidate=3600'
    );

    res.status(200).json({
      ok: true,
      sourceId: sheetId,
      sourceUrl: `https://docs.google.com/spreadsheets/d/${sheetId}/edit?gid=${DEFAULT_NSO_PRODUCT_MASTER_GID}#gid=${DEFAULT_NSO_PRODUCT_MASTER_GID}`,
      fetchedAt: new Date().toISOString(),
      counts,
      items,
    });
  } catch (error) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({
      ok: false,
      message: error instanceof Error ? error.message : 'Gagal membaca spreadsheet master produk.',
    });
  }
}
