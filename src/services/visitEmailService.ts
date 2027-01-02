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
  formatDateId,
  getCaAssignmentFileName,
  stripFormatMarkers,
} from './caAssignmentExcelService';
import { notifyMonitoringSheetVisitSubmit } from './monitoringSheetSyncService';
import { pushVisitReportToCloud } from './crossDeviceVisitSyncService';

// ============================================================================
// VISIT REPORT EMAIL SERVICE (TRIAL & PRODUCTION READY)
// Pengirim resmi: regional.bestie@familymartindonesia.com
// ============================================================================

export const VISIT_EMAIL_FROM_ADDRESS = 'regional.bestie@familymartindonesia.com';
export const VISIT_EMAIL_TRIAL_RECIPIENT = 'regional.bestie@familymartindonesia.com';
export const VISIT_EMAIL_DEFAULT_TRIAL_MODE = false;
export const VISIT_EMAIL_DEFAULT_CC_LIST: string[] = [
  'mekarsari.pramawati@familymartindonesia.com',
  'frans.fhasca@familymartindonesia.com',
  'septiana.indasari@familymartindonesia.com',
  'putri.ayu@familymartindonesia.com',
];
export const MAX_EMAIL_ATTACHMENT_BYTES = 24 * 1024 * 1024; // 24 MB (Gmail limit: 25 MB)

const STORAGE_KEY_EMAIL_GAS_URL = 'fmcu_visit_email_gas_url_v1';
const STORAGE_KEY_PERSONAL_EMAIL_GAS_PREFIX = 'fmcu_visit_email_gas_url_personal_';
const STORAGE_KEY_EMAIL_SENT_LOG = 'fmcu_visit_email_sent_log_v1';

export type PersonalEmailSenderKey = 'widia_astuti' | 'marisa_giselina';

export interface PersonalEmailSenderProfile {
  key: PersonalEmailSenderKey;
  displayName: string;
  scriptFileName: string;
  envVarName: string;
  viteEnvVarName: string;
  matchKeywords: string[];
  autoCcRegional: boolean;
}

export const PERSONAL_EMAIL_SENDER_PROFILES: Record<
  PersonalEmailSenderKey,
  PersonalEmailSenderProfile
> = {
  widia_astuti: {
    key: 'widia_astuti',
    displayName: 'Widia Astuti',
    scriptFileName: 'VisitEmailSender_WidiaAstuti.gs',
    envVarName: 'VISIT_EMAIL_GAS_URL_WIDIA_ASTUTI',
    viteEnvVarName: 'VITE_VISIT_EMAIL_GAS_URL_WIDIA_ASTUTI',
    matchKeywords: ['widia astuti', 'widia.astuti'],
    autoCcRegional: true,
  },
  marisa_giselina: {
    key: 'marisa_giselina',
    displayName: 'Marisa Giselina',
    scriptFileName: 'VisitEmailSender_MarisaGiselina.gs',
    envVarName: 'VISIT_EMAIL_GAS_URL_MARISA_GISELINA',
    viteEnvVarName: 'VITE_VISIT_EMAIL_GAS_URL_MARISA_GISELINA',
    matchKeywords: ['marisa giselina', 'marisa.giselina'],
    autoCcRegional: true,
  },
};

export interface ResolvedVisitEmailGasConfig {
  url: string;
  defaultGasUrl: string;
  personalGasUrl: string;
  personalProfile: PersonalEmailSenderProfile | null;
  isUsingPersonalGas: boolean;
  personalGasConfigured: boolean;
}

export function resolvePersonalSenderProfile(
  userNameOrVisitor?: string | null
): PersonalEmailSenderProfile | null {
  const normalized = String(userNameOrVisitor || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return null;

  const profiles = Object.values(PERSONAL_EMAIL_SENDER_PROFILES);
  for (const profile of profiles) {
    if (profile.matchKeywords.some((kw) => normalized.includes(kw))) {
      return profile;
    }
  }
  return null;
}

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
  title?: string;
  category?: string;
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
  optimizedForEmail?: boolean;
  originalSizeBytes?: number;
}

export interface VisitEmailBackendStatus {
  ok: boolean;
  emailSenderReady: boolean;
  url: string;
  accountExecuting?: string;
  remainingDailyQuota?: number | null;
  service?: string;
  isPersonalSender?: boolean;
  ownerKey?: string;
  ownerName?: string;
  autoCcRegional?: string;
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

export const SERVER_EMAIL_PROXY_URL = 'server://api/email/send';

export function isServerProxyEmailUrl(url?: string | null): boolean {
  return String(url || '').trim() === SERVER_EMAIL_PROXY_URL;
}

let cachedServerGasUrl: string | null = null;
let cachedServerUserGasUrls: Record<string, string> = {};
let serverProxyConfiguredRegional = false;
let serverProxyConfiguredPersonalKeys = new Set<string>();
let serverConfigLoadedSuccessfully = false;
let serverConfigInFlightPromise: Promise<void> | null = null;
const STORAGE_KEY_PERSONAL_EMAIL_OPTOUT_PREFIX = 'fmcu_visit_email_personal_optout_';

export function isPersonalVisitEmailOptedOut(profile: PersonalEmailSenderProfile | null): boolean {
  if (!profile || typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(`${STORAGE_KEY_PERSONAL_EMAIL_OPTOUT_PREFIX}${profile.key}_v1`) === '1';
  } catch {
    return false;
  }
}

export function setPersonalVisitEmailOptOut(
  profile: PersonalEmailSenderProfile,
  optedOut: boolean
): void {
  if (!profile || typeof window === 'undefined') return;
  try {
    const key = `${STORAGE_KEY_PERSONAL_EMAIL_OPTOUT_PREFIX}${profile.key}_v1`;
    if (optedOut) localStorage.setItem(key, '1');
    else localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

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

export function getPersonalVisitEmailGasUrl(profile: PersonalEmailSenderProfile | null): string {
  if (!profile) return '';
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PERSONAL_EMAIL_GAS_PREFIX}${profile.key}_v1`);
      if (saved && isValidGasWebAppUrl(saved)) {
        return saved.trim();
      }
    } catch {
      // ignore storage issues
    }
  }
  const viteEnv =
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.[profile.viteEnvVarName]) || '';
  if (viteEnv && isValidGasWebAppUrl(viteEnv)) {
    return String(viteEnv).trim();
  }
  const serverPersonal = cachedServerUserGasUrls[profile.key] || '';
  if (serverPersonal && isValidGasWebAppUrl(serverPersonal)) {
    return serverPersonal.trim();
  }
  if (serverProxyConfiguredPersonalKeys.has(profile.key)) {
    return SERVER_EMAIL_PROXY_URL;
  }
  return '';
}

export function setPersonalVisitEmailGasUrl(
  profile: PersonalEmailSenderProfile,
  url: string
): void {
  if (typeof window === 'undefined' || !profile) return;
  try {
    const key = `${STORAGE_KEY_PERSONAL_EMAIL_GAS_PREFIX}${profile.key}_v1`;
    const clean = String(url || '').trim();
    if (!clean) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, clean);
      setPersonalVisitEmailOptOut(profile, false);
    }
  } catch {
    // ignore
  }
}

export function getConfiguredVisitEmailGasUrl(senderIdentityName?: string | null): string {
  const profile = resolvePersonalSenderProfile(senderIdentityName);
  if (profile) {
    const personal = getPersonalVisitEmailGasUrl(profile);
    if (personal) return personal;
  }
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
  if (serverProxyConfiguredRegional) {
    return SERVER_EMAIL_PROXY_URL;
  }
  return '';
}

async function fetchServerEmailConfigOnce(): Promise<void> {
  if (serverConfigLoadedSuccessfully || typeof window === 'undefined') return;
  if (serverConfigInFlightPromise) {
    await serverConfigInFlightPromise;
    return;
  }
  serverConfigInFlightPromise = (async () => {
    try {
      const res = await fetch('/api/email/config', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { 'X-FMCU-Client': '1' },
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.proxyEnabled) {
          serverProxyConfiguredRegional = Boolean(data.configuredRegional);
          const keys = Array.isArray(data.configuredPersonalKeys) ? data.configuredPersonalKeys : [];
          serverProxyConfiguredPersonalKeys = new Set(keys.map((k: any) => String(k).trim()));
        }
        if (data?.gasUrl && isValidGasWebAppUrl(data.gasUrl)) {
          cachedServerGasUrl = String(data.gasUrl).trim();
        }
        if (data?.userGasUrls && typeof data.userGasUrls === 'object') {
          const cleaned: Record<string, string> = {};
          Object.entries(data.userGasUrls).forEach(([k, v]) => {
            const val = String(v || '').trim();
            if (val && isValidGasWebAppUrl(val)) {
              cleaned[k] = val;
            }
          });
          cachedServerUserGasUrls = cleaned;
        }
        serverConfigLoadedSuccessfully = true;
      }
    } catch {
      // Allow retry on next modal open if offline or transient network error
    } finally {
      serverConfigInFlightPromise = null;
    }
  })();
  await serverConfigInFlightPromise;
}

export async function resolveVisitEmailGasConfig(
  senderIdentityName?: string | null
): Promise<ResolvedVisitEmailGasConfig> {
  await fetchServerEmailConfigOnce();
  const personalProfile = resolvePersonalSenderProfile(senderIdentityName);
  const optedOut = isPersonalVisitEmailOptedOut(personalProfile);
  const personalGasUrl = optedOut ? '' : getPersonalVisitEmailGasUrl(personalProfile);
  const defaultGasUrl = getConfiguredVisitEmailGasUrl(null);
  const isUsingPersonalGas = Boolean(personalProfile && personalGasUrl && !optedOut);

  return {
    url: isUsingPersonalGas ? personalGasUrl : defaultGasUrl,
    defaultGasUrl,
    personalGasUrl,
    personalProfile,
    isUsingPersonalGas,
    personalGasConfigured: Boolean(personalGasUrl),
  };
}

export async function resolveVisitEmailGasUrl(
  senderIdentityName?: string | null
): Promise<string> {
  const cfg = await resolveVisitEmailGasConfig(senderIdentityName);
  return cfg.url;
}

export function setConfiguredVisitEmailGasUrl(
  url: string,
  senderIdentityName?: string | null
): void {
  const profile = resolvePersonalSenderProfile(senderIdentityName);
  if (profile) {
    setPersonalVisitEmailGasUrl(profile, url);
    return;
  }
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

export async function checkVisitEmailBackendStatus(
  url: string,
  profileKey?: string
): Promise<VisitEmailBackendStatus> {
  const cleanUrl = String(url || '').trim();
  const useProxy = isServerProxyEmailUrl(cleanUrl);
  if (!useProxy && !isValidGasWebAppUrl(cleanUrl)) {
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
    const res = useProxy
      ? await fetch(
          `/api/email/config?ping=1&profileKey=${encodeURIComponent(profileKey || 'regional')}&t=${Date.now()}`,
          {
            method: 'GET',
            credentials: 'same-origin',
            headers: { 'X-FMCU-Client': '1' },
            cache: 'no-store',
            signal: controller ? controller.signal : undefined,
          }
        )
      : await fetch(`${cleanUrl}${cleanUrl.includes('?') ? '&' : '?'}action=emailStatus&t=${Date.now()}`, {
          method: 'GET',
          mode: 'cors',
          credentials: 'omit',
          redirect: 'follow',
          cache: 'no-store',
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
    const ready = Boolean(json?.emailSenderReady === true);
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
      isPersonalSender: Boolean(json?.isPersonalSender),
      ownerKey: json?.ownerKey ? String(json.ownerKey) : undefined,
      ownerName: json?.ownerName ? String(json.ownerName) : undefined,
      autoCcRegional: json?.autoCcRegional ? String(json.autoCcRegional) : undefined,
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
 * Menyusun penerima otomatis produksi:
 * - To : Email Toko (Master Store / Form Visit)
 * - CC : 4 Email Manajemen Tetap + Area Manager + Regional Manager (deduplikasi otomatis)
 */
export function buildDefaultVisitRecipients(
  report: VisitReportData,
  options?: {
    includeRegionalArchiveCc?: boolean;
    excludeSenderEmail?: string;
  }
): {
  to: string[];
  cc: string[];
  hints: VisitRecipientHints;
} {
  const hints = resolveVisitRecipientHints(report);
  const to = normalizeEmailList([hints.storeEmail]);
  const rawCcList = [
    ...VISIT_EMAIL_DEFAULT_CC_LIST,
    hints.areaManagerEmail,
    hints.regionalManagerEmail,
  ];
  if (options?.includeRegionalArchiveCc) {
    rawCcList.push(VISIT_EMAIL_FROM_ADDRESS);
  }
  const excludeLower = String(options?.excludeSenderEmail || '').trim().toLowerCase();
  const cc = normalizeEmailList(rawCcList).filter(
    (addr) => !excludeLower || addr.toLowerCase() !== excludeLower
  );
  return { to, cc, hints };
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
      title: stripFormatMarkers(obs.title || ''),
      category: stripFormatMarkers(obs.category || ''),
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

function summarizeCompactText(value: string, maxLen = 68): string {
  const clean = String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.,;:\s]+$/, '');
  if (!clean || clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen).replace(/\s+\S*$/, '').trim().replace(/[.,;:\s]+$/, '');
  return `${sliced || clean.slice(0, maxLen).trim()}…`;
}

/**
 * Mengambil garis besar (inti masalah singkat 1 baris) dari tiap temuan observasi
 * agar isi email padat, jelas, dan terasa natural seperti ditulis langsung oleh manusia.
 */
function extractFindingOutline(finding: NormalizedVisitFinding, maxLen = 68): string {
  const title = String(finding.title || '').trim();
  if (title && title.length >= 5 && !/^temuan\s*\d*$/i.test(title)) {
    return summarizeCompactText(title, maxLen);
  }

  let text = String(finding.auditFinding || '')
    .replace(/\s+/g, ' ')
    .trim();

  // Hapus awalan kalimat birokratis/filler agar langsung ke inti temuan
  text = text.replace(
    /^(?:pada\s+saat\s+kunjungan\s+)?(?:ditemukan\s+bahwa|ditemukan|terdapat\s+temuan|terdapat|temuan\s*[:\-]|masalah\s*[:\-])\s+/i,
    ''
  );

  // Ambil kalimat/klausa inti pertama saja
  const firstClause = text.split(/(?:\.\s+|;\s+|\n)/)[0]?.trim() || text;

  // Jika diawali daftar panjang item dipisahkan koma (misal 4+ item produk), ringkas daftar + inti masalahnya
  const predicateMatch = firstClause.match(
    /^(.+?)\s+(memiliki|belum|tidak|ditemukan|perlu|rusak|kotor|hilang|kadaluarsa|kedaluwarsa|kurang|melebihi|bocor|mati|berkarat|kosong|berantakan|berdebu|terlihat|masih)\b(.*)$/i
  );
  if (predicateMatch && firstClause.length > maxLen) {
    const subjectPart = predicateMatch[1].trim();
    const verb = predicateMatch[2].trim();
    const rest = predicateMatch[3].trim();
    const commaItems = subjectPart
      .split(/,|(?:\s+(?:dan|serta)\s+)/i)
      .map((s) => s.trim())
      .filter(Boolean);

    if (commaItems.length >= 3) {
      const shortSubject = `${commaItems[0]}, ${commaItems[1]}, dll.`;
      const condensed = `${shortSubject} ${verb} ${rest}`.replace(/\s+/g, ' ').trim();
      return capitalizeFirst(summarizeCompactText(condensed, maxLen));
    }
  }

  return capitalizeFirst(summarizeCompactText(firstClause, maxLen));
}

function capitalizeFirst(text: string): string {
  const clean = String(text || '').trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function formatStoreNameTitleCase(raw: string): string {
  const ACRONYMS = new Set([
    'BDG', 'JKT', 'TGR', 'BKS', 'DPK', 'BGR', 'SBY', 'SMG', 'YOG', 'MLG',
    'PIK', 'BSD', 'SCBD', 'PTC', 'ITC', 'BRI', 'BCA', 'BNI', 'BTN', 'BSI',
    'MRT', 'LRT', 'KRL', 'UI', 'ITB', 'IPB', 'UGM', 'BINUS', 'UPH', 'UMN',
    'RS', 'RSUD', 'RSCM', 'WR', 'KH', 'KHM', 'TB', 'MT', 'HR', 'JL', 'KM',
    'T1', 'T2', 'T2F', 'T3', 'FMCU', 'CVS', 'II', 'III', 'IV', 'SOHO', 'CBD',
  ]);
  return String(raw || '')
    .trim()
    .split(/\s+/)
    .map((word) => {
      const upper = word.toUpperCase();
      if (ACRONYMS.has(upper) || /^[0-9]+[A-Z]?$/.test(upper)) return upper;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

function formatFullDateId(rawDate?: string): string {
  const clean = String(rawDate || '').trim();
  if (!clean || clean === '-') return '-';
  const formatted = formatDateId(clean);
  if (formatted) {
    // Hapus leading zero pada tanggal ("05 Desember 2026" -> "5 Desember 2026", "22 Desember 2026" tetap)
    return formatted.replace(/^0(\d)\s/, '$1 ');
  }
  return formatIndonesianDate(clean, false);
}

function resolveDeadlineSummaryFullId(
  findings: VisitFindingsSummary,
  fallbackVisitDate?: string
): string {
  const validRawDates = Array.from(
    new Set(
      findings.all
        .map((f) => String(f.deadlineRaw || '').trim().slice(0, 10))
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    )
  ).sort();

  if (validRawDates.length === 1) {
    return formatFullDateId(validRawDates[0]);
  }
  if (validRawDates.length > 1) {
    const first = formatFullDateId(validRawDates[0]);
    const last = formatFullDateId(validRawDates[validRawDates.length - 1]);
    return first === last ? first : `${first} s/d ${last}`;
  }
  if (findings.nearestDeadlineFormatted && findings.nearestDeadlineFormatted !== '-') {
    return findings.nearestDeadlineFormatted;
  }
  return formatFullDateId(fallbackVisitDate);
}

function ensurePeriod(text: string): string {
  const clean = String(text || '').trim();
  if (!clean) return '';
  return /[.!?…]$/.test(clean) ? clean : `${clean}.`;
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
  const trialMode = Boolean(options.trialMode);
  const findings = extractVisitFindingsSummary(report);

  const storeNameRaw = String(report.storeName || '').trim();
  const storeNameClean = storeNameRaw.replace(/^family\s*mart\s+/i, '').trim() || 'Store';
  const storeNameUpper = storeNameClean.toUpperCase();
  const storeNameTitle = formatStoreNameTitleCase(storeNameClean);
  const storeCode = String(report.storeCode || '').trim();
  const visitDateFullId = formatFullDateId(report.visitDate);
  const visitDateShort = formatIndonesianDate(report.visitDate, false);
  const dateCompact = formatDateDdMmYyyy(report.visitDate);
  const visitorName = String(report.visitorName || 'Regional Bestie').trim();
  const deadlineSummary = resolveDeadlineSummaryFullId(findings, report.visitDate);

  const resolvedCaUrl = resolveEmailCaActionUrl(report, options.syncResult);
  const hasCaUrl = /^https?:\/\//i.test(resolvedCaUrl);
  const caLinkMarkdown = hasCaUrl
    ? `[CA Store Assignment - ${storeNameUpper}](${resolvedCaUrl})`
    : `Google Spreadsheet CA Store Assignment - ${storeNameUpper}`;

  const trialPrefix = trialMode ? '[TRIAL] ' : '';
  const subjectStoreLabel = storeCode ? `${storeNameUpper} (${storeCode})` : storeNameUpper;

  let subject = '';
  if (preset === 'followup') {
    subject = `${trialPrefix}Follow-Up CA Store FamilyMart ${subjectStoreLabel} - ${
      findings.nearestDeadlineFormatted || dateCompact
    }`;
  } else {
    subject = `${trialPrefix}Laporan Kunjungan Store FamilyMart ${subjectStoreLabel} - ${visitDateShort}`;
  }

  const lines: string[] = [];

  if (preset === 'ringkas') {
    lines.push(`Dear Team Store FamilyMart ${storeNameTitle},`);
    lines.push('');
    lines.push('Terlampir hasil visit terkait implementasi standar Quality & Cleanliness.');
    lines.push(
      'Mohon setiap temuan segera ditindaklanjuti dengan **action perbaikan yang nyata dari pihak store**, bukan sekadar perbaikan sementara. Pastikan Store Leader melakukan kontrol dan monitoring secara konsisten agar standar QSC terjaga dan temuan yang sama tidak terulang.'
    );
    lines.push('');
    lines.push('Terima kasih atas kerja sama dan komitmennya.');
    lines.push('');
    lines.push("_**Let's take ownership, stay consistent, and improve every day.**_");
    lines.push('');
    lines.push('Salam,');
    lines.push(visitorName);
    lines.push('Regional Bestie');
  } else if (preset === 'followup') {
    lines.push(`Dear Team Store FamilyMart ${storeNameTitle},`);
    lines.push('');
    lines.push(
      `Menindaklanjuti kunjungan toko (FamilyMart ${storeNameTitle}) tanggal ${visitDateFullId}, mohon dibantu penyelesaian poin berikut:`
    );
    lines.push('');

    if (findings.all.length === 0) {
      lines.push('Tidak terdapat temuan mayor yang perlu ditindaklanjuti pada kunjungan ini.');
    } else {
      lines.push('Temuan Utama yang Perlu Ditindaklanjuti:');
      findings.all.forEach((f) => {
        const outline = ensurePeriod(extractFindingOutline(f, 82));
        lines.push(`• ${outline}`);
      });
      lines.push('');
      lines.push('Tindak Lanjut (Corrective Action):');
      lines.push(
        hasCaUrl
          ? `• Update progres perbaikan melalui link: ${caLinkMarkdown}.`
          : `• Update progres perbaikan pada ${caLinkMarkdown} terlampir.`
      );
      lines.push(`• Batas waktu perbaikan: ${deadlineSummary}.`);
      lines.push('• Clear/forward email ini jika perbaikan telah diselesaikan.');
    }

    lines.push('');
    lines.push('Terima kasih atas kerja sama dan komitmennya.');
    lines.push('');
    lines.push('Salam,');
    lines.push(visitorName);
    lines.push('Regional Bestie');
  } else {
    // DENGAN POIN TEMUAN
    lines.push(`Dear Tim Store FamilyMart ${storeNameUpper} & Operasional,`);
    lines.push('');
    lines.push(
      `Berikut kami lampirkan laporan hasil kunjungan toko (FamilyMart ${storeNameTitle}) tanggal ${visitDateFullId}.`
    );
    lines.push('');

    if (findings.all.length === 0) {
      lines.push(
        'Pada kunjungan tersebut tidak ditemukan temuan mayor. Terima kasih atas konsistensi standar operasional toko.'
      );
    } else {
      lines.push('Temuan Utama yang Perlu Ditindaklanjuti:');
      findings.all.forEach((f) => {
        lines.push(`• ${ensurePeriod(extractFindingOutline(f, 88))}`);
      });
      lines.push('');
      lines.push('Tindak Lanjut (Corrective Action):');
      lines.push(
        hasCaUrl
          ? `• Mohon isi form perbaikan pada link berikut: ${caLinkMarkdown}.`
          : `• Mohon isi form perbaikan pada ${caLinkMarkdown} terlampir.`
      );
      lines.push(`• Batas waktu perbaikan: ${deadlineSummary}.`);
      lines.push('• Clear/forward email ini jika perbaikan telah diselesaikan.');
    }

    lines.push('');
    lines.push('Terima kasih.');
    lines.push('');
    lines.push('Salam,');
    lines.push(visitorName);
    lines.push('Regional Bestie');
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

function extractInlineCaUrlFromText(text: string): string {
  const m = String(text || '').match(
    /https?:\/\/(?:docs\.google\.com\/spreadsheets|drive\.google\.com\/file)\/[^\s<)]+/i
  );
  return m ? m[0].trim() : '';
}

function stripInlineCaLinkLines(text: string): string {
  return String(text || '')
    .split('\n')
    .filter((line) => !/^\s*link\s*ca(?:\s*(?:drive|toko|store))?\s*:\s*https?:\/\//i.test(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatInlineLinksHtml(rawLine: string): string {
  const mdLinkTokens: string[] = [];
  // 1. Ganti sementara markdown link [Label](https://...) agar URL tidak terkena auto-linker ganda
  const withPlaceholders = rawLine.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_m, label: string, url: string) => {
      const idx = mdLinkTokens.length;
      mdLinkTokens.push(
        `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="color:#0077b6;font-weight:700;text-decoration:underline;">${escapeHtml(
          label
        )}</a>`
      );
      return `__MD_LINK_${idx}__`;
    }
  );

  // 2. Escape sisa teks lalu auto-link URL polos (jika ada)
  let formatted = escapeHtml(withPlaceholders).replace(
    /(https?:\/\/[^\s<]+)/g,
    '<a href="$1" target="_blank" rel="noopener noreferrer" style="color:#0077b6;text-decoration:underline;word-break:break-all;">$1</a>'
  );

  // 3. Render penekanan inline: _**bold italic underline**_, **bold**, _italic_
  formatted = formatted
    .replace(
      /_\*\*([\s\S]+?)\*\*_/g,
      '<strong style="color:#0f172a;font-weight:700;"><em style="font-style:italic;"><u style="text-decoration:underline;">$1</u></em></strong>'
    )
    .replace(
      /\*\*([\s\S]+?)\*\*/g,
      '<strong style="color:#0f172a;font-weight:700;">$1</strong>'
    );

  // 4. Kembalikan tag <a> markdown link
  return formatted.replace(/__MD_LINK_(\d+)__/g, (_m, i) => mdLinkTokens[Number(i)] || '');
}

function convertMarkdownLinksForPlainText(text: string): string {
  return String(text || '')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1 ($2)')
    .replace(/_\*\*([\s\S]+?)\*\*_/g, '$1')
    .replace(/\*\*([\s\S]+?)\*\*/g, '$1');
}

function formatPlainTextToHtml(text: string): string {
  const blocks = String(text || '').split(/\n{2,}/);
  return blocks
    .map((block, blockIdx) => {
      const rawLines = block.split('\n');
      const marginTop = blockIdx === 0 ? '0' : '14px';

      // Cek apakah blok ini berisi judul + bullet list atau bullet list
      const hasBullets = rawLines.some((l) => /^\s*[•\-]\s+/.test(l));
      if (!hasBullets) {
        const htmlLines = rawLines
          .map((line) => {
            const isSectionHeading =
              /^(?:Temuan Utama|Tindak Lanjut|Garis besar|Poin Temuan)[^:]*:\s*$/i.test(line.trim());
            const formatted = formatInlineLinksHtml(line);
            return isSectionHeading
              ? `<strong style="color:#0f172a;font-weight:700;">${formatted}</strong>`
              : formatted;
          })
          .join('<br/>');
        return `<p style="margin:${marginTop} 0 0 0;padding:0;line-height:1.7;color:#1e293b;font-size:14px;">${htmlLines}</p>`;
      }

      // Render gabungan heading + bullet list secara rapi
      const parts: string[] = [];
      let bulletBuffer: string[] = [];

      const flushBullets = () => {
        if (!bulletBuffer.length) return;
        parts.push(
          `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 0 0;border-collapse:collapse;">${bulletBuffer
            .map(
              (itemHtml) =>
                `<tr><td width="18" valign="top" style="padding:3px 0;color:#009944;font-weight:800;font-size:14px;line-height:1.6;">&bull;</td><td valign="top" style="padding:3px 0;color:#1e293b;font-size:14px;line-height:1.6;">${itemHtml}</td></tr>`
            )
            .join('')}</table>`
        );
        bulletBuffer = [];
      };

      rawLines.forEach((line) => {
        const bulletMatch = line.match(/^\s*[•\-]\s+(.*)$/);
        if (bulletMatch) {
          bulletBuffer.push(formatInlineLinksHtml(bulletMatch[1]));
        } else {
          flushBullets();
          const trimmed = line.trim();
          const isHeading = /:\s*$/.test(trimmed);
          parts.push(
            `<div style="margin:0;padding:0;line-height:1.65;font-size:14px;color:${
              isHeading ? '#0f172a' : '#1e293b'
            };font-weight:${isHeading ? '700' : '400'};">${formatInlineLinksHtml(line)}</div>`
          );
        }
      });
      flushBullets();

      return `<div style="margin:${marginTop} 0 0 0;">${parts.join('')}</div>`;
    })
    .join('');
}

export function resolveEmailCaActionUrl(
  report: VisitReportData,
  syncResult?: GDriveSyncResult | null,
  plainBody?: string
): string {
  const candidates = [
    syncResult?.caSpreadsheetUrl,
    resolveDirectCaSpreadsheetUrl(report),
    plainBody ? extractInlineCaUrlFromText(plainBody) : '',
  ];
  for (const raw of candidates) {
    const clean = String(raw || '').trim();
    if (/^https?:\/\//i.test(clean)) return clean;
  }
  return '';
}

/**
 * Membangun HTML Email Corporate FamilyMart Full-Canvas:
 * - Warna korporasi FamilyMart (Biru #0095D9 & Hijau #009944)
 * - Info kunjungan hanya Store & Tanggal Visit
 * - Full-canvas lebar penuh (tidak kecil di tengah)
 * - Tombol CTA "CA Assignment Store (Feedback Perbaikan)" + panduan singkat intuitif untuk tim store
 * - Tanpa footer otomatis
 */
export function buildVisitEmailHtml(params: {
  report: VisitReportData;
  plainBody: string;
  trialMode: boolean;
  attachedFileNames: string[];
  includeSummaryTable?: boolean;
  syncResult?: GDriveSyncResult | null;
  caUrl?: string;
}): string {
  const {
    report,
    plainBody,
    trialMode,
    includeSummaryTable = false,
    syncResult,
    caUrl,
  } = params;

  const findings = extractVisitFindingsSummary(report);
  const storeNameBase = String(report.storeName || '')
    .trim()
    .replace(/^family\s*mart\s+/i, '')
    .trim();
  const storeName = escapeHtml((storeNameBase || 'Store').toUpperCase());
  const visitDateFull = escapeHtml(formatFullDateId(report.visitDate));
  const resolvedCaUrl = String(
    caUrl || resolveEmailCaActionUrl(report, syncResult, plainBody) || ''
  ).trim();
  const hasCaUrl = /^https?:\/\//i.test(resolvedCaUrl);

  // Bersihkan baris raw "Link CA: https://..." dari paragraf HTML karena sudah diganti tombol CTA korporasi
  const cleanHtmlBody = hasCaUrl ? stripInlineCaLinkLines(plainBody) : plainBody;

  const trialBadgeHtml = trialMode
    ? `<span style="display:inline-block;margin-left:10px;padding:3px 9px;border-radius:999px;background:#fef3c7;border:1px solid #fbbf24;color:#92400e;font-size:10px;font-weight:800;letter-spacing:0.6px;vertical-align:middle;">TRIAL</span>`
    : '';

  const findingsTableHtml =
    includeSummaryTable && findings.all.length > 0
      ? `
      <div style="margin-top:20px;border:1px solid #dbeafe;border-radius:10px;overflow:hidden;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;color:#334155;">
          <thead>
            <tr style="background:#f0f9ff;text-align:left;">
              <th style="padding:9px 12px;border-bottom:1px solid #dbeafe;width:32px;color:#0369a1;font-weight:700;">#</th>
              <th style="padding:9px 12px;border-bottom:1px solid #dbeafe;color:#0369a1;font-weight:700;">Garis Besar Temuan</th>
              <th style="padding:9px 12px;border-bottom:1px solid #dbeafe;width:110px;color:#0369a1;font-weight:700;">Target</th>
            </tr>
          </thead>
          <tbody>
            ${findings.all
              .map((f, idx) => {
                const borderBottom = idx === findings.all.length - 1 ? 'none' : '1px solid #f1f5f9';
                return `<tr style="vertical-align:top;background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
                  <td style="padding:9px 12px;border-bottom:${borderBottom};color:#64748b;font-weight:700;">${
                    idx + 1
                  }</td>
                  <td style="padding:9px 12px;border-bottom:${borderBottom};line-height:1.5;color:#0f172a;">
                    ${escapeHtml(extractFindingOutline(f, 80))}
                  </td>
                  <td style="padding:9px 12px;border-bottom:${borderBottom};font-weight:700;color:#b91c1c;white-space:nowrap;">${escapeHtml(
                    f.deadlineFormatted
                  )}</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>`
      : '';

  const caButtonHtml = hasCaUrl
    ? `
      <table cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px 0;">
        <tr>
          <td align="center" bgcolor="#009944" style="border-radius:8px;background:linear-gradient(90deg,#009944 0%,#0077b6 100%);">
            <a href="${escapeHtml(
              resolvedCaUrl
            )}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;letter-spacing:0.2px;">
              CA Assignment Store (Feedback Perbaikan) &nbsp;&#8599;
            </a>
          </td>
        </tr>
      </table>`
    : '';

  const storeGuideHtml = `
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px;background:#f4faf7;border:1px solid #c6e9d5;border-left:4px solid #009944;border-radius:10px;border-collapse:separate;">
        <tr>
          <td style="padding:20px 22px;">
            <div style="font-size:13px;font-weight:800;color:#006b35;letter-spacing:0.3px;text-transform:uppercase;margin-bottom:12px;">
              Panduan Tindak Lanjut Tim Store
            </div>
            ${caButtonHtml}
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-size:13px;line-height:1.55;color:#1e293b;">
              <tr>
                <td width="28" valign="top" style="padding:0 0 10px 0;">
                  <span style="display:inline-block;width:20px;height:20px;line-height:20px;text-align:center;border-radius:999px;background:#009944;color:#ffffff;font-size:11px;font-weight:800;">1</span>
                </td>
                <td valign="top" style="padding:0 0 10px 6px;">
                  <strong style="color:#0f172a;">Pelajari Detail Temuan</strong> &mdash; Buka dokumen <strong>PDF Laporan Kunjungan</strong> pada lampiran email untuk melihat detail observasi dan foto bukti di toko.
                </td>
              </tr>
              <tr>
                <td width="28" valign="top" style="padding:0 0 10px 0;">
                  <span style="display:inline-block;width:20px;height:20px;line-height:20px;text-align:center;border-radius:999px;background:#0085b8;color:#ffffff;font-size:11px;font-weight:800;">2</span>
                </td>
                <td valign="top" style="padding:0 0 10px 6px;">
                  <strong style="color:#0f172a;">Isi Feedback Perbaikan</strong> &mdash; ${
                    hasCaUrl
                      ? 'Klik tombol <strong>CA Assignment Store (Feedback Perbaikan)</strong> di atas untuk membuka Google Spreadsheet CA dan melaporkan progres perbaikan.'
                      : 'Buka <strong>Google Spreadsheet CA Assignment Store</strong> di folder Drive toko untuk mencatat progres perbaikan toko.'
                  }
                </td>
              </tr>
              <tr>
                <td width="28" valign="top" style="padding:0;">
                  <span style="display:inline-block;width:20px;height:20px;line-height:20px;text-align:center;border-radius:999px;background:#009944;color:#ffffff;font-size:11px;font-weight:800;">3</span>
                </td>
                <td valign="top" style="padding:0 0 0 6px;">
                  <strong style="color:#0f172a;">Lengkapi Bukti Sebelum Target</strong> &mdash; Pastikan perbaikan beserta foto hasilnya diselesaikan sebelum batas tanggal yang tertera di setiap poin CA.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;width:100%!important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:100%;margin:0;padding:0;background:#ffffff;border-collapse:collapse;">
    <tr>
      <td bgcolor="#0095d9" style="height:4px;background:#0095d9;font-size:0;line-height:0;">&nbsp;</td>
    </tr>
    <tr>
      <td bgcolor="#009944" style="height:4px;background:#009944;font-size:0;line-height:0;">&nbsp;</td>
    </tr>
    <tr>
      <td bgcolor="#008446" style="background:linear-gradient(110deg,#006e38 0%,#009944 52%,#0077b6 100%);padding:22px 28px;color:#ffffff;">
        <div style="font-size:11px;letter-spacing:1.3px;text-transform:uppercase;color:#d1fae5;font-weight:700;">
          FamilyMart Indonesia &bull; Visit Store Report
        </div>
        <div style="margin-top:6px;font-size:22px;font-weight:800;color:#ffffff;line-height:1.25;">
          Store FamilyMart ${storeName}${trialBadgeHtml}
        </div>
        <div style="margin-top:6px;font-size:13px;color:#ecfdf5;font-weight:500;">
          Tanggal Visit: <strong style="color:#ffffff;">${visitDateFull}</strong>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px 28px 28px;background:#ffffff;color:#1e293b;">
        ${formatPlainTextToHtml(cleanHtmlBody)}
        ${findingsTableHtml}
        ${storeGuideHtml}
      </td>
    </tr>
    <tr>
      <td bgcolor="#009944" style="height:3px;background:linear-gradient(90deg,#009944 0%,#0095d9 100%);font-size:0;line-height:0;">&nbsp;</td>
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

function isMobileDeviceBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(navigator.userAgent || '');
}

/**
 * Siapkan Lampiran 1: PDF Laporan Visit.
 * Otomatis mengoptimalkan ukuran PDF (kompresi foto tajam ~960px JPEG 0.68-0.72)
 * bila file asli besar (>1.8 MB di mobile / >4.2 MB di desktop) agar upload email
 * cepat dan tidak gagal/timeout pada browser mobile (iOS Safari / Chrome Android).
 */
export async function preparePdfReportAttachment(
  report: VisitReportData,
  cachedPdfBlob?: Blob | null,
  forceLighterPass: boolean | 'ultralight' = false
): Promise<PreparedEmailAttachment> {
  const isMobile = isMobileDeviceBrowser();
  const isUltraLight = forceLighterPass === 'ultralight';
  const isLight = Boolean(forceLighterPass);
  const optimizeThresholdBytes = isMobile ? 1.8 * 1024 * 1024 : 4.2 * 1024 * 1024;
  const originalSizeBytes = cachedPdfBlob?.size || 0;

  let blob: Blob | null = isLight ? null : cachedPdfBlob || null;
  let optimizedForEmail = false;

  if (!blob || blob.size === 0 || blob.size > optimizeThresholdBytes) {
    try {
      const firstPassMaxDim = isUltraLight ? 600 : isLight ? 760 : isMobile ? 920 : 1100;
      const firstPassQuality = isUltraLight ? 0.44 : isLight ? 0.56 : isMobile ? 0.66 : 0.72;
      const compactDoc = await generatePdfDoc(report, {
        compactForEmail: true,
        maxImageDim: firstPassMaxDim,
        imageQuality: firstPassQuality,
      });
      const compactAb = compactDoc.output('arraybuffer');
      let compactBlob = new Blob([compactAb], { type: 'application/pdf' });

      // Jika laporan sangat banyak foto dan masih > 4.5 MB di mobile (atau > 9 MB di desktop), lakukan kompresi tahap 2
      const secondPassLimit = isMobile ? 4.5 * 1024 * 1024 : 9 * 1024 * 1024;
      if (!isLight && compactBlob.size > secondPassLimit) {
        const lighterDoc = await generatePdfDoc(report, {
          compactForEmail: true,
          maxImageDim: isMobile ? 740 : 880,
          imageQuality: isMobile ? 0.54 : 0.62,
        });
        const lighterAb = lighterDoc.output('arraybuffer');
        const lighterBlob = new Blob([lighterAb], { type: 'application/pdf' });
        if (lighterBlob.size > 0 && lighterBlob.size < compactBlob.size) {
          compactBlob = lighterBlob;
        }
      }

      if (!blob || blob.size === 0 || compactBlob.size < blob.size) {
        blob = compactBlob;
        optimizedForEmail = Boolean(originalSizeBytes > 0 && compactBlob.size < originalSizeBytes);
      }
    } catch (compactErr) {
      console.warn('Email PDF optimization fallback to cached blob:', compactErr);
      if (!blob || blob.size === 0) {
        const doc = await generatePdfDoc(report);
        const ab = doc.output('arraybuffer');
        blob = new Blob([ab], { type: 'application/pdf' });
      }
    }
  }

  const base64 = await blobToRawBase64(blob);
  const fileName = getPdfFileName(report);
  const blobUrl = URL.createObjectURL(blob);

  return {
    id: 'pdf-report',
    label: 'PDF Laporan Visit',
    description: 'Laporan Hasil Kunjungan 16:9 lengkap dengan foto bukti & temuan',
    fileName,
    mimeType: 'application/pdf',
    sizeBytes: blob.size,
    base64,
    blobUrl,
    required: true,
    optimizedForEmail,
    originalSizeBytes: originalSizeBytes || blob.size,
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

function postJsonViaXhr(url: string, bodyStr: string, timeoutMs: number): Promise<any> {
  return new Promise((resolve, reject) => {
    if (typeof XMLHttpRequest === 'undefined') {
      reject(new Error('XMLHttpRequest tidak tersedia pada browser ini.'));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.withCredentials = false;
    xhr.timeout = timeoutMs;
    xhr.setRequestHeader('Content-Type', 'text/plain;charset=utf-8');
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText || '{}'));
        } catch {
          reject(new Error('Respon server Google Apps Script tidak valid (bukan JSON).'));
        }
      } else {
        reject(new Error(`Gagal menghubungi Google Apps Script (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error('Koneksi ke server email terputus saat mengunggah lampiran.'));
    xhr.ontimeout = () => {
      const err: any = new Error('XHR_TIMEOUT');
      err.name = 'AbortError';
      reject(err);
    };
    xhr.send(bodyStr);
  });
}

async function postJsonToGas(url: string, bodyStr: string, timeoutMs = 150_000): Promise<any> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetch(url, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow',
      cache: 'no-store',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: bodyStr,
      signal: controller ? controller.signal : undefined,
    });

    if (!res.ok) {
      throw new Error(`Gagal menghubungi Google Apps Script (HTTP ${res.status}).`);
    }

    const rawText = await res.text();
    try {
      return JSON.parse(rawText || '{}');
    } catch {
      throw new Error('Respon server Google Apps Script tidak dapat dibaca (pastikan akses Web App = Anyone).');
    }
  } catch (fetchErr: any) {
    // Fallback khusus browser mobile (iOS Safari / Chrome Mobile) saat fetch 302 redirect gagal sebelum respon
    const msg = String(fetchErr?.message || '');
    const isTransportError =
      fetchErr?.name === 'TypeError' ||
      /failed to fetch|load failed|networkerror|network request failed/i.test(msg);

    if (isTransportError && typeof XMLHttpRequest !== 'undefined') {
      return await postJsonViaXhr(url, bodyStr, timeoutMs);
    }
    throw fetchErr;
  } finally {
    if (timer) clearTimeout(timer);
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
  senderName?: string;
  replyTo?: string;
  senderEmailDisplay?: string;
  senderProfileKey?: string;
  forceRegional?: boolean;
  syncResult?: GDriveSyncResult | null;
  onStageChange?: (stage: string) => void;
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
    senderName,
    replyTo,
    senderEmailDisplay,
    senderProfileKey,
    forceRegional,
    syncResult,
    onStageChange,
  } = params;

  const effectiveSenderName = String(senderName || 'FMCU Regional Bestie').trim();
  const effectiveReplyTo = String(replyTo || VISIT_EMAIL_FROM_ADDRESS).trim();
  const effectiveSenderDisplay = String(
    senderEmailDisplay || replyTo || VISIT_EMAIL_FROM_ADDRESS
  ).trim();

  const cleanUrl = String(gasUrl || '').trim();
  const useServerProxy = isServerProxyEmailUrl(cleanUrl);
  if (!useServerProxy && !isValidGasWebAppUrl(cleanUrl)) {
    throw new Error(
      'URL Google Apps Script Email Sender belum dikonfigurasi. Klik ikon pengaturan (⚙) untuk menghubungkan backend email regional.bestie@familymartindonesia.com.'
    );
  }

  // Client-side Trial Safety Guard (diperkuat lagi di server GAS) + deduplikasi CC terhadap To
  const finalTo = trialMode
    ? [VISIT_EMAIL_TRIAL_RECIPIENT]
    : normalizeEmailList(to);
  const finalToLowerSet = new Set(finalTo.map((addr) => addr.toLowerCase()));
  const rawCc = trialMode
    ? normalizeEmailList(cc).filter(
        (addr) => addr.toLowerCase() === VISIT_EMAIL_TRIAL_RECIPIENT.toLowerCase()
      )
    : normalizeEmailList(cc);
  const finalCc = rawCc.filter((addr) => !finalToLowerSet.has(addr.toLowerCase()));

  if (finalTo.length === 0) {
    throw new Error('Minimal satu alamat penerima (To) yang valid harus diisi.');
  }

  // Pastikan di mobile (atau saat lewat Vercel Server Proxy 4.5 MB limit) ukuran PDF lampiran selalu ringkas
  const VERCEL_PROXY_SAFE_PAYLOAD_BYTES = 4.05 * 1024 * 1024;
  let workingAttachments = [...attachments];
  const tempBlobUrlsToRevoke: string[] = [];
  const isMobile = isMobileDeviceBrowser();
  const pdfIdx = workingAttachments.findIndex((a) => a.id === 'pdf-report');
  let appliedCompressionLevel: 'normal' | 'light' | 'ultralight' = 'normal';
  const preSendPdfThreshold = useServerProxy ? 2.4 * 1024 * 1024 : 3.8 * 1024 * 1024;
  if (
    (isMobile || useServerProxy) &&
    pdfIdx >= 0 &&
    workingAttachments[pdfIdx].sizeBytes > preSendPdfThreshold
  ) {
    onStageChange?.('Mengoptimalkan ukuran PDF agar pengiriman cepat & aman...');
    try {
      const lighterPdf = await preparePdfReportAttachment(report, null, true);
      appliedCompressionLevel = 'light';
      tempBlobUrlsToRevoke.push(lighterPdf.blobUrl);
      if (lighterPdf.sizeBytes > 0 && lighterPdf.sizeBytes < workingAttachments[pdfIdx].sizeBytes) {
        workingAttachments[pdfIdx] = lighterPdf;
      }
    } catch (e) {
      console.warn('Pre-send PDF compression skipped:', e);
    }
  }

  const totalBytes = workingAttachments.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
  if (totalBytes > MAX_EMAIL_ATTACHMENT_BYTES) {
    throw new Error(
      `Total ukuran lampiran (${formatFileSize(
        totalBytes
      )}) melebihi batas maksimal Gmail 24 MB. Coba nonaktifkan lampiran opsional.`
    );
  }

  // Untuk email client non-HTML, konversi markdown link [Label](url) menjadi format teks bersih
  const normalizedPlainBody = convertMarkdownLinksForPlainText(plainBody.trim());
  const resolvedCaUrl = resolveEmailCaActionUrl(report, syncResult, plainBody);
  const plainBodyWithCaFallback =
    resolvedCaUrl && !normalizedPlainBody.includes(resolvedCaUrl)
      ? `${normalizedPlainBody}\n\nCA Assignment Store (Feedback Perbaikan): ${resolvedCaUrl}`
      : normalizedPlainBody;

  // Idempotency key: identical across XHR fallback and mobile auto-compression retry so GAS never sends duplicate emails
  const requestId = `em_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

  const buildPayloadString = (atts: PreparedEmailAttachment[]) =>
    JSON.stringify({
      action: 'sendVisitEmail',
      requestId,
      senderProfileKey: senderProfileKey || undefined,
      forceRegional: Boolean(forceRegional),
      trialMode,
      senderName: effectiveSenderName,
      replyTo: effectiveReplyTo,
      to: finalTo,
      cc: finalCc,
      subject: subject.trim(),
      plainBody: plainBodyWithCaFallback,
      htmlBody,
      attachments: atts.map((att) => ({
        fileName: att.fileName,
        mimeType: att.mimeType,
        base64: att.base64,
      })),
      metadata: {
        requestId,
        storeCode: report.storeCode || '',
        storeName: report.storeName || '',
        visitDate: report.visitDate || '',
        visitorName: report.visitorName || '',
        agendaId: report.agendaId || '',
      },
    });

  const postToSelectedBackend = async (bodyStr: string): Promise<any> => {
    if (!useServerProxy) {
      return postJsonToGas(cleanUrl, bodyStr, 150_000);
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 60_000) : null;
    try {
      const res = await fetch('/api/email/send', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-FMCU-Client': '1',
        },
        body: bodyStr,
        signal: controller ? controller.signal : undefined,
      });
      if (res.status === 413) {
        throw new Error('PAYLOAD_TOO_LARGE_PROXY');
      }
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.error || json?.message || `Server proxy email error (HTTP ${res.status}).`);
      }
      return json;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  let payloadString = buildPayloadString(workingAttachments);

  // Pre-check batas body 4.5 MB Vercel Server Proxy: kompres otomatis ke ultra-ringan sebelum mengirim!
  if (useServerProxy && payloadString.length > VERCEL_PROXY_SAFE_PAYLOAD_BYTES && pdfIdx >= 0) {
    onStageChange?.('Ukuran lampiran besar — mengompres PDF ekstra ringan agar lolos proxy...');
    try {
      const ultraPdf = await preparePdfReportAttachment(report, null, 'ultralight');
      appliedCompressionLevel = 'ultralight';
      tempBlobUrlsToRevoke.push(ultraPdf.blobUrl);
      if (ultraPdf.sizeBytes > 0 && ultraPdf.sizeBytes < workingAttachments[pdfIdx].sizeBytes) {
        workingAttachments[pdfIdx] = ultraPdf;
        payloadString = buildPayloadString(workingAttachments);
      }
    } catch (e) {
      console.warn('Pre-send ultra-light PDF compression failed:', e);
    }
  }

  if (useServerProxy && payloadString.length > 4.35 * 1024 * 1024) {
    tempBlobUrlsToRevoke.forEach((u) => {
      try {
        URL.revokeObjectURL(u);
      } catch {}
    });
    throw new Error(
      `Ukuran total paket email (${formatFileSize(
        payloadString.length
      )}) masih melebihi batas server proxy (4.3 MB). Coba kurangi jumlah foto atau kirim dari Desktop.`
    );
  }

  const payloadSizeLabel = formatFileSize(payloadString.length);
  onStageChange?.(
    `Mengirim email (${payloadSizeLabel}) via ${effectiveSenderDisplay}...`
  );

  try {
    let json: any;
    try {
      json = await postToSelectedBackend(payloadString);
    } catch (firstErr: any) {
      // Jika gagal karena timeout/413/jaringan, turun satu tingkat kompresi (normal -> light -> ultralight)
      const pdfIndex = workingAttachments.findIndex((a) => a.id === 'pdf-report');
      const nextCompression: true | 'ultralight' | null =
        appliedCompressionLevel === 'normal'
          ? true
          : appliedCompressionLevel === 'light'
          ? 'ultralight'
          : null;
      const canRetryLighter =
        pdfIndex >= 0 &&
        nextCompression !== null &&
        workingAttachments[pdfIndex].sizeBytes > 900 * 1024 &&
        (firstErr?.name === 'AbortError' ||
          /PAYLOAD_TOO_LARGE_PROXY|terputus|failed to fetch|load failed|network/i.test(
            String(firstErr?.message || '')
          ));

      if (!canRetryLighter) {
        throw firstErr;
      }

      onStageChange?.('Mengompres PDF lebih ringan & mencoba kirim ulang...');
      const lighterPdf = await preparePdfReportAttachment(report, null, nextCompression);
      tempBlobUrlsToRevoke.push(lighterPdf.blobUrl);
      if (lighterPdf.sizeBytes > 0 && lighterPdf.sizeBytes < workingAttachments[pdfIndex].sizeBytes) {
        workingAttachments[pdfIndex] = lighterPdf;
      }
      const retryBody = buildPayloadString(workingAttachments);
      onStageChange?.(
        `Mengirim ulang (${formatFileSize(retryBody.length)}) via ${effectiveSenderDisplay}...`
      );
      json = await postToSelectedBackend(retryBody);
    }

    if (!json || json.ok !== true || json.status !== 'SENT') {
      throw new Error(
        json?.error ||
          json?.message ||
          'Backend GAS tidak mengembalikan status SENT. Pastikan script VisitEmailSender.gs sudah di-deploy dengan izin Gmail.'
      );
    }

    const finalTotalBytes = workingAttachments.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
    const result: VisitEmailSendResult = {
      ok: true,
      status: 'SENT',
      trialMode: Boolean(json.trialMode ?? trialMode),
      deliveryEngine: json.deliveryEngine || 'GmailApp',
      sentFrom: String(json.sentFrom || effectiveSenderDisplay),
      to: Array.isArray(json.to) ? json.to : finalTo,
      cc: Array.isArray(json.cc) ? json.cc : finalCc,
      subject: String(json.subject || subject),
      attachmentCount: Number(json.attachmentCount ?? workingAttachments.length),
      attachmentNames: Array.isArray(json.attachmentNames)
        ? json.attachmentNames
        : workingAttachments.map((a) => a.fileName),
      totalAttachmentBytes: Number(json.totalAttachmentBytes ?? finalTotalBytes),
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

    // Update Cloudflare D1 & live Monitoring Spreadsheet hanya saat pengiriman produksi (bukan trial)
    if (!result.trialMode) {
      const emailedReport: VisitReportData = {
        ...report,
        status: 'SUBMITTED',
        pdfUrl: syncResult?.pdfUrl || report.pdfUrl,
        qscPdfUrl: syncResult?.qscPdfUrl || report.qscPdfUrl,
        spreadsheetUrl: syncResult?.caSpreadsheetUrl || report.spreadsheetUrl,
        emailSent: true,
        emailSentAt: result.sentAtIso,
        emailSentFrom: result.sentFrom,
        emailSentTo: result.to,
        updatedAtMs: Date.now(),
      };
      void pushVisitReportToCloud(emailedReport).catch(() => {});
      notifyMonitoringSheetVisitSubmit(emailedReport, syncResult || undefined, true);
    }

    return result;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(
        `Pengiriman melewati batas waktu (${payloadSizeLabel}). Coba ulangi atau periksa kestabilan upload jaringan.`
      );
    }
    throw err;
  } finally {
    tempBlobUrlsToRevoke.forEach((u) => {
      try {
        URL.revokeObjectURL(u);
      } catch {}
    });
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

/**
 * Menghasilkan kode Google Apps Script khusus siap salin (1 klik) untuk user pribadi
 * (Widia Astuti / Marisa Giselina) atau default regional.bestie@familymartindonesia.com
 */
export function getVisitEmailGasScriptSnippet(
  profile?: PersonalEmailSenderProfile | null
): string {
  if (!profile) {
    return VISIT_EMAIL_GAS_SCRIPT_SNIPPET;
  }

  return `/**
 * FMCU TEAMS — Personal Visit Report Auto-Email Sender (Google Apps Script)
 * Khusus User : ${profile.displayName}
 * Deploy sebagai Web App menggunakan akun Gmail pribadi ${profile.displayName} (@familymartindonesia.com)
 * Execute as: Me | Who has access: Anyone
 */
var PERSONAL_EMAIL_CONFIG = {
  OWNER_KEY: '${profile.key}',
  OWNER_NAME: '${profile.displayName}',
  DEFAULT_SENDER_NAME: '${profile.displayName}',
  AUTO_CC_REGIONAL: true,
  REGIONAL_ARCHIVE_CC: 'regional.bestie@familymartindonesia.com',
  FALLBACK_OWNER_EMAIL: '',
  MAX_TOTAL_ATTACHMENT_BYTES: 24 * 1024 * 1024
};

function getExecutingEmail_() {
  var email = '';
  try { email = Session.getEffectiveUser().getEmail() || ''; } catch (e) {}
  if (!email) {
    try { email = Session.getActiveUser().getEmail() || ''; } catch (e2) {}
  }
  return String(email || PERSONAL_EMAIL_CONFIG.FALLBACK_OWNER_EMAIL || '').trim();
}

function doGet() {
  var email = getExecutingEmail_();
  var quota = null;
  try { quota = MailApp.getRemainingDailyQuota(); } catch (e) {}
  return jsonOut_({
    ok: true,
    status: 'ONLINE',
    emailSenderReady: true,
    service: 'FMCU Visit Report - Email Sender',
    version: '2.0.0-personal',
    isPersonalSender: true,
    ownerKey: PERSONAL_EMAIL_CONFIG.OWNER_KEY,
    ownerName: PERSONAL_EMAIL_CONFIG.OWNER_NAME,
    accountExecuting: email || PERSONAL_EMAIL_CONFIG.OWNER_NAME,
    autoCcRegional: PERSONAL_EMAIL_CONFIG.AUTO_CC_REGIONAL ? PERSONAL_EMAIL_CONFIG.REGIONAL_ARCHIVE_CC : '',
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
    var executingEmail = getExecutingEmail_();
    var trialMode = payload.trialMode === true;
    var toList = trialMode
      ? [executingEmail || PERSONAL_EMAIL_CONFIG.REGIONAL_ARCHIVE_CC]
      : cleanEmails_(payload.to);
    var ccList = trialMode ? [] : cleanEmails_(payload.cc);

    if (!trialMode && PERSONAL_EMAIL_CONFIG.AUTO_CC_REGIONAL && payload.skipRegionalAutoCc !== true) {
      var regLower = PERSONAL_EMAIL_CONFIG.REGIONAL_ARCHIVE_CC.toLowerCase();
      var exists = toList.concat(ccList).some(function(x){ return x.toLowerCase() === regLower; });
      if (!exists && executingEmail.toLowerCase() !== regLower) {
        ccList.push(PERSONAL_EMAIL_CONFIG.REGIONAL_ARCHIVE_CC);
      }
    }
    if (executingEmail) {
      var selfLower = executingEmail.toLowerCase();
      ccList = ccList.filter(function(x){ return x.toLowerCase() !== selfLower; });
    }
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
      if (totalBytes > PERSONAL_EMAIL_CONFIG.MAX_TOTAL_ATTACHMENT_BYTES) {
        return jsonOut_({ ok: false, status: 'ATTACHMENT_TOO_LARGE', error: 'Total lampiran melebihi 24 MB.' });
      }
      blobs.push(Utilities.newBlob(bytes, a.mimeType || 'application/octet-stream', a.fileName || ('file_' + i)));
      names.push(a.fileName || ('file_' + i));
    }

    var senderName = String(payload.senderName || PERSONAL_EMAIL_CONFIG.DEFAULT_SENDER_NAME).trim();
    if (/^fmcu regional bestie$/i.test(senderName)) senderName = PERSONAL_EMAIL_CONFIG.DEFAULT_SENDER_NAME;
    var opts = { name: senderName };
    if (executingEmail || payload.replyTo) opts.replyTo = executingEmail || payload.replyTo;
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
        replyTo: opts.replyTo || undefined,
        attachments: opts.attachments || []
      });
    }

    var quota = null;
    try { quota = MailApp.getRemainingDailyQuota(); } catch (e) {}

    return jsonOut_({
      ok: true,
      status: 'SENT',
      trialMode: trialMode,
      isPersonalSender: true,
      ownerKey: PERSONAL_EMAIL_CONFIG.OWNER_KEY,
      ownerName: PERSONAL_EMAIL_CONFIG.OWNER_NAME,
      deliveryEngine: engine,
      sentFrom: executingEmail || PERSONAL_EMAIL_CONFIG.OWNER_NAME,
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
}
