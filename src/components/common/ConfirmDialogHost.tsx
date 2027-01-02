import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, HelpCircle, Trash2, X } from 'lucide-react';
import { triggerHaptic } from '../../utils/haptics';

export type ConfirmDialogTone = 'danger' | 'primary';

export interface ConfirmDialogOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmDialogTone;
}

interface QueuedConfirm {
  options: Required<ConfirmDialogOptions>;
  resolve: (accepted: boolean) => void;
}

type Listener = (item: QueuedConfirm) => void;

const listeners = new Set<Listener>();

/**
 * Show a modern corporate FamilyMart confirmation modal (centered on desktop, bottom-sheet on mobile)
 * anywhere in FMCU Teams or Form NSO without blocking native browser dialogs.
 */
export function confirmDialog(input: string | ConfirmDialogOptions): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  const raw: ConfirmDialogOptions =
    typeof input === 'string' ? { message: input } : input;

  const isDeleteHint =
    raw.tone === 'danger' ||
    (!raw.tone && /\b(hapus|reset|batalkan|buang|remove|delete)\b/i.test(`${raw.title ?? ''} ${raw.message}`));

  const options: Required<ConfirmDialogOptions> = {
    title: raw.title ?? (isDeleteHint ? 'Konfirmasi Hapus' : 'Konfirmasi'),
    message: raw.message,
    confirmLabel: raw.confirmLabel ?? (isDeleteHint ? 'Ya, Hapus' : 'Ya, Lanjutkan'),
    cancelLabel: raw.cancelLabel ?? 'Batal',
    tone: raw.tone ?? (isDeleteHint ? 'danger' : 'primary'),
  };

  if (listeners.size === 0) {
    // Fallback safety if host has not mounted yet
    return Promise.resolve(window.confirm(options.message));
  }

  return new Promise<boolean>((resolve) => {
    const item: QueuedConfirm = { options, resolve };
    listeners.forEach((fn) => fn(item));
  });
}

export const ConfirmDialogHost: React.FC = () => {
  const [queue, setQueue] = useState<QueuedConfirm[]>([]);
  const queueRef = useRef<QueuedConfirm[]>([]);
  queueRef.current = queue;
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const active = queue[0] ?? null;

  useEffect(() => {
    const onRequest: Listener = (item) => {
      setQueue((prev) => [...prev, item]);
    };
    listeners.add(onRequest);
    return () => {
      listeners.delete(onRequest);
    };
  }, []);

  const settle = (accepted: boolean) => {
    const head = queueRef.current[0];
    if (!head) return;
    setQueue((prev) => prev.filter((item) => item !== head));
    triggerHaptic(accepted ? (head.options.tone === 'danger' ? 'warning' : 'light') : 'light');
    head.resolve(accepted);
  };

  useEffect(() => {
    if (!active) return;
    const focusTimer = window.setTimeout(() => confirmBtnRef.current?.focus(), 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        settle(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [active]);

  if (!active || typeof document === 'undefined') return null;

  const { title, message, confirmLabel, cancelLabel, tone } = active.options;
  const isDanger = tone === 'danger';

  return createPortal(
    <div
      className="fmcu-confirm-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="fmcu-confirm-title"
      aria-describedby="fmcu-confirm-desc"
      onClick={() => settle(false)}
    >
      <style>{`
        .fmcu-confirm-backdrop {
          position: fixed;
          inset: 0;
          z-index: 99998;
          background: rgba(15, 23, 42, 0.52);
          backdrop-filter: blur(4px);
          -webkit-backdrop-filter: blur(4px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
          font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
          animation: fmcuConfirmFade 140ms ease-out backwards;
        }
        .fmcu-confirm-card {
          width: min(390px, 100%);
          background: #ffffff;
          border-radius: 22px;
          border: 1px solid #e2e8f0;
          box-shadow: 0 24px 64px rgba(15, 23, 42, 0.24), 0 4px 16px rgba(15, 23, 42, 0.08);
          overflow: hidden;
          animation: fmcuConfirmPop 180ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
        }
        .fmcu-confirm-stripe {
          height: 3.5px;
          width: 100%;
          background: linear-gradient(90deg, #00a651 0%, #00a651 50%, #0072bc 50%, #0072bc 100%);
        }
        .fmcu-confirm-stripe.danger {
          background: linear-gradient(90deg, #e11d48 0%, #f43f5e 100%);
        }
        .fmcu-confirm-handle {
          display: none;
        }
        .fmcu-confirm-body {
          padding: 18px 18px 16px;
          display: grid;
          gap: 14px;
        }
        .fmcu-confirm-top {
          display: flex;
          align-items: flex-start;
          gap: 12px;
        }
        .fmcu-confirm-icon {
          width: 40px;
          height: 40px;
          border-radius: 13px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .fmcu-confirm-icon.danger {
          background: #fff1f2;
          border: 1px solid #fecdd3;
          color: #e11d48;
        }
        .fmcu-confirm-icon.primary {
          background: #ecfdf5;
          border: 1px solid #bbf7d0;
          color: #059669;
        }
        .fmcu-confirm-copy {
          flex: 1;
          min-width: 0;
          display: grid;
          gap: 4px;
        }
        .fmcu-confirm-title {
          margin: 0;
          font-size: 15.5px;
          font-weight: 800;
          color: #0f172a;
          line-height: 1.25;
        }
        .fmcu-confirm-desc {
          margin: 0;
          font-size: 13px;
          font-weight: 500;
          color: #475569;
          line-height: 1.48;
          white-space: pre-line;
        }
        .fmcu-confirm-close {
          width: 30px;
          height: 30px;
          border-radius: 9px;
          border: 1px solid #e2e8f0;
          background: #ffffff;
          color: #64748b;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .fmcu-confirm-close:hover {
          background: #f8fafc;
          color: #0f172a;
        }
        .fmcu-confirm-actions {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
          padding-top: 2px;
        }
        .fmcu-confirm-btn {
          height: 40px;
          padding: 0 14px;
          border-radius: 12px;
          font-size: 13px;
          font-weight: 700;
          font-family: inherit;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          cursor: pointer;
          transition: background 140ms ease, border-color 140ms ease, transform 90ms ease;
        }
        .fmcu-confirm-btn:active {
          transform: scale(0.97);
        }
        .fmcu-confirm-btn.cancel {
          background: #ffffff;
          border: 1px solid #cbd5e1;
          color: #334155;
        }
        .fmcu-confirm-btn.cancel:hover {
          background: #f8fafc;
        }
        .fmcu-confirm-btn.confirm-danger {
          background: #e11d48;
          border: 1px solid #e11d48;
          color: #ffffff;
          box-shadow: 0 4px 12px rgba(225, 29, 72, 0.24);
        }
        .fmcu-confirm-btn.confirm-danger:hover {
          background: #be123c;
        }
        .fmcu-confirm-btn.confirm-primary {
          background: #00a651;
          border: 1px solid #00a651;
          color: #ffffff;
          box-shadow: 0 4px 12px rgba(0, 166, 81, 0.24);
        }
        .fmcu-confirm-btn.confirm-primary:hover {
          background: #059669;
        }
        @keyframes fmcuConfirmFade {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes fmcuConfirmPop {
          from { opacity: 0; transform: translate3d(0, 10px, 0) scale(0.96); }
          to { opacity: 1; transform: none; }
        }
        @keyframes fmcuConfirmSheet {
          from { opacity: 0.6; transform: translate3d(0, 100%, 0); }
          to { opacity: 1; transform: none; }
        }
        @media (max-width: 640px) {
          .fmcu-confirm-backdrop {
            align-items: flex-end;
            padding: 0;
          }
          .fmcu-confirm-card {
            width: 100%;
            border-radius: 24px 24px 0 0;
            border-left: 0;
            border-right: 0;
            border-bottom: 0;
            animation: fmcuConfirmSheet 210ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
          }
          .fmcu-confirm-stripe {
            display: none;
          }
          .fmcu-confirm-handle {
            display: flex;
            justify-content: center;
            padding: 10px 0 2px;
          }
          .fmcu-confirm-handle span {
            width: 38px;
            height: 4px;
            border-radius: 999px;
            background: #cbd5e1;
          }
          .fmcu-confirm-body {
            padding: 10px 16px max(18px, env(safe-area-inset-bottom));
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .fmcu-confirm-backdrop,
          .fmcu-confirm-card {
            animation: none !important;
          }
        }
      `}</style>
      <div className="fmcu-confirm-card" onClick={(e) => e.stopPropagation()}>
        <div className={`fmcu-confirm-stripe ${isDanger ? 'danger' : ''}`} aria-hidden="true" />
        <div className="fmcu-confirm-handle" aria-hidden="true">
          <span />
        </div>
        <div className="fmcu-confirm-body">
          <div className="fmcu-confirm-top">
            <span className={`fmcu-confirm-icon ${isDanger ? 'danger' : 'primary'}`} aria-hidden="true">
              {isDanger ? <AlertTriangle size={20} /> : <HelpCircle size={20} />}
            </span>
            <div className="fmcu-confirm-copy">
              <h3 id="fmcu-confirm-title" className="fmcu-confirm-title">{title}</h3>
              <p id="fmcu-confirm-desc" className="fmcu-confirm-desc">{message}</p>
            </div>
            <button
              type="button"
              className="fmcu-confirm-close"
              onClick={() => settle(false)}
              aria-label="Tutup dialog"
            >
              <X size={15} />
            </button>
          </div>
          <div className="fmcu-confirm-actions">
            <button
              type="button"
              className="fmcu-confirm-btn cancel"
              onClick={() => settle(false)}
            >
              {cancelLabel}
            </button>
            <button
              ref={confirmBtnRef}
              type="button"
              className={`fmcu-confirm-btn ${isDanger ? 'confirm-danger' : 'confirm-primary'}`}
              onClick={() => settle(true)}
            >
              {isDanger ? <Trash2 size={14} /> : <Check size={14} />}
              <span>{confirmLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
