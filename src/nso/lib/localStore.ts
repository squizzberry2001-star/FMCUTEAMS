import { DEFAULT_STORE_PIN, ReportData, StoreHistoryItem } from './types';
import {
  DEFAULT_PRODUCT_MASTER,
  isBuiltInDefaultProductId,
  mergeProductMasters,
  productMasterDedupKey,
} from './productMaster';
import { getLiveProductMasterSnapshot } from './liveProductMaster';
import { DEFAULT_READINESS_ITEMS } from './preparationChecklist';

const HISTORY_KEY = 'regional-bestie-nso-history';
const REPORT_PREFIX = 'regional-bestie-nso-report:';
const MAX_LOCALSTORAGE_REPORTS = 3;

const IDB_NAME = 'fmcu_nso_local_db_v1';
const IDB_VERSION = 1;
const IDB_STORE_REPORTS = 'reports';

const defaultProductMasterKeys = new Set(DEFAULT_PRODUCT_MASTER.map((item) => productMasterDedupKey(item)));
const defaultReadinessMap = new Map(DEFAULT_READINESS_ITEMS.map((item) => [item.id, item]));

// Tier 1: Fast in-memory cache so synchronous reads/writes NEVER fail even when localStorage is full
const memoryReports = new Map<string, ReportData>();
let memoryHistory: StoreHistoryItem[] | null = null;

function normalizeStoredPin(value?: string) {
  const pin = String(value ?? '').replace(/\D/g, '');
  return pin || DEFAULT_STORE_PIN;
}

function normalizeHistoryItem(item: StoreHistoryItem): StoreHistoryItem {
  return { ...item, accessCode: normalizeStoredPin(item.accessCode) };
}

function normalizeReportPin(report: ReportData): ReportData {
  return { ...report, accessCode: normalizeStoredPin(report.accessCode) };
}

// ============================================================================
// Tier 2: IndexedDB High-Capacity Persistence (100MB+ capacity on Mobile & Desktop)
// ============================================================================
let idbPromise: Promise<IDBDatabase | null> | null = null;

function openNsoIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (idbPromise) return idbPromise;

  idbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_REPORTS)) {
          db.createObjectStore(IDB_STORE_REPORTS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return idbPromise;
}

async function idbPutReport(report: ReportData): Promise<void> {
  const db = await openNsoIdb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE_REPORTS, 'readwrite');
      tx.objectStore(IDB_STORE_REPORTS).put(report);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // ignore IDB write errors
  }
}

async function idbDeleteReport(id: string): Promise<void> {
  const db = await openNsoIdb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE_REPORTS, 'readwrite');
      tx.objectStore(IDB_STORE_REPORTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // ignore
  }
}

async function idbClearReports(): Promise<void> {
  const db = await openNsoIdb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE_REPORTS, 'readwrite');
      tx.objectStore(IDB_STORE_REPORTS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // ignore
  }
}

async function hydrateMemoryFromIdb(): Promise<void> {
  const db = await openNsoIdb();
  if (!db) return;
  try {
    const all = await new Promise<ReportData[]>((resolve) => {
      const tx = db.transaction(IDB_STORE_REPORTS, 'readonly');
      const req = tx.objectStore(IDB_STORE_REPORTS).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as ReportData[]) : []);
      req.onerror = () => resolve([]);
    });
    all.forEach((raw) => {
      if (!raw?.id) return;
      const normalized = normalizeReportPin(raw);
      const existing = memoryReports.get(normalized.id);
      if (!existing || String(normalized.updatedAt || '') >= String(existing.updatedAt || '')) {
        memoryReports.set(normalized.id, normalized);
      }
    });
  } catch {
    // ignore
  }
}

// ============================================================================
// Tier 3: Ultra-Compact Self-Healing localStorage Helpers
// Strips default catalogs (auto-restored by syncCrewDependentRows) and raw Base64
// so each NSO report shrinks by ~90% (from 500KB-3MB down to ~5-20KB).
// ============================================================================
function stripInlineBase64Url(value?: string): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('data:')) return '';
  return trimmed;
}

function compactReportForLocalStorage(report: ReportData): ReportData {
  // 1. Keep only custom-uploaded products (live Google Sheet & DEFAULT_PRODUCT_MASTER are auto-restored on read)
  const liveKeys = new Set(getLiveProductMasterSnapshot().map((item) => productMasterDedupKey(item)));
  const customProductMaster = (report.productMaster ?? []).filter((item) => {
    if (isBuiltInDefaultProductId(item.id)) return false;
    const key = productMasterDedupKey(item);
    return !defaultProductMasterKeys.has(key) && !liveKeys.has(key);
  });

  // 2. Keep only touched/custom readiness items (DEFAULT_READINESS_ITEMS are auto-restored on read)
  const modifiedReadiness = (report.readinessChecklist ?? []).filter((item) => {
    const def = defaultReadinessMap.get(item.id);
    if (!def) return true;
    return (
      Boolean(item.checked) !== Boolean(def.checked) ||
      (item.status || 'Pending') !== (def.status || 'Pending') ||
      Boolean(item.action && item.action !== def.action) ||
      Boolean(item.note && item.note !== def.note) ||
      item.qty !== def.qty ||
      item.name !== def.name ||
      item.area !== def.area ||
      item.section !== def.section
    );
  });

  // 3. Strip inline data:image base64 strings from localStorage (full report stays in Memory + IndexedDB)
  const cleanUrls = (arr?: string[]) =>
    (arr ?? []).map((u) => stripInlineBase64Url(u)).filter(Boolean);

  return {
    ...report,
    productMaster: customProductMaster,
    readinessChecklist: modifiedReadiness,
    general: {
      ...report.general,
      coverPhotoUrl: stripInlineBase64Url(report.general?.coverPhotoUrl),
    },
    documentationPhotos: cleanUrls(report.documentationPhotos),
    layoutCounterPhotos: cleanUrls(report.layoutCounterPhotos),
    planogramPhotos: cleanUrls(report.planogramPhotos),
    crews: (report.crews ?? []).map((crew) => ({
      ...crew,
      photoUrl: stripInlineBase64Url(crew.photoUrl),
      groomingPhotoUrl: stripInlineBase64Url(crew.groomingPhotoUrl),
    })),
  };
}

/**
 * Evict oldest NSO report caches from localStorage to reclaim quota without touching
 * FMCU Teams auth/schedule/visit keys. Keeps `keepId` if provided.
 */
export function evictNsoLocalStorageReports(keepId?: string, maxToKeep = 0): number {
  if (typeof window === 'undefined') return 0;
  try {
    const entries: { key: string; id: string; updatedAt: string; size: number }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(REPORT_PREFIX)) continue;
      const id = key.slice(REPORT_PREFIX.length);
      if (keepId && id === keepId) continue;
      const raw = localStorage.getItem(key) ?? '';
      let updatedAt = '';
      try {
        const parsed = JSON.parse(raw) as Partial<ReportData>;
        updatedAt = String(parsed?.updatedAt ?? '');
      } catch {
        updatedAt = '';
      }
      entries.push({ key, id, updatedAt, size: raw.length });
    }

    // Oldest first (tie-break: largest first so bloated entries clear immediately)
    entries.sort((a, b) => {
      const cmp = a.updatedAt.localeCompare(b.updatedAt);
      if (cmp !== 0) return cmp;
      return b.size - a.size;
    });

    const removeCount = Math.max(0, entries.length - maxToKeep);
    for (let i = 0; i < removeCount; i++) {
      try {
        localStorage.removeItem(entries[i].key);
      } catch {
        // ignore
      }
    }
    return removeCount;
  } catch {
    return 0;
  }
}

function safeLocalStorageSet(key: string, value: string, keepReportId?: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    // Reclaim stale NSO report caches first, then retry once
    evictNsoLocalStorageReports(keepReportId, 1);
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      evictNsoLocalStorageReports(keepReportId, 0);
      try {
        localStorage.setItem(key, value);
        return true;
      } catch {
        // Still full (e.g. private mode or other origin data): silently rely on Memory + IndexedDB + Firebase
        return false;
      }
    }
  }
}

// One-time self-healing cleanup on boot: migrates existing bloated localStorage NSO reports into IndexedDB
// and compacts/prunes localStorage so previously-full mobile devices recover immediately without clearing browser cache!
let bootCleaned = false;
function healLegacyLocalStorageOnce() {
  if (bootCleaned || typeof window === 'undefined') return;
  bootCleaned = true;

  void hydrateMemoryFromIdb();

  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(REPORT_PREFIX)) keys.push(k);
    }

    for (const key of keys) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      // Only touch bloated entries (> 60KB) to compact & back up into IndexedDB
      if (raw.length > 60_000) {
        try {
          const parsed = normalizeReportPin(JSON.parse(raw) as ReportData);
          if (parsed?.id) {
            memoryReports.set(parsed.id, parsed);
            void idbPutReport(parsed);
            const compactStr = JSON.stringify(compactReportForLocalStorage(parsed));
            if (compactStr.length < raw.length) {
              try {
                localStorage.setItem(key, compactStr);
              } catch {
                localStorage.removeItem(key);
              }
            }
          }
        } catch {
          // Corrupted oversized entry
          try {
            localStorage.removeItem(key);
          } catch {
            // ignore
          }
        }
      }
    }

    // Keep localStorage lean with at most MAX_LOCALSTORAGE_REPORTS cached NSO stores
    evictNsoLocalStorageReports(undefined, MAX_LOCALSTORAGE_REPORTS);
  } catch {
    // ignore storage access errors
  }
}

if (typeof window !== 'undefined') {
  healLegacyLocalStorageOnce();
}

// ============================================================================
// Public Backwards-Compatible Local Store API
// ============================================================================
export function getHistory(): StoreHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (raw) {
      const parsed = (JSON.parse(raw) as StoreHistoryItem[]).map(normalizeHistoryItem);
      memoryHistory = parsed;
      return parsed;
    }
  } catch {
    // fall through to memory cache
  }
  return memoryHistory ? [...memoryHistory] : [];
}

export function saveHistory(items: StoreHistoryItem[]) {
  if (typeof window === 'undefined') return;
  const normalized = items.map(normalizeHistoryItem);
  memoryHistory = normalized;
  safeLocalStorageSet(HISTORY_KEY, JSON.stringify(normalized));
}

export function upsertHistory(report: ReportData) {
  const items = getHistory().filter((item) => item.id !== report.id);
  items.unshift({
    id: report.id,
    storeName: report.storeName,
    storeKey: report.storeKey,
    audienceToken: report.audienceToken,
    accessCode: normalizeStoredPin(report.accessCode),
    facilitator: String(report.general?.facilitator ?? '').trim(),
    facilitator2: String(report.general?.facilitator2 ?? '').trim(),
    updatedAt: report.updatedAt,
  });
  saveHistory(items);
}

function expandCompactedReport(report: ReportData): ReportData {
  const normalized = normalizeReportPin(report);

  // Re-hydrate live Google Sheet / DEFAULT_PRODUCT_MASTER entries + preserve custom uploads
  const mergedMaster = mergeProductMasters(getLiveProductMasterSnapshot(), normalized.productMaster);

  // Re-hydrate unchanged DEFAULT_READINESS_ITEMS (respecting deletedReadinessIds)
  const deletedReadiness = new Set(normalized.deletedReadinessIds ?? []);
  const existingReadiness = Array.isArray(normalized.readinessChecklist) ? normalized.readinessChecklist : [];
  const existingReadinessMap = new Map(existingReadiness.map((item) => [item.id, item]));
  const mergedDefaults = DEFAULT_READINESS_ITEMS.filter((def) => !deletedReadiness.has(def.id)).map((def) => ({
    ...def,
    ...(existingReadinessMap.get(def.id) ?? {}),
  }));
  const customReadiness = existingReadiness.filter(
    (item) => !defaultReadinessMap.has(item.id) && !deletedReadiness.has(item.id)
  );

  return {
    ...normalized,
    productMaster: mergedMaster,
    readinessChecklist: [...mergedDefaults, ...customReadiness],
  };
}

export function getReport(id: string): ReportData | null {
  if (typeof window === 'undefined') return null;
  const mem = memoryReports.get(id);
  if (mem) return mem;
  try {
    const raw = localStorage.getItem(`${REPORT_PREFIX}${id}`);
    if (!raw) return null;
    const parsed = expandCompactedReport(JSON.parse(raw) as ReportData);
    memoryReports.set(id, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function saveReport(report: ReportData) {
  if (typeof window === 'undefined') return;
  const next = normalizeReportPin({
    ...report,
    updatedAt: report.updatedAt || new Date().toISOString(),
  });

  // 1. Save full report immediately to Tier 1 (Memory) & Tier 2 (IndexedDB — 100MB+ quota)
  memoryReports.set(report.id, next);
  void idbPutReport(next);

  // 2. Save ultra-compact delta copy to Tier 3 (localStorage) with automatic eviction & zero blocking alert popups
  const compact = compactReportForLocalStorage(next);
  try {
    const serialized = JSON.stringify(compact);
    const saved = safeLocalStorageSet(`${REPORT_PREFIX}${report.id}`, serialized, report.id);
    if (saved) {
      // Keep localStorage clean so future saves never accumulate megabytes of old stores
      evictNsoLocalStorageReports(report.id, MAX_LOCALSTORAGE_REPORTS - 1);
    }
  } catch (err) {
    console.warn('NSO localStorage cache skipped (safely stored in IndexedDB & Cloud):', err);
  }

  upsertHistory(next);
}

export function deleteReport(id: string) {
  if (typeof window === 'undefined') return;
  memoryReports.delete(id);
  void idbDeleteReport(id);
  try {
    localStorage.removeItem(`${REPORT_PREFIX}${id}`);
  } catch {
    // ignore
  }
  saveHistory(getHistory().filter((item) => item.id !== id));
}

export function findReportByToken(token: string): ReportData | null {
  for (const cached of memoryReports.values()) {
    if (cached.audienceToken === token) return cached;
  }
  const item = getHistory().find((history) => history.audienceToken === token);
  return item ? getReport(item.id) : null;
}

export function clearAllLocalData() {
  if (typeof window === 'undefined') return;
  memoryReports.clear();
  memoryHistory = [];
  void idbClearReports();
  try {
    getHistory().forEach((item) => localStorage.removeItem(`${REPORT_PREFIX}${item.id}`));
    evictNsoLocalStorageReports(undefined, 0);
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // ignore
  }
}
