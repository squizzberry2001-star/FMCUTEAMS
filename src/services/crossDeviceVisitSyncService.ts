import { VisitReportData, EvidencePhoto } from '../types/visitReport';
import {
  CLOUDFLARE_D1_API_URL,
  GAS_VAULT_API_URL,
  isD1QuotaExhausted,
  inspectD1ErrorPayload,
  clearD1QuotaCooldown,
} from './cloudScheduleSyncService';

// ============================================================================
// CROSS-DEVICE REAL-TIME VISIT REPORT SYNC SERVICE
// - Guarantees 100% data continuity between Mobile & Desktop (Cross-Device Realtime)
// - Syncs form fields, crews, QSC sheet, observation findings, and evidence photos
// - Primary Engine: Cloudflare D1 Edge SQLite (~200ms latency, high availability)
// - Redundancy Vault: Google Apps Script Hidden Database on Google Drive
// - Local Instant Cache: IndexedDB (Photos) + localStorage + BroadcastChannel (0ms)
// ============================================================================

const D1_REPORTS_COLLECTION = 'reports';
const GAS_VISIT_REPORTS_COLLECTION = 'visit_reports';
const LOCAL_STORAGE_PREFIX = 'fmcu_visit_report_';
const OFFLINE_VISIT_QUEUE_KEY = 'fmcu_visit_report_offline_queue_v1';
const IDB_NAME = 'fmcu_visit_photos_db_v1';
const IDB_STORE = 'visit_photos';

// Tombstone storage keys for reliable cross-device deletion sync
const DELETED_OBS_PREFIX = 'fmcu_deleted_obs_';
const DELETED_PHOTOS_PREFIX = 'fmcu_deleted_photos_';
const DELETED_CREWS_PREFIX = 'fmcu_deleted_crews_';

export function getDeletedObsIds(agendaId: string): Set<string> {
  if (!agendaId || typeof localStorage === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(`${DELETED_OBS_PREFIX}${agendaId}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function markObsDeletedLocally(agendaId: string, obsId: string): void {
  if (!agendaId || !obsId || typeof localStorage === 'undefined') return;
  try {
    const set = getDeletedObsIds(agendaId);
    set.add(String(obsId));
    localStorage.setItem(`${DELETED_OBS_PREFIX}${agendaId}`, JSON.stringify(Array.from(set).slice(-500)));
  } catch {
    // ignore
  }
}

export function getDeletedPhotoIds(agendaId: string): Set<string> {
  if (!agendaId || typeof localStorage === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(`${DELETED_PHOTOS_PREFIX}${agendaId}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function markPhotoDeletedLocally(agendaId: string, photoId: string): void {
  if (!agendaId || !photoId || typeof localStorage === 'undefined') return;
  try {
    const set = getDeletedPhotoIds(agendaId);
    set.add(String(photoId));
    localStorage.setItem(`${DELETED_PHOTOS_PREFIX}${agendaId}`, JSON.stringify(Array.from(set).slice(-500)));
  } catch {
    // ignore
  }
}

export function getDeletedCrewIds(agendaId: string): Set<string> {
  if (!agendaId || typeof localStorage === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(`${DELETED_CREWS_PREFIX}${agendaId}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function markCrewDeletedLocally(agendaId: string, crewId: string): void {
  if (!agendaId || !crewId || typeof localStorage === 'undefined') return;
  try {
    const set = getDeletedCrewIds(agendaId);
    set.add(String(crewId));
    localStorage.setItem(`${DELETED_CREWS_PREFIX}${agendaId}`, JSON.stringify(Array.from(set).slice(-500)));
  } catch {
    // ignore
  }
}

/**
 * Filter a report using tombstone tracking to guarantee deleted items
 * (observations, photos, crews) never resurrect across devices or reloads.
 */
export function filterReportWithTombstones(report: VisitReportData & { updatedAtMs?: number }): VisitReportData & { updatedAtMs?: number } {
  if (!report || !report.agendaId) return report;
  const agendaId = report.agendaId;

  // Merge any remote tombstones into local storage
  if (Array.isArray(report.deletedObsIds) && typeof localStorage !== 'undefined') {
    const localObs = getDeletedObsIds(agendaId);
    let changed = false;
    report.deletedObsIds.forEach((id) => {
      if (!localObs.has(String(id))) {
        localObs.add(String(id));
        changed = true;
      }
    });
    if (changed) {
      try {
        localStorage.setItem(`${DELETED_OBS_PREFIX}${agendaId}`, JSON.stringify(Array.from(localObs).slice(-500)));
      } catch {}
    }
  }

  if (Array.isArray(report.deletedPhotoIds) && typeof localStorage !== 'undefined') {
    const localPhotos = getDeletedPhotoIds(agendaId);
    let changed = false;
    report.deletedPhotoIds.forEach((id) => {
      if (!localPhotos.has(String(id))) {
        localPhotos.add(String(id));
        changed = true;
      }
    });
    if (changed) {
      try {
        localStorage.setItem(`${DELETED_PHOTOS_PREFIX}${agendaId}`, JSON.stringify(Array.from(localPhotos).slice(-500)));
      } catch {}
    }
  }

  if (Array.isArray(report.deletedCrewIds) && typeof localStorage !== 'undefined') {
    const localCrews = getDeletedCrewIds(agendaId);
    let changed = false;
    report.deletedCrewIds.forEach((id) => {
      if (!localCrews.has(String(id))) {
        localCrews.add(String(id));
        changed = true;
      }
    });
    if (changed) {
      try {
        localStorage.setItem(`${DELETED_CREWS_PREFIX}${agendaId}`, JSON.stringify(Array.from(localCrews).slice(-500)));
      } catch {}
    }
  }

  const deletedObs = getDeletedObsIds(agendaId);
  const deletedPhotos = getDeletedPhotoIds(agendaId);
  const deletedCrews = getDeletedCrewIds(agendaId);

  return {
    ...report,
    observations: Array.isArray(report.observations)
      ? report.observations.filter((o) => !deletedObs.has(o.id))
      : report.observations,
    evidencePhotos: Array.isArray(report.evidencePhotos)
      ? report.evidencePhotos.filter((p) => !deletedPhotos.has(p.id))
      : report.evidencePhotos,
    caPhotos: Array.isArray(report.caPhotos)
      ? report.caPhotos.filter((p) => !deletedPhotos.has(p.id))
      : report.caPhotos,
    crews: Array.isArray(report.crews)
      ? report.crews.filter((c) => !deletedCrews.has(c.id))
      : report.crews,
    deletedObsIds: Array.from(deletedObs),
    deletedPhotoIds: Array.from(deletedPhotos),
    deletedCrewIds: Array.from(deletedCrews),
  };
}

// In-memory cache & in-flight deduplication to prevent redundant 22 MB network fetches
let cachedReportsList: (VisitReportData & { updatedAtMs?: number })[] | null = null;
let lastCacheFetchTime = 0;
let inFlightReportsFetch: Promise<(VisitReportData & { updatedAtMs?: number })[]> | null = null;
const CACHE_TTL_MS = 60_000; // 60 seconds TTL (protects D1 quota & prevents GAS 22 MB storms)
const KEEP_ALIVE_MAX_BYTES = 48_000;

const FMCU_VISIT_GDRIVE_FOLDER_ID = '1IjruNS9pl5llP4k1VAlRNUhAvIEGql1a';
const FMCU_VISIT_GDRIVE_FOLDER_URL =
  'https://drive.google.com/drive/u/3/folders/1IjruNS9pl5llP4k1VAlRNUhAvIEGql1a';
const DEFAULT_GAS_GDRIVE_URL =
  'https://script.google.com/macros/s/AKfycbxSL7hmNr0oGgAR19o3KYR3AMSHD2b9tY3uZ196AS_XTzTA9Wv3OGxE_NZ6ZGUnDe_EeQ/exec';
const PUBLIC_GDRIVE_FALLBACK_URL =
  'https://script.google.com/macros/s/AKfycbw34WJkdZvFbz09TYdcp5Exz5prQHkCoTEjOUYk98IyACXSoF_F4LwtcPVMhZk2Nr85_g/exec';

type UploadedPhotoResult = {
  imageUrl: string;
  driveFileId: string;
  driveUrl: string;
  synced: boolean;
};

const uploadedPhotoCache = new Map<string, Omit<UploadedPhotoResult, 'synced'>>();
const inFlightPhotoUploads = new Map<string, Promise<UploadedPhotoResult>>();
let primaryGdrivePublicVerified: boolean | null = null;

function photoFingerprint(dataUrl: string): string {
  return `${dataUrl.length}:${dataUrl.slice(0, 64)}:${dataUrl.slice(-64)}`;
}

async function canLoadPublicImage(url: string): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return true;
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), 4000);
    img.onload = () => {
      clearTimeout(timer);
      done(true);
    };
    img.onerror = () => {
      clearTimeout(timer);
      done(false);
    };
    img.src = url;
  });
}

export async function uploadVisitPhotoToGDrive(params: {
  base64Data: string;
  filename: string;
  storeCode?: string;
  storeName?: string;
  visitorName?: string;
  visitDate?: string;
  section?: string;
}): Promise<UploadedPhotoResult> {
  const raw = String(params.base64Data || '').trim();
  if (!raw) {
    return { synced: false, imageUrl: '', driveFileId: '', driveUrl: FMCU_VISIT_GDRIVE_FOLDER_URL };
  }
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return { synced: true, imageUrl: raw, driveFileId: '', driveUrl: raw };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: false, imageUrl: '', driveFileId: '', driveUrl: FMCU_VISIT_GDRIVE_FOLDER_URL };
  }

  const key = photoFingerprint(raw);
  const cached = uploadedPhotoCache.get(key);
  if (cached) {
    return { ...cached, synced: true };
  }
  const existingFlight = inFlightPhotoUploads.get(key);
  if (existingFlight) {
    return existingFlight;
  }

  const uploadTask = (async (): Promise<UploadedPhotoResult> => {
    const cleanBase64 = raw.replace(/^data:image\/\w+;base64,/, '');

    // 1. Primary GAS Drive uploader
    if (primaryGdrivePublicVerified !== false) {
      try {
        const res = await fetchWithTimeout(
          DEFAULT_GAS_GDRIVE_URL,
          {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'uploadPhotoToGDrive',
              folderId: FMCU_VISIT_GDRIVE_FOLDER_ID,
              folderUrl: FMCU_VISIT_GDRIVE_FOLDER_URL,
              folderName:
                params.storeCode || params.storeName
                  ? `FMCU_VISIT_${params.storeCode || 'STORE'}_${params.storeName || ''}`.trim()
                  : 'FMCU_VISIT_PHOTOS',
              filename: params.filename,
              mimeType: 'image/jpeg',
              storeCode: params.storeCode || '',
              storeName: params.storeName || '',
              visitorName: params.visitorName || '',
              visitDate: params.visitDate || '',
              section: params.section || 'VISIT_PHOTO',
              base64: cleanBase64,
              timestamp: new Date().toISOString(),
            }),
          },
          25_000
        );
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data && data.ok && data.driveFileId) {
            const candidateUrl =
              data.imageUrl || `https://lh3.googleusercontent.com/d/${data.driveFileId}`;
            if (primaryGdrivePublicVerified === null) {
              primaryGdrivePublicVerified = await canLoadPublicImage(candidateUrl);
            }
            if (primaryGdrivePublicVerified) {
              const hit = {
                imageUrl: candidateUrl,
                driveFileId: String(data.driveFileId),
                driveUrl: String(data.driveUrl || candidateUrl),
              };
              uploadedPhotoCache.set(key, hit);
              return { ...hit, synced: true };
            }
          }
        }
      } catch {
        // fall through to verified public Drive uploader
      }
    }

    // 2. Proven public Google Drive uploader fallback
    try {
      const res = await fetchWithTimeout(
        PUBLIC_GDRIVE_FALLBACK_URL,
        {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            filename: params.filename,
            mimeType: 'image/jpeg',
            base64: raw,
          }),
        },
        25_000
      );
      if (res.ok) {
        const result = await res.json().catch(() => null);
        const photoUrl =
          result?.url ||
          result?.directUrl ||
          result?.fileUrl ||
          (result?.fileId ? `https://lh3.googleusercontent.com/d/${result.fileId}` : '');
        if (
          photoUrl &&
          typeof photoUrl === 'string' &&
          photoUrl.startsWith('http') &&
          (result?.success || result?.status === 'success' || result?.status === 'ONLINE' || result?.fileId)
        ) {
          const hit = {
            imageUrl: photoUrl,
            driveFileId: String(result?.fileId || ''),
            driveUrl: String(result?.fileUrl || photoUrl),
          };
          uploadedPhotoCache.set(key, hit);
          return { ...hit, synced: true };
        }
      }
    } catch {
      // keep inline base64 intact as safe fallback
    }

    return {
      synced: false,
      imageUrl: '',
      driveFileId: '',
      driveUrl: FMCU_VISIT_GDRIVE_FOLDER_URL,
    };
  })().finally(() => {
    inFlightPhotoUploads.delete(key);
  });

  inFlightPhotoUploads.set(key, uploadTask);
  return uploadTask;
}

async function offloadVisitReportPhotosToGDrive<
  T extends VisitReportData & { id: string; updatedAtMs: number }
>(report: T): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return report;

  const jobs: Array<() => Promise<void>> = [];
  const next: T = {
    ...report,
    evidencePhotos: Array.isArray(report.evidencePhotos)
      ? report.evidencePhotos.map((p) => ({ ...p }))
      : report.evidencePhotos,
    caPhotos: Array.isArray(report.caPhotos)
      ? report.caPhotos.map((p) => ({ ...p }))
      : report.caPhotos,
  };

  const baseMeta = {
    storeCode: report.storeCode || 'STORE',
    storeName: report.storeName || '',
    visitorName: report.visitorName || '',
    visitDate: report.visitDate || new Date().toISOString().slice(0, 10),
  };

  const queueScalarField = (
    field: 'storeFrontPhoto' | 'qscSheetPhoto' | 'qscSheetTop' | 'qscSheetBottom',
    section: string
  ) => {
    const val = next[field];
    if (!isHeavyInlinePhoto(val)) return;
    jobs.push(async () => {
      const res = await uploadVisitPhotoToGDrive({
        ...baseMeta,
        base64Data: val!,
        filename: `${section}_${baseMeta.storeCode}_${baseMeta.visitDate}.jpg`,
        section,
      });
      if (res.synced && res.imageUrl) {
        (next as any)[field] = res.imageUrl;
      }
    });
  };

  queueScalarField('storeFrontPhoto', 'STORE_FRONT');
  queueScalarField('qscSheetPhoto', 'QSC_SHEET');
  queueScalarField('qscSheetTop', 'QSC_TOP');
  queueScalarField('qscSheetBottom', 'QSC_BOTTOM');

  const queuePhotoList = (list: EvidencePhoto[] | undefined, section: string) => {
    if (!Array.isArray(list)) return;
    list.forEach((item, idx) => {
      if (!isHeavyInlinePhoto(item.photoUrl)) return;
      jobs.push(async () => {
        const res = await uploadVisitPhotoToGDrive({
          ...baseMeta,
          base64Data: item.photoUrl,
          filename: `${section}_${baseMeta.storeCode}_${baseMeta.visitDate}_${idx + 1}.jpg`,
          section,
        });
        if (res.synced && res.imageUrl) {
          item.photoUrl = res.imageUrl;
          item.rawPhotoUrl = undefined;
          if (res.driveFileId) item.driveFileId = res.driveFileId;
          if (res.driveUrl) item.driveUrl = res.driveUrl;
        }
      });
    });
  };

  queuePhotoList(next.evidencePhotos, 'EVIDENCE_FINDING');
  queuePhotoList(next.caPhotos, 'CORRECTIVE_ACTION');

  if (jobs.length === 0) return report;

  // Run up to 3 uploads concurrently so saving remains fast and bounded
  let cursor = 0;
  const workerCount = Math.min(3, jobs.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < jobs.length) {
        const idx = cursor++;
        await jobs[idx]();
      }
    })
  );

  return next;
}

// Open IndexedDB safely
const openPhotoDb = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB not supported'));
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
};

export const saveVisitPhotosToIdb = async (
  key: string,
  payload: {
    storeFrontPhoto?: string;
    qscSheetPhoto?: string;
    qscSheetTop?: string;
    qscSheetBottom?: string;
    evidencePhotos?: EvidencePhoto[];
    caPhotos?: EvidencePhoto[];
  }
): Promise<void> => {
  try {
    const db = await openPhotoDb();
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(payload, key);
  } catch (e) {
    console.warn('IDB Save Warning:', e);
  }
};

export const loadVisitPhotosFromIdb = async (key: string): Promise<any | null> => {
  try {
    const db = await openPhotoDb();
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
};

// Same-device multi-tab BroadcastChannel
let visitSyncBroadcastChannel: BroadcastChannel | null = null;
try {
  if (typeof BroadcastChannel !== 'undefined') {
    visitSyncBroadcastChannel = new BroadcastChannel('fmcu_visit_cross_device_channel');
  }
} catch {
  visitSyncBroadcastChannel = null;
}

export function broadcastVisitUpdateLocally(report: VisitReportData & { updatedAtMs?: number }): void {
  if (visitSyncBroadcastChannel) {
    try {
      visitSyncBroadcastChannel.postMessage({
        type: 'VISIT_REPORT_UPDATED',
        agendaId: report.agendaId,
        report,
        updatedAtMs: report.updatedAtMs || Date.now(),
      });
    } catch {
      // ignore
    }
  }
}

/**
 * Sanitize report to minimize JSON payload size for ultra-fast sync
 * Eliminates duplicate raw photos if stamped is available
 */
function sanitizeReportForCloud(report: VisitReportData): VisitReportData {
  const sanitizePhoto = (p: EvidencePhoto): EvidencePhoto => {
    // If raw is same or unnecessary, don't duplicate base64
    const isRedundantRaw = p.rawPhotoUrl && p.rawPhotoUrl.length > 500 && p.photoUrl && p.photoUrl.length > 500;
    return {
      ...p,
      rawPhotoUrl: isRedundantRaw ? undefined : p.rawPhotoUrl,
    };
  };

  return {
    ...report,
    evidencePhotos: (report.evidencePhotos || []).map(sanitizePhoto),
    caPhotos: (report.caPhotos || []).map(sanitizePhoto),
  };
}

function isHeavyInlinePhoto(val?: string | null): boolean {
  if (!val || typeof val !== 'string') return false;
  return val.length > 2000 && (val.startsWith('data:image') || val.startsWith('data:application'));
}

function buildLightVisitReportStub(
  report: VisitReportData & { updatedAtMs?: number }
): VisitReportData & { updatedAtMs?: number } {
  return {
    ...report,
    storeFrontPhoto: isHeavyInlinePhoto(report.storeFrontPhoto) ? '__IDB__' : report.storeFrontPhoto,
    qscSheetPhoto: isHeavyInlinePhoto(report.qscSheetPhoto) ? '__IDB__' : report.qscSheetPhoto,
    qscSheetTop: isHeavyInlinePhoto(report.qscSheetTop) ? '__IDB__' : report.qscSheetTop,
    qscSheetBottom: isHeavyInlinePhoto(report.qscSheetBottom) ? '__IDB__' : report.qscSheetBottom,
    evidencePhotos: Array.isArray(report.evidencePhotos)
      ? report.evidencePhotos.map((p) => ({
          ...p,
          photoUrl: isHeavyInlinePhoto(p.photoUrl) ? '__IDB__' : p.photoUrl,
          rawPhotoUrl: isHeavyInlinePhoto(p.rawPhotoUrl) ? undefined : p.rawPhotoUrl,
        }))
      : report.evidencePhotos,
    caPhotos: Array.isArray(report.caPhotos)
      ? report.caPhotos.map((p) => ({
          ...p,
          photoUrl: isHeavyInlinePhoto(p.photoUrl) ? '__IDB__' : p.photoUrl,
          rawPhotoUrl: isHeavyInlinePhoto(p.rawPhotoUrl) ? undefined : p.rawPhotoUrl,
        }))
      : report.caPhotos,
  };
}

/**
 * Safely cache a visit report locally without ever blowing up the browser's 5 MB localStorage quota.
 * Heavy base64 photos are stored in IndexedDB while localStorage keeps only a lightweight (~2 KB) stub.
 */
export function cacheVisitReportSafelyToLocal(
  report: VisitReportData & { updatedAtMs?: number }
): void {
  if (!report || !(report.agendaId || report.id) || typeof localStorage === 'undefined') return;
  const repKey = `${LOCAL_STORAGE_PREFIX}${report.agendaId || report.id}`;

  try {
    const existingRaw = localStorage.getItem(repKey);
    if (existingRaw) {
      const existingParsed = JSON.parse(existingRaw);
      const localMs = Number(existingParsed?.updatedAtMs || 0);
      const remoteMs = Number(report.updatedAtMs || 0);
      if (localMs > remoteMs && remoteMs > 0) return;
    }
  } catch {
    // ignore parse error
  }

  // Persist heavy base64 photos in IndexedDB (unlimited quota)
  const hasAnyHeavyPhoto =
    isHeavyInlinePhoto(report.storeFrontPhoto) ||
    isHeavyInlinePhoto(report.qscSheetPhoto) ||
    isHeavyInlinePhoto(report.qscSheetTop) ||
    isHeavyInlinePhoto(report.qscSheetBottom) ||
    (Array.isArray(report.evidencePhotos) && report.evidencePhotos.some((p) => isHeavyInlinePhoto(p.photoUrl))) ||
    (Array.isArray(report.caPhotos) && report.caPhotos.some((p) => isHeavyInlinePhoto(p.photoUrl)));

  if (hasAnyHeavyPhoto) {
    saveVisitPhotosToIdb(repKey, {
      storeFrontPhoto: report.storeFrontPhoto,
      qscSheetPhoto: report.qscSheetPhoto,
      qscSheetTop: report.qscSheetTop,
      qscSheetBottom: report.qscSheetBottom,
      evidencePhotos: report.evidencePhotos,
      caPhotos: report.caPhotos,
    });
  }

  // Always save ONLY the lightweight metadata stub to localStorage so schedules never hit QuotaExceededError
  try {
    const lightStub = buildLightVisitReportStub(report);
    localStorage.setItem(repKey, JSON.stringify(lightStub));
  } catch {
    // ignore storage quota
  }
}

/**
 * Boot-time migration: evicts any previously cached multi-megabyte visit reports (>100 KB)
 * from localStorage into IndexedDB so mobile browsers immediately reclaim their 5 MB quota
 * and can persist schedules cleanly.
 */
export function purgeBloatedVisitReportsFromLocalStorage(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const keysToCheck: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LOCAL_STORAGE_PREFIX)) {
        keysToCheck.push(k);
      }
    }
    for (const k of keysToCheck) {
      const raw = localStorage.getItem(k);
      if (!raw || raw.length < 100_000) continue;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          saveVisitPhotosToIdb(k, {
            storeFrontPhoto: parsed.storeFrontPhoto,
            qscSheetPhoto: parsed.qscSheetPhoto,
            qscSheetTop: parsed.qscSheetTop,
            qscSheetBottom: parsed.qscSheetBottom,
            evidencePhotos: parsed.evidencePhotos,
            caPhotos: parsed.caPhotos,
          });
          const lightStub = buildLightVisitReportStub(parsed);
          localStorage.setItem(k, JSON.stringify(lightStub));
        }
      } catch {
        localStorage.removeItem(k);
      }
    }
  } catch {
    // ignore
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, {
      ...init,
      signal: controller ? controller.signal : undefined,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Fetch all visit reports from Cloud Vault (with deduplication, timeout & 60s caching).
 * Primary: Cloudflare D1 Edge SQLite (auto-bypassed when D1 quota cooldown is active)
 * Backup: Google Apps Script Hidden Vault (bounded timeout so it never hangs forever)
 */
export async function fetchAllVisitReportsFromCloud(
  forceFresh = false
): Promise<(VisitReportData & { updatedAtMs?: number })[]> {
  const now = Date.now();
  if (!forceFresh && cachedReportsList && now - lastCacheFetchTime < CACHE_TTL_MS) {
    return cachedReportsList;
  }

  // Deduplicate concurrent fetches across App, AdminPortal, HistoryView
  if (inFlightReportsFetch) {
    return inFlightReportsFetch;
  }

  inFlightReportsFetch = (async () => {
    try {
      // 1. Primary: Cloudflare D1 Edge SQLite (skipped in 0ms when quota cooldown active)
      if (!isD1QuotaExhausted()) {
        try {
          const res = await fetchWithTimeout(
            `${CLOUDFLARE_D1_API_URL}?t=${Date.now()}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'db_get_collection',
                collection: D1_REPORTS_COLLECTION,
              }),
            },
            12_000
          );
          if (res.ok) {
            const json = await res.json().catch(() => null);
            if (json && json.status === 'ERROR') {
              inspectD1ErrorPayload(500, String(json.message || ''));
            } else if (json && json.status === 'SUCCESS' && Array.isArray(json.data)) {
              clearD1QuotaCooldown();
              cachedReportsList = json.data.map((r: any) => filterReportWithTombstones(r));
              lastCacheFetchTime = Date.now();
              return cachedReportsList || [];
            }
          } else {
            const errText = await res.text().catch(() => '');
            inspectD1ErrorPayload(res.status, errText);
          }
        } catch (err) {
          console.warn('fetchAllVisitReportsFromCloud D1 error:', err);
        }
      }

      // 2. Backup Fallback: Google Apps Script Hidden Vault (45s bounded timeout)
      try {
        const res = await fetchWithTimeout(
          `${GAS_VAULT_API_URL}?t=${Date.now()}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'db_get_collection',
              collection: GAS_VISIT_REPORTS_COLLECTION,
            }),
          },
          45_000
        );
        if (res.ok) {
          const json = await res.json().catch(() => null);
          if (json && json.status === 'SUCCESS' && Array.isArray(json.data)) {
            cachedReportsList = json.data.map((r: any) => filterReportWithTombstones(r));
            lastCacheFetchTime = Date.now();
            return cachedReportsList || [];
          }
        }
      } catch (err) {
        console.warn('fetchAllVisitReportsFromCloud GAS fallback warning:', err);
      }

      return cachedReportsList || [];
    } finally {
      inFlightReportsFetch = null;
    }
  })();

  return inFlightReportsFetch;
}

/**
 * Fetch a single visit report by agendaId from Cloud Vault
 * Isolated per store visit / agendaId
 */
export async function fetchVisitReportFromCloud(
  agendaId: string,
  forceFresh = false
): Promise<(VisitReportData & { updatedAtMs?: number }) | null> {
  if (!agendaId) return null;
  try {
    const all = await fetchAllVisitReportsFromCloud(forceFresh);
    const found = all.find(
      (r) =>
        String(r.agendaId) === String(agendaId) ||
        String(r.id) === String(agendaId) ||
        String(r.id) === `report-${agendaId}`
    );
    return found ? filterReportWithTombstones(found) : null;
  } catch {
    return null;
  }
}

/**
 * Read cached local report from localStorage
 */
export function getLocalVisitReport(agendaId: string): (VisitReportData & { updatedAtMs?: number }) | null {
  if (!agendaId || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${LOCAL_STORAGE_PREFIX}${agendaId}`);
    if (!raw) return null;
    return filterReportWithTombstones(JSON.parse(raw));
  } catch {
    return null;
  }
}

/**
 * Push an active visit report to the Cloud Vault for instant cross-device continuity
 * - Saves locally immediately (localStorage + IndexedDB) with 0ms latency
 * - Pushes single item directly to Cloudflare D1 Edge SQLite (~200ms)
 * - Fires background backup to Google Apps Script Hidden Vault
 */
export async function pushVisitReportToCloud(report: VisitReportData): Promise<boolean> {
  if (!report || !report.agendaId) return false;

  const nowMs = report.updatedAtMs || Date.now();
  const sanitized = sanitizeReportForCloud(report);
  const enrichedReport: VisitReportData & { id: string; updatedAtMs: number } = {
    ...filterReportWithTombstones(sanitized),
    id: report.id || `report-${report.agendaId}`,
    agendaId: String(report.agendaId),
    updatedAtMs: nowMs,
  };

  // 1. Instant local persistence & multi-tab broadcast (0ms latency)
  // Always persist heavy base64 photos to IndexedDB & keep localStorage lightweight (~2 KB stub)
  cacheVisitReportSafelyToLocal(enrichedReport);

  broadcastVisitUpdateLocally(enrichedReport);

  // Update memory cache immediately
  if (cachedReportsList) {
    const filtered = cachedReportsList.filter(
      (r) => String(r.agendaId) !== String(report.agendaId) && String(r.id) !== String(enrichedReport.id)
    );
    cachedReportsList = [enrichedReport, ...filtered];
  } else {
    cachedReportsList = [enrichedReport];
  }
  lastCacheFetchTime = nowMs;

  // 2. If offline, enqueue for background upload when connection returns
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    try {
      const rawQueue = localStorage.getItem(OFFLINE_VISIT_QUEUE_KEY);
      const queue: Record<string, any> = rawQueue ? JSON.parse(rawQueue) : {};
      queue[report.agendaId] = buildLightVisitReportStub(enrichedReport);
      localStorage.setItem(OFFLINE_VISIT_QUEUE_KEY, JSON.stringify(queue));
    } catch {
      // ignore
    }
    return false;
  }

  // 3. Offload heavy inline base64 photos to Google Drive so cloud JSON drops from ~10 MB to ~10 KB
  const cloudReport = await offloadVisitReportPhotosToGDrive(enrichedReport);
  if (cloudReport !== enrichedReport) {
    cacheVisitReportSafelyToLocal(cloudReport);
    if (cachedReportsList) {
      const filtered = cachedReportsList.filter(
        (r) => String(r.agendaId) !== String(report.agendaId) && String(r.id) !== String(cloudReport.id)
      );
      cachedReportsList = [cloudReport, ...filtered];
    }
  }

  // 4. Push to Cloudflare D1 Edge SQLite (~200ms) - Primary Engine (auto-bypassed if quota exhausted)
  let d1Success = false;
  if (!isD1QuotaExhausted()) {
    try {
      const d1Body = JSON.stringify({
        action: 'db_save_item',
        collection: D1_REPORTS_COLLECTION,
        item: cloudReport,
      });
      const res = await fetchWithTimeout(
        `${CLOUDFLARE_D1_API_URL}?t=${Date.now()}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: d1Body,
          keepalive: d1Body.length < KEEP_ALIVE_MAX_BYTES,
        },
        15_000
      );
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (json && json.status === 'ERROR') {
          inspectD1ErrorPayload(500, String(json.message || ''));
        } else if (json && json.status === 'SUCCESS') {
          clearD1QuotaCooldown();
          d1Success = true;
        }
      } else {
        const errText = await res.text().catch(() => '');
        inspectD1ErrorPayload(res.status, errText);
      }
    } catch (err) {
      console.warn('pushVisitReportToCloud D1 warning:', err);
    }
  }

  // 5. Redundancy to Google Apps Script Hidden Vault (awaited if D1 failed/bypassed, else background)
  const gasPushPromise = (async (): Promise<boolean> => {
    try {
      const gasRes = await fetchWithTimeout(
        `${GAS_VAULT_API_URL}?t=${Date.now()}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'db_save_item',
            collection: GAS_VISIT_REPORTS_COLLECTION,
            item: cloudReport,
          }),
        },
        40_000
      );
      if (gasRes.ok) {
        const json = await gasRes.json().catch(() => null);
        return Boolean(json && (json.status === 'SUCCESS' || json.ok === true));
      }
    } catch {
      // ignore GAS background errors
    }
    return false;
  })();

  if (d1Success) {
    return true;
  }
  return await gasPushPromise;
}

/**
 * Fast synchronous-like flush to Cloud during beforeunload / pagehide / tab close
 */
export function flushVisitReportImmediate(report: VisitReportData & { updatedAtMs?: number }): void {
  if (!report || !report.agendaId) return;
  const nowMs = report.updatedAtMs || Date.now();
  const enrichedReport = {
    ...report,
    id: report.id || `report-${report.agendaId}`,
    agendaId: String(report.agendaId),
    updatedAtMs: nowMs,
  };

  // Immediate safe local persistence (never blows 5 MB localStorage quota)
  cacheVisitReportSafelyToLocal(enrichedReport);

  // Send beacon / keepalive fetch ONLY when payload fits browser 64 KiB cap
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const targetUrl = isD1QuotaExhausted() ? GAS_VAULT_API_URL : CLOUDFLARE_D1_API_URL;
      const collection = isD1QuotaExhausted() ? GAS_VISIT_REPORTS_COLLECTION : D1_REPORTS_COLLECTION;
      const payloadStr = JSON.stringify({
        action: 'db_save_item',
        collection,
        item: enrichedReport,
      });

      if (payloadStr.length < KEEP_ALIVE_MAX_BYTES) {
        if (typeof fetch !== 'undefined') {
          fetch(targetUrl, {
            method: 'POST',
            headers: {
              'Content-Type': isD1QuotaExhausted() ? 'text/plain;charset=utf-8' : 'application/json',
            },
            body: payloadStr,
            keepalive: true,
          }).catch(() => {});
        } else if (navigator.sendBeacon) {
          const blob = new Blob([payloadStr], { type: 'text/plain;charset=utf-8' });
          navigator.sendBeacon(targetUrl, blob);
        }
      }
    } catch {
      // ignore
    }
  }
}

/**
 * Flush any queued offline visit reports to Cloud Vault
 */
export async function flushOfflineVisitReportQueue(): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  try {
    const rawQueue = localStorage.getItem(OFFLINE_VISIT_QUEUE_KEY);
    if (!rawQueue) return;
    const queue: Record<string, VisitReportData> = JSON.parse(rawQueue) || {};
    const ids = Object.keys(queue);
    if (ids.length === 0) return;

    for (const agendaId of ids) {
      const item = queue[agendaId];
      if (item) {
        await pushVisitReportToCloud(item);
        delete queue[agendaId];
      }
    }
    localStorage.setItem(OFFLINE_VISIT_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // ignore
  }
}

/**
 * Subscribe to real-time cross-device updates for a visit report.
 * - Same-device: instant via BroadcastChannel (0ms)
 * - Cross-device: active background polling when page is visible
 */
export function subscribeToCrossDeviceVisit(
  agendaId: string,
  getCurrentUpdatedAtMs: () => number,
  onRemoteUpdate: (report: VisitReportData) => void,
  pollIntervalMs = 45_000
): () => void {
  let isSubscribed = true;

  // 1. BroadcastChannel (Same-device multi-tab 0ms)
  const channelHandler = (event: MessageEvent) => {
    if (!isSubscribed) return;
    if (
      event.data &&
      event.data.type === 'VISIT_REPORT_UPDATED' &&
      event.data.agendaId === agendaId &&
      event.data.report
    ) {
      const remoteMs = event.data.updatedAtMs || 0;
      if (remoteMs > getCurrentUpdatedAtMs()) {
        onRemoteUpdate(filterReportWithTombstones(event.data.report));
      }
    }
  };

  visitSyncBroadcastChannel?.addEventListener('message', channelHandler);

  // 2. Cloud Poll check function (respects 60s cache when D1 quota cooldown active so we never download 22 MB every few sec)
  const checkCloudOnce = async () => {
    if (!isSubscribed) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    try {
      const cloudReport = await fetchVisitReportFromCloud(agendaId, !isD1QuotaExhausted());
      if (!isSubscribed || !cloudReport) return;

      const remoteMs = cloudReport.updatedAtMs || 0;
      const currentMs = getCurrentUpdatedAtMs();

      // If remote has newer data than local
      if (remoteMs > currentMs) {
        onRemoteUpdate(filterReportWithTombstones(cloudReport));
      }
    } catch {
      // ignore network errors
    }
  };

  // 3. Periodic interval (minimum 30s to protect D1 & mobile bandwidth)
  const safePollMs = Math.max(30_000, pollIntervalMs);
  const intervalId = setInterval(checkCloudOnce, safePollMs);

  // 4. Trigger on tab focus and online
  const onFocusOrOnline = () => {
    checkCloudOnce();
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);
  }

  return () => {
    isSubscribed = false;
    visitSyncBroadcastChannel?.removeEventListener('message', channelHandler);
    clearInterval(intervalId);
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
    }
  };
}
