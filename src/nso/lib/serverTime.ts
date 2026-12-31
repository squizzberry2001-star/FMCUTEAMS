/**
 * Cross-device server clock calibration for Form NSO live timers & realtime conflict resolution.
 * Compensates for client phone/laptop clock skew (often 5s–120s) using RTT/2 midpoint estimation.
 * Safely defaults to offset 0 when offline or running in local dev without serverless routes.
 */

let clockOffsetMs = 0;
let lastSyncedAtMs = 0;
let inFlightSync: Promise<number> | null = null;

const RESYNC_INTERVAL_MS = 5 * 60 * 1000;

export function getServerClockOffsetMs(): number {
  return clockOffsetMs;
}

export function getServerNowMs(): number {
  return Date.now() + clockOffsetMs;
}

export function getServerNowIso(): string {
  return new Date(getServerNowMs()).toISOString();
}

export async function syncServerClock(force = false): Promise<number> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return clockOffsetMs;
  }
  const now = Date.now();
  if (!force && lastSyncedAtMs > 0 && now - lastSyncedAtMs < RESYNC_INTERVAL_MS) {
    return clockOffsetMs;
  }
  if (inFlightSync) return inFlightSync;

  let task: Promise<number> | null = null;
  task = (async () => {
    try {
      const t0 = Date.now();
      const response = await fetch(`/api/nso/time?_t=${t0}`, {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const t1 = Date.now();
      if (!response.ok) return clockOffsetMs;

      const rtt = Math.max(0, t1 - t0);
      // Discard outliers with huge network stalls (> 4s) for better stopwatch precision
      if (rtt > 4000 && lastSyncedAtMs > 0) {
        return clockOffsetMs;
      }

      let serverNowMs: number | null = null;
      try {
        const data = await response.json();
        if (typeof data?.nowMs === 'number' && Number.isFinite(data.nowMs)) {
          serverNowMs = data.nowMs;
        }
      } catch {
        // Fallback to HTTP Date header if non-JSON
      }

      if (serverNowMs === null) {
        const dateHeader = response.headers.get('date');
        if (dateHeader) {
          const parsed = Date.parse(dateHeader);
          if (Number.isFinite(parsed)) serverNowMs = parsed;
        }
      }

      if (serverNowMs !== null) {
        const estimatedClientMidpoint = t0 + Math.round(rtt / 2);
        const nextOffset = serverNowMs - estimatedClientMidpoint;
        // Smooth minor jitter (< 150ms) when already calibrated; snap immediately on initial sync or real skew
        if (lastSyncedAtMs === 0 || Math.abs(nextOffset - clockOffsetMs) >= 150) {
          clockOffsetMs = nextOffset;
        }
        lastSyncedAtMs = Date.now();
      }
      return clockOffsetMs;
    } catch {
      // Offline / local dev without API server: keep current offset (default 0)
      return clockOffsetMs;
    } finally {
      if (inFlightSync === task) {
        inFlightSync = null;
      }
    }
  })();

  inFlightSync = task;
  return task;
}

/**
 * Computes live elapsed milliseconds for a synced stopwatch using the calibrated server clock.
 */
export function computeSyncedElapsedMs(
  status?: 'idle' | 'running' | 'paused',
  startedAtMs?: number,
  accumulatedMs?: number,
  nowMs = getServerNowMs()
): number {
  const base = typeof accumulatedMs === 'number' && Number.isFinite(accumulatedMs) ? Math.max(0, accumulatedMs) : 0;
  if (status === 'running' && typeof startedAtMs === 'number' && Number.isFinite(startedAtMs)) {
    return base + Math.max(0, nowMs - startedAtMs);
  }
  return base;
}
