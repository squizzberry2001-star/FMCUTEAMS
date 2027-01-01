import React, { useCallback, useEffect, useState } from 'react';
import { CloudUpload, RefreshCw, WifiOff } from 'lucide-react';
import { flushOfflineVisitReportQueue } from '../../services/crossDeviceVisitSyncService';
import { flushOfflineAttendanceQueue } from '../../services/actualAttendanceService';
import {
  flushPendingSchedulesQueue,
  getPendingSchedulesQueue,
} from '../../services/cloudScheduleSyncService';

const OFFLINE_VISIT_QUEUE_KEY = 'fmcu_visit_report_offline_queue_v1';
const OFFLINE_ATTENDANCE_QUEUE_KEY = 'fmcu_actual_attendance_offline_queue_v2';

function countPendingOfflineItems(): number {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return 0;
  let total = 0;

  try {
    const rawVisit = localStorage.getItem(OFFLINE_VISIT_QUEUE_KEY);
    if (rawVisit) {
      const parsed = JSON.parse(rawVisit);
      if (Array.isArray(parsed)) total += parsed.length;
      else if (parsed && typeof parsed === 'object') total += Object.keys(parsed).length;
    }
  } catch {
    // ignore malformed storage
  }

  try {
    const rawAtt = localStorage.getItem(OFFLINE_ATTENDANCE_QUEUE_KEY);
    if (rawAtt) {
      const parsed = JSON.parse(rawAtt);
      if (Array.isArray(parsed)) total += parsed.length;
      else if (parsed && typeof parsed === 'object') total += Object.keys(parsed).length;
    }
  } catch {
    // ignore
  }

  try {
    const pendingSched = getPendingSchedulesQueue();
    if (pendingSched) total += 1;
  } catch {
    // ignore
  }

  return total;
}

/**
 * Lightweight, zero-clutter Offline & Sync Queue indicator.
 * Renders NOTHING when online and 0 items are queued.
 */
export const NetworkSyncIndicator: React.FC<{ hidden?: boolean }> = ({ hidden = false }) => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [pendingCount, setPendingCount] = useState<number>(() => countPendingOfflineItems());
  const [syncing, setSyncing] = useState(false);

  const refreshCounts = useCallback(() => {
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine !== false : true);
    setPendingCount(countPendingOfflineItems());
  }, []);

  const handleForceSync = useCallback(async () => {
    if (syncing || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    setSyncing(true);
    try {
      await Promise.allSettled([
        flushOfflineAttendanceQueue(),
        flushOfflineVisitReportQueue(),
        flushPendingSchedulesQueue(),
      ]);
    } finally {
      setSyncing(false);
      refreshCounts();
    }
  }, [syncing, refreshCounts]);

  useEffect(() => {
    const onOnline = () => {
      refreshCounts();
      void handleForceSync();
    };
    const onOffline = () => {
      refreshCounts();
    };
    const onStorage = () => {
      refreshCounts();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshCounts();
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisibility);

    // Light check every 15s ONLY while tab is visible (zero background battery drain)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshCounts();
      }
    }, 15_000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
    };
  }, [refreshCounts, handleForceSync]);

  if (hidden || (isOnline && pendingCount === 0)) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-2 left-1/2 -translate-x-1/2 z-[9930] pointer-events-none px-3 w-full max-w-md flex justify-center"
    >
      {!isOnline ? (
        <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-300 shadow-md text-amber-900 text-[11.5px] font-bold">
          <WifiOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>
            Mode Offline • Draft tersimpan aman{pendingCount > 0 ? ` (${pendingCount} antre)` : ''}
          </span>
        </div>
      ) : (
        <div className="pointer-events-auto inline-flex items-center gap-2 pl-3 pr-1.5 py-1 rounded-full bg-sky-50 border border-sky-200 shadow-md text-sky-900 text-[11.5px] font-bold">
          <CloudUpload className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          <span>{pendingCount} data menunggu sinkron</span>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleForceSync()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Sync...' : 'Sync'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
