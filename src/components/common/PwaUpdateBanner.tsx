import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';

/**
 * Non-intrusive opt-in PWA Update Banner.
 * - NEVER forces a reload on live users.
 * - Strictly stays hidden while `window.__fmcuActiveFormLock` is active (Visit Form / Form NSO)
 *   so active field staff typing or timing are NEVER interrupted.
 */
export const PwaUpdateBanner: React.FC<{ hidden?: boolean }> = ({ hidden = false }) => {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [formLocked, setFormLocked] = useState(false);
  const reloadedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    const checkFormLock = () => {
      setFormLocked(Boolean((window as any).__fmcuActiveFormLock));
    };
    checkFormLock();
    const lockPoll = window.setInterval(checkFormLock, 2500);

    let mounted = true;
    let registrationRef: ServiceWorkerRegistration | null = null;
    let onUpdateFound: (() => void) | null = null;

    navigator.serviceWorker.ready
      .then((reg) => {
        if (!mounted || !reg) return;
        registrationRef = reg;

        if (reg.waiting) {
          setWaitingWorker(reg.waiting);
        }

        onUpdateFound = () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (!mounted) return;
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              setWaitingWorker(reg.waiting || installing);
            }
          });
        };
        reg.addEventListener('updatefound', onUpdateFound);
      })
      .catch(() => {});

    // Periodically check for a new SW when tab returns to foreground (never while inside form)
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && registrationRef && !(window as any).__fmcuActiveFormLock) {
        registrationRef.update().catch(() => {});
      }
      checkFormLock();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      mounted = false;
      window.clearInterval(lockPoll);
      document.removeEventListener('visibilitychange', onVisibility);
      if (registrationRef && onUpdateFound) {
        registrationRef.removeEventListener('updatefound', onUpdateFound);
      }
    };
  }, []);

  if (hidden || dismissed || formLocked || !waitingWorker) {
    return null;
  }

  const handleApplyUpdate = () => {
    if (updating) return;
    setUpdating(true);

    const triggerReload = () => {
      if (reloadedRef.current) return;
      reloadedRef.current = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', triggerReload, { once: true });
    try {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      triggerReload();
    }
    // Safety fallback if controllerchange doesn't fire within 1.5s
    window.setTimeout(triggerReload, 1500);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 right-4 left-4 md:left-auto z-[9940] flex justify-center md:justify-end pointer-events-none"
    >
      <div className="pointer-events-auto flex items-center gap-2.5 bg-white border border-emerald-200 shadow-lg rounded-2xl pl-3.5 pr-2 py-2 max-w-sm">
        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
        <span className="text-xs font-bold text-slate-800 leading-tight">
          Versi baru aplikasi siap
        </span>
        <button
          type="button"
          disabled={updating}
          onClick={handleApplyUpdate}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition cursor-pointer shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-3 h-3 ${updating ? 'animate-spin' : ''}`} />
          <span>{updating ? 'Memuat...' : 'Perbarui'}</span>
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Nanti saja"
          className="w-6 h-6 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 inline-flex items-center justify-center transition cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
