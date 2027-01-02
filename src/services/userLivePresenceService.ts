import { User } from '../types';
import { isSamePersonName } from '../data/masterStoresData';
import {
  calibrateServerClockFromHeader,
  computeDistanceMeters,
  getLatestSilentGpsSnapshot,
  getTrustedNow,
  subscribeSilentGpsUpdates,
} from './actualAttendanceService';

// ============================================================================
// REALTIME USER WEB ACCESS & LIVE GPS PRESENCE SERVICE
// Storage Engine : Firebase Firestore REST API (Single-Doc Atomic Map Field-Mask)
// - Atomic per-user PATCH (updateMask.fieldPaths=users.<key>) -> ZERO overwrite race!
// - 1 SINGLE HTTP GET reads ALL users (~100ms, 1 Firestore read per poll -> quota-safe!)
// - Eliminates broken GAS Vault db_save_item fallthrough (which never saved since Dec 6!)
// - Server-calibrated timestamps prevent phone clock drift from hiding online users
// ============================================================================

export interface UserLivePresence {
  userName: string;
  userEmail?: string;
  lat: number;
  lng: number;
  accuracyMeters?: number;
  lastSeenMs: number; // Server-calibrated timestamp heartbeat
  lastOpenedMs?: number; // Timestamp saat pertama kali membuka web / login sesi ini
  lastLeftMs?: number; // Timestamp saat keluar aplikasi / menutup web / logout
  isWebActive: boolean; // True jika halaman web sedang terbuka
  isGpsActive: boolean; // True jika GPS terdeteksi menyala
}

const LOCAL_PRESENCE_KEY = 'fmcu_active_user_presences_v3';
const FIRESTORE_PRESENCE_DOC_URL =
  'https://firestore.googleapis.com/v1/projects/nso-system/databases/(default)/documents/live_presence/users_v1';

// 5 menit toleransi agar user tidak hilang saat sempat pindah ke Kamera / WhatsApp di toko
export const PRESENCE_TTL_MS = 5 * 60 * 1000;
const HEARTBEAT_INTERVAL_MS = 60_000; // 60 detik (+ jitter 0-8s) selama tab aktif
const INDOOR_GPS_GRACE_MS = 10 * 60 * 1000; // Tahan koordinat valid terakhir hingga 10 mnt jika GPS timeout di dalam mall
const FETCH_DEDUPE_MS = 4_000; // Coalesce simultaneous polls from AdminPortal + LiveStoreMapsModal

// Multi-tab BroadcastChannel for 0ms same-device sync
let presenceBroadcastChannel: BroadcastChannel | null = null;
try {
  if (typeof BroadcastChannel !== 'undefined') {
    presenceBroadcastChannel = new BroadcastChannel('fmcu_presence_channel_v3');
  }
} catch {
  presenceBroadcastChannel = null;
}

const presenceSubscribers = new Set<(presences: UserLivePresence[]) => void>();

export function subscribeToLivePresences(callback: (presences: UserLivePresence[]) => void): () => void {
  presenceSubscribers.add(callback);
  return () => {
    presenceSubscribers.delete(callback);
  };
}

function notifySubscribers(presences: UserLivePresence[]): void {
  presenceSubscribers.forEach((cb) => {
    try {
      cb(presences);
    } catch {
      // ignore callback error
    }
  });
}

// Listen to local BroadcastChannel messages
if (presenceBroadcastChannel) {
  presenceBroadcastChannel.onmessage = (evt) => {
    if (evt.data && evt.data.type === 'PRESENCE_SYNC') {
      const all = getAllLocalPresences();
      notifySubscribers(all);
    }
  };
}

function getRealNowMs(): number {
  return getTrustedNow().now.getTime();
}

function toPresenceFieldKey(userName: string): string {
  const slug = String(userName || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9]/g, '');
  return `u_${slug || 'unknown'}`;
}

function toFirestorePresenceMapValue(p: UserLivePresence): Record<string, any> {
  const fields: Record<string, any> = {
    userName: { stringValue: String(p.userName || '') },
    lat: { doubleValue: Number.isFinite(p.lat) ? p.lat : 0 },
    lng: { doubleValue: Number.isFinite(p.lng) ? p.lng : 0 },
    accuracyMeters: { integerValue: String(Math.round(p.accuracyMeters || 15)) },
    lastSeenMs: { integerValue: String(Math.round(p.lastSeenMs || getRealNowMs())) },
    isWebActive: { booleanValue: Boolean(p.isWebActive) },
    isGpsActive: { booleanValue: Boolean(p.isGpsActive) },
    updatedAt: { stringValue: new Date(p.lastSeenMs || getRealNowMs()).toISOString() },
  };
  if (p.userEmail) {
    fields.userEmail = { stringValue: String(p.userEmail) };
  }
  if (p.lastOpenedMs && p.lastOpenedMs > 0) {
    fields.lastOpenedMs = { integerValue: String(Math.round(p.lastOpenedMs)) };
  }
  if (p.lastLeftMs && p.lastLeftMs > 0) {
    fields.lastLeftMs = { integerValue: String(Math.round(p.lastLeftMs)) };
  }
  return { mapValue: { fields } };
}

function readFsStr(fields: any, key: string): string {
  const v = fields?.[key];
  if (!v) return '';
  if (typeof v.stringValue === 'string') return v.stringValue;
  return '';
}

function readFsNum(fields: any, key: string): number {
  const v = fields?.[key];
  if (!v) return 0;
  if (typeof v.doubleValue === 'number') return v.doubleValue;
  if (v.integerValue !== undefined) return Number(v.integerValue) || 0;
  return 0;
}

function readFsBool(fields: any, key: string): boolean {
  const v = fields?.[key];
  return Boolean(v && v.booleanValue === true);
}

async function patchFirestoreUserPresence(
  presence: UserLivePresence,
  options: { keepalive?: boolean } = {}
): Promise<boolean> {
  const fieldKey = toPresenceFieldKey(presence.userName);
  const url = `${FIRESTORE_PRESENCE_DOC_URL}?updateMask.fieldPaths=${encodeURIComponent(`users.${fieldKey}`)}`;
  const body = JSON.stringify({
    fields: {
      users: {
        mapValue: {
          fields: {
            [fieldKey]: toFirestorePresenceMapValue(presence),
          },
        },
      },
    },
  });

  const maxAttempts = options.keepalive ? 1 : 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: Boolean(options.keepalive),
      });
      calibrateServerClockFromHeader(res.headers.get('date'));
      if (res.ok) return true;
      // Retry once on transient contention/rate-limit/5xx
      if (attempt < maxAttempts && (res.status === 409 || res.status === 429 || res.status >= 500)) {
        await new Promise((r) => setTimeout(r, 350 + Math.random() * 650));
        continue;
      }
      return false;
    } catch {
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 400 + Math.random() * 500));
        continue;
      }
      return false;
    }
  }
  return false;
}

/**
 * Baca seluruh riwayat presensi user (aktif maupun yang sudah keluar) dari localStorage
 */
export function getAllLocalPresences(): UserLivePresence[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_PRESENCE_KEY);
    if (!raw) return [];
    const list: UserLivePresence[] = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * Baca daftar presensi aktif dari localStorage yang masih valid (< 5 menit & GPS aktif)
 */
export function getLocalActivePresences(): UserLivePresence[] {
  const list = getAllLocalPresences();
  const now = getRealNowMs();
  return list.filter(
    (p) =>
      p &&
      p.isWebActive === true &&
      p.isGpsActive === true &&
      now - p.lastSeenMs < PRESENCE_TTL_MS &&
      (p.lat !== 0 || p.lng !== 0)
  );
}

/**
 * Simpan dan sebar status kehadiran live user secara lokal
 */
export function saveLocalActivePresence(presence: UserLivePresence): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = getAllLocalPresences();
    const prev = existing.find((p) => isSamePersonName(p.userName, presence.userName));

    const merged: UserLivePresence = {
      ...prev,
      ...presence,
      lastOpenedMs: presence.lastOpenedMs || prev?.lastOpenedMs,
      // When user is actively back online, clear any old lastLeftMs so Live Maps doesn't display stale exit time!
      lastLeftMs: presence.isWebActive
        ? undefined
        : presence.lastLeftMs !== undefined
        ? presence.lastLeftMs
        : prev?.lastLeftMs,
    };

    const filtered = existing.filter((p) => !isSamePersonName(p.userName, presence.userName));
    filtered.push(merged);

    localStorage.setItem(LOCAL_PRESENCE_KEY, JSON.stringify(filtered));

    if (presenceBroadcastChannel) {
      presenceBroadcastChannel.postMessage({ type: 'PRESENCE_SYNC' });
    }
    notifySubscribers(filtered);
  } catch {
    // ignore
  }
}

/**
 * Kirim heartbeat live GPS secara atomik ke Firestore cloud
 */
export async function pushUserPresenceToCloud(presence: UserLivePresence): Promise<void> {
  saveLocalActivePresence(presence);
  await patchFirestoreUserPresence(presence);
}

/**
 * Hapus kehadiran user saat menutup web / tab / logout
 * Menyimpan waktu keluar (lastLeftMs) dan menandai status tidak aktif
 */
export async function clearUserPresence(userName: string): Promise<void> {
  if (typeof window === 'undefined' || !userName) return;
  try {
    const now = getRealNowMs();
    const existing = getAllLocalPresences();
    const prev = existing.find((p) => isSamePersonName(p.userName, userName));

    const inactivePresence: UserLivePresence = {
      userName,
      userEmail: prev?.userEmail,
      lat: prev?.lat || 0,
      lng: prev?.lng || 0,
      accuracyMeters: prev?.accuracyMeters,
      lastSeenMs: prev?.lastSeenMs || now,
      lastOpenedMs: prev?.lastOpenedMs,
      lastLeftMs: now,
      isWebActive: false,
      isGpsActive: false,
    };

    const updated = existing.filter((p) => !isSamePersonName(p.userName, userName));
    updated.push(inactivePresence);
    localStorage.setItem(LOCAL_PRESENCE_KEY, JSON.stringify(updated));

    if (presenceBroadcastChannel) {
      presenceBroadcastChannel.postMessage({ type: 'PRESENCE_SYNC' });
    }
    notifySubscribers(updated);

    // Gunakan fetch keepalive agar PATCH selesai meski tab sedang unload
    await patchFirestoreUserPresence(inactivePresence, { keepalive: true });
  } catch {
    // ignore
  }
}

let inFlightPresenceFetch: Promise<UserLivePresence[]> | null = null;
let lastCloudPresenceFetchMs = 0;
let lastCloudPresenceResult: UserLivePresence[] | null = null;

/**
 * Ambil seluruh presensi user dari cloud (aktif maupun offline) dalam 1 HTTP GET (1 Firestore read)
 */
export async function fetchLiveUserPresencesFromCloud(force = false): Promise<UserLivePresence[]> {
  const nowLocal = Date.now();
  if (!force && lastCloudPresenceResult && nowLocal - lastCloudPresenceFetchMs < FETCH_DEDUPE_MS) {
    return lastCloudPresenceResult;
  }
  if (inFlightPresenceFetch) return inFlightPresenceFetch;

  inFlightPresenceFetch = (async () => {
    const localList = getAllLocalPresences();

    try {
      const res = await fetch(`${FIRESTORE_PRESENCE_DOC_URL}?t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
      });
      calibrateServerClockFromHeader(res.headers.get('date'));

      if (res.status === 404) {
        // Dokumen belum pernah dibuat -> belum ada heartbeat baru
        lastCloudPresenceFetchMs = Date.now();
        lastCloudPresenceResult = localList;
        return localList;
      }

      if (res.ok) {
        const doc = await res.json().catch(() => null);
        const usersFields = doc?.fields?.users?.mapValue?.fields || {};
        const now = getRealNowMs();
        const cloudList: UserLivePresence[] = [];

        Object.values(usersFields).forEach((entry: any) => {
          const f = entry?.mapValue?.fields;
          if (!f) return;
          const userName = readFsStr(f, 'userName').trim();
          if (!userName) return;

          const lastSeen = readFsNum(f, 'lastSeenMs');
          const lastOpened = readFsNum(f, 'lastOpenedMs') || undefined;
          const lastLeft = readFsNum(f, 'lastLeftMs') || undefined;
          const isWeb = readFsBool(f, 'isWebActive');
          const isGps = readFsBool(f, 'isGpsActive');
          const lat = readFsNum(f, 'lat');
          const lng = readFsNum(f, 'lng');
          const accuracyMeters = readFsNum(f, 'accuracyMeters') || 15;

          const isStale = lastSeen <= 0 || now - lastSeen > PRESENCE_TTL_MS;
          const effectiveWeb = isWeb && !isStale;
          const effectiveGps = isGps && !isStale && (lat !== 0 || lng !== 0);
          const effectiveLeft = lastLeft || (isStale && lastSeen > 0 ? lastSeen : undefined);

          cloudList.push({
            userName,
            userEmail: readFsStr(f, 'userEmail') || undefined,
            lat,
            lng,
            accuracyMeters,
            lastSeenMs: lastSeen,
            lastOpenedMs: lastOpened,
            lastLeftMs: effectiveLeft,
            isWebActive: effectiveWeb,
            isGpsActive: effectiveGps,
          });
        });

        // Gabungkan data cloud dengan data lokal menggunakan normalized key
        const mergedMap = new Map<string, UserLivePresence>();
        cloudList.forEach((p) => mergedMap.set(toPresenceFieldKey(p.userName), p));
        localList.forEach((p) => {
          if (!p?.userName) return;
          const key = toPresenceFieldKey(p.userName);
          const existing = mergedMap.get(key);
          const isLocalStale = !p.lastSeenMs || now - p.lastSeenMs > PRESENCE_TTL_MS;
          const normalizedLocal: UserLivePresence = {
            ...p,
            isWebActive: Boolean(p.isWebActive) && !isLocalStale,
            isGpsActive: Boolean(p.isGpsActive) && !isLocalStale && (p.lat !== 0 || p.lng !== 0),
          };
          if (!existing || (p.lastSeenMs || 0) > (existing.lastSeenMs || 0)) {
            mergedMap.set(key, {
              ...existing,
              ...normalizedLocal,
              lastOpenedMs: normalizedLocal.lastOpenedMs || existing?.lastOpenedMs,
              lastLeftMs: normalizedLocal.lastLeftMs ?? existing?.lastLeftMs,
            });
          }
        });

        const result = Array.from(mergedMap.values());
        try {
          localStorage.setItem(LOCAL_PRESENCE_KEY, JSON.stringify(result));
        } catch {
          // ignore
        }
        lastCloudPresenceFetchMs = Date.now();
        lastCloudPresenceResult = result;
        notifySubscribers(result);
        return result;
      }
    } catch {
      // ignore network error, fallback ke local
    }

    return localList;
  })();

  try {
    return await inFlightPresenceFetch;
  } finally {
    inFlightPresenceFetch = null;
  }
}

// Background Heartbeat Interval Tracker
let heartbeatTimer: ReturnType<typeof setTimeout> | null = null;
let currentTrackingUser: User | null = null;
let presenceSessionToken = 0;
let activeBeforeUnloadHandler: (() => void) | null = null;
let activePageHideHandler: ((evt: PageTransitionEvent) => void) | null = null;
let activeVisibilityHandler: (() => void) | null = null;
let activePageShowHandler: (() => void) | null = null;
let activeOnlineHandler: (() => void) | null = null;
let unsubscribeSilentGps: (() => void) | null = null;
let lastCloudPushAtMs = 0;
let lastPushedCoords: { lat: number; lng: number } | null = null;

function detachHeartbeatListeners(): void {
  if (heartbeatTimer) {
    clearTimeout(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (unsubscribeSilentGps) {
    unsubscribeSilentGps();
    unsubscribeSilentGps = null;
  }
  if (typeof window !== 'undefined') {
    if (activeBeforeUnloadHandler) {
      window.removeEventListener('beforeunload', activeBeforeUnloadHandler);
      activeBeforeUnloadHandler = null;
    }
    if (activePageHideHandler) {
      window.removeEventListener('pagehide', activePageHideHandler);
      activePageHideHandler = null;
    }
    if (activePageShowHandler) {
      window.removeEventListener('pageshow', activePageShowHandler);
      activePageShowHandler = null;
    }
    if (activeOnlineHandler) {
      window.removeEventListener('online', activeOnlineHandler);
      activeOnlineHandler = null;
    }
  }
  if (typeof document !== 'undefined' && activeVisibilityHandler) {
    document.removeEventListener('visibilitychange', activeVisibilityHandler);
    activeVisibilityHandler = null;
  }
}

/**
 * Memulai pengiriman heartbeat berkala ketika user membuka web.
 * Mencatat waktu pertama buka web (lastOpenedMs) dan status live GPS.
 */
export function startLivePresenceHeartbeat(user: User | null | undefined): void {
  if (typeof window === 'undefined' || !user || !user.name) return;

  // Detach old listeners without falsely marking the user offline
  detachHeartbeatListeners();
  const mySessionToken = ++presenceSessionToken;
  currentTrackingUser = user;

  // Catat waktu pertama kali membuka web sesi ini
  let sessionOpened = 0;
  try {
    const stored = sessionStorage.getItem('fmcu_session_opened_at');
    if (stored) {
      sessionOpened = Number(stored);
    } else {
      sessionOpened = getRealNowMs();
      sessionStorage.setItem('fmcu_session_opened_at', String(sessionOpened));
    }
  } catch {
    sessionOpened = getRealNowMs();
  }

  let lastRealGpsFixMs = 0;

  const pushCoords = (lat: number, lng: number, accuracyMeters: number) => {
    if (mySessionToken !== presenceSessionToken || !currentTrackingUser) return;
    const now = getRealNowMs();
    lastCloudPushAtMs = Date.now();
    lastPushedCoords = { lat, lng };

    try {
      localStorage.setItem('fmcu_live_gps', `${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      localStorage.setItem('fmcu_live_gps_timestamp', String(now));
      sessionStorage.setItem('fmcu_gps_verified', 'true');
    } catch {
      // ignore
    }

    const presence: UserLivePresence = {
      userName: user.name,
      userEmail: user.email,
      lat,
      lng,
      accuracyMeters: Math.round(accuracyMeters || 15),
      lastSeenMs: now,
      lastOpenedMs: sessionOpened,
      lastLeftMs: undefined,
      isWebActive: true,
      isGpsActive: true,
    };
    void pushUserPresenceToCloud(presence);
  };

  const performCheck = (forceFresh = false) => {
    // Battery Saver: Jangan polling GPS jika ponsel terkunci atau tab di latar belakang
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }

    if (!navigator.geolocation) {
      const fallbackPresence: UserLivePresence = {
        userName: user.name,
        userEmail: user.email,
        lat: 0,
        lng: 0,
        accuracyMeters: 0,
        lastSeenMs: getRealNowMs(),
        lastOpenedMs: sessionOpened,
        isWebActive: true,
        isGpsActive: false,
      };
      void pushUserPresenceToCloud(fallbackPresence);
      return;
    }

    // Track real hardware GPS fix timestamp separately from grace pushes so indoor timeout
    // expires cleanly after INDOOR_GPS_GRACE_MS (10 min) instead of looping forever!
    // Battery Saver: Reuse fresh cached GPS snapshot (<90s) instead of waking GNSS hardware twice
    const cachedSnap = getLatestSilentGpsSnapshot(forceFresh ? 30_000 : 90_000);
    if (cachedSnap && (cachedSnap.lat !== 0 || cachedSnap.lng !== 0)) {
      lastRealGpsFixMs = Math.max(lastRealGpsFixMs, cachedSnap.capturedAtMs || getRealNowMs());
      pushCoords(cachedSnap.lat, cachedSnap.lng, cachedSnap.accuracyMeters);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (mySessionToken !== presenceSessionToken || !currentTrackingUser) return;
        lastRealGpsFixMs = getRealNowMs();
        pushCoords(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy || 15);
      },
      (err) => {
        if (mySessionToken !== presenceSessionToken || !currentTrackingUser) return;
        const now = getRealNowMs();
        const existing = getAllLocalPresences();
        const prev = existing.find((p) => isSamePersonName(p.userName, user.name));
        const recentSnap = getLatestSilentGpsSnapshot(INDOOR_GPS_GRACE_MS);

        // Jika BUKAN ditolak izin (mis. timeout sesaat di dalam gedung/mall) & fix GPS NYATA <10 mnt,
        // pertahankan status GPS aktif agar user tidak hilang sesaat di indoor mall; setelah 10 mnt nyata, matikan!
        const isPermissionDenied = err && err.code === 1;
        if (!isPermissionDenied) {
          if (recentSnap && (recentSnap.lat !== 0 || recentSnap.lng !== 0)) {
            const snapAge = now - (recentSnap.capturedAtMs || 0);
            if (snapAge < INDOOR_GPS_GRACE_MS) {
              pushCoords(recentSnap.lat, recentSnap.lng, recentSnap.accuracyMeters);
              return;
            }
          }
          if (
            prev &&
            (prev.lat !== 0 || prev.lng !== 0) &&
            lastRealGpsFixMs > 0 &&
            now - lastRealGpsFixMs < INDOOR_GPS_GRACE_MS
          ) {
            pushCoords(prev.lat, prev.lng, prev.accuracyMeters || 25);
            return;
          }
        }

        // GPS benar-benar mati / izin ditolak -> Web aktif namun GPS mati
        const presenceWithoutGps: UserLivePresence = {
          userName: user.name,
          userEmail: user.email,
          lat: prev?.lat || 0,
          lng: prev?.lng || 0,
          accuracyMeters: prev?.accuracyMeters,
          lastSeenMs: now,
          lastOpenedMs: sessionOpened,
          lastLeftMs: undefined,
          isWebActive: true,
          isGpsActive: false,
        };
        void pushUserPresenceToCloud(presenceWithoutGps);
      },
      // A-GPS / Wi-Fi positioning dengan timeout cukup longgar untuk indoor mall/store
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 90_000 }
    );
  };

  const scheduleNextBeat = () => {
    if (heartbeatTimer) clearTimeout(heartbeatTimer);
    // 60s + 0-8s jitter agar puluhan user tidak menulis di milidetik yang sama
    const delayMs = HEARTBEAT_INTERVAL_MS + Math.floor(Math.random() * 8_000);
    heartbeatTimer = setTimeout(() => {
      performCheck(false);
      scheduleNextBeat();
    }, delayMs);
  };

  // Jalankan segera sekali + jadwalkan heartbeat berkala
  performCheck(false);
  scheduleNextBeat();

  // Piggyback pada GPS geofence check-in/out: kirim otomatis bila pindah >50m atau >45s tanpa extra GPS wake!
  unsubscribeSilentGps = subscribeSilentGpsUpdates((snap) => {
    if (typeof document !== 'undefined' && document.hidden) return;
    if (snap.lat === 0 && snap.lng === 0) return;
    lastRealGpsFixMs = Math.max(lastRealGpsFixMs, snap.capturedAtMs || getRealNowMs());
    const elapsedMs = Date.now() - lastCloudPushAtMs;
    const movedMeters = lastPushedCoords
      ? computeDistanceMeters(lastPushedCoords.lat, lastPushedCoords.lng, snap.lat, snap.lng)
      : 999;
    if (elapsedMs >= 45_000 || (movedMeters >= 50 && elapsedMs >= 15_000)) {
      pushCoords(snap.lat, snap.lng, snap.accuracyMeters);
    }
  });

  // Segera kirim ulang heartbeat saat user kembali dari Kamera / WhatsApp / buka kunci layar
  activeVisibilityHandler = () => {
    if (typeof document !== 'undefined' && !document.hidden) {
      if (Date.now() - lastCloudPushAtMs >= 15_000) {
        performCheck(true);
      }
      scheduleNextBeat();
    }
  };
  document.addEventListener('visibilitychange', activeVisibilityHandler);

  activePageShowHandler = () => {
    performCheck(true);
    scheduleNextBeat();
  };
  window.addEventListener('pageshow', activePageShowHandler);

  activeOnlineHandler = () => {
    performCheck(true);
  };
  window.addEventListener('online', activeOnlineHandler);

  // Hanya tandai keluar saat tab benar-benar ditutup (bukan bfcache / switch app di HP)
  activeBeforeUnloadHandler = () => {
    if (currentTrackingUser?.name) {
      void clearUserPresence(currentTrackingUser.name);
    }
  };
  activePageHideHandler = (evt: PageTransitionEvent) => {
    if (!evt.persisted && currentTrackingUser?.name) {
      void clearUserPresence(currentTrackingUser.name);
    }
  };
  window.addEventListener('beforeunload', activeBeforeUnloadHandler);
  window.addEventListener('pagehide', activePageHideHandler);
}

/**
 * Hentikan heartbeat ketika user logout atau unmount.
 * Pass markOffline = false saat React effect cleanup agar re-render tidak menandai user 'Keluar'.
 */
export function stopLivePresenceHeartbeat(markOffline = true): void {
  presenceSessionToken += 1;
  detachHeartbeatListeners();
  if (markOffline && currentTrackingUser?.name) {
    void clearUserPresence(currentTrackingUser.name);
  }
  currentTrackingUser = null;
}

// ============================================================================
// HELPER STATUS ONLINE / WAKTU TERAKHIR BUKA WEB & KELUAR APLIKASI
// ============================================================================

/**
 * Format timestamp ke jam WIB (UTC+7) misal "08:30 WIB"
 */
export function formatTimeWibStr(ms?: number | null): string {
  if (!ms || ms <= 0) return '-';
  const d = new Date(ms);
  const utc = d.getTime() + d.getTimezoneOffset() * 60000;
  const wibDate = new Date(utc + 7 * 3600000);
  const hh = String(wibDate.getHours()).padStart(2, '0');
  const mm = String(wibDate.getMinutes()).padStart(2, '0');
  return `${hh}:${mm} WIB`;
}

/**
 * Format selisih waktu relatif dalam bahasa Indonesia
 */
export function formatRelativeTimeStr(ms?: number | null, now = getRealNowMs()): string {
  if (!ms || ms <= 0) return '';
  const diffMs = Math.max(0, now - ms);
  const diffMinutes = Math.floor(diffMs / 60000);
  if (diffMinutes < 1) return 'baru saja';
  if (diffMinutes < 60) return `${diffMinutes} mnt lalu`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} hari lalu`;
}

export interface UserPresenceDetailedStatus {
  isOnline: boolean;
  statusBadge: 'ONLINE' | 'LEFT' | 'STANDBY';
  badgeLabel: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  dotColor: string;
  openedTimeStr?: string;
  leftTimeStr?: string;
  summaryText: string;
  timeDetail: string;
}

/**
 * Evaluasi status presensi user lengkap dengan keterangan kapan terakhir buka web dan kapan keluar aplikasi
 */
export function getUserPresenceDetailedStatus(
  presence?: UserLivePresence | null,
  now = getRealNowMs()
): UserPresenceDetailedStatus {
  if (!presence || !presence.lastSeenMs) {
    return {
      isOnline: false,
      statusBadge: 'STANDBY',
      badgeLabel: 'Standby',
      badgeBg: 'bg-slate-100',
      badgeText: 'text-slate-600',
      badgeBorder: 'border-slate-200',
      dotColor: 'bg-slate-400',
      summaryText: 'Belum ada aktivitas',
      timeDetail: 'Belum membuka web hari ini',
    };
  }

  const isRecent = now - presence.lastSeenMs < PRESENCE_TTL_MS;
  const isOnline = Boolean(
    presence.isWebActive &&
      presence.isGpsActive &&
      isRecent &&
      (presence.lat !== 0 || presence.lng !== 0)
  );

  // KONDISI 1: USER SEDANG ONLINE AKTIF DENGAN GPS
  if (isOnline) {
    const openedMs = presence.lastOpenedMs || presence.lastSeenMs;
    const openedStr = formatTimeWibStr(openedMs);
    const relStr = formatRelativeTimeStr(openedMs, now);

    return {
      isOnline: true,
      statusBadge: 'ONLINE',
      badgeLabel: 'Online',
      badgeBg: 'bg-emerald-50',
      badgeText: 'text-emerald-800',
      badgeBorder: 'border-emerald-200',
      dotColor: 'bg-emerald-500',
      openedTimeStr: openedStr,
      summaryText: `Online • Buka ${openedStr}`,
      timeDetail: `Buka web pk ${openedStr} (${relStr})`,
    };
  }

  // KONDISI 2: USER KELUAR APLIKASI / MENUTUP WEB
  const leftMs = presence.lastLeftMs || presence.lastSeenMs;
  const leftStr = formatTimeWibStr(leftMs);
  const leftRelStr = formatRelativeTimeStr(leftMs, now);
  const openedStr = presence.lastOpenedMs ? formatTimeWibStr(presence.lastOpenedMs) : undefined;

  if (presence.lastLeftMs || !presence.isWebActive) {
    return {
      isOnline: false,
      statusBadge: 'LEFT',
      badgeLabel: 'Keluar',
      badgeBg: 'bg-amber-50',
      badgeText: 'text-amber-800',
      badgeBorder: 'border-amber-200',
      dotColor: 'bg-amber-500',
      openedTimeStr: openedStr,
      leftTimeStr: leftStr,
      summaryText: `Keluar ${leftStr}`,
      timeDetail: openedStr
        ? `Keluar pk ${leftStr} (${leftRelStr}) • Buka pk ${openedStr}`
        : `Keluar pk ${leftStr} (${leftRelStr})`,
    };
  }

  // KONDISI 3: WEB TERBUKA TAPI GPS OFF ATAU HEARTBEAT TIMEOUT
  return {
    isOnline: false,
    statusBadge: 'STANDBY',
    badgeLabel: presence.isWebActive ? 'GPS Off' : 'Standby',
    badgeBg: 'bg-slate-100',
    badgeText: 'text-slate-600',
    badgeBorder: 'border-slate-200',
    dotColor: 'bg-slate-400',
    openedTimeStr: openedStr,
    leftTimeStr: leftStr,
    summaryText: `Terakhir aktif ${leftStr}`,
    timeDetail: `Terakhir aktif pk ${leftStr} (${leftRelStr})`,
  };
}

/**
 * Filter personel yang sedang aktif di lapangan (GPS & Web aktif < 5 mnt)
 */
export function filterActiveRadarUsers(presences: UserLivePresence[]): UserLivePresence[] {
  const now = getRealNowMs();
  return presences.filter(
    (p) =>
      p &&
      p.isWebActive &&
      p.isGpsActive &&
      now - p.lastSeenMs < PRESENCE_TTL_MS &&
      (p.lat !== 0 || p.lng !== 0)
  );
}
