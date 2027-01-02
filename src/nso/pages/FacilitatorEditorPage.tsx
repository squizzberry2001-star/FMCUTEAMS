'use client';

import { Suspense, lazy, memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NsoLink as Link, useParams, useSearchParams } from '@nso/routerShim';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsDown,
  ChevronsUp,
  Circle,
  ClipboardCheck,
  ClipboardList,
  Coffee,
  Columns2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Grid3x3,
  Images,
  Layers,
  LayoutGrid,
  Loader2,
  MessageSquarePlus,
  Minimize2,
  Minus,
  Package,
  Pencil,
  Play,
  Plus,
  PlusCircle,
  Power,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Share2,
  ShoppingBag,
  Square,
  Store,
  Timer,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  Users,
  Utensils,
  WifiOff,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { PinAccessModal } from '@nso/components/PinAccessModal';
import { Field } from '@nso/components/Field';
import { ImageInput } from '@nso/components/ImageInput';
import {
  BEHAVIOR_METRICS,
  CREW_LEVELS,
  CrewBehaviorRow,
  CrewSpeedRow,
  DEFAULT_STORE_PIN,
  FACILITATORS,
  GROUP_MODES,
  GroupRole,
  ProductCategory,
  ProductLine,
  ProductMasterItem,
  ReportData,
  SPEED_CASHIER_METRICS,
  SpeedAccuracyGroup,
  SpeedMetric,
  SyncedTimerStatus
} from '@nso/lib/types';
import { getReport, saveReport } from '@nso/lib/localStore';
import {
  convex,
  estimateNsoReportBytes,
  loadRemoteReport,
  mergeRemoteAudienceData,
  resetFacilitatorTransaction,
  setFacilitatorGroupTimer,
  subscribeReport,
  syncFacilitatorCrewTimer,
  toggleFacilitatorPublicLink,
  uploadMedia,
  upsertRemoteReport
} from '@nso/lib/remoteStore';
import { ActiveNsoEditor, subscribeNsoStorePresence } from '@nso/lib/presenceService';
import { showToast } from '../../components/common/ToastHost';
import { confirmDialog } from '../../components/common/ConfirmDialogHost';
import { triggerHaptic } from '../../utils/haptics';
import { computeSyncedElapsedMs, getServerNowIso, getServerNowMs, syncServerClock } from '@nso/lib/serverTime';

const PhotoEditModal = lazy(() =>
  import('../../components/visit/PhotoEditModal').then((m) => ({ default: m.PhotoEditModal }))
);
import { buildRoleComposition, makeCrew, makeSpeedGroup, makeTransaction, renameCrewInSpeedGroups, roleSlotsForMode, sanitizeRoleAssignments, syncCrewDependentRows } from '@nso/lib/reportDefaults';
import { msToTimer, normalizeStoreName, uid } from '@nso/lib/normalize';
import { calculateSuggestPosition, formatStandard, ICE_TEA_STANDARD_MS, isBaristaOk, isCashierOk, KSK_STANDARD_MS, timerClassName, timerTextToMs } from '@nso/lib/evaluation';
import { exportProductListPdf } from '@nso/lib/productListPdf';
import { mergeProductMasters, NSO_PRODUCT_MASTER_SHEET_URL } from '@nso/lib/productMaster';
import { useLiveProductMaster } from '@nso/lib/liveProductMaster';
import { makeReadinessIssueSummary } from '@nso/lib/preparationChecklist';
import { exportProductUsageExcel } from '@nso/lib/productUsageExcel';
import { getMasterStores, MasterStore } from '../../data/masterStoresData';

type PhaseId = 'info' | 'crew' | 'speed' | 'team' | 'closing';
type CrewSubTab = 'list' | 'behavior';
type ClosingSubTab = 'photos' | 'summary' | 'leftover';
type PhotoBucket = 'doc' | 'layout' | 'planogram';

const PHASE_ORDER: PhaseId[] = ['info', 'crew', 'speed', 'team', 'closing'];

const PHASE_META: Record<PhaseId, { short: string; full: string }> = {
  info: { short: 'Info', full: 'Info Toko & Cover' },
  crew: { short: 'Crew', full: 'Crew & Behavior' },
  speed: { short: 'Tes', full: 'Tes Crew' },
  team: { short: 'Team', full: 'Simulasi Team' },
  closing: { short: 'Evidence', full: 'Evidence, Summary & Sisa' }
};

const BEHAVIOR_QUICK_GAPS = [
  'Kurang Senyum',
  'Grooming',
  'Kurang Inisiatif',
  'Kebersihan Area',
  'Belum Ramah'
];

const LEVEL_SORT_ORDER = new Map(CREW_LEVELS.map((level, index) => [level, index]));
const BEHAVIOR_LEARNING_CORRECTION = 'Refreshment ulang oleh fasilitator';
const BEHAVIOR_NON_LEARNING_CORRECTION = 'Sosialisasi ulang oleh fasilitator';
const SPEED_LEARNING_CORRECTION = 'Refreshment dan evaluasi ulang';
const SPEED_NON_LEARNING_CORRECTION = 'Sosialisasi dan praktik ulang';
const SUMMARY_AUTO_CORRECTION = 'Rekomendasi STO/Order/Reservasi Order/Pembelian Pettycash';
const LEGACY_DEFAULT_PIN = DEFAULT_STORE_PIN;

function normalizeStorePin(value?: string) {
  return String(value ?? '').replace(/\D/g, '');
}

function expectedStorePin(report: ReportData) {
  return normalizeStorePin(report.accessCode) || LEGACY_DEFAULT_PIN;
}

function pinMatches(input: string, expected: string) {
  const cleanInput = normalizeStorePin(input).slice(0, 4);
  const cleanExpected = normalizeStorePin(expected);
  return cleanInput === cleanExpected || (cleanInput.length === 4 && cleanExpected.length > 4 && cleanExpected.startsWith(cleanInput));
}

function hasSessionPinAccess(storeId: string) {
  try { return localStorage.getItem(`nso-store-pin-ok:${storeId}`) === '1'; } catch { return false; }
}

function markSessionPinAccess(storeId: string) {
  try { localStorage.setItem(`nso-store-pin-ok:${storeId}`, '1'); } catch { /* ignore */ }
}

function getLoggedInFacilitatorName(): string {
  if (typeof window === 'undefined') return '';
  try {
    const fromNso = sessionStorage.getItem('nso-regional-bestie-name');
    if (fromNso && fromNso.trim()) return fromNso.trim().toUpperCase();
    const rawSess = localStorage.getItem('fmcu_user_session_v3');
    const sess = rawSess ? JSON.parse(rawSess) : null;
    if (sess?.name && !sess.isAdmin) return String(sess.name).trim().toUpperCase();
  } catch {
    // ignore
  }
  return '';
}

function hasMeaningfulText(value?: string) {
  const text = String(value ?? '').trim();
  return Boolean(text && text !== '-');
}

function stripMarkdownPreview(value?: string) {
  if (!hasMeaningfulText(value)) return '';
  return String(value)
    .replace(/<\/?u>/gi, '')
    .replace(/\*\*|_/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function joinCorrection(parts: string[]) {
  return Array.from(new Set(parts.filter(Boolean))).join(' / ') || '-';
}

function behaviorCorrection(gapLearning?: string, gapNonLearning?: string) {
  return joinCorrection([
    hasMeaningfulText(gapLearning) ? BEHAVIOR_LEARNING_CORRECTION : '',
    hasMeaningfulText(gapNonLearning) ? BEHAVIOR_NON_LEARNING_CORRECTION : ''
  ]);
}

function speedCorrection(gapLearning?: string, gapNonLearning?: string) {
  return joinCorrection([
    hasMeaningfulText(gapLearning) ? SPEED_LEARNING_CORRECTION : '',
    hasMeaningfulText(gapNonLearning) ? SPEED_NON_LEARNING_CORRECTION : ''
  ]);
}

function parseTransactionGapFinding(raw?: string) {
  const text = (raw === '-' ? '' : (raw || '')).trim();
  const isNonLearning = /\bNon[- ]?Learning\b/i.test(text);
  const withoutNonLearning = text.replace(/\bNon[- ]?Learning\b/gi, '').trim();
  const isLearning = /\bLearning\b/i.test(withoutNonLearning);
  return { isLearning, isNonLearning };
}

function formatTransactionGapFinding(isLearning: boolean, isNonLearning: boolean) {
  const tags: string[] = [];
  if (isLearning) tags.push('Learning');
  if (isNonLearning) tags.push('Non Learning');
  return tags.join(', ');
}

function computeTransactionCorrection(isLearning: boolean, isNonLearning: boolean, currentCorrection: string) {
  const autoCorrections = [
    SPEED_LEARNING_CORRECTION,
    SPEED_NON_LEARNING_CORRECTION,
    `${SPEED_LEARNING_CORRECTION} / ${SPEED_NON_LEARNING_CORRECTION}`,
    'Refreshment dan evaluasi ulang / sosialisasi dan praktik ulang',
    'sosialisasi dan praktik ulang',
    '-'
  ];
  if (isLearning && isNonLearning) return `${SPEED_LEARNING_CORRECTION} / ${SPEED_NON_LEARNING_CORRECTION}`;
  if (isLearning) return SPEED_LEARNING_CORRECTION;
  if (isNonLearning) return SPEED_NON_LEARNING_CORRECTION;
  const isAuto = !currentCorrection.trim() || autoCorrections.includes(currentCorrection.trim());
  return isAuto ? '' : currentCorrection;
}

function sortCrewsByLevel(crews: ReportData['crews']) {
  return [...crews].sort((a, b) => (LEVEL_SORT_ORDER.get(a.level) ?? 999) - (LEVEL_SORT_ORDER.get(b.level) ?? 999) || a.name.localeCompare(b.name));
}

function toTitleWord(word: string) {
  if (!word) return '';
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function formatMinimalCrewName(name?: string, allNames?: string[]): string {
  const raw = String(name ?? '').trim();
  if (!raw) return 'Crew Baru';
  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return toTitleWord(parts[0]);
  const first = toTitleWord(parts[0]);
  const base = `${first} ${parts[1].charAt(0).toUpperCase()}.`;
  if (allNames && allNames.length > 1) {
    const collisions = allNames.filter((n) => {
      const p = String(n ?? '').trim().split(/\s+/).filter(Boolean);
      if (p.length < 2) return false;
      return `${toTitleWord(p[0])} ${p[1].charAt(0).toUpperCase()}.` === base;
    });
    if (collisions.length > 1) return `${first} ${toTitleWord(parts[1])}`;
  }
  return base;
}

function appendNextNumberLine(value: string) {
  const clean = value && value !== '-' ? value.trimEnd() : '';
  const numbers = clean
    .split('\n')
    .map((line) => Number(line.trim().match(/^(\d+)\./)?.[1] ?? 0))
    .filter(Boolean);
  const nextNumber = numbers.length ? Math.max(...numbers) + 1 : 1;
  const prefix = clean ? '\n' : '';
  return `${clean}${prefix}${nextNumber}. `;
}

function appendBulletLine(value: string) {
  const clean = value && value !== '-' ? value.trimEnd() : '';
  return `${clean}${clean ? '\n' : ''}• `;
}

function wrapText(value: string, textarea: HTMLTextAreaElement | null, before: string, after: string, placeholder = 'teks') {
  const text = value === '-' ? '' : value;
  const start = textarea?.selectionStart ?? text.length;
  const end = textarea?.selectionEnd ?? text.length;
  const selected = text.slice(start, end) || placeholder;
  const next = `${text.slice(0, start)}${before}${selected}${after}${text.slice(end)}`;
  const cursor = start + before.length + selected.length + after.length;
  window.setTimeout(() => {
    textarea?.focus();
    textarea?.setSelectionRange(cursor, cursor);
  }, 0);
  return next || '-';
}

function updateArrayItem<T extends { id?: string; crewId?: string }>(items: T[], key: string, patch: Partial<T>): T[] {
  return items.map((item) => ((item.id ?? item.crewId) === key ? { ...item, ...patch } : item));
}

function resolveDriveUrl(url?: string): string | undefined {
  if (!url) return url;
  const driveIdMatch =
    url.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/) ||
    url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=view&)?id=)([a-zA-Z0-9_-]+)/) ||
    url.match(/drive\.google\.com\/thumbnail\?id=([a-zA-Z0-9_-]+)/);
  if (driveIdMatch && driveIdMatch[1]) return `https://lh3.googleusercontent.com/d/${driveIdMatch[1]}=w2400`;
  if (url.includes('drive.google.com') && url.includes('&sz=')) return url.replace(/&sz=w?\d+/, '&sz=w2400');
  return url;
}

function reportContentSignature(r: ReportData): string {
  return JSON.stringify({ ...r, updatedAt: '' });
}

function productDisplayName(item: ProductMasterItem) {
  return `${item.category} - ${item.name}${item.article ? ` (${item.article})` : ''}`;
}

const SPEED_CASHIER_SHORT_LABELS: Partial<Record<SpeedMetric, string>> = {
  'Informasikan Harga dan pembayaran': 'Info Harga & Bayar'
};

function MetricToggle({ label, title, checked, onChange }: { label: string; title?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className={`nso-v3-metric-btn ${checked ? 'checked' : ''}`} title={title || label}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => {
          window.navigator?.vibrate?.(35);
          onChange(event.target.checked);
        }}
      />
      <span className="nso-v3-metric-label">{label}</span>
      <span className="nso-v3-metric-check" aria-hidden="true">
        <Check size={12} strokeWidth={3} />
      </span>
    </label>
  );
}

type RichAction = 'number' | 'bullet' | 'bold' | 'italic' | 'underline';

function RichTextarea({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  function apply(action: RichAction) {
    let next = value;
    if (action === 'number') next = appendNextNumberLine(value);
    if (action === 'bullet') next = appendBulletLine(value);
    if (action === 'bold') next = wrapText(value, textareaRef.current, '**', '**');
    if (action === 'italic') next = wrapText(value, textareaRef.current, '_', '_');
    if (action === 'underline') next = wrapText(value, textareaRef.current, '<u>', '</u>');
    onChange(next);
  }
  return (
    <div className="rich-textarea">
      <div className="rich-toolbar" aria-label="Format text">
        <button type="button" onClick={() => apply('number')} onMouseDown={(e) => e.preventDefault()}>1.</button>
        <button type="button" onClick={() => apply('bullet')} onMouseDown={(e) => e.preventDefault()}>•</button>
        <button type="button" onClick={() => apply('bold')} onMouseDown={(e) => e.preventDefault()}><b>B</b></button>
        <button type="button" onClick={() => apply('italic')} onMouseDown={(e) => e.preventDefault()}><i>I</i></button>
        <button type="button" onClick={() => apply('underline')} onMouseDown={(e) => e.preventDefault()}><u>U</u></button>
      </div>
      <textarea ref={textareaRef} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

function formatManualTimerInput(input: string) {
  const rawDigits = input.replace(/\D/g, '').slice(0, 6);
  if (!rawDigits || !/[1-9]/.test(rawDigits)) return '';
  const digits = rawDigits.replace(/^0+(?=\d{3,})/, '');
  if (!digits) return '';
  if (digits.length <= 2) return `00:${digits.padStart(2, '0')}`;
  if (digits.length <= 4) {
    const minutes = digits.slice(0, -2).padStart(2, '0');
    const seconds = digits.slice(-2).padStart(2, '0');
    return `${minutes}:${seconds}`;
  }
  const hours = digits.slice(0, -4);
  const minutes = digits.slice(-4, -2).padStart(2, '0');
  const seconds = digits.slice(-2).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

function normalizeManualTimerValue(value: string) {
  const ms = timerTextToMs(value);
  return ms === null ? '' : msToTimer(ms);
}

function CrewTimerRow({
  label,
  value,
  standardMs,
  sopChecked,
  timerStatus,
  timerStartedAtMs,
  timerAccumulatedMs,
  onToggleSop,
  onSave,
  onSyncTimer
}: {
  label: string;
  value: string;
  standardMs: number;
  sopChecked: boolean;
  timerStatus?: SyncedTimerStatus;
  timerStartedAtMs?: number;
  timerAccumulatedMs?: number;
  onToggleSop: (checked: boolean) => void;
  onSave: (value: string) => void;
  onSyncTimer?: (state: {
    status: SyncedTimerStatus;
    startedAtMs?: number;
    accumulatedMs?: number;
    timeValue?: string;
  }) => void;
}) {
  const isRemoteRunning = timerStatus === 'running' && typeof timerStartedAtMs === 'number';
  const [elapsed, setElapsed] = useState(() =>
    isRemoteRunning
      ? computeSyncedElapsedMs('running', timerStartedAtMs, timerAccumulatedMs)
      : (timerTextToMs(value) ?? 0)
  );

  useEffect(() => {
    if (!isRemoteRunning) {
      setElapsed(timerTextToMs(value) ?? 0);
      return;
    }
    const tick = () => {
      setElapsed(computeSyncedElapsedMs('running', timerStartedAtMs, timerAccumulatedMs, getServerNowMs()));
    };
    tick();
    const timer = window.setInterval(tick, 90);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [isRemoteRunning, timerStartedAtMs, timerAccumulatedMs, value]);

  function start() {
    if (isRemoteRunning) return;
    window.navigator?.vibrate?.(30);
    const baseMs = timerTextToMs(value) ?? 0;
    const nowServerMs = getServerNowMs();
    setElapsed(baseMs);
    onSyncTimer?.({
      status: 'running',
      startedAtMs: nowServerMs,
      accumulatedMs: baseMs
    });
  }

  function stop() {
    if (!isRemoteRunning) return;
    window.navigator?.vibrate?.(35);
    const total = computeSyncedElapsedMs('running', timerStartedAtMs, timerAccumulatedMs, getServerNowMs());
    const formatted = msToTimer(total);
    setElapsed(total);
    if (onSyncTimer) {
      onSyncTimer({
        status: 'idle',
        accumulatedMs: 0,
        timeValue: formatted
      });
    } else {
      onSave(formatted);
    }
  }

  function reset() {
    setElapsed(0);
    if (onSyncTimer) {
      onSyncTimer({
        status: 'idle',
        accumulatedMs: 0,
        timeValue: ''
      });
    } else {
      onSave('');
    }
  }

  const running = isRemoteRunning;
  const rawStatus = running ? 'running' : timerClassName(value, standardMs);
  const rowTone = rawStatus === 'running' ? 'running' : rawStatus === 'timer-ok' ? 'ok' : rawStatus === 'timer-over' ? 'over' : '';

  return (
    <div className={`nso-v3-timer-card ${rowTone}`}>
      <div className="nso-v3-timer-head">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
          <b style={{ fontSize: 13.5, color: '#0f172a' }}>{label}</b>
          <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>max {formatStandard(standardMs)}</span>
        </div>
        <label className={`nso-v3-sop-pill ${sopChecked ? 'ok' : ''}`}>
          <input
            type="checkbox"
            checked={sopChecked}
            onChange={(e) => {
              window.navigator?.vibrate?.(35);
              onToggleSop(e.target.checked);
            }}
          />
          <span>{sopChecked ? 'SOP OK' : 'SOP'}</span>
        </label>
      </div>

      <div className="nso-v3-timer-controls">
        <button
          type="button"
          className={`nso-v3-play-btn ${running ? 'running' : ''}`}
          onClick={running ? stop : start}
          title={running ? 'Stop timer' : 'Mulai timer'}
        >
          {running ? <Square size={12} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
          <span>{running ? msToTimer(elapsed) : (value || '00:00')}</span>
        </button>
        <input
          className="nso-v3-manual-time"
          aria-label={`Input manual waktu ${label}`}
          value={value}
          disabled={running}
          placeholder="00:00"
          inputMode="numeric"
          onChange={(event) => onSave(formatManualTimerInput(event.target.value))}
          onBlur={(event) => onSave(normalizeManualTimerValue(event.target.value))}
        />
        <button
          type="button"
          className="nso-v3-icon-btn square"
          onClick={reset}
          title={`Reset waktu ${label}`}
          aria-label={`Reset waktu ${label}`}
        >
          <RotateCcw size={14} />
        </button>
      </div>
    </div>
  );
}

type QrModalKind = 'customer' | 'audience' | 'checklist' | 'leftover';

interface QrModalState {
  kind: QrModalKind;
  title: string;
  url: string;
  groupId?: string;
}

function QrModal({
  modal,
  report,
  onToggleGroupTimer,
  onTogglePublicLink,
  onClose,
}: {
  modal: QrModalState;
  report: ReportData;
  onToggleGroupTimer?: (groupId: string, enabled: boolean) => void;
  onTogglePublicLink?: (field: 'readinessChecklistEnabled' | 'leftoverInputEnabled') => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const qrWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const group = modal.kind === 'customer'
    ? (report.speedGroups.find((g) => g.id === modal.groupId) ?? report.speedGroups.find((g) => g.timerEnabled) ?? report.speedGroups[0] ?? null)
    : null;

  const isBlueTheme = modal.kind === 'audience';
  const themeClass = isBlueTheme ? 'theme-blue' : 'theme-green';
  const storeCode = report.general.storeCode?.trim();

  const eyebrow =
    modal.kind === 'customer'
      ? `QR Timer Customer${group ? ` • ${group.title}` : ''}`
      : modal.kind === 'audience'
        ? 'QR Peserta • Registrasi Crew'
        : modal.kind === 'checklist'
          ? 'QR Checklist Kesiapan'
          : 'QR Sisa Produk';

  const scanHint =
    modal.kind === 'customer'
      ? 'Arahkan kamera HP customer untuk otomatis mendapat slot transaksi & stopwatch live.'
      : modal.kind === 'audience'
        ? 'Arahkan kamera HP crew untuk mengisi Nama, NIK, Level & Foto Grooming.'
        : modal.kind === 'checklist'
          ? 'Arahkan kamera HP tim toko untuk mengisi checklist kesiapan NSO secara realtime.'
          : 'Arahkan kamera HP crew untuk input daftar sisa produk setelah simulasi.';

  const HeaderIcon =
    modal.kind === 'customer'
      ? Timer
      : modal.kind === 'audience'
        ? Users
        : modal.kind === 'checklist'
          ? ClipboardCheck
          : Package;

  const displayUrl = modal.url.replace(/^https?:\/\//i, '');

  function copyLink() {
    if (!navigator.clipboard) return;
    navigator.clipboard
      .writeText(modal.url)
      .then(() => {
        triggerHaptic('light');
        setCopied(true);
        showToast('Link QR berhasil disalin', 'success', 2000);
        window.setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => {});
  }

  async function shareLink() {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${modal.title} — ${report.storeName}`,
          text: `${modal.title} (${report.storeName})`,
          url: modal.url,
        });
        return;
      } catch {
        // User cancelled or share unavailable — fallback to clipboard
      }
    }
    copyLink();
  }

  function downloadQrPng() {
    const sourceCanvas = qrWrapRef.current?.querySelector('canvas');
    if (!sourceCanvas) return;

    const w = 720;
    const h = 860;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    // Pure white card background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    // FamilyMart corporate dual stripe at top
    ctx.fillStyle = '#00a651';
    ctx.fillRect(0, 0, w / 2, 12);
    ctx.fillStyle = '#0072bc';
    ctx.fillRect(w / 2, 0, w / 2, 12);

    // Eyebrow & Store title
    ctx.textAlign = 'center';
    ctx.fillStyle = isBlueTheme ? '#0072bc' : '#059669';
    ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(eyebrow.toUpperCase(), w / 2, 68);

    ctx.fillStyle = '#0f172a';
    ctx.font = '800 32px system-ui, -apple-system, sans-serif';
    const storeHeading = storeCode ? `${report.storeName} (${storeCode})` : report.storeName;
    ctx.fillText(storeHeading.slice(0, 34), w / 2, 114);

    // Crisp QR code centered with generous quiet zone
    const qrSize = 500;
    const qrX = (w - qrSize) / 2;
    const qrY = 158;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.strokeRect(qrX - 18, qrY - 18, qrSize + 36, qrSize + 36);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sourceCanvas, qrX, qrY, qrSize, qrSize);

    // Caption at bottom
    ctx.fillStyle = '#475569';
    ctx.font = '600 20px system-ui, -apple-system, sans-serif';
    const footerCaption =
      modal.kind === 'customer'
        ? 'Scan QR untuk membuka Timer Customer'
        : modal.kind === 'audience'
          ? 'Scan QR untuk Registrasi Peserta NSO'
          : modal.title;
    ctx.fillText(footerCaption, w / 2, 740);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 16px system-ui, -apple-system, sans-serif';
    ctx.fillText('FamilyMart NSO • Regional Bestie', w / 2, 782);

    const safeStore = report.storeName.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'STORE';
    const safeTitle = modal.title.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'QR';
    const link = document.createElement('a');
    link.download = `${safeTitle}-${safeStore}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
  }

  const audienceRegisteredCount = report.crews.filter((c) => c.createdSource === 'audience').length;
  const readinessAll = report.readinessChecklist ?? [];
  const readinessOkCount = readinessAll.filter((item) => item.checked || item.status === 'OK').length;
  const groupRolesReady = group ? groupHasCompleteRoles(group) : false;

  return (
    <div className="nso-v3-qr-backdrop" role="dialog" aria-modal="true" aria-label={modal.title} onClick={onClose}>
      <div className={`nso-v3-qr-card ${themeClass}`} onClick={(event) => event.stopPropagation()}>
        <div className="nso-v3-qr-stripe" aria-hidden="true" />

        <div className="nso-v3-qr-body">
          {/* Header */}
          <div className="nso-v3-qr-header">
            <div className="nso-v3-qr-brand">
              <span className="nso-v3-qr-badge-ico">
                <HeaderIcon size={19} />
              </span>
              <div className="nso-v3-qr-titles">
                <span className="nso-v3-qr-eyebrow">{eyebrow}</span>
                <div className="nso-v3-qr-store-row">
                  <h2>{report.storeName}</h2>
                  {storeCode ? <span className="nso-v3-qr-code-tag">{storeCode}</span> : null}
                </div>
              </div>
            </div>
            <button type="button" className="nso-v3-icon-btn square" onClick={onClose} aria-label="Tutup">
              <X size={16} />
            </button>
          </div>

          {/* Live Reactive Status Strip */}
          {modal.kind === 'customer' && group ? (
            <div className="nso-v3-qr-livebar">
              <div className="nso-v3-qr-live-status">
                <span className={`nso-v3-qr-live-dot ${group.timerEnabled ? 'on' : 'warn'}`} />
                <span>{group.timerEnabled ? 'Timer Live Aktif' : 'Timer Nonaktif'}</span>
              </div>

              {group.timerEnabled ? (
                <div className="nso-v3-qr-slot-pills" aria-label="Status slot transaksi">
                  {group.transactions.map((trx, idx) => {
                    const isDone = Boolean(trx.actualTime);
                    const isRunning = Boolean(!isDone && trx.timerStatus === 'running');
                    const isLocked = Boolean(!isDone && !isRunning && trx.lockedByDeviceId);
                    return (
                      <span
                        key={trx.id}
                        className={`nso-v3-qr-slot-pill ${isDone ? 'done' : isRunning ? 'running' : isLocked ? 'locked' : ''}`}
                        title={
                          isDone
                            ? `T${idx + 1}: Selesai (${trx.actualTime})`
                            : isRunning
                              ? `T${idx + 1}: Sedang berjalan`
                              : isLocked
                                ? `T${idx + 1}: Sudah di-scan customer`
                                : `T${idx + 1}: Kosong`
                        }
                      >
                        T{idx + 1}
                        {isDone ? <Check size={9} strokeWidth={3} /> : isRunning ? '●' : ''}
                      </span>
                    );
                  })}
                </div>
              ) : onToggleGroupTimer ? (
                <button
                  type="button"
                  className="nso-v3-icon-btn primary compact"
                  disabled={!groupRolesReady}
                  title={!groupRolesReady ? 'Lengkapi role crew di Simulasi Team terlebih dahulu' : `Aktifkan timer ${group.title}`}
                  onClick={() => onToggleGroupTimer(group.id, true)}
                >
                  <Play size={11} fill="currentColor" />
                  <span>{groupRolesReady ? 'Aktifkan' : 'Isi Role'}</span>
                </button>
              ) : null}
            </div>
          ) : null}

          {modal.kind === 'audience' ? (
            <div className="nso-v3-qr-livebar">
              <div className="nso-v3-qr-live-status">
                <span className="nso-v3-qr-live-dot blue" />
                <span>{report.crews.length} crew terdaftar</span>
              </div>
              <span className="nso-v3-qr-code-tag">
                {audienceRegisteredCount > 0 ? `${audienceRegisteredCount} via QR` : 'Siap scan'}
              </span>
            </div>
          ) : null}

          {modal.kind === 'checklist' ? (
            <div className="nso-v3-qr-livebar">
              <div className="nso-v3-qr-live-status">
                <span className={`nso-v3-qr-live-dot ${report.readinessChecklistEnabled ? 'on' : 'warn'}`} />
                <span>{readinessOkCount}/{readinessAll.length} item OK</span>
              </div>
              {onTogglePublicLink ? (
                <button
                  type="button"
                  className={`nso-v3-icon-btn compact ${report.readinessChecklistEnabled ? 'soft-green' : ''}`}
                  onClick={() => onTogglePublicLink('readinessChecklistEnabled')}
                >
                  <Power size={12} />
                  <span>{report.readinessChecklistEnabled ? 'Link ON' : 'Link OFF'}</span>
                </button>
              ) : null}
            </div>
          ) : null}

          {modal.kind === 'leftover' ? (
            <div className="nso-v3-qr-livebar">
              <div className="nso-v3-qr-live-status">
                <span className={`nso-v3-qr-live-dot ${report.leftoverInputEnabled ? 'on' : 'warn'}`} />
                <span>{(report.leftoverProducts ?? []).length} produk sisa tercatat</span>
              </div>
              {onTogglePublicLink ? (
                <button
                  type="button"
                  className={`nso-v3-icon-btn compact ${report.leftoverInputEnabled ? 'soft-green' : ''}`}
                  onClick={() => onTogglePublicLink('leftoverInputEnabled')}
                >
                  <Power size={12} />
                  <span>{report.leftoverInputEnabled ? 'Link ON' : 'Link OFF'}</span>
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Ultra-Scannable High-Contrast Viewfinder QR Frame */}
          <div className="nso-v3-qr-stage">
            <div className="nso-v3-qr-frame" ref={qrWrapRef}>
              <span className="nso-v3-qr-corner tl" aria-hidden="true" />
              <span className="nso-v3-qr-corner tr" aria-hidden="true" />
              <span className="nso-v3-qr-corner bl" aria-hidden="true" />
              <span className="nso-v3-qr-corner br" aria-hidden="true" />
              <QRCodeCanvas value={modal.url} size={236} level="M" includeMargin />
            </div>
            <p className="nso-v3-qr-hint">{scanHint}</p>
          </div>

          {/* Compact Tap-to-Copy Link Bar */}
          <div className="nso-v3-qr-link-strip">
            <span className="nso-v3-qr-link-text" title={modal.url}>{displayUrl}</span>
            <button
              type="button"
              className={`nso-v3-qr-copy-pill ${copied ? 'copied' : ''}`}
              onClick={copyLink}
            >
              {copied ? <Check size={13} strokeWidth={2.8} /> : <Copy size={13} />}
              <span>{copied ? 'Disalin' : 'Salin'}</span>
            </button>
          </div>

          {/* Symmetric 3-Button Action Row */}
          <div className="nso-v3-qr-footer">
            <button type="button" className="nso-v3-qr-foot-btn" onClick={() => void shareLink()}>
              <Share2 size={14} />
              <span>Bagikan</span>
            </button>
            <button type="button" className="nso-v3-qr-foot-btn" onClick={downloadQrPng}>
              <Download size={14} />
              <span>Unduh QR</span>
            </button>
            <a
              className="nso-v3-qr-foot-btn"
              href={modal.url}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink size={14} />
              <span>Buka</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProductSelect({ master, value, onChange }: { master: ProductMasterItem[]; value: string; onChange: (item: ProductMasterItem) => void }) {
  const [query, setQuery] = useState('');
  const selected = master.find((item) => item.name === value);
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = normalizedQuery
    ? master.filter((item) => [item.category, item.article, item.name].join(' ').toLowerCase().includes(normalizedQuery)).slice(0, 60)
    : master;
  const beverage = filtered.filter((item) => item.category === 'Beverage');
  const kitchen = filtered.filter((item) => item.category === 'Kitchen');
  const grocery = filtered.filter((item) => item.category === 'Grocery');

  return (
    <div className="nso-v3-ps-wrap">
      <div className="nso-v3-ps-search">
        <Search size={14} className="nso-v3-ps-ico" />
        <input
          type="search"
          value={query}
          placeholder="Cari nama produk / kode artikel..."
          onChange={(event) => setQuery(event.target.value)}
        />
        {query ? (
          <button type="button" className="nso-v3-ps-clear" aria-label="Hapus pencarian" onClick={() => setQuery('')}>
            <X size={12} />
          </button>
        ) : null}
      </div>
      <select
        className="nso-v3-slot-select nso-v3-ps-select"
        value={selected?.id ?? ''}
        onChange={(event) => {
          const item = master.find((option) => option.id === event.target.value);
          if (item) {
            onChange(item);
            setQuery('');
          }
        }}
      >
        <option value="">{value ? `${value} (Manual)` : 'Pilih produk'}</option>
        {beverage.length ? <optgroup label="Beverage">{beverage.map((item) => <option key={item.id} value={item.id}>{productDisplayName(item)}</option>)}</optgroup> : null}
        {kitchen.length ? <optgroup label="Kitchen">{kitchen.map((item) => <option key={item.id} value={item.id}>{productDisplayName(item)}</option>)}</optgroup> : null}
        {grocery.length ? <optgroup label="Grocery">{grocery.map((item) => <option key={item.id} value={item.id}>{productDisplayName(item)}</option>)}</optgroup> : null}
      </select>
      {normalizedQuery && filtered.length ? (
        <div className="nso-v3-ps-sugs">
          {filtered.slice(0, 6).map((item) => (
            <button type="button" key={item.id} className="nso-v3-ps-sug" onClick={() => { onChange(item); setQuery(''); }}>
              <b>{item.name}</b>
              <span>{item.category} • {item.article || '-'}</span>
            </button>
          ))}
        </div>
      ) : null}
      {normalizedQuery && !filtered.length ? <small className="nso-v3-ps-empty">Produk tidak ditemukan.</small> : null}
    </div>
  );
}

function InlineRoleChips({
  group,
  report,
  onChange,
  onGoToCrew
}: {
  group: SpeedAccuracyGroup;
  report: ReportData;
  onChange: (patch: Partial<SpeedAccuracyGroup>) => void;
  onGoToCrew: () => void;
}) {
  const selectableCrews = sortCrewsByLevel(report.crews).filter((crew) => crew.name.trim());
  const allCrewNames = selectableCrews.map((c) => c.name);
  const slots = roleSlotsForMode(group.modeLabel);
  const assignments = group.roleAssignments ?? {};

  function updateSlot(role: GroupRole, roleIndex: number, name: string) {
    const cleanBase = sanitizeRoleAssignments(assignments);
    const nextAssignments: SpeedAccuracyGroup['roleAssignments'] = {
      Cashier: [...(cleanBase.Cashier ?? [])],
      Barista: [...(cleanBase.Barista ?? [])],
      Support: [...(cleanBase.Support ?? [])]
    };
    const arr = [...(nextAssignments[role] ?? [])];
    // Fill any earlier slot with '' so Firestore NEVER receives an undefined hole in array
    while (arr.length <= roleIndex) arr.push('');
    arr[roleIndex] = name;
    nextAssignments[role] = arr;
    const sanitized = sanitizeRoleAssignments(nextAssignments);
    const teamMembers = Object.values(sanitized).flat().filter(Boolean).join('\n');
    const ts = getServerNowIso();
    onChange({
      roleAssignments: sanitized,
      teamMembers,
      roleComposition: buildRoleComposition(group.modeLabel, sanitized),
      roleUpdatedAt: ts,
    });
  }

  if (!selectableCrews.length) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '8px 10px', borderRadius: 10, border: '1px solid #fde68a', background: '#fffbeb', fontSize: 12 }}>
        <span style={{ color: '#92400e', fontWeight: 600 }}>Belum ada crew untuk role.</span>
        <button type="button" className="nso-v3-icon-btn compact" onClick={onGoToCrew}>
          <UserPlus size={13} />
          <span>Isi Crew</span>
        </button>
      </div>
    );
  }

  const roleCounter: Partial<Record<GroupRole, number>> = {};
  const roleTotals = slots.reduce<Partial<Record<GroupRole, number>>>((acc, role) => ({ ...acc, [role]: (acc[role] ?? 0) + 1 }), {});
  const crewByNormName = new Map(selectableCrews.map((c) => [c.name.trim().toUpperCase(), c.name]));

  return (
    <div className="nso-v3-role-grid" aria-label="Pilih crew per role">
      {slots.map((role, slotIndex) => {
        const index = roleCounter[role] ?? 0;
        roleCounter[role] = index + 1;
        const rawAssigned = (assignments[role] ?? [])[index] ?? '';
        const matchedCanonical = rawAssigned ? crewByNormName.get(rawAssigned.trim().toUpperCase()) : undefined;
        const assigned = matchedCanonical ?? rawAssigned;
        const needsFallbackOption = Boolean(assigned.trim() && !matchedCanonical);
        const roleTitle = (roleTotals[role] ?? 1) > 1 ? `${role} ${index + 1}` : role;
        const RoleIcon = role === 'Cashier' ? CreditCard : role === 'Barista' ? Coffee : UserCheck;
        return (
          <label key={`${role}-${slotIndex}`} className={`nso-v3-role-pill ${assigned ? '' : 'empty'}`} title={assigned || `Pilih ${roleTitle}`}>
            <span className="nso-v3-role-label">
              <RoleIcon size={11} />
              <span>{roleTitle}</span>
            </span>
            <select
              aria-label={roleTitle}
              value={assigned}
              onChange={(event) => updateSlot(role, index, event.target.value)}
            >
              <option value="">Pilih...</option>
              {needsFallbackOption ? (
                <option value={assigned}>{formatMinimalCrewName(assigned, allCrewNames)}</option>
              ) : null}
              {selectableCrews.map((crew) => (
                <option key={crew.id} value={crew.name}>
                  {formatMinimalCrewName(crew.name, allCrewNames)}
                </option>
              ))}
            </select>
          </label>
        );
      })}
    </div>
  );
}

function groupHasCompleteRoles(group: SpeedAccuracyGroup) {
  const slots = roleSlotsForMode(group.modeLabel);
  const required = slots.reduce<Partial<Record<GroupRole, number>>>((acc, role) => ({ ...acc, [role]: (acc[role] ?? 0) + 1 }), {});
  return (Object.entries(required) as [GroupRole, number][]).every(([role, count]) => (group.roleAssignments?.[role] ?? []).filter(Boolean).length >= count);
}

const BehaviorCrewCard = memo(function BehaviorCrewCard({
  row,
  crewName,
  shortName,
  crewLevel,
  isOpen,
  onToggleOpen,
  onChange
}: {
  row: CrewBehaviorRow;
  crewName: string;
  shortName: string;
  crewLevel?: string;
  isOpen: boolean;
  onToggleOpen: () => void;
  onChange: (patch: Partial<CrewBehaviorRow>) => void;
}) {
  const okCount = BEHAVIOR_METRICS.filter((metric) => row.values[metric] === 'Y').length;
  const allOk = okCount === BEHAVIOR_METRICS.length;
  const hasGapNote = hasMeaningfulText(row.gapLearning) || hasMeaningfulText(row.gapNonLearning);
  const [showGap, setShowGap] = useState(hasGapNote);

  useEffect(() => {
    if (hasGapNote) setShowGap(true);
  }, [hasGapNote]);

  function updateGap(field: 'gapLearning' | 'gapNonLearning', value: string) {
    const nextLearning = field === 'gapLearning' ? value : row.gapLearning;
    const nextNonLearning = field === 'gapNonLearning' ? value : row.gapNonLearning;
    onChange({ [field]: value, correction: behaviorCorrection(nextLearning, nextNonLearning) });
  }

  function appendQuickGap(tag: string) {
    const clean = row.gapNonLearning === '-' ? '' : (row.gapNonLearning || '').trim();
    const parts = clean ? clean.split(',').map((p) => p.trim()).filter(Boolean) : [];
    const exists = parts.some((p) => p.toLowerCase() === tag.toLowerCase());
    const nextParts = exists ? parts.filter((p) => p.toLowerCase() !== tag.toLowerCase()) : [...parts, tag];
    updateGap('gapNonLearning', nextParts.join(', '));
  }

  function setAllMetrics(checkAll: boolean) {
    window.navigator?.vibrate?.(40);
    const nextValues = Object.fromEntries(BEHAVIOR_METRICS.map((m) => [m, checkAll ? 'Y' : 'N'])) as CrewBehaviorRow['values'];
    onChange({ values: nextValues });
  }

  return (
    <div className={`nso-v3-crew-card ${isOpen ? 'is-open' : ''}`}>
      <div className="nso-v3-crew-mini">
        <button type="button" className="nso-v3-crew-trigger" onClick={onToggleOpen} aria-expanded={isOpen} title={crewName}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <b className="nso-v3-crew-name">{shortName}</b>
            <span className="nso-v3-crew-sub">
              {crewLevel ? `${crewLevel} • ` : ''}{okCount}/{BEHAVIOR_METRICS.length} OK
            </span>
          </div>
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          <button
            type="button"
            className={`nso-v3-icon-btn square ${allOk ? 'soft-green' : 'primary'}`}
            style={{ width: 28, height: 28, borderRadius: 8 }}
            title={allOk ? 'Reset behavior' : 'Tandai 11/11 OK'}
            aria-label={allOk ? `Reset behavior ${crewName}` : `Tandai ${crewName} OK semua`}
            onClick={() => setAllMetrics(!allOk)}
          >
            {allOk ? <RotateCcw size={12} /> : <Check size={13} />}
          </button>
          <button
            type="button"
            className="nso-v3-icon-btn square"
            style={{ width: 28, height: 28, borderRadius: 8 }}
            onClick={onToggleOpen}
            title={isOpen ? 'Tutup detail' : 'Buka detail'}
            aria-label={isOpen ? 'Tutup detail' : 'Buka detail'}
          >
            {isOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>
      </div>
      {isOpen ? (
        <div className="nso-v2-accordion-body">
          <div className="nso-v3-metric-grid">
            {BEHAVIOR_METRICS.map((metric) => (
              <MetricToggle
                key={metric}
                label={metric}
                checked={row.values[metric] === 'Y'}
                onChange={(checked) => onChange({ values: { ...row.values, [metric]: checked ? 'Y' : 'N' } })}
              />
            ))}
          </div>
          <div className="nso-v2-gap-details">
            <button
              type="button"
              onClick={() => setShowGap((v) => !v)}
              style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'transparent', border: 0, padding: 0, fontSize: 12, fontWeight: 700, color: '#475569', cursor: 'pointer' }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <MessageSquarePlus size={13} />
                <span>Catatan Gap &amp; Koreksi {hasGapNote ? '• Ada catatan' : '(Opsional)'}</span>
              </span>
              {showGap ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {showGap ? (
              <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
                <div className="nso-v3-quick-tags">
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>Isi cepat:</span>
                  {BEHAVIOR_QUICK_GAPS.map((tag) => {
                    const active = (row.gapNonLearning || '').toLowerCase().includes(tag.toLowerCase());
                    return (
                      <button
                        type="button"
                        key={tag}
                        className="nso-v3-tag-chip"
                        style={active ? { borderColor: '#059669', background: '#ecfdf5', color: '#047857', display: 'inline-flex', alignItems: 'center', gap: 3 } : { display: 'inline-flex', alignItems: 'center', gap: 3 }}
                        onClick={() => appendQuickGap(tag)}
                      >
                        {active ? <Check size={11} /> : <Plus size={11} />}
                        <span>{tag}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-3 compact-fields">
                  <Field label="Gap Learning"><textarea value={row.gapLearning} onChange={(e) => updateGap('gapLearning', e.target.value)} /></Field>
                  <Field label="Gap Non-Learning"><textarea value={row.gapNonLearning} onChange={(e) => updateGap('gapNonLearning', e.target.value)} /></Field>
                  <Field label="Koreksi"><textarea value={row.correction} onChange={(e) => onChange({ correction: e.target.value })} /></Field>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}, (prev, next) =>
  prev.row === next.row &&
  prev.crewName === next.crewName &&
  prev.shortName === next.shortName &&
  prev.crewLevel === next.crewLevel &&
  prev.isOpen === next.isOpen
);

function SpeedSlotCard({
  slotIndex,
  showSlotNumber,
  hidden,
  role,
  row,
  crewId,
  crews,
  onRoleChange,
  onCrewChange,
  onChange,
  onSyncCrewTimer
}: {
  slotIndex: number;
  showSlotNumber: boolean;
  hidden: boolean;
  role: 'cashier' | 'barista';
  row: CrewSpeedRow | null;
  crewId: string;
  crews: ReportData['crews'];
  onRoleChange: (nextRole: 'cashier' | 'barista') => void;
  onCrewChange: (nextCrewId: string) => void;
  onChange: (patch: Partial<CrewSpeedRow>) => void;
  onSyncCrewTimer: (
    metric: 'ksk' | 'iceTea',
    state: { status: SyncedTimerStatus; startedAtMs?: number; accumulatedMs?: number; timeValue?: string }
  ) => void;
}) {
  const crew = crews.find((item) => item.id === crewId);
  const allCrewNames = crews.map((c) => c.name);
  const statusOk = row ? (role === 'cashier' ? isCashierOk(row) : isBaristaOk(row)) : false;
  const suggestPos = row ? calculateSuggestPosition(row) : '';
  const hasGapNote = Boolean(row && (hasMeaningfulText(row.gapLearning) || hasMeaningfulText(row.gapNonLearning)));
  const allCashierOk = Boolean(row && SPEED_CASHIER_METRICS.every((m) => row.values[m] === 'Y'));
  const [showGap, setShowGap] = useState(hasGapNote);

  useEffect(() => {
    setShowGap(hasGapNote);
  }, [crewId]);

  useEffect(() => {
    if (hasGapNote) setShowGap(true);
  }, [hasGapNote]);

  function updateMetric(metric: SpeedMetric, checked: boolean) {
    if (!row) return;
    onChange({ values: { ...row.values, [metric]: checked ? 'Y' : 'N' } });
  }

  function setAllCashierMetrics(checkAll: boolean) {
    if (!row) return;
    window.navigator?.vibrate?.(40);
    const nextValues = { ...row.values };
    SPEED_CASHIER_METRICS.forEach((m) => { nextValues[m] = checkAll ? 'Y' : 'N'; });
    onChange({ values: nextValues });
  }

  function updateGap(field: 'gapLearning' | 'gapNonLearning', value: string) {
    if (!row) return;
    const nextLearning = field === 'gapLearning' ? value : row.gapLearning;
    const nextNonLearning = field === 'gapNonLearning' ? value : row.gapNonLearning;
    onChange({ [field]: value, correction: speedCorrection(nextLearning, nextNonLearning) });
  }

  const cashierOkCount = row ? SPEED_CASHIER_METRICS.filter((m) => row.values[m] === 'Y').length : 0;

  return (
    <div className={`nso-v3-slot-card ${hidden ? 'is-hidden' : ''}`}>
      <div className="nso-v3-slot-top">
        <div className="nso-v3-slot-badges">
          {showSlotNumber ? (
            <span className="nso-v3-slot-num">Slot {slotIndex + 1}</span>
          ) : null}
          <span className={`nso-v3-slot-status ${statusOk ? 'ok' : ''}`}>
            {statusOk ? 'OK' : 'Belum OK'}
          </span>
        </div>
        {suggestPos ? (
          <span className="nso-v3-slot-suggest" title={`Rekomendasi: ${suggestPos}`}>
            {suggestPos}
          </span>
        ) : null}
      </div>

      <div className="nso-v3-seg-tabs cols-2 compact" role="tablist" aria-label={`Role tes Slot ${slotIndex + 1}`}>
        <button
          type="button"
          role="tab"
          aria-selected={role === 'cashier'}
          className={`nso-v3-seg-tab ${role === 'cashier' ? 'active' : ''}`}
          onClick={() => onRoleChange('cashier')}
        >
          <CreditCard size={13} />
          <span>Cashier</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={role === 'barista'}
          className={`nso-v3-seg-tab ${role === 'barista' ? 'active' : ''}`}
          onClick={() => onRoleChange('barista')}
        >
          <Coffee size={13} />
          <span>Barista</span>
        </button>
      </div>

      <select
        className="nso-v3-slot-select"
        aria-label={`Pilih crew Slot ${slotIndex + 1}`}
        value={crewId}
        onChange={(event) => onCrewChange(event.target.value)}
      >
        <option value="">Pilih Crew...</option>
        {crews.map((item) => (
          <option key={item.id} value={item.id}>
            {formatMinimalCrewName(item.name || item.nik, allCrewNames)} ({item.level})
          </option>
        ))}
      </select>

      {!row ? <p className="muted" style={{ margin: 0, fontSize: 12 }}>Pilih crew untuk mulai tes.</p> : null}

      {row && role === 'cashier' ? (
        <div className="nso-v3-slot-body">
          <div className="nso-v3-slot-subbar">
            <span className="nso-v3-slot-subtitle">
              Indikator Cashier ({cashierOkCount}/{SPEED_CASHIER_METRICS.length})
            </span>
            <button
              type="button"
              className={`nso-v3-icon-btn compact ${allCashierOk ? '' : 'primary'}`}
              onClick={() => setAllCashierMetrics(!allCashierOk)}
            >
              {allCashierOk ? <RotateCcw size={12} /> : <CheckCheck size={13} />}
              <span>{allCashierOk ? 'Reset' : 'OK Semua'}</span>
            </button>
          </div>
          <div className="nso-v3-metric-grid">
            {SPEED_CASHIER_METRICS.map((metric) => (
              <MetricToggle
                key={metric}
                label={SPEED_CASHIER_SHORT_LABELS[metric] ?? metric}
                title={metric}
                checked={row.values[metric] === 'Y'}
                onChange={(checked) => updateMetric(metric, checked)}
              />
            ))}
          </div>
        </div>
      ) : null}

      {row && role === 'barista' ? (
        <div className="nso-v3-slot-body">
          <CrewTimerRow
            label="KSK"
            value={row.kskTime}
            standardMs={KSK_STANDARD_MS}
            sopChecked={row.values['KSK Sesuai SOP'] === 'Y'}
            timerStatus={row.kskTimerStatus}
            timerStartedAtMs={row.kskTimerStartedAtMs}
            timerAccumulatedMs={row.kskTimerAccumulatedMs}
            onToggleSop={(checked) => updateMetric('KSK Sesuai SOP', checked)}
            onSave={(value) => onChange({ kskTime: value, kskTimerUpdatedAt: getServerNowIso() })}
            onSyncTimer={(state) => onSyncCrewTimer('ksk', state)}
          />
          <CrewTimerRow
            label="ICE TEA"
            value={row.iceTeaTime}
            standardMs={ICE_TEA_STANDARD_MS}
            sopChecked={row.values['ICE TEA Sesuai SOP'] === 'Y'}
            timerStatus={row.iceTeaTimerStatus}
            timerStartedAtMs={row.iceTeaTimerStartedAtMs}
            timerAccumulatedMs={row.iceTeaTimerAccumulatedMs}
            onToggleSop={(checked) => updateMetric('ICE TEA Sesuai SOP', checked)}
            onSave={(value) => onChange({ iceTeaTime: value, iceTeaTimerUpdatedAt: getServerNowIso() })}
            onSyncTimer={(state) => onSyncCrewTimer('iceTea', state)}
          />
        </div>
      ) : null}

      {row ? (
        <div className="nso-v2-gap-details nso-v3-slot-gap">
          <button
            type="button"
            className="nso-v3-gap-trigger"
            onClick={() => setShowGap((v) => !v)}
          >
            <span className="nso-v3-gap-trigger-label">
              <MessageSquarePlus size={13} />
              <span>Gap — {formatMinimalCrewName(crew?.name, allCrewNames)} {hasGapNote ? '• Ada catatan' : '(Opsional)'}</span>
            </span>
            {showGap ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
          {showGap ? (
            <div className="grid grid-3 compact-fields" style={{ marginTop: 10 }}>
              <Field label="Gap Learning"><textarea value={row.gapLearning} onChange={(e) => updateGap('gapLearning', e.target.value)} /></Field>
              <Field label="Gap Non-Learning"><textarea value={row.gapNonLearning} onChange={(e) => updateGap('gapNonLearning', e.target.value)} /></Field>
              <Field label="Koreksi"><textarea value={row.correction} onChange={(e) => onChange({ correction: e.target.value })} /></Field>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

interface ProgressCheckItem {
  ok: boolean;
  label: string;
  phase: PhaseId;
  crewSub?: CrewSubTab;
  closingSub?: ClosingSubTab;
  photoBucket?: PhotoBucket;
}

function getProgressSummary(report: ReportData) {
  const checks: ProgressCheckItem[] = [
    { ok: Boolean(report.storeName.trim()), label: 'Nama Store', phase: 'info' },
    { ok: Boolean(report.general.storeLeader.trim()), label: 'Store Leader', phase: 'info' },
    { ok: Boolean((report.general.storeCode || '').trim()), label: 'Kode Toko', phase: 'info' },
    { ok: Boolean(report.general.areaManager.trim()), label: 'Area Manager', phase: 'info' },
    { ok: Boolean((report.general.regionalManager || '').trim()), label: 'Regional Manager', phase: 'info' },
    { ok: Boolean(report.general.facilitator.trim()), label: 'Fasilitator 1', phase: 'info' },
    { ok: Boolean((report.general.facilitator2 || '').trim()), label: 'Fasilitator 2', phase: 'info' },
    { ok: Boolean(report.general.coverPhotoUrl), label: 'Foto Cover', phase: 'info' },
    { ok: report.crews.length > 0, label: 'Data Crew', phase: 'crew', crewSub: 'list' },
    { ok: report.crews.length > 0 && report.crews.every((crew) => crew.name && crew.nik), label: 'Nama & NIK Crew', phase: 'crew', crewSub: 'list' },
    { ok: report.crews.length > 0 && report.crews.every((crew) => crew.photoUrl || crew.groomingPhotoUrl), label: 'Foto Crew', phase: 'crew', crewSub: 'list' },
    { ok: report.behaviorRows.some((row) => BEHAVIOR_METRICS.some((metric) => row.values[metric] === 'Y')), label: 'Behavior Crew', phase: 'crew', crewSub: 'behavior' },
    { ok: report.speedRows.some((row) => row.kskTime || row.iceTeaTime), label: 'Timer KSK / ICE TEA', phase: 'speed' },
    { ok: report.speedGroups.length > 0 && report.speedGroups.every((group) => group.teamMembers.trim()), label: 'Role Kelompok', phase: 'team' },
    { ok: report.speedGroups.some((group) => group.transactions.some((trx) => trx.actualTime)), label: 'Timer Customer', phase: 'team' },
    { ok: report.documentationPhotos.length > 0, label: 'Foto Dokumentasi', phase: 'closing', closingSub: 'photos', photoBucket: 'doc' },
    { ok: report.layoutCounterPhotos.length > 0, label: 'Foto Layout Counter', phase: 'closing', closingSub: 'photos', photoBucket: 'layout' },
    { ok: report.planogramPhotos.length > 0, label: 'Foto Planogram', phase: 'closing', closingSub: 'photos', photoBucket: 'planogram' }
  ];
  const completed = checks.filter((item) => item.ok).length;
  const percent = Math.round((completed / checks.length) * 100);
  return { percent, completed, total: checks.length, checks };
}

export default function FacilitatorEditor() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const id = params.id;

  const [report, setReport] = useState<ReportData | null>(null);
  const [status, setStatus] = useState('Memuat data...');
  const [syncStatus, setSyncStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  // 5-Phase & Sub-Tab navigation state (with directional slide + scroll-aware topbar)
  const [activePhase, setActivePhase] = useState<PhaseId>('info');
  const [phaseDir, setPhaseDir] = useState<'forward' | 'back'>('forward');
  const [topbarScrolled, setTopbarScrolled] = useState(false);
  const [crewSubTab, setCrewSubTab] = useState<CrewSubTab>('list');
  const [closingSubTab, setClosingSubTab] = useState<ClosingSubTab>('photos');
  const [photoBucket, setPhotoBucket] = useState<PhotoBucket>('doc');

  function selectPhase(nextPhase: PhaseId) {
    if (nextPhase === activePhase) return;
    const prevIdx = PHASE_ORDER.indexOf(activePhase);
    const nextIdx = PHASE_ORDER.indexOf(nextPhase);
    setPhaseDir(nextIdx >= prevIdx ? 'forward' : 'back');
    setActivePhase(nextPhase);
    triggerHaptic('light');
  }

  function smoothScrollToDomId(domId: string) {
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        const el = document.getElementById(domId);
        el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    });
  }

  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 8;
      setTopbarScrolled((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Clean UI toggles (default 2-Slot mode on Crew / Tes)
  const [infoCompact, setInfoCompact] = useState(false);
  const [parallelSlots, setParallelSlots] = useState(true);
  const [openSummaryIds, setOpenSummaryIds] = useState<Record<string, boolean>>({});
  const [openTrxIdByGroup, setOpenTrxIdByGroup] = useState<Record<string, string>>({});

  // Modals & quick pickers
  const [qrModal, setQrModal] = useState<QrModalState | null>(null);
  const [showQrHub, setShowQrHub] = useState(false);
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [storeSearchQuery, setStoreSearchQuery] = useState('');
  const [leftoverSearchQuery, setLeftoverSearchQuery] = useState('');
  const [leftoverCategoryFilter, setLeftoverCategoryFilter] = useState<'ALL' | ProductCategory>('ALL');
  const [leftoverNotice, setLeftoverNotice] = useState('');
  const [editingLeftoverId, setEditingLeftoverId] = useState<string | null>(null);
  const [editingTrxProductId, setEditingTrxProductId] = useState<string | null>(null);

  // Team, Crew & Speed state
  const [editingCrewId, setEditingCrewId] = useState<string | null>(null);
  const [openBehaviorIds, setOpenBehaviorIds] = useState<Record<string, boolean>>({});
  const [openGroupId, setOpenGroupId] = useState('');
  const [showQuickTeamProducts, setShowQuickTeamProducts] = useState(false);
  const [busyLabel, setBusyLabel] = useState('');
  const [speedTestRoles, setSpeedTestRoles] = useState<('cashier' | 'barista')[]>(['cashier', 'barista']);
  const [speedTestCrewIds, setSpeedTestCrewIds] = useState<string[]>(['', '']);

  // URLs & PIN
  const [audienceUrl, setAudienceUrl] = useState('');
  const [timerUrl, setTimerUrl] = useState('');
  const [checklistUrl, setChecklistUrl] = useState('');
  const [leftoverUrl, setLeftoverUrl] = useState('');
  const [pendingReport, setPendingReport] = useState<ReportData | null>(null);
  const [pinError, setPinError] = useState('');

  // Autosave & realtime guards (100% preserved)
  const skipAutosaveRef = useRef(false);
  const lastSnapshotRef = useRef('');
  const dirtyUntilRef = useRef(0);
  const latestReportRef = useRef<ReportData | null>(null);
  const hasPendingAutosaveRef = useRef(false);
  const saveSeqRef = useRef(0);
  const initCompactDoneRef = useRef(false);
  latestReportRef.current = report;

  // Field resilience & multi-facilitator live presence (isolated subcollection; zero interference with autosave)
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [peerEditors, setPeerEditors] = useState<ActiveNsoEditor[]>([]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!editingCrewId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (
        document.querySelector(
          '[role="alertdialog"], .nso-v3-lightbox, .crop-modal-backdrop, .photo-editor-modal, .fmcu-photo-edit-modal'
        )
      ) {
        return;
      }
      setEditingCrewId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingCrewId]);

  const presenceStoreId = report?.id || '';
  const presenceEditorName =
    getLoggedInFacilitatorName() || report?.general?.facilitator || 'Fasilitator';

  useEffect(() => {
    if (!presenceStoreId || !convex) {
      setPeerEditors([]);
      return;
    }
    return subscribeNsoStorePresence(presenceStoreId, presenceEditorName, setPeerEditors);
  }, [presenceStoreId, presenceEditorName]);

  const [docCapacity, setDocCapacity] = useState<{ bytes: number; percent: number }>({ bytes: 0, percent: 0 });
  useEffect(() => {
    if (!report) {
      setDocCapacity({ bytes: 0, percent: 0 });
      return;
    }
    const timer = window.setTimeout(() => {
      const latest = latestReportRef.current;
      if (!latest) return;
      const next = estimateNsoReportBytes(latest);
      setDocCapacity((prev) =>
        prev.percent === next.percent && Math.abs(prev.bytes - next.bytes) < 4096 ? prev : next
      );
    }, 900);
    return () => window.clearTimeout(timer);
  }, [
    report?.id,
    report?.crews.length,
    report?.speedGroups.length,
    report?.timers.length,
    report?.readinessChecklist?.length,
    report?.leftoverProducts?.length,
    report?.documentationPhotos.length,
    report?.layoutCounterPhotos.length,
    report?.planogramPhotos.length,
  ]);

  const masterStores = useMemo(() => {
    try { return getMasterStores(); } catch { return [] as MasterStore[]; }
  }, []);

  const filteredMasterStores = useMemo(() => {
    const q = storeSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return masterStores
      .filter((s) =>
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        (s.city || '').toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [masterStores, storeSearchQuery]);

  function hydrateReport(raw: ReportData, fromRealtime: boolean) {
    const synced = syncCrewDependentRows(raw);
    const loggedName = !fromRealtime ? getLoggedInFacilitatorName() : '';
    const shouldAutofillFac = Boolean(loggedName && !synced.general.facilitator.trim());
    const finalReport = shouldAutofillFac
      ? { ...synced, generalUpdatedAt: getServerNowIso(), general: { ...synced.general, facilitator: loggedName } }
      : synced;

    if (!initCompactDoneRef.current) {
      initCompactDoneRef.current = true;
      const coreFilled = Boolean(
        finalReport.storeName.trim() &&
        finalReport.general.storeCode?.trim() &&
        finalReport.general.storeLeader.trim() &&
        finalReport.general.areaManager.trim() &&
        finalReport.general.facilitator.trim()
      );
      setInfoCompact(coreFilled);
    }

    skipAutosaveRef.current = !shouldAutofillFac;
    lastSnapshotRef.current = reportContentSignature(synced);
    setReport(finalReport);
    setPendingReport(null);
    setStatus(fromRealtime ? 'Realtime update' : 'Tersimpan');
  }

  async function load(fromRealtime = false) {
    if (fromRealtime && Date.now() < dirtyUntilRef.current) return;
    let remote: ReportData | null = null;
    try { remote = await loadRemoteReport(id); } catch { /* fallback */ }
    const local = getReport(id);
    let loaded: ReportData | null = null;
    if (remote && local) {
      // Cloud truth first; per-section & per-row timestamps automatically preserve any newer local offline edits
      loaded = mergeRemoteAudienceData(remote, local);
    } else {
      loaded = remote ?? local;
    }
    if (loaded) {
      const synced = syncCrewDependentRows(loaded);
      if (!fromRealtime && !hasSessionPinAccess(synced.id)) {
        setReport(null);
        setPendingReport(synced);
        setPinError('');
        setStatus('Masukkan PIN untuk membuka store.');
        return;
      }
      hydrateReport(synced, fromRealtime);
    } else {
      setStatus('Data NSO tidak ditemukan.');
    }
  }

  useEffect(() => {
    initCompactDoneRef.current = false;
    void load();
  }, [id]);

  // Full backward-compatibility for all legacy ?section= links & new ?phase= links
  useEffect(() => {
    const section = searchParams.get('section');
    const phase = searchParams.get('phase') as PhaseId | null;
    if (phase && PHASE_ORDER.includes(phase)) {
      setActivePhase(phase);
      return;
    }
    if (!section) return;
    if (section === 'general') setActivePhase('info');
    else if (section === 'crew') { setActivePhase('crew'); setCrewSubTab('list'); }
    else if (section === 'behavior') { setActivePhase('crew'); setCrewSubTab('behavior'); }
    else if (section === 'crew-speed') setActivePhase('speed');
    else if (section === 'team-speed') setActivePhase('team');
    else if (section === 'summary') { setActivePhase('closing'); setClosingSubTab('summary'); }
    else if (section === 'leftover') { setActivePhase('closing'); setClosingSubTab('leftover'); }
    else if (section === 'documentation') { setActivePhase('closing'); setClosingSubTab('photos'); setPhotoBucket('doc'); }
    else if (section === 'layout') { setActivePhase('closing'); setClosingSubTab('photos'); setPhotoBucket('layout'); }
    else if (section === 'planogram') { setActivePhase('closing'); setClosingSubTab('photos'); setPhotoBucket('planogram'); }
  }, [searchParams]);

  useEffect(() => {
    if (!report) return;
    setAudienceUrl(`${window.location.origin}/audience/${report.audienceToken}`);
    setTimerUrl(`${window.location.origin}/timer/${report.audienceToken}`);
    setChecklistUrl(`${window.location.origin}/checklist/${report.audienceToken}`);
    setLeftoverUrl(`${window.location.origin}/leftover/${report.audienceToken}`);
  }, [report?.audienceToken]);

  // Keep client clock calibrated with server so live timers & multi-device timestamps stay synced
  useEffect(() => {
    void syncServerClock();
    const onFocusOrOnline = () => {
      void syncServerClock();
    };
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);
    return () => {
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
    };
  }, []);

  // Flush unsaved debounced edits when leaving page
  useEffect(() => {
    const flushPending = () => {
      if (!hasPendingAutosaveRef.current || !latestReportRef.current) return;
      hasPendingAutosaveRef.current = false;
      const synced = syncCrewDependentRows({
        ...latestReportRef.current,
        updatedAt: getServerNowIso()
      });
      try { saveReport(synced); } catch { /* ignore */ }
      if (convex) {
        void upsertRemoteReport(synced).catch(() => {});
      }
      lastSnapshotRef.current = reportContentSignature(synced);
    };
    window.addEventListener('beforeunload', flushPending);
    window.addEventListener('pagehide', flushPending);
    return () => {
      window.removeEventListener('beforeunload', flushPending);
      window.removeEventListener('pagehide', flushPending);
      flushPending();
    };
  }, []);

  // Debounced autosave (local first + Firebase Firestore, reflecting concurrent remote merges back into UI)
  useEffect(() => {
    if (!report) return;
    const snapshot = reportContentSignature(report);
    if (skipAutosaveRef.current) {
      skipAutosaveRef.current = false;
      lastSnapshotRef.current = snapshot;
      hasPendingAutosaveRef.current = false;
      return;
    }
    if (snapshot === lastSnapshotRef.current) return;

    dirtyUntilRef.current = Date.now() + 2600;
    hasPendingAutosaveRef.current = true;

    const timeout = window.setTimeout(async () => {
      hasPendingAutosaveRef.current = false;
      setSyncStatus('saving');
      const synced = syncCrewDependentRows({ ...report, updatedAt: getServerNowIso() });
      try {
        saveReport(synced);
      } catch (localErr) {
        console.warn('Gagal simpan lokal:', localErr);
      }

      let committed: ReportData = synced;
      try {
        if (convex) {
          try {
            const saved = await upsertRemoteReport(synced);
            if (saved) committed = saved;
            setStatus('Tersimpan');
            setSyncStatus('saved');
          } catch (e: any) {
            console.error('Firebase save error:', e);
            const msg = e.message || String(e);
            if (msg.includes('maximum size') || msg.includes('exceeds')) {
              triggerHaptic('warning');
              showToast('Kapasitas dokumen mendekati batas 1 MB. Hapus sebagian foto lama agar sinkron.', 'error', 5500);
            }
            setStatus('Tersimpan lokal (cloud error)');
            setSyncStatus('error');
          }
        } else {
          setStatus('Tersimpan lokal');
          setSyncStatus('saved');
        }
      } catch {
        setStatus('Gagal simpan');
        setSyncStatus('error');
      }

      const committedSig = reportContentSignature(committed);
      lastSnapshotRef.current = committedSig;
      // If transaction merged concurrent remote updates (e.g. customer timer / co-facilitator edit), reflect immediately
      if (committedSig !== snapshot && !hasPendingAutosaveRef.current) {
        skipAutosaveRef.current = true;
        setReport(committed);
      }
      const saveDone = Date.now();
      if (dirtyUntilRef.current < saveDone + 900) {
        dirtyUntilRef.current = saveDone + 900;
      }
    }, 750);
    return () => window.clearTimeout(timeout);
  }, [report]);

  // Realtime Firestore subscription: conflict-free per-section & per-row timestamp merge across all devices
  useEffect(() => {
    const isActivelyTypingText = () => {
      if (typeof document === 'undefined' || !document.activeElement) return false;
      const el = document.activeElement as HTMLElement;
      if (el.tagName === 'TEXTAREA') return true;
      if (el.tagName === 'INPUT') {
        const inputType = ((el as HTMLInputElement).type || 'text').toLowerCase();
        return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color'].includes(inputType);
      }
      return false;
    };

    const unsub = subscribeReport(id, (newData) => {
      const synced = syncCrewDependentRows(newData);
      const hasLocalDraft =
        hasPendingAutosaveRef.current ||
        Date.now() < dirtyUntilRef.current ||
        isActivelyTypingText();

      let didUpdate = false;
      setReport((current) => {
        if (!current) return current;
        // Timestamp-aware merge preserves newer timers/toggles/edits from remote EVEN while typing locally
        const merged = hasLocalDraft
          ? mergeRemoteAudienceData(current, synced)
          : mergeRemoteAudienceData(synced, current);
        const mergedSig = reportContentSignature(merged);
        if (mergedSig === reportContentSignature(current)) {
          return current;
        }
        didUpdate = true;
        if (!hasPendingAutosaveRef.current) {
          skipAutosaveRef.current = true;
          lastSnapshotRef.current = mergedSig;
        }
        try { saveReport(merged); } catch { /* ignore */ }
        return merged;
      });
      if (didUpdate) {
        setStatus('Realtime update');
        setSyncStatus('saved');
      }
    });
    return unsub;
  }, [id]);

  // Lightweight 500ms live clock ticker for viewing Customer Timers running live across devices
  const [liveSimNowMs, setLiveSimNowMs] = useState(() => getServerNowMs());
  const hasAnyLiveCustomerTimer = useMemo(
    () =>
      Boolean(
        report?.speedGroups.some((g) =>
          g.transactions.some((trx) => !trx.actualTime && trx.timerStatus === 'running' && typeof trx.timerStartedAtMs === 'number')
        )
      ),
    [report?.speedGroups]
  );

  useEffect(() => {
    if (!hasAnyLiveCustomerTimer) return;
    setLiveSimNowMs(getServerNowMs());
    const interval = window.setInterval(() => {
      setLiveSimNowMs(getServerNowMs());
    }, 500);
    return () => window.clearInterval(interval);
  }, [hasAnyLiveCustomerTimer]);

  // Live Master Product Data synced from Google Spreadsheet + any custom-uploaded store items
  const liveMaster = useLiveProductMaster();
  const productMaster = useMemo(
    () => mergeProductMasters(liveMaster.items, report?.productMaster),
    [liveMaster.items, report?.productMaster]
  );

  const leftoverSearchResults = useMemo(() => {
    const q = leftoverSearchQuery.trim().toLowerCase();
    const byCat = leftoverCategoryFilter === 'ALL'
      ? productMaster
      : productMaster.filter((item) => item.category === leftoverCategoryFilter);
    if (!q) return byCat.slice(0, 15);
    const matched = byCat.filter((item) =>
      item.name.toLowerCase().includes(q) ||
      (item.article || '').toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
    matched.sort((a, b) => {
      const aStarts = a.name.toLowerCase().startsWith(q) || (a.article || '').toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.name.toLowerCase().startsWith(q) || (b.article || '').toLowerCase().startsWith(q) ? 0 : 1;
      return aStarts - bStarts || a.name.localeCompare(b.name);
    });
    return matched.slice(0, 20);
  }, [productMaster, leftoverSearchQuery, leftoverCategoryFilter]);

  const crewById = useMemo(() => new Map(report?.crews.map((crew) => [crew.id, crew]) ?? []), [report?.crews]);
  const speedRowByCrewId = useMemo(() => new Map(report?.speedRows.map((row) => [row.crewId, row]) ?? []), [report?.speedRows]);
  const activeGroup = useMemo(() => report?.speedGroups.find((group) => group.timerEnabled) ?? null, [report]);
  const sortedCrews = useMemo(() => (report ? sortCrewsByLevel(report.crews) : []), [report?.crews]);
  const orderedBehaviorRows = useMemo(
    () => sortedCrews.map((crew) => report?.behaviorRows.find((row) => row.crewId === crew.id)).filter(Boolean) as CrewBehaviorRow[],
    [report?.behaviorRows, sortedCrews]
  );
  const progress = useMemo(() => (report ? getProgressSummary(report) : null), [report]);

  useEffect(() => {
    if (!sortedCrews.length) {
      setSpeedTestCrewIds(['', '']);
      return;
    }
    setSpeedTestCrewIds((current) => {
      const next = ['', ''];
      const used = new Set<string>();
      [0, 1].forEach((index) => {
        const currentId = current[index] ?? '';
        const currentValid = currentId && sortedCrews.some((crew) => crew.id === currentId) && !used.has(currentId);
        if (currentValid) {
          next[index] = currentId;
          used.add(currentId);
          return;
        }
        const fallback = sortedCrews.find((crew) => !used.has(crew.id));
        if (fallback) {
          next[index] = fallback.id;
          used.add(fallback.id);
        }
      });
      return next;
    });
  }, [sortedCrews]);

  const speedSlotRows = useMemo(
    () => speedTestCrewIds.map((crewId) => report?.speedRows.find((row) => row.crewId === crewId) ?? null),
    [report?.speedRows, speedTestCrewIds]
  );

  function patch(next: (current: ReportData) => ReportData) {
    dirtyUntilRef.current = Date.now() + 2000;
    setReport((current) => (current ? syncCrewDependentRows(next(current)) : current));
  }

  function applyMasterStore(store: MasterStore) {
    const ts = getServerNowIso();
    patch((r) => ({
      ...r,
      storeName: store.name.toUpperCase(),
      storeKey: store.code.toUpperCase() || normalizeStoreName(store.name),
      generalUpdatedAt: ts,
      general: {
        ...r.general,
        storeCode: store.code.toUpperCase(),
        storeLeader: (store.storeHead || r.general.storeLeader || '').toUpperCase(),
        areaManager: (store.areaManager || r.general.areaManager || '').toUpperCase(),
        regionalManager: (store.regionalManager || r.general.regionalManager || '').toUpperCase(),
        storeType: (store.type || r.general.storeType || 'CVS').toUpperCase()
      }
    }));
    setStoreSearchQuery('');
  }

  function updateBehavior(crewId: string, nextRow: Partial<CrewBehaviorRow>) {
    const ts = getServerNowIso();
    patch((r) => ({ ...r, behaviorRows: updateArrayItem(r.behaviorRows, crewId, { ...nextRow, updatedAt: ts }) }));
  }

  async function setAllCrewsBehaviorOk(checkAll: boolean) {
    if (!checkAll) {
      const ok = await confirmDialog({
        title: 'Reset Behavior Crew',
        message: 'Reset checklist behavior semua crew menjadi belum dicentang?',
        confirmLabel: 'Reset',
        tone: 'danger',
      });
      if (!ok) return;
    }
    window.navigator?.vibrate?.(40);
    const ts = getServerNowIso();
    const fullValues = Object.fromEntries(BEHAVIOR_METRICS.map((m) => [m, checkAll ? 'Y' : 'N'])) as CrewBehaviorRow['values'];
    patch((r) => ({
      ...r,
      behaviorRows: r.behaviorRows.map((row) => ({ ...row, values: { ...fullValues }, updatedAt: ts }))
    }));
  }

  function updateSpeed(crewId: string, nextRow: Partial<CrewSpeedRow>) {
    const ts = getServerNowIso();
    patch((r) => ({ ...r, speedRows: updateArrayItem(r.speedRows, crewId, { ...nextRow, updatedAt: ts }) }));
  }

  function handleSyncCrewTimer(
    crewId: string,
    metric: 'ksk' | 'iceTea',
    state: { status: SyncedTimerStatus; startedAtMs?: number; accumulatedMs?: number; timeValue?: string }
  ) {
    const ts = getServerNowIso();
    const rowPatch: Partial<CrewSpeedRow> =
      metric === 'ksk'
        ? {
            ...(state.timeValue !== undefined ? { kskTime: state.timeValue } : {}),
            kskTimerStatus: state.status,
            kskTimerStartedAtMs: state.status === 'running' ? state.startedAtMs : undefined,
            kskTimerAccumulatedMs: state.status === 'idle' ? undefined : Math.max(0, Math.round(state.accumulatedMs || 0)),
            kskTimerUpdatedAt: ts,
          }
        : {
            ...(state.timeValue !== undefined ? { iceTeaTime: state.timeValue } : {}),
            iceTeaTimerStatus: state.status,
            iceTeaTimerStartedAtMs: state.status === 'running' ? state.startedAtMs : undefined,
            iceTeaTimerAccumulatedMs: state.status === 'idle' ? undefined : Math.max(0, Math.round(state.accumulatedMs || 0)),
            iceTeaTimerUpdatedAt: ts,
          };

    dirtyUntilRef.current = Date.now() + 1800;
    setReport((current) => {
      if (!current) return current;
      const next = syncCrewDependentRows({
        ...current,
        speedRows: updateArrayItem(current.speedRows, crewId, rowPatch),
      });
      if (convex && !hasPendingAutosaveRef.current) {
        skipAutosaveRef.current = true;
        lastSnapshotRef.current = reportContentSignature(next);
      }
      try { saveReport(next); } catch { /* ignore */ }
      return next;
    });

    if (convex && report?.id) {
      void syncFacilitatorCrewTimer(report.id, crewId, metric, state)
        .then((saved) => {
          if (!saved) return;
          setStatus('Tersimpan');
          setSyncStatus('saved');
        })
        .catch(() => {});
    }
  }

  // Silent smart role auto-swap (zero alerts, zero locked options)
  function setSpeedSlotRole(slotIndex: number, role: 'cashier' | 'barista') {
    const otherIndex = slotIndex === 0 ? 1 : 0;
    const sameCrew = Boolean(speedTestCrewIds[slotIndex] && speedTestCrewIds[slotIndex] === speedTestCrewIds[otherIndex]);
    setSpeedTestRoles((current) => {
      const next = [...current] as ('cashier' | 'barista')[];
      next[slotIndex] = role;
      if (parallelSlots && sameCrew && next[otherIndex] === role) {
        next[otherIndex] = role === 'cashier' ? 'barista' : 'cashier';
      }
      return next;
    });
  }

  function setSpeedSlotCrew(slotIndex: number, crewId: string) {
    const otherIndex = slotIndex === 0 ? 1 : 0;
    const sameCrew = Boolean(crewId && crewId === speedTestCrewIds[otherIndex]);
    if (parallelSlots && sameCrew && speedTestRoles[slotIndex] === speedTestRoles[otherIndex]) {
      const oppositeRole: 'cashier' | 'barista' = speedTestRoles[otherIndex] === 'cashier' ? 'barista' : 'cashier';
      setSpeedTestRoles((current) => current.map((v, i) => (i === slotIndex ? oppositeRole : v)));
    }
    setSpeedTestCrewIds((current) => current.map((v, i) => (i === slotIndex ? crewId : v)));
  }

  function loadCrewFromRoster(crewId: string) {
    const row = speedRowByCrewId.get(crewId);
    const cashierDone = row ? isCashierOk(row) : false;
    const targetRole: 'cashier' | 'barista' = !cashierDone ? 'cashier' : 'barista';
    const targetSlot = parallelSlots ? (!cashierDone ? 0 : 1) : 0;
    const otherSlot = targetSlot === 0 ? 1 : 0;

    setSpeedTestRoles((prev) => {
      const next = [...prev] as ('cashier' | 'barista')[];
      next[targetSlot] = targetRole;
      if (parallelSlots && speedTestCrewIds[otherSlot] === crewId && next[otherSlot] === targetRole) {
        next[otherSlot] = targetRole === 'cashier' ? 'barista' : 'cashier';
      }
      return next;
    });
    setSpeedTestCrewIds((prev) => prev.map((idVal, idx) => (idx === targetSlot ? crewId : idVal)));
  }

  function addSpeedGroup() {
    const nextGroup = makeSpeedGroup((report?.speedGroups.length ?? 0) + 1);
    patch((r) => ({ ...r, speedGroups: [...r.speedGroups, nextGroup] }));
    setOpenGroupId(nextGroup.id);
    if (nextGroup.transactions[0]) {
      setOpenTrxIdByGroup((prev) => ({ ...prev, [nextGroup.id]: nextGroup.transactions[0].id }));
    }
    triggerHaptic('light');
    showToast(`${nextGroup.title} ditambahkan`, 'success', 1800);
    smoothScrollToDomId(`nso-group-${nextGroup.id}`);
  }

  async function deleteSpeedGroup(group: SpeedAccuracyGroup) {
    const ok = await confirmDialog({
      title: `Hapus ${group.title}`,
      message: `Hapus ${group.title} beserta seluruh transaksi dan data timer di dalamnya?`,
      confirmLabel: 'Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    const remainingGroups = report?.speedGroups.filter((item) => item.id !== group.id) ?? [];
    const nextOpenGroupId = remainingGroups.some((item) => item.id === openGroupId)
      ? openGroupId
      : remainingGroups.find((item) => item.timerEnabled)?.id ?? remainingGroups[0]?.id ?? '';
    const ts = getServerNowIso();

    patch((r) => {
      const speedGroups = r.speedGroups.filter((item) => item.id !== group.id);
      const hasActiveGroup = speedGroups.some((item) => item.id === r.activeSpeedGroupId);
      return {
        ...r,
        activeSpeedGroupId: hasActiveGroup ? r.activeSpeedGroupId : '',
        timerSessionActive: speedGroups.some((item) => item.timerEnabled),
        timerSessionUpdatedAt: ts,
        timers: (r.timers ?? []).filter((t) => t.groupId !== group.id),
        deletedSpeedGroupIds: Array.from(new Set([...(r.deletedSpeedGroupIds ?? []), group.id])),
        speedGroups
      };
    });
    setOpenGroupId(nextOpenGroupId);
    showToast(`${group.title} dihapus`, 'info', 2200);
  }

  function addTransactionToGroup(groupId: string) {
    const targetGroup = report?.speedGroups.find((g) => g.id === groupId);
    const nextNum = targetGroup
      ? Math.max(
          0,
          ...targetGroup.transactions.map((t, i) => {
            const n = Number(t.label);
            return Number.isFinite(n) && n > 0 ? n : i + 1;
          })
        ) + 1
      : 1;
    const created = makeTransaction(nextNum, { updatedAt: getServerNowIso() }, productMaster);
    patch((r) => ({
      ...r,
      speedGroups: r.speedGroups.map((group) =>
        group.id === groupId ? { ...group, transactions: [...group.transactions, created] } : group
      )
    }));
    setOpenTrxIdByGroup((prev) => ({ ...prev, [groupId]: created.id }));
    triggerHaptic('light');
    smoothScrollToDomId(`nso-trx-${created.id}`);
  }

  function updateGroup(groupId: string, nextGroup: Partial<SpeedAccuracyGroup>) {
    const ts = getServerNowIso();
    patch((r) => ({ ...r, speedGroups: r.speedGroups.map((g) => (g.id === groupId ? { ...g, ...nextGroup, updatedAt: ts } : g)) }));
  }

  function handleResetTransaction(groupId: string, trxId: string) {
    const ts = getServerNowIso();
    dirtyUntilRef.current = Date.now() + 1800;
    setReport((current) => {
      if (!current) return current;
      const next = syncCrewDependentRows({
        ...current,
        timers: (current.timers ?? []).filter((timer) => timer.transactionId !== trxId),
        speedGroups: current.speedGroups.map((g) => {
          if (g.id !== groupId) return g;
          return {
            ...g,
            transactions: g.transactions.map((trx) => {
              if (trx.id !== trxId) return trx;
              return {
                ...trx,
                actualTime: '',
                capturedAt: undefined,
                capturedByDeviceId: undefined,
                lockedByDeviceId: undefined,
                lockedAt: undefined,
                timerStatus: 'idle',
                timerStartedAtMs: undefined,
                timerAccumulatedMs: undefined,
                timerUpdatedAt: ts,
                actualTimeClearedAt: ts,
              };
            }),
          };
        }),
      });
      if (convex && !hasPendingAutosaveRef.current) {
        skipAutosaveRef.current = true;
        lastSnapshotRef.current = reportContentSignature(next);
      }
      try { saveReport(next); } catch { /* ignore */ }
      return next;
    });

    if (convex && report?.id) {
      setSyncStatus('saving');
      void resetFacilitatorTransaction(report.id, groupId, trxId)
        .then(() => {
          setStatus('Transaksi direset');
          setSyncStatus('saved');
        })
        .catch(() => {
          setSyncStatus('error');
        });
    }
  }

  function updateTransaction(groupOrId: SpeedAccuracyGroup | string, trxId: string, nextTransaction: Partial<SpeedAccuracyGroup['transactions'][number]>) {
    const groupId = typeof groupOrId === 'string' ? groupOrId : groupOrId.id;
    const hasActualTimeUpdate = Object.prototype.hasOwnProperty.call(nextTransaction, 'actualTime');
    const hasKeteranganUpdate = Object.prototype.hasOwnProperty.call(nextTransaction, 'keterangan');
    const cleanedActual = hasActualTimeUpdate ? String(nextTransaction.actualTime ?? '').trim() : '';
    const ts = getServerNowIso();
    const clearedNow = hasActualTimeUpdate && !cleanedActual ? ts : undefined;

    if (clearedNow) {
      handleResetTransaction(groupId, trxId);
      return;
    }

    patch((r) => ({
      ...r,
      speedGroups: r.speedGroups.map((g) => {
        if (g.id !== groupId) return g;
        return {
          ...g,
          transactions: g.transactions.map((trx) => {
            if (trx.id !== trxId) return trx;
            if (!hasActualTimeUpdate) {
              return {
                ...trx,
                ...nextTransaction,
                ...(hasKeteranganUpdate ? { noteUpdatedAt: ts } : {}),
                updatedAt: ts,
              };
            }
            return {
              ...trx,
              ...nextTransaction,
              timerStatus: 'idle',
              timerStartedAtMs: undefined,
              timerAccumulatedMs: undefined,
              timerUpdatedAt: ts,
              capturedAt: ts,
              actualTimeClearedAt: undefined,
              updatedAt: ts,
            };
          })
        };
      })
    }));
  }

  function setGroupTimer(groupId: string, enabled: boolean) {
    const latest = latestReportRef.current ?? report;
    const group = latest?.speedGroups.find((item) => item.id === groupId);
    if (enabled && group && !groupHasCompleteRoles(group)) return;
    const ts = getServerNowIso();
    dirtyUntilRef.current = Date.now() + 1800;

    const roleSnapshot = group
      ? {
          modeLabel: group.modeLabel,
          roleAssignments: sanitizeRoleAssignments(group.roleAssignments),
          roleComposition: group.roleComposition,
          teamMembers: group.teamMembers,
          roleUpdatedAt: group.roleUpdatedAt || ts,
        }
      : undefined;

    setReport((current) => {
      if (!current) return current;
      const next = syncCrewDependentRows({
        ...current,
        activeSpeedGroupId: enabled ? groupId : '',
        timerSessionActive: enabled,
        timerSessionUpdatedAt: ts,
        speedGroups: current.speedGroups.map((g) => ({
          ...g,
          timerEnabled: enabled && g.id === groupId,
          timerStateUpdatedAt: ts,
        }))
      });
      if (convex && !hasPendingAutosaveRef.current) {
        skipAutosaveRef.current = true;
        lastSnapshotRef.current = reportContentSignature(next);
      }
      try { saveReport(next); } catch { /* ignore */ }
      return next;
    });

    if (convex && latest?.id) {
      setSyncStatus('saving');
      void setFacilitatorGroupTimer(latest.id, groupId, enabled, roleSnapshot)
        .then(() => {
          setStatus(enabled ? 'Timer Live aktif' : 'Timer dihentikan');
          setSyncStatus('saved');
        })
        .catch(() => {
          setSyncStatus('error');
        });
    }
  }

  function togglePublicLink(field: 'readinessChecklistEnabled' | 'leftoverInputEnabled') {
    if (!report) return;
    const nextVal = !report[field];
    const ts = getServerNowIso();
    dirtyUntilRef.current = Date.now() + 1800;

    setReport((current) => {
      if (!current) return current;
      const next = syncCrewDependentRows({
        ...current,
        [field]: nextVal,
        ...(field === 'readinessChecklistEnabled'
          ? { readinessEnabledUpdatedAt: ts }
          : { leftoverEnabledUpdatedAt: ts }),
      });
      if (convex && !hasPendingAutosaveRef.current) {
        skipAutosaveRef.current = true;
        lastSnapshotRef.current = reportContentSignature(next);
      }
      try { saveReport(next); } catch { /* ignore */ }
      return next;
    });

    if (convex && report.id) {
      setSyncStatus('saving');
      void toggleFacilitatorPublicLink(report.id, field, nextVal)
        .then(() => {
          setStatus('Tersimpan');
          setSyncStatus('saved');
        })
        .catch(() => {
          setSyncStatus('error');
        });
    }
  }

  function updateProduct(group: SpeedAccuracyGroup, trxId: string, productId: string, nextProduct: Partial<ProductLine>) {
    const transaction = group.transactions.find((trx) => trx.id === trxId);
    if (!transaction) return;
    updateTransaction(group, trxId, {
      products: transaction.products.map((product) => (product.id === productId ? { ...product, ...nextProduct } : product))
    });
  }

  function addProduct(group: SpeedAccuracyGroup, trxId: string) {
    const transaction = group.transactions.find((trx) => trx.id === trxId);
    const first = productMaster[0];
    if (!transaction || !first) return;
    const newId = uid('prd');
    updateTransaction(group, trxId, {
      products: [...transaction.products, { id: newId, product: first.name, article: first.article, category: first.category, qty: 1 }]
    });
    setEditingTrxProductId(newId);
  }

  function deleteProduct(group: SpeedAccuracyGroup, trxId: string, productId: string) {
    const transaction = group.transactions.find((trx) => trx.id === trxId);
    if (!transaction) return;
    const first = productMaster[0];
    const nextProducts = transaction.products.filter((product) => product.id !== productId);
    updateTransaction(group, trxId, {
      products: nextProducts.length ? nextProducts : first ? [{ id: uid('prd'), product: first.name, article: first.article, category: first.category, qty: 1 }] : []
    });
  }

  function addLeftoverFromMaster(item: ProductMasterItem) {
    const nowIso = getServerNowIso();
    const existing = (report?.leftoverProducts ?? []).find(
      (line) =>
        line.product.trim().toLowerCase() === item.name.trim().toLowerCase() &&
        (!item.article || !line.article || line.article === item.article)
    );
    if (existing) {
      patch((r) => ({
        ...r,
        leftoverProducts: (r.leftoverProducts ?? []).map((line) =>
          line.id === existing.id
            ? { ...line, qty: Math.max(1, (line.qty || 0) + 1), source: 'facilitator', updatedAt: nowIso }
            : line
        )
      }));
      setLeftoverNotice(`Qty "${item.name}" → ${(existing.qty || 0) + 1}`);
    } else {
      patch((r) => ({
        ...r,
        leftoverProducts: [
          {
            id: uid('leftover'),
            product: item.name,
            article: item.article,
            category: item.category,
            qty: 1,
            source: 'facilitator',
            updatedAt: nowIso
          },
          ...(r.leftoverProducts ?? [])
        ]
      }));
      setLeftoverNotice(`"${item.name}" ditambahkan`);
    }
    setLeftoverSearchQuery('');
  }

  function addManualLeftover(rawName: string) {
    const clean = rawName.trim();
    if (!clean) return;
    const nowIso = getServerNowIso();
    patch((r) => ({
      ...r,
      leftoverProducts: [
        {
          id: uid('leftover'),
          product: clean,
          article: '',
          category: leftoverCategoryFilter === 'ALL' ? 'Kitchen' : leftoverCategoryFilter,
          qty: 1,
          source: 'facilitator',
          updatedAt: nowIso
        },
        ...(r.leftoverProducts ?? [])
      ]
    }));
    setLeftoverSearchQuery('');
    setLeftoverNotice(`"${clean}" ditambahkan`);
  }

  async function printProductList() {
    if (!report) return;
    setBusyLabel('Membuat PDF voucher...');
    try { await exportProductListPdf(report); } finally { setBusyLabel(''); }
  }

  async function exportUsageExcel() {
    if (!report) return;
    setBusyLabel('Membuat Excel pemakaian...');
    try { await exportProductUsageExcel(report); } finally { setBusyLabel(''); }
  }

  function unlockEditor(pin: string) {
    if (!pendingReport) return;
    if (!pinMatches(pin, expectedStorePin(pendingReport))) {
      setPinError('PIN salah. Masukkan 4 digit PIN yang benar.');
      return;
    }
    markSessionPinAccess(pendingReport.id);
    setPinError('');
    hydrateReport(pendingReport, false);
  }

  function jumpToItem(item: ProgressCheckItem) {
    setActivePhase(item.phase);
    if (item.phase === 'info') setInfoCompact(false);
    if (item.crewSub) setCrewSubTab(item.crewSub);
    if (item.closingSub) setClosingSubTab(item.closingSub);
    if (item.photoBucket) setPhotoBucket(item.photoBucket);
    setShowProgressModal(false);
  }

  if (!report) {
    return (
      <main className="app-shell nso-v2-editor nso-v3-page">
        <header className="nso-v3-topbar no-print">
          <div className="nso-v3-topbar-left">
            <Link className="nso-v3-icon-btn" href="/facilitator"><ArrowLeft size={15} /><span>NSO</span></Link>
            <div className="nso-v3-topbar-title">
              <b>Form NSO</b>
              <span className="nso-v3-topbar-sub">{status}</span>
            </div>
          </div>
        </header>
        <div className="nso-v3-container">
          <section className="card nso-v2-card">
            <p style={{ margin: '0 0 12px', color: '#475569', fontSize: 13.5 }}>{status}</p>
            <Link className="nso-v3-icon-btn" href="/facilitator"><ArrowLeft size={15} /><span>Beranda NSO</span></Link>
          </section>
        </div>
        <PinAccessModal
          open={Boolean(pendingReport)}
          storeName={pendingReport?.storeName}
          error={pinError}
          onSubmit={unlockEditor}
          onCancel={() => { setPendingReport(null); setPinError(''); setStatus('Akses store dibatalkan.'); }}
        />
      </main>
    );
  }

  const selectedSpeedGroupId = report.speedGroups.some((item) => item.id === openGroupId)
    ? openGroupId
    : report.speedGroups.find((item) => item.timerEnabled)?.id ?? report.speedGroups[0]?.id ?? '';

  const selectedSpeedGroup =
    report.speedGroups.find((item) => item.id === selectedSpeedGroupId) ??
    report.speedGroups.find((item) => item.timerEnabled) ??
    report.speedGroups[0] ??
    null;

  const evaluatedCrewCount = report.speedRows.filter((row) => isCashierOk(row) || isBaristaOk(row)).length;
  const behaviorDoneCount = report.behaviorRows.filter((row) => BEHAVIOR_METRICS.some((m) => row.values[m] === 'Y')).length;
  const allCrewsBehaviorOk = orderedBehaviorRows.length > 0 && orderedBehaviorRows.every((row) => BEHAVIOR_METRICS.every((m) => row.values[m] === 'Y'));
  const totalPhotosCount = report.documentationPhotos.length + report.layoutCounterPhotos.length + report.planogramPhotos.length;
  const leftoverCount = (report.leftoverProducts ?? []).length;
  const readinessIssues = makeReadinessIssueSummary(report.readinessChecklist ?? []);
  const infoComplete = Boolean(report.storeName.trim() && report.general.storeLeader.trim() && report.general.coverPhotoUrl);

  const openAudienceQr = () => setQrModal({ kind: 'audience', title: 'QR Peserta', url: audienceUrl });
  const openGroupQr = (group: SpeedAccuracyGroup) =>
    setQrModal({
      kind: 'customer',
      groupId: group.id,
      title: `QR Timer ${group.title}`,
      url: `${timerUrl}?group=${encodeURIComponent(group.id)}`,
    });
  const openChecklistQr = () => setQrModal({ kind: 'checklist', title: 'QR Checklist Kesiapan', url: checklistUrl });
  const openLeftoverQr = () => setQrModal({ kind: 'leftover', title: 'QR Sisa Produk', url: leftoverUrl });

  const syncLabel =
    syncStatus === 'saving' ? 'Menyimpan...'
      : syncStatus === 'error' ? 'Sync error'
        : syncStatus === 'saved' ? 'Tersimpan'
          : status;

  const allCrewNames = sortedCrews.map((c) => c.name);
  const editingCrew = editingCrewId ? report.crews.find((c) => c.id === editingCrewId) ?? null : null;

  const activePhaseIndex = Math.max(0, PHASE_ORDER.indexOf(activePhase));
  const progressRingRadius = 6;
  const progressRingCircumference = 2 * Math.PI * progressRingRadius;
  const progressRingOffset =
    progressRingCircumference * (1 - Math.min(100, Math.max(0, progress?.percent ?? 0)) / 100);

  return (
    <main className="app-shell facilitator-app nso-v2-editor nso-v3-page">
      {/* SINGLE UNIFIED 54PX PURE-WHITE STICKY HEADER (Scroll-Aware Elevation) */}
      <header className={`nso-v3-topbar no-print ${topbarScrolled ? 'scrolled' : ''}`}>
        <div className="nso-v3-topbar-left">
          <Link className="nso-v3-icon-btn square" href="/facilitator" title="Beranda NSO" aria-label="Kembali ke Beranda NSO">
            <ArrowLeft size={16} />
          </Link>
          <div className="nso-v3-topbar-title">
            <b>{report.storeName || 'STORE BARU'}</b>
            <div className="nso-v3-topbar-sub">
              <span className={`nso-v3-dot ${!isOnline ? 'error' : syncStatus}`} />
              <span>{report.general.storeCode ? `${report.general.storeCode} • ` : ''}{!isOnline ? 'Offline' : syncLabel}</span>
            </div>
          </div>
        </div>

        <div className="nso-v3-topbar-actions">
          {progress ? (
            <button
              type="button"
              className="nso-v3-icon-btn compact"
              onClick={() => {
                triggerHaptic('light');
                setShowProgressModal(true);
              }}
              title="Cek kelengkapan form"
            >
              <svg className="nso-v3-progress-ring" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r={progressRingRadius} fill="none" stroke="#e2e8f0" strokeWidth="2.2" />
                <circle
                  className="nso-v3-progress-ring-fill"
                  cx="8"
                  cy="8"
                  r={progressRingRadius}
                  fill="none"
                  stroke={progress.percent === 100 ? '#059669' : '#0072bc'}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeDasharray={progressRingCircumference}
                  strokeDashoffset={progressRingOffset}
                />
              </svg>
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>{progress.percent}%</span>
            </button>
          ) : null}
          <button
            type="button"
            className="nso-v3-icon-btn blue compact"
            onClick={() => {
              triggerHaptic('light');
              setShowQrHub(true);
            }}
            title="Pusat QR Live"
          >
            <QrCode size={14} />
            <span>QR</span>
          </button>
          <Link
            className="nso-v3-icon-btn primary compact"
            href={`/report/${report.id}?from=form`}
            title="Preview PDF"
          >
            <FileText size={14} />
            <span>PDF</span>
          </Link>
        </div>
      </header>

      <div className="nso-v3-container">
        {!isOnline || peerEditors.length > 0 || docCapacity.percent >= 70 || activeGroup ? (
          <div className="nso-v3-status-ribbon no-print" role="status" aria-live="polite">
            {activeGroup ? (
              <span className="nso-v3-status-chip live">
                <i className="nso-v3-live-dot" aria-hidden="true" />
                <span>LIVE {activeGroup.title.replace('KELOMPOK ', 'K')}</span>
              </span>
            ) : null}
            {peerEditors.length > 0 ? (
              <span
                className="nso-v3-status-chip peers"
                title={`Sedang dibuka bersama: ${peerEditors.map((p) => p.name).join(', ')}`}
              >
                <Users size={11} />
                <span>{peerEditors.length + 1} aktif</span>
              </span>
            ) : null}
            {!isOnline ? (
              <span
                className="nso-v3-status-chip offline"
                title="Koneksi terputus. Perubahan tetap tersimpan di perangkat dan akan tersinkron saat online."
              >
                <WifiOff size={11} />
                <span>Offline • Lokal</span>
              </span>
            ) : null}
            {docCapacity.percent >= 70 ? (
              <span
                className={`nso-v3-status-chip ${docCapacity.percent >= 88 ? 'danger' : 'warn'}`}
                title={`Ukuran dokumen cloud ${Math.round(docCapacity.bytes / 1024)} KB / 1024 KB (${docCapacity.percent}%).`}
              >
                <AlertTriangle size={11} />
                <span>Kapasitas {docCapacity.percent}%</span>
              </span>
            ) : null}
          </div>
        ) : null}
        {/* SINGLE RESPONSIVE 5-PHASE ICON DOCK WITH SLIDING EMERALD PILL */}
        <nav className="nso-v3-phase-dock has-slider no-print" aria-label="Navigasi Section NSO">
          <div className="nso-v3-phase-slider-track" aria-hidden="true">
            <div
              className="nso-v3-phase-slider-cell"
              style={{ transform: `translate3d(${activePhaseIndex * 100}%, 0, 0)` }}
            >
              <span className="nso-v3-phase-slider-pill" />
            </div>
          </div>

          <button
            type="button"
            className={`nso-v3-phase-tab ${activePhase === 'info' ? 'active' : ''}`}
            onClick={() => selectPhase('info')}
            title={PHASE_META.info.full}
            aria-current={activePhase === 'info' ? 'page' : undefined}
          >
            <span className="nso-v3-phase-icon">
              <Store size={19} strokeWidth={activePhase === 'info' ? 2.3 : 1.9} />
              {infoComplete ? <i className="nso-v3-phase-dot ok" aria-hidden="true" /> : null}
            </span>
            <b>{PHASE_META.info.short}</b>
          </button>

          <button
            type="button"
            className={`nso-v3-phase-tab ${activePhase === 'crew' ? 'active' : ''}`}
            onClick={() => selectPhase('crew')}
            title={PHASE_META.crew.full}
            aria-current={activePhase === 'crew' ? 'page' : undefined}
          >
            <span className="nso-v3-phase-icon">
              <Users size={19} strokeWidth={activePhase === 'crew' ? 2.3 : 1.9} />
              {report.crews.length > 0 ? <em key={report.crews.length} className="nso-v3-phase-badge">{report.crews.length}</em> : null}
            </span>
            <b>{PHASE_META.crew.short}</b>
          </button>

          <button
            type="button"
            className={`nso-v3-phase-tab ${activePhase === 'speed' ? 'active' : ''}`}
            onClick={() => selectPhase('speed')}
            title={PHASE_META.speed.full}
            aria-current={activePhase === 'speed' ? 'page' : undefined}
          >
            <span className="nso-v3-phase-icon">
              <ClipboardCheck size={19} strokeWidth={activePhase === 'speed' ? 2.3 : 1.9} />
              {report.crews.length > 0 ? (
                <em key={`${evaluatedCrewCount}/${report.crews.length}`} className={`nso-v3-phase-badge ${evaluatedCrewCount === report.crews.length ? 'ok' : ''}`}>
                  {evaluatedCrewCount}/{report.crews.length}
                </em>
              ) : null}
            </span>
            <b>{PHASE_META.speed.short}</b>
          </button>

          <button
            type="button"
            className={`nso-v3-phase-tab ${activePhase === 'team' ? 'active' : ''}`}
            onClick={() => selectPhase('team')}
            title={PHASE_META.team.full}
            aria-current={activePhase === 'team' ? 'page' : undefined}
          >
            <span className="nso-v3-phase-icon">
              <Timer size={19} strokeWidth={activePhase === 'team' ? 2.3 : 1.9} />
              {activeGroup ? (
                <i className="nso-v3-phase-dot live" aria-label="Timer aktif" />
              ) : report.speedGroups.length > 0 ? (
                <em key={report.speedGroups.length} className="nso-v3-phase-badge">{report.speedGroups.length}</em>
              ) : null}
            </span>
            <b>{PHASE_META.team.short}</b>
          </button>

          <button
            type="button"
            className={`nso-v3-phase-tab ${activePhase === 'closing' ? 'active' : ''}`}
            onClick={() => selectPhase('closing')}
            title={PHASE_META.closing.full}
            aria-current={activePhase === 'closing' ? 'page' : undefined}
          >
            <span className="nso-v3-phase-icon">
              <Camera size={19} strokeWidth={activePhase === 'closing' ? 2.3 : 1.9} />
              {totalPhotosCount > 0 ? <em key={totalPhotosCount} className="nso-v3-phase-badge">{totalPhotosCount}</em> : null}
            </span>
            <b>{PHASE_META.closing.short}</b>
          </button>
        </nav>

        {/* ====================================================================
            PHASE 1: INFO TOKO & COVER
            ==================================================================== */}
        {activePhase === 'info' ? (
          <section className={`card nso-v2-card nso-v3-phase-stage dir-${phaseDir}`} id="general" style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <h2 className="nso-v2-card-title" style={{ margin: 0 }}>Info Toko &amp; Cover</h2>
              <button
                type="button"
                className="nso-v3-icon-btn compact"
                onClick={() => setInfoCompact((v) => !v)}
              >
                {infoCompact ? <Pencil size={13} /> : <Minimize2 size={13} />}
                <span>{infoCompact ? 'Edit Info' : 'Ringkas'}</span>
              </button>
            </div>

            {infoCompact ? (
              <div className="nso-v3-info-grid">
                <div className="nso-v3-info-item"><span>Store</span><b>{report.storeName || '-'}</b></div>
                <div className="nso-v3-info-item"><span>Kode / Tipe</span><b>{report.general.storeCode || '-'} • {report.general.storeType || '-'}</b></div>
                <div className="nso-v3-info-item"><span>Store Leader</span><b>{report.general.storeLeader || '-'}</b></div>
                <div className="nso-v3-info-item"><span>Tanggal</span><b>{report.general.date || '-'}</b></div>
                <div className="nso-v3-info-item"><span>Area Manager</span><b>{report.general.areaManager || '-'}</b></div>
                <div className="nso-v3-info-item"><span>Regional Manager</span><b>{report.general.regionalManager || '-'}</b></div>
                <div className="nso-v3-info-item"><span>MPA / MPS</span><b>{report.general.mpaMps || '-'}</b></div>
                <div className="nso-v3-info-item">
                  <span>Fasilitator</span>
                  <b>{[report.general.facilitator, report.general.facilitator2].filter(Boolean).join(' / ') || '-'}</b>
                </div>
              </div>
            ) : (
              <>
                {masterStores.length > 0 ? (
                  <div className="nso-v2-search-box" style={{ marginBottom: 0 }}>
                    <div className="nso-v2-search-head">
                      <label htmlFor="nso-master-store-search">Isi cepat dari Master Store</label>
                      {storeSearchQuery ? (
                        <button type="button" className="nso-v3-icon-btn square" style={{ width: 26, height: 26 }} onClick={() => setStoreSearchQuery('')} aria-label="Hapus pencarian">
                          <X size={13} />
                        </button>
                      ) : null}
                    </div>
                    <div className="nso-v2-search-input-wrap">
                      <Search size={14} style={{ color: '#64748b', flexShrink: 0 }} />
                      <input
                        id="nso-master-store-search"
                        type="search"
                        value={storeSearchQuery}
                        placeholder="Cari kode toko, nama store, atau kota..."
                        onChange={(e) => setStoreSearchQuery(e.target.value)}
                      />
                    </div>
                    {storeSearchQuery.trim() ? (
                      filteredMasterStores.length > 0 ? (
                        <div className="nso-v2-suggestions">
                          {filteredMasterStores.map((st) => (
                            <button type="button" key={st.code} className="nso-v2-suggestion-item" onClick={() => applyMasterStore(st)}>
                              <div>
                                <b>{st.code} — {st.name}</b>
                                <small>{st.city || '-'} • SH: {st.storeHead || '-'} • AM: {st.areaManager || '-'}</small>
                              </div>
                              <span className="nso-v3-icon-btn soft-green compact"><Check size={12} /><span>Pakai</span></span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <small style={{ display: 'block', marginTop: 6, color: '#64748b' }}>Tidak ditemukan di master data — isi manual di bawah.</small>
                      )
                    ) : null}
                  </div>
                ) : null}

                <datalist id="nso-facilitator-options">
                  {FACILITATORS.map((name) => <option key={name} value={name.toUpperCase()} />)}
                </datalist>

                <div className="grid grid-2">
                  <Field label="Nama Store">
                    <input required value={report.storeName} onChange={(e) => patch((r) => ({ ...r, storeName: e.target.value.toUpperCase(), storeKey: r.general.storeCode || normalizeStoreName(e.target.value), generalUpdatedAt: getServerNowIso() }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="Kode Toko">
                    <input required value={report.general.storeCode ?? ''} onChange={(e) => patch((r) => ({ ...r, storeKey: e.target.value.toUpperCase(), generalUpdatedAt: getServerNowIso(), general: { ...r.general, storeCode: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="Store Leader">
                    <input required value={report.general.storeLeader} onChange={(e) => patch((r) => ({ ...r, generalUpdatedAt: getServerNowIso(), general: { ...r.general, storeLeader: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="Store Type">
                    <input required value={report.general.storeType} onChange={(e) => patch((r) => ({ ...r, generalUpdatedAt: getServerNowIso(), general: { ...r.general, storeType: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="Area Manager">
                    <input required value={report.general.areaManager} onChange={(e) => patch((r) => ({ ...r, generalUpdatedAt: getServerNowIso(), general: { ...r.general, areaManager: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="Regional Manager">
                    <input required value={report.general.regionalManager ?? ''} onChange={(e) => patch((r) => ({ ...r, generalUpdatedAt: getServerNowIso(), general: { ...r.general, regionalManager: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="MPA / MPS">
                    <input required value={report.general.mpaMps} onChange={(e) => patch((r) => ({ ...r, generalUpdatedAt: getServerNowIso(), general: { ...r.general, mpaMps: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="Tanggal">
                    <input required type="date" value={report.general.date} onChange={(e) => patch((r) => ({ ...r, generalUpdatedAt: getServerNowIso(), general: { ...r.general, date: e.target.value } }))} />
                  </Field>
                  <Field label="Fasilitator 1">
                    <input required list="nso-facilitator-options" placeholder="Pilih atau ketik nama..." value={report.general.facilitator} onChange={(e) => patch((r) => ({ ...r, generalUpdatedAt: getServerNowIso(), general: { ...r.general, facilitator: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="Fasilitator 2 (Opsional)">
                    <input list="nso-facilitator-options" placeholder="Opsional" value={report.general.facilitator2 ?? ''} onChange={(e) => patch((r) => ({ ...r, generalUpdatedAt: getServerNowIso(), general: { ...r.general, facilitator2: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                </div>
              </>
            )}

            {/* Cover Photo Card (Edit, Hapus, Perbesar + Upload) */}
            <div className="nso-v3-gap-group">
              <span className="nso-v3-gap-heading">Foto Cover</span>
              <div className="nso-v3-single-photo-wrap">
                {report.general.coverPhotoUrl ? (
                  <SinglePhotoTile
                    photoUrl={report.general.coverPhotoUrl}
                    title={`Foto Cover — ${report.storeName}`}
                    badgeLabel="Cover Store"
                    storeId={report.id}
                    variant="cover"
                    onReplace={(nextUrl) => patch((r) => ({ ...r, generalUpdatedAt: getServerNowIso(), general: { ...r.general, coverPhotoUrl: nextUrl } }))}
                    onDelete={() =>
                      patch((r) => ({
                        ...r,
                        generalUpdatedAt: getServerNowIso(),
                        deletedPhotoUrls: r.general.coverPhotoUrl
                          ? Array.from(new Set([...(r.deletedPhotoUrls ?? []), r.general.coverPhotoUrl]))
                          : r.deletedPhotoUrls,
                        general: { ...r.general, coverPhotoUrl: '' }
                      }))
                    }
                  />
                ) : (
                  <div className="cover-thumb empty nso-v3-single-tile cover">Belum Upload</div>
                )}
                <div className="nso-v3-single-photo-side">
                  <div className={`upload-status ${report.general.coverPhotoUrl ? 'ok' : ''}`}>
                    {report.general.coverPhotoUrl ? 'Cover siap • Tap foto untuk perbesar' : 'Cover belum diupload'}
                  </div>
                  <ImageInput
                    highRes
                    storeId={report.id}
                    label={report.general.coverPhotoUrl ? 'Ganti Cover' : 'Upload Cover'}
                    aspect="original"
                    onUploaded={(urls) => patch((r) => ({ ...r, generalUpdatedAt: getServerNowIso(), general: { ...r.general, coverPhotoUrl: urls[0] } }))}
                  />
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* ====================================================================
            PHASE 2: CREW & BEHAVIOR (DEFAULT 2-SLOT MINIMALIST GRID)
            ==================================================================== */}
        {activePhase === 'crew' ? (
          <section className={`card nso-v2-card nso-v3-phase-stage dir-${phaseDir}`} id="crew" style={{ display: 'grid', gap: 10 }}>
            <div className="nso-v3-seg-tabs cols-2" role="tablist" aria-label="Submenu Crew">
              <button type="button" role="tab" aria-selected={crewSubTab === 'list'} className={`nso-v3-seg-tab ${crewSubTab === 'list' ? 'active' : ''}`} onClick={() => setCrewSubTab('list')}>
                <Users size={14} />
                <span>Daftar Crew</span>
                <span className="nso-v3-seg-count">{report.crews.length}</span>
              </button>
              <button type="button" role="tab" aria-selected={crewSubTab === 'behavior'} className={`nso-v3-seg-tab ${crewSubTab === 'behavior' ? 'active' : ''}`} onClick={() => setCrewSubTab('behavior')}>
                <UserCheck size={14} />
                <span>Behavior</span>
                <span className="nso-v3-seg-count">{behaviorDoneCount}/{report.crews.length}</span>
              </button>
            </div>

            {crewSubTab === 'list' ? (
              <div className="nso-v3-btn-grid cols-2">
                <button type="button" className="nso-v3-icon-btn blue" onClick={openAudienceQr}>
                  <QrCode size={14} />
                  <span>QR Peserta</span>
                </button>
                <button
                  type="button"
                  className="nso-v3-icon-btn primary"
                  onClick={() => {
                    const nextCrew = makeCrew();
                    patch((r) => ({ ...r, crews: [...r.crews, nextCrew] }));
                    setEditingCrewId(nextCrew.id);
                    triggerHaptic('light');
                  }}
                >
                  <UserPlus size={14} />
                  <span>Tambah Crew</span>
                </button>
              </div>
            ) : (
              <div className={`nso-v3-btn-grid ${orderedBehaviorRows.length > 0 ? 'cols-3' : 'cols-2'}`}>
                <button type="button" className="nso-v3-icon-btn blue" onClick={openAudienceQr}>
                  <QrCode size={14} />
                  <span>QR Peserta</span>
                </button>
                {orderedBehaviorRows.length > 0 ? (
                  <button
                    type="button"
                    className={`nso-v3-icon-btn ${allCrewsBehaviorOk ? '' : 'primary'}`}
                    onClick={() => setAllCrewsBehaviorOk(!allCrewsBehaviorOk)}
                  >
                    {allCrewsBehaviorOk ? <RotateCcw size={14} /> : <CheckCheck size={14} />}
                    <span>{allCrewsBehaviorOk ? 'Reset' : 'Semua OK'}</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  className="nso-v3-icon-btn"
                  onClick={() => {
                    const anyOpen = orderedBehaviorRows.some((row) => openBehaviorIds[row.crewId]);
                    setOpenBehaviorIds(anyOpen ? {} : Object.fromEntries(orderedBehaviorRows.map((row) => [row.crewId, true])));
                  }}
                >
                  {orderedBehaviorRows.some((row) => openBehaviorIds[row.crewId]) ? <ChevronsUp size={14} /> : <ChevronsDown size={14} />}
                  <span>{orderedBehaviorRows.some((row) => openBehaviorIds[row.crewId]) ? 'Tutup' : 'Buka'}</span>
                </button>
              </div>
            )}

            {crewSubTab === 'list' ? (
              report.crews.length === 0 ? (
                <p className="muted" style={{ margin: '4px 0', fontSize: 13 }}>Belum ada crew. Klik &ldquo;Tambah Crew&rdquo; atau bagikan &ldquo;QR Peserta&rdquo;.</p>
              ) : (
                <div className="nso-v3-crew-grid">
                  {sortedCrews.map((crew) => {
                    const imageUrl = crew.photoUrl || crew.groomingPhotoUrl;
                    const shortName = formatMinimalCrewName(crew.name, allCrewNames);
                    const isSelected = editingCrewId === crew.id;
                    return (
                      <div id={`nso-crew-${crew.id}`} className={`nso-v3-crew-card ${isSelected ? 'is-selected' : ''}`} key={crew.id}>
                        <div className="nso-v3-crew-mini">
                          <button
                            type="button"
                            className="nso-v3-crew-trigger"
                            title={crew.name || 'Crew Baru'}
                            onClick={() => {
                              triggerHaptic('light');
                              setEditingCrewId(crew.id);
                            }}
                          >
                            {imageUrl ? (
                              <img className="nso-v3-avatar" src={resolveDriveUrl(imageUrl)} alt={crew.name} />
                            ) : (
                              <span className="nso-v3-avatar"><User size={15} /></span>
                            )}
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <b className="nso-v3-crew-name">{shortName}</b>
                              <span className="nso-v3-crew-sub">{crew.level}{crew.nik ? ` • ${crew.nik}` : ''}</span>
                            </div>
                          </button>
                          <button
                            type="button"
                            className="nso-v3-icon-btn square"
                            style={{ width: 28, height: 28, minWidth: 28, borderRadius: 8 }}
                            title="Edit crew"
                            aria-label={`Edit ${crew.name || 'Crew'}`}
                            onClick={() => {
                              triggerHaptic('light');
                              setEditingCrewId(crew.id);
                            }}
                          >
                            <Pencil size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : orderedBehaviorRows.length === 0 ? (
              <p className="muted" style={{ margin: '4px 0', fontSize: 13 }}>Belum ada crew.</p>
            ) : (
              <div className="nso-v3-crew-grid">
                {orderedBehaviorRows.map((row) => {
                  const c = crewById.get(row.crewId);
                  return (
                    <BehaviorCrewCard
                      key={row.crewId}
                      row={row}
                      crewName={c?.name ?? '-'}
                      shortName={formatMinimalCrewName(c?.name, allCrewNames)}
                      crewLevel={c?.level}
                      isOpen={Boolean(openBehaviorIds[row.crewId])}
                      onToggleOpen={() => setOpenBehaviorIds((prev) => ({ ...prev, [row.crewId]: !prev[row.crewId] }))}
                      onChange={(nextRow) => updateBehavior(row.crewId, nextRow)}
                    />
                  );
                })}
              </div>
            )}
          </section>
        ) : null}

        {/* ====================================================================
            PHASE 3: TES CREW (Default 2 Slot; kept mounted so active timers NEVER reset!)
            ==================================================================== */}
        <section
          className={`card nso-v2-card ${activePhase === 'speed' ? `nso-v3-phase-stage dir-${phaseDir}` : 'section-hidden'}`}
          id="crew-speed"
        >
          <div className="nso-v3-speed-head">
            <h2 className="nso-v2-card-title" style={{ margin: 0 }}>Tes Crew</h2>
            <div className="nso-v3-seg-tabs cols-2 auto-width compact" style={{ width: 158, flexShrink: 0 }} aria-label="Mode tampilan slot">
              <button
                type="button"
                className={`nso-v3-seg-tab ${!parallelSlots ? 'active' : ''}`}
                onClick={() => setParallelSlots(false)}
              >
                <Square size={12} />
                <span>1 Slot</span>
              </button>
              <button
                type="button"
                className={`nso-v3-seg-tab ${parallelSlots ? 'active' : ''}`}
                onClick={() => setParallelSlots(true)}
              >
                <Columns2 size={12} />
                <span>2 Slot</span>
              </button>
            </div>
          </div>

          {sortedCrews.length > 0 ? (
            <div className="nso-v3-roster-scroll" aria-label="Daftar crew">
              {sortedCrews.map((crew) => {
                const row = speedRowByCrewId.get(crew.id);
                const cOk = row ? isCashierOk(row) : false;
                const bOk = row ? isBaristaOk(row) : false;
                const activeIds = parallelSlots ? speedTestCrewIds : [speedTestCrewIds[0]];
                const isLoaded = activeIds.includes(crew.id);
                return (
                  <button
                    type="button"
                    key={crew.id}
                    className={`nso-v2-roster-pill ${isLoaded ? 'loaded' : ''}`}
                    onClick={() => loadCrewFromRoster(crew.id)}
                    title={`${crew.name} — Cashier: ${cOk ? 'OK' : 'Belum OK'}, Barista: ${bOk ? 'OK' : 'Belum OK'}`}
                  >
                    <span>{formatMinimalCrewName(crew.name, allCrewNames)}</span>
                    <span className={`nso-v2-mini-tag ${cOk ? 'ok' : ''}`}>C{cOk ? '✓' : '·'}</span>
                    <span className={`nso-v2-mini-tag ${bOk ? 'ok' : ''}`}>B{bOk ? '✓' : '·'}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>Belum ada crew.</p>
              <button type="button" className="nso-v3-icon-btn compact" onClick={() => setActivePhase('crew')}>
                <UserPlus size={13} />
                <span>Isi Crew</span>
              </button>
            </div>
          )}

          {report.speedRows.length > 0 ? (
            <div className={`nso-v3-speed-board ${parallelSlots ? 'parallel' : ''}`}>
              {[0, 1].map((slotIndex) => {
                const crewId = speedTestCrewIds[slotIndex] ?? '';
                return (
                  <SpeedSlotCard
                    key={slotIndex}
                    slotIndex={slotIndex}
                    showSlotNumber={parallelSlots}
                    hidden={!parallelSlots && slotIndex === 1}
                    role={speedTestRoles[slotIndex]}
                    row={speedSlotRows[slotIndex]}
                    crewId={crewId}
                    crews={sortedCrews}
                    onRoleChange={(nextRole) => setSpeedSlotRole(slotIndex, nextRole)}
                    onCrewChange={(nextCrewId) => setSpeedSlotCrew(slotIndex, nextCrewId)}
                    onChange={(nextRow) => crewId && updateSpeed(crewId, nextRow)}
                    onSyncCrewTimer={(metric, state) => crewId && handleSyncCrewTimer(crewId, metric, state)}
                  />
                );
              })}
            </div>
          ) : null}
        </section>

        {/* ====================================================================
            PHASE 4: SIMULASI TEAM (LIVE MISSION CONTROL + MINIMALIST CREW ROLES)
            ==================================================================== */}
        {activePhase === 'team' ? (
          <section className={`card nso-v2-card nso-v3-phase-stage dir-${phaseDir}`} id="team-speed" style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <h2 className="nso-v2-card-title" style={{ margin: 0 }}>Simulasi Team</h2>
                <span className="nso-v2-code-chip">{report.speedGroups.length} klp</span>
              </div>
              <div className="nso-v3-btn-grid cols-2">
                <button
                  type="button"
                  className={`nso-v3-icon-btn ${showQuickTeamProducts ? 'blue' : ''}`}
                  onClick={() => setShowQuickTeamProducts((v) => !v)}
                >
                  <Package size={14} />
                  <span>{showQuickTeamProducts ? 'Tutup Produk' : 'Produk & Export'}</span>
                </button>
                <button type="button" className="nso-v3-icon-btn primary" onClick={addSpeedGroup}>
                  <Plus size={15} />
                  <span>Kelompok</span>
                </button>
              </div>
            </div>

            {showQuickTeamProducts ? (
              <div style={{ padding: 10, borderRadius: 12, border: '1px solid #e2e8f0', background: '#f8fafc', display: 'grid', gap: 8 }}>
                <div className="nso-v3-btn-grid cols-3">
                  <Link className="nso-v3-icon-btn compact" href={`/facilitator/${report.id}/products?back=team-speed`}>
                    <Settings size={13} />
                    <span>Master</span>
                  </Link>
                  <button type="button" className="nso-v3-icon-btn compact" disabled={Boolean(busyLabel)} onClick={() => void exportUsageExcel()}>
                    <FileSpreadsheet size={13} />
                    <span>Excel</span>
                  </button>
                  <button type="button" className="nso-v3-icon-btn blue compact" disabled={Boolean(busyLabel)} onClick={() => void printProductList()}>
                    <Printer size={13} />
                    <span>Voucher</span>
                  </button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', paddingTop: 8, borderTop: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: 999,
                        flexShrink: 0,
                        background: liveMaster.error ? '#ef4444' : liveMaster.syncing ? '#f59e0b' : '#10b981',
                      }}
                    />
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: '#334155' }}>
                      {liveMaster.syncing
                        ? 'Sinkronisasi Master Sheet...'
                        : liveMaster.error
                          ? `Offline fallback (${productMaster.length} produk)`
                          : `Master Sheet • ${productMaster.length} produk${liveMaster.syncedAt ? ` • ${new Date(liveMaster.syncedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}` : ''}`}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      className="nso-v3-icon-btn compact"
                      disabled={liveMaster.syncing}
                      onClick={() => void liveMaster.refresh()}
                      title="Ambil data terbaru dari Google Sheet Master Produk"
                    >
                      <RefreshCw size={12} className={liveMaster.syncing ? 'ct-spin' : ''} />
                      <span>Sync</span>
                    </button>
                    <a
                      className="nso-v3-icon-btn compact"
                      href={liveMaster.sourceUrl || NSO_PRODUCT_MASTER_SHEET_URL}
                      target="_blank"
                      rel="noreferrer"
                      title="Buka Google Spreadsheet Master Produk NSO"
                    >
                      <ExternalLink size={12} />
                      <span>Sheet</span>
                    </a>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Group Selector Tabs */}
            <div className="group-tab-row" style={{ marginTop: 0 }}>
              {report.speedGroups.map((group) => {
                const isSelectedGroup = selectedSpeedGroupId === group.id;
                const recordedCount = group.transactions.filter((t) => t.actualTime).length;
                return (
                  <div key={group.id} id={`nso-group-${group.id}`} className={`group-tab-card ${isSelectedGroup ? 'active' : ''} ${group.timerEnabled ? 'live' : ''}`}>
                    <button type="button" className="group-tab-main" onClick={() => setOpenGroupId(group.id)}>
                      <span>{group.title}</span>
                      <small>{group.timerEnabled ? '● LIVE' : `${recordedCount}/${group.transactions.length} trx`}</small>
                    </button>
                    <button
                      type="button"
                      className="group-tab-delete"
                      title={`Hapus ${group.title}`}
                      aria-label={`Hapus ${group.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteSpeedGroup(group);
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })}
            </div>

            {selectedSpeedGroup ? (() => {
              const group = selectedSpeedGroup;
              const isTimerLive = Boolean(group.timerEnabled);
              const rolesComplete = groupHasCompleteRoles(group);
              const visibleTransactions = group.transactions;
              const rawOpenTrxId = openTrxIdByGroup[group.id];
              const openTrxId = rawOpenTrxId === ''
                ? ''
                : visibleTransactions.some((t) => t.id === rawOpenTrxId)
                  ? rawOpenTrxId
                  : (visibleTransactions[0]?.id ?? '');

              return (
                <div className={`card group-card ${isTimerLive ? 'live' : ''}`} style={{ padding: 12, marginTop: 0, display: 'grid', gap: 10 }}>
                  {/* Symmetric Timer Controls + Compact Mode Select */}
                  <div style={{ display: 'grid', gap: 8 }}>
                    <div className="nso-v3-btn-grid cols-2">
                      {isTimerLive ? (
                        <button type="button" className="nso-v3-icon-btn danger" onClick={() => setGroupTimer(group.id, false)}>
                          <Square size={12} fill="currentColor" />
                          <span>Stop Timer</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="nso-v3-icon-btn primary"
                          disabled={!rolesComplete}
                          title={!rolesComplete ? 'Lengkapi role crew terlebih dahulu' : 'Aktifkan timer customer'}
                          onClick={() => { setOpenGroupId(group.id); setGroupTimer(group.id, true); }}
                        >
                          <Play size={13} fill="currentColor" />
                          <span>Mulai Timer</span>
                        </button>
                      )}
                      <button type="button" className="nso-v3-icon-btn blue" onClick={() => openGroupQr(group)}>
                        <QrCode size={14} />
                        <span>QR Customer</span>
                      </button>
                    </div>

                    <select
                      aria-label="Mode kelompok"
                      value={group.modeLabel}
                      onChange={(e) => {
                        const mode = e.target.value;
                        updateGroup(group.id, {
                          modeLabel: mode,
                          roleComposition: buildRoleComposition(mode, group.roleAssignments),
                          roleUpdatedAt: getServerNowIso(),
                        });
                      }}
                      style={{ height: 34, padding: '0 10px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#ffffff', fontSize: 12, fontWeight: 700, color: '#0f172a', width: '100%' }}
                    >
                      {GROUP_MODES.map((mode) => <option key={mode}>{mode}</option>)}
                    </select>
                  </div>

                  {/* Minimalist Compact Role Grid */}
                  <div style={{ display: 'grid', gap: 6 }}>
                    <InlineRoleChips
                      group={group}
                      report={report}
                      onChange={(patchGroup) => updateGroup(group.id, patchGroup)}
                      onGoToCrew={() => { setActivePhase('crew'); setCrewSubTab('list'); }}
                    />
                    {!rolesComplete && report.crews.length > 0 ? (
                      <small style={{ color: '#b45309', fontSize: 11, fontWeight: 600 }}>Pilih semua role crew untuk mengaktifkan Mulai Timer.</small>
                    ) : null}
                  </div>

                  {/* All-Transactions Live Overview */}
                  <div className="nso-v3-trx-list">
                    {visibleTransactions.map((trx, idx) => {
                      const isOpen = openTrxId === trx.id;
                      const { isLearning, isNonLearning } = parseTransactionGapFinding(trx.gapFinding);
                      const noteSnippet = hasMeaningfulText(trx.keterangan) ? trx.keterangan.trim() : '';
                      const isLiveRunning = Boolean(!trx.actualTime && trx.timerStatus === 'running' && typeof trx.timerStartedAtMs === 'number');
                      const isLivePaused = Boolean(!trx.actualTime && trx.timerStatus === 'paused' && Number(trx.timerAccumulatedMs || 0) > 0);
                      const isLockedIdle = Boolean(!trx.actualTime && !isLiveRunning && !isLivePaused && trx.lockedByDeviceId);
                      const liveElapsedText = isLiveRunning
                        ? msToTimer(computeSyncedElapsedMs('running', trx.timerStartedAtMs, trx.timerAccumulatedMs, liveSimNowMs))
                        : isLivePaused
                          ? msToTimer(computeSyncedElapsedMs('paused', undefined, trx.timerAccumulatedMs, liveSimNowMs))
                          : '';
                      const canResetSlot = Boolean(trx.actualTime || trx.lockedByDeviceId || isLiveRunning || isLivePaused);
                      return (
                        <div key={trx.id} id={`nso-trx-${trx.id}`} className={`nso-v3-trx-card ${isOpen ? 'open' : ''}`}>
                          <button
                            type="button"
                            className="nso-v3-trx-head"
                            aria-expanded={isOpen}
                            onClick={() => setOpenTrxIdByGroup((prev) => ({ ...prev, [group.id]: isOpen ? '' : trx.id }))}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                              <span className={`nso-v3-trx-num ${trx.actualTime ? 'recorded' : ''}`}>T{idx + 1}</span>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <b style={{ fontSize: 12.5, color: '#0f172a' }}>Transaksi {trx.label || idx + 1}</b>
                                  {isLiveRunning ? <span className="nso-v2-mini-tag" style={{ background: '#dcfce7', color: '#047857' }}>LIVE</span> : null}
                                  {isLivePaused ? <span className="nso-v2-mini-tag" style={{ background: '#fef3c7', color: '#b45309' }}>Jeda</span> : null}
                                  {isLockedIdle ? <span className="nso-v2-mini-tag" style={{ background: '#eff6ff', color: '#1d4ed8' }}>Dipakai</span> : null}
                                  {isLearning ? <span className="nso-v2-mini-tag" style={{ background: '#eff6ff', color: '#1d4ed8' }}>Learning</span> : null}
                                  {isNonLearning ? <span className="nso-v2-mini-tag" style={{ background: '#fff7ed', color: '#c2410c' }}>Non Learning</span> : null}
                                </div>
                                {noteSnippet ? (
                                  <div style={{ fontSize: 11, color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 1 }}>
                                    {noteSnippet}
                                  </div>
                                ) : null}
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                              <span
                                style={{
                                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                  fontSize: 12.5,
                                  fontWeight: 800,
                                  color: trx.actualTime ? '#047857' : isLiveRunning ? '#059669' : isLivePaused ? '#b45309' : '#94a3b8'
                                }}
                              >
                                {trx.actualTime || (isLiveRunning ? `● ${liveElapsedText}` : isLivePaused ? liveElapsedText : '--:--')}
                              </span>
                              <ChevronDown size={14} className={`nso-v3-chevron ${isOpen ? 'open' : ''}`} style={{ color: isOpen ? '#059669' : '#64748b' }} />
                            </div>
                          </button>

                          {isOpen ? (
                            <div className="nso-v3-trx-body">
                              {isLiveRunning || isLivePaused || isLockedIdle ? (
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 8,
                                    padding: '7px 10px',
                                    borderRadius: 10,
                                    border: `1px solid ${isLiveRunning ? '#bbf7d0' : isLivePaused ? '#fde68a' : '#bfdbfe'}`,
                                    background: isLiveRunning ? '#f0fdf4' : isLivePaused ? '#fffbeb' : '#eff6ff',
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    color: isLiveRunning ? '#047857' : isLivePaused ? '#b45309' : '#1d4ed8',
                                  }}
                                >
                                  <span>
                                    {isLiveRunning
                                      ? `Timer customer berjalan live: ${liveElapsedText}`
                                      : isLivePaused
                                        ? `Timer customer dijeda di ${liveElapsedText}`
                                        : 'Slot sedang dipilih di HP customer'}
                                  </span>
                                  <button
                                    type="button"
                                    className="nso-v3-icon-btn compact"
                                    onClick={async () => {
                                      const ok = await confirmDialog({
                                        title: 'Reset & Buka Kunci Transaksi',
                                        message: `Reset timer & buka kunci Transaksi ${trx.label || idx + 1}?`,
                                        confirmLabel: 'Reset / Unlock',
                                        tone: 'danger',
                                      });
                                      if (!ok) return;
                                      handleResetTransaction(group.id, trx.id);
                                      showToast(`Transaksi ${trx.label || idx + 1} di-reset`, 'info', 2000);
                                    }}
                                  >
                                    <RotateCcw size={11} />
                                    <span>Reset / Unlock</span>
                                  </button>
                                </div>
                              ) : null}

                              <div className="grid grid-2 compact-transaction-fields">
                                <Field label="Actual Time">
                                  <div style={{ display: 'flex', gap: 6 }}>
                                    <input
                                      style={{ flex: 1 }}
                                      value={trx.actualTime}
                                      placeholder={isLiveRunning ? liveElapsedText : '00:00'}
                                      onChange={(e) => updateTransaction(group, trx.id, { actualTime: e.target.value })}
                                    />
                                    {canResetSlot ? (
                                      <button
                                        type="button"
                                        className="nso-v3-icon-btn square"
                                        style={{ width: 38, height: 38 }}
                                        title={trx.actualTime ? 'Hapus waktu & reset slot' : 'Reset & buka kunci slot'}
                                        aria-label={trx.actualTime ? 'Hapus waktu & reset slot' : 'Reset & buka kunci slot'}
                                        onClick={() => handleResetTransaction(group.id, trx.id)}
                                      >
                                        <X size={14} />
                                      </button>
                                    ) : null}
                                  </div>
                                </Field>
                                <Field label="Label">
                                  <input value={trx.label} onChange={(e) => updateTransaction(group, trx.id, { label: e.target.value })} />
                                </Field>
                              </div>

                              <div className="nso-v3-gap-group">
                                <span className="nso-v3-gap-heading">Gap Finding</span>
                                <div className="nso-v3-gap-grid">
                                  <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={isLearning}
                                    className={`nso-v3-gap-option ${isLearning ? 'active learning' : ''}`}
                                    onClick={() => {
                                      const nextLearning = !isLearning;
                                      const nextGap = formatTransactionGapFinding(nextLearning, isNonLearning);
                                      const nextCorr = computeTransactionCorrection(nextLearning, isNonLearning, trx.correction);
                                      updateTransaction(group, trx.id, { gapFinding: nextGap, correction: nextCorr });
                                    }}
                                  >
                                    <span className="nso-v3-gap-box" aria-hidden="true">
                                      <Check size={12} strokeWidth={3} />
                                    </span>
                                    <span>Learning</span>
                                  </button>
                                  <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={isNonLearning}
                                    className={`nso-v3-gap-option ${isNonLearning ? 'active non-learning' : ''}`}
                                    onClick={() => {
                                      const nextNonLearning = !isNonLearning;
                                      const nextGap = formatTransactionGapFinding(isLearning, nextNonLearning);
                                      const nextCorr = computeTransactionCorrection(isLearning, nextNonLearning, trx.correction);
                                      updateTransaction(group, trx.id, { gapFinding: nextGap, correction: nextCorr });
                                    }}
                                  >
                                    <span className="nso-v3-gap-box" aria-hidden="true">
                                      <Check size={12} strokeWidth={3} />
                                    </span>
                                    <span>Non Learning</span>
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-2 compact-transaction-fields">
                                <Field label="Catatan">
                                  <textarea value={trx.keterangan === '-' ? '' : trx.keterangan} placeholder="Catatan transaksi..." onChange={(e) => updateTransaction(group, trx.id, { keterangan: e.target.value })} />
                                </Field>
                                <Field label="Koreksi">
                                  <textarea value={trx.correction === '-' ? '' : trx.correction} placeholder="Tindakan koreksi..." onChange={(e) => updateTransaction(group, trx.id, { correction: e.target.value })} />
                                </Field>
                              </div>

                              {showQuickTeamProducts ? (
                                <div className="nso-v3-prod-section">
                                  <div className="nso-v3-prod-head">
                                    <b style={{ fontSize: 12.5, color: '#0f172a' }}>Produk ({trx.products.length})</b>
                                    <button type="button" className="nso-v3-icon-btn soft-green compact" onClick={() => addProduct(group, trx.id)}>
                                      <Plus size={13} />
                                      <span>Produk</span>
                                    </button>
                                  </div>
                                  <div className="nso-v3-prod-list">
                                    {trx.products.map((prd) => {
                                      const isEditingProd = editingTrxProductId === prd.id;
                                      return (
                                        <div className={`nso-v3-prod-card ${isEditingProd ? 'editing' : ''}`} key={prd.id}>
                                          <div className="nso-v3-prod-main">
                                            <button
                                              type="button"
                                              className="nso-v3-prod-info"
                                              onClick={() => setEditingTrxProductId(isEditingProd ? null : prd.id)}
                                              title="Tap untuk ganti produk"
                                            >
                                              <span className="nso-v3-prod-name">{prd.product || 'Pilih produk'}</span>
                                              <span className="nso-v3-prod-meta">
                                                <span>{prd.category || '-'}{prd.article ? ` • ${prd.article}` : ''}</span>
                                                <span className="nso-v3-prod-swap-hint">{isEditingProd ? '• Tutup' : '• Ganti'}</span>
                                              </span>
                                            </button>

                                            <div className="nso-v3-prod-controls">
                                              <div className="lo-stepper">
                                                <button
                                                  type="button"
                                                  className="lo-step-btn"
                                                  aria-label="Kurangi qty"
                                                  disabled={(prd.qty || 1) <= 1}
                                                  onClick={() => updateProduct(group, trx.id, prd.id, { qty: Math.max(1, (prd.qty || 1) - 1) })}
                                                >
                                                  <Minus size={13} strokeWidth={2.5} />
                                                </button>
                                                <input
                                                  className="lo-qty-input"
                                                  aria-label="Qty produk"
                                                  inputMode="numeric"
                                                  value={prd.qty || ''}
                                                  onChange={(e) => {
                                                    const raw = e.target.value.replace(/\D/g, '');
                                                    updateProduct(group, trx.id, prd.id, { qty: raw ? Math.max(1, Number(raw)) : 1 });
                                                  }}
                                                />
                                                <button
                                                  type="button"
                                                  className="lo-step-btn plus"
                                                  aria-label="Tambah qty"
                                                  onClick={() => updateProduct(group, trx.id, prd.id, { qty: (prd.qty || 1) + 1 })}
                                                >
                                                  <Plus size={13} strokeWidth={2.5} />
                                                </button>
                                              </div>
                                              <button
                                                type="button"
                                                className="lo-del-btn"
                                                onClick={() => {
                                                  if (editingTrxProductId === prd.id) setEditingTrxProductId(null);
                                                  deleteProduct(group, trx.id, prd.id);
                                                }}
                                                aria-label="Hapus produk"
                                                title="Hapus produk"
                                              >
                                                <Trash2 size={14} />
                                              </button>
                                            </div>
                                          </div>

                                          {isEditingProd ? (
                                            <ProductSelect
                                              master={productMaster}
                                              value={prd.product}
                                              onChange={(selected) => {
                                                updateProduct(group, trx.id, prd.id, {
                                                  product: selected.name,
                                                  article: selected.article,
                                                  category: selected.category,
                                                });
                                                setEditingTrxProductId(null);
                                              }}
                                            />
                                          ) : null}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}

                    <button type="button" className="nso-v3-add-dashed" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }} onClick={() => addTransactionToGroup(group.id)}>
                      <PlusCircle size={15} />
                      <span>Tambah Transaksi</span>
                    </button>
                  </div>
                </div>
              );
            })() : <p className="muted" style={{ margin: 0, fontSize: 13 }}>Belum ada kelompok.</p>}
          </section>
        ) : null}

        {/* ====================================================================
            PHASE 5: EVIDENCE (1. FOTO -> 2. SUMMARY & CEK -> 3. SISA)
            ==================================================================== */}
        {activePhase === 'closing' ? (
          <section className={`card nso-v2-card nso-v3-phase-stage dir-${phaseDir}`} id="closing" style={{ display: 'grid', gap: 12 }}>
            <div className="nso-v3-seg-tabs cols-3" role="tablist" aria-label="Submenu Evidence">
              <button
                type="button"
                role="tab"
                aria-selected={closingSubTab === 'photos'}
                className={`nso-v3-seg-tab ${closingSubTab === 'photos' ? 'active' : ''}`}
                onClick={() => setClosingSubTab('photos')}
              >
                <Camera size={14} />
                <span>Foto</span>
                <span className="nso-v3-seg-count">{totalPhotosCount}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={closingSubTab === 'summary'}
                className={`nso-v3-seg-tab ${closingSubTab === 'summary' ? 'active' : ''}`}
                onClick={() => setClosingSubTab('summary')}
              >
                <ClipboardList size={14} />
                <span>Summary</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={closingSubTab === 'leftover'}
                className={`nso-v3-seg-tab ${closingSubTab === 'leftover' ? 'active' : ''}`}
                onClick={() => setClosingSubTab('leftover')}
              >
                <Package size={14} />
                <span>Sisa</span>
                <span className="nso-v3-seg-count">{leftoverCount}</span>
              </button>
            </div>

            {/* SUB-TAB 1: FOTO */}
            {closingSubTab === 'photos' ? (
              <div className="nso-v2-photo-panel">
                <div className="nso-v3-bucket-grid" role="tablist" aria-label="Kategori Foto">
                  <button type="button" className={`nso-v3-bucket ${photoBucket === 'doc' ? 'active' : ''}`} onClick={() => setPhotoBucket('doc')}>
                    <Images size={16} />
                    <b>Dokumentasi</b>
                    <small>{report.documentationPhotos.length} • 1:1</small>
                  </button>
                  <button type="button" className={`nso-v3-bucket ${photoBucket === 'layout' ? 'active' : ''}`} onClick={() => setPhotoBucket('layout')}>
                    <LayoutGrid size={16} />
                    <b>Layout</b>
                    <small>{report.layoutCounterPhotos.length} • 3:4</small>
                  </button>
                  <button type="button" className={`nso-v3-bucket ${photoBucket === 'planogram' ? 'active' : ''}`} onClick={() => setPhotoBucket('planogram')}>
                    <Grid3x3 size={16} />
                    <b>Planogram</b>
                    <small>{report.planogramPhotos.length} • 3:4</small>
                  </button>
                </div>

                {photoBucket === 'doc' ? (
                  <PhotoBucketPanel
                    id="documentation"
                    title="Dokumentasi Preparation & Simulasi"
                    storeId={report.id}
                    photos={report.documentationPhotos}
                    aspect="square"
                    onAdd={(urls) => patch((r) => ({ ...r, documentationPhotos: [...r.documentationPhotos, ...urls] }))}
                    onReplace={(index, url) =>
                      patch((r) => {
                        const oldUrl = r.documentationPhotos[index];
                        return {
                          ...r,
                          documentationPhotos: r.documentationPhotos.map((item, i) => (i === index ? url : item)),
                          deletedPhotoUrls:
                            oldUrl && oldUrl !== url
                              ? Array.from(new Set([...(r.deletedPhotoUrls ?? []), oldUrl]))
                              : r.deletedPhotoUrls,
                        };
                      })
                    }
                    onMove={(from, to) =>
                      patch((r) => {
                        const next = [...r.documentationPhotos];
                        if (from < 0 || to < 0 || from >= next.length || to >= next.length) return r;
                        const [moved] = next.splice(from, 1);
                        next.splice(to, 0, moved);
                        return { ...r, documentationPhotos: next };
                      })
                    }
                    onDelete={(index) =>
                      patch((r) => {
                        const removed = r.documentationPhotos[index];
                        return {
                          ...r,
                          documentationPhotos: r.documentationPhotos.filter((_, i) => i !== index),
                          deletedPhotoUrls: removed ? Array.from(new Set([...(r.deletedPhotoUrls ?? []), removed])) : r.deletedPhotoUrls
                        };
                      })
                    }
                  />
                ) : null}

                {photoBucket === 'layout' ? (
                  <PhotoBucketPanel
                    id="layout"
                    title="Layout Counter"
                    storeId={report.id}
                    photos={report.layoutCounterPhotos}
                    aspect="portrait"
                    onAdd={(urls) => patch((r) => ({ ...r, layoutCounterPhotos: [...r.layoutCounterPhotos, ...urls] }))}
                    onReplace={(index, url) =>
                      patch((r) => {
                        const oldUrl = r.layoutCounterPhotos[index];
                        return {
                          ...r,
                          layoutCounterPhotos: r.layoutCounterPhotos.map((item, i) => (i === index ? url : item)),
                          deletedPhotoUrls:
                            oldUrl && oldUrl !== url
                              ? Array.from(new Set([...(r.deletedPhotoUrls ?? []), oldUrl]))
                              : r.deletedPhotoUrls,
                        };
                      })
                    }
                    onMove={(from, to) =>
                      patch((r) => {
                        const next = [...r.layoutCounterPhotos];
                        if (from < 0 || to < 0 || from >= next.length || to >= next.length) return r;
                        const [moved] = next.splice(from, 1);
                        next.splice(to, 0, moved);
                        return { ...r, layoutCounterPhotos: next };
                      })
                    }
                    onDelete={(index) =>
                      patch((r) => {
                        const removed = r.layoutCounterPhotos[index];
                        return {
                          ...r,
                          layoutCounterPhotos: r.layoutCounterPhotos.filter((_, i) => i !== index),
                          deletedPhotoUrls: removed ? Array.from(new Set([...(r.deletedPhotoUrls ?? []), removed])) : r.deletedPhotoUrls
                        };
                      })
                    }
                  />
                ) : null}

                {photoBucket === 'planogram' ? (
                  <PhotoBucketPanel
                    id="planogram"
                    title="Display Planogram"
                    storeId={report.id}
                    photos={report.planogramPhotos}
                    aspect="portrait"
                    onAdd={(urls) => patch((r) => ({ ...r, planogramPhotos: [...r.planogramPhotos, ...urls] }))}
                    onReplace={(index, url) =>
                      patch((r) => {
                        const oldUrl = r.planogramPhotos[index];
                        return {
                          ...r,
                          planogramPhotos: r.planogramPhotos.map((item, i) => (i === index ? url : item)),
                          deletedPhotoUrls:
                            oldUrl && oldUrl !== url
                              ? Array.from(new Set([...(r.deletedPhotoUrls ?? []), oldUrl]))
                              : r.deletedPhotoUrls,
                        };
                      })
                    }
                    onMove={(from, to) =>
                      patch((r) => {
                        const next = [...r.planogramPhotos];
                        if (from < 0 || to < 0 || from >= next.length || to >= next.length) return r;
                        const [moved] = next.splice(from, 1);
                        next.splice(to, 0, moved);
                        return { ...r, planogramPhotos: next };
                      })
                    }
                    onDelete={(index) =>
                      patch((r) => {
                        const removed = r.planogramPhotos[index];
                        return {
                          ...r,
                          planogramPhotos: r.planogramPhotos.filter((_, i) => i !== index),
                          deletedPhotoUrls: removed ? Array.from(new Set([...(r.deletedPhotoUrls ?? []), removed])) : r.deletedPhotoUrls
                        };
                      })
                    }
                  />
                ) : null}
              </div>
            ) : null}

            {/* SUB-TAB 2: SUMMARY & CHECKLIST */}
            {closingSubTab === 'summary' ? (
              <div id="summary" style={{ display: 'grid', gap: 12 }}>
                <div style={{ padding: 12, borderRadius: 12, border: '1px solid #e2e8f0', background: '#f8fafc', display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <b style={{ fontSize: 13.5, color: '#0f172a' }}>Checklist Kesiapan</b>
                    <span
                      className="nso-v2-mini-tag"
                      style={
                        readinessIssues.length === 0
                          ? { background: '#dcfce7', color: '#15803d', padding: '3px 8px', fontSize: 11 }
                          : { background: '#fef3c7', color: '#b45309', padding: '3px 8px', fontSize: 11 }
                      }
                    >
                      {readinessIssues.length === 0 ? 'Semua OK' : `${readinessIssues.length} belum OK`}
                    </span>
                  </div>
                  <div className="nso-v3-btn-grid cols-4">
                    <button
                      type="button"
                      className={`nso-v3-icon-btn compact ${report.readinessChecklistEnabled ? 'soft-green' : ''}`}
                      onClick={() => togglePublicLink('readinessChecklistEnabled')}
                    >
                      <Power size={13} />
                      <span>{report.readinessChecklistEnabled ? 'ON' : 'OFF'}</span>
                    </button>
                    <button type="button" className="nso-v3-icon-btn blue compact" onClick={openChecklistQr}>
                      <QrCode size={13} />
                      <span>QR</span>
                    </button>
                    <Link className="nso-v3-icon-btn compact" href={`/checklist/${report.audienceToken}`} target="_blank">
                      <ExternalLink size={13} />
                      <span>Buka</span>
                    </Link>
                    <Link className="nso-v3-icon-btn primary compact" href={`/facilitator/${report.id}/checklist`}>
                      <Settings size={13} />
                      <span>Setting</span>
                    </Link>
                  </div>
                </div>

                {/* Compact Expand-on-Tap Summary List */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <b style={{ fontSize: 13.5, color: '#0f172a' }}>Summary ({report.summaryItems.length} poin)</b>
                  <button
                    type="button"
                    className="nso-v3-icon-btn compact"
                    onClick={() => {
                      const anyOpen = report.summaryItems.some((item) => openSummaryIds[item.id]);
                      setOpenSummaryIds(anyOpen ? {} : Object.fromEntries(report.summaryItems.map((item) => [item.id, true])));
                    }}
                  >
                    {report.summaryItems.some((item) => openSummaryIds[item.id]) ? <ChevronsUp size={13} /> : <ChevronsDown size={13} />}
                    <span>{report.summaryItems.some((item) => openSummaryIds[item.id]) ? 'Tutup' : 'Buka'}</span>
                  </button>
                </div>

                <div className="nso-v3-summary-list">
                  {report.summaryItems.map((item) => {
                    const isOpen = Boolean(openSummaryIds[item.id]);
                    const preview = stripMarkdownPreview(item.keterangan);
                    const filled = Boolean(preview);
                    return (
                      <div className="nso-v3-summary-row" key={item.id}>
                        <button
                          type="button"
                          className="nso-v3-summary-trigger"
                          aria-expanded={isOpen}
                          onClick={() => setOpenSummaryIds((prev) => ({ ...prev, [item.id]: !isOpen }))}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, flex: 1 }}>
                            {filled ? (
                              <CheckCircle2 size={15} style={{ color: '#059669', flexShrink: 0 }} />
                            ) : (
                              <Circle size={15} style={{ color: '#cbd5e1', flexShrink: 0 }} />
                            )}
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <b style={{ display: 'block', fontSize: 13, color: '#0f172a' }}>{item.jenis}</b>
                              {preview ? (
                                <span style={{ display: 'block', fontSize: 11.5, color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 1 }}>
                                  {preview}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <ChevronDown size={15} className={`nso-v3-chevron ${isOpen ? 'open' : ''}`} style={{ color: isOpen ? '#2563eb' : '#64748b', flexShrink: 0 }} />
                        </button>
                        {isOpen ? (
                          <div className="nso-v3-summary-editor">
                            <Field label="Keterangan">
                              <RichTextarea
                                value={item.keterangan}
                                onChange={(value) =>
                                  patch((r) => ({
                                    ...r,
                                    summaryItems: r.summaryItems.map((x) =>
                                      x.id === item.id
                                        ? {
                                            ...x,
                                            keterangan: value,
                                            koreksi:
                                              hasMeaningfulText(value) && !hasMeaningfulText(x.koreksi)
                                                ? SUMMARY_AUTO_CORRECTION
                                                : x.koreksi,
                                            updatedAt: getServerNowIso(),
                                          }
                                        : x
                                    )
                                  }))
                                }
                              />
                            </Field>
                            <Field label="Koreksi">
                              <RichTextarea
                                value={item.koreksi}
                                onChange={(value) =>
                                  patch((r) => ({
                                    ...r,
                                    summaryItems: r.summaryItems.map((x) => (x.id === item.id ? { ...x, koreksi: value, updatedAt: getServerNowIso() } : x))
                                  }))
                                }
                              />
                            </Field>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* SUB-TAB 3: SISA PRODUK */}
            {closingSubTab === 'leftover' ? (
              <div id="leftover" style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'grid', gap: 8 }}>
                  <b style={{ fontSize: 13.5, color: '#0f172a' }}>Sisa Produk ({leftoverCount})</b>
                  <div className="nso-v3-btn-grid cols-3">
                    <button
                      type="button"
                      className={`nso-v3-icon-btn compact ${report.leftoverInputEnabled ? 'soft-green' : ''}`}
                      onClick={() => togglePublicLink('leftoverInputEnabled')}
                    >
                      <Power size={13} />
                      <span>{report.leftoverInputEnabled ? 'Link ON' : 'Link OFF'}</span>
                    </button>
                    <button type="button" className="nso-v3-icon-btn blue compact" onClick={openLeftoverQr}>
                      <QrCode size={13} />
                      <span>QR Sisa</span>
                    </button>
                    <Link className="nso-v3-icon-btn compact" href={`/leftover/${report.audienceToken}`} target="_blank">
                      <ExternalLink size={13} />
                      <span>Buka</span>
                    </Link>
                  </div>
                </div>

                {/* Master Data Quick Search */}
                <div className="nso-v2-search-box" style={{ marginBottom: 0 }}>
                  <div className="nso-v3-btn-grid cols-4" style={{ marginBottom: 8 }}>
                    {(['ALL', 'Beverage', 'Kitchen', 'Grocery'] as const).map((cat) => {
                      const CatIcon = cat === 'ALL' ? Layers : cat === 'Beverage' ? Coffee : cat === 'Kitchen' ? Utensils : ShoppingBag;
                      return (
                        <button
                          type="button"
                          key={cat}
                          className={`nso-v3-icon-btn compact ${leftoverCategoryFilter === cat ? 'primary' : ''}`}
                          onClick={() => setLeftoverCategoryFilter(cat)}
                        >
                          <CatIcon size={12} />
                          <span>{cat === 'ALL' ? 'Semua' : cat}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="nso-v2-search-input-wrap">
                    <Search size={14} style={{ color: '#64748b', flexShrink: 0 }} />
                    <input
                      id="nso-leftover-master-search"
                      type="search"
                      value={leftoverSearchQuery}
                      placeholder="Ketik nama produk atau kode artikel..."
                      onChange={(e) => {
                        setLeftoverSearchQuery(e.target.value);
                        if (leftoverNotice) setLeftoverNotice('');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && leftoverSearchQuery.trim()) {
                          e.preventDefault();
                          if (leftoverSearchResults.length > 0) addLeftoverFromMaster(leftoverSearchResults[0]);
                          else addManualLeftover(leftoverSearchQuery);
                        }
                      }}
                    />
                    {leftoverSearchQuery ? (
                      <button type="button" className="nso-v3-icon-btn square" style={{ width: 26, height: 26 }} onClick={() => setLeftoverSearchQuery('')} aria-label="Hapus pencarian">
                        <X size={13} />
                      </button>
                    ) : null}
                  </div>

                  {leftoverNotice ? (
                    <p style={{ margin: '8px 0 0', fontSize: 12, fontWeight: 700, color: '#047857' }}>✓ {leftoverNotice}</p>
                  ) : null}

                  {(leftoverSearchQuery.trim() || leftoverCategoryFilter !== 'ALL') ? (
                    <div className="nso-v2-suggestions">
                      {leftoverSearchResults.map((item) => {
                        const existingLine = (report.leftoverProducts ?? []).find(
                          (line) =>
                            line.product.trim().toLowerCase() === item.name.trim().toLowerCase() &&
                            (!item.article || !line.article || line.article === item.article)
                        );
                        return (
                          <button type="button" key={item.id} className="nso-v2-suggestion-item" onClick={() => addLeftoverFromMaster(item)}>
                            <div>
                              <b>{item.name}</b>
                              <small>
                                {item.category} • {item.article || '-'}
                                {existingLine ? ` • Qty: ${existingLine.qty || 0}` : ''}
                              </small>
                            </div>
                            <span className={`nso-v3-icon-btn compact ${existingLine ? 'soft-green' : 'primary'}`}>
                              <Plus size={12} />
                              <span>{existingLine ? '1' : 'Tambah'}</span>
                            </span>
                          </button>
                        );
                      })}
                      {leftoverSearchQuery.trim() && leftoverSearchResults.length === 0 ? (
                        <button type="button" className="nso-v2-suggestion-item" onClick={() => addManualLeftover(leftoverSearchQuery)}>
                          <div>
                            <b>Tambah manual &ldquo;{leftoverSearchQuery.trim()}&rdquo;</b>
                            <small>Tidak ada di master data</small>
                          </div>
                          <span className="nso-v3-icon-btn blue compact"><Plus size={12} /><span>Manual</span></span>
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {/* Recorded Leftover List */}
                <div className="nso-v3-prod-list">
                  {(report.leftoverProducts ?? []).length === 0 ? (
                    <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Belum ada sisa produk dicatat.</p>
                  ) : null}
                  {(report.leftoverProducts ?? []).map((item) => {
                    const isEditing = editingLeftoverId === item.id;
                    return (
                      <div className={`nso-v3-prod-card ${isEditing ? 'editing' : ''}`} key={item.id}>
                        <div className="nso-v3-prod-main">
                          <button
                            type="button"
                            className="nso-v3-prod-info"
                            onClick={() => setEditingLeftoverId(isEditing ? null : item.id)}
                            title="Tap untuk ganti produk"
                          >
                            <span className="nso-v3-prod-name">{item.product || 'Produk belum dipilih'}</span>
                            <span className="nso-v3-prod-meta">
                              <span>{item.category || '-'}{item.article ? ` • ${item.article}` : ''} • {item.source === 'crew' ? 'Crew' : 'Fasilitator'}</span>
                              <span className="nso-v3-prod-swap-hint">{isEditing ? '• Tutup' : '• Ganti'}</span>
                            </span>
                          </button>

                          <div className="nso-v3-prod-controls">
                            <div className="lo-stepper">
                              <button
                                type="button"
                                className="lo-step-btn"
                                aria-label="Kurangi qty"
                                disabled={(item.qty || 1) <= 1}
                                onClick={() =>
                                  patch((r) => ({
                                    ...r,
                                    leftoverProducts: (r.leftoverProducts ?? []).map((line) =>
                                      line.id === item.id ? { ...line, qty: Math.max(1, (line.qty || 1) - 1), source: 'facilitator', updatedAt: getServerNowIso() } : line
                                    )
                                  }))
                                }
                              >
                                <Minus size={13} strokeWidth={2.5} />
                              </button>
                              <input
                                className="lo-qty-input"
                                aria-label="Qty sisa"
                                inputMode="numeric"
                                value={item.qty || ''}
                                onChange={(event) => {
                                  const raw = event.target.value.replace(/\D/g, '');
                                  patch((r) => ({
                                    ...r,
                                    leftoverProducts: (r.leftoverProducts ?? []).map((line) =>
                                      line.id === item.id ? { ...line, qty: raw ? Math.max(1, Number(raw)) : 0, source: 'facilitator', updatedAt: getServerNowIso() } : line
                                    )
                                  }));
                                }}
                                onBlur={() => {
                                  if (!item.qty || item.qty < 1) {
                                    patch((r) => ({
                                      ...r,
                                      leftoverProducts: (r.leftoverProducts ?? []).map((line) =>
                                        line.id === item.id ? { ...line, qty: 1, source: 'facilitator', updatedAt: getServerNowIso() } : line
                                      )
                                    }));
                                  }
                                }}
                              />
                              <button
                                type="button"
                                className="lo-step-btn plus"
                                aria-label="Tambah qty"
                                onClick={() =>
                                  patch((r) => ({
                                    ...r,
                                    leftoverProducts: (r.leftoverProducts ?? []).map((line) =>
                                      line.id === item.id ? { ...line, qty: (line.qty || 0) + 1, source: 'facilitator', updatedAt: getServerNowIso() } : line
                                    )
                                  }))
                                }
                              >
                                <Plus size={13} strokeWidth={2.5} />
                              </button>
                            </div>
                            <button
                              type="button"
                              className="lo-del-btn"
                              aria-label={`Hapus ${item.product}`}
                              title="Hapus sisa produk"
                              onClick={async () => {
                                const ok = await confirmDialog({
                                  title: 'Hapus Sisa Produk',
                                  message: `Hapus sisa produk "${item.product}"?`,
                                  confirmLabel: 'Hapus',
                                  tone: 'danger',
                                });
                                if (!ok) return;
                                const deletedItem = item;
                                patch((r) => ({
                                  ...r,
                                  leftoverProducts: (r.leftoverProducts ?? []).filter((line) => line.id !== deletedItem.id),
                                  deletedLeftoverIds: Array.from(new Set([...(r.deletedLeftoverIds ?? []), deletedItem.id]))
                                }));
                                showToast({
                                  message: `"${deletedItem.product}" dihapus`,
                                  tone: 'info',
                                  durationMs: 4500,
                                  actionLabel: 'Urungkan',
                                  onAction: () => {
                                    patch((r) => ({
                                      ...r,
                                      leftoverProducts: [deletedItem, ...(r.leftoverProducts ?? [])],
                                      deletedLeftoverIds: (r.deletedLeftoverIds ?? []).filter((idVal) => idVal !== deletedItem.id),
                                    }));
                                  },
                                });
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        {isEditing ? (
                          <ProductSelect
                            master={productMaster}
                            value={item.product}
                            onChange={(selected) => {
                              patch((r) => ({
                                ...r,
                                leftoverProducts: (r.leftoverProducts ?? []).map((line) =>
                                  line.id === item.id
                                    ? { ...line, product: selected.name, article: selected.article, category: selected.category, source: 'facilitator', updatedAt: getServerNowIso() }
                                    : line
                                )
                              }));
                              setEditingLeftoverId(null);
                            }}
                          />
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </section>
        ) : null}
      </div>

      {/* UNIFIED QR HUB MODAL */}
      {showQrHub ? (
        <div className="modal-backdrop" onClick={() => setShowQrHub(false)}>
          <div className="modal-card" style={{ width: 'min(480px, 100%)', padding: 16, display: 'grid', gap: 12 }} onClick={(e) => e.stopPropagation()}>
            <div className="nso-v3-modal-head">
              <div className="nso-v3-modal-title">
                <span className="nso-v3-modal-eyebrow">QR Live</span>
                <h2>{report.storeName}</h2>
              </div>
              <button type="button" className="nso-v3-icon-btn square" onClick={() => setShowQrHub(false)} aria-label="Tutup">
                <X size={16} />
              </button>
            </div>

            <div className="nso-v3-qr-list">
              <div className="nso-v3-qr-row active">
                <div className="nso-v3-qr-info">
                  <span className="nso-v3-qr-icon"><Users size={16} /></span>
                  <div className="nso-v3-qr-text">
                    <b>QR Peserta</b>
                    <span>Profil &amp; foto crew</span>
                  </div>
                </div>
                <div className="nso-v3-qr-actions">
                  <Link
                    className="nso-v3-icon-btn compact"
                    href={`/audience/${report.audienceToken}`}
                    target="_blank"
                    title="Buka link peserta"
                    aria-label="Buka link peserta"
                    style={{ width: 32, padding: 0 }}
                  >
                    <ExternalLink size={13} />
                  </Link>
                  <button
                    type="button"
                    className="nso-v3-icon-btn primary compact nso-v3-qr-btn"
                    onClick={() => { setShowQrHub(false); openAudienceQr(); }}
                  >
                    <QrCode size={13} />
                    <span>QR</span>
                  </button>
                </div>
              </div>

              <div className={`nso-v3-qr-row ${activeGroup ? 'active' : ''}`}>
                <div className="nso-v3-qr-info">
                  <span className="nso-v3-qr-icon"><Timer size={16} /></span>
                  <div className="nso-v3-qr-text">
                    <b>QR Timer Customer</b>
                    <span className={activeGroup ? 'is-on' : ''}>
                      {activeGroup ? `Aktif • ${activeGroup.title}` : selectedSpeedGroup ? `${selectedSpeedGroup.title} • Nonaktif` : 'Aktifkan di Team'}
                    </span>
                  </div>
                </div>
                <div className="nso-v3-qr-actions">
                  {(activeGroup ?? selectedSpeedGroup) ? (
                    <button
                      type="button"
                      className="nso-v3-icon-btn primary compact nso-v3-qr-btn"
                      onClick={() => {
                        const target = activeGroup ?? selectedSpeedGroup;
                        setShowQrHub(false);
                        if (target) openGroupQr(target);
                      }}
                    >
                      <QrCode size={13} />
                      <span>QR</span>
                    </button>
                  ) : null}
                </div>
              </div>

              <div className={`nso-v3-qr-row ${report.readinessChecklistEnabled ? 'active' : ''}`}>
                <div className="nso-v3-qr-info">
                  <span className="nso-v3-qr-icon"><ClipboardCheck size={16} /></span>
                  <div className="nso-v3-qr-text">
                    <b>QR Checklist</b>
                    <span className={report.readinessChecklistEnabled ? 'is-on' : ''}>
                      {report.readinessChecklistEnabled ? 'Link Aktif' : 'Link Nonaktif'}
                    </span>
                  </div>
                </div>
                <div className="nso-v3-qr-actions">
                  <button
                    type="button"
                    className={`nso-v3-icon-btn compact nso-v3-toggle-btn ${report.readinessChecklistEnabled ? 'soft-green' : ''}`}
                    onClick={() => togglePublicLink('readinessChecklistEnabled')}
                  >
                    <Power size={12} />
                    <span>{report.readinessChecklistEnabled ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    className="nso-v3-icon-btn primary compact nso-v3-qr-btn"
                    onClick={() => { setShowQrHub(false); openChecklistQr(); }}
                  >
                    <QrCode size={13} />
                    <span>QR</span>
                  </button>
                </div>
              </div>

              <div className={`nso-v3-qr-row ${report.leftoverInputEnabled ? 'active' : ''}`}>
                <div className="nso-v3-qr-info">
                  <span className="nso-v3-qr-icon"><Package size={16} /></span>
                  <div className="nso-v3-qr-text">
                    <b>QR Sisa Produk</b>
                    <span className={report.leftoverInputEnabled ? 'is-on' : ''}>
                      {report.leftoverInputEnabled ? 'Link Aktif' : 'Link Nonaktif'}
                    </span>
                  </div>
                </div>
                <div className="nso-v3-qr-actions">
                  <button
                    type="button"
                    className={`nso-v3-icon-btn compact nso-v3-toggle-btn ${report.leftoverInputEnabled ? 'soft-green' : ''}`}
                    onClick={() => togglePublicLink('leftoverInputEnabled')}
                  >
                    <Power size={12} />
                    <span>{report.leftoverInputEnabled ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    className="nso-v3-icon-btn primary compact nso-v3-qr-btn"
                    onClick={() => { setShowQrHub(false); openLeftoverQr(); }}
                  >
                    <QrCode size={13} />
                    <span>QR</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* PROGRESS & JUMP-TO-MISSING MODAL */}
      {showProgressModal && progress ? (
        <div className="modal-backdrop" onClick={() => setShowProgressModal(false)}>
          <div className="modal-card" style={{ width: 'min(460px, 100%)', padding: 16, display: 'grid', gap: 10 }} onClick={(e) => e.stopPropagation()}>
            <div className="nso-v3-modal-head">
              <div className="nso-v3-modal-title">
                <span className="nso-v3-modal-eyebrow">Kelengkapan Laporan</span>
                <h2>{progress.percent}% ({progress.completed}/{progress.total})</h2>
              </div>
              <button type="button" className="nso-v3-icon-btn square" onClick={() => setShowProgressModal(false)} aria-label="Tutup">
                <X size={16} />
              </button>
            </div>
            <div style={{ display: 'grid', gap: 6, maxHeight: '55vh', overflowY: 'auto' }}>
              {progress.checks.map((item) => (
                <button key={item.label} type="button" className={`nso-v2-progress-item ${item.ok ? 'done' : 'missing'}`} onClick={() => jumpToItem(item)}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    {item.ok ? <CheckCircle2 size={14} style={{ color: '#059669' }} /> : <Circle size={14} style={{ color: '#d97706' }} />}
                    <span>{item.label}</span>
                  </span>
                  <span style={{ color: item.ok ? '#059669' : '#2563eb', fontWeight: 800, fontSize: 11.5 }}>{item.ok ? 'OK' : 'Isi →'}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {busyLabel ? <div className="global-loading"><span className="spinner large" />{busyLabel}</div> : null}
      {qrModal ? (
        <QrModal
          modal={qrModal}
          report={report}
          onToggleGroupTimer={setGroupTimer}
          onTogglePublicLink={togglePublicLink}
          onClose={() => setQrModal(null)}
        />
      ) : null}

      {editingCrew && typeof document !== 'undefined'
        ? createPortal(
            (() => {
              const crewImageUrl = editingCrew.photoUrl || editingCrew.groomingPhotoUrl;
              const fromParticipant = editingCrew.createdSource === 'audience';
              return (
                <div
                  className="nso-v3-crew-modal-backdrop"
                  role="dialog"
                  aria-modal="true"
                  aria-label={`Edit Crew ${editingCrew.name || 'Baru'}`}
                  onClick={() => setEditingCrewId(null)}
                >
                  <div className="nso-v3-crew-modal-card" onClick={(e) => e.stopPropagation()}>
                    <div className="nso-v3-crew-modal-stripe" aria-hidden="true" />
                    <div className="nso-v3-crew-modal-handle" aria-hidden="true">
                      <span />
                    </div>
                    <div className="nso-v3-crew-modal-body">
                      <div className="nso-v3-crew-modal-head">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="nso-v3-crew-modal-eyebrow-row">
                            <span className="nso-v3-crew-modal-eyebrow">Edit Crew</span>
                            {fromParticipant ? (
                              <span className="nso-v3-crew-source-pill">
                                <CheckCircle2 size={10} />
                                <span>Dari Peserta</span>
                              </span>
                            ) : null}
                          </div>
                          <h2 className="nso-v3-crew-modal-title">{editingCrew.name || 'Crew Baru'}</h2>
                        </div>
                        <button
                          type="button"
                          className="nso-v3-icon-btn square"
                          onClick={() => setEditingCrewId(null)}
                          aria-label="Tutup modal edit crew"
                        >
                          <X size={16} />
                        </button>
                      </div>

                      <div className="nso-v3-crew-photo-panel">
                        {crewImageUrl ? (
                          <SinglePhotoTile
                            photoUrl={crewImageUrl}
                            title={`Foto Crew — ${editingCrew.name || 'Crew'}`}
                            badgeLabel="Foto Crew"
                            storeId={report.id}
                            variant="crew"
                            onReplace={(nextUrl) =>
                              patch((r) => ({
                                ...r,
                                crews: r.crews.map((c) =>
                                  c.id === editingCrew.id
                                    ? { ...c, photoUrl: nextUrl, groomingPhotoUrl: nextUrl, updatedAt: getServerNowIso() }
                                    : c
                                ),
                              }))
                            }
                            onDelete={() =>
                              patch((r) => ({
                                ...r,
                                crews: r.crews.map((c) =>
                                  c.id === editingCrew.id
                                    ? { ...c, photoUrl: '', groomingPhotoUrl: '', updatedAt: getServerNowIso() }
                                    : c
                                ),
                              }))
                            }
                          />
                        ) : (
                          <div className="nso-v3-crew-photo-empty">
                            <User size={24} />
                            <span>Belum ada</span>
                          </div>
                        )}
                        <div className="nso-v3-crew-photo-side">
                          <div className="nso-v3-crew-photo-meta">
                            <b>Foto Crew</b>
                            <span>
                              {crewImageUrl
                                ? 'Tap foto untuk perbesar • Ganti via kamera atau galeri'
                                : 'Upload pasfoto 3:4 lewat kamera atau galeri'}
                            </span>
                          </div>
                          <ImageInput
                            storeId={report.id}
                            label={crewImageUrl ? 'Ganti Foto' : 'Upload Foto'}
                            aspect="portrait"
                            minimal
                            onUploaded={(urls) =>
                              patch((r) => ({
                                ...r,
                                crews: r.crews.map((c) =>
                                  c.id === editingCrew.id
                                    ? { ...c, photoUrl: urls[0], groomingPhotoUrl: urls[0], updatedAt: getServerNowIso() }
                                    : c
                                ),
                              }))
                            }
                          />
                        </div>
                      </div>

                      <div className="nso-v3-crew-form">
                        <div className="nso-v3-crew-field">
                          <label htmlFor="nso-crew-edit-name">Nama Lengkap</label>
                          <input
                            id="nso-crew-edit-name"
                            value={editingCrew.name}
                            placeholder="NAMA LENGKAP"
                            onChange={(e) => {
                              const nextName = e.target.value.toUpperCase();
                              const ts = getServerNowIso();
                              patch((r) => {
                                const prevCrew = r.crews.find((c) => c.id === editingCrew.id);
                                const prevName = prevCrew?.name ?? '';
                                return {
                                  ...r,
                                  crews: r.crews.map((c) =>
                                    c.id === editingCrew.id
                                      ? { ...c, name: nextName, updatedAt: ts }
                                      : c
                                  ),
                                  speedGroups: prevName
                                    ? renameCrewInSpeedGroups(r.speedGroups, prevName, nextName, ts)
                                    : r.speedGroups,
                                };
                              });
                            }}
                          />
                        </div>
                        <div className="nso-v3-crew-form-row2">
                          <div className="nso-v3-crew-field">
                            <label htmlFor="nso-crew-edit-nik">NIK</label>
                            <input
                              id="nso-crew-edit-nik"
                              value={editingCrew.nik}
                              placeholder="Contoh: 2024001"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              onChange={(e) =>
                                patch((r) => ({
                                  ...r,
                                  crews: r.crews.map((c) =>
                                    c.id === editingCrew.id
                                      ? { ...c, nik: e.target.value.replace(/\D/g, ''), updatedAt: getServerNowIso() }
                                      : c
                                  ),
                                }))
                              }
                            />
                          </div>
                          <div className="nso-v3-crew-field">
                            <label htmlFor="nso-crew-edit-level">Level</label>
                            <select
                              id="nso-crew-edit-level"
                              value={editingCrew.level}
                              onChange={(e) =>
                                patch((r) => ({
                                  ...r,
                                  crews: r.crews.map((c) =>
                                    c.id === editingCrew.id
                                      ? { ...c, level: e.target.value as any, updatedAt: getServerNowIso() }
                                      : c
                                  ),
                                }))
                              }
                            >
                              {CREW_LEVELS.map((level) => (
                                <option key={level} value={level}>
                                  {level}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>

                      <div className="nso-v3-crew-modal-footer">
                        <button
                          type="button"
                          className="nso-v3-icon-btn danger compact"
                          onClick={async () => {
                            const ok = await confirmDialog({
                              title: 'Hapus Crew',
                              message: `Hapus crew ${editingCrew.name || 'ini'} dari daftar?`,
                              confirmLabel: 'Hapus',
                              tone: 'danger',
                            });
                            if (!ok) return;
                            const deletedCrew = editingCrew;
                            patch((r) => ({
                              ...r,
                              crews: r.crews.filter((c) => c.id !== deletedCrew.id),
                              deletedCrewIds: Array.from(new Set([...(r.deletedCrewIds ?? []), deletedCrew.id])),
                            }));
                            setEditingCrewId(null);
                            showToast({
                              message: `Crew ${deletedCrew.name || ''} dihapus`.trim(),
                              tone: 'info',
                              durationMs: 5000,
                              actionLabel: 'Urungkan',
                              onAction: () => {
                                patch((r) => ({
                                  ...r,
                                  crews: r.crews.some((c) => c.id === deletedCrew.id)
                                    ? r.crews
                                    : [...r.crews, deletedCrew],
                                  deletedCrewIds: (r.deletedCrewIds ?? []).filter((idVal) => idVal !== deletedCrew.id),
                                }));
                              },
                            });
                          }}
                        >
                          <Trash2 size={14} />
                          <span>Hapus</span>
                        </button>
                        <button
                          type="button"
                          className="nso-v3-icon-btn primary"
                          onClick={() => {
                            triggerHaptic('light');
                            setEditingCrewId(null);
                          }}
                        >
                          <Check size={15} />
                          <span>Selesai</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })(),
            document.body
          )
        : null}
    </main>
  );
}

async function dataUrlToImageFile(dataUrl: string, filename: string): Promise<File> {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  return new File([blob], filename, { type: blob.type || 'image/jpeg' });
}

const SinglePhotoTile = memo(function SinglePhotoTile({
  photoUrl,
  title,
  badgeLabel,
  storeId,
  variant,
  onReplace,
  onDelete,
}: {
  photoUrl: string;
  title: string;
  badgeLabel: string;
  storeId: string;
  variant: 'cover' | 'crew';
  onReplace: (nextUrl: string) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  const displayUrl = resolveDriveUrl(photoUrl) || photoUrl;

  useEffect(() => {
    if (!previewOpen) return;
    setZoomed(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewOpen]);

  async function handleSaveEdited(editedDataUrl: string) {
    setEditing(false);
    if (!editedDataUrl) return;
    if (!editedDataUrl.startsWith('data:image')) {
      onReplace(editedDataUrl);
      return;
    }
    setUploading(true);
    try {
      const file = await dataUrlToImageFile(editedDataUrl, `nso-${variant}-${Date.now()}.jpg`);
      const uploadedUrl = await uploadMedia(file, storeId);
      if (!uploadedUrl || uploadedUrl.length < 10) throw new Error('URL hasil upload foto kosong.');
      onReplace(uploadedUrl);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal menyimpan hasil edit foto.', 'error', 4200);
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <div className={`nso-v3-photo-tile nso-v3-single-tile ${variant}`}>
        <button
          type="button"
          className="nso-v3-photo-tap"
          onClick={() => setPreviewOpen(true)}
          title="Klik untuk perbesar foto"
          aria-label={`Perbesar ${title}`}
        >
          <img src={displayUrl} alt={title} />
        </button>

        <button
          type="button"
          className="nso-v3-photo-corner-btn edit"
          disabled={uploading}
          onClick={(e) => {
            e.stopPropagation();
            setEditing(true);
          }}
          title="Edit foto"
          aria-label={`Edit ${title}`}
        >
          <Pencil size={14} strokeWidth={2.3} />
        </button>

        <button
          type="button"
          className="nso-v3-photo-corner-btn delete"
          disabled={uploading}
          onClick={async (e) => {
            e.stopPropagation();
            const ok = await confirmDialog({
              title: 'Hapus Foto',
              message: `Hapus ${title}?`,
              confirmLabel: 'Hapus',
              tone: 'danger',
            });
            if (!ok) return;
            setPreviewOpen(false);
            onDelete();
            showToast('Foto dihapus', 'info', 2000);
          }}
          title="Hapus foto"
          aria-label={`Hapus ${title}`}
        >
          <Trash2 size={14} strokeWidth={2.3} />
        </button>

        {uploading ? (
          <div className="nso-v3-photo-saving">
            <Loader2 size={20} className="ct-spin" />
            <span>Menyimpan...</span>
          </div>
        ) : null}
      </div>

      {previewOpen && typeof document !== 'undefined'
        ? createPortal(
            <div className="nso-v3-lightbox" role="dialog" aria-modal="true" aria-label={`Preview ${title}`} onClick={() => setPreviewOpen(false)}>
              <div className="nso-v3-lightbox-head" onClick={(e) => e.stopPropagation()}>
                <div className="nso-v3-lightbox-title">
                  <b>{title}</b>
                  <span>Tap gambar untuk {zoomed ? 'perkecil' : 'perbesar'}</span>
                </div>
                <div className="nso-v3-lightbox-actions">
                  <button
                    type="button"
                    className="nso-v3-lb-btn square"
                    onClick={() => setZoomed((v) => !v)}
                    title={zoomed ? 'Perkecil' : 'Perbesar'}
                    aria-label={zoomed ? 'Perkecil gambar' : 'Perbesar gambar'}
                  >
                    {zoomed ? <ZoomOut size={16} /> : <ZoomIn size={16} />}
                  </button>
                  <button
                    type="button"
                    className="nso-v3-lb-btn"
                    onClick={() => {
                      setPreviewOpen(false);
                      setEditing(true);
                    }}
                  >
                    <Pencil size={14} />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className="nso-v3-lb-btn square"
                    onClick={() => setPreviewOpen(false)}
                    aria-label="Tutup preview"
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>

              <div className="nso-v3-lightbox-stage" onClick={() => setPreviewOpen(false)}>
                <img
                  src={displayUrl}
                  alt={title}
                  className={`nso-v3-lightbox-img ${zoomed ? 'zoomed' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomed((v) => !v);
                  }}
                />
              </div>
            </div>,
            document.body
          )
        : null}

      {editing && typeof document !== 'undefined'
        ? createPortal(
            <Suspense
              fallback={
                <div className="nso-v3-lightbox" style={{ alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                  <Loader2 size={26} className="ct-spin" />
                  <span style={{ fontSize: 13, fontWeight: 700 }}>Membuka editor foto...</span>
                </div>
              }
            >
              <PhotoEditModal
                photo={{ id: `nso-${variant}-${storeId}`, photoUrl: displayUrl, caption: title, timestamp: '', gpsLocation: '' }}
                index={0}
                isCa={false}
                badgeLabel={badgeLabel}
                onSave={(updated) => void handleSaveEdited(updated.photoUrl)}
                onClose={() => setEditing(false)}
              />
            </Suspense>,
            document.body
          )
        : null}
    </>
  );
}, (prev, next) =>
  prev.photoUrl === next.photoUrl &&
  prev.title === next.title &&
  prev.badgeLabel === next.badgeLabel &&
  prev.storeId === next.storeId &&
  prev.variant === next.variant
);

const PhotoBucketPanel = memo(function PhotoBucketPanel({
  id,
  title,
  storeId,
  photos,
  aspect,
  onAdd,
  onReplace,
  onMove,
  onDelete
}: {
  id: string;
  title: string;
  storeId: string;
  photos: string[];
  aspect: 'portrait' | 'square';
  onAdd: (urls: string[]) => void;
  onReplace: (index: number, url: string) => void;
  onMove?: (from: number, to: number) => void;
  onDelete: (index: number) => void;
}) {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState(false);

  const shortBadge = title.toLowerCase().includes('layout')
    ? 'Layout'
    : title.toLowerCase().includes('planogram')
      ? 'Planogram'
      : 'Dokumentasi';

  useEffect(() => {
    if (previewIndex === null) return;
    setZoomed(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewIndex(null);
      else if (e.key === 'ArrowLeft') setPreviewIndex((curr) => (curr !== null && curr > 0 ? curr - 1 : curr));
      else if (e.key === 'ArrowRight') setPreviewIndex((curr) => (curr !== null && curr < photos.length - 1 ? curr + 1 : curr));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewIndex, photos.length]);

  async function handleSaveEditedPhoto(index: number, editedDataUrl: string) {
    setEditingIndex(null);
    if (!editedDataUrl) return;
    if (!editedDataUrl.startsWith('data:image')) {
      onReplace(index, editedDataUrl);
      return;
    }
    setUploadingIndex(index);
    try {
      const file = await dataUrlToImageFile(editedDataUrl, `nso-edit-${Date.now()}.jpg`);
      const uploadedUrl = await uploadMedia(file, storeId);
      if (!uploadedUrl || uploadedUrl.length < 10) throw new Error('URL hasil upload foto kosong.');
      onReplace(index, uploadedUrl);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal menyimpan hasil edit foto.', 'error', 4200);
    } finally {
      setUploadingIndex(null);
    }
  }

  const editingPhotoUrl =
    editingIndex !== null && photos[editingIndex]
      ? resolveDriveUrl(photos[editingIndex]) || photos[editingIndex]
      : '';

  const previewPhotoUrl =
    previewIndex !== null && photos[previewIndex]
      ? resolveDriveUrl(photos[previewIndex]) || photos[previewIndex]
      : '';

  return (
    <div id={id} style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <b style={{ fontSize: 14, color: '#0f172a' }}>{title}</b>
          <div style={{ fontSize: 12, color: '#64748b' }}>{photos.length} foto • Rasio {aspect === 'square' ? '1:1' : '3:4'}</div>
        </div>
        <ImageInput storeId={storeId} label="+ Tambah Foto" multiple aspect={aspect} onUploaded={onAdd} />
      </div>

      {photos.length === 0 ? (
        <div style={{ padding: 22, borderRadius: 12, border: '1.5px dashed #cbd5e1', background: '#f8fafc', textAlign: 'center', color: '#64748b', fontSize: 12.5 }}>
          Belum ada foto. Klik ikon kamera atau galeri di atas.
        </div>
      ) : (
        <div className="nso-v3-photo-grid">
          {photos.map((photo, index) => {
            const displayUrl = resolveDriveUrl(photo) || photo;
            const isSavingThis = uploadingIndex === index;
            return (
              <div className={`nso-v3-photo-tile ${aspect === 'square' ? 'square' : ''}`} key={`${photo}-${index}`}>
                <button
                  type="button"
                  className="nso-v3-photo-tap"
                  onClick={() => setPreviewIndex(index)}
                  title="Klik untuk perbesar foto"
                  aria-label={`Perbesar foto ${index + 1}`}
                >
                  <img src={displayUrl} alt={`${title} ${index + 1}`} />
                </button>

                <button
                  type="button"
                  className="nso-v3-photo-corner-btn edit"
                  disabled={isSavingThis}
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingIndex(index);
                  }}
                  title="Edit foto"
                  aria-label={`Edit foto ${index + 1}`}
                >
                  <Pencil size={14} strokeWidth={2.3} />
                </button>

                <button
                  type="button"
                  className="nso-v3-photo-corner-btn delete"
                  disabled={isSavingThis}
                  onClick={async (e) => {
                    e.stopPropagation();
                    const ok = await confirmDialog({
                      title: 'Hapus Foto',
                      message: `Hapus foto ke-${index + 1} dari ${title}?`,
                      confirmLabel: 'Hapus',
                      tone: 'danger',
                    });
                    if (!ok) return;
                    if (previewIndex === index) setPreviewIndex(null);
                    onDelete(index);
                    showToast('Foto dihapus', 'info', 2000);
                  }}
                  title="Hapus foto"
                  aria-label={`Hapus foto ${index + 1}`}
                >
                  <Trash2 size={14} strokeWidth={2.3} />
                </button>

                {onMove && photos.length > 1 ? (
                  <div className="nso-v3-photo-reorder-bar">
                    <div className="nso-v3-photo-order-pill" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="nso-v3-photo-order-btn"
                        disabled={isSavingThis || index === 0}
                        onClick={() => {
                          triggerHaptic('light');
                          onMove(index, index - 1);
                        }}
                        title="Geser foto ke kiri"
                        aria-label={`Geser foto ${index + 1} ke kiri`}
                      >
                        <ChevronLeft size={13} strokeWidth={2.4} />
                      </button>
                      <span className="nso-v3-photo-order-num">#{index + 1}</span>
                      <button
                        type="button"
                        className="nso-v3-photo-order-btn"
                        disabled={isSavingThis || index >= photos.length - 1}
                        onClick={() => {
                          triggerHaptic('light');
                          onMove(index, index + 1);
                        }}
                        title="Geser foto ke kanan"
                        aria-label={`Geser foto ${index + 1} ke kanan`}
                      >
                        <ChevronRight size={13} strokeWidth={2.4} />
                      </button>
                    </div>
                  </div>
                ) : null}

                {isSavingThis ? (
                  <div className="nso-v3-photo-saving">
                    <Loader2 size={20} className="ct-spin" />
                    <span>Menyimpan...</span>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {/* Full-Screen Image Lightbox (Portaled to document.body so fixed inset:0 ALWAYS covers full viewport!) */}
      {previewIndex !== null && previewPhotoUrl && typeof document !== 'undefined'
        ? createPortal(
            <div className="nso-v3-lightbox" role="dialog" aria-modal="true" aria-label={`Preview ${title}`} onClick={() => setPreviewIndex(null)}>
              <div className="nso-v3-lightbox-head" onClick={(e) => e.stopPropagation()}>
                <div className="nso-v3-lightbox-title">
                  <b>{title}</b>
                  <span>Foto {previewIndex + 1} dari {photos.length}</span>
                </div>
                <div className="nso-v3-lightbox-actions">
                  <button
                    type="button"
                    className="nso-v3-lb-btn square"
                    onClick={() => setZoomed((v) => !v)}
                    title={zoomed ? 'Perkecil' : 'Perbesar'}
                    aria-label={zoomed ? 'Perkecil gambar' : 'Perbesar gambar'}
                  >
                    {zoomed ? <ZoomOut size={16} /> : <ZoomIn size={16} />}
                  </button>
                  <button
                    type="button"
                    className="nso-v3-lb-btn"
                    onClick={() => {
                      const targetIdx = previewIndex;
                      setPreviewIndex(null);
                      setEditingIndex(targetIdx);
                    }}
                  >
                    <Pencil size={14} />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className="nso-v3-lb-btn square"
                    onClick={() => setPreviewIndex(null)}
                    aria-label="Tutup preview"
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>

              <div className="nso-v3-lightbox-stage" onClick={() => setPreviewIndex(null)}>
                <img
                  src={previewPhotoUrl}
                  alt={`${title} ${previewIndex + 1}`}
                  className={`nso-v3-lightbox-img ${zoomed ? 'zoomed' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomed((v) => !v);
                  }}
                />
              </div>

              {photos.length > 1 && previewIndex > 0 ? (
                <button
                  type="button"
                  className="nso-v3-lb-nav prev"
                  aria-label="Foto sebelumnya"
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomed(false);
                    setPreviewIndex((curr) => (curr !== null && curr > 0 ? curr - 1 : curr));
                  }}
                >
                  <ChevronLeft size={20} />
                </button>
              ) : null}

              {photos.length > 1 && previewIndex < photos.length - 1 ? (
                <button
                  type="button"
                  className="nso-v3-lb-nav next"
                  aria-label="Foto berikutnya"
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomed(false);
                    setPreviewIndex((curr) => (curr !== null && curr < photos.length - 1 ? curr + 1 : curr));
                  }}
                >
                  <ChevronRight size={20} />
                </button>
              ) : null}
            </div>,
            document.body
          )
        : null}

      {/* Full Photo Editor Modal (Portaled to document.body so it NEVER clips inside phase card!) */}
      {editingIndex !== null && editingPhotoUrl && typeof document !== 'undefined'
        ? createPortal(
            <Suspense
              fallback={
                <div className="nso-v3-lightbox" style={{ alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                  <Loader2 size={26} className="ct-spin" />
                  <span style={{ fontSize: 13, fontWeight: 700 }}>Membuka editor foto...</span>
                </div>
              }
            >
              <PhotoEditModal
                photo={{ id: `nso-${id}-${editingIndex}`, photoUrl: editingPhotoUrl, caption: title, timestamp: '', gpsLocation: '' }}
                index={editingIndex}
                isCa={false}
                badgeLabel={shortBadge}
                onSave={(updated) => {
                  const targetIdx = editingIndex;
                  void handleSaveEditedPhoto(targetIdx, updated.photoUrl);
                }}
                onClose={() => setEditingIndex(null)}
              />
            </Suspense>,
            document.body
          )
        : null}
    </div>
  );
}, (prev, next) =>
  prev.photos === next.photos &&
  prev.id === next.id &&
  prev.title === next.title &&
  prev.storeId === next.storeId &&
  prev.aspect === next.aspect
);
