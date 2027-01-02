import { ActualAttendanceSilentAudit, ScheduleAgenda } from '../types';
import { isSamePersonName } from '../data/masterStoresData';
import { resolvePrimaryAgendaGeoPoint } from '../utils/mapGeoUtils';
import { pushSingleAgendaToCloud, loadAgendasFromIdb } from './cloudScheduleSyncService';
import { notifyMonitoringSheetAttendance } from './monitoringSheetSyncService';

// ============================================================================
// AUTOMATIC SYSTEM ATTENDANCE & REAL WIB 1-50M STORE GEOFENCE ENGINE
// - Real WIB Clock: Uses Date.now() calibrated by server HTTP Date header
//   (NEVER performance.now(), which freezes when mobile screens sleep!)
// - Battery-Safe GPS: No 24/7 high-accuracy watchPosition; high-accuracy GPS
//   activates ONLY while viewing/editing today's Visit agenda and auto-sleeps
//   when screen locks or check-in/out settles.
// - Real Actual IN & OUT:
//   * Immutable Actual IN (only records once on today's visit, never re-spams)
//   * Tracks lastAtStore timestamp locally so Actual OUT reflects real exit/finish time
//   * Auto-records Actual OUT on Preview/Submit/Sync or confirmed geofence exit (>180m)
// ============================================================================

export const STRICT_STORE_RADIUS_METERS = 50; // Radius toko target 1-50m
const MAX_INDOOR_ACCURACY_COMPENSATION_METERS = 30; // Kompensasi GPS indoor (mall/gedung) maks 30m
const MAX_RAW_DISTANCE_WITH_COMPENSATION_METERS = 80;
const AUTO_EXIT_RADIUS_METERS = 180; // Jarak keluar toko terkonfirmasi untuk auto-OUT
const MIN_VISIT_MINUTES_BEFORE_AUTO_EXIT = 3; // Hindari false auto-OUT saat sinyal GPS melompat sesaat

const ATTENDANCE_MAP_STORAGE_KEY = 'fmcu_actual_attendance_map_v2';
const OFFLINE_SYNC_QUEUE_KEY = 'fmcu_actual_attendance_offline_queue_v2';
const LAST_AT_STORE_MAP_KEY = 'fmcu_last_at_store_map_v1';

// Invalidate legacy dummy attendance map
try {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem('fmcu_actual_attendance_map_v1');
    localStorage.removeItem('fmcu_actual_attendance_offline_queue_v1');
  }
} catch {
  // ignore
}

export interface SilentGpsSnapshot {
  lat: number;
  lng: number;
  accuracyMeters: number;
  capturedAtMs: number;
}

interface LastAtStoreEntry {
  timeWib: string;
  iso: string;
  lat: number;
  lng: number;
  accuracyMeters: number;
  distanceMeters: number;
  recordedAtMs: number;
}

// Server-calibrated real wall clock offset (Date.now() advances cleanly across mobile sleep!)
let serverClockOffsetMs = 0;
let hasServerClockCalibration = false;

let latestSilentGps: SilentGpsSnapshot | null = null;
let watchId: number | null = null;
let lowPowerMonitorTimerId: ReturnType<typeof setInterval> | null = null;
let activeHighAccuracyWatchConsumers = 0;
let activeLowPowerMonitorConsumers = 0;
let lastSubscriberNotifyMs = 0;
let lastNotifiedCoords: { lat: number; lng: number } | null = null;
const gpsSubscribers = new Set<(snapshot: SilentGpsSnapshot) => void>();

/**
 * Calibrate local wall-clock against an authoritative HTTP Date response header
 * (e.g. Cloudflare D1 / Edge API). Unlike performance.now(), Date.now() stays real
 * across iOS/Android background sleep & screen lock.
 */
export function calibrateServerClockFromHeader(dateHeader: string | null | undefined): void {
  if (!dateHeader) return;
  const serverMs = Date.parse(dateHeader);
  if (!Number.isFinite(serverMs) || serverMs < 1_700_000_000_000) return;
  const offset = serverMs - Date.now();
  // Smooth update; ignore absurdly corrupted headers (> 7 days off)
  if (Math.abs(offset) < 7 * 86_400_000) {
    serverClockOffsetMs = offset;
    hasServerClockCalibration = true;
  }
}

/**
 * Return latest cached GPS snapshot without waking up hardware GNSS chip
 */
export function getLatestSilentGpsSnapshot(maxAgeMs = 120_000): SilentGpsSnapshot | null {
  if (!latestSilentGps) return null;
  if (Date.now() - latestSilentGps.capturedAtMs > maxAgeMs) return null;
  return latestSilentGps;
}

/**
 * Subscribe to throttled silent GPS updates for automatic geofence triggers
 */
export function subscribeSilentGpsUpdates(
  cb: (snapshot: SilentGpsSnapshot) => void
): () => void {
  gpsSubscribers.add(cb);
  if (latestSilentGps && Date.now() - latestSilentGps.capturedAtMs < 60_000) {
    cb(latestSilentGps);
  }
  return () => {
    gpsSubscribers.delete(cb);
  };
}

/**
 * Returns real current wall-clock timestamp (calibrated with server Date header when available).
 * NEVER uses performance.now() across mobile sleep (which caused frozen 06:25 / 08:19 timestamps!).
 */
export function getTrustedNow(): { now: Date; clockTamperDetected: boolean } {
  const calibratedMs = Date.now() + (hasServerClockCalibration ? serverClockOffsetMs : 0);
  const clockTamperDetected =
    hasServerClockCalibration && Math.abs(serverClockOffsetMs) > 5 * 60_000;
  return {
    now: new Date(calibratedMs),
    clockTamperDetected,
  };
}

/**
 * Format exact HH:mm WIB strictly in Asia/Jakarta timezone regardless of phone timezone setting
 */
export function formatTimeWib(date: Date): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const hh = parts.find((p) => p.type === 'hour')?.value || '00';
    const mm = parts.find((p) => p.type === 'minute')?.value || '00';
    return `${hh === '24' ? '00' : hh}:${mm} WIB`;
  } catch {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${hh}:${mm} WIB`;
  }
}

/**
 * Format exact YYYY-MM-DD strictly in Asia/Jakarta (WIB) timezone
 */
export function getTodayWibYmd(date: Date = getTrustedNow().now): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback below
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseTimeWibToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const cleaned = timeStr.replace(/WIB/i, '').trim();
  const match = cleaned.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (isNaN(h) || isNaN(m)) return null;
  return h * 60 + m;
}

/**
 * Haversine distance in meters between two coordinates
 */
export function computeDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Evaluates whether GPS fix is inside store geofence (1-50m strict, with bounded indoor accuracy allowance)
 */
function isWithinStoreGeofence(distanceMeters: number, accuracyMeters?: number): boolean {
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0) return false;
  if (distanceMeters <= STRICT_STORE_RADIUS_METERS) return true;
  // Indoor mall/office towers often report 30-90m GPS accuracy while standing right inside the store.
  // Allow modest compensation ONLY when raw distance <= 80m and accuracy <= 100m.
  if (
    accuracyMeters !== undefined &&
    accuracyMeters > 15 &&
    accuracyMeters <= 100 &&
    distanceMeters <= MAX_RAW_DISTANCE_WITH_COMPENSATION_METERS
  ) {
    const compensation = Math.min(accuracyMeters * 0.4, MAX_INDOOR_ACCURACY_COMPENSATION_METERS);
    return distanceMeters - compensation <= STRICT_STORE_RADIUS_METERS;
  }
  return false;
}

function publishGpsSnapshot(pos: GeolocationPosition, forceNotify = false): SilentGpsSnapshot {
  const snap: SilentGpsSnapshot = {
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    accuracyMeters: Math.round(pos.coords.accuracy || 15),
    capturedAtMs: Date.now(),
  };
  latestSilentGps = snap;

  try {
    localStorage.setItem(
      'fmcu_live_gps',
      `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`
    );
    localStorage.setItem('fmcu_live_gps_timestamp', String(snap.capturedAtMs));
    sessionStorage.setItem('fmcu_gps_verified', 'true');
  } catch {
    // ignore storage errors
  }

  // Throttle subscriber notifications (min 12s OR moved >= 15m) to save mobile CPU & battery
  const nowMs = Date.now();
  const movedMeters = lastNotifiedCoords
    ? computeDistanceMeters(lastNotifiedCoords.lat, lastNotifiedCoords.lng, snap.lat, snap.lng)
    : 999;

  if (forceNotify || nowMs - lastSubscriberNotifyMs >= 12_000 || movedMeters >= 15) {
    lastSubscriberNotifyMs = nowMs;
    lastNotifiedCoords = { lat: snap.lat, lng: snap.lng };
    gpsSubscribers.forEach((cb) => {
      try {
        cb(snap);
      } catch {
        // ignore subscriber error
      }
    });
  }

  return snap;
}

function stopHardwareGpsWatch(): void {
  if (watchId !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      navigator.geolocation.clearWatch(watchId);
    } catch {
      // ignore
    }
    watchId = null;
  }
}

function stopLowPowerMonitorTimer(): void {
  if (lowPowerMonitorTimerId !== null) {
    clearInterval(lowPowerMonitorTimerId);
    lowPowerMonitorTimerId = null;
  }
}

function ensureHardwareGpsWatch(): void {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    document.hidden ||
    !('geolocation' in navigator) ||
    activeHighAccuracyWatchConsumers <= 0 ||
    watchId !== null
  ) {
    return;
  }

  try {
    watchId = navigator.geolocation.watchPosition(
      (pos) => publishGpsSnapshot(pos, false),
      () => {},
      { enableHighAccuracy: true, maximumAge: 20_000, timeout: 12_000 }
    );
  } catch {
    // ignore
  }
}

function ensureLowPowerMonitorTimer(): void {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    document.hidden ||
    !('geolocation' in navigator) ||
    activeLowPowerMonitorConsumers <= 0 ||
    activeHighAccuracyWatchConsumers > 0 ||
    lowPowerMonitorTimerId !== null
  ) {
    return;
  }

  // Low-power A-GPS/Wi-Fi poll every 90s while already checked-in (zero continuous GNSS radio heat!)
  lowPowerMonitorTimerId = setInterval(() => {
    if (typeof document !== 'undefined' && document.hidden) return;
    if (activeHighAccuracyWatchConsumers > 0) return;
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => publishGpsSnapshot(pos, false),
        () => {},
        { enableHighAccuracy: false, maximumAge: 45_000, timeout: 6_000 }
      );
    } catch {
      // ignore
    }
  }, 90_000);
}

let visibilityListenerAttached = false;

function attachVisibilityBatteryGuard(): void {
  if (typeof document === 'undefined' || visibilityListenerAttached) return;
  visibilityListenerAttached = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      // BATTERY SAVER: Immediately power down GNSS hardware & timers when phone locks or tab backgrounds
      stopHardwareGpsWatch();
      stopLowPowerMonitorTimer();
    } else {
      if (activeHighAccuracyWatchConsumers > 0) {
        ensureHardwareGpsWatch();
      } else if (activeLowPowerMonitorConsumers > 0) {
        ensureLowPowerMonitorTimer();
      }
    }
  });
}

/**
 * Battery-safe boot positioning: performs ONE low-power A-GPS/Wi-Fi fix (no continuous watchPosition!).
 * High-accuracy GNSS only activates on demand via startStoreGeofenceWatch({ mode: 'checkin' }).
 */
export function initSilentBackgroundPositioning(): void {
  if (typeof window === 'undefined' || !('geolocation' in navigator)) return;
  attachVisibilityBatteryGuard();

  // Skip if we already have a fresh fix (< 60s, guarding against backwards clock jump)
  const bootCacheAge = latestSilentGps ? Date.now() - latestSilentGps.capturedAtMs : Infinity;
  if (bootCacheAge >= 0 && bootCacheAge < 60_000) return;
  if (typeof document !== 'undefined' && document.hidden) return;

  try {
    navigator.geolocation.getCurrentPosition(
      (pos) => publishGpsSnapshot(pos, false),
      () => {},
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60_000 }
    );
  } catch {
    // Silent fail
  }
}

/**
 * Reference-counted adaptive store geofence watcher:
 * - mode 'checkin' (default): High-accuracy GNSS watch while waiting to stamp Actual IN (1-50m).
 * - mode 'monitor': Immediately powers down continuous GNSS watch and switches to a 90s low-power
 *   A-GPS/Wi-Fi check to track lastAtStore & detect physical departure (>180m) with near-zero battery use!
 */
export function startStoreGeofenceWatch(
  options: { mode?: 'checkin' | 'monitor' } = {}
): () => void {
  if (typeof window === 'undefined' || !('geolocation' in navigator)) {
    return () => {};
  }
  const mode = options.mode === 'monitor' ? 'monitor' : 'checkin';
  attachVisibilityBatteryGuard();

  if (mode === 'checkin') {
    activeHighAccuracyWatchConsumers++;
    stopLowPowerMonitorTimer();
    if (typeof document === 'undefined' || !document.hidden) {
      const watchCacheAge = latestSilentGps ? Date.now() - latestSilentGps.capturedAtMs : Infinity;
      if (watchCacheAge < 0 || watchCacheAge > 20_000) {
        try {
          navigator.geolocation.getCurrentPosition(
            (pos) => publishGpsSnapshot(pos, true),
            () => {},
            { enableHighAccuracy: true, timeout: 6000, maximumAge: 20_000 }
          );
        } catch {
          // ignore
        }
      }
      ensureHardwareGpsWatch();
    }
  } else {
    activeLowPowerMonitorConsumers++;
    if (typeof document === 'undefined' || !document.hidden) {
      ensureLowPowerMonitorTimer();
    }
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (mode === 'checkin') {
      activeHighAccuracyWatchConsumers = Math.max(0, activeHighAccuracyWatchConsumers - 1);
      if (activeHighAccuracyWatchConsumers === 0) {
        stopHardwareGpsWatch();
        if (activeLowPowerMonitorConsumers > 0) {
          ensureLowPowerMonitorTimer();
        }
      }
    } else {
      activeLowPowerMonitorConsumers = Math.max(0, activeLowPowerMonitorConsumers - 1);
      if (activeLowPowerMonitorConsumers === 0) {
        stopLowPowerMonitorTimer();
      }
    }
  };
}

/**
 * Attempt a fast silent GPS read (max 2500ms) or return recent cached snapshot
 */
const MAX_STALE_GPS_FALLBACK_MS = 3 * 60_000; // Never return hours-old GPS on timeout/error

function getRecentCachedGpsOrNull(): SilentGpsSnapshot | null {
  if (!latestSilentGps) return null;
  const age = Date.now() - latestSilentGps.capturedAtMs;
  return age >= 0 && age <= MAX_STALE_GPS_FALLBACK_MS ? latestSilentGps : null;
}

export async function acquireSilentGpsSnapshot(
  options: { forceFresh?: boolean; highAccuracy?: boolean } = {}
): Promise<SilentGpsSnapshot | null> {
  const cacheAgeMs = latestSilentGps ? Date.now() - latestSilentGps.capturedAtMs : Infinity;
  if (!options.forceFresh && cacheAgeMs >= 0 && cacheAgeMs < 35_000) {
    return latestSilentGps;
  }
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return getRecentCachedGpsOrNull();
  }

  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(getRecentCachedGpsOrNull());
      }
    }, 2500);

    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          clearTimeout(timer);
          const snap = publishGpsSnapshot(pos, false);
          if (!settled) {
            settled = true;
            resolve(snap);
          }
        },
        () => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            resolve(getRecentCachedGpsOrNull());
          }
        },
        {
          enableHighAccuracy: options.highAccuracy !== false,
          timeout: 2400,
          maximumAge: options.forceFresh ? 0 : 25_000,
        }
      );
    } catch {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve(getRecentCachedGpsOrNull());
      }
    }
  });
}

/**
 * Track the real last time the user was confirmed inside the store geofence (local-only, zero cloud spam)
 */
function loadLastAtStoreMap(): Record<string, LastAtStoreEntry> {
  try {
    const raw = localStorage.getItem(LAST_AT_STORE_MAP_KEY);
    if (!raw) return {};
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}

export function getLastSeenAtStore(agendaId: string): LastAtStoreEntry | null {
  const map = loadLastAtStoreMap();
  return map[agendaId] || null;
}

export function recordLastSeenAtStore(
  targetAgenda: ScheduleAgenda,
  gps: SilentGpsSnapshot,
  distanceMeters: number
): void {
  if (!targetAgenda?.id) return;
  try {
    const map = loadLastAtStoreMap();
    const prev = map[targetAgenda.id];
    const nowMs = Date.now();
    // Throttle local writes to once per 60s
    if (prev && nowMs - prev.recordedAtMs < 60_000) return;
    const { now } = getTrustedNow();
    map[targetAgenda.id] = {
      timeWib: formatTimeWib(now),
      iso: now.toISOString(),
      lat: gps.lat,
      lng: gps.lng,
      accuracyMeters: gps.accuracyMeters,
      distanceMeters,
      recordedAtMs: nowMs,
    };
    // Prune entries older than 7 days to keep localStorage tiny
    const cutoff = nowMs - 7 * 86_400_000;
    for (const k of Object.keys(map)) {
      if ((map[k]?.recordedAtMs || 0) < cutoff) delete map[k];
    }
    localStorage.setItem(LAST_AT_STORE_MAP_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

/**
 * Evaluate current GPS distance against the target store's coordinates (Strict 1-50m rule)
 */
export async function checkStoreGeofence50m(targetAgenda: ScheduleAgenda): Promise<{
  withinRadius50m: boolean;
  distanceMeters: number | null;
  storeLat: number;
  storeLng: number;
  userLat?: number;
  userLng?: number;
}> {
  const storePoint = resolvePrimaryAgendaGeoPoint(targetAgenda);
  const gps = await acquireSilentGpsSnapshot();
  if (!gps) {
    return {
      withinRadius50m: false,
      distanceMeters: null,
      storeLat: storePoint.lat,
      storeLng: storePoint.lng,
    };
  }
  const distanceMeters = computeDistanceMeters(
    gps.lat,
    gps.lng,
    storePoint.lat,
    storePoint.lng
  );
  return {
    withinRadius50m: isWithinStoreGeofence(distanceMeters, gps.accuracyMeters),
    distanceMeters,
    storeLat: storePoint.lat,
    storeLng: storePoint.lng,
    userLat: gps.lat,
    userLng: gps.lng,
  };
}

/**
 * Load locally persisted attendance map (by agenda.id)
 */
export function loadLocalAttendanceMap(): Record<
  string,
  {
    actualIn?: string;
    actualOut?: string;
    actualInIso?: string;
    actualOutIso?: string;
    completed?: boolean;
    silentAudit?: ActualAttendanceSilentAudit;
  }
> {
  try {
    const raw = localStorage.getItem(ATTENDANCE_MAP_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}

function saveLocalAttendanceEntry(
  agendaId: string,
  entry: {
    actualIn?: string;
    actualOut?: string;
    actualInIso?: string;
    actualOutIso?: string;
    completed?: boolean;
    silentAudit?: ActualAttendanceSilentAudit;
  }
): void {
  try {
    const map = loadLocalAttendanceMap();
    map[agendaId] = { ...(map[agendaId] || {}), ...entry };
    localStorage.setItem(ATTENDANCE_MAP_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

/**
 * Merge local offline/online attendance records into any agenda list
 */
export function hydrateAgendasWithLocalAttendance(
  agendas: ScheduleAgenda[]
): ScheduleAgenda[] {
  const map = loadLocalAttendanceMap();
  if (!map || Object.keys(map).length === 0) return agendas;

  return agendas.map((item) => {
    const local = map[item.id];
    if (!local) return item;

    const remoteManualIn = Boolean(item.silentAudit?.manualOverrideIn);
    const localManualIn = Boolean(local.silentAudit?.manualOverrideIn);
    const remoteManualOut = Boolean(item.silentAudit?.manualOverrideOut);
    const localManualOut = Boolean(local.silentAudit?.manualOverrideOut);

    // Honor authoritative manual overrides from cloud unless local also carries a manual override
    const useRemoteIn = remoteManualIn && !localManualIn && Boolean(item.actualIn);
    const useRemoteOut = remoteManualOut && !localManualOut && Boolean(item.actualOut);

    return {
      ...item,
      actualIn: useRemoteIn ? item.actualIn : local.actualIn || item.actualIn,
      actualOut: useRemoteOut ? item.actualOut : local.actualOut || item.actualOut,
      actualInIso: useRemoteIn ? item.actualInIso : local.actualInIso || item.actualInIso,
      actualOutIso: useRemoteOut ? item.actualOutIso : local.actualOutIso || item.actualOutIso,
      completed: local.completed !== undefined ? Boolean(local.completed || item.completed) : item.completed,
      silentAudit: {
        ...(item.silentAudit || {}),
        ...(local.silentAudit || {}),
        ...(useRemoteIn
          ? {
              manualOverrideIn: item.silentAudit?.manualOverrideIn,
              inTimingStatus: item.silentAudit?.inTimingStatus,
              lateMinutes: item.silentAudit?.lateMinutes,
            }
          : {}),
        ...(useRemoteOut
          ? {
              manualOverrideOut: item.silentAudit?.manualOverrideOut,
              outTimingStatus: item.silentAudit?.outTimingStatus,
              earlyOutMinutes: item.silentAudit?.earlyOutMinutes,
            }
          : {}),
      },
    };
  });
}

function enqueueOfflineAttendanceSync(updatedAgenda: ScheduleAgenda): void {
  try {
    const raw = localStorage.getItem(OFFLINE_SYNC_QUEUE_KEY);
    const queue: Record<string, ScheduleAgenda> = raw ? JSON.parse(raw) : {};
    queue[updatedAgenda.id] = updatedAgenda;
    localStorage.setItem(OFFLINE_SYNC_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // ignore
  }
}

/**
 * Flush pending offline attendance records to Cloud Server.
 * Patches ONLY attendance fields onto the latest known agenda snapshot so newer
 * kendala / rescheduleRequest edits are never clobbered, and notifies Monitoring Sheet.
 */
export async function flushOfflineAttendanceQueue(): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  try {
    const raw = localStorage.getItem(OFFLINE_SYNC_QUEUE_KEY);
    if (!raw) return;
    const queue: Record<string, ScheduleAgenda> = JSON.parse(raw) || {};
    const ids = Object.keys(queue);
    if (ids.length === 0) return;

    const idbSnap = await loadAgendasFromIdb().catch(() => null);
    const latestById = new Map<string, ScheduleAgenda>();
    if (idbSnap && Array.isArray(idbSnap.agendas)) {
      for (const a of idbSnap.agendas) {
        if (a && a.id) latestById.set(String(a.id), a);
      }
    }

    for (const id of ids) {
      const queuedAgenda = queue[id];
      const latestBase = latestById.get(String(id)) || queuedAgenda;
      const syncedAgenda: ScheduleAgenda = {
        ...latestBase,
        actualIn: queuedAgenda.actualIn || latestBase.actualIn,
        actualOut: queuedAgenda.actualOut || latestBase.actualOut,
        actualInIso: queuedAgenda.actualInIso || latestBase.actualInIso,
        actualOutIso: queuedAgenda.actualOutIso || latestBase.actualOutIso,
        completed: Boolean(queuedAgenda.completed || latestBase.completed),
        silentAudit: {
          ...(latestBase.silentAudit || {}),
          ...(queuedAgenda.silentAudit || {}),
          syncStatus: 'SYNCED',
          lastSyncedAt: new Date().toISOString(),
        },
      };
      const pushRes = await pushSingleAgendaToCloud(syncedAgenda);
      if (pushRes && pushRes.ok) {
        notifyMonitoringSheetAttendance(syncedAgenda);
        saveLocalAttendanceEntry(id, {
          actualIn: syncedAgenda.actualIn,
          actualOut: syncedAgenda.actualOut,
          actualInIso: syncedAgenda.actualInIso,
          actualOutIso: syncedAgenda.actualOutIso,
          completed: syncedAgenda.completed,
          silentAudit: syncedAgenda.silentAudit,
        });
        delete queue[id];
      }
    }

    localStorage.setItem(OFFLINE_SYNC_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // keep in queue for next retry
  }
}

/**
 * Compute daily multi-store context for a person on a specific date
 */
export function getDailyStoreSequenceInfo(
  targetAgenda: ScheduleAgenda,
  allAgendas: ScheduleAgenda[]
): {
  storeOrderIndex: number;
  totalStoresToday: number;
  sameDayVisitAgendas: ScheduleAgenda[];
  previousStoreAgenda: ScheduleAgenda | null;
} {
  const sameDayVisitAgendas = allAgendas
    .filter(
      (a) =>
        a.date === targetAgenda.date &&
        a.category === 'VISIT' &&
        (isSamePersonName(a.pic, targetAgenda.pic) || a.pic === targetAgenda.pic)
    )
    .sort((a, b) => {
      if (a.actualInIso && b.actualInIso) {
        return a.actualInIso.localeCompare(b.actualInIso);
      }
      if (a.actualInIso) return -1;
      if (b.actualInIso) return 1;
      return (
        (a.time || '08:30').localeCompare(b.time || '08:30') ||
        a.id.localeCompare(b.id)
      );
    });

  const idx = sameDayVisitAgendas.findIndex((a) => a.id === targetAgenda.id);
  const storeOrderIndex = idx >= 0 ? idx + 1 : 1;
  const totalStoresToday = Math.max(1, sameDayVisitAgendas.length);
  const previousStoreAgenda = idx > 0 ? sameDayVisitAgendas[idx - 1] : null;

  return {
    storeOrderIndex,
    totalStoresToday,
    sameDayVisitAgendas,
    previousStoreAgenda,
  };
}

/**
 * AUTOMATIC SYSTEM ACTUAL IN:
 * - Strictly requires today's date (Asia/Jakarta WIB) and GPS within store radius!
 * - Immutable once recorded: never overwrites original actualIn/lateMinutes/inLat or re-spams cloud!
 * - While already checked IN, quietly tracks lastAtStore and detects real geofence exit (>180m) for Auto-OUT!
 */
const inFlightCheckInByAgendaId = new Map<
  string,
  Promise<{
    updatedTarget: ScheduleAgenda;
    autoClosedPrevStore?: ScheduleAgenda;
    autoCheckedOutTarget?: ScheduleAgenda;
    recorded: boolean;
    withinRadius50m: boolean;
    distanceMeters?: number;
  }>
>();

export async function performSilentActualCheckIn(
  targetAgenda: ScheduleAgenda,
  allAgendas: ScheduleAgenda[],
  options: { forceFreshGps?: boolean } = {}
): Promise<{
  updatedTarget: ScheduleAgenda;
  autoClosedPrevStore?: ScheduleAgenda;
  autoCheckedOutTarget?: ScheduleAgenda;
  recorded: boolean;
  withinRadius50m: boolean;
  distanceMeters?: number;
}> {
  const lockKey = String(targetAgenda?.id || '');
  const existingFlight = lockKey ? inFlightCheckInByAgendaId.get(lockKey) : undefined;
  if (existingFlight) {
    return existingFlight;
  }

  const run = performSilentActualCheckInInternal(targetAgenda, allAgendas, options).finally(() => {
    if (lockKey) inFlightCheckInByAgendaId.delete(lockKey);
  });
  if (lockKey) {
    inFlightCheckInByAgendaId.set(lockKey, run);
  }
  return run;
}

async function performSilentActualCheckInInternal(
  targetAgenda: ScheduleAgenda,
  allAgendas: ScheduleAgenda[],
  options: { forceFreshGps?: boolean } = {}
): Promise<{
  updatedTarget: ScheduleAgenda;
  autoClosedPrevStore?: ScheduleAgenda;
  autoCheckedOutTarget?: ScheduleAgenda;
  recorded: boolean;
  withinRadius50m: boolean;
  distanceMeters?: number;
}> {
  const { now, clockTamperDetected } = getTrustedNow();
  const timeWib = formatTimeWib(now);
  const nowIso = now.toISOString();
  const todayWib = getTodayWibYmd(now);
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

  const localEntry = loadLocalAttendanceMap()[targetAgenda.id];
  const existingActualIn = targetAgenda.actualIn || localEntry?.actualIn;
  const existingActualInIso = targetAgenda.actualInIso || localEntry?.actualInIso;
  const existingActualOut = targetAgenda.actualOut || localEntry?.actualOut;

  // 1. Silent GPS acquisition & store distance check
  const gps = await acquireSilentGpsSnapshot({ forceFresh: options.forceFreshGps });
  const storePoint = resolvePrimaryAgendaGeoPoint(targetAgenda);
  let distanceToStore: number | undefined;

  if (gps && !storePoint.isFallbackHub) {
    distanceToStore = computeDistanceMeters(
      gps.lat,
      gps.lng,
      storePoint.lat,
      storePoint.lng
    );
  }

  const withinRadius50m =
    !storePoint.isFallbackHub &&
    distanceToStore !== undefined &&
    isWithinStoreGeofence(distanceToStore, gps?.accuracyMeters);

  // 2. IMMUTABILITY GUARD: If Actual IN is already recorded, NEVER overwrite IN or spam cloud!
  if (existingActualIn) {
    if (withinRadius50m && gps && distanceToStore !== undefined && !existingActualOut) {
      // Quietly update real last-seen-at-store timestamp locally (zero cloud writes)
      recordLastSeenAtStore(targetAgenda, gps, distanceToStore);
    } else if (
      !existingActualOut &&
      targetAgenda.date === todayWib &&
      gps &&
      distanceToStore !== undefined &&
      distanceToStore >= AUTO_EXIT_RADIUS_METERS &&
      gps.accuracyMeters <= 65
    ) {
      // Confirmed physical departure from store (>180m with good GPS accuracy) -> Auto-record real OUT!
      const inMs = existingActualInIso ? Date.parse(existingActualInIso) : 0;
      const elapsedMin = inMs > 0 ? (now.getTime() - inMs) / 60_000 : MIN_VISIT_MINUTES_BEFORE_AUTO_EXIT;
      if (elapsedMin >= MIN_VISIT_MINUTES_BEFORE_AUTO_EXIT) {
        const exitRes = await performSilentActualCheckOut(
          {
            ...targetAgenda,
            actualIn: existingActualIn,
            actualInIso: existingActualInIso,
          },
          allAgendas,
          { allowAfterSubmit: true, reason: 'GEOFENCE_EXIT' }
        );
        if (exitRes.recorded) {
          return {
            updatedTarget: exitRes.updatedTarget,
            autoCheckedOutTarget: exitRes.updatedTarget,
            recorded: false,
            withinRadius50m: false,
            distanceMeters: distanceToStore,
          };
        }
      }
    }

    return {
      updatedTarget: {
        ...targetAgenda,
        actualIn: existingActualIn,
        actualInIso: existingActualInIso,
        actualOut: existingActualOut || targetAgenda.actualOut,
      },
      recorded: false,
      withinRadius50m,
      distanceMeters: distanceToStore,
    };
  }

  // 3. DATE GUARD: Never stamp today's live clock as Actual IN on past or future dates
  if (targetAgenda.date && targetAgenda.date !== todayWib) {
    return {
      updatedTarget: targetAgenda,
      recorded: false,
      withinRadius50m,
      distanceMeters: distanceToStore,
    };
  }

  // 4. STRICT RULE: Record Actual IN ONLY if GPS is verified within store radius!
  if (!withinRadius50m) {
    const blockedAudit: ActualAttendanceSilentAudit = {
      ...(targetAgenda.silentAudit || {}),
      inLat: gps?.lat,
      inLng: gps?.lng,
      inAccuracyMeters: gps?.accuracyMeters,
      inDistanceToStoreMeters: distanceToStore,
      inLocationStatus: 'OUTSIDE_STORE_RADIUS',
    };
    return {
      updatedTarget: {
        ...targetAgenda,
        silentAudit: blockedAudit,
      },
      recorded: false,
      withinRadius50m: false,
      distanceMeters: distanceToStore,
    };
  }

  // Store initial last-seen-at-store timestamp immediately upon verified arrival
  if (gps && distanceToStore !== undefined) {
    recordLastSeenAtStore(targetAgenda, gps, distanceToStore);
  }

  const locationStatus: ActualAttendanceSilentAudit['inLocationStatus'] = 'VERIFIED_AT_STORE';

  // 5. Multi-store daily sequence analysis (supports 1 day 2-4+ stores)
  const { storeOrderIndex, totalStoresToday, previousStoreAgenda } =
    getDailyStoreSequenceInfo(targetAgenda, allAgendas);

  let autoClosedPrevStore: ScheduleAgenda | undefined;
  let transitMinutesFromPrevStore: number | undefined;

  if (previousStoreAgenda && previousStoreAgenda.actualIn && !previousStoreAgenda.actualOut) {
    // Prefer previous store's real last-seen-at-store time rather than falsely stamping next store's arrival time!
    const prevLastSeen = getLastSeenAtStore(previousStoreAgenda.id);
    const prevOutWib = prevLastSeen?.timeWib || timeWib;
    const prevOutIso = prevLastSeen?.iso || nowIso;

    const prevAudit: ActualAttendanceSilentAudit = {
      ...(previousStoreAgenda.silentAudit || {}),
      outLat: prevLastSeen?.lat ?? gps?.lat,
      outLng: prevLastSeen?.lng ?? gps?.lng,
      outAccuracyMeters: prevLastSeen?.accuracyMeters ?? gps?.accuracyMeters,
      outDistanceToStoreMeters: prevLastSeen?.distanceMeters,
      outLocationStatus: prevLastSeen ? 'VERIFIED_AT_STORE' : 'OUTSIDE_STORE_RADIUS',
      outTimingStatus: 'TRANSIT_TO_NEXT_STORE',
      recordedOfflineOut: isOffline,
      syncStatus: isOffline ? 'OFFLINE_QUEUED' : 'SYNCED',
      lastSyncedAt: isOffline ? undefined : nowIso,
    };
    autoClosedPrevStore = {
      ...previousStoreAgenda,
      actualOut: prevOutWib,
      actualOutIso: prevOutIso,
      completed: true,
      silentAudit: prevAudit,
    };
    saveLocalAttendanceEntry(autoClosedPrevStore.id, {
      actualIn: autoClosedPrevStore.actualIn,
      actualOut: autoClosedPrevStore.actualOut,
      actualInIso: autoClosedPrevStore.actualInIso,
      actualOutIso: autoClosedPrevStore.actualOutIso,
      completed: true,
      silentAudit: prevAudit,
    });
    if (isOffline) {
      enqueueOfflineAttendanceSync(autoClosedPrevStore);
    } else {
      pushSingleAgendaToCloud(autoClosedPrevStore);
    }

    const prevOutMin = parseTimeWibToMinutes(prevOutWib);
    const currInMin = parseTimeWibToMinutes(timeWib);
    if (prevOutMin !== null && currInMin !== null && currInMin >= prevOutMin) {
      transitMinutesFromPrevStore = currInMin - prevOutMin;
    }
  } else if (previousStoreAgenda?.actualOut) {
    const prevOutMin = parseTimeWibToMinutes(previousStoreAgenda.actualOut);
    const currInMin = parseTimeWibToMinutes(timeWib);
    if (prevOutMin !== null && currInMin !== null && currInMin >= prevOutMin) {
      transitMinutesFromPrevStore = currInMin - prevOutMin;
    }
  }

  // 6. Evaluate 08:30 Working Hours Rule using real WIB arrival time
  const inMinutes = parseTimeWibToMinutes(timeWib) ?? 8 * 60 + 30;
  const targetStartMinutes = 8 * 60 + 30; // 08:30 WIB
  let inTimingStatus: ActualAttendanceSilentAudit['inTimingStatus'] = 'ON_TIME';
  let lateMinutes = 0;

  if (storeOrderIndex > 1) {
    inTimingStatus = 'CONTINUATION_VISIT';
  } else if (inMinutes > targetStartMinutes) {
    inTimingStatus = 'LATE';
    lateMinutes = inMinutes - targetStartMinutes;
  }

  const nextAudit: ActualAttendanceSilentAudit = {
    ...(targetAgenda.silentAudit || {}),
    inLat: gps?.lat,
    inLng: gps?.lng,
    inAccuracyMeters: gps?.accuracyMeters,
    inDistanceToStoreMeters: distanceToStore,
    inLocationStatus: locationStatus,
    storeOrderIndex,
    totalStoresToday,
    transitMinutesFromPrevStore,
    inTimingStatus,
    lateMinutes: lateMinutes > 0 ? lateMinutes : undefined,
    clockTamperDetected: clockTamperDetected || targetAgenda.silentAudit?.clockTamperDetected,
    recordedOfflineIn: isOffline,
    syncStatus: isOffline ? 'OFFLINE_QUEUED' : 'SYNCED',
    lastSyncedAt: isOffline ? undefined : nowIso,
  };

  const updatedTarget: ScheduleAgenda = {
    ...targetAgenda,
    actualIn: timeWib,
    actualInIso: nowIso,
    silentAudit: nextAudit,
  };

  saveLocalAttendanceEntry(updatedTarget.id, {
    actualIn: updatedTarget.actualIn,
    actualInIso: updatedTarget.actualInIso,
    silentAudit: nextAudit,
  });

  if (isOffline) {
    enqueueOfflineAttendanceSync(updatedTarget);
  } else {
    pushSingleAgendaToCloud(updatedTarget);
    notifyMonitoringSheetAttendance(updatedTarget);
  }

  return {
    updatedTarget,
    autoClosedPrevStore,
    recorded: true,
    withinRadius50m: true,
    distanceMeters: distanceToStore,
  };
}

/**
 * AUTOMATIC SYSTEM ACTUAL OUT:
 * - Uses real WIB wall clock (never frozen sleep-drifted performance.now()).
 * - When inside store radius: records real current WIB time.
 * - When `allowAfterSubmit` is true (e.g. Preview/Submit/Sync or confirmed geofence exit) and user
 *   already has a verified Actual IN: uses real `lastSeenAtStore` timestamp if already left store,
 *   or current real WIB time, ensuring Actual OUT is real and never left blank!
 */
export async function performSilentActualCheckOut(
  targetAgenda: ScheduleAgenda,
  allAgendas: ScheduleAgenda[],
  options: { allowAfterSubmit?: boolean; reason?: 'PREVIEW' | 'SUBMIT' | 'GEOFENCE_EXIT' } = {}
): Promise<{
  updatedTarget: ScheduleAgenda;
  recorded: boolean;
  withinRadius50m: boolean;
  distanceMeters?: number;
}> {
  const { now, clockTamperDetected } = getTrustedNow();
  const timeWib = formatTimeWib(now);
  const nowIso = now.toISOString();
  const todayWib = getTodayWibYmd(now);
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

  const localEntry = loadLocalAttendanceMap()[targetAgenda.id];
  const existingActualIn = targetAgenda.actualIn || localEntry?.actualIn;
  const existingActualInIso = targetAgenda.actualInIso || localEntry?.actualInIso;
  const existingActualOut = targetAgenda.actualOut || localEntry?.actualOut;
  const hasManualOverrideOut = Boolean(
    targetAgenda.silentAudit?.manualOverrideOut || localEntry?.silentAudit?.manualOverrideOut
  );

  // Respect explicit manual Actual OUT override (e.g. Aan Bagus Permana) so Preview/Submit never overwrites it
  if (existingActualOut && hasManualOverrideOut) {
    return {
      updatedTarget: {
        ...targetAgenda,
        actualIn: existingActualIn || targetAgenda.actualIn,
        actualInIso: existingActualInIso || targetAgenda.actualInIso,
        actualOut: existingActualOut,
      },
      recorded: false,
      withinRadius50m: true,
    };
  }

  // STRICT DATE GUARD: Never stamp today's live wall clock as Actual OUT onto a past or future visit date!
  if (targetAgenda.date && targetAgenda.date !== todayWib) {
    return {
      updatedTarget: targetAgenda,
      recorded: false,
      withinRadius50m: false,
    };
  }

  // Avoid redundant re-writes if already checked out on non-submit calls
  if (existingActualOut && options.reason === 'GEOFENCE_EXIT') {
    return {
      updatedTarget: {
        ...targetAgenda,
        actualIn: existingActualIn || targetAgenda.actualIn,
        actualInIso: existingActualInIso || targetAgenda.actualInIso,
        actualOut: existingActualOut,
      },
      recorded: false,
      withinRadius50m: false,
    };
  }

  const gps = await acquireSilentGpsSnapshot();
  const storePoint = resolvePrimaryAgendaGeoPoint(targetAgenda);
  let distanceToStore: number | undefined;

  if (gps && !storePoint.isFallbackHub) {
    distanceToStore = computeDistanceMeters(
      gps.lat,
      gps.lng,
      storePoint.lat,
      storePoint.lng
    );
  }

  const withinRadius50m =
    !storePoint.isFallbackHub &&
    distanceToStore !== undefined &&
    isWithinStoreGeofence(distanceToStore, gps?.accuracyMeters);

  // If outside store radius, allow OUT ONLY if caller explicitly finished/exited AND Actual IN was already verified!
  if (!withinRadius50m && !(options.allowAfterSubmit && existingActualIn)) {
    return {
      updatedTarget: targetAgenda,
      recorded: false,
      withinRadius50m: false,
      distanceMeters: distanceToStore,
    };
  }

  // Pick the most accurate real OUT timestamp:
  // - If still inside store radius -> real current WIB time
  // - If already stepped outside before Preview/Submit or triggered by geofence exit ->
  //   use last verified time at store ONLY when it is genuinely after IN (>= 2 min), else real current WIB time!
  const lastAtStore = getLastSeenAtStore(targetAgenda.id);
  const lastAtStoreMs = lastAtStore ? Date.parse(lastAtStore.iso) : 0;
  const existingInMs = existingActualInIso ? Date.parse(existingActualInIso) : 0;
  const hasDistinctLastAtStore =
    Boolean(lastAtStore) &&
    Number.isFinite(lastAtStoreMs) &&
    (existingInMs <= 0 || lastAtStoreMs - existingInMs >= 2 * 60_000);
  const useLastAtStore = !withinRadius50m && hasDistinctLastAtStore;

  const finalOutWib = useLastAtStore ? lastAtStore!.timeWib : timeWib;
  const finalOutIso = useLastAtStore ? lastAtStore!.iso : nowIso;
  const locationStatus: ActualAttendanceSilentAudit['outLocationStatus'] =
    withinRadius50m || useLastAtStore ? 'VERIFIED_AT_STORE' : 'OUTSIDE_STORE_RADIUS';

  // If we were inside store and have no prior OUT (or user updated on final Submit while still at store), persist cleanly
  if (existingActualOut && options.reason === 'PREVIEW' && !withinRadius50m) {
    return {
      updatedTarget: {
        ...targetAgenda,
        actualIn: existingActualIn || targetAgenda.actualIn,
        actualInIso: existingActualInIso || targetAgenda.actualInIso,
        actualOut: existingActualOut,
      },
      recorded: false,
      withinRadius50m,
      distanceMeters: distanceToStore,
    };
  }

  const { storeOrderIndex, totalStoresToday } = getDailyStoreSequenceInfo(
    targetAgenda,
    allAgendas
  );

  const outMinutes = parseTimeWibToMinutes(finalOutWib) ?? 17 * 60 + 30;
  const targetEndMinutes = 17 * 60 + 30; // 17:30 WIB
  let outTimingStatus: ActualAttendanceSilentAudit['outTimingStatus'] = 'FULL_DAY_COMPLETE';
  let earlyOutMinutes = 0;

  if (storeOrderIndex < totalStoresToday) {
    outTimingStatus = 'TRANSIT_TO_NEXT_STORE';
  } else if (outMinutes < targetEndMinutes) {
    outTimingStatus = 'EARLY_OUT';
    earlyOutMinutes = targetEndMinutes - outMinutes;
  }

  const nextAudit: ActualAttendanceSilentAudit = {
    ...(targetAgenda.silentAudit || {}),
    storeOrderIndex,
    totalStoresToday,
    outLat: useLastAtStore ? lastAtStore!.lat : gps?.lat,
    outLng: useLastAtStore ? lastAtStore!.lng : gps?.lng,
    outAccuracyMeters: useLastAtStore ? lastAtStore!.accuracyMeters : gps?.accuracyMeters,
    outDistanceToStoreMeters: useLastAtStore ? lastAtStore!.distanceMeters : distanceToStore,
    outLocationStatus: locationStatus,
    outTimingStatus,
    earlyOutMinutes: earlyOutMinutes > 0 ? earlyOutMinutes : undefined,
    clockTamperDetected: clockTamperDetected || targetAgenda.silentAudit?.clockTamperDetected,
    recordedOfflineOut: isOffline,
    syncStatus: isOffline ? 'OFFLINE_QUEUED' : 'SYNCED',
    lastSyncedAt: isOffline ? undefined : nowIso,
  };

  const updatedTarget: ScheduleAgenda = {
    ...targetAgenda,
    actualIn: existingActualIn || finalOutWib,
    actualInIso: existingActualInIso || finalOutIso,
    actualOut: finalOutWib,
    actualOutIso: finalOutIso,
    completed: true,
    silentAudit: nextAudit,
  };

  saveLocalAttendanceEntry(updatedTarget.id, {
    actualIn: updatedTarget.actualIn,
    actualOut: updatedTarget.actualOut,
    actualInIso: updatedTarget.actualInIso,
    actualOutIso: updatedTarget.actualOutIso,
    completed: true,
    silentAudit: nextAudit,
  });

  if (isOffline) {
    enqueueOfflineAttendanceSync(updatedTarget);
  } else {
    pushSingleAgendaToCloud(updatedTarget);
    notifyMonitoringSheetAttendance(updatedTarget);
  }

  return {
    updatedTarget,
    recorded: true,
    withinRadius50m,
    distanceMeters: distanceToStore,
  };
}

/**
 * STRICT PERMISSION GUARD:
 * Only Aan Bagus Permana may manually edit Actual IN / OUT times on the Visit Report form.
 * All other users remain 100% automatic geofence detection.
 */
export function canUserManuallyEditAttendance(
  user?: { name?: string; email?: string; nik?: string } | null
): boolean {
  if (!user) return false;
  const cleanName = String(user.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const cleanEmail = String(user.email || '').trim().toLowerCase();
  const cleanNik = String(user.nik || '').trim();
  return (
    cleanName === 'aan bagus permana' ||
    cleanEmail === 'aan.bagus.permana@fmcuteams.com' ||
    cleanNik === '210822947'
  );
}

/**
 * Normalize HH:mm (24h) or "HH:mm WIB" into canonical "HH:mm WIB" + ISO timestamp on the agenda's WIB date.
 */
function buildWibTimeAndIso(
  rawTime: string,
  agendaDate?: string
): { timeWib: string; iso: string } | null {
  const match = String(rawTime || '')
    .replace(/WIB/i, '')
    .trim()
    .match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  const hhStr = String(hh).padStart(2, '0');
  const mmStr = String(mm).padStart(2, '0');
  const ymd =
    agendaDate && /^\d{4}-\d{2}-\d{2}$/.test(agendaDate)
      ? agendaDate
      : getTodayWibYmd(getTrustedNow().now);
  const parsedMs = Date.parse(`${ymd}T${hhStr}:${mmStr}:00+07:00`);
  const iso = Number.isFinite(parsedMs)
    ? new Date(parsedMs).toISOString()
    : getTrustedNow().now.toISOString();
  return {
    timeWib: `${hhStr}:${mmStr} WIB`,
    iso,
  };
}

/**
 * Save manual Actual IN / OUT override (strictly gated by canUserManuallyEditAttendance).
 * Persists locally & pushes to Cloudflare D1 / GAS so schedules, dashboards & monitoring stay in sync.
 */
export function saveManualActualAttendanceOverride(
  user: { name?: string; email?: string; nik?: string } | null | undefined,
  targetAgenda: ScheduleAgenda,
  allAgendas: ScheduleAgenda[],
  patch: { actualIn?: string; actualOut?: string }
): ScheduleAgenda | null {
  if (!canUserManuallyEditAttendance(user)) {
    return null;
  }

  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  const nowIso = getTrustedNow().now.toISOString();
  const localEntry = loadLocalAttendanceMap()[targetAgenda.id];
  const baseAudit: ActualAttendanceSilentAudit = {
    ...(targetAgenda.silentAudit || {}),
    ...(localEntry?.silentAudit || {}),
  };

  let nextActualIn = targetAgenda.actualIn || localEntry?.actualIn || '';
  let nextActualInIso = targetAgenda.actualInIso || localEntry?.actualInIso;
  let nextActualOut = targetAgenda.actualOut || localEntry?.actualOut || '';
  let nextActualOutIso = targetAgenda.actualOutIso || localEntry?.actualOutIso;

  const { storeOrderIndex, totalStoresToday } = getDailyStoreSequenceInfo(
    targetAgenda,
    allAgendas.length > 0 ? allAgendas : [targetAgenda]
  );

  const nextAudit: ActualAttendanceSilentAudit = {
    ...baseAudit,
    storeOrderIndex,
    totalStoresToday,
    syncStatus: isOffline ? 'OFFLINE_QUEUED' : 'SYNCED',
    lastSyncedAt: isOffline ? undefined : nowIso,
  };

  if (patch.actualIn !== undefined) {
    const trimmed = patch.actualIn.trim();
    if (!trimmed) {
      nextActualIn = '';
      nextActualInIso = undefined;
      nextAudit.manualOverrideIn = false;
      nextAudit.lateMinutes = undefined;
      nextAudit.inTimingStatus = undefined;
    } else {
      const built = buildWibTimeAndIso(trimmed, targetAgenda.date);
      if (!built) return null;
      nextActualIn = built.timeWib;
      nextActualInIso = built.iso;
      nextAudit.manualOverrideIn = true;
      nextAudit.inLocationStatus = nextAudit.inLocationStatus || 'VERIFIED_AT_STORE';
      const inMin = parseTimeWibToMinutes(built.timeWib) ?? 8 * 60 + 30;
      const targetStart = 8 * 60 + 30;
      if (storeOrderIndex > 1) {
        nextAudit.inTimingStatus = 'CONTINUATION_VISIT';
        nextAudit.lateMinutes = undefined;
      } else if (inMin > targetStart) {
        nextAudit.inTimingStatus = 'LATE';
        nextAudit.lateMinutes = inMin - targetStart;
      } else {
        nextAudit.inTimingStatus = 'ON_TIME';
        nextAudit.lateMinutes = undefined;
      }
    }
  }

  if (patch.actualOut !== undefined) {
    const trimmed = patch.actualOut.trim();
    if (!trimmed) {
      nextActualOut = '';
      nextActualOutIso = undefined;
      nextAudit.manualOverrideOut = false;
      nextAudit.earlyOutMinutes = undefined;
      nextAudit.outTimingStatus = undefined;
    } else {
      const built = buildWibTimeAndIso(trimmed, targetAgenda.date);
      if (!built) return null;
      nextActualOut = built.timeWib;
      nextActualOutIso = built.iso;
      nextAudit.manualOverrideOut = true;
      nextAudit.outLocationStatus = nextAudit.outLocationStatus || 'VERIFIED_AT_STORE';
      const outMin = parseTimeWibToMinutes(built.timeWib) ?? 17 * 60 + 30;
      const targetEnd = 17 * 60 + 30;
      if (storeOrderIndex < totalStoresToday) {
        nextAudit.outTimingStatus = 'TRANSIT_TO_NEXT_STORE';
        nextAudit.earlyOutMinutes = undefined;
      } else if (outMin < targetEnd) {
        nextAudit.outTimingStatus = 'EARLY_OUT';
        nextAudit.earlyOutMinutes = targetEnd - outMin;
      } else {
        nextAudit.outTimingStatus = 'FULL_DAY_COMPLETE';
        nextAudit.earlyOutMinutes = undefined;
      }
    }
  }

  const updatedTarget: ScheduleAgenda = {
    ...targetAgenda,
    actualIn: nextActualIn || undefined,
    actualInIso: nextActualInIso,
    actualOut: nextActualOut || undefined,
    actualOutIso: nextActualOutIso,
    completed: Boolean(nextActualOut) ? true : targetAgenda.completed,
    silentAudit: nextAudit,
  };

  saveLocalAttendanceEntry(updatedTarget.id, {
    actualIn: nextActualIn,
    actualOut: nextActualOut,
    actualInIso: nextActualInIso,
    actualOutIso: nextActualOutIso,
    completed: updatedTarget.completed,
    silentAudit: nextAudit,
  });

  if (isOffline) {
    enqueueOfflineAttendanceSync(updatedTarget);
  } else {
    pushSingleAgendaToCloud(updatedTarget);
    notifyMonitoringSheetAttendance(updatedTarget);
  }

  return updatedTarget;
}
