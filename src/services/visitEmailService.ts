import { VisitReportData, ObservationFinding } from '../types/visitReport';
import { findMasterStoreByCodeOrName } from '../data/masterStoresData';
import {
  formatIndonesianDate,
  formatDateDdMmYyyy,
  generatePdfDoc,
  generateVerticalQscCollagePdf,
  getPdfFileName,
  getVerticalQscFileName,
  resolveDirectCaSpreadsheetUrl,
  GDriveSyncResult,
} from './pdfGeneratorService';
import {
  buildCAAssignmentWorkbook,
  getCaAssignmentFileName,
  stripFormatMarkers,
} from './caAssignmentExcelService';
import { notifyMonitoringSheetVisitSubmit } from './monitoringSheetSyncService';

// ============================================================================
// VISIT REPORT EMAIL SERVICE (TRIAL & PRODUCTION READY)
// Pengirim resmi: regional.bestie@familymartindonesia.com
// ============================================================================

export const VISIT_EMAIL_FROM_ADDRESS = 'regional.bestie@familymartindonesia.com';
export const VISIT_EMAIL_TRIAL_RECIPIENT = 'regional.bestie@familymartindonesia.com';
export const VISIT_EMAIL_DEFAULT_TRIAL_MODE = true;
export const MAX_EMAIL_ATTACHMENT_BYTES = 24 * 1024 * 1024; // 24 MB (Gmail limit: 25 MB)

const STORAGE_KEY_EMAIL_GAS_URL = 'fmcu_visit_email_gas_url_v1';
const STORAGE_KEY_EMAIL_SENT_LOG = 'fmcu_visit_email_sent_log_v1';

export type EmailTemplatePreset = 'formal' | 'ringkas' | 'followup';

export interface VisitRecipientHints {
  storeEmail: string;
  storeHead: string;
  areaManager: string;
  areaManagerEmail: string;
  regionalManager: string;
  regionalManagerEmail: string;
}

export interface NormalizedVisitFinding {
  index: number;
  type: 'QSC' | 'OPI';
  auditFinding: string;
  operationalImpact: string;
  idealCondition: string;
  actionPlan: string;
  rootCause: string;
  expectedResult: string;
  deadlineRaw: string;
  deadlineFormatted: string;
}

export interface VisitFindingsSummary {
  all: NormalizedVisitFinding[];
  qsc: NormalizedVisitFinding[];
  opi: NormalizedVisitFinding[];
  nearestDeadlineFormatted: string;
  evidencePhotosCount: number;
  caPhotosCount: number;
  crewsCount: number;
}

export interface PreparedEmailAttachment {
  id: 'pdf-report' | 'ca-excel' | 'qsc-pdf';
  label: string;
  description: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  base64: string; // raw base64 (without data:...;base64, prefix)
  blobUrl: string;
  required?: boolean;
}

export interface VisitEmailBackendStatus {
  ok: boolean;
  emailSenderReady: boolean;
  url: string;
  accountExecuting?: string;
  remainingDailyQuota?: number | null;
  service?: string;
  error?: string;
}

export interface VisitEmailSendResult {
  ok: boolean;
  status: string;
  trialMode: boolean;
  deliveryEngine?: string;
  sentFrom: string;
  to: string[];
  cc: string[];
  subject: string;
  attachmentCount: number;
  attachmentNames: string[];
  totalAttachmentBytes?: number;
  remainingDailyQuota?: number | null;
  sentAtIso: string;
  error?: string;
}

export interface VisitEmailSentLogEntry {
  reportKey: string;
  storeCode: string;
  storeName: string;
  visitDate: string;
  trialMode: boolean;
  sentFrom: string;
  to: string[];
  cc: string[];
  subject: string;
  attachmentNames: string[];
  sentAtIso: string;
}

let cachedServerGasUrl: string | null = null;
let serverConfigFetchAttempted = false;

export function isValidEmailAddress(value: string): boolean {
  const clean = String(value || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export function normalizeEmailList(emails: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of emails) {
    const clean = String(raw || '').trim();
    if (!clean || !isValidEmailAddress(clean)) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isValidGasWebAppUrl(url: string): boolean {
  const clean = String(url || '').trim();
  return /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec(\?.*)?$/i.test(clean);
}

export function getConfiguredVisitEmailGasUrl(): string {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_EMAIL_GAS_URL);
      if (saved && isValidGasWebAppUrl(saved)) {
        return saved.trim();
      }
    } catch {
      // ignore storage issues
    }
  }
  const envUrl =
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_VISIT_EMAIL_GAS_URL) || '';
  if (envUrl && isValidGasWebAppUrl(envUrl)) {
    return String(envUrl).trim();
  }
  if (cachedServerGasUrl && isValidGasWebAppUrl(cachedServerGasUrl)) {
    return cachedServerGasUrl;
  }
  return '';
}

export async function resolveVisitEmailGasUrl(): Promise<string> {
  const local = getConfiguredVisitEmailGasUrl();
  if (local) return local;
  if (serverConfigFetchAttempted || typeof window === 'undefined') {
    return cachedServerGasUrl || '';
  }
  serverConfigFetchAttempted = true;
  try {
    const res = await fetch('/api/email/config', { method: 'GET' });
    if (res.ok) {
      const data = await res.json();
      if (data?.gasUrl && isValidGasWebAppUrl(data.gasUrl)) {
        cachedServerGasUrl = String(data.gasUrl).trim();
        return cachedServerGasUrl;
      }
    }
  } catch {
    // ignore offline / local fallback
  }
  return '';
}

export function setConfiguredVisitEmailGasUrl(url: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = String(url || '').trim();
    if (!clean) {
      localStorage.removeItem(STORAGE_KEY_EMAIL_GAS_URL);
    } else {
      localStorage.setItem(STORAGE_KEY_EMAIL_GAS_URL, clean);
    }
  } catch {
    // ignore
  }
}

export async function checkVisitEmailBackendStatus(url: string): Promise<VisitEmailBackendStatus> {
  const cleanUrl = String(url || '').trim();
  if (!isValidGasWebAppUrl(cleanUrl)) {
    return {
      ok: false,
      emailSenderReady: false,
      url: cleanUrl,
      error: 'URL Web App Google Apps Script tidak valid (harus berakhiran /exec).',
    };
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 12_000) : null;

  try {
    const sep = cleanUrl.includes('?') ? '&' : '?';
    const res = await fetch(`${cleanUrl}${sep}action=emailStatus&t=${Date.now()}`, {
      method: 'GET',
      signal: controller ? controller.signal : undefined,
    });
    if (!res.ok) {
      return {
        ok: false,
        emailSenderReady: false,
        url: cleanUrl,
        error: `Endpoint merespons HTTP ${res.status}. Pastikan Web App di-deploy dengan akses "Anyone".`,
      };
    }
    const json = await res.json();
    const ready = Boolean(json?.emailSenderReady === true || json?.service === 'FMCU Visit Report - Email Sender');
    if (!ready) {
      return {
        ok: false,
        emailSenderReady: false,
        url: cleanUrl,
        accountExecuting: json?.accountExecuting || '',
        service: json?.service || '',
        error:
          'Endpoint GAS aktif, tetapi belum memiliki modul "FMCU Visit Report - Email Sender" (VisitEmailSender.gs).',
      };
    }
    return {
      ok: true,
      emailSenderReady: true,
      url: cleanUrl,
      accountExecuting: String(json?.accountExecuting || VISIT_EMAIL_FROM_ADDRESS),
      remainingDailyQuota:
        typeof json?.remainingDailyQuota === 'number' ? json.remainingDailyQuota : null,
      service: String(json?.service || 'FMCU Visit Report - Email Sender'),
    };
  } catch (err: any) {
    return {
      ok: false,
      emailSenderReady: false,
      url: cleanUrl,
      error:
        err?.name === 'AbortError'
          ? 'Koneksi ke Google Apps Script timeout (>12 detik).'
          : err?.message || 'Gagal menghubungi endpoint Google Apps Script.',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Mengambil referensi email Store, Area Manager, dan Regional Manager dari Master Data Toko
 */
export function resolveVisitRecipientHints(report: VisitReportData): VisitRecipientHints {
  const master =
    findMasterStoreByCodeOrName(report.storeCode) ||
    findMasterStoreByCodeOrName(report.storeName) ||
    null;

  const storeEmail = String(report.storeEmail || master?.email || '').trim();
  const storeHead = String(report.storeHead || master?.storeHead || '').trim();
  const areaManager = String(report.areaManager || master?.areaManager || '').trim();
  const areaManagerEmail = String(master?.areaManagerEmail || '').trim();
  const regionalManager = String(report.regionalManager || master?.regionalManager || '').trim();
  const regionalManagerEmail = String(master?.regionalManagerEmail || '').trim();

  return {
    storeEmail,
    storeHead,
    areaManager,
    areaManagerEmail,
    regionalManager,
    regionalManagerEmail,
  };
}

/**
 * Normalisasi seluruh temuan QSC & OPI dari VisitReportData agar bersih untuk isi email
 */
export function extractVisitFindingsSummary(report: VisitReportData): VisitFindingsSummary {
  const rawList: ObservationFinding[] = Array.isArray(report?.observations) ? report.observations : [];
  const all: NormalizedVisitFinding[] = [];

  rawList.forEach((obs) => {
    const auditFinding = stripFormatMarkers(obs.auditFinding || '');
    const actionPlan = stripFormatMarkers(obs.actionPlan || '');
    const operationalImpact = stripFormatMarkers(obs.operationalImpact || '');
    const idealCondition = stripFormatMarkers(obs.idealCondition || '');
    const rootCause = stripFormatMarkers(obs.rootCause || '');
    const expectedResult = stripFormatMarkers(obs.expectedResult || '');

    if (!auditFinding && !actionPlan) return;

    const rawDeadline = String(obs.deadline || '').trim();
    const formattedDeadline =
      String(obs.deadlineFormatted || '').trim() ||
      (rawDeadline ? formatIndonesianDate(rawDeadline, false) : '-');

    const type: 'QSC' | 'OPI' =
      String(obs.type || 'QSC').toUpperCase() === 'OPI' ? 'OPI' : 'QSC';

    all.push({
      index: all.length + 1,
      type,
      auditFinding: auditFinding || '-',
      operationalImpact,
      idealCondition,
      actionPlan: actionPlan || '-',
      rootCause,
      expectedResult,
      deadlineRaw: rawDeadline,
      deadlineFormatted: formattedDeadline,
    });
  });

  const qsc = all.filter((item) => item.type === 'QSC');
  const opi = all.filter((item) => item.type === 'OPI');

  // Cari deadline terdekat (ISO YYYY-MM-DD)
  const validDates = all
    .map((item) => ({ raw: item.deadlineRaw, label: item.deadlineFormatted }))
    .filter((d) => /^\d{4}-\d{2}-\d{2}/.test(d.raw))
    .sort((a, b) => a.raw.localeCompare(b.raw));

  const nearestDeadlineFormatted =
    validDates[0]?.label || all.find((x) => x.deadlineFormatted && x.deadlineFormatted !== '-')?.deadlineFormatted || '';

  return {
    all,
    qsc,
    opi,
    nearestDeadlineFormatted,
    evidencePhotosCount: Array.isArray(report?.evidencePhotos) ? report.evidencePhotos.length : 0,
    caPhotosCount: Array.isArray(report?.caPhotos) ? report.caPhotos.length : 0,
    crewsCount: Array.isArray(report?.crews) ? report.crews.length : 0,
  };
}

function getGreetingByWibHour(): string {
  try {
    const wibHour = Number(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        hour12: false,
      }).format(new Date())
    );
    if (wibHour >= 4 && wibHour < 11) return 'Selamat Pagi';
    if (wibHour >= 11 && wibHour < 15) return 'Selamat Siang';
    if (wibHour >= 15 && wibHour < 18) return 'Selamat Sore';
    return 'Selamat Malam';
  } catch {
    return 'Selamat Pagi/Siang';
  }
}

function summarizeCompactText(value: string, maxLen = 96): string {
  const clean = String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean || clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen).replace(/\s+\S*$/, '').trim();
  return `${sliced || clean.slice(0, maxLen).trim()}…`;
}

export function buildVisitEmailDraft(
  report: VisitReportData,
  options: {
    preset?: EmailTemplatePreset;
    trialMode?: boolean;
    syncResult?: GDriveSyncResult | null;
    attachedFileNames?: string[];
  } = {}
): { subject: string; body: string } {
  const preset: EmailTemplatePreset = options.preset || 'ringkas';
  const trialMode = options.trialMode !== false;
  const findings = extractVisitFindingsSummary(report);
  const hints = resolveVisitRecipientHints(report);

  const storeName = String(report.storeName || 'Store FamilyMart').trim();
  const storeCode = String(report.storeCode || '-').trim();
  const visitDateShort = formatIndonesianDate(report.visitDate, false);
  const dateCompact = formatDateDdMmYyyy(report.visitDate);
  const visitorName = String(report.visitorName || 'Regional Bestie FMCU').trim();
  const storeHead = hints.storeHead && hints.storeHead !== '-' ? hints.storeHead : '';

  const directCaUrl =
    options.syncResult?.caSpreadsheetUrl ||
    resolveDirectCaSpreadsheetUrl(report) ||
    '';
  const hasDirectCaLink =
    directCaUrl.includes('docs.google.com/spreadsheets') ||
    directCaUrl.includes('drive.google.com/file');

  const trialPrefix = trialMode ? '[TRIAL] ' : '';
  const greeting = getGreetingByWibHour();
  const findingCountSummary =
    findings.all.length > 0
      ? `${findings.all.length} temuan (${findings.qsc.length} QSC, ${findings.opi.length} OPI)`
      : 'Zero Finding';

  let subject = '';
  if (preset === 'followup') {
    subject = `${trialPrefix}Follow-Up CA Store ${storeName} (${storeCode}) - Target ${
      findings.nearestDeadlineFormatted || dateCompact
    }`;
  } else {
    subject = `${trialPrefix}Laporan Hasil Kunjungan Store ${storeName} (${storeCode}) - ${visitDateShort}`;
  }

  const lines: string[] = [];

  if (preset === 'ringkas') {
    lines.push(`${greeting},`);
    lines.push(`Yth. Tim Store ${storeName} (${storeCode}),`);
    lines.push('');

    if (findings.all.length === 0) {
      lines.push(
        `Terlampir Laporan Hasil Kunjungan Regional Bestie pada ${visitDateShort}. Tidak ditemukan temuan mayor (Zero Finding) — terima kasih atas konsistensi standar QSC & OPI toko.`
      );
    } else {
      lines.push(
        `Terlampir Laporan Hasil Kunjungan tanggal ${visitDateShort} beserta CA Store Assignment (${findingCountSummary}).`
      );
      lines.push('');
      lines.push('Ringkasan Temuan:');
      findings.all.forEach((f, idx) => {
        const shortFinding = summarizeCompactText(f.auditFinding, 92);
        const deadlinePart =
          f.deadlineFormatted && f.deadlineFormatted !== '-'
            ? ` (Target: ${f.deadlineFormatted})`
            : '';
        lines.push(`${idx + 1}. [${f.type}] ${shortFinding}${deadlinePart}`);
      });
      lines.push('');
      lines.push('Mohon tindak lanjut perbaikan sesuai target tanggal pada lampiran CA.');
    }

    if (hasDirectCaLink) {
      lines.push(`Link CA Drive: ${directCaUrl}`);
    }

    lines.push('');
    lines.push('Terima kasih,');
    lines.push(visitorName);
    lines.push('Regional Bestie — FamilyMart Indonesia');
  } else if (preset === 'followup') {
    lines.push(`${greeting},`);
    lines.push(
      storeHead
        ? `Yth. ${storeHead} & Tim Store ${storeName} (${storeCode}),`
        : `Yth. Tim Store ${storeName} (${storeCode}),`
    );
    lines.push('');
    lines.push(
      findings.all.length === 0
        ? `Menindaklanjuti kunjungan tanggal ${visitDateShort}, tidak terdapat temuan mayor. Terlampir laporan hasil kunjungan untuk arsip toko.`
        : `Menindaklanjuti kunjungan tanggal ${visitDateShort}, mohon segera menyelesaikan perbaikan ${findingCountSummary} (target terdekat: ${
            findings.nearestDeadlineFormatted || '-'
          }):`
    );

    if (findings.all.length > 0) {
      lines.push('');
      findings.all.forEach((f, idx) => {
        const shortFinding = summarizeCompactText(f.auditFinding, 86);
        const deadlinePart =
          f.deadlineFormatted && f.deadlineFormatted !== '-' ? ` — Batas: ${f.deadlineFormatted}` : '';
        lines.push(`${idx + 1}. [${f.type}] ${shortFinding}${deadlinePart}`);
      });
      lines.push('');
      lines.push(
        'Mohon update progres & bukti perbaikan pada berkas CA Store Assignment terlampir.'
      );
    }

    if (hasDirectCaLink) {
      lines.push(`Link CA Drive: ${directCaUrl}`);
    }

    lines.push('');
    lines.push('Terima kasih,');
    lines.push(visitorName);
    lines.push('Regional Bestie — FamilyMart Indonesia');
  } else {
    // FORMAL SINGKAT
    lines.push(`${greeting},`);
    lines.push(
      storeHead
        ? `Yth. Bapak/Ibu ${storeHead} & Tim Store ${storeName} (${storeCode}),`
        : `Yth. Bapak/Ibu Store Head & Tim Store ${storeName} (${storeCode}),`
    );
    lines.push('');
    lines.push(
      `Dengan hormat, bersama email ini kami kirimkan Laporan Hasil Kunjungan Regional Bestie pada ${visitDateShort} beserta berkas CA Store Assignment (${findingCountSummary}).`
    );

    if (findings.all.length === 0) {
      lines.push('');
      lines.push(
        'Pada kunjungan ini tidak ditemukan temuan mayor (Zero Finding). Terima kasih atas kerja sama seluruh tim toko.'
      );
    } else {
      lines.push('');
      lines.push('Poin Temuan & Rencana Perbaikan:');
      findings.all.forEach((f, idx) => {
        const shortFinding = summarizeCompactText(f.auditFinding, 90);
        const shortAction =
          f.actionPlan && f.actionPlan !== '-' ? summarizeCompactText(f.actionPlan, 90) : '';
        const deadlinePart =
          f.deadlineFormatted && f.deadlineFormatted !== '-' ? f.deadlineFormatted : '-';
        lines.push(`${idx + 1}. [${f.type}] ${shortFinding}`);
        if (shortAction) {
          lines.push(`   Perbaikan: ${shortAction} (Target: ${deadlinePart})`);
        } else {
          lines.push(`   Target: ${deadlinePart}`);
        }
      });
      lines.push('');
      lines.push(
        'Mohon tindak lanjut perbaikan dan pengisian CA Store Assignment sesuai target yang disepakati.'
      );
    }

    if (hasDirectCaLink) {
      lines.push(`Link CA Drive: ${directCaUrl}`);
    }

    lines.push('');
    lines.push('Hormat kami,');
    lines.push(visitorName);
    lines.push('Regional Bestie — FamilyMart Indonesia');
  }

  return {
    subject,
    body: lines.join('\n'),
  };
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatPlainTextToHtml(text: string): string {
  const escaped = escapeHtml(text);
  const linked = escaped.replace(
    /(https?:\/\/[^\s<]+)/g,
    '<a href="$1" target="_blank" rel="noopener noreferrer" style="color:#00856f;text-decoration:underline;word-break:break-all;">$1</a>'
  );
  // Render paragraphs cleanly with comfortable spacing
  const blocks = linked.split(/\n{2,}/);
  return blocks
    .map((block, idx) => {
      const htmlLines = block.replace(/\n/g, '<br/>');
      const marginTop = idx === 0 ? '0' : '12px';
      return `<p style="margin:${marginTop} 0 0 0;padding:0;line-height:1.62;color:#334155;">${htmlLines}</p>`;
    })
    .join('');
}

/**
 * Membangun HTML Email Minimalis & Ringkas (tanpa footer otomatis & tanpa duplikasi konten panjang)
 */
export function buildVisitEmailHtml(params: {
  report: VisitReportData;
  plainBody: string;
  trialMode: boolean;
  attachedFileNames: string[];
  includeSummaryTable?: boolean;
}): string {
  const { report, plainBody, trialMode, includeSummaryTable = false } = params;
  const findings = extractVisitFindingsSummary(report);
  const storeName = escapeHtml(report.storeName || 'Store FamilyMart');
  const storeCode = escapeHtml(report.storeCode || '-');
  const storeType = escapeHtml(report.storeType || 'CVS');
  const visitDateShort = escapeHtml(formatIndonesianDate(report.visitDate, false));
  const visitorName = escapeHtml(report.visitorName || 'Regional Bestie');

  const trialBadgeHtml = trialMode
    ? `<span style="display:inline-block;margin-left:8px;padding:2px 7px;border-radius:999px;background:#fef3c7;border:1px solid #fcd34d;color:#92400e;font-size:10px;font-weight:700;letter-spacing:0.4px;vertical-align:middle;">TRIAL</span>`
    : '';

  const findingPillBg = findings.all.length === 0 ? '#dcfce7' : '#f1f5f9';
  const findingPillColor = findings.all.length === 0 ? '#166534' : '#334155';
  const findingPillText =
    findings.all.length === 0
      ? 'Zero Finding'
      : `${findings.all.length} Temuan (${findings.qsc.length} QSC &bull; ${findings.opi.length} OPI)`;

  const findingsTableHtml =
    includeSummaryTable && findings.all.length > 0
      ? `
      <div style="margin-top:18px;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:12px;color:#334155;">
          <thead>
            <tr style="background:#f8fafc;text-align:left;">
              <th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;width:30px;color:#64748b;font-weight:700;">#</th>
              <th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;width:52px;color:#64748b;font-weight:700;">Tipe</th>
              <th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:700;">Ringkasan Temuan</th>
              <th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;width:96px;color:#64748b;font-weight:700;">Target</th>
            </tr>
          </thead>
          <tbody>
            ${findings.all
              .map((f, idx) => {
                const badgeBg = f.type === 'QSC' ? '#dcfce7' : '#e0f2fe';
                const badgeColor = f.type === 'QSC' ? '#166534' : '#075985';
                const borderBottom = idx === findings.all.length - 1 ? 'none' : '1px solid #f1f5f9';
                return `<tr style="vertical-align:top;">
                  <td style="padding:8px 10px;border-bottom:${borderBottom};color:#64748b;font-weight:600;">${
                    idx + 1
                  }</td>
                  <td style="padding:8px 10px;border-bottom:${borderBottom};">
                    <span style="display:inline-block;padding:1px 6px;border-radius:999px;background:${badgeBg};color:${badgeColor};font-size:10px;font-weight:700;">${
                  f.type
                }</span>
                  </td>
                  <td style="padding:8px 10px;border-bottom:${borderBottom};line-height:1.45;color:#0f172a;">
                    ${escapeHtml(summarizeCompactText(f.auditFinding, 110))}
                  </td>
                  <td style="padding:8px 10px;border-bottom:${borderBottom};font-weight:600;color:#b91c1c;white-space:nowrap;">${escapeHtml(
                    f.deadlineFormatted
                  )}</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>`
      : '';

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:18px 12px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
    <tr>
      <td style="height:4px;background:linear-gradient(90deg,#009944 0%,#008b8b 100%);font-size:0;line-height:0;">&nbsp;</td>
    </tr>
    <tr>
      <td style="padding:18px 24px 14px 24px;border-bottom:1px solid #f1f5f9;">
        <div style="font-size:10.5px;letter-spacing:0.8px;text-transform:uppercase;color:#009944;font-weight:700;">
          Laporan Kunjungan Store${trialBadgeHtml}
        </div>
        <div style="margin-top:4px;font-size:18px;font-weight:800;color:#0f172a;line-height:1.3;">
          ${storeName}
          <span style="font-size:12px;font-weight:600;color:#64748b;margin-left:4px;">(${storeCode} &bull; ${storeType})</span>
        </div>
        <div style="margin-top:8px;font-size:12px;color:#475569;line-height:1.5;">
          <span>${visitDateShort}</span>
          <span style="color:#cbd5e1;margin:0 6px;">&bull;</span>
          <span>Bestie: <strong style="color:#0f172a;">${visitorName}</strong></span>
          <span style="color:#cbd5e1;margin:0 6px;">&bull;</span>
          <span style="display:inline-block;padding:1px 8px;border-radius:999px;background:${findingPillBg};color:${findingPillColor};font-size:11px;font-weight:700;">${findingPillText}</span>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:18px 24px 24px 24px;font-size:13.5px;color:#334155;">
        ${formatPlainTextToHtml(plainBody)}
        ${findingsTableHtml}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function blobToRawBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || '');
      const idx = dataUrl.indexOf(',');
      resolve(idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl);
    };
    reader.onerror = () => reject(new Error('Gagal membaca data berkas lampiran.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Siapkan Lampiran 1: PDF Laporan Visit (menggunakan blob cache dari Preview bila sudah tersedia agar instan)
 */
export async function preparePdfReportAttachment(
  report: VisitReportData,
  cachedPdfBlob?: Blob | null
): Promise<PreparedEmailAttachment> {
  let blob = cachedPdfBlob || null;
  if (!blob || blob.size === 0) {
    const doc = await generatePdfDoc(report);
    const ab = doc.output('arraybuffer');
    blob = new Blob([ab], { type: 'application/pdf' });
  }
  const base64 = await blobToRawBase64(blob);
  const fileName = getPdfFileName(report);
  const blobUrl = URL.createObjectURL(blob);

  return {
    id: 'pdf-report',
    label: 'PDF Laporan Visit',
    description: 'Laporan Hasil Kunjungan 16:9 HD lengkap dengan foto bukti & temuan',
    fileName,
    mimeType: 'application/pdf',
    sizeBytes: blob.size,
    base64,
    blobUrl,
    required: true,
  };
}

/**
 * Siapkan Lampiran 2: CA Assignment Store Excel (.xlsx)
 */
export async function prepareCaExcelAttachment(
  report: VisitReportData
): Promise<PreparedEmailAttachment> {
  const blob = await buildCAAssignmentWorkbook(report);
  const base64 = await blobToRawBase64(blob);
  const fileName = getCaAssignmentFileName(report);
  const blobUrl = URL.createObjectURL(blob);

  return {
    id: 'ca-excel',
    label: 'CA Store Assignment (.xlsx)',
    description: 'Form Excel rencana perbaikan toko berisi daftar temuan & target selesai otomatis',
    fileName,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    sizeBytes: blob.size,
    base64,
    blobUrl,
    required: true,
  };
}

/**
 * Siapkan Lampiran Opsional: Lembar QSC Vertikal (.pdf)
 */
export async function prepareQscPdfAttachment(
  report: VisitReportData
): Promise<PreparedEmailAttachment | null> {
  const qscDoc = await generateVerticalQscCollagePdf(report);
  if (!qscDoc) return null;
  const ab = qscDoc.output('arraybuffer');
  const blob = new Blob([ab], { type: 'application/pdf' });
  const base64 = await blobToRawBase64(blob);
  const fileName = getVerticalQscFileName(report);
  const blobUrl = URL.createObjectURL(blob);

  return {
    id: 'qsc-pdf',
    label: 'Lembar QSC / FamiTrack (.pdf)',
    description: 'Kolase dokumen lembar QSC bagian atas & bawah resolusi tinggi',
    fileName,
    mimeType: 'application/pdf',
    sizeBytes: blob.size,
    base64,
    blobUrl,
    required: false,
  };
}

function getReportLogKey(report: VisitReportData): string {
  return (
    report.agendaId ||
    report.id ||
    `${report.storeCode || 'STORE'}_${report.visitDate || ''}`
  );
}

export function getLastSentEmailForReport(report: VisitReportData): VisitEmailSentLogEntry | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EMAIL_SENT_LOG);
    if (!raw) return null;
    const map: Record<string, VisitEmailSentLogEntry> = JSON.parse(raw) || {};
    return map[getReportLogKey(report)] || null;
  } catch {
    return null;
  }
}

function saveSentEmailLog(report: VisitReportData, entry: VisitEmailSentLogEntry): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EMAIL_SENT_LOG);
    const map: Record<string, VisitEmailSentLogEntry> = raw ? JSON.parse(raw) : {};
    map[getReportLogKey(report)] = entry;
    localStorage.setItem(STORAGE_KEY_EMAIL_SENT_LOG, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Kirim email laporan visit beserta lampiran PDF Laporan & CA Assignment Store melalui GAS Web App
 * yang berjalan atas akun regional.bestie@familymartindonesia.com.
 */
export async function sendVisitReportEmail(params: {
  report: VisitReportData;
  gasUrl: string;
  trialMode: boolean;
  to: string[];
  cc: string[];
  subject: string;
  plainBody: string;
  htmlBody: string;
  attachments: PreparedEmailAttachment[];
  syncResult?: GDriveSyncResult | null;
}): Promise<VisitEmailSendResult> {
  const {
    report,
    gasUrl,
    trialMode,
    to,
    cc,
    subject,
    plainBody,
    htmlBody,
    attachments,
    syncResult,
  } = params;

  const cleanUrl = String(gasUrl || '').trim();
  if (!isValidGasWebAppUrl(cleanUrl)) {
    throw new Error(
      'URL Google Apps Script Email Sender belum dikonfigurasi. Klik ikon pengaturan (⚙) untuk menghubungkan backend email regional.bestie@familymartindonesia.com.'
    );
  }

  // Client-side Trial Safety Guard (diperkuat lagi di server GAS)
  const finalTo = trialMode
    ? [VISIT_EMAIL_TRIAL_RECIPIENT]
    : normalizeEmailList(to);
  const finalCc = trialMode
    ? normalizeEmailList(cc).filter(
        (addr) => addr.toLowerCase() === VISIT_EMAIL_TRIAL_RECIPIENT.toLowerCase()
      )
    : normalizeEmailList(cc);

  if (finalTo.length === 0) {
    throw new Error('Minimal satu alamat penerima (To) yang valid harus diisi.');
  }

  const totalBytes = attachments.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
  if (totalBytes > MAX_EMAIL_ATTACHMENT_BYTES) {
    throw new Error(
      `Total ukuran lampiran (${formatFileSize(
        totalBytes
      )}) melebihi batas maksimal Gmail 24 MB. Coba nonaktifkan lampiran opsional.`
    );
  }

  const payload = {
    action: 'sendVisitEmail',
    trialMode,
    senderName: 'FMCU Regional Bestie',
    replyTo: VISIT_EMAIL_FROM_ADDRESS,
    to: finalTo,
    cc: finalCc,
    subject: subject.trim(),
    plainBody: plainBody.trim(),
    htmlBody,
    attachments: attachments.map((att) => ({
      fileName: att.fileName,
      mimeType: att.mimeType,
      base64: att.base64,
    })),
    metadata: {
      storeCode: report.storeCode || '',
      storeName: report.storeName || '',
      visitDate: report.visitDate || '',
      visitorName: report.visitorName || '',
      agendaId: report.agendaId || '',
    },
  };

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 90_000) : null;

  try {
    const res = await fetch(cleanUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      signal: controller ? controller.signal : undefined,
    });

    if (!res.ok) {
      throw new Error(`Gagal menghubungi Google Apps Script (HTTP ${res.status}).`);
    }

    const json = await res.json();
    if (!json || json.ok !== true || json.status !== 'SENT') {
      throw new Error(
        json?.error ||
          json?.message ||
          'Backend GAS tidak mengembalikan status SENT. Pastikan script VisitEmailSender.gs sudah di-deploy dengan izin Gmail.'
      );
    }

    const result: VisitEmailSendResult = {
      ok: true,
      status: 'SENT',
      trialMode: Boolean(json.trialMode ?? trialMode),
      deliveryEngine: json.deliveryEngine || 'GmailApp',
      sentFrom: String(json.sentFrom || VISIT_EMAIL_FROM_ADDRESS),
      to: Array.isArray(json.to) ? json.to : finalTo,
      cc: Array.isArray(json.cc) ? json.cc : finalCc,
      subject: String(json.subject || subject),
      attachmentCount: Number(json.attachmentCount ?? attachments.length),
      attachmentNames: Array.isArray(json.attachmentNames)
        ? json.attachmentNames
        : attachments.map((a) => a.fileName),
      totalAttachmentBytes: Number(json.totalAttachmentBytes ?? totalBytes),
      remainingDailyQuota:
        typeof json.remainingDailyQuota === 'number' ? json.remainingDailyQuota : null,
      sentAtIso: String(json.sentAtIso || new Date().toISOString()),
    };

    saveSentEmailLog(report, {
      reportKey: getReportLogKey(report),
      storeCode: report.storeCode || '',
      storeName: report.storeName || '',
      visitDate: report.visitDate || '',
      trialMode: result.trialMode,
      sentFrom: result.sentFrom,
      to: result.to,
      cc: result.cc,
      subject: result.subject,
      attachmentNames: result.attachmentNames,
      sentAtIso: result.sentAtIso,
    });

    // Update live Monitoring Spreadsheet hanya saat pengiriman produksi (bukan trial)
    if (!result.trialMode) {
      notifyMonitoringSheetVisitSubmit(report, syncResult || undefined, true);
    }

    return result;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(
        'Pengiriman timeout (>90 detik). Periksa koneksi internet atau ukuran file lampiran lalu coba lagi.'
      );
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Kode Google Apps Script siap salin (1 klik dari modal UI) untuk akun regional.bestie@familymartindonesia.com
 */
export const VISIT_EMAIL_GAS_SCRIPT_SNIPPET = `/**
 * FMCU TEAMS — Visit Report Email Sender (Google Apps Script)
 * Deploy sebagai Web App menggunakan akun: regional.bestie@familymartindonesia.com
 * Execute as: Me | Who has access: Anyone
 */
var EMAIL_CONFIG = {
  TRIAL_RECIPIENT: 'regional.bestie@familymartindonesia.com',
  DEFAULT_SENDER_NAME: 'FMCU Regional Bestie',
  DEFAULT_REPLY_TO: 'regional.bestie@familymartindonesia.com',
  MAX_TOTAL_ATTACHMENT_BYTES: 24 * 1024 * 1024
};

function doGet() {
  var email = '';
  try { email = Session.getEffectiveUser().getEmail() || ''; } catch (e) {}
  var quota = null;
  try { quota = MailApp.getRemainingDailyQuota(); } catch (e) {}
  return jsonOut_({
    ok: true,
    status: 'ONLINE',
    emailSenderReady: true,
    service: 'FMCU Visit Report - Email Sender',
    accountExecuting: email || EMAIL_CONFIG.TRIAL_RECIPIENT,
    trialRecipient: EMAIL_CONFIG.TRIAL_RECIPIENT,
    remainingDailyQuota: quota,
    timestamp: new Date().toISOString()
  });
}

function doPost(e) {
  try {
    var payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (payload.action === 'ping' || payload.action === 'emailStatus') return doGet();
    if (payload.action !== 'sendVisitEmail') {
      return jsonOut_({ ok: false, status: 'IGNORED', error: 'Unsupported action' });
    }
    var trialMode = payload.trialMode !== false;
    var toList = trialMode
      ? [EMAIL_CONFIG.TRIAL_RECIPIENT]
      : cleanEmails_(payload.to);
    var ccList = trialMode
      ? cleanEmails_(payload.cc).filter(function(x){ return x.toLowerCase() === EMAIL_CONFIG.TRIAL_RECIPIENT; })
      : cleanEmails_(payload.cc);
    if (!toList.length) return jsonOut_({ ok: false, status: 'VALIDATION_ERROR', error: 'Penerima To kosong' });

    var subject = String(payload.subject || 'Laporan Hasil Kunjungan Store FamilyMart').trim();
    if (trialMode && !/\\[TRIAL\\]/i.test(subject)) subject = '[TRIAL] ' + subject;
    var plainBody = String(payload.plainBody || payload.body || '').trim();
    var htmlBody = String(payload.htmlBody || '').trim();

    var blobs = [], names = [], totalBytes = 0;
    var atts = Array.isArray(payload.attachments) ? payload.attachments : [];
    for (var i = 0; i < atts.length; i++) {
      var a = atts[i];
      if (!a || !a.base64) continue;
      var bytes = Utilities.base64Decode(String(a.base64).replace(/^data:[^;]+;base64,/, '').replace(/\\s+/g, ''));
      totalBytes += bytes.length;
      if (totalBytes > EMAIL_CONFIG.MAX_TOTAL_ATTACHMENT_BYTES) {
        return jsonOut_({ ok: false, status: 'ATTACHMENT_TOO_LARGE', error: 'Total lampiran melebihi 24 MB.' });
      }
      blobs.push(Utilities.newBlob(bytes, a.mimeType || 'application/octet-stream', a.fileName || ('file_' + i)));
      names.push(a.fileName || ('file_' + i));
    }

    var opts = {
      name: payload.senderName || EMAIL_CONFIG.DEFAULT_SENDER_NAME,
      replyTo: payload.replyTo || EMAIL_CONFIG.DEFAULT_REPLY_TO
    };
    if (ccList.length) opts.cc = ccList.join(', ');
    if (htmlBody) opts.htmlBody = htmlBody;
    if (blobs.length) opts.attachments = blobs;

    var engine = 'GmailApp';
    try {
      GmailApp.sendEmail(toList.join(', '), subject, plainBody, opts);
    } catch (err) {
      engine = 'MailApp';
      MailApp.sendEmail({
        to: toList.join(', '),
        cc: opts.cc || '',
        subject: subject,
        body: plainBody,
        htmlBody: opts.htmlBody || undefined,
        name: opts.name,
        replyTo: opts.replyTo,
        attachments: opts.attachments || []
      });
    }

    var sender = EMAIL_CONFIG.TRIAL_RECIPIENT;
    try { sender = Session.getEffectiveUser().getEmail() || sender; } catch (e) {}
    var quota = null;
    try { quota = MailApp.getRemainingDailyQuota(); } catch (e) {}

    return jsonOut_({
      ok: true,
      status: 'SENT',
      trialMode: trialMode,
      deliveryEngine: engine,
      sentFrom: sender,
      to: toList,
      cc: ccList,
      subject: subject,
      attachmentCount: blobs.length,
      attachmentNames: names,
      totalAttachmentBytes: totalBytes,
      remainingDailyQuota: quota,
      sentAtIso: new Date().toISOString()
    });
  } catch (err) {
    return jsonOut_({ ok: false, status: 'ERROR', error: String(err && err.message ? err.message : err) });
  }
}

function cleanEmails_(input) {
  var arr = Array.isArray(input) ? input : String(input || '').split(/[,;\\n]+/);
  var seen = {}, out = [];
  for (var i = 0; i < arr.length; i++) {
    var s = String(arr[i] || '').trim();
    if (s && /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(s) && !seen[s.toLowerCase()]) {
      seen[s.toLowerCase()] = true;
      out.push(s);
    }
  }
  return out;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}`;
