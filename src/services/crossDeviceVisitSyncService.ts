import { VisitReportData, EvidencePhoto } from '../types/visitReport';
import {
  CLOUDFLARE_D1_API_URL,
  GAS_VAULT_API_URL,
  isD1QuotaExhausted,
  inspectD1ErrorPayload,
  clearD1QuotaCooldown,
} from './cloudScheduleSyncService';
import { calibrateServerClockFromHeader, getTodayWibYmd } from './actualAttendanceService';
import { notifyMonitoringSheetVisitDraft } from './monitoringSheetSyncService';
import {
  isSamePersonName,
  normalizeStoreNameForCompare,
} from '../data/masterStoresData';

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
const DRAFTS_IDB_NAME = 'fmcu_visit_drafts_db_v1';
const DRAFTS_IDB_STORE = 'visit_drafts';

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
// Per-agenda monotonic push sequence prevents older slow photo-upload pushes from
// overwriting newer photo captions or observations in D1 / GAS / localStorage!
const latestPushSeqByAgenda = new Map<string, number>();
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

/**
 * Strictly verify that a Drive image URL is truly publicly readable WITHOUT Google login cookies
 * (anonymous CORS fetch + image/* content-type). Prevents private Workspace Drive URLs from
 * tricking browsers logged into Google into passing a non-CORS <img> check and breaking PDFs!
 */
async function canLoadPublicImage(url: string): Promise<boolean> {
  if (!url || !url.startsWith('http')) return false;
  if (typeof fetch !== 'undefined') {
    try {
      const res = await fetchWithTimeout(
        url,
        { method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store' },
        5_000
      );
      if (res.ok) {
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (ct.startsWith('image/')) return true;
      }
      return false;
    } catch {
      // Fall through to anonymous CORS Image check (never cookie-authenticated <img>!)
    }
  }
  if (typeof window === 'undefined' || typeof Image === 'undefined') return false;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), 4500);
    img.onload = () => {
      clearTimeout(timer);
      done((img.naturalWidth || img.width) > 0);
    };
    img.onerror = () => {
      clearTimeout(timer);
      done(false);
    };
    img.src = `${url}${url.includes('?') ? '&' : '?'}fmcu_pub_check=${Date.now()}`;
  });
}

/**
 * Detects legacy private Drive URLs uploaded by DEFAULT_GAS_GDRIVE_URL (which return Google Sign-In
 * text/html when fetched without cookies, causing blank placeholders in generated PDFs).
 */
export function isLikelyPrivateDrivePhotoUrl(photo?: Partial<EvidencePhoto> | null): boolean {
  if (!photo) return false;
  const pUrl = String(photo.photoUrl || '');
  const dUrl = String(photo.driveUrl || '');
  return (
    pUrl.includes('lh3.googleusercontent.com/d/') &&
    dUrl.includes('drive.google.com/file/d/')
  );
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
    // 1. PRIMARY: Proven 100% PUBLIC Google Drive Photo Uploader (returns image/jpeg with CORS '*')
    //    Guarantees every uploaded finding/QSC/CA photo renders inside PDFs on ALL devices & accounts!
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
      // fall through to secondary uploader only if verified truly public
    }

    // 2. SECONDARY FALLBACK: DEFAULT_GAS_GDRIVE_URL — STRICTLY gated by anonymous CORS verification
    //    If Workspace domain policy keeps the file private (text/html), NEVER accept it so local Base64 stays intact!
    if (primaryGdrivePublicVerified !== false) {
      const cleanBase64 = raw.replace(/^data:image\/\w+;base64,/, '');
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
        // keep inline base64 intact as safe fallback
      }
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
    visitDate: report.visitDate || getTodayWibYmd(),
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

// Singleton IndexedDB connections (reused across calls instead of re-opening on every read/write)
let cachedPhotoDbPromise: Promise<IDBDatabase> | null = null;
const openPhotoDb = (): Promise<IDBDatabase> => {
  if (cachedPhotoDbPromise) return cachedPhotoDbPromise;
  cachedPhotoDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedPhotoDbPromise = null;
      return reject(new Error('IndexedDB not supported'));
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        cachedPhotoDbPromise = null;
      };
      db.onversionchange = () => {
        try {
          db.close();
        } catch {}
        cachedPhotoDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedPhotoDbPromise = null;
      reject(req.error);
    };
  });
  return cachedPhotoDbPromise;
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
): Promise<boolean> => {
  try {
    const db = await openPhotoDb();
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(payload, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    });
  } catch (e) {
    console.warn('IDB Save Warning:', e);
    return false;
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

// ============================================================================
// DURABLE UNLIMITED-QUOTA TEXT DRAFT VAULT (IndexedDB: fmcu_visit_drafts_db_v1)
// Stores ONLY lightweight ~3 KB stubs (captions, observations, crews, metadata)
// with ZERO heavy Base64 photos -> <1ms write, 0 OOM, immune to 5 MB localStorage
// QuotaExceededError so typed text NEVER disappears on refresh!
// ============================================================================
let cachedDraftsDbPromise: Promise<IDBDatabase> | null = null;
const openDraftsDb = (): Promise<IDBDatabase> => {
  if (cachedDraftsDbPromise) return cachedDraftsDbPromise;
  cachedDraftsDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedDraftsDbPromise = null;
      return reject(new Error('IndexedDB not supported'));
    }
    const req = indexedDB.open(DRAFTS_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DRAFTS_IDB_STORE)) {
        db.createObjectStore(DRAFTS_IDB_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        cachedDraftsDbPromise = null;
      };
      db.onversionchange = () => {
        try {
          db.close();
        } catch {}
        cachedDraftsDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedDraftsDbPromise = null;
      reject(req.error);
    };
  });
  return cachedDraftsDbPromise;
};

export const saveVisitDraftToIdb = async (
  key: string,
  report: VisitReportData & { updatedAtMs?: number }
): Promise<void> => {
  if (!key || !report) return;
  try {
    const lightStub = buildLightVisitReportStub(report);
    const incomingMs = Number(lightStub.updatedAtMs || 0);
    const db = await openDraftsDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(DRAFTS_IDB_STORE, 'readwrite');
      const store = tx.objectStore(DRAFTS_IDB_STORE);
      const getReq = store.get(key);
      getReq.onsuccess = () => {
        const existing = getReq.result as (VisitReportData & { updatedAtMs?: number }) | undefined;
        if (existing) {
          const existingMs = Number(existing.updatedAtMs || 0);
          if (existingMs > incomingMs) {
            resolve();
            return;
          }
          if (
            existingMs === incomingMs &&
            computeVisitReportRichness(existing) > computeVisitReportRichness(lightStub)
          ) {
            resolve();
            return;
          }
        }
        store.put(lightStub, key);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch (e) {
    console.warn('IDB Draft Save Warning:', e);
  }
};

export const loadVisitDraftFromIdb = async (
  key: string
): Promise<(VisitReportData & { updatedAtMs?: number }) | null> => {
  if (!key) return null;
  try {
    const db = await openDraftsDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(DRAFTS_IDB_STORE, 'readonly');
      const req = tx.objectStore(DRAFTS_IDB_STORE).get(key);
      req.onsuccess = () => {
        const val = req.result;
        resolve(val ? filterReportWithTombstones(val) : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
};

export const findBestIdbVisitDraft = async (
  agendaId: string,
  hint?: VisitReportLookupHint
): Promise<{ report: VisitReportData & { updatedAtMs?: number }; sourceDraftKey: string } | null> => {
  if (!agendaId) return null;
  const exactKey = `${LOCAL_STORAGE_PREFIX}${agendaId}`;
  try {
    const exactRaw = await loadVisitDraftFromIdb(exactKey);
    const exact =
      exactRaw && isVisitReportCompatibleWithAgenda(exactRaw, hint) ? exactRaw : null;
    if (exact && computeVisitReportRichness(exact) > 0) {
      return { report: exact, sourceDraftKey: exactKey };
    }
    if (!hint) {
      return exact ? { report: exact, sourceDraftKey: exactKey } : null;
    }

    const db = await openDraftsDb();
    const allEntries = await new Promise<Array<{ key: string; val: VisitReportData & { updatedAtMs?: number } }>>(
      (resolve) => {
        const results: Array<{ key: string; val: VisitReportData & { updatedAtMs?: number } }> = [];
        const tx = db.transaction(DRAFTS_IDB_STORE, 'readonly');
        const store = tx.objectStore(DRAFTS_IDB_STORE);
        const cursorReq = store.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) {
            if (cursor.value && typeof cursor.value === 'object') {
              results.push({ key: String(cursor.key), val: cursor.value });
            }
            cursor.continue();
          } else {
            resolve(results);
          }
        };
        cursorReq.onerror = () => resolve(results);
      }
    );

    let best: {
      report: VisitReportData & { updatedAtMs?: number };
      sourceDraftKey: string;
      richness: number;
      ts: number;
    } | null = null;

    for (const entry of allEntries) {
      const parsed = filterReportWithTombstones(entry.val);
      const isExactId =
        String(parsed.agendaId) === String(agendaId) ||
        String(parsed.id) === `report-${agendaId}`;
      const isCompatibleExact = isExactId && isVisitReportCompatibleWithAgenda(parsed, hint);
      if (!isCompatibleExact && !isVisitReportMatchingHint(parsed, hint)) continue;
      const richness = computeVisitReportRichness(parsed);
      if (richness <= 0) continue;
      const ts = Number(parsed.updatedAtMs || 0);
      if (
        !best ||
        ts > best.ts ||
        (ts === best.ts && richness > best.richness)
      ) {
        best = { report: parsed, sourceDraftKey: entry.key, richness, ts };
      }
    }

    if (best) {
      return { report: best.report, sourceDraftKey: best.sourceDraftKey };
    }
    return exact ? { report: exact, sourceDraftKey: exactKey } : null;
  } catch {
    return null;
  }
};

/**
 * Self-healing localStorage draft writer:
 * If the 5 MB localStorage quota is full (e.g. bloated agendas cache), automatically
 * evicts reclaimable cache keys (agendas are already safely in IndexedDB!) and retries.
 */
export function safeWriteVisitDraftToLocalStorage(
  repKey: string,
  report: VisitReportData & { updatedAtMs?: number }
): boolean {
  if (!repKey || !report || typeof localStorage === 'undefined') return false;
  const lightStub = buildLightVisitReportStub(report);
  const serialized = JSON.stringify(lightStub);
  try {
    localStorage.setItem(repKey, serialized);
    return true;
  } catch {
    // Reclaim space from large cache keys that already have durable IndexedDB backups
    try {
      const reclaimableKeys = [
        'fmcu_agendas_master_v6',
        'fmcu_master_stores_v1',
        'fmcu_master_stores_cache_v1',
      ];
      for (const k of reclaimableKeys) {
        if (localStorage.getItem(k)) {
          localStorage.removeItem(k);
        }
      }
      // Also evict oldest OTHER visit report stubs if still tight (keep the active draft!)
      const otherReports: Array<{ key: string; ts: number }> = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith(LOCAL_STORAGE_PREFIX) || k === repKey || k === OFFLINE_VISIT_QUEUE_KEY) {
          continue;
        }
        try {
          const parsed = JSON.parse(localStorage.getItem(k) || '{}');
          otherReports.push({ key: k, ts: Number(parsed?.updatedAtMs || 0) });
        } catch {
          otherReports.push({ key: k, ts: 0 });
        }
      }
      otherReports.sort((a, b) => a.ts - b.ts);
      for (let i = 0; i < Math.min(10, otherReports.length); i++) {
        localStorage.removeItem(otherReports[i].key);
      }
      localStorage.setItem(repKey, serialized);
      return true;
    } catch {
      return false;
    }
  }
}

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
      // Broadcast lightweight stub (~3 KB) instead of structured-cloning multi-MB base64 photos!
      const lightStub = buildLightVisitReportStub(report);
      visitSyncBroadcastChannel.postMessage({
        type: 'VISIT_REPORT_UPDATED',
        agendaId: report.agendaId,
        report: lightStub,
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

export function buildLightVisitReportStub(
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

const lastSavedIdbPhotoSigByKey = new Map<string, string>();

export function computeVisitPhotosBinarySignature(report: Partial<VisitReportData>): string {
  const sigStr = (s?: string | null) =>
    !s ? '' : `${s.length}:${s.slice(0, 16)}:${s.slice(-16)}`;
  const evSig = Array.isArray(report.evidencePhotos)
    ? report.evidencePhotos.map((p) => `${p.id}|${sigStr(p.photoUrl)}`).join(',')
    : '';
  const caSig = Array.isArray(report.caPhotos)
    ? report.caPhotos.map((p) => `${p.id}|${sigStr(p.photoUrl)}`).join(',')
    : '';
  return [
    sigStr(report.storeFrontPhoto),
    sigStr(report.qscSheetPhoto),
    sigStr(report.qscSheetTop),
    sigStr(report.qscSheetBottom),
    evSig,
    caSig,
  ].join('||');
}

/**
 * Safely cache a visit report locally without ever blowing up the browser's 5 MB localStorage quota.
 * Heavy base64 photos are stored in IndexedDB ONLY when photo binaries actually change (never on caption typing!),
 * while localStorage keeps only a lightweight (~2 KB) stub.
 */
export function cacheVisitReportSafelyToLocal(
  report: VisitReportData & { updatedAtMs?: number },
  options: { skipPhotoIdbWrite?: boolean } = {}
): void {
  if (!report || !(report.agendaId || report.id) || typeof localStorage === 'undefined') return;
  const repKey = `${LOCAL_STORAGE_PREFIX}${report.agendaId || report.id}`;

  try {
    const existingRaw = localStorage.getItem(repKey);
    if (existingRaw) {
      const existingParsed = JSON.parse(existingRaw);
      const localMs = Number(existingParsed?.updatedAtMs || 0);
      const remoteMs = Number(report.updatedAtMs || 0);
      // NEVER let an older OR timestamp-less cloud report overwrite a saved local draft!
      if (localMs > remoteMs) return;
      if (
        localMs === remoteMs &&
        computeVisitReportRichness(existingParsed) > computeVisitReportRichness(report)
      ) {
        return;
      }
    }
  } catch {
    // ignore parse error
  }

  // Persist heavy base64 photos in IndexedDB ONLY when photo binaries actually changed
  if (!options.skipPhotoIdbWrite) {
    const hasAnyHeavyPhoto =
      isHeavyInlinePhoto(report.storeFrontPhoto) ||
      isHeavyInlinePhoto(report.qscSheetPhoto) ||
      isHeavyInlinePhoto(report.qscSheetTop) ||
      isHeavyInlinePhoto(report.qscSheetBottom) ||
      (Array.isArray(report.evidencePhotos) && report.evidencePhotos.some((p) => isHeavyInlinePhoto(p.photoUrl))) ||
      (Array.isArray(report.caPhotos) && report.caPhotos.some((p) => isHeavyInlinePhoto(p.photoUrl)));

    if (hasAnyHeavyPhoto) {
      const nextSig = computeVisitPhotosBinarySignature(report);
      if (lastSavedIdbPhotoSigByKey.get(repKey) !== nextSig) {
        void saveVisitPhotosToIdb(repKey, {
          storeFrontPhoto: report.storeFrontPhoto,
          qscSheetPhoto: report.qscSheetPhoto,
          qscSheetTop: report.qscSheetTop,
          qscSheetBottom: report.qscSheetBottom,
          evidencePhotos: report.evidencePhotos,
          caPhotos: report.caPhotos,
        }).then((committed) => {
          if (committed) {
            lastSavedIdbPhotoSigByKey.set(repKey, nextSig);
          }
        });
      }
    }
  }

  // Always save lightweight draft to BOTH self-healing localStorage AND durable IndexedDB visit_drafts!
  safeWriteVisitDraftToLocalStorage(repKey, report);
  void saveVisitDraftToIdb(repKey, report);
}

/**
 * Boot-time migration: evicts any previously cached multi-megabyte visit reports (>100 KB)
 * from localStorage into IndexedDB so mobile browsers immediately reclaim their 5 MB quota
 * and can persist schedules cleanly. Awaits IDB tx.oncomplete before stubbing localStorage to '__IDB__'.
 */
export function purgeBloatedVisitReportsFromLocalStorage(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const keysToCheck: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      // CRITICAL: Exclude OFFLINE_VISIT_QUEUE_KEY (shares prefix fmcu_visit_report_) so offline queue is NEVER corrupted!
      if (k && k.startsWith(LOCAL_STORAGE_PREFIX) && k !== OFFLINE_VISIT_QUEUE_KEY) {
        keysToCheck.push(k);
      }
    }
    for (const k of keysToCheck) {
      const raw = localStorage.getItem(k);
      if (!raw || raw.length < 100_000) continue;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          void saveVisitPhotosToIdb(k, {
            storeFrontPhoto: parsed.storeFrontPhoto,
            qscSheetPhoto: parsed.qscSheetPhoto,
            qscSheetTop: parsed.qscSheetTop,
            qscSheetBottom: parsed.qscSheetBottom,
            evidencePhotos: parsed.evidencePhotos,
            caPhotos: parsed.caPhotos,
          }).then((committed) => {
            if (!committed) return;
            try {
              const latestRaw = localStorage.getItem(k);
              // Only stub if entry wasn't replaced with an even newer draft in the meantime
              if (latestRaw === raw) {
                const lightStub = buildLightVisitReportStub(parsed);
                localStorage.setItem(k, JSON.stringify(lightStub));
              }
            } catch {
              // ignore quota error
            }
          });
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
            20_000
          );
          if (res.ok) {
            const json = await res.json().catch(() => null);
            if (json && json.status === 'ERROR') {
              inspectD1ErrorPayload(500, String(json.message || ''), {
                action: 'db_get_collection',
                collection: D1_REPORTS_COLLECTION,
              });
            } else if (json && json.status === 'SUCCESS' && Array.isArray(json.data)) {
              clearD1QuotaCooldown();
              cachedReportsList = json.data.map((r: any) => filterReportWithTombstones(r));
              lastCacheFetchTime = Date.now();
              return cachedReportsList || [];
            }
          } else {
            const errText = await res.text().catch(() => '');
            inspectD1ErrorPayload(res.status, errText, {
              action: 'db_get_collection',
              collection: D1_REPORTS_COLLECTION,
            });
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

export interface VisitReportLookupHint {
  visitDate?: string;
  storeCode?: string;
  storeName?: string;
  visitorName?: string;
}

/**
 * Measure how much real user-entered content a visit report contains.
 * Guarantees empty newly-opened drafts (score 0) can NEVER override real saved reports.
 */
export function computeVisitReportRichness(report?: Partial<VisitReportData> | null): number {
  if (!report) return 0;
  let score = 0;
  if (report.status === 'SUBMITTED') score += 1000;
  const obsList = Array.isArray(report.observations) ? report.observations : [];
  let obsTextChars = 0;
  let obsCount = 0;
  for (const o of obsList) {
    const fields = [
      o?.auditFinding,
      o?.actionPlan,
      o?.operationalImpact,
      o?.idealCondition,
      o?.rootCause,
      o?.expectedResult,
    ];
    let itemChars = 0;
    for (const f of fields) {
      const clean = String(f || '').replace(/<[^>]+>/g, '').trim();
      itemChars += clean.length;
    }
    if (itemChars > 0 || o?.title) {
      obsCount++;
      obsTextChars += itemChars;
    }
  }
  score += obsCount * 30 + Math.min(200, Math.floor(obsTextChars / 15));

  const evList = Array.isArray(report.evidencePhotos) ? report.evidencePhotos : [];
  const caList = Array.isArray(report.caPhotos) ? report.caPhotos : [];
  score += evList.length * 10 + caList.length * 10;

  let captionChars = 0;
  for (const p of [...evList, ...caList]) {
    const cap = String(p?.caption || '').replace(/<[^>]+>/g, '').trim();
    if (cap.length > 0) {
      score += 4;
      captionChars += cap.length;
    }
  }
  score += Math.min(120, Math.floor(captionChars / 15));

  if (report.qscSheetTop || report.qscSheetBottom || report.qscSheetPhoto) score += 25;
  if (report.storeFrontPhoto) score += 20;
  if (report.actualIn) score += 15;
  if (report.actualOut) score += 15;
  if (report.spreadsheetUrl) score += 10;
  const namedNonHeadCrews = Array.isArray(report.crews)
    ? report.crews.filter((c, idx) => idx > 0 && Boolean(String(c?.name || '').trim())).length
    : 0;
  score += namedNonHeadCrews * 5;
  return score;
}

function cleanRealStoreCode(code?: string | null): string {
  const c = String(code || '').trim().toUpperCase();
  if (!c || c === 'STORE' || c === 'NSO' || c === 'OFF' || c === 'AGENDA' || c === '-') {
    return '';
  }
  return c;
}

/**
 * Guard against loading a stale or colliding visit report onto a different agenda
 * (e.g. after Excel row-index shift on legacy `xl-...` IDs, or after Admin edits an agenda to another store/date/PIC).
 */
export function isVisitReportCompatibleWithAgenda(
  report: Partial<VisitReportData> | null | undefined,
  hint?: VisitReportLookupHint
): boolean {
  if (!report) return false;
  if (!hint) return true;

  // 1. Strict date compatibility (YYYY-MM-DD)
  const hDate = String(hint.visitDate || '').slice(0, 10);
  const rDate = String(report.visitDate || '').slice(0, 10);
  if (hDate && rDate && hDate !== rDate) {
    return false;
  }

  // 2. Strict PIC compatibility (never confuse e.g. "Rani Adrianti" vs "Rani Ismawati")
  const hPic = String(hint.visitorName || '').trim();
  const rPic = String(report.visitorName || '').trim();
  if (hPic && rPic && !isSamePersonName(hPic, rPic)) {
    return false;
  }

  // 3. Store identity compatibility
  const hCode = cleanRealStoreCode(hint.storeCode);
  const rCode = cleanRealStoreCode(report.storeCode);
  const hStore = normalizeStoreNameForCompare(hint.storeName);
  const rStore = normalizeStoreNameForCompare(report.storeName);

  // If the agenda itself has NO explicit store yet ("Toko Belum Ditentukan"), allow loading its draft
  if (!hCode && !hStore) {
    return true;
  }

  // If both carry explicit 4-digit store codes, they MUST match exactly
  if (hCode && rCode) {
    return hCode === rCode;
  }

  // Otherwise, if both carry non-empty store names, require exact normalized match
  // (prevents "FATMAWATI RAYA" <-> "FATMAWATI RAYA 2" or "CIBINONG" <-> "PAKANSARI CIBINONG" bleed!)
  if (hStore && rStore) {
    return hStore === rStore;
  }

  // If report has no store identity at all yet, compatible
  return !rCode && !rStore;
}

function isVisitReportMatchingHint(
  report: Partial<VisitReportData>,
  hint?: VisitReportLookupHint
): boolean {
  if (!hint || !report) return false;
  const hDate = String(hint.visitDate || '').slice(0, 10);
  const rDate = String(report.visitDate || '').slice(0, 10);
  if (!hDate || !rDate || hDate !== rDate) return false;

  // Strict PIC match when both are provided (never first-name-only collision!)
  const hPic = String(hint.visitorName || '').trim();
  const rPic = String(report.visitorName || '').trim();
  if (hPic && rPic && !isSamePersonName(hPic, rPic)) {
    return false;
  }

  // Match by exact storeCode first (ignoring placeholder 'STORE')
  const hCode = cleanRealStoreCode(hint.storeCode);
  const rCode = cleanRealStoreCode(report.storeCode);
  if (hCode && rCode) {
    return hCode === rCode;
  }

  // Fallback: STRICT exact normalized storeName match (NEVER loose substring .includes()!)
  const hStore = normalizeStoreNameForCompare(hint.storeName);
  const rStore = normalizeStoreNameForCompare(report.storeName);
  if (hStore && rStore && hStore.length >= 3 && rStore.length >= 3) {
    return hStore === rStore;
  }
  return false;
}

/**
 * Fetch a single visit report by agendaId from Cloud Vault.
 * Validates compatibility with the agenda's (visitDate + PIC + storeCode/storeName) so row-shifted
 * or re-assigned agenda IDs NEVER load another store's report, and automatically recovers the
 * matching report if the agenda's ID changed after an Excel re-upload.
 */
export async function fetchVisitReportFromCloud(
  agendaId: string,
  forceFresh = false,
  hint?: VisitReportLookupHint
): Promise<(VisitReportData & { updatedAtMs?: number }) | null> {
  if (!agendaId) return null;
  try {
    const all = await fetchAllVisitReportsFromCloud(forceFresh);
    const exactMatches = all
      .filter(
        (r) =>
          String(r.agendaId) === String(agendaId) ||
          String(r.id) === String(agendaId) ||
          String(r.id) === `report-${agendaId}`
      )
      .map((r) => filterReportWithTombstones(r))
      .filter((r) => isVisitReportCompatibleWithAgenda(r, hint));

    const bestExact = exactMatches.sort(
      (a, b) =>
        computeVisitReportRichness(b) - computeVisitReportRichness(a) ||
        (b.updatedAtMs || 0) - (a.updatedAtMs || 0)
    )[0] || null;

    if (bestExact && computeVisitReportRichness(bestExact) > 0) {
      return bestExact;
    }

    if (hint) {
      const fallbackMatches = all
        .filter((r) => isVisitReportMatchingHint(r, hint))
        .map((r) => filterReportWithTombstones(r))
        .filter((r) => computeVisitReportRichness(r) > 0)
        .sort(
          (a, b) =>
            computeVisitReportRichness(b) - computeVisitReportRichness(a) ||
            (b.updatedAtMs || 0) - (a.updatedAtMs || 0)
        );
      if (fallbackMatches.length > 0) {
        return fallbackMatches[0];
      }
    }

    return bestExact;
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
 * Scan localStorage for exact compatible agendaId draft OR (if empty/missing/incompatible)
 * the richest matching local draft on the same (visitDate + storeCode/storeName + visitorName),
 * returning both the report and its source draftKey so IndexedDB photos are recovered too.
 */
export function findBestLocalVisitReport(
  agendaId: string,
  hint?: VisitReportLookupHint
): { report: VisitReportData & { updatedAtMs?: number }; sourceDraftKey: string } | null {
  if (!agendaId || typeof localStorage === 'undefined') return null;
  const exactKey = `${LOCAL_STORAGE_PREFIX}${agendaId}`;
  let bestExact: (VisitReportData & { updatedAtMs?: number }) | null = null;
  try {
    const raw = localStorage.getItem(exactKey);
    if (raw) {
      const parsedExact = filterReportWithTombstones(JSON.parse(raw));
      if (isVisitReportCompatibleWithAgenda(parsedExact, hint)) {
        bestExact = parsedExact;
        if (computeVisitReportRichness(bestExact) > 0) {
          return { report: bestExact, sourceDraftKey: exactKey };
        }
      }
    }
  } catch {
    // ignore parse error
  }

  if (hint) {
    let bestFallback: { report: VisitReportData & { updatedAtMs?: number }; sourceDraftKey: string; richness: number; ts: number } | null = null;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(LOCAL_STORAGE_PREFIX) || key === OFFLINE_VISIT_QUEUE_KEY) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        try {
          const parsed = filterReportWithTombstones(JSON.parse(raw));
          if (!isVisitReportMatchingHint(parsed, hint)) continue;
          const richness = computeVisitReportRichness(parsed);
          if (richness <= 0) continue;
          const ts = Number(parsed.updatedAtMs || 0);
          if (
            !bestFallback ||
            richness > bestFallback.richness ||
            (richness === bestFallback.richness && ts > bestFallback.ts)
          ) {
            bestFallback = { report: parsed, sourceDraftKey: key, richness, ts };
          }
        } catch {
          // ignore invalid JSON entry
        }
      }
    } catch {
      // ignore localStorage iteration error
    }
    if (bestFallback) {
      return { report: bestFallback.report, sourceDraftKey: bestFallback.sourceDraftKey };
    }
  }

  return bestExact ? { report: bestExact, sourceDraftKey: exactKey } : null;
}

/**
 * Push an active visit report to the Cloud Vault for instant cross-device continuity
 * - Saves locally immediately (localStorage + IndexedDB) with 0ms latency
 * - Pushes single item directly to Cloudflare D1 Edge SQLite (~200ms)
 * - Fires background backup to Google Apps Script Hidden Vault
 */
export async function pushVisitReportToCloud(report: VisitReportData): Promise<boolean> {
  if (!report || !report.agendaId) return false;

  const agendaKey = String(report.agendaId);
  const myPushSeq = (latestPushSeqByAgenda.get(agendaKey) || 0) + 1;
  latestPushSeqByAgenda.set(agendaKey, myPushSeq);

  const nowMs = report.updatedAtMs || Date.now();
  const sanitized = sanitizeReportForCloud(report);
  const enrichedReport: VisitReportData & { id: string; updatedAtMs: number } = {
    ...filterReportWithTombstones(sanitized),
    id: report.id || `report-${report.agendaId}`,
    agendaId: agendaKey,
    updatedAtMs: nowMs,
  };

  // 1. Instant local persistence & multi-tab broadcast (0ms latency)
  // Always persist heavy base64 photos to IndexedDB & keep localStorage lightweight (~2 KB stub)
  cacheVisitReportSafelyToLocal(enrichedReport);

  broadcastVisitUpdateLocally(enrichedReport);

  // Update memory cache ONLY if already populated (never poison null cache into a 1-item list!)
  if (cachedReportsList) {
    const filtered = cachedReportsList.filter(
      (r) => String(r.agendaId) !== agendaKey && String(r.id) !== String(enrichedReport.id)
    );
    cachedReportsList = [enrichedReport, ...filtered];
  }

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

  // CRITICAL STALE-PUSH GUARD:
  // Photo offloading can take 5-25s while the user continues typing captions & observations.
  // If a newer push has already superseded this call, NEVER overwrite local cache, D1, or GAS
  // with this older snapshot (its uploaded photo URLs are already cached in uploadedPhotoCache!).
  if (latestPushSeqByAgenda.get(agendaKey) !== myPushSeq) {
    return true;
  }

  if (cloudReport !== enrichedReport) {
    cacheVisitReportSafelyToLocal(cloudReport);
    if (cachedReportsList) {
      const filtered = cachedReportsList.filter(
        (r) => String(r.agendaId) !== agendaKey && String(r.id) !== String(cloudReport.id)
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
        calibrateServerClockFromHeader(res.headers.get('date'));
        const json = await res.json().catch(() => null);
        if (json && json.status === 'ERROR') {
          inspectD1ErrorPayload(500, String(json.message || ''), {
            action: 'db_save_item',
            collection: D1_REPORTS_COLLECTION,
          });
        } else if (json && json.status === 'SUCCESS') {
          clearD1QuotaCooldown();
          d1Success = true;
          notifyMonitoringSheetVisitDraft(cloudReport);
        }
      } else {
        const errText = await res.text().catch(() => '');
        inspectD1ErrorPayload(res.status, errText, {
          action: 'db_save_item',
          collection: D1_REPORTS_COLLECTION,
        });
      }
    } catch (err) {
      console.warn('pushVisitReportToCloud D1 warning:', err);
    }
  }

  // 5. Redundancy to Google Apps Script Hidden Vault:
  // IMPORTANT: GAS_VAULT_API_URL only supports db_save_collection (NOT db_save_item, which
  // falls through to default sendReport and creates blank CA spreadsheets without saving!).
  // Only push to GAS via read-merge-write db_save_collection when D1 failed OR on final SUBMITTED.
  const shouldSyncGasCollection = !d1Success || cloudReport.status === 'SUBMITTED';
  const gasPushPromise = shouldSyncGasCollection
    ? (async (): Promise<boolean> => {
        try {
          let existing: any[] = [];
          const getRes = await fetchWithTimeout(
            `${GAS_VAULT_API_URL}?t=${Date.now()}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                action: 'db_get_collection',
                collection: GAS_VISIT_REPORTS_COLLECTION,
              }),
            },
            35_000
          );
          if (getRes.ok) {
            const getJson = await getRes.json().catch(() => null);
            if (getJson && getJson.status === 'SUCCESS' && Array.isArray(getJson.data)) {
              existing = getJson.data;
            } else {
              // Never overwrite GAS collection if read failed
              return false;
            }
          } else {
            return false;
          }

          // Re-check staleness after slow GAS read so we never overwrite newer edits!
          if (latestPushSeqByAgenda.get(agendaKey) !== myPushSeq) {
            return true;
          }

          const merged = [
            cloudReport,
            ...existing.filter(
              (r: any) =>
                r &&
                String(r.agendaId) !== String(cloudReport.agendaId) &&
                String(r.id) !== String(cloudReport.id)
            ),
          ];

          const saveRes = await fetchWithTimeout(
            `${GAS_VAULT_API_URL}?t=${Date.now()}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                action: 'db_save_collection',
                collection: GAS_VISIT_REPORTS_COLLECTION,
                data: merged,
              }),
            },
            45_000
          );
          if (saveRes.ok) {
            const json = await saveRes.json().catch(() => null);
            return Boolean(json && json.status === 'SUCCESS' && json.action === 'db_save_collection');
          }
        } catch (err) {
          console.warn('[VisitSync] GAS background sync gagal:', err instanceof Error ? err.message : String(err));
        }
        return false;
      })()
    : Promise.resolve(false);

  if (d1Success) {
    return true;
  }
  return await gasPushPromise;
}

/**
 * Fast synchronous-like flush to Cloud during beforeunload / pagehide / tab close.
 * CRITICAL: Only bumps latestPushSeqByAgenda when a keepalive payload ACTUALLY fits (<48 KB)
 * and gets dispatched. If payload has un-uploaded Base64 photos (>=48 KB), we enqueue a stub
 * in OFFLINE_VISIT_QUEUE_KEY and let any in-flight pushVisitReportToCloud upload complete!
 */
export function flushVisitReportImmediate(report: VisitReportData & { updatedAtMs?: number }): void {
  if (!report || !report.agendaId) return;
  const agendaKey = String(report.agendaId);
  const nowMs = report.updatedAtMs || Date.now();

  // Synchronously swap any Base64 photo whose public Drive URL is already cached in memory
  // so keepalive payloads stay tiny (<48 KB) and reliably land in D1 during page reload!
  const swapCachedUrl = (val?: string): string | undefined => {
    if (!val || !isHeavyInlinePhoto(val)) return val;
    const hit = uploadedPhotoCache.get(photoFingerprint(val));
    return hit?.imageUrl || val;
  };
  const swapPhotoList = (list?: EvidencePhoto[]): EvidencePhoto[] | undefined => {
    if (!Array.isArray(list)) return list;
    return list.map((p) => {
      if (!isHeavyInlinePhoto(p.photoUrl)) return p;
      const hit = uploadedPhotoCache.get(photoFingerprint(p.photoUrl));
      if (!hit?.imageUrl) return { ...p, rawPhotoUrl: undefined };
      return {
        ...p,
        photoUrl: hit.imageUrl,
        rawPhotoUrl: undefined,
        driveFileId: hit.driveFileId || p.driveFileId,
        driveUrl: hit.driveUrl || p.driveUrl,
      };
    });
  };

  const enrichedReport: VisitReportData & { id: string; agendaId: string; updatedAtMs: number } = {
    ...report,
    id: report.id || `report-${report.agendaId}`,
    agendaId: String(report.agendaId),
    updatedAtMs: nowMs,
    storeFrontPhoto: swapCachedUrl(report.storeFrontPhoto) || '',
    qscSheetPhoto: swapCachedUrl(report.qscSheetPhoto) || '',
    qscSheetTop: swapCachedUrl(report.qscSheetTop) || '',
    qscSheetBottom: swapCachedUrl(report.qscSheetBottom) || '',
    evidencePhotos: swapPhotoList(report.evidencePhotos) || [],
    caPhotos: swapPhotoList(report.caPhotos) || [],
  };

  // Immediate safe local persistence (including persisting any newly captured heavy photos to IDB!)
  cacheVisitReportSafelyToLocal(enrichedReport);

  const enqueueForLaterFlush = () => {
    try {
      if (typeof localStorage === 'undefined') return;
      const rawQueue = localStorage.getItem(OFFLINE_VISIT_QUEUE_KEY);
      const queue: Record<string, any> = rawQueue ? JSON.parse(rawQueue) : {};
      const existingQueued = queue[agendaKey];
      if (!existingQueued || Number(existingQueued.updatedAtMs || 0) <= nowMs) {
        queue[agendaKey] = buildLightVisitReportStub(enrichedReport);
        localStorage.setItem(OFFLINE_VISIT_QUEUE_KEY, JSON.stringify(queue));
      }
    } catch {
      // ignore quota error
    }
  };

  // Send keepalive fetch directly to Cloudflare D1 ONLY when payload fits (<48 KB)
  let dispatchedKeepalive = false;
  if (typeof navigator !== 'undefined' && navigator.onLine && !isD1QuotaExhausted()) {
    try {
      const payloadStr = JSON.stringify({
        action: 'db_save_item',
        collection: D1_REPORTS_COLLECTION,
        item: enrichedReport,
      });

      if (payloadStr.length < KEEP_ALIVE_MAX_BYTES) {
        // Only advance sequence counter when keepalive is actually dispatched!
        latestPushSeqByAgenda.set(agendaKey, (latestPushSeqByAgenda.get(agendaKey) || 0) + 1);
        if (typeof fetch !== 'undefined') {
          fetch(CLOUDFLARE_D1_API_URL, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: payloadStr,
            keepalive: true,
          }).catch(() => {});
          dispatchedKeepalive = true;
        } else if (navigator.sendBeacon) {
          const blob = new Blob([payloadStr], { type: 'application/json' });
          dispatchedKeepalive = navigator.sendBeacon(CLOUDFLARE_D1_API_URL, blob);
        }
      }
    } catch {
      // fall through to offline queue
    }
  }

  if (!dispatchedKeepalive) {
    enqueueForLaterFlush();
  }
}

/**
 * Flush any queued offline visit reports to Cloud Vault (rehydrating '__IDB__' photo placeholders from IndexedDB first!)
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
      const stub = queue[agendaId];
      if (!stub) {
        delete queue[agendaId];
        continue;
      }
      // Rehydrate any '__IDB__' placeholders from IndexedDB so we NEVER push literal '__IDB__' strings to Cloudflare D1!
      const idbPhotos = await loadVisitPhotosFromIdb(`${LOCAL_STORAGE_PREFIX}${agendaId}`).catch(() => null);
      const rehydrateList = (
        list?: EvidencePhoto[],
        idbList?: EvidencePhoto[]
      ): EvidencePhoto[] | undefined => {
        if (!Array.isArray(list)) return list;
        const map = new Map<string, EvidencePhoto>();
        if (Array.isArray(idbList)) {
          for (const ip of idbList) if (ip?.id) map.set(ip.id, ip);
        }
        return list.map((p) => {
          const hit = map.get(p.id);
          return {
            ...p,
            photoUrl:
              p.photoUrl === '__IDB__'
                ? (hit?.photoUrl && hit.photoUrl !== '__IDB__' ? hit.photoUrl : '')
                : p.photoUrl,
            rawPhotoUrl:
              p.rawPhotoUrl === '__IDB__'
                ? (hit?.rawPhotoUrl && hit.rawPhotoUrl !== '__IDB__' ? hit.rawPhotoUrl : undefined)
                : p.rawPhotoUrl,
          };
        });
      };
      const rehydrated: VisitReportData = {
        ...stub,
        storeFrontPhoto:
          stub.storeFrontPhoto === '__IDB__'
            ? (idbPhotos?.storeFrontPhoto && idbPhotos.storeFrontPhoto !== '__IDB__' ? idbPhotos.storeFrontPhoto : '')
            : stub.storeFrontPhoto,
        qscSheetPhoto:
          stub.qscSheetPhoto === '__IDB__'
            ? (idbPhotos?.qscSheetPhoto && idbPhotos.qscSheetPhoto !== '__IDB__' ? idbPhotos.qscSheetPhoto : '')
            : stub.qscSheetPhoto,
        qscSheetTop:
          stub.qscSheetTop === '__IDB__'
            ? (idbPhotos?.qscSheetTop && idbPhotos.qscSheetTop !== '__IDB__' ? idbPhotos.qscSheetTop : '')
            : stub.qscSheetTop,
        qscSheetBottom:
          stub.qscSheetBottom === '__IDB__'
            ? (idbPhotos?.qscSheetBottom && idbPhotos.qscSheetBottom !== '__IDB__' ? idbPhotos.qscSheetBottom : '')
            : stub.qscSheetBottom,
        evidencePhotos: rehydrateList(stub.evidencePhotos, idbPhotos?.evidencePhotos) || [],
        caPhotos: rehydrateList(stub.caPhotos, idbPhotos?.caPhotos),
      };

      const pushedOk = await pushVisitReportToCloud(rehydrated);
      if (pushedOk) {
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
  pollIntervalMs = 45_000,
  hint?: VisitReportLookupHint | (() => VisitReportLookupHint | undefined)
): () => void {
  let isSubscribed = true;
  const resolveHint = (): VisitReportLookupHint | undefined =>
    typeof hint === 'function' ? hint() : hint;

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
        const filtered = filterReportWithTombstones(event.data.report);
        if (isVisitReportCompatibleWithAgenda(filtered, resolveHint())) {
          onRemoteUpdate(filtered);
        }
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
      const cloudReport = await fetchVisitReportFromCloud(agendaId, !isD1QuotaExhausted(), resolveHint());
      if (!isSubscribed || !cloudReport) return;

      const remoteMs = cloudReport.updatedAtMs || 0;
      const currentMs = getCurrentUpdatedAtMs();

      // If remote has newer data than local
      if (remoteMs > currentMs) {
        onRemoteUpdate(filterReportWithTombstones(cloudReport));
      }
    } catch (err) {
      console.warn('[VisitSync] Polling laporan cloud gagal:', err instanceof Error ? err.message : String(err));
    }
  };

  // 3. Periodic interval (minimum 60s to protect D1 & mobile battery/radio)
  const safePollMs = Math.max(60_000, pollIntervalMs);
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
