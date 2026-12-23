import type { VisitReportData } from '../types/visitReport';
import type { ReportData as NsoReportData } from '../nso/lib/types';
import type { ScheduleAgenda } from '../types';

// ============================================================================
// REALTIME MONITORING SPREADSHEET WEBHOOK CLIENT
// Sends non-blocking instant updates to Google Apps Script (MonitoringAutoSync.gs)
// whenever a Bestie submits/syncs a Visit report or exports an NSO PDF report.
// ============================================================================

const STORAGE_KEY = 'fmcu_monitoring_sheet_webhook_url';

// Default webhook URL — set via Vite env VITE_MONITORING_SHEET_WEBHOOK_URL (Vercel)
// or set once after deploying scripts/google-apps-script/MonitoringAutoSync.gs as Web App.
const DEFAULT_WEBHOOK_URL =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_MONITORING_SHEET_WEBHOOK_URL) || '';

export function getMonitoringSheetWebhookUrl(): string {
  if (typeof window !== 'undefined') {
    try {
      const override = localStorage.getItem(STORAGE_KEY);
      if (override && /^https:\/\/script\.google\.com\/macros\/s\//.test(override.trim())) {
        return override.trim();
      }
    } catch {
      // ignore storage access issues
    }
  }
  return String(DEFAULT_WEBHOOK_URL || '').trim();
}

export function setMonitoringSheetWebhookUrl(url: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = String(url || '').trim();
    if (!clean) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, clean);
    }
  } catch {
    // ignore
  }
}

async function postMonitoringWebhook(payload: Record<string, any>): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  const directUrl = getMonitoringSheetWebhookUrl();
  const targetUrl = directUrl || (typeof window !== 'undefined' ? '/api/sheets/sync' : '');
  if (!targetUrl) return false;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 12_000) : null;
  try {
    const bodyStr = JSON.stringify(payload);
    const res = await fetch(`${targetUrl}${targetUrl.includes('?') ? '&' : '?'}t=${Date.now()}`, {
      method: 'POST',
      headers: { 'Content-Type': directUrl ? 'text/plain;charset=utf-8' : 'application/json' },
      body: bodyStr,
      keepalive: bodyStr.length < 48_000,
      signal: controller ? controller.signal : undefined,
    });
    return res.ok;
  } catch (err) {
    console.warn('[MonitoringSheetWebhook] Non-blocking sync warning:', err);
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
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
    visitDate: agenda.date || new Date().toISOString().slice(0, 10),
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
    visitDate: agenda.date || new Date().toISOString().slice(0, 10),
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
    visitDate: report.visitDate || new Date().toISOString().slice(0, 10),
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
    date: report.general?.date || String(report.updatedAt || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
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
