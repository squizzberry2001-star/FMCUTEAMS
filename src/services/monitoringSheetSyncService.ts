import type { VisitReportData } from '../types/visitReport';
import type { ReportData as NsoReportData } from '../nso/lib/types';
import type { ScheduleAgenda } from '../types';
import { getTodayWibYmd } from './actualAttendanceService';

// ============================================================================
// REALTIME MONITORING SPREADSHEET WEBHOOK CLIENT (FULL CRUD: CREATE/EDIT/DELETE)
// Target Spreadsheet: Visit Store Bestie (1l27YUUQ5ZTFtYikIS6v14o-oIKqoywyAGEDJPOT6Ges)
// - Sends non-blocking instant updates (<1s) to MonitoringAutoSync.gs on:
//   CREATE, BATCH CREATE, EDIT, DELETE, EXCEL IMPORT, CHECK-IN/OUT,
//   VISIT DRAFT, VISIT SUBMIT, EMAIL SENT, KENDALA, RESCHEDULE & NSO EXPORT
// - Shared webhook URL persisted via Vercel Env + Firestore app_config/monitoring_sheet_v1
//   so Admin configures ONCE and ALL users on Mobile & Desktop sync immediately!
// ============================================================================

export const MONITORING_SPREADSHEET_ID = '1l27YUUQ5ZTFtYikIS6v14o-oIKqoywyAGEDJPOT6Ges';
export const MONITORING_SPREADSHEET_URL =
  'https://docs.google.com/spreadsheets/d/1l27YUUQ5ZTFtYikIS6v14o-oIKqoywyAGEDJPOT6Ges/edit?gid=1001#gid=1001';

const STORAGE_KEY = 'fmcu_monitoring_sheet_webhook_url';
const FIRESTORE_CONFIG_DOC_URL =
  'https://firestore.googleapis.com/v1/projects/nso-system/databases/(default)/documents/app_config/monitoring_sheet_v1';
const GAS_URL_REGEX = /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec(\?.*)?$/i;

const DEFAULT_WEBHOOK_URL =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_MONITORING_SHEET_WEBHOOK_URL) || '';

let cachedSharedWebhookUrl = '';
let sharedConfigLoadPromise: Promise<string> | null = null;
let lastSharedFetchAt = 0;

// Throttle map for visit_draft_updated (max 1 webhook per agenda every 15 seconds)
const lastDraftWebhookByAgenda = new Map<string, { atMs: number; sig: string }>();
const DRAFT_WEBHOOK_MIN_INTERVAL_MS = 15_000;

export interface MonitoringSheetStatus {
  ok: boolean;
  configured: boolean;
  online: boolean;
  webhookUrl: string;
  version?: string;
  supportsFullCrud?: boolean;
  spreadsheetName?: string;
  source?: string;
  message?: string;
}

export interface MonitoringSheetFullSyncResult {
  ok: boolean;
  summary?: {
    syncedAt?: string;
    visitCount?: number;
    nsoCount?: number;
    combinedCount?: number;
    drivePdfsFound?: number;
    gmailEmailsMatched?: number;
    usersCount?: number;
  };
  message?: string;
}

export function isValidMonitoringWebhookUrl(url: string): boolean {
  return GAS_URL_REGEX.test(String(url || '').trim());
}

export function getMonitoringSheetWebhookUrl(): string {
  if (typeof window !== 'undefined') {
    try {
      const override = localStorage.getItem(STORAGE_KEY);
      if (override && isValidMonitoringWebhookUrl(override)) {
        return override.trim();
      }
    } catch {
      // ignore storage access issues
    }
  }
  if (DEFAULT_WEBHOOK_URL && isValidMonitoringWebhookUrl(DEFAULT_WEBHOOK_URL)) {
    return String(DEFAULT_WEBHOOK_URL).trim();
  }
  if (cachedSharedWebhookUrl && isValidMonitoringWebhookUrl(cachedSharedWebhookUrl)) {
    return cachedSharedWebhookUrl;
  }
  return '';
}

export function setMonitoringSheetWebhookUrl(url: string): void {
  const clean = String(url || '').trim();
  cachedSharedWebhookUrl = isValidMonitoringWebhookUrl(clean) ? clean : '';
  if (typeof window === 'undefined') return;
  try {
    if (!clean) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, clean);
    }
  } catch {
    // ignore
  }
}

/**
 * Load shared webhook URL from Vercel /api/sheets/sync or Firestore app_config/monitoring_sheet_v1
 * so every user on every device automatically syncs realtime without per-device setup.
 */
export async function loadSharedMonitoringWebhookUrl(force = false): Promise<string> {
  const now = Date.now();
  // Always refresh from Firestore / server env at least once per session (and every 2 min)
  // so an updated GAS webhook URL propagates automatically instead of being stuck on stale localStorage!
  if (!force && lastSharedFetchAt > 0 && cachedSharedWebhookUrl && now - lastSharedFetchAt < 120_000) {
    return cachedSharedWebhookUrl;
  }
  if (!force && sharedConfigLoadPromise) {
    return sharedConfigLoadPromise;
  }

  sharedConfigLoadPromise = (async () => {
    // 1. Try Firestore shared config directly (~100ms, works on Vercel & local dev)
    try {
      const res = await fetch(`${FIRESTORE_CONFIG_DOC_URL}?t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (res.ok) {
        const doc = await res.json();
        const url = String(doc?.fields?.webhookUrl?.stringValue || '').trim();
        if (isValidMonitoringWebhookUrl(url)) {
          cachedSharedWebhookUrl = url;
          lastSharedFetchAt = Date.now();
          setMonitoringSheetWebhookUrl(url);
          return url;
        }
      }
    } catch {
      // ignore offline
    }

    // 2. Fallback: ask Vercel /api/sheets/sync (reads Vercel Env MONITORING_SHEET_WEBHOOK_URL)
    if (typeof window !== 'undefined') {
      try {
        const res = await fetch(`/api/sheets/sync?t=${Date.now()}`, {
          method: 'GET',
          cache: 'no-store',
        });
        if (res.ok) {
          const data = await res.json();
          const url = String(data?.webhookUrl || '').trim();
          if (isValidMonitoringWebhookUrl(url)) {
            cachedSharedWebhookUrl = url;
            lastSharedFetchAt = Date.now();
            setMonitoringSheetWebhookUrl(url);
            return url;
          }
        }
      } catch {
        // ignore offline
      }
    }

    lastSharedFetchAt = Date.now();
    return getMonitoringSheetWebhookUrl();
  })().finally(() => {
    sharedConfigLoadPromise = null;
  });

  return sharedConfigLoadPromise;
}

/**
 * Persist webhook URL globally to Firestore app_config/monitoring_sheet_v1 + localStorage
 * so ALL users (mobile & desktop) immediately sync CREATE/EDIT/DELETE realtime!
 */
export async function saveSharedMonitoringWebhookUrl(
  url: string,
  updatedBy = 'Admin FMCU'
): Promise<{ ok: boolean; sharedSaved: boolean; error?: string }> {
  const clean = String(url || '').trim();
  if (clean && !isValidMonitoringWebhookUrl(clean)) {
    return {
      ok: false,
      sharedSaved: false,
      error: 'Format URL tidak valid. Harus berupa Google Apps Script Web App (.../exec).',
    };
  }

  setMonitoringSheetWebhookUrl(clean);

  try {
    const res = await fetch(FIRESTORE_CONFIG_DOC_URL, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          webhookUrl: { stringValue: clean },
          spreadsheetId: { stringValue: MONITORING_SPREADSHEET_ID },
          updatedBy: { stringValue: String(updatedBy || 'Admin FMCU') },
          updatedAtIso: { stringValue: new Date().toISOString() },
        },
      }),
    });
    if (res.ok) {
      return { ok: true, sharedSaved: true };
    }
    return {
      ok: true,
      sharedSaved: false,
      error: `Tersimpan di browser ini, namun gagal sinkron global (HTTP ${res.status}).`,
    };
  } catch (err: any) {
    return {
      ok: true,
      sharedSaved: false,
      error: err?.message || 'Tersimpan lokal, gagal menyinkronkan ke server konfigurasi.',
    };
  }
}

/**
 * Live connectivity check to MonitoringAutoSync.gs (checks ONLINE + v2.0 Full CRUD capability)
 */
export async function checkMonitoringSheetStatus(
  overrideUrl?: string
): Promise<MonitoringSheetStatus> {
  const explicitOverride = String(overrideUrl || '').trim();
  if (explicitOverride && !isValidMonitoringWebhookUrl(explicitOverride)) {
    return {
      ok: false,
      configured: false,
      online: false,
      webhookUrl: explicitOverride,
      message: 'URL harus berupa Google Apps Script Web App berakhiran /exec.',
    };
  }

  // 1. Prefer server-side ping via /api/sheets/sync when checking server-configured connection (zero URL leak & zero CORS)
  if (!explicitOverride && typeof window !== 'undefined') {
    try {
      const apiRes = await fetch(`/api/sheets/sync?ping=1&t=${Date.now()}`, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { 'X-FMCU-Client': '1' },
        cache: 'no-store',
      });
      if (apiRes.ok) {
        const json = await apiRes.json();
        const events: string[] = Array.isArray(json?.supportedEvents) ? json.supportedEvents : [];
        const supportsFullCrud =
          events.includes('agenda_created') &&
          events.includes('agenda_updated') &&
          events.includes('agenda_deleted');
        if (json?.configured) {
          return {
            ok: Boolean(json?.online),
            configured: true,
            online: Boolean(json?.online),
            webhookUrl: getMonitoringSheetWebhookUrl(),
            version: json?.version || '1.0.0',
            supportsFullCrud,
            spreadsheetName: json?.spreadsheetName || 'Visit Store Bestie',
            source: json?.source || 'env',
            message: json?.message,
          };
        }
      }
    } catch {
      // fallback to direct browser GET below
    }
  }

  const targetUrl = explicitOverride || (await loadSharedMonitoringWebhookUrl(true));
  if (!targetUrl) {
    return {
      ok: false,
      configured: false,
      online: false,
      webhookUrl: '',
      message: 'URL Web App MonitoringAutoSync.gs belum dihubungkan.',
    };
  }
  if (!isValidMonitoringWebhookUrl(targetUrl)) {
    return {
      ok: false,
      configured: false,
      online: false,
      webhookUrl: targetUrl,
      message: 'URL harus berupa Google Apps Script Web App berakhiran /exec.',
    };
  }

  // 2. Fallback direct GET to GAS Web App
  try {
    const sep = targetUrl.includes('?') ? '&' : '?';
    const res = await fetch(`${targetUrl}${sep}action=status&t=${Date.now()}`, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow',
      cache: 'no-store',
    });
    if (!res.ok) {
      return {
        ok: false,
        configured: true,
        online: false,
        webhookUrl: targetUrl,
        message: `GAS merespons HTTP ${res.status}. Pastikan akses Web App = "Anyone".`,
      };
    }
    const json = await res.json();
    const online = Boolean(
      (json?.status === 'ONLINE' || json?.ok === true) &&
        /FMCU Monitoring/i.test(String(json?.service || ''))
    );
    const events: string[] = Array.isArray(json?.supportedEvents) ? json.supportedEvents : [];
    const supportsFullCrud =
      events.includes('agenda_created') &&
      events.includes('agenda_updated') &&
      events.includes('agenda_deleted');

    return {
      ok: online,
      configured: true,
      online,
      webhookUrl: targetUrl,
      version: json?.version || '1.0.0',
      supportsFullCrud,
      spreadsheetName: json?.spreadsheetName || 'Visit Store Bestie',
      message: online
        ? 'Koneksi Spreadsheet Monitoring Realtime aktif.'
        : 'Script GAS aktif, tetapi bukan modul MonitoringAutoSync.gs.',
    };
  } catch (err: any) {
    return {
      ok: false,
      configured: true,
      online: false,
      webhookUrl: targetUrl,
      message: err?.message || 'Gagal menghubungi endpoint Google Apps Script.',
    };
  }
}

/**
 * Trigger full reconciliation (D1 + Firestore + Drive + Gmail -> Visit Store Bestie) on demand!
 * Tries server proxy /api/sheets/sync FIRST when no overrideUrl is supplied so setups configured
 * solely via Vercel Env MONITORING_SHEET_WEBHOOK_URL work seamlessly.
 */
export async function triggerMonitoringSheetFullSync(
  overrideUrl?: string
): Promise<MonitoringSheetFullSyncResult> {
  const explicitOverride = String(overrideUrl || '').trim();
  const payload = { event: 'trigger_full_sync', sentAtIso: new Date().toISOString() };

  // 1. Prefer server proxy /api/sheets/sync when no explicit overrideUrl (uses Vercel Env + Firestore)
  if (!explicitOverride && typeof window !== 'undefined') {
    try {
      const res = await fetch(`/api/sheets/sync?t=${Date.now()}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-FMCU-Client': '1',
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (json?.ok) {
          return { ok: true, summary: json.result || json.summary, message: json.message };
        }
        if (json?.configured !== false) {
          return { ok: false, message: json?.message || 'Gagal menjalankan sync penuh.' };
        }
      }
    } catch {
      // fallback to direct GAS below
    }
  }

  const targetUrl = explicitOverride || (await loadSharedMonitoringWebhookUrl(true));
  if (!targetUrl || !isValidMonitoringWebhookUrl(targetUrl)) {
    return {
      ok: false,
      message: 'URL Web App MonitoringAutoSync.gs belum terhubung.',
    };
  }

  try {
    const sep = targetUrl.includes('?') ? '&' : '?';
    const res = await fetch(`${targetUrl}${sep}t=${Date.now()}`, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    const ok = Boolean(json && (json.status === 'SUCCESS' || json.ok === true));
    return {
      ok,
      summary: json?.summary || json?.result,
      message: json?.message || (ok ? 'Sync penuh berhasil.' : 'Sync penuh gagal.'),
    };
  } catch (err: any) {
    return {
      ok: false,
      message: err?.message || 'Gagal menghubungi GAS untuk sync penuh.',
    };
  }
}

async function sendWebhookOnce(
  payload: Record<string, any>,
  directUrl: string
): Promise<boolean> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 15_000) : null;

  try {
    // 1. Prefer server-side proxy /api/sheets/sync on Vercel (zero CORS, authoritative Vercel Env + Firestore!)
    //    NEVER send stale localStorage webhookUrl override to server proxy (prevents old client URL overriding server config)
    if (typeof window !== 'undefined') {
      try {
        const bodyStr = JSON.stringify(payload);
        const res = await fetch(`/api/sheets/sync?t=${Date.now()}`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-FMCU-Client': '1',
          },
          body: bodyStr,
          keepalive: bodyStr.length < 48_000,
          signal: controller ? controller.signal : undefined,
        });
        if (res.ok) {
          const json = await res.json().catch(() => null);
          if (json && json.ok === true) return true;
          if (json && json.configured === false && !directUrl) return false;
        }
      } catch {
        // Fallback to direct GAS call below if /api/sheets/sync isn't available (e.g. Vite local dev)
      }
    }

    // 2. Direct fallback to GAS Web App URL
    if (!directUrl) return false;
    const bodyStr = JSON.stringify(payload);
    const sep = directUrl.includes('?') ? '&' : '?';
    const res = await fetch(`${directUrl}${sep}t=${Date.now()}`, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: bodyStr,
      keepalive: bodyStr.length < 48_000,
      signal: controller ? controller.signal : undefined,
    });
    if (!res.ok) return false;
    const json = await res.json().catch(() => null);
    // Require valid JSON response (never treat GAS HTML error/login page as success!)
    return Boolean(json && (json.status === 'SUCCESS' || json.ok === true));
  } catch (err) {
    console.warn('[MonitoringSheetWebhook] Non-blocking sync warning:', err);
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function postMonitoringWebhook(payload: Record<string, any>): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  const directUrl = getMonitoringSheetWebhookUrl() || (await loadSharedMonitoringWebhookUrl(false));
  const ok = await sendWebhookOnce(payload, directUrl);
  if (ok) return true;

  // One automatic retry after 2.5s for transient mobile network hiccups
  if (directUrl) {
    await new Promise((r) => setTimeout(r, 2500));
    return await sendWebhookOnce(payload, directUrl);
  }
  return false;
}

function serializeAgendaForSheet(ag: ScheduleAgenda) {
  return {
    id: ag.id || '',
    category: ag.category || 'VISIT',
    date: ag.date || '',
    pic: ag.pic || '',
    storeCode: ag.storeCode || '',
    storeName: ag.storeName || '',
    location: ag.location || '',
    title: ag.title || '',
    completed: Boolean(ag.completed),
    actualIn: ag.actualIn || '',
    actualOut: ag.actualOut || '',
    kendala: ag.kendala || '',
    kendalaCategory: ag.kendalaCategory || '',
    kendalaReportedBy: ag.kendalaReportedBy || '',
    kendalaReportedAt: ag.kendalaReportedAt || '',
    rescheduleRequest: ag.rescheduleRequest || null,
  };
}

function isMonitoredCategory(cat?: string): boolean {
  const c = String(cat || '').toUpperCase();
  return c === 'VISIT' || c === 'NSO';
}

/**
 * CREATE 1 agenda (Admin / User buat jadwal Visit atau NSO baru) -> realtime <1 detik!
 */
export function notifyMonitoringSheetAgendaCreated(agenda: ScheduleAgenda): void {
  if (!agenda || !isMonitoredCategory(agenda.category)) return;
  void postMonitoringWebhook({
    event: 'agenda_created',
    agenda: serializeAgendaForSheet(agenda),
    sentAtIso: new Date().toISOString(),
  });
}

/**
 * CREATE multi-store / multi-day batch agendas -> 1 panggilan realtime!
 */
export function notifyMonitoringSheetAgendasBatchCreated(agendas: ScheduleAgenda[]): void {
  if (!Array.isArray(agendas) || agendas.length === 0) return;
  const relevant = agendas.filter((a) => a && isMonitoredCategory(a.category));
  if (relevant.length === 0) return;
  void postMonitoringWebhook({
    event: 'agendas_batch_created',
    agendas: relevant.map(serializeAgendaForSheet),
    sentAtIso: new Date().toISOString(),
  });
}

/**
 * EDIT agenda (ubah tanggal, PIC, toko, kategori, status selesai, IN/OUT, kendala, reschedule) -> realtime <1 detik!
 */
export function notifyMonitoringSheetAgendaUpdated(
  updated: ScheduleAgenda,
  previousAgenda?: ScheduleAgenda | null
): void {
  if (!updated) return;
  const wasMonitored = Boolean(previousAgenda && isMonitoredCategory(previousAgenda.category));
  const nowMonitored = isMonitoredCategory(updated.category);
  if (!wasMonitored && !nowMonitored) return;

  void postMonitoringWebhook({
    event: 'agenda_updated',
    agenda: serializeAgendaForSheet(updated),
    previousAgenda: previousAgenda ? serializeAgendaForSheet(previousAgenda) : null,
    sentAtIso: new Date().toISOString(),
  });
}

/**
 * DELETE agenda (hapus jadwal Visit / NSO) -> langsung hapus baris dari Spreadsheet & rapikan nomor!
 */
export function notifyMonitoringSheetAgendaDeleted(deletedAgenda: ScheduleAgenda | null | undefined): void {
  if (!deletedAgenda || !isMonitoredCategory(deletedAgenda.category)) return;
  void postMonitoringWebhook({
    event: 'agenda_deleted',
    agenda: serializeAgendaForSheet(deletedAgenda),
    sentAtIso: new Date().toISOString(),
  });
}

/**
 * EXCEL IMPORT / BULK SYNC -> kirim delta (atau full reconcile otomatis bila impor besar)!
 */
export function notifyMonitoringSheetSchedulesSynced(
  addedAgendas: ScheduleAgenda[],
  removedAgendas: ScheduleAgenda[] = []
): void {
  const relevantAdded = (addedAgendas || []).filter((a) => a && isMonitoredCategory(a.category));
  const relevantRemoved = (removedAgendas || []).filter((a) => a && isMonitoredCategory(a.category));
  if (relevantAdded.length === 0 && relevantRemoved.length === 0) return;

  // Jika impor Excel besar (>35 baris Visit/NSO), langsung minta GAS rekonsiliasi penuh dari D1
  if (relevantAdded.length + relevantRemoved.length > 35) {
    void postMonitoringWebhook({
      event: 'trigger_full_sync',
      reason: 'excel_import_bulk',
      sentAtIso: new Date().toISOString(),
    });
    return;
  }

  void postMonitoringWebhook({
    event: 'schedules_synced',
    addedAgendas: relevantAdded.map(serializeAgendaForSheet),
    removedAgendas: relevantRemoved.map(serializeAgendaForSheet),
    sentAtIso: new Date().toISOString(),
  });
}

// Trailing timer map so the final edit inside a 15-second burst still flushes to Monitoring Sheet
const draftTrailingTimerByAgenda = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * UPDATE DRAFT Form Visit (observasi / foto / waktu di Form Visit) — throttled 15s per agenda
 * with trailing flush so the last edit inside a burst is never silently dropped!
 */
export function notifyMonitoringSheetVisitDraft(report: VisitReportData): void {
  if (!report || !report.agendaId) return;
  const obsCount = Array.isArray(report.observations) ? report.observations.length : 0;
  const photoCount = Array.isArray(report.evidencePhotos) ? report.evidencePhotos.length : 0;
  if (obsCount === 0 && photoCount === 0 && !report.actualIn && !report.actualOut) return;

  const key = String(report.agendaId);
  const sig = `${report.status || 'DRAFT'}|${obsCount}|${photoCount}|${report.actualIn || ''}|${report.actualOut || ''}|${report.storeCode || ''}|${report.storeName || ''}`;
  const now = Date.now();
  const prev = lastDraftWebhookByAgenda.get(key);
  if (prev && prev.sig === sig) {
    return;
  }

  const dispatchDraft = (rep: VisitReportData, draftSig: string) => {
    lastDraftWebhookByAgenda.set(key, { atMs: Date.now(), sig: draftSig });
    void postMonitoringWebhook({
      event: 'visit_draft_updated',
      agendaId: rep.agendaId || '',
      visitDate: rep.visitDate || getTodayWibYmd(),
      visitorName: rep.visitorName || '',
      storeCode: rep.storeCode || '',
      storeName: rep.storeName || '',
      actualIn: rep.actualIn || '',
      actualOut: rep.actualOut || '',
      obsCount: Array.isArray(rep.observations) ? rep.observations.length : 0,
      photoCount: Array.isArray(rep.evidencePhotos) ? rep.evidencePhotos.length : 0,
      status: rep.status || 'DRAFT',
      sentAtIso: new Date().toISOString(),
    });
  };

  if (prev && now - prev.atMs < DRAFT_WEBHOOK_MIN_INTERVAL_MS) {
    const existingTimer = draftTrailingTimerByAgenda.get(key);
    if (existingTimer) clearTimeout(existingTimer);
    const delayMs = Math.max(500, DRAFT_WEBHOOK_MIN_INTERVAL_MS - (now - prev.atMs));
    const snapshot = { ...report };
    draftTrailingTimerByAgenda.set(
      key,
      setTimeout(() => {
        draftTrailingTimerByAgenda.delete(key);
        const curPrev = lastDraftWebhookByAgenda.get(key);
        if (!curPrev || curPrev.sig !== sig) {
          dispatchDraft(snapshot, sig);
        }
      }, delayMs)
    );
    return;
  }

  const existingTimer = draftTrailingTimerByAgenda.get(key);
  if (existingTimer) {
    clearTimeout(existingTimer);
    draftTrailingTimerByAgenda.delete(key);
  }
  dispatchDraft(report, sig);
}

/**
 * Fire-and-forget notification when a user reports/updates/clears a Kendala
 * or submits/approves/rejects a Reschedule request on an agenda.
 * Updates Column "Keterangan" in the Monitoring Spreadsheet immediately.
 */
export function notifyMonitoringSheetAgendaNote(
  agenda: ScheduleAgenda,
  options?: { previousDate?: string; eventType?: 'visit_kendala' | 'visit_reschedule' }
): void {
  if (!agenda) return;
  const payload = {
    event: options?.eventType || 'visit_kendala',
    agendaId: agenda.id || '',
    category: agenda.category || 'VISIT',
    visitDate: agenda.date || getTodayWibYmd(),
    previousDate: options?.previousDate || '',
    visitorName: agenda.pic || '',
    storeCode: agenda.storeCode || '',
    storeName: agenda.storeName || agenda.location || agenda.title || '',
    title: agenda.title || '',
    kendala: agenda.kendala || '',
    kendalaCategory: agenda.kendalaCategory || '',
    kendalaReportedBy: agenda.kendalaReportedBy || '',
    kendalaReportedAt: agenda.kendalaReportedAt || '',
    rescheduleRequest: agenda.rescheduleRequest || null,
    sentAtIso: new Date().toISOString(),
  };
  void postMonitoringWebhook(payload);
}

/**
 * Fire-and-forget notification when Actual IN or Actual OUT is recorded/edited on a Visit agenda.
 */
export function notifyMonitoringSheetAttendance(agenda: ScheduleAgenda): void {
  if (!agenda || agenda.category !== 'VISIT') return;
  if (!agenda.actualIn && !agenda.actualOut) return;
  const payload = {
    event: 'visit_attendance',
    agendaId: agenda.id || '',
    visitDate: agenda.date || getTodayWibYmd(),
    visitorName: agenda.pic || '',
    storeCode: agenda.storeCode || '',
    storeName: agenda.storeName || agenda.location || agenda.title || '',
    actualIn: agenda.actualIn || '',
    actualOut: agenda.actualOut || '',
    sentAtIso: new Date().toISOString(),
  };
  void postMonitoringWebhook(payload);
}

/**
 * Fire-and-forget notification when a Visit Report is submitted or synced to Google Drive.
 * Never throws or blocks user submission.
 */
export function notifyMonitoringSheetVisitSubmit(
  report: VisitReportData,
  syncRes?: { pdfUrl?: string; qscPdfUrl?: string; caSpreadsheetUrl?: string },
  emailSent = false
): void {
  if (!report) return;
  const payload = {
    event: 'visit_submitted',
    agendaId: report.agendaId || '',
    visitDate: report.visitDate || getTodayWibYmd(),
    visitorName: report.visitorName || '',
    storeCode: report.storeCode || '',
    storeName: report.storeName || '',
    actualIn: report.actualIn || '',
    actualOut: report.actualOut || '',
    obsCount: Array.isArray(report.observations) ? report.observations.length : 0,
    photoCount: Array.isArray(report.evidencePhotos) ? report.evidencePhotos.length : 0,
    status: 'SUBMITTED',
    pdfUrl: syncRes?.pdfUrl || report.pdfUrl || '',
    qscPdfUrl: syncRes?.qscPdfUrl || report.qscPdfUrl || '',
    caSpreadsheetUrl: syncRes?.caSpreadsheetUrl || report.spreadsheetUrl || '',
    emailSent: Boolean(emailSent),
    sentAtIso: new Date().toISOString(),
  };
  void postMonitoringWebhook(payload);
}

/**
 * Fire-and-forget notification when a Facilitator exports an NSO PDF report.
 * Never throws or blocks PDF download.
 */
export function notifyMonitoringSheetNsoExport(report: NsoReportData, pdfUrl = ''): void {
  if (!report) return;
  const facilitatorList = [report.general?.facilitator, report.general?.facilitator2]
    .map((x) => String(x || '').trim())
    .filter(Boolean)
    .join(', ');

  const payload = {
    event: 'nso_exported',
    reportId: report.id || '',
    date: report.general?.date || String(report.updatedAt || '').slice(0, 10) || getTodayWibYmd(),
    storeCode: report.general?.storeCode || report.storeKey || '',
    storeName: report.storeName || '',
    facilitator: facilitatorList,
    crewsCount: Array.isArray(report.crews) ? report.crews.length : 0,
    groupsCount: Array.isArray(report.speedGroups) ? report.speedGroups.length : 0,
    regionalManager: report.general?.regionalManager || '',
    areaManager: report.general?.areaManager || '',
    pdfUrl,
    sentAtIso: new Date().toISOString(),
  };
  void postMonitoringWebhook(payload);
}
