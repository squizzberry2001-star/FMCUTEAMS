import { ScheduleAgenda, ScheduleCategory, User } from '../types';
import { MasterStore, getBestieByStoreCode, getMasterStores } from '../data/masterStoresData';

// ============================================================================
// CROSS-DEVICE REAL-TIME CLOUD SCHEDULE, USER & MASTER STORE SYNC SERVICE
// Primary Engine : Cloudflare D1 Edge SQLite (~20ms latency, 5M reads/day)
// Backup Vault   : Google Apps Script Hidden Vault on Google Drive
// Local Instant  : BroadcastChannel + Storage Event (0ms multi-tab sync)
// ============================================================================

export const CLOUDFLARE_D1_API_URL = 'https://fmcuonegatesystem-edge-api.pages.dev/api';
export const GAS_VAULT_API_URL =
  'https://script.google.com/macros/s/AKfycbxC29L4Cb3NNvUl4IRe0MGDnrluvCvv1neuTjQieA8j7C4n7zgGfQ3dMA8SLXYBG0AWtw/exec';

const DELETED_AGENDA_IDS_KEY = 'fmcu_deleted_agenda_ids_v5';
const SCHEDULE_WRITE_LOCK_KEY = 'fmcu_schedule_write_protect_until_v1';
const PENDING_SCHEDULES_QUEUE_KEY = 'fmcu_pending_schedules_queue_v1';
const D1_QUOTA_COOLDOWN_KEY = 'fmcu_d1_quota_cooldown_until_v2';
const D1_SCHEDULES_BULK_COOLDOWN_KEY = 'fmcu_d1_schedules_bulk_cooldown_until_v1';

const SCHEDULES_IDB_NAME = 'fmcu_schedules_durable_db_v1';
const SCHEDULES_IDB_STORE = 'kv';
const SCHEDULES_IDB_AGENDAS_KEY = 'agendas_master';
const SCHEDULES_IDB_USERS_KEY = 'users_master';

const MASTER_STORES_COLLECTION = 'stores'; // Cloudflare D1 only allows 'schedules', 'users', 'reports', 'stores'
const GAS_MASTER_STORES_META_COLLECTION = 'master_stores_meta';
const MASTER_STORES_CHUNK_SIZE = 200; // Fallback chunk size if db_save_collection hits size limits
const KEEP_ALIVE_MAX_BYTES = 48_000; // Browser fetch keepalive hard cap is 64 KiB
const GAS_BACKGROUND_GRACE_MS = 1_800; // Do not stall Admin UI spinner for slow GAS Drive writes after D1 succeeds

// ============================================================================
// CLOUDFLARE D1 QUOTA CIRCUIT BREAKER
// Prevents hammering D1 (HTTP 500 daily row read limit) and routes immediately
// to GAS Vault with 0ms penalty until D1 quota resets.
// ============================================================================
let d1QuotaCooldownUntilMs = 0;
let d1SchedulesBulkCooldownUntilMs = 0;

export function isD1SchedulesBulkBypassed(): boolean {
  const now = Date.now();
  if (now < d1SchedulesBulkCooldownUntilMs) return true;
  if (typeof localStorage !== 'undefined') {
    try {
      const stored = Number(localStorage.getItem(D1_SCHEDULES_BULK_COOLDOWN_KEY) || '0');
      if (stored > now) {
        d1SchedulesBulkCooldownUntilMs = stored;
        return true;
      }
      if (stored > 0 && stored <= now) {
        localStorage.removeItem(D1_SCHEDULES_BULK_COOLDOWN_KEY);
      }
    } catch {
      // ignore
    }
  }
  return false;
}

export function markD1SchedulesBulkBypassed(reason = ''): void {
  const until = Date.now() + 15 * 60 * 1000; // 15 min bypass ONLY for bulk schedules collection reads/writes
  if (until > d1SchedulesBulkCooldownUntilMs) {
    d1SchedulesBulkCooldownUntilMs = until;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(D1_SCHEDULES_BULK_COOLDOWN_KEY, String(until));
      } catch {
        // ignore
      }
    }
    console.warn(
      '[FMCU CloudSync] Cloudflare D1 bulk schedules bypassed for 15m (routing schedules to GAS Vault; reports/users/stores stay on D1).',
      reason ? reason.slice(0, 140) : ''
    );
  }
}

export function isD1QuotaExhausted(): boolean {
  const now = Date.now();
  if (now < d1QuotaCooldownUntilMs) return true;
  if (typeof localStorage !== 'undefined') {
    try {
      const stored = Number(localStorage.getItem(D1_QUOTA_COOLDOWN_KEY) || '0');
      if (stored > now) {
        d1QuotaCooldownUntilMs = stored;
        return true;
      }
      if (stored > 0 && stored <= now) {
        localStorage.removeItem(D1_QUOTA_COOLDOWN_KEY);
      }
    } catch {
      // ignore
    }
  }
  return false;
}

export function markD1QuotaExhausted(reason = '', isDailyLimit = true): void {
  const now = Date.now();
  let durationMs = 2 * 60 * 1000; // 2 min cooldown for generic 5xx
  if (isDailyLimit) {
    // Cooldown until next UTC midnight + 2 min, capped at 30 min so plan upgrades recover automatically
    const nextUtcMidnight = Date.UTC(
      new Date(now).getUTCFullYear(),
      new Date(now).getUTCMonth(),
      new Date(now).getUTCDate() + 1,
      0,
      2,
      0
    );
    durationMs = Math.min(Math.max(60_000, nextUtcMidnight - now), 30 * 60 * 1000);
  }
  const until = now + durationMs;
  if (until > d1QuotaCooldownUntilMs) {
    d1QuotaCooldownUntilMs = until;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(D1_QUOTA_COOLDOWN_KEY, String(until));
      } catch {
        // ignore
      }
    }
    console.warn(
      `[FMCU CloudSync] Cloudflare D1 bypassed for ${Math.round(durationMs / 60000)}m (routing directly to GAS Vault).`,
      reason ? reason.slice(0, 160) : ''
    );
  }
}

export function clearD1QuotaCooldown(): void {
  d1QuotaCooldownUntilMs = 0;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(D1_QUOTA_COOLDOWN_KEY);
    } catch {
      // ignore
    }
  }
}

export function inspectD1ErrorPayload(
  status: number,
  bodyText: string,
  context?: { action?: string; collection?: string }
): boolean {
  const text = String(bodyText || '');
  // Cloudflare Worker CPU resource limit (Error 1102 / HTTP 503 on large collections like 1,700+ schedules):
  // NEVER poison global D1 quota cooldown (which would block 'reports', 'users', and 'stores'!).
  const isWorkerCpuLimit =
    status === 503 ||
    /Error 1102|Worker exceeded resource limits|exceeded CPU/i.test(text);
  if (isWorkerCpuLimit) {
    if (
      context?.collection === 'schedules' &&
      (context?.action === 'db_get_collection' || context?.action === 'db_save_collection')
    ) {
      markD1SchedulesBulkBypassed(`HTTP ${status}: Worker CPU limit on schedules`);
    }
    return true;
  }

  const isDailyLimit =
    /D1_ERROR|daily row read limit|exceeded D1|quota/i.test(text) || status === 429;
  if (isDailyLimit) {
    markD1QuotaExhausted(text, true);
    return true;
  }
  if (status >= 500) {
    markD1QuotaExhausted(`HTTP ${status}: ${text}`, false);
    return true;
  }
  return false;
}

// ============================================================================
// DURABLE INDEXEDDB CACHE FOR SCHEDULES & USERS
// Immune to mobile Safari/Chrome 5 MB localStorage QuotaExceededError so
// schedules NEVER vanish on reload/reopen!
// ============================================================================
function openSchedulesIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB unavailable'));
    }
    const req = indexedDB.open(SCHEDULES_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SCHEDULES_IDB_STORE)) {
        db.createObjectStore(SCHEDULES_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export interface DurableAgendasSnapshot {
  agendas: ScheduleAgenda[];
  savedAtMs: number;
  source: 'cloud' | 'import' | 'local';
}

export async function saveAgendasToIdb(
  agendas: ScheduleAgenda[],
  source: 'cloud' | 'import' | 'local' = 'local'
): Promise<void> {
  if (!Array.isArray(agendas)) return;
  try {
    const db = await openSchedulesIdb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(SCHEDULES_IDB_STORE, 'readwrite');
      const snapshot: DurableAgendasSnapshot = {
        agendas,
        savedAtMs: Date.now(),
        source,
      };
      tx.objectStore(SCHEDULES_IDB_STORE).put(snapshot, SCHEDULES_IDB_AGENDAS_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // ignore IDB errors (e.g. private browsing)
  }
}

export async function loadAgendasFromIdb(): Promise<DurableAgendasSnapshot | null> {
  try {
    const db = await openSchedulesIdb();
    return await new Promise<DurableAgendasSnapshot | null>((resolve) => {
      const tx = db.transaction(SCHEDULES_IDB_STORE, 'readonly');
      const req = tx.objectStore(SCHEDULES_IDB_STORE).get(SCHEDULES_IDB_AGENDAS_KEY);
      req.onsuccess = () => {
        const res = req.result;
        if (res && Array.isArray(res.agendas)) {
          resolve(res as DurableAgendasSnapshot);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveUsersToIdb(users: User[]): Promise<void> {
  if (!Array.isArray(users) || users.length === 0) return;
  try {
    const db = await openSchedulesIdb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(SCHEDULES_IDB_STORE, 'readwrite');
      tx.objectStore(SCHEDULES_IDB_STORE).put({ users, savedAtMs: Date.now() }, SCHEDULES_IDB_USERS_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // ignore
  }
}

export async function loadUsersFromIdb(): Promise<User[] | null> {
  try {
    const db = await openSchedulesIdb();
    return await new Promise<User[] | null>((resolve) => {
      const tx = db.transaction(SCHEDULES_IDB_STORE, 'readonly');
      const req = tx.objectStore(SCHEDULES_IDB_STORE).get(SCHEDULES_IDB_USERS_KEY);
      req.onsuccess = () => {
        const res = req.result;
        resolve(res && Array.isArray(res.users) && res.users.length > 0 ? res.users : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export interface CloudSyncResult {
  ok: boolean;
  d1Synced: boolean;
  gasSynced: boolean;
  syncedCount: number;
  queuedOffline?: boolean;
  error?: string;
}

export interface MasterStoreMetadata {
  version: number;
  updatedAt: string;
  updatedBy: string;
  sourceFilename?: string;
  totalStores: number;
  addedCount: number;
  updatedCount: number;
  cloudSynced?: boolean;
}

export interface PendingSchedulesQueueEntry {
  agendas: ScheduleAgenda[];
  users?: User[];
  savedAtMs: number;
  d1Pending?: boolean;
  gasPending?: boolean;
}

export interface PushSchedulesOptions {
  clearDeletedTombstones?: boolean;
  replaceAll?: boolean;
  alreadyMergedWithCloud?: boolean;
  deltaAgendas?: ScheduleAgenda[];
  removedAgendaIds?: string[];
}

/**
 * Normalize any schedule date string into strict YYYY-MM-DD (tanggal, bulan, tahun)
 */
export function normalizeScheduleDateYmd(dateStr?: string | null): string {
  const raw = String(dateStr || '').trim();
  if (!raw) return '';
  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const dmyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  return raw.slice(0, 10);
}

function normalizePicMergeKey(pic?: string | null): string {
  return String(pic || '')
    .toLowerCase()
    .replace(/\([^)]+\)\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function agendaItemIdentityKey(agenda: ScheduleAgenda): string {
  const code = String(agenda.storeCode || '').trim().toUpperCase();
  if (code && !['STORE', 'NSO', 'OFF', 'CUTI', 'IZIN_SAKIT', 'AGENDA'].includes(code)) {
    return `code:${code}`;
  }
  const store = String(agenda.storeName || '').trim().toLowerCase();
  if (store) return `store:${store}`;
  return `title:${String(agenda.title || '').trim().toLowerCase()}`;
}

/**
 * Safe Auto-Merge by exact Tanggal, Bulan & Tahun (YYYY-MM-DD) + PIC:
 * - Preserves 100% of existing agendas on all other dates, months, and years.
 * - On dates included in `incomingAgendas`, only updates the PICs present in `incomingAgendas`
 *   (other PICs on the same date stay untouched, preventing partial/batch uploads from wiping teammates).
 * - Preserves live check-in / completion / kendala fields on matching (date, pic, store/title) entries.
 */
export function mergeSchedulesByDateAndPic(
  existingAgendas: ScheduleAgenda[],
  incomingAgendas: ScheduleAgenda[]
): ScheduleAgenda[] {
  const normalizedIncoming = (incomingAgendas || [])
    .filter((a) => a && a.id)
    .map((a) => {
      const ymd = normalizeScheduleDateYmd(a.date);
      const endYmd = normalizeScheduleDateYmd(a.endDate || a.date) || ymd;
      return {
        ...a,
        date: ymd || a.date,
        endDate: endYmd || a.endDate || a.date,
      };
    });

  const normalizedExisting = (existingAgendas || [])
    .filter((a) => a && a.id)
    .map((a) => {
      const ymd = normalizeScheduleDateYmd(a.date);
      const endYmd = normalizeScheduleDateYmd(a.endDate || a.date) || ymd;
      return {
        ...a,
        date: ymd || a.date,
        endDate: endYmd || a.endDate || a.date,
      };
    });

  // Track exact (YYYY-MM-DD | pic) pairs covered by incoming upload
  const incomingDatePicKeys = new Set<string>();
  for (const a of normalizedIncoming) {
    const ymd = normalizeScheduleDateYmd(a.date);
    const picKey = normalizePicMergeKey(a.pic);
    if (ymd && picKey) {
      incomingDatePicKeys.add(`${ymd}|${picKey}`);
    }
  }

  // Index existing records by (date|pic|identity) and by id so live attendance/completion is never lost on re-upload
  const existingById = new Map<string, ScheduleAgenda>();
  const existingBySlot = new Map<string, ScheduleAgenda>();
  for (const a of normalizedExisting) {
    existingById.set(String(a.id), a);
    const slotKey = `${normalizeScheduleDateYmd(a.date)}|${normalizePicMergeKey(a.pic)}|${agendaItemIdentityKey(a)}`;
    if (!existingBySlot.has(slotKey)) {
      existingBySlot.set(slotKey, a);
    }
  }

  const carryLiveFields = (incoming: ScheduleAgenda): ScheduleAgenda => {
    const incomingDate = normalizeScheduleDateYmd(incoming.date);
    const incomingPic = normalizePicMergeKey(incoming.pic);
    const incomingIdentity = agendaItemIdentityKey(incoming);
    const byIdCandidate = existingById.get(String(incoming.id));
    // Guard against legacy row-index Excel ID collisions (e.g. xl-sheet-15-0):
    // Only carry live fields from same-id record if date, PIC, AND store/title identity actually match!
    const isSameIdCompatible = Boolean(
      byIdCandidate &&
        normalizeScheduleDateYmd(byIdCandidate.date) === incomingDate &&
        normalizePicMergeKey(byIdCandidate.pic) === incomingPic &&
        agendaItemIdentityKey(byIdCandidate) === incomingIdentity
    );
    const prev =
      (isSameIdCompatible ? byIdCandidate : undefined) ||
      existingBySlot.get(`${incomingDate}|${incomingPic}|${incomingIdentity}`);
    if (!prev) return incoming;

    return {
      ...incoming,
      completed: Boolean(incoming.completed || prev.completed),
      actualIn: incoming.actualIn || prev.actualIn,
      actualOut: incoming.actualOut || prev.actualOut,
      actualInIso: incoming.actualInIso || prev.actualInIso,
      actualOutIso: incoming.actualOutIso || prev.actualOutIso,
      silentAudit: incoming.silentAudit || prev.silentAudit,
      kendala: incoming.kendala || prev.kendala,
      kendalaCategory: incoming.kendalaCategory || prev.kendalaCategory,
      kendalaReportedAt: incoming.kendalaReportedAt || prev.kendalaReportedAt,
      kendalaReportedBy: incoming.kendalaReportedBy || prev.kendalaReportedBy,
      rescheduleRequest: incoming.rescheduleRequest || prev.rescheduleRequest,
    };
  };

  // Keep ALL existing records whose (YYYY-MM-DD, PIC) is NOT being updated by incoming
  const keptExisting = normalizedExisting.filter((a) => {
    const ymd = normalizeScheduleDateYmd(a.date);
    const picKey = normalizePicMergeKey(a.pic);
    if (!ymd || !picKey) return true;
    return !incomingDatePicKeys.has(`${ymd}|${picKey}`);
  });

  // Combine with incoming (deduplicated by id, incoming wins)
  const mergedById = new Map<string, ScheduleAgenda>();
  for (const a of keptExisting) {
    mergedById.set(String(a.id), a);
  }
  for (const a of normalizedIncoming) {
    const enrichedIncoming = carryLiveFields(a);
    mergedById.set(String(enrichedIncoming.id), enrichedIncoming);
  }

  return Array.from(mergedById.values()).sort((a, b) => {
    const dCmp = normalizeScheduleDateYmd(a.date).localeCompare(normalizeScheduleDateYmd(b.date));
    if (dCmp !== 0) return dCmp;
    const tCmp = String(a.time || '').localeCompare(String(b.time || ''));
    if (tCmp !== 0) return tCmp;
    return String(a.pic || '').localeCompare(String(b.pic || ''));
  });
}

// ============================================================================
// WRITE-PROTECTION & OFFLINE RETRY QUEUE (Prevents 5s polling overwrite race)
// ============================================================================
let isBulkWriteInFlight = false;
let isGasBackupInFlight = false;
let inMemoryWriteProtectUntilMs = 0;
let isFlushingPendingQueue = false;

export function markScheduleWriteProtection(durationMs = 20_000): void {
  const until = Date.now() + Math.max(1000, durationMs);
  inMemoryWriteProtectUntilMs = Math.max(inMemoryWriteProtectUntilMs, until);
  if (typeof localStorage !== 'undefined') {
    try {
      const existing = Number(localStorage.getItem(SCHEDULE_WRITE_LOCK_KEY) || '0');
      localStorage.setItem(SCHEDULE_WRITE_LOCK_KEY, String(Math.max(existing, until)));
    } catch {
      // ignore storage errors
    }
  }
}

export function clearScheduleWriteProtection(): void {
  inMemoryWriteProtectUntilMs = 0;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(SCHEDULE_WRITE_LOCK_KEY);
    } catch {
      // ignore
    }
  }
}

export function getPendingSchedulesQueue(): PendingSchedulesQueueEntry | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PENDING_SCHEDULES_QUEUE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.agendas)) {
      return parsed as PendingSchedulesQueueEntry;
    }
  } catch {
    // ignore
  }
  return null;
}

function savePendingSchedulesQueue(entry: PendingSchedulesQueueEntry): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PENDING_SCHEDULES_QUEUE_KEY, JSON.stringify(entry));
  } catch (err) {
    console.warn('Failed to persist pending schedules queue:', err);
  }
}

export function clearPendingSchedulesQueue(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(PENDING_SCHEDULES_QUEUE_KEY);
  } catch {
    // ignore
  }
}

const PENDING_SCHEDULE_LOCK_MAX_TTL_MS = 15 * 60_000; // Never lock cloud reads indefinitely (>15 min)

export function isScheduleSyncProtected(): boolean {
  if (isBulkWriteInFlight) return true;
  const now = Date.now();
  if (now < inMemoryWriteProtectUntilMs) return true;
  if (typeof localStorage !== 'undefined') {
    try {
      const storedUntil = Number(localStorage.getItem(SCHEDULE_WRITE_LOCK_KEY) || '0');
      if (now < storedUntil) return true;
    } catch {
      // ignore
    }
  }
  const pending = getPendingSchedulesQueue();
  if (pending !== null) {
    // If GAS already succeeded and only D1 is pending while D1 quota is exhausted,
    // GAS is already authoritative — allow normal reads from GAS instead of locking forever!
    if (pending.d1Pending && !pending.gasPending && isD1QuotaExhausted()) {
      return false;
    }
    // Safety cap: if a pending queue is older than 15 minutes, stop freezing cloud reads!
    if (pending.savedAtMs && now - pending.savedAtMs > PENDING_SCHEDULE_LOCK_MAX_TTL_MS) {
      return false;
    }
    return true;
  }
  return false;
}

export async function flushPendingSchedulesQueue(): Promise<CloudSyncResult | null> {
  if (isFlushingPendingQueue || isBulkWriteInFlight || isGasBackupInFlight) return null;
  const pending = getPendingSchedulesQueue();
  if (!pending) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  // If ONLY D1 is pending (GAS already succeeded!):
  // - Never hammer D1 while D1 quota cooldown is active!
  // - Never waste bandwidth re-writing GAS redundantly!
  if (pending.d1Pending && !pending.gasPending) {
    if (isD1QuotaExhausted() || isD1SchedulesBulkBypassed()) {
      return null;
    }
    if (Date.now() - (pending.savedAtMs || 0) < 30_000) {
      return null;
    }
    // syncSchedulesToD1Delta diffs against live D1 and only upserts changed rows,
    // so even >150 agendas resolve cleanly without permanent deadlock!
    isFlushingPendingQueue = true;
    try {
      const enriched = pending.agendas.map(enrichAgendaForCloud);
      const d1Ok = await syncSchedulesToD1Delta(enriched, { replaceAll: false });
      if (d1Ok) {
        clearPendingSchedulesQueue();
      } else {
        // Bump savedAtMs so we don't spin every tick
        savePendingSchedulesQueue({ ...pending, savedAtMs: Date.now() });
      }
      return {
        ok: true,
        d1Synced: d1Ok,
        gasSynced: true,
        syncedCount: pending.agendas.length,
      };
    } finally {
      isFlushingPendingQueue = false;
    }
  }

  // Avoid hammering GAS if D1 already synced and GAS just recently attempted
  if (!pending.d1Pending && pending.gasPending && Date.now() - (pending.savedAtMs || 0) < 20_000) {
    return null;
  }

  isFlushingPendingQueue = true;
  try {
    if (!pending.d1Pending && pending.gasPending) {
      isGasBackupInFlight = true;
      try {
        const enriched = pending.agendas.map(enrichAgendaForCloud);
        const importedIds = new Set(pending.agendas.map((a) => String(a.id)));
        await cleanGasTombstonesForIds(importedIds, false);
        const gasOk = await pushCollectionWithFallback(GAS_VAULT_API_URL, 'schedules', enriched, {
          disablePerItemFallback: true,
          maxDirectCollectionBytes: 15_000_000,
          timeoutMs: 45_000,
        });
        if (gasOk) {
          clearPendingSchedulesQueue();
        } else {
          savePendingSchedulesQueue({ ...pending, savedAtMs: Date.now() });
        }
        return {
          ok: true,
          d1Synced: true,
          gasSynced: gasOk,
          syncedCount: pending.agendas.length,
        };
      } finally {
        isGasBackupInFlight = false;
      }
    }

    // Both D1 and GAS pending: push cleanly (will auto-skip D1 if quota exhausted)
    return await pushAllSchedulesToCloud(pending.agendas, pending.users, {
      clearDeletedTombstones: true,
    });
  } finally {
    isFlushingPendingQueue = false;
  }
}

// ============================================================================
// DELETED AGENDA TOMBSTONES (LOCAL + CLOUD)
// ============================================================================
export function getDeletedAgendaIds(): Set<string> {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(DELETED_AGENDA_IDS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

const DELETED_AGENDA_TS_KEY = 'fmcu_deleted_agenda_ts_v1';

function getLocalDeletedAgendaTimestamps(): Record<string, number> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(DELETED_AGENDA_TS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function markAgendaDeletedLocally(id: string): void {
  if (!id || typeof localStorage === 'undefined') return;
  try {
    const clean = String(id);
    const set = getDeletedAgendaIds();
    set.add(clean);
    localStorage.setItem(DELETED_AGENDA_IDS_KEY, JSON.stringify(Array.from(set).slice(-1000)));
    const tsMap = getLocalDeletedAgendaTimestamps();
    tsMap[clean] = Date.now();
    localStorage.setItem(DELETED_AGENDA_TS_KEY, JSON.stringify(tsMap));
  } catch {
    // ignore storage errors
  }
}

export function unmarkAgendasDeletedLocally(ids: Iterable<string>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const set = getDeletedAgendaIds();
    let changed = false;
    for (const id of ids) {
      if (set.delete(String(id))) changed = true;
    }
    if (changed) {
      localStorage.setItem(DELETED_AGENDA_IDS_KEY, JSON.stringify(Array.from(set).slice(-1000)));
    }
  } catch {
    // ignore
  }
}

export function clearDeletedAgendaIds(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(DELETED_AGENDA_IDS_KEY);
  } catch {
    // ignore
  }
}

// ============================================================================
// SCHEDULE SCHEMA ENRICHMENT & NORMALIZATION (FMCU Teams <-> FMCU OneGate)
// ============================================================================
export function enrichAgendaForCloud(agenda: ScheduleAgenda): Record<string, any> {
  const isVisit = agenda.category === 'VISIT';
  const resolvedStoreCode = isVisit
    ? agenda.storeCode || 'STORE'
    : agenda.category === 'NSO'
      ? 'NSO'
      : agenda.category === 'OFF'
        ? 'OFF'
        : agenda.category === 'CUTI'
          ? 'CUTI'
          : agenda.category === 'IZIN_SAKIT'
            ? 'IZIN_SAKIT'
            : 'AGENDA';

  const resolvedStoreName = isVisit ? agenda.storeName || agenda.title : agenda.title;
  const auditorSlug = String(agenda.pic || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  return {
    ...agenda,
    id: String(agenda.id),
    refStoreCode: agenda.storeCode,
    refStoreName: agenda.storeName,
    storeCode: resolvedStoreCode,
    storeName: resolvedStoreName,
    auditorId: `usr-${auditorSlug || 'user'}`,
    auditorName: agenda.pic,
    scheduledDate: agenda.date,
    endDate: agenda.endDate || agenda.date,
    shiftWindow: `${agenda.time || '08:30'} - ${agenda.endTime || '17:30'}`,
    status: agenda.completed ? 'COMPLETED' : isVisit ? 'SCHEDULED' : 'AGENDA',
    agendaCategory: isVisit ? 'VISIT_STORE' : agenda.category,
    agendaLocation: agenda.location,
    notes: agenda.description,
    auditFocus: agenda.description || agenda.title,
    isAgenda: !isVisit,
    _fmcuTeamsV5: true,
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeCloudScheduleToAgenda(item: any): ScheduleAgenda | null {
  if (!item || !item.id) return null;

  // 1. Native FMCU Teams v5 record (or has title + date + pic + category)
  if (item.title && item.date && item.pic && item.category) {
    const isVisit = item.category === 'VISIT';
    const isCompleted = Boolean(
      item.completed || item.status === 'COMPLETED' || item.category === 'OFF'
    );
    return {
      id: String(item.id),
      title: String(item.title),
      date: String(item.date),
      endDate: String(item.endDate || item.date),
      time: String(item.time || '08:30'),
      endTime: String(item.endTime || '17:30'),
      category: item.category as ScheduleCategory,
      location: String(item.location || ''),
      pic: String(item.pic),
      description: String(item.description || ''),
      rawDescription: item.rawDescription ? String(item.rawDescription) : undefined,
      rawLocation: item.rawLocation ? String(item.rawLocation) : undefined,
      storeCode: isVisit ? String(item.refStoreCode || item.storeCode || '') : item.refStoreCode,
      storeName: isVisit ? String(item.refStoreName || item.storeName || '') : item.refStoreName,
      storeType: item.storeType,
      storeHead: item.storeHead,
      areaManager: item.areaManager,
      regionalManager: item.regionalManager,
      storeEmail: item.storeEmail,
      bestieInCharge: item.bestieInCharge,
      tags: Array.isArray(item.tags) ? item.tags : [item.category],
      completed: isCompleted,
      priority: item.priority === 'HIGH' ? 'HIGH' : 'NORMAL',
      createdBy: item.createdBy || 'Cloud Sync',
      actualIn: item.actualIn ? String(item.actualIn) : undefined,
      actualOut: item.actualOut ? String(item.actualOut) : undefined,
      actualInIso: item.actualInIso ? String(item.actualInIso) : undefined,
      actualOutIso: item.actualOutIso ? String(item.actualOutIso) : undefined,
      silentAudit: item.silentAudit || undefined,
      kendala: item.kendala ? String(item.kendala) : undefined,
      kendalaCategory: item.kendalaCategory ? String(item.kendalaCategory) : undefined,
      kendalaReportedAt: item.kendalaReportedAt ? String(item.kendalaReportedAt) : undefined,
      kendalaReportedBy: item.kendalaReportedBy ? String(item.kendalaReportedBy) : undefined,
      rescheduleRequest:
        item.rescheduleRequest && typeof item.rescheduleRequest === 'object'
          ? item.rescheduleRequest
          : undefined,
    };
  }

  // 2. Record created via FMCU OneGate / legacy schema
  const dateStr = String(item.scheduledDate || item.date || '').trim();
  const picName = String(item.auditorName || item.pic || '').trim();
  if (!dateStr || !picName) return null;

  const shiftParts = String(item.shiftWindow || '08:30 - 17:30').split('-');
  const startTime = (shiftParts[0] || '08:30').trim();
  const endTime = (shiftParts[1] || '17:30').trim();

  const rawCat = String(item.agendaCategory || item.storeType || '').toUpperCase();
  const rawCode = String(item.storeCode || '').toUpperCase();

  let category: ScheduleCategory = 'OPERATION';
  if (
    rawCat === 'VISIT_STORE' ||
    rawCat === 'VISIT' ||
    (!item.isAgenda && rawCode && !['AGENDA', 'NSO', 'OFF', 'CUTI', 'IZIN_SAKIT', 'NON_STORE'].includes(rawCode))
  ) {
    category = 'VISIT';
  } else if (rawCat.includes('NSO') || rawCode === 'NSO') {
    category = 'NSO';
  } else if (
    rawCat === 'IZIN_SAKIT' ||
    rawCode === 'IZIN_SAKIT' ||
    rawCat.includes('SAKIT') ||
    rawCat === 'IZIN'
  ) {
    category = 'IZIN_SAKIT';
  } else if (rawCat === 'CUTI' || rawCode === 'CUTI') {
    category = 'CUTI';
  } else if (rawCat === 'OFF' || rawCode === 'OFF' || item.status === 'OFF') {
    category = 'OFF';
  } else if (rawCat.includes('TRAIN')) {
    category = 'TRAINING';
  } else if (rawCat.includes('MEET')) {
    category = 'MEETING';
  } else if (rawCat.includes('WORK') || rawCat.includes('PLAN')) {
    category = 'WORK_PLAN';
  } else if (rawCat.includes('AUDIT') || rawCat.includes('ASSESSMENT')) {
    category = 'AUDIT';
  }

  const allStores = getMasterStores();
  const matchedStore =
    category === 'VISIT'
      ? allStores.find(
          (s) =>
            String(s.code).toUpperCase() === rawCode ||
            String(s.name).toUpperCase() === String(item.storeName || '').toUpperCase()
        )
      : undefined;

  const storeName = matchedStore?.name || String(item.storeName || '');
  const title =
    category === 'VISIT'
      ? `Visit Store - ${storeName}`
      : String(item.storeName || item.auditFocus || 'Agenda Operasional');

  const location =
    category === 'VISIT' && matchedStore
      ? `${matchedStore.name} (${matchedStore.code}) - ${matchedStore.city}`
      : String(item.agendaLocation || item.storeName || 'FMCU / Head Office');

  const rawNotes = String(item.notes || item.auditFocus || '').replace(/^\s*agenda\s*:\s*/i, '');

  return {
    id: String(item.id),
    title,
    date: dateStr,
    endDate: String(item.endDate || dateStr),
    time: startTime,
    endTime,
    category,
    location,
    pic: picName,
    description: rawNotes ? rawNotes.replace(/\r?\n/g, ' | ') : title,
    storeCode: category === 'VISIT' ? matchedStore?.code || rawCode : undefined,
    storeName: category === 'VISIT' ? storeName : undefined,
    storeType: matchedStore?.type || item.storeType,
    storeHead: matchedStore?.storeHead,
    areaManager: matchedStore?.areaManager,
    regionalManager: matchedStore?.regionalManager,
    storeEmail: matchedStore?.email,
    bestieInCharge: matchedStore ? getBestieByStoreCode(matchedStore.code) : undefined,
    tags: [category],
    completed: Boolean(item.status === 'COMPLETED' || category === 'OFF'),
    priority: category === 'VISIT' || category === 'NSO' ? 'HIGH' : 'NORMAL',
    createdBy: item.assignedBy || 'Cloud Sync',
  };
}

// ============================================================================
// SAFE CLOUD HTTP TRANSPORT (Fixes keepalive 64 KiB client-side rejection)
// ============================================================================
interface PostCloudOptions {
  keepalive?: boolean;
  timeoutMs?: number;
  retries?: number;
}

function isCloudRespSuccess(resp: any): boolean {
  return Boolean(resp && (resp.status === 'SUCCESS' || resp.ok === true));
}

async function postCloudEndpoint(
  url: string,
  payload: Record<string, any>,
  options: PostCloudOptions = {}
): Promise<any> {
  const isD1 = url === CLOUDFLARE_D1_API_URL;
  // Circuit breaker: skip Cloudflare D1 immediately when quota cooldown is active (0ms!)
  if (isD1 && isD1QuotaExhausted()) {
    return null;
  }
  // Collection-scoped bypass: skip bulk schedules reads/writes on D1 when >350 rows hit Worker CPU 1102
  if (
    isD1 &&
    payload?.collection === 'schedules' &&
    (payload?.action === 'db_get_collection' || payload?.action === 'db_save_collection') &&
    isD1SchedulesBulkBypassed()
  ) {
    return null;
  }

  const bodyStr = JSON.stringify(payload);
  // CRITICAL FIX: Never set keepalive:true for payloads >= 48 KB (browser fetch limit is 64 KiB)
  const useKeepalive = Boolean(options.keepalive) && bodyStr.length < KEEP_ALIVE_MAX_BYTES;
  const timeoutMs = options.timeoutMs ?? 25_000;
  const maxAttempts = 1 + Math.max(0, options.retries ?? 0);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const sep = url.includes('?') ? '&' : '?';
      const res = await fetch(`${url}${sep}t=${Date.now()}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: bodyStr,
        keepalive: useKeepalive,
        signal: controller ? controller.signal : undefined,
      });
      if (timer) clearTimeout(timer);

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        if (
          isD1 &&
          inspectD1ErrorPayload(res.status, errText, {
            action: payload?.action,
            collection: payload?.collection,
          })
        ) {
          // Immediately abort retries when D1 quota / Worker 1102 tripped the circuit breaker
          return null;
        }
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 350 * attempt));
          continue;
        }
        return null;
      }

      const json = await res.json().catch(() => null);
      if (isD1) {
        if (json && json.status === 'ERROR') {
          inspectD1ErrorPayload(500, String(json.message || ''), {
            action: payload?.action,
            collection: payload?.collection,
          });
          return null;
        }
        if (isCloudRespSuccess(json)) {
          clearD1QuotaCooldown();
        }
      }
      return json;
    } catch (err) {
      if (timer) clearTimeout(timer);
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 350 * attempt));
        continue;
      }
      console.warn('postCloudEndpoint fetch warning for', url, err);
      return null;
    }
  }
  return null;
}

async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIdx = 0;

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIdx < items.length) {
      const idx = nextIdx++;
      results[idx] = await worker(items[idx], idx);
    }
  });

  await Promise.all(workers);
  return results;
}

async function pushCollectionWithFallback(
  url: string,
  collection: string,
  items: Record<string, any>[],
  options: {
    singleItemAction?: string;
    singleItemKey?: string;
    deleteItemAction?: string;
    deleteIdKey?: string;
    concurrency?: number;
    maxDirectCollectionBytes?: number;
    timeoutMs?: number;
    disablePerItemFallback?: boolean;
  } = {}
): Promise<boolean> {
  const isD1 = url === CLOUDFLARE_D1_API_URL;
  if (isD1 && isD1QuotaExhausted()) {
    return false;
  }

  const maxDirectBytes = options.maxDirectCollectionBytes ?? 280_000;
  const serializedLen = JSON.stringify(items).length;

  // 1. Fast path: single db_save_collection when payload is within safe threshold
  if (items.length === 0 || serializedLen <= maxDirectBytes) {
    const resp = await postCloudEndpoint(
      url,
      {
        action: 'db_save_collection',
        collection,
        data: items,
      },
      { timeoutMs: options.timeoutMs ?? 30_000, retries: 1 }
    );
    if (isCloudRespSuccess(resp)) {
      return true;
    }
    // CRITICAL: If D1 quota/5xx tripped, per-item fallback is explicitly disabled (e.g. GAS schedules),
    // OR collection is large (>250 items), NEVER fall back to destructive/explosive per-item calls!
    if (
      options.disablePerItemFallback ||
      items.length === 0 ||
      (isD1 && isD1QuotaExhausted()) ||
      items.length > 250
    ) {
      return false;
    }
  }

  if (options.disablePerItemFallback) {
    return false;
  }

  if (isD1 && isD1QuotaExhausted()) {
    return false;
  }

  // 2. Large-payload or fallback path:
  //    Fetch existing remote IDs -> delete stale IDs -> batched upsert via db_save_item
  //    (Never calls db_save_collection per chunk because db_save_collection overwrites whole collection!)
  const singleAction = options.singleItemAction || 'db_save_item';
  const singleKey = options.singleItemKey || 'item';
  const deleteAction = options.deleteItemAction || 'db_delete_item';
  const deleteIdKey = options.deleteIdKey || 'id';
  const concurrency = options.concurrency ?? 6;

  try {
    const existingResp = await postCloudEndpoint(
      url,
      { action: 'db_get_collection', collection },
      { timeoutMs: 15_000, retries: 1 }
    );
    const newIdSet = new Set(items.map((it) => String(it.id)));
    if (isCloudRespSuccess(existingResp) && Array.isArray(existingResp.data)) {
      const staleIds = existingResp.data
        .map((it: any) => String(it?.id || ''))
        .filter((id: string) => id && !newIdSet.has(id));
      if (staleIds.length > 0) {
        await runWithConcurrency(staleIds, concurrency, async (staleId) => {
          await postCloudEndpoint(
            url,
            {
              action: deleteAction,
              collection,
              [deleteIdKey]: staleId,
            },
            { timeoutMs: 12_000, retries: 1 }
          );
        });
      }
    }
  } catch (err) {
    // Non-fatal: continue upserting new items
    console.warn('[CloudSync] Gagal membersihkan item lama:', collection, err instanceof Error ? err.message : String(err));
  }

  const upsertResults = await runWithConcurrency(items, concurrency, async (item) => {
    const payload: Record<string, any> = {
      action: singleAction,
      [singleKey]: item,
    };
    if (singleAction === 'db_save_item') {
      payload.collection = collection;
    }
    const resp = await postCloudEndpoint(url, payload, { timeoutMs: 15_000, retries: 2 });
    return isCloudRespSuccess(resp);
  });

  const successCount = upsertResults.filter(Boolean).length;
  return successCount === items.length;
}

// ============================================================================
// FETCH & PUSH SCHEDULES + USERS
// ============================================================================
function parseUpdatedAtMs(item: any): number {
  if (!item) return 0;
  if (typeof item.updatedAtMs === 'number') return item.updatedAtMs;
  if (item.updatedAt) {
    const parsed = Date.parse(String(item.updatedAt));
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

let cachedTombstonesMap: Map<string, number> = new Map();
let lastTombstoneFetchMs = 0;
let inFlightSchedulesFetch: Promise<ScheduleAgenda[] | null> | null = null;
let inFlightUsersFetch: Promise<User[] | null> | null = null;
let cachedCloudUsers: User[] | null = null;
let lastCloudUsersFetchMs = 0;

/**
 * Fetch latest schedules from Cloudflare D1 Edge DB (or directly from Google Apps Script Vault
 * when D1 quota cooldown is active).
 * Deduplicates concurrent calls and returns null on network/API failure (never returns a bogus []).
 */
export function fetchSchedulesFromCloud(): Promise<ScheduleAgenda[] | null> {
  if (inFlightSchedulesFetch) {
    return inFlightSchedulesFetch;
  }

  inFlightSchedulesFetch = (async (): Promise<ScheduleAgenda[] | null> => {
    try {
      // 0. Fetch GAS tombstones with 60s cache in parallel (never stalls schedule display)
      const tombstoneAgeMs = Date.now() - lastTombstoneFetchMs;
      const tombstonePromise =
        tombstoneAgeMs < 60_000 && lastTombstoneFetchMs > 0
          ? Promise.resolve(cachedTombstonesMap)
          : (async (): Promise<Map<string, number>> => {
              const map = new Map<string, number>();
              try {
                const resp = await postCloudEndpoint(
                  GAS_VAULT_API_URL,
                  {
                    action: 'db_get_collection',
                    collection: 'deleted_schedules',
                  },
                  { timeoutMs: 8_000 }
                );
                if (isCloudRespSuccess(resp) && Array.isArray(resp.data)) {
                  resp.data.forEach((item: any) => {
                    const id = String(item?.id || item || '').trim();
                    const deletedAtMs = Number(item?.deletedAtMs || 0);
                    if (id) {
                      const prev = map.get(id) || 0;
                      map.set(id, Math.max(prev, deletedAtMs));
                    }
                  });
                  cachedTombstonesMap = map;
                  lastTombstoneFetchMs = Date.now();
                }
              } catch (err) {
                console.warn('[CloudSync] Gagal mengambil tombstone jadwal:', err instanceof Error ? err.message : String(err));
              }
              return cachedTombstonesMap.size > 0 ? cachedTombstonesMap : map;
            })();

      // 1. Try Cloudflare D1 Edge SQLite first (~200-900ms), instantly skipped (0ms) if D1 quota exhausted
      let rawList: any[] | null = null;
      let d1AuthoritativeNonEmpty = false;

      if (!isD1QuotaExhausted()) {
        const d1Resp = await postCloudEndpoint(
          CLOUDFLARE_D1_API_URL,
          {
            action: 'db_get_collection',
            collection: 'schedules',
          },
          { timeoutMs: 8_000 }
        );
        if (isCloudRespSuccess(d1Resp) && Array.isArray(d1Resp.data)) {
          const d1Data = d1Resp.data;
          rawList = d1Data;
          d1AuthoritativeNonEmpty = d1Data.length > 0;
        }
      }

      // 2. Fallback / Direct read from GAS Vault if D1 was skipped, failed, returned empty,
      //    or D1 write is still pending while GAS already has the newest upload
      const pendingQueue = getPendingSchedulesQueue();
      const shouldQueryGas =
        rawList === null ||
        rawList.length === 0 ||
        Boolean(pendingQueue && pendingQueue.d1Pending && !pendingQueue.gasPending);

      if (shouldQueryGas) {
        const gasResp = await postCloudEndpoint(
          GAS_VAULT_API_URL,
          {
            action: 'db_get_collection',
            collection: 'schedules',
          },
          { timeoutMs: 35_000, retries: 1 }
        );
        const gasOk = isCloudRespSuccess(gasResp) && Array.isArray(gasResp.data);
        if (gasOk) {
          if (rawList === null || gasResp.data.length > 0 || !d1AuthoritativeNonEmpty) {
            rawList = gasResp.data;
          }
        } else if (!d1AuthoritativeNonEmpty) {
          // CRITICAL SAFETY: If D1 was empty/failed and GAS failed/timed out,
          // treat as transient network error (null) so local agendas are NEVER wiped to []!
          rawList = null;
        }
      }

      // Give GAS tombstones at most 1.5s extra if still in-flight; otherwise use cached map
      const cloudTombstones = await Promise.race([
        tombstonePromise,
        new Promise<Map<string, number>>((resolve) =>
          setTimeout(() => resolve(cachedTombstonesMap), 1_500)
        ),
      ]);
      const localDeletedIds = getDeletedAgendaIds();
      const localDeletedTsMap = getLocalDeletedAgendaTimestamps();

      // Network/API error on both endpoints
      if (rawList === null) return null;

      const resurrectedIds: string[] = [];
      const agendas: ScheduleAgenda[] = [];
      for (const item of rawList) {
        if (!item || !item.id) continue;
        const itemId = String(item.id);
        const itemUpdatedAtMs = parseUpdatedAtMs(item);
        const cloudDeletedAtMs = cloudTombstones.get(itemId);

        // Tombstone check: if item was re-uploaded AFTER tombstone (updatedAtMs > deletedAtMs + 2s), keep it!
        if (cloudDeletedAtMs !== undefined) {
          if (itemUpdatedAtMs <= cloudDeletedAtMs + 2000) {
            markAgendaDeletedLocally(itemId);
            continue;
          } else if (localDeletedIds.has(itemId)) {
            resurrectedIds.push(itemId);
          }
        } else if (localDeletedIds.has(itemId)) {
          const localDelTs = Number(localDeletedTsMap[itemId] || 0);
          // If cloud item was genuinely re-imported AFTER local delete (updatedAtMs > localDelTs + 2s), unhide it!
          if (localDelTs > 0 && itemUpdatedAtMs > localDelTs + 2000) {
            resurrectedIds.push(itemId);
          } else {
            continue;
          }
        }

        const normalized = normalizeCloudScheduleToAgenda(item);
        if (normalized) {
          agendas.push(normalized);
        }
      }

      if (resurrectedIds.length > 0) {
        unmarkAgendasDeletedLocally(resurrectedIds);
      }

      return agendas;
    } finally {
      inFlightSchedulesFetch = null;
    }
  })();

  return inFlightSchedulesFetch;
}

/**
 * Fetch users collection from Cloudflare D1 (or directly from GAS Vault when D1 quota cooldown is active).
 * Cached for 60s and deduplicated across concurrent callers to protect D1 row read quota.
 */
export function fetchUsersFromCloud(forceFresh = false): Promise<User[] | null> {
  const now = Date.now();
  if (!forceFresh && cachedCloudUsers && now - lastCloudUsersFetchMs < 60_000) {
    return Promise.resolve(cachedCloudUsers);
  }
  if (inFlightUsersFetch) {
    return inFlightUsersFetch;
  }

  inFlightUsersFetch = (async (): Promise<User[] | null> => {
    try {
      let rawUsers: any[] | null = null;

      if (!isD1QuotaExhausted()) {
        const d1Resp = await postCloudEndpoint(
          CLOUDFLARE_D1_API_URL,
          { action: 'db_get_collection', collection: 'users' },
          { timeoutMs: 10_000 }
        );
        if (isCloudRespSuccess(d1Resp) && Array.isArray(d1Resp.data)) {
          rawUsers = d1Resp.data;
        }
      }

      if (!rawUsers || rawUsers.length === 0) {
        const gasResp = await postCloudEndpoint(
          GAS_VAULT_API_URL,
          { action: 'db_get_collection', collection: 'users' },
          { timeoutMs: 20_000 }
        );
        if (isCloudRespSuccess(gasResp) && Array.isArray(gasResp.data)) {
          rawUsers = gasResp.data;
        }
      }

      if (rawUsers === null) return cachedCloudUsers;

      const parsed = rawUsers
        .filter((u) => u && u.name && String(u.name).trim().length > 0)
        .map((u) => ({
          id: u.id ? String(u.id) : undefined,
          name: String(u.name).trim(),
          email: String(u.email || ''),
          avatar: u.avatar ? String(u.avatar) : undefined,
          role: u.role ? String(u.role) : undefined,
          password: u.password ? String(u.password) : undefined,
          nik: u.nik ? String(u.nik) : undefined,
          isAdmin: Boolean(u.isAdmin),
          isExecutiveViewer: Boolean(u.isExecutiveViewer),
          accessLevel: u.accessLevel,
        }));

      if (parsed.length > 0) {
        cachedCloudUsers = parsed;
        lastCloudUsersFetchMs = Date.now();
      }
      return parsed;
    } finally {
      inFlightUsersFetch = null;
    }
  })();

  return inFlightUsersFetch;
}

async function cleanGasTombstonesForIds(idsToRestore: Set<string>, replaceAll = false): Promise<void> {
  try {
    if (replaceAll) {
      await postCloudEndpoint(
        GAS_VAULT_API_URL,
        {
          action: 'db_save_collection',
          collection: 'deleted_schedules',
          data: [],
        },
        { timeoutMs: 15_000 }
      );
      return;
    }

    if (idsToRestore.size === 0) return;
    const getRes = await postCloudEndpoint(
      GAS_VAULT_API_URL,
      {
        action: 'db_get_collection',
        collection: 'deleted_schedules',
      },
      { timeoutMs: 12_000 }
    );
    if (!isCloudRespSuccess(getRes) || !Array.isArray(getRes.data) || getRes.data.length === 0) {
      return;
    }

    const filtered = getRes.data.filter(
      (t: any) => !idsToRestore.has(String(t?.id || t || '').trim())
    );
    if (filtered.length !== getRes.data.length) {
      await postCloudEndpoint(
        GAS_VAULT_API_URL,
        {
          action: 'db_save_collection',
          collection: 'deleted_schedules',
          data: filtered,
        },
        { timeoutMs: 15_000 }
      );
    }
  } catch (err) {
    console.warn('cleanGasTombstonesForIds warning:', err);
  }
}

function scheduleD1DiffSignature(raw: Record<string, any>): string {
  const rr = raw.rescheduleRequest
    ? `${raw.rescheduleRequest.status || ''}:${raw.rescheduleRequest.requestedDate || ''}:${raw.rescheduleRequest.requestedTime || ''}:${raw.rescheduleRequest.reason || ''}:${raw.rescheduleRequest.reviewedAt || ''}:${raw.rescheduleRequest.adminNote || ''}`
    : '';
  const sa = raw.silentAudit
    ? `${raw.silentAudit.manualOverrideIn ? 1 : 0}:${raw.silentAudit.manualOverrideOut ? 1 : 0}:${raw.silentAudit.inTimingStatus || ''}:${raw.silentAudit.outTimingStatus || ''}`
    : '';
  return [
    raw.date || '',
    raw.endDate || '',
    raw.pic || '',
    raw.title || '',
    raw.time || '',
    raw.endTime || '',
    raw.category || '',
    raw.location || '',
    raw.description || '',
    raw.refStoreCode || raw.storeCode || '',
    raw.refStoreName || raw.storeName || '',
    raw.storeType || '',
    raw.storeHead || '',
    raw.areaManager || '',
    raw.regionalManager || '',
    raw.storeEmail || '',
    raw.priority || '',
    raw.completed ? 1 : 0,
    raw.actualIn || '',
    raw.actualOut || '',
    raw.actualInIso || '',
    raw.actualOutIso || '',
    raw.kendala || '',
    raw.kendalaCategory || '',
    raw.kendalaReportedAt || '',
    raw.kendalaReportedBy || '',
    rr,
    sa,
  ].join('|');
}

/**
 * Sync schedules to Cloudflare D1 safely:
 * Cloudflare D1 Pages Function hits Worker CPU limit (HTTP 503) if db_save_collection
 * receives >~350 rows in a single call. For merged collections (>350 rows or explicit delta),
 * diff against live D1 (~0.4s read), upsert ONLY new/changed rows via db_save_item, and
 * delete ONLY superseded IDs via db_delete_item (never wiping other dates/PICs).
 */
async function syncSchedulesToD1Delta(
  enriched: Record<string, any>[],
  options: {
    replaceAll?: boolean;
    deltaAgendas?: ScheduleAgenda[];
    removedAgendaIds?: string[];
  } = {}
): Promise<boolean> {
  if (isD1QuotaExhausted()) return false;

  const useDeltaUpsert =
    !options.replaceAll &&
    (enriched.length > 350 || (Array.isArray(options.deltaAgendas) && options.deltaAgendas.length > 0));

  if (!useDeltaUpsert) {
    return await pushCollectionWithFallback(CLOUDFLARE_D1_API_URL, 'schedules', enriched, {
      singleItemAction: 'db_save_item',
      singleItemKey: 'item',
      deleteItemAction: 'db_delete_item',
      deleteIdKey: 'id',
      concurrency: 12,
      maxDirectCollectionBytes: 450_000,
      timeoutMs: 20_000,
    });
  }

  let itemsToUpsert: Record<string, any>[] = [];
  let idsToDelete: string[] = [];

  const d1ExistingResp = await postCloudEndpoint(
    CLOUDFLARE_D1_API_URL,
    { action: 'db_get_collection', collection: 'schedules' },
    { timeoutMs: 12_000 }
  );

  if (isCloudRespSuccess(d1ExistingResp) && Array.isArray(d1ExistingResp.data)) {
    const existingSigById = new Map<string, string>();
    const existingDatePicById = new Map<string, string>();
    for (const raw of d1ExistingResp.data) {
      if (!raw || !raw.id) continue;
      const id = String(raw.id);
      existingSigById.set(id, scheduleD1DiffSignature(raw));
      const ymd = normalizeScheduleDateYmd(raw.date || raw.scheduledDate);
      const picKey = normalizePicMergeKey(raw.pic || raw.auditorName);
      if (ymd && picKey) {
        existingDatePicById.set(id, `${ymd}|${picKey}`);
      }
    }

    const finalIdSet = new Set(enriched.map((it) => String(it.id)));
    itemsToUpsert = enriched.filter((it) => {
      const prevSig = existingSigById.get(String(it.id));
      return !prevSig || prevSig !== scheduleD1DiffSignature(it);
    });

    const deleteIdSet = new Set<string>();
    if (Array.isArray(options.removedAgendaIds)) {
      for (const id of options.removedAgendaIds) {
        if (existingSigById.has(String(id))) deleteIdSet.add(String(id));
      }
    }

    // Also remove any orphaned/superseded D1 rows on the exact (date, pic) slots covered by this upload
    const slotSource =
      Array.isArray(options.deltaAgendas) && options.deltaAgendas.length > 0
        ? options.deltaAgendas
        : enriched;
    const coveredDatePicKeys = new Set<string>();
    for (const it of slotSource) {
      const ymd = normalizeScheduleDateYmd(it.date);
      const picKey = normalizePicMergeKey(it.pic);
      if (ymd && picKey) coveredDatePicKeys.add(`${ymd}|${picKey}`);
    }
    for (const id of existingSigById.keys()) {
      if (finalIdSet.has(id)) continue;
      const slot = existingDatePicById.get(id);
      if (slot && coveredDatePicKeys.has(slot)) {
        deleteIdSet.add(id);
      }
    }
    idsToDelete = Array.from(deleteIdSet);
  } else if (Array.isArray(options.deltaAgendas) && options.deltaAgendas.length > 0) {
    const enrichedById = new Map(enriched.map((it) => [String(it.id), it]));
    itemsToUpsert = options.deltaAgendas
      .map((a) => enrichedById.get(String(a.id)) || enrichAgendaForCloud(a))
      .filter(Boolean);
    idsToDelete = Array.isArray(options.removedAgendaIds) ? options.removedAgendaIds : [];
  } else {
    itemsToUpsert = enriched;
  }

  if (idsToDelete.length > 0) {
    await runWithConcurrency(idsToDelete, 12, async (delId) => {
      if (isD1QuotaExhausted()) return;
      await postCloudEndpoint(
        CLOUDFLARE_D1_API_URL,
        { action: 'db_delete_item', collection: 'schedules', id: delId },
        { timeoutMs: 12_000, retries: 1 }
      );
    });
  }

  if (itemsToUpsert.length === 0) return true;

  const results = await runWithConcurrency(itemsToUpsert, 12, async (item) => {
    if (isD1QuotaExhausted()) return false;
    const resp = await postCloudEndpoint(
      CLOUDFLARE_D1_API_URL,
      { action: 'db_save_item', collection: 'schedules', item },
      { timeoutMs: 15_000, retries: 2 }
    );
    return isCloudRespSuccess(resp);
  });
  const succeeded = results.filter(Boolean).length;
  return succeeded === itemsToUpsert.length;
}

/**
 * Push an entire collection of ScheduleAgendas (and optional Users) to both Cloudflare D1 and GAS Vault.
 * Uses chunked fallback + write-protection lock + offline retry queue so large Excel imports never fail silently.
 */
export async function pushAllSchedulesToCloud(
  agendas: ScheduleAgenda[],
  users?: User[],
  options: PushSchedulesOptions = {}
): Promise<CloudSyncResult> {
  isBulkWriteInFlight = true;
  markScheduleWriteProtection(60_000);

  // Anti-wipe guard: unless caller explicitly pre-merged with cloud (or replaceAll),
  // fetch existing cloud schedules first so a stale/empty tab can NEVER overwrite historical dates.
  let finalAgendas = agendas;
  if (!options.replaceAll && !options.alreadyMergedWithCloud) {
    try {
      const existingCloud = await Promise.race([
        fetchSchedulesFromCloud(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 8_000)),
      ]);
      if (Array.isArray(existingCloud) && existingCloud.length > 0) {
        finalAgendas = mergeSchedulesByDateAndPic(existingCloud, agendas);
      }
    } catch (err) {
      // keep caller agendas if cloud fetch unavailable
      console.warn('[CloudSync] Prefetch cloud sebelum push gagal, memakai data lokal:', err instanceof Error ? err.message : String(err));
    }
  }

  // Persist locally to durable IndexedDB + offline queue immediately in case tab closes or network fails mid-upload
  saveAgendasToIdb(finalAgendas, 'import');
  if (users && users.length > 0) saveUsersToIdb(users);
  savePendingSchedulesQueue({
    agendas: finalAgendas,
    users,
    savedAtMs: Date.now(),
    d1Pending: true,
    gasPending: true,
  });

  try {
    const clearTombstones = options.clearDeletedTombstones !== false;
    const importedIds = new Set(finalAgendas.map((a) => String(a.id)));

    if (clearTombstones) {
      if (options.replaceAll) {
        clearDeletedAgendaIds();
      } else {
        unmarkAgendasDeletedLocally(importedIds);
      }
    }

    const enriched = finalAgendas.map(enrichAgendaForCloud);

    const cleanUsers =
      users && users.length > 0
        ? users
            .filter((u) => u && u.name && String(u.name).trim().length > 0)
            .map((u) => ({
              ...u,
              id:
                u.id ||
                `usr-${u.name
                  .toLowerCase()
                  .replace(/[^a-z0-9]/g, '-')
                  .replace(/-+/g, '-')}`,
              username: u.email?.split('@')[0] || u.name.toLowerCase().replace(/\s+/g, '.'),
              nik:
                u.isAdmin || u.isExecutiveViewer
                  ? u.nik || ''
                  : u.nik &&
                      /^\d{6,}$/.test(String(u.nik).trim()) &&
                      !['01012026', '02022026'].includes(String(u.nik).trim())
                    ? String(u.nik).trim()
                    : '',
            }))
        : null;

    // Fast primary path for Cloudflare D1 (delta upsert for >350 rows prevents Worker HTTP 503 CPU timeouts)
    const d1SchedulesPromise = syncSchedulesToD1Delta(enriched, {
      replaceAll: options.replaceAll,
      deltaAgendas: options.deltaAgendas,
      removedAgendaIds: options.removedAgendaIds,
    });

    const d1UsersPromise = cleanUsers
      ? pushCollectionWithFallback(CLOUDFLARE_D1_API_URL, 'users', cleanUsers, {
          singleItemAction: 'db_save_item',
          singleItemKey: 'item',
          concurrency: 10,
          maxDirectCollectionBytes: 2_500_000,
          timeoutMs: 15_000,
        })
      : Promise.resolve(true);

    // Run GAS Vault backup sequentially in one promise to avoid GAS LockService contention
    isGasBackupInFlight = true;
    const gasBackupPromise = (async (): Promise<boolean> => {
      try {
        if (clearTombstones) {
          cachedTombstonesMap = new Map();
          lastTombstoneFetchMs = 0;
          await cleanGasTombstonesForIds(importedIds, Boolean(options.replaceAll));
        }
        const gasSchedOk = await pushCollectionWithFallback(
          GAS_VAULT_API_URL,
          'schedules',
          enriched,
          {
            disablePerItemFallback: true,
            maxDirectCollectionBytes: 15_000_000,
            timeoutMs: 45_000,
          }
        );
        if (cleanUsers) {
          await pushCollectionWithFallback(GAS_VAULT_API_URL, 'users', cleanUsers, {
            disablePerItemFallback: true,
            maxDirectCollectionBytes: 2_500_000,
            timeoutMs: 20_000,
          });
        }
        return gasSchedOk;
      } catch (err) {
        console.warn('GAS schedules backup warning:', err);
        return false;
      } finally {
        isGasBackupInFlight = false;
      }
    })();

    // Wait for Primary Cloudflare D1 first (instant ~1s)
    const [d1SchedulesOk] = await Promise.all([d1SchedulesPromise, d1UsersPromise]);

    let gasSchedulesOk = false;
    if (d1SchedulesOk) {
      // D1 already succeeded! Give GAS backup a brief grace window, then return to UI immediately
      // while letting GAS finish gracefully in the background.
      const settled = await Promise.race([
        gasBackupPromise.then((res) => ({ done: true as const, res })),
        new Promise<{ done: false; res: boolean }>((resolve) =>
          setTimeout(() => resolve({ done: false, res: false }), GAS_BACKGROUND_GRACE_MS)
        ),
      ]);
      if (settled.done) {
        gasSchedulesOk = settled.res;
      } else {
        // Attach background completion handler to clear pending queue once GAS finishes
        gasBackupPromise.then((bgGasOk) => {
          if (bgGasOk) {
            const curPending = getPendingSchedulesQueue();
            if (curPending && !curPending.d1Pending) {
              clearPendingSchedulesQueue();
            }
          }
        });
      }
    } else {
      // D1 failed: await GAS Vault fallback completely
      gasSchedulesOk = await gasBackupPromise;
    }

    const ok = d1SchedulesOk || gasSchedulesOk;

    if (d1SchedulesOk && gasSchedulesOk) {
      clearPendingSchedulesQueue();
      // Keep a short 5s grace window so eventual consistency doesn't revert immediately
      inMemoryWriteProtectUntilMs = Date.now() + 5_000;
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(SCHEDULE_WRITE_LOCK_KEY, String(inMemoryWriteProtectUntilMs));
        } catch {}
      }
    } else if (ok) {
      // D1 or GAS succeeded; keep queue only for whichever target is still pending
      savePendingSchedulesQueue({
        agendas: finalAgendas,
        users,
        savedAtMs: Date.now(),
        d1Pending: !d1SchedulesOk,
        gasPending: !gasSchedulesOk,
      });
      inMemoryWriteProtectUntilMs = Date.now() + 12_000;
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(SCHEDULE_WRITE_LOCK_KEY, String(inMemoryWriteProtectUntilMs));
        } catch {}
      }
    } else {
      // Both failed: keep pending queue so 5s poll doesn't wipe local agendas & retries automatically
      savePendingSchedulesQueue({
        agendas: finalAgendas,
        users,
        savedAtMs: Date.now(),
        d1Pending: true,
        gasPending: true,
      });
    }

    broadcastLocalSync({
      type: 'SCHEDULES_UPDATED',
      count: finalAgendas.length,
      d1Synced: d1SchedulesOk,
      gasSynced: gasSchedulesOk,
    });

    return {
      ok,
      d1Synced: d1SchedulesOk,
      gasSynced: gasSchedulesOk,
      syncedCount: ok ? finalAgendas.length : 0,
      queuedOffline: !d1SchedulesOk && !gasSchedulesOk,
      error: ok ? undefined : 'Gagal terhubung ke Cloudflare D1 dan GAS Vault. Jadwal disimpan lokal untuk sinkronisasi otomatis.',
    };
  } catch (err: any) {
    savePendingSchedulesQueue({
      agendas: finalAgendas,
      users,
      savedAtMs: Date.now(),
      d1Pending: true,
      gasPending: true,
    });
    return {
      ok: false,
      d1Synced: false,
      gasSynced: false,
      syncedCount: 0,
      queuedOffline: true,
      error: err?.message || 'Gagal menyinkronkan jadwal ke cloud.',
    };
  } finally {
    isBulkWriteInFlight = false;
  }
}

let gasScheduleRmwQueue: Promise<unknown> = Promise.resolve();

function runSerializedGasScheduleRmw<T>(fn: () => Promise<T>): Promise<T> {
  const next = gasScheduleRmwQueue.then(fn, fn);
  gasScheduleRmwQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

/**
 * SAFE single-schedule upsert on GAS Vault using read-merge-save (`db_save_collection`)
 * with strict anti-wipe guards and serialized in-process RMW mutex.
 *
 * CRITICAL: NEVER call GAS `action: 'db_save_schedule'`! On large (>2 MB) schedules collections,
 * GAS `db_save_schedule` can reset the entire schedules collection to a 1-row array.
 */
async function safeUpsertSingleScheduleInGas(enriched: Record<string, any>): Promise<boolean> {
  return runSerializedGasScheduleRmw(async () => {
    try {
      const [getRes, idbSnap] = await Promise.all([
        postCloudEndpoint(
          GAS_VAULT_API_URL,
          { action: 'db_get_collection', collection: 'schedules' },
          { timeoutMs: 25_000, retries: 1 }
        ),
        loadAgendasFromIdb().catch(() => null),
      ]);

      if (!isCloudRespSuccess(getRes) || !Array.isArray(getRes.data)) {
        console.warn('[FMCU CloudSync] Aborting GAS single-schedule upsert: failed to read live collection.');
        return false;
      }

      const existing = getRes.data;
      const localKnownCount = Array.isArray(idbSnap?.agendas) ? idbSnap.agendas.length : 0;

      // Anti-wipe guard: NEVER save if GAS returned an unexpectedly tiny/corrupt array vs known local history
      if (existing.length === 0 && localKnownCount > 1) {
        console.warn('[FMCU CloudSync] Aborting GAS single-schedule upsert: empty remote read vs local count', localKnownCount);
        return false;
      }
      if (localKnownCount >= 10 && existing.length < Math.floor(localKnownCount * 0.5)) {
        console.warn(
          `[FMCU CloudSync] Aborting GAS single-schedule upsert: remote (${existing.length}) < 50% of local (${localKnownCount}).`
        );
        return false;
      }

      const targetId = String(enriched.id);
      let replaced = false;
      const merged = existing.map((item: any) => {
        if (item && String(item.id) === targetId) {
          replaced = true;
          return enriched;
        }
        return item;
      });
      if (!replaced) {
        merged.push(enriched);
      }

      if (merged.length < existing.length) {
        return false;
      }

      const saveRes = await postCloudEndpoint(
        GAS_VAULT_API_URL,
        {
          action: 'db_save_collection',
          collection: 'schedules',
          data: merged,
        },
        { timeoutMs: 45_000, retries: 1 }
      );
      return isCloudRespSuccess(saveRes);
    } catch (err) {
      console.warn('[FMCU CloudSync] safeUpsertSingleScheduleInGas warning:', err);
      return false;
    }
  });
}

/**
 * SAFE single-schedule delete on GAS Vault using read-filter-save (`db_save_collection`).
 * NEVER calls `db_delete_schedule` (which risks wiping large collections on parse/read errors).
 */
async function safeDeleteSingleScheduleInGas(cleanId: string): Promise<boolean> {
  return runSerializedGasScheduleRmw(async () => {
    try {
      const getRes = await postCloudEndpoint(
        GAS_VAULT_API_URL,
        { action: 'db_get_collection', collection: 'schedules' },
        { timeoutMs: 25_000, retries: 1 }
      );
      if (!isCloudRespSuccess(getRes) || !Array.isArray(getRes.data) || getRes.data.length === 0) {
        return false;
      }
      const existing = getRes.data;
      const filtered = existing.filter((item: any) => item && String(item.id) !== cleanId);
      // Strict guard: only save if exactly the target row(s) were removed
      if (filtered.length === existing.length || existing.length - filtered.length > 3) {
        return false;
      }
      const saveRes = await postCloudEndpoint(
        GAS_VAULT_API_URL,
        {
          action: 'db_save_collection',
          collection: 'schedules',
          data: filtered,
        },
        { timeoutMs: 45_000, retries: 1 }
      );
      return isCloudRespSuccess(saveRes);
    } catch (err) {
      console.warn('[FMCU CloudSync] safeDeleteSingleScheduleInGas warning:', err);
      return false;
    }
  });
}

/**
 * Push a single added or updated ScheduleAgenda to Cloudflare D1 and GAS Vault
 */
export async function pushSingleAgendaToCloud(agenda: ScheduleAgenda): Promise<CloudSyncResult> {
  markScheduleWriteProtection(10_000);
  unmarkAgendasDeletedLocally([String(agenda.id)]);
  const enriched = enrichAgendaForCloud(agenda);
  broadcastLocalSync({ type: 'SCHEDULE_SAVED', agenda });

  const [d1Resp, gasSynced] = await Promise.all([
    postCloudEndpoint(
      CLOUDFLARE_D1_API_URL,
      {
        action: 'db_save_item',
        collection: 'schedules',
        item: enriched,
      },
      { keepalive: true, timeoutMs: 15_000, retries: 1 }
    ),
    safeUpsertSingleScheduleInGas(enriched),
  ]);

  const d1Synced = isCloudRespSuccess(d1Resp);

  return {
    ok: d1Synced || gasSynced,
    d1Synced,
    gasSynced,
    syncedCount: d1Synced || gasSynced ? 1 : 0,
  };
}

/**
 * Delete a single ScheduleAgenda from Cloudflare D1, GAS Vault, and register in cloud tombstones.
 */
export async function deleteAgendaFromCloud(agendaId: string): Promise<void> {
  const cleanId = String(agendaId);
  markScheduleWriteProtection(8_000);
  markAgendaDeletedLocally(cleanId);
  broadcastLocalSync({ type: 'SCHEDULE_DELETED', agendaId: cleanId });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('fmcu:schedule:deleted', { detail: { agendaId: cleanId } }));
  }

  // 1. Delete from Cloudflare D1
  const d1Promise = postCloudEndpoint(
    CLOUDFLARE_D1_API_URL,
    {
      action: 'db_delete_item',
      collection: 'schedules',
      id: cleanId,
    },
    { keepalive: true, timeoutMs: 12_000 }
  );

  // 2. Delete safely from GAS Vault (read-filter-save; NEVER calls destructive db_delete_schedule)
  const gasSchedulePromise = safeDeleteSingleScheduleInGas(cleanId);

  // 3. Save tombstone to GAS Vault 'deleted_schedules' so all devices/roles pick it up
  //    CRITICAL: Abort write if db_get_collection fails so we NEVER wipe existing tombstones!
  const tombstonePromise = (async () => {
    try {
      const getRes = await postCloudEndpoint(
        GAS_VAULT_API_URL,
        {
          action: 'db_get_collection',
          collection: 'deleted_schedules',
        },
        { timeoutMs: 12_000 }
      );
      if (!isCloudRespSuccess(getRes) || !Array.isArray(getRes.data)) {
        console.warn('[FMCU CloudSync] Aborting deleted_schedules tombstone write: read failed.');
        return;
      }
      const updated = [
        ...getRes.data.filter((t: any) => String(t?.id || t) !== cleanId),
        { id: cleanId, deletedAtMs: Date.now() },
      ].slice(-500);

      const estimatedBytes = JSON.stringify(updated).length;
      await postCloudEndpoint(
        GAS_VAULT_API_URL,
        {
          action: 'db_save_collection',
          collection: 'deleted_schedules',
          data: updated,
        },
        { keepalive: estimatedBytes < 44_000, timeoutMs: 15_000 }
      );
    } catch (e) {
      console.warn('Save deleted_schedules tombstone error:', e);
    }
  })();

  await Promise.allSettled([d1Promise, gasSchedulePromise, tombstonePromise]);
}

// ============================================================================
// MASTER TOKO CLOUD SYNC (Cloudflare D1 + GAS Vault with Chunking & Retry)
// ============================================================================
function normalizeCloudStoreRecord(s: any): MasterStore | null {
  if (!s || !s.code || !s.name) return null;
  const lat = Number(s.lat ?? s.latitude ?? 0);
  const lng = Number(s.lng ?? s.longitude ?? 0);
  const cleanLat = Number.isFinite(lat) ? lat : 0;
  const cleanLng = Number.isFinite(lng) ? lng : 0;

  return {
    code: String(s.code).trim().toUpperCase(),
    name: String(s.name).trim(),
    type: String(s.type || 'CVS').trim() || 'CVS',
    city: String(s.city || '').trim(),
    ...(s.region ? { region: String(s.region).trim() } : {}),
    address: String(s.address || '').trim(),
    lat: cleanLat,
    lng: cleanLng,
    latitude: cleanLat,
    longitude: cleanLng,
    email: String(s.email || '').trim(),
    storePhone: String(s.storePhone || '').trim(),
    storeHead: String(s.storeHead || '').trim(),
    areaManager: String(s.areaManager || '').trim(),
    areaManagerEmail: String(s.areaManagerEmail || '').trim(),
    regionalManager: String(s.regionalManager || '').trim(),
    regionalManagerEmail: String(s.regionalManagerEmail || '').trim(),
  };
}

function extractMasterStoresFromRawCollection(
  rawData: any[],
  meta: MasterStoreMetadata | null
): MasterStore[] {
  const chunkRows = rawData.filter((it: any) => it && it._isChunk && Array.isArray(it.items));
  let extracted: MasterStore[] = [];

  if (chunkRows.length > 0) {
    const targetVersion =
      meta?.version && chunkRows.some((c: any) => Number(c.version) === Number(meta.version))
        ? Number(meta.version)
        : Math.max(...chunkRows.map((c: any) => Number(c.version || 0)));

    const activeChunks = chunkRows
      .filter((c: any) => Number(c.version || 0) === targetVersion)
      .sort((a: any, b: any) => Number(a.chunkIndex || 0) - Number(b.chunkIndex || 0));

    const seenChunkIdx = new Set<number>();
    for (const chunk of activeChunks) {
      const idx = Number(chunk.chunkIndex || 0);
      if (seenChunkIdx.has(idx)) continue;
      seenChunkIdx.add(idx);
      for (const rawStore of chunk.items) {
        const norm = normalizeCloudStoreRecord(rawStore);
        if (norm) extracted.push(norm);
      }
    }
  } else {
    for (const rawStore of rawData) {
      const norm = normalizeCloudStoreRecord(rawStore);
      if (norm) extracted.push(norm);
    }
  }

  // Deduplicate by store code
  const byCode = new Map<string, MasterStore>();
  for (const st of extracted) {
    byCode.set(st.code.toUpperCase(), st);
  }
  return Array.from(byCode.values());
}

function extractEmbeddedStoreMeta(rawData: any[]): MasterStoreMetadata | null {
  if (!Array.isArray(rawData)) return null;
  const carrier = rawData.find((it: any) => it && typeof it._metaVersion === 'number' && it._metaVersion > 0);
  if (!carrier) return null;
  const version = Number(carrier._metaVersion);
  return {
    version,
    updatedAt: String(carrier._metaUpdatedAt || new Date(version).toISOString()),
    updatedBy: String(carrier._metaUpdatedBy || 'Admin FMCU'),
    sourceFilename: carrier._metaSource ? String(carrier._metaSource) : undefined,
    totalStores: Number(carrier._metaTotal || rawData.length),
    addedCount: Number(carrier._metaAdded || 0),
    updatedCount: Number(carrier._metaUpdated || 0),
    cloudSynced: true,
  };
}

function extractMetaFromRawCollection(rawMetaData: any): MasterStoreMetadata | null {
  if (!Array.isArray(rawMetaData) || rawMetaData.length === 0) return null;
  const current =
    rawMetaData.find((m: any) => m && m.id === 'current') || rawMetaData[rawMetaData.length - 1];
  if (!current || typeof current.version !== 'number') return null;
  return {
    version: Number(current.version),
    updatedAt: String(current.updatedAt || new Date(current.version).toISOString()),
    updatedBy: String(current.updatedBy || 'Admin FMCU'),
    sourceFilename: current.sourceFilename ? String(current.sourceFilename) : undefined,
    totalStores: Number(current.totalStores || 0),
    addedCount: Number(current.addedCount || 0),
    updatedCount: Number(current.updatedCount || 0),
    cloudSynced: true,
  };
}

async function fetchMasterStoresFromD1(): Promise<{
  stores: MasterStore[];
  meta: MasterStoreMetadata | null;
} | null> {
  // Cloudflare D1 ONLY accepts 'stores' (never query 'master_stores' or 'master_stores_meta' on D1)
  const storesResp = await postCloudEndpoint(
    CLOUDFLARE_D1_API_URL,
    { action: 'db_get_collection', collection: MASTER_STORES_COLLECTION },
    { timeoutMs: 10_000, retries: 1 }
  );

  if (!isCloudRespSuccess(storesResp) || !Array.isArray(storesResp.data)) {
    return null;
  }

  const embeddedMeta = extractEmbeddedStoreMeta(storesResp.data);
  const stores = extractMasterStoresFromRawCollection(storesResp.data, embeddedMeta);
  if (stores.length === 0) return null;

  return {
    stores,
    meta: embeddedMeta
      ? { ...embeddedMeta, totalStores: embeddedMeta.totalStores || stores.length, cloudSynced: true }
      : null,
  };
}

async function fetchMasterStoresFromGas(): Promise<{
  stores: MasterStore[];
  meta: MasterStoreMetadata | null;
} | null> {
  const [metaResp, storesResp] = await Promise.all([
    postCloudEndpoint(
      GAS_VAULT_API_URL,
      { action: 'db_get_collection', collection: GAS_MASTER_STORES_META_COLLECTION },
      { timeoutMs: 18_000, retries: 1 }
    ),
    postCloudEndpoint(
      GAS_VAULT_API_URL,
      { action: 'db_get_collection', collection: MASTER_STORES_COLLECTION },
      { timeoutMs: 22_000, retries: 1 }
    ),
  ]);

  if (!isCloudRespSuccess(storesResp) || !Array.isArray(storesResp.data)) {
    return null;
  }

  const gasMeta =
    isCloudRespSuccess(metaResp) && Array.isArray(metaResp.data)
      ? extractMetaFromRawCollection(metaResp.data)
      : null;
  const embeddedMeta = extractEmbeddedStoreMeta(storesResp.data);
  const meta = gasMeta || embeddedMeta;

  const stores = extractMasterStoresFromRawCollection(storesResp.data, meta);
  if (stores.length === 0) return null;

  return {
    stores,
    meta: meta ? { ...meta, totalStores: meta.totalStores || stores.length, cloudSynced: true } : null,
  };
}

/**
 * Fetch latest Master Toko list & version metadata from Cloudflare D1 (1-call fast read; fallback to GAS Vault)
 */
export async function fetchMasterStoresFromCloud(): Promise<{
  stores: MasterStore[];
  meta: MasterStoreMetadata | null;
} | null> {
  const d1Result = await fetchMasterStoresFromD1();
  if (d1Result && d1Result.stores.length > 0) {
    return d1Result;
  }

  const gasResult = await fetchMasterStoresFromGas();
  if (gasResult && gasResult.stores.length > 0) {
    return gasResult;
  }

  return null;
}

async function pushMasterStoresBackupToGas(
  flatItems: Record<string, any>[],
  _chunks: Record<string, any>[],
  metaItem: Record<string, any>
): Promise<boolean> {
  try {
    // 1. GAS Vault only supports db_save_collection (never db_save_item, which falls through to sendReport!)
    const directResp = await postCloudEndpoint(
      GAS_VAULT_API_URL,
      {
        action: 'db_save_collection',
        collection: MASTER_STORES_COLLECTION,
        data: flatItems,
      },
      { timeoutMs: 30_000, retries: 1 }
    );

    const storesOk = isCloudRespSuccess(directResp);
    if (!storesOk) return false;

    const metaResp = await postCloudEndpoint(
      GAS_VAULT_API_URL,
      {
        action: 'db_save_collection',
        collection: GAS_MASTER_STORES_META_COLLECTION,
        data: [metaItem],
      },
      { timeoutMs: 20_000, retries: 1 }
    );

    return isCloudRespSuccess(metaResp);
  } catch (err) {
    console.warn('GAS master stores backup warning:', err);
    return false;
  }
}

/**
 * Push updated Master Toko list + version metadata to Cloudflare D1 ('stores' single-batch write)
 * and GAS Vault backup (runs fast grace window + background completion after D1 succeeds).
 */
export async function pushMasterStoresToCloud(
  stores: MasterStore[],
  meta: MasterStoreMetadata,
  options: { mode?: 'merge' | 'replace' } = {}
): Promise<CloudSyncResult> {
  const cleanStores: MasterStore[] = [];
  const seen = new Set<string>();
  for (const s of stores) {
    const norm = normalizeCloudStoreRecord(s);
    if (norm && !seen.has(norm.code)) {
      seen.add(norm.code);
      cleanStores.push(norm);
    }
  }

  const version = meta.version || Date.now();
  const updatedAt = meta.updatedAt || new Date(version).toISOString();

  // Keep flat MasterStore records (compatible with D1 'stores' schema) and embed version metadata on item[0]
  const flatItems: Record<string, any>[] = cleanStores.map((st, idx) =>
    idx === 0
      ? {
          id: st.code,
          ...st,
          _metaVersion: version,
          _metaUpdatedAt: updatedAt,
          _metaUpdatedBy: meta.updatedBy || 'Admin FMCU',
          _metaSource: meta.sourceFilename || '',
          _metaTotal: cleanStores.length,
          _metaAdded: meta.addedCount ?? 0,
          _metaUpdated: meta.updatedCount ?? 0,
        }
      : {
          id: st.code,
          ...st,
        }
  );

  const chunks: Record<string, any>[] = [];
  for (let i = 0; i < cleanStores.length; i += MASTER_STORES_CHUNK_SIZE) {
    const chunkIndex = chunks.length;
    chunks.push({
      id: `chunk_v${version}_${String(chunkIndex).padStart(3, '0')}`,
      _isChunk: true,
      chunkIndex,
      totalChunks: Math.ceil(cleanStores.length / MASTER_STORES_CHUNK_SIZE),
      version,
      updatedAt,
      items: cleanStores.slice(i, i + MASTER_STORES_CHUNK_SIZE),
    });
  }

  const metaItem: Record<string, any> = {
    id: 'current',
    version,
    updatedAt,
    updatedBy: meta.updatedBy || 'Admin FMCU',
    sourceFilename: meta.sourceFilename || '',
    totalStores: cleanStores.length,
    addedCount: meta.addedCount ?? 0,
    updatedCount: meta.updatedCount ?? 0,
    chunkCount: chunks.length,
    storageFormat: 'flat_v2',
    mode: options.mode || 'merge',
  };

  // Start D1 primary sync (1 fast db_save_collection call ~1s) and GAS backup in parallel
  const d1Promise = pushCollectionWithFallback(CLOUDFLARE_D1_API_URL, MASTER_STORES_COLLECTION, flatItems, {
    singleItemAction: 'db_save_item',
    singleItemKey: 'item',
    concurrency: 12,
    maxDirectCollectionBytes: 2_500_000,
    timeoutMs: 20_000,
  });

  const gasBackupPromise = pushMasterStoresBackupToGas(flatItems, chunks, metaItem);

  const d1Synced = await d1Promise;
  let gasSynced = false;

  if (d1Synced) {
    // D1 succeeded! Give GAS a brief grace window, then return immediately so Admin UI never stalls.
    const settled = await Promise.race([
      gasBackupPromise.then((res) => ({ done: true as const, res })),
      new Promise<{ done: false; res: boolean }>((resolve) =>
        setTimeout(() => resolve({ done: false, res: false }), GAS_BACKGROUND_GRACE_MS)
      ),
    ]);
    if (settled.done) {
      gasSynced = settled.res;
    }
  } else {
    // D1 failed: await full GAS Vault fallback
    gasSynced = await gasBackupPromise;
  }

  const ok = d1Synced || gasSynced;
  const syncedMeta: MasterStoreMetadata = {
    ...meta,
    version,
    updatedAt,
    totalStores: cleanStores.length,
    cloudSynced: ok,
  };

  broadcastLocalSync({
    type: 'MASTER_STORES_UPDATED',
    meta: syncedMeta,
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('fmcu:master-stores:cloud-synced', {
        detail: { meta: syncedMeta, d1Synced, gasSynced },
      })
    );
  }

  return {
    ok,
    d1Synced,
    gasSynced,
    syncedCount: ok ? cleanStores.length : 0,
    error: ok
      ? undefined
      : 'Gagal menyinkronkan Master Toko ke Cloudflare D1 dan GAS Vault. Perubahan tersimpan lokal.',
  };
}

// ============================================================================
// INSTANT SAME-DEVICE MULTI-TAB BROADCAST CHANNEL
// ============================================================================
let syncChannel: BroadcastChannel | null = null;

function getSyncChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!syncChannel) {
    try {
      syncChannel = new BroadcastChannel('fmcu_teams_realtime_sync');
    } catch {
      syncChannel = null;
    }
  }
  return syncChannel;
}

export function broadcastLocalSync(payload: Record<string, any>): void {
  const ch = getSyncChannel();
  if (ch) {
    try {
      ch.postMessage(payload);
    } catch {
      // ignore
    }
  }
}

export function subscribeToLocalSync(onUpdate: (payload?: any) => void): () => void {
  const ch = getSyncChannel();
  if (!ch) return () => {};
  const handler = (evt: MessageEvent) => onUpdate(evt.data);
  ch.addEventListener('message', handler);
  return () => ch.removeEventListener('message', handler);
}

export function subscribeMasterStoresCloudSync(
  onUpdate: (meta?: MasterStoreMetadata | null) => void
): () => void {
  return subscribeToLocalSync((payload) => {
    if (payload && payload.type === 'MASTER_STORES_UPDATED') {
      onUpdate(payload.meta || null);
    }
  });
}
