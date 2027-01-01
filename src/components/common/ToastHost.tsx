import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastTone = 'success' | 'info' | 'warning' | 'error';

export interface ToastPayload {
  message: string;
  tone?: ToastTone;
  durationMs?: number;
  actionLabel?: string;
  onAction?: () => void;
}

interface ActiveToast {
  id: number;
  message: string;
  tone: ToastTone;
  durationMs: number;
  actionLabel?: string;
  onAction?: () => void;
  exiting?: boolean;
}

const TOAST_EVENT = 'fmcu:toast';
let toastSeq = 1;

/**
 * Show a sleek non-blocking floating capsule toast anywhere in FMCU Teams or Form NSO.
 */
export function showToast(input: string | ToastPayload, tone: ToastTone = 'info', durationMs = 2800): void {
  if (typeof window === 'undefined') return;
  const detail: ToastPayload =
    typeof input === 'string'
      ? { message: input, tone, durationMs }
      : {
          message: input.message,
          tone: input.tone ?? tone,
          durationMs: input.durationMs ?? durationMs,
          actionLabel: input.actionLabel,
          onAction: input.onAction,
        };
  if (!detail.message?.trim()) return;
  window.dispatchEvent(new CustomEvent<ToastPayload>(TOAST_EVENT, { detail }));
}

export const ToastHost: React.FC = () => {
  const [toasts, setToasts] = useState<ActiveToast[]>([]);

  useEffect(() => {
    const timers = new Map<number, number[]>();

    const dismiss = (id: number) => {
      setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, exiting: true } : t)));
      const exitTimer = window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
        timers.delete(id);
      }, 190);
      const list = timers.get(id) ?? [];
      list.push(exitTimer);
      timers.set(id, list);
    };

    const handler = (event: Event) => {
      const custom = event as CustomEvent<ToastPayload>;
      const detail = custom.detail;
      if (!detail?.message) return;

      const id = toastSeq++;
      const durationMs = Math.max(1400, Math.min(8000, detail.durationMs ?? 2800));
      const next: ActiveToast = {
        id,
        message: detail.message,
        tone: detail.tone ?? 'info',
        durationMs,
        actionLabel: detail.actionLabel,
        onAction: detail.onAction,
      };

      setToasts((prev) => [...prev.slice(-2), next]);

      const autoTimer = window.setTimeout(() => dismiss(id), durationMs);
      timers.set(id, [autoTimer]);
    };

    window.addEventListener(TOAST_EVENT, handler);
    return () => {
      window.removeEventListener(TOAST_EVENT, handler);
      timers.forEach((ids) => ids.forEach((t) => window.clearTimeout(t)));
      timers.clear();
    };
  }, []);

  if (toasts.length === 0) return null;

  const dismissNow = (id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      style={{
        position: 'fixed',
        top: 'calc(env(safe-area-inset-top, 0px) + 12px)',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 99995,
        width: 'min(420px, calc(100vw - 24px))',
        display: 'grid',
        gap: 8,
        pointerEvents: 'none',
      }}
    >
      {toasts.map((toast) => {
        const isSuccess = toast.tone === 'success';
        const isError = toast.tone === 'error';
        const isWarn = toast.tone === 'warning';
        const borderColor = isSuccess
          ? '#bbf7d0'
          : isError
          ? '#fecdd3'
          : isWarn
          ? '#fde68a'
          : '#e2e8f0';
        const iconBg = isSuccess
          ? '#ecfdf5'
          : isError
          ? '#fff1f2'
          : isWarn
          ? '#fffbeb'
          : '#f0f9ff';
        const iconColor = isSuccess
          ? '#059669'
          : isError
          ? '#e11d48'
          : isWarn
          ? '#d97706'
          : '#0284c7';

        return (
          <div
            key={toast.id}
            role="status"
            className={toast.exiting ? 'fmcu-toast-exit' : 'fmcu-toast-enter'}
            style={{
              pointerEvents: 'auto',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '9px 10px 9px 11px',
              borderRadius: 16,
              background: 'rgba(255, 255, 255, 0.98)',
              border: `1px solid ${borderColor}`,
              boxShadow: '0 12px 32px rgba(15, 23, 42, 0.14), 0 2px 6px rgba(15, 23, 42, 0.06)',
              color: '#0f172a',
              fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
            }}
          >
            <span
              className="fmcu-check-pop"
              style={{
                width: 26,
                height: 26,
                borderRadius: 999,
                background: iconBg,
                color: iconColor,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {isSuccess ? (
                <CheckCircle2 size={15} />
              ) : isError || isWarn ? (
                <AlertCircle size={15} />
              ) : (
                <Info size={15} />
              )}
            </span>
            <span
              style={{
                flex: 1,
                minWidth: 0,
                fontSize: 12.5,
                fontWeight: 700,
                lineHeight: 1.35,
                color: '#0f172a',
                wordBreak: 'break-word',
              }}
            >
              {toast.message}
            </span>
            {toast.actionLabel && toast.onAction ? (
              <button
                type="button"
                onClick={() => {
                  try {
                    toast.onAction?.();
                  } finally {
                    dismissNow(toast.id);
                  }
                }}
                style={{
                  height: 26,
                  padding: '0 10px',
                  borderRadius: 999,
                  border: '1px solid #bbf7d0',
                  background: '#ecfdf5',
                  color: '#047857',
                  fontSize: 11.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                  flexShrink: 0,
                  whiteSpace: 'nowrap',
                }}
              >
                {toast.actionLabel}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => dismissNow(toast.id)}
              aria-label="Tutup notifikasi"
              style={{
                width: 24,
                height: 24,
                borderRadius: 8,
                border: 0,
                background: 'transparent',
                color: '#94a3b8',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
