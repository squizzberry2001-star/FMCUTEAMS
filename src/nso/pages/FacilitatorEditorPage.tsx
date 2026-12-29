'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { NsoLink as Link, useParams, useSearchParams } from '@nso/routerShim';
import { Camera, ClipboardCheck, Store, Timer, Users } from 'lucide-react';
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
  SpeedMetric
} from '@nso/lib/types';
import { getReport, saveReport } from '@nso/lib/localStore';
import { convex, loadRemoteReport, mergeRemoteAudienceData, subscribeReport, upsertRemoteReport } from '@nso/lib/remoteStore';
import { buildRoleComposition, makeCrew, makeSpeedGroup, makeTransaction, roleSlotsForMode, syncCrewDependentRows } from '@nso/lib/reportDefaults';
import { msToTimer, normalizeStoreName, uid } from '@nso/lib/normalize';
import { calculateSuggestPosition, formatStandard, ICE_TEA_STANDARD_MS, isBaristaOk, isCashierOk, KSK_STANDARD_MS, timerClassName, timerTextToMs } from '@nso/lib/evaluation';
import { exportProductListPdf } from '@nso/lib/productListPdf';
import { DEFAULT_PRODUCT_MASTER } from '@nso/lib/productMaster';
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
  closing: { short: 'Akhir', full: 'Foto, Summary & Sisa' }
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
  const driveIdMatch = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=view&)?id=)([a-zA-Z0-9_-]+)/) || url.match(/drive\.google\.com\/thumbnail\?id=([a-zA-Z0-9_-]+)/);
  if (driveIdMatch && driveIdMatch[1]) return `https://drive.google.com/thumbnail?id=${driveIdMatch[1]}&sz=w2560`;
  if (url.includes('drive.google.com') && url.includes('&sz=')) return url.replace(/&sz=w?\d+/, '&sz=w2560');
  return url;
}

function reportContentSignature(r: ReportData): string {
  return JSON.stringify({ ...r, updatedAt: '' });
}

function productDisplayName(item: ProductMasterItem) {
  return `${item.category} - ${item.name}${item.article ? ` (${item.article})` : ''}`;
}

function MetricToggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className={`metric-toggle ${checked ? 'checked' : ''}`}>
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(event) => { window.navigator?.vibrate?.(40); onChange(event.target.checked); }} />
      <b>{checked ? 'OK' : '-'}</b>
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
  onToggleSop,
  onSave
}: {
  label: string;
  value: string;
  standardMs: number;
  sopChecked: boolean;
  onToggleSop: (checked: boolean) => void;
  onSave: (value: string) => void;
}) {
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(timerTextToMs(value) ?? 0);
  const startRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running) setElapsed(timerTextToMs(value) ?? 0);
  }, [value, running]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      if (startRef.current != null) setElapsed(Date.now() - startRef.current);
    }, 90);
    return () => window.clearInterval(timer);
  }, [running]);

  function start() {
    if (running) return;
    startRef.current = Date.now() - elapsed;
    setRunning(true);
  }

  function stop() {
    if (startRef.current == null) return;
    const total = Date.now() - startRef.current;
    startRef.current = null;
    setElapsed(total);
    setRunning(false);
    onSave(msToTimer(total));
  }

  function reset() {
    startRef.current = null;
    setElapsed(0);
    setRunning(false);
    onSave('');
  }

  const rawStatus = running ? 'running' : timerClassName(value, standardMs);
  const rowTone = rawStatus === 'running' ? 'running' : rawStatus === 'timer-ok' ? 'ok' : rawStatus === 'timer-over' ? 'over' : '';

  return (
    <div className={`nso-v3-stopwatch-row ${rowTone}`}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div>
          <b style={{ fontSize: 13.5, color: '#0f172a' }}>{label}</b>
          <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b' }}>Max {formatStandard(standardMs)}</span>
        </div>
        <label className={`nso-v3-sop-pill ${sopChecked ? 'ok' : ''}`}>
          <input
            type="checkbox"
            checked={sopChecked}
            onChange={(e) => {
              window.navigator?.vibrate?.(40);
              onToggleSop(e.target.checked);
            }}
          />
          <span>{sopChecked ? 'SOP OK' : 'SOP'}</span>
        </label>
      </div>

      <div className="nso-v3-stopwatch-controls">
        <button
          type="button"
          className={`nso-v3-play-btn ${running ? 'running' : ''}`}
          onClick={running ? stop : start}
          title={running ? 'Stop timer' : 'Mulai timer'}
        >
          <span>{running ? '■' : '▶'}</span>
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
          className="nso-v3-icon-btn"
          style={{ width: 34, padding: 0 }}
          onClick={reset}
          title={`Reset waktu ${label}`}
          aria-label={`Reset waktu ${label}`}
        >
          ↺
        </button>
      </div>
    </div>
  );
}

function QrModal({ title, url, onClose }: { title: string; url: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  function copyLink() {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  }
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card qr-modal" onClick={(event) => event.stopPropagation()}>
        <div className="section-header compact-header">
          <h2 style={{ margin: 0, fontSize: 17, color: '#0f172a' }}>{title}</h2>
          <button type="button" className="nso-v3-icon-btn" onClick={onClose}>✕ Tutup</button>
        </div>
        <QRCodeCanvas value={url} size={300} includeMargin />
        <div style={{ display: 'flex', gap: 8, width: '100%' }}>
          <input readOnly value={url} onFocus={(event) => event.currentTarget.select()} style={{ flex: 1, fontSize: 12 }} />
          <button type="button" className="nso-v3-icon-btn blue" onClick={copyLink}>{copied ? '✓ Disalin' : 'Salin'}</button>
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
    <div className="product-search-select">
      <div className="product-search-row">
        <span aria-hidden="true">⌕</span>
        <input
          type="search"
          value={query}
          placeholder="Cari nama produk / kode artikel..."
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <select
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
        <div className="product-suggestion-list">
          {filtered.slice(0, 6).map((item) => (
            <button type="button" key={item.id} onClick={() => { onChange(item); setQuery(''); }}>
              <b>{item.name}</b><small>{item.category} • {item.article || '-'}</small>
            </button>
          ))}
        </div>
      ) : null}
      {normalizedQuery && !filtered.length ? <small className="product-search-empty">Produk tidak ditemukan.</small> : null}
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
  const slots = roleSlotsForMode(group.modeLabel);
  const assignments = group.roleAssignments ?? {};

  function updateSlot(role: GroupRole, roleIndex: number, name: string) {
    const nextAssignments: SpeedAccuracyGroup['roleAssignments'] = {
      Cashier: [...(assignments.Cashier ?? [])],
      Barista: [...(assignments.Barista ?? [])],
      Support: [...(assignments.Support ?? [])]
    };
    const arr = [...(nextAssignments[role] ?? [])];
    arr[roleIndex] = name;
    nextAssignments[role] = arr;
    const teamMembers = Object.values(nextAssignments).flat().filter(Boolean).join('\n');
    onChange({ roleAssignments: nextAssignments, teamMembers, roleComposition: buildRoleComposition(group.modeLabel, nextAssignments) });
  }

  if (!selectableCrews.length) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '8px 10px', borderRadius: 10, border: '1px solid #fde68a', background: '#fffbeb', fontSize: 12 }}>
        <span style={{ color: '#92400e', fontWeight: 600 }}>Belum ada crew untuk dipasang ke role.</span>
        <button type="button" className="nso-v3-icon-btn" onClick={onGoToCrew}>Isi di Fase 2 →</button>
      </div>
    );
  }

  const roleCounter: Partial<Record<GroupRole, number>> = {};
  const roleTotals = slots.reduce<Partial<Record<GroupRole, number>>>((acc, role) => ({ ...acc, [role]: (acc[role] ?? 0) + 1 }), {});

  return (
    <div className="nso-v3-role-chips" aria-label="Pilih crew per role">
      {slots.map((role, slotIndex) => {
        const index = roleCounter[role] ?? 0;
        roleCounter[role] = index + 1;
        const assigned = (assignments[role] ?? [])[index] ?? '';
        const roleTitle = (roleTotals[role] ?? 1) > 1 ? `${role} ${index + 1}` : role;
        return (
          <label key={`${role}-${slotIndex}`} className={`nso-v3-role-chip ${assigned ? '' : 'empty'}`}>
            <span style={{ color: assigned ? '#64748b' : '#b45309', fontWeight: 700 }}>{roleTitle}:</span>
            <select
              aria-label={roleTitle}
              value={assigned}
              onChange={(event) => updateSlot(role, index, event.target.value)}
            >
              <option value="">Pilih Crew</option>
              {selectableCrews.map((crew) => <option key={crew.id} value={crew.name}>{crew.name}</option>)}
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

function BehaviorCrewCard({
  row,
  crewName,
  crewLevel,
  isOpen,
  onToggleOpen,
  onChange
}: {
  row: CrewBehaviorRow;
  crewName: string;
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
    <div className={`nso-v2-accordion ${isOpen ? 'is-open' : ''}`}>
      <div className="nso-v2-accordion-head">
        <button type="button" className="nso-v2-accordion-trigger" onClick={onToggleOpen} aria-expanded={isOpen}>
          <b style={{ fontSize: 13.5, color: '#0f172a' }}>{crewName || '-'}</b>
          {crewLevel ? <span className="nso-v2-code-chip">{crewLevel}</span> : null}
          <span style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b' }}>{isOpen ? '▲' : '▾'}</span>
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <span
            className="nso-v2-mini-tag"
            style={allOk ? { background: '#dcfce7', color: '#15803d', padding: '4px 9px', fontSize: 11.5 } : { padding: '4px 9px', fontSize: 11.5 }}
          >
            {okCount}/{BEHAVIOR_METRICS.length} OK
          </span>
          <button
            type="button"
            className={`nso-v3-icon-btn ${allOk ? '' : 'primary'}`}
            style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}
            onClick={() => setAllMetrics(!allOk)}
          >
            {allOk ? 'Reset' : '✓ OK Semua'}
          </button>
        </div>
      </div>
      {isOpen ? (
        <div className="nso-v2-accordion-body">
          <div className="metric-chip-grid behavior-grid">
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
              <span>Catatan Gap &amp; Koreksi {hasGapNote ? '• Ada catatan' : '(Opsional)'}</span>
              <span>{showGap ? '▲ Tutup' : '▾ Buka'}</span>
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
                        style={active ? { borderColor: '#059669', background: '#ecfdf5', color: '#047857' } : undefined}
                        onClick={() => appendQuickGap(tag)}
                      >
                        {active ? '✓ ' : '+ '}{tag}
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
}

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
  onChange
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
}) {
  const crew = crews.find((item) => item.id === crewId);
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

  return (
    <div className={`speed-test-panel ${hidden ? 'section-hidden' : ''}`}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {showSlotNumber ? (
            <span style={{ fontSize: 11.5, fontWeight: 800, color: '#64748b' }}>Slot {slotIndex + 1}</span>
          ) : null}
          <span
            className="nso-v2-mini-tag"
            style={
              statusOk
                ? { background: '#dcfce7', color: '#15803d', padding: '4px 10px', fontSize: 11.5 }
                : { background: '#f1f5f9', color: '#475569', padding: '4px 10px', fontSize: 11.5 }
            }
          >
            {statusOk ? 'OK' : 'Belum OK'}
          </span>
          {suggestPos ? (
            <span className="nso-v2-code-chip" style={{ background: '#eff6ff', color: '#1d4ed8', borderColor: '#bfdbfe' }}>
              {suggestPos}
            </span>
          ) : null}
        </div>
        <div className="nso-v2-subtabs" style={{ padding: 3 }}>
          <button
            type="button"
            className={`nso-v2-subtab ${role === 'cashier' ? 'active' : ''}`}
            style={{ padding: '5px 11px', fontSize: 11.5 }}
            onClick={() => onRoleChange('cashier')}
          >
            Cashier
          </button>
          <button
            type="button"
            className={`nso-v2-subtab ${role === 'barista' ? 'active' : ''}`}
            style={{ padding: '5px 11px', fontSize: 11.5 }}
            onClick={() => onRoleChange('barista')}
          >
            Barista
          </button>
        </div>
      </div>

      <Field label="Crew">
        <select value={crewId} onChange={(event) => onCrewChange(event.target.value)}>
          <option value="">Pilih Crew</option>
          {crews.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name || item.nik || 'Crew tanpa nama'} ({item.level})
            </option>
          ))}
        </select>
      </Field>

      {!row ? <p className="muted" style={{ margin: 0, fontSize: 12 }}>Pilih crew untuk mulai tes.</p> : null}

      {row && role === 'cashier' ? (
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>8 Indikator Cashier</span>
            <button
              type="button"
              className={`nso-v3-icon-btn ${allCashierOk ? '' : 'primary'}`}
              style={{ height: 30, padding: '0 10px', fontSize: 11.5 }}
              onClick={() => setAllCashierMetrics(!allCashierOk)}
            >
              {allCashierOk ? 'Reset' : '✓ OK Semua'}
            </button>
          </div>
          <div className="metric-chip-grid cashier-grid simple-speed-grid">
            {SPEED_CASHIER_METRICS.map((metric) => (
              <MetricToggle key={metric} label={metric} checked={row.values[metric] === 'Y'} onChange={(checked) => updateMetric(metric, checked)} />
            ))}
          </div>
        </div>
      ) : null}

      {row && role === 'barista' ? (
        <div style={{ display: 'grid', gap: 8 }}>
          <CrewTimerRow
            label="KSK"
            value={row.kskTime}
            standardMs={KSK_STANDARD_MS}
            sopChecked={row.values['KSK Sesuai SOP'] === 'Y'}
            onToggleSop={(checked) => updateMetric('KSK Sesuai SOP', checked)}
            onSave={(value) => onChange({ kskTime: value })}
          />
          <CrewTimerRow
            label="ICE TEA"
            value={row.iceTeaTime}
            standardMs={ICE_TEA_STANDARD_MS}
            sopChecked={row.values['ICE TEA Sesuai SOP'] === 'Y'}
            onToggleSop={(checked) => updateMetric('ICE TEA Sesuai SOP', checked)}
            onSave={(value) => onChange({ iceTeaTime: value })}
          />
        </div>
      ) : null}

      {row ? (
        <div className="nso-v2-gap-details">
          <button
            type="button"
            onClick={() => setShowGap((v) => !v)}
            style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'transparent', border: 0, padding: 0, fontSize: 12, fontWeight: 700, color: '#475569', cursor: 'pointer' }}
          >
            <span>Catatan Gap — {crew?.name || 'Crew'} {hasGapNote ? '• Ada catatan' : '(Opsional)'}</span>
            <span>{showGap ? '▲ Tutup' : '▾ Buka'}</span>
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

  // 5-Phase & Sub-Tab navigation state
  const [activePhase, setActivePhase] = useState<PhaseId>('info');
  const [crewSubTab, setCrewSubTab] = useState<CrewSubTab>('list');
  const [closingSubTab, setClosingSubTab] = useState<ClosingSubTab>('photos');
  const [photoBucket, setPhotoBucket] = useState<PhotoBucket>('doc');

  // Clean UI toggles
  const [infoCompact, setInfoCompact] = useState(false);
  const [parallelSlots, setParallelSlots] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 768 : true));
  const [openSummaryIds, setOpenSummaryIds] = useState<Record<string, boolean>>({});
  const [openTrxIdByGroup, setOpenTrxIdByGroup] = useState<Record<string, string>>({});

  // Modals & quick pickers
  const [qrModal, setQrModal] = useState<{ title: string; url: string } | null>(null);
  const [showQrHub, setShowQrHub] = useState(false);
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [storeSearchQuery, setStoreSearchQuery] = useState('');
  const [leftoverSearchQuery, setLeftoverSearchQuery] = useState('');
  const [leftoverCategoryFilter, setLeftoverCategoryFilter] = useState<'ALL' | ProductCategory>('ALL');
  const [leftoverNotice, setLeftoverNotice] = useState('');
  const [editingLeftoverId, setEditingLeftoverId] = useState<string | null>(null);

  // Team, Crew & Speed state
  const [openCrewIds, setOpenCrewIds] = useState<Record<string, boolean>>({});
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
  const initCompactDoneRef = useRef(false);
  latestReportRef.current = report;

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
      ? { ...synced, general: { ...synced.general, facilitator: loggedName } }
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
    lastSnapshotRef.current = JSON.stringify(synced);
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
      const localNewer = new Date(local.updatedAt).getTime() > new Date(remote.updatedAt).getTime();
      loaded = localNewer ? mergeRemoteAudienceData(local, remote) : mergeRemoteAudienceData(remote, local);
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

  // Flush unsaved debounced edits when leaving page
  useEffect(() => {
    const flushPending = () => {
      if (!hasPendingAutosaveRef.current || !latestReportRef.current) return;
      hasPendingAutosaveRef.current = false;
      const synced = syncCrewDependentRows({
        ...latestReportRef.current,
        updatedAt: new Date().toISOString()
      });
      try { saveReport(synced); } catch { /* ignore */ }
      if (convex) {
        void upsertRemoteReport(synced).catch(() => {});
      }
      lastSnapshotRef.current = JSON.stringify(synced);
    };
    window.addEventListener('beforeunload', flushPending);
    window.addEventListener('pagehide', flushPending);
    return () => {
      window.removeEventListener('beforeunload', flushPending);
      window.removeEventListener('pagehide', flushPending);
      flushPending();
    };
  }, []);

  // Debounced autosave (local first + Firebase Firestore)
  useEffect(() => {
    if (!report) return;
    const snapshot = JSON.stringify(report);
    if (skipAutosaveRef.current) {
      skipAutosaveRef.current = false;
      lastSnapshotRef.current = snapshot;
      hasPendingAutosaveRef.current = false;
      return;
    }
    if (snapshot === lastSnapshotRef.current) return;

    dirtyUntilRef.current = Date.now() + 3000;
    hasPendingAutosaveRef.current = true;

    const timeout = window.setTimeout(async () => {
      hasPendingAutosaveRef.current = false;
      setSyncStatus('saving');
      const synced = syncCrewDependentRows({ ...report, updatedAt: new Date().toISOString() });
      try {
        saveReport(synced);
      } catch (localErr) {
        console.warn('Gagal simpan lokal:', localErr);
      }

      try {
        if (convex) {
          try {
            await upsertRemoteReport(synced);
            setStatus('Tersimpan');
            setSyncStatus('saved');
          } catch (e: any) {
            console.error('Firebase save error:', e);
            const msg = e.message || String(e);
            if (msg.includes('maximum size') || msg.includes('exceeds')) {
              alert('Gagal Sinkronisasi Realtime!\n\nKapasitas laporan melebihi batas (1 MB). Hapus beberapa foto lama agar foto baru tersimpan.');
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
      lastSnapshotRef.current = JSON.stringify(synced);
      const saveDone = Date.now();
      if (dirtyUntilRef.current < saveDone + 1500) {
        dirtyUntilRef.current = saveDone + 1500;
      }
    }, 850);
    return () => window.clearTimeout(timeout);
  }, [report]);

  // Realtime Firestore subscription with active-field & clock-skew protection
  useEffect(() => {
    const unsub = subscribeReport(id, (newData) => {
      const synced = syncCrewDependentRows(newData);
      const isEditingField =
        Date.now() < dirtyUntilRef.current ||
        Boolean(
          typeof document !== 'undefined' &&
            document.activeElement &&
            ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
        );

      setReport((current) => {
        if (!current) return current;
        const currentIsNewer = new Date(current.updatedAt).getTime() > new Date(synced.updatedAt).getTime();
        const merged =
          isEditingField || currentIsNewer
            ? mergeRemoteAudienceData(current, synced)
            : mergeRemoteAudienceData(synced, current);
        if (reportContentSignature(merged) === reportContentSignature(current)) {
          return current;
        }
        skipAutosaveRef.current = true;
        lastSnapshotRef.current = JSON.stringify(merged);
        try { saveReport(merged); } catch { /* ignore */ }
        setStatus('Realtime update');
        setSyncStatus('saved');
        return merged;
      });
    });
    return unsub;
  }, [id]);

  // Merged Master Product Data (custom uploaded + full DEFAULT_PRODUCT_MASTER, deduplicated)
  const productMaster = useMemo(() => {
    const existing = report?.productMaster?.length ? report.productMaster : DEFAULT_PRODUCT_MASTER;
    const seenIds = new Set<string>();
    const seenKeys = new Set<string>();
    const merged: ProductMasterItem[] = [];
    for (const item of [...existing, ...DEFAULT_PRODUCT_MASTER]) {
      const key = `${item.category.toLowerCase()}::${(item.article || '').trim()}::${item.name.trim().toLowerCase()}`;
      if (seenIds.has(item.id) || seenKeys.has(key)) continue;
      seenIds.add(item.id);
      seenKeys.add(key);
      merged.push(item);
    }
    return merged;
  }, [report?.productMaster]);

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
    patch((r) => ({
      ...r,
      storeName: store.name.toUpperCase(),
      storeKey: store.code.toUpperCase() || normalizeStoreName(store.name),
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
    patch((r) => ({ ...r, behaviorRows: updateArrayItem(r.behaviorRows, crewId, nextRow) }));
  }

  function setAllCrewsBehaviorOk(checkAll: boolean) {
    if (!checkAll && !confirm('Reset checklist behavior semua crew?')) return;
    window.navigator?.vibrate?.(40);
    const fullValues = Object.fromEntries(BEHAVIOR_METRICS.map((m) => [m, checkAll ? 'Y' : 'N'])) as CrewBehaviorRow['values'];
    patch((r) => ({
      ...r,
      behaviorRows: r.behaviorRows.map((row) => ({ ...row, values: { ...fullValues } }))
    }));
  }

  function updateSpeed(crewId: string, nextRow: Partial<CrewSpeedRow>) {
    patch((r) => ({ ...r, speedRows: updateArrayItem(r.speedRows, crewId, nextRow) }));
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
  }

  function deleteSpeedGroup(group: SpeedAccuracyGroup) {
    if (!confirm(`Hapus ${group.title}?`)) return;
    const remainingGroups = report?.speedGroups.filter((item) => item.id !== group.id) ?? [];
    const nextOpenGroupId = remainingGroups.some((item) => item.id === openGroupId)
      ? openGroupId
      : remainingGroups.find((item) => item.timerEnabled)?.id ?? remainingGroups[0]?.id ?? '';

    patch((r) => {
      const speedGroups = r.speedGroups.filter((item) => item.id !== group.id);
      const hasActiveGroup = speedGroups.some((item) => item.id === r.activeSpeedGroupId);
      return {
        ...r,
        activeSpeedGroupId: hasActiveGroup ? r.activeSpeedGroupId : '',
        timerSessionActive: speedGroups.some((item) => item.timerEnabled),
        timers: (r.timers ?? []).filter((t) => t.groupId !== group.id),
        deletedSpeedGroupIds: Array.from(new Set([...(r.deletedSpeedGroupIds ?? []), group.id])),
        speedGroups
      };
    });
    setOpenGroupId(nextOpenGroupId);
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
    const created = makeTransaction(nextNum, undefined, report?.productMaster);
    patch((r) => ({
      ...r,
      speedGroups: r.speedGroups.map((group) =>
        group.id === groupId ? { ...group, transactions: [...group.transactions, created] } : group
      )
    }));
    setOpenTrxIdByGroup((prev) => ({ ...prev, [groupId]: created.id }));
  }

  function updateGroup(groupId: string, nextGroup: Partial<SpeedAccuracyGroup>) {
    patch((r) => ({ ...r, speedGroups: r.speedGroups.map((g) => (g.id === groupId ? { ...g, ...nextGroup } : g)) }));
  }

  function updateTransaction(groupOrId: SpeedAccuracyGroup | string, trxId: string, nextTransaction: Partial<SpeedAccuracyGroup['transactions'][number]>) {
    const groupId = typeof groupOrId === 'string' ? groupOrId : groupOrId.id;
    const hasActualTimeUpdate = Object.prototype.hasOwnProperty.call(nextTransaction, 'actualTime');
    const cleanedActual = hasActualTimeUpdate ? String(nextTransaction.actualTime ?? '').trim() : '';
    const clearedNow = hasActualTimeUpdate && !cleanedActual ? new Date().toISOString() : undefined;

    patch((r) => ({
      ...r,
      timers: clearedNow ? (r.timers ?? []).filter((timer) => timer.transactionId !== trxId) : r.timers,
      speedGroups: r.speedGroups.map((g) => {
        if (g.id !== groupId) return g;
        return {
          ...g,
          transactions: g.transactions.map((trx) => {
            if (trx.id !== trxId) return trx;
            if (!hasActualTimeUpdate) return { ...trx, ...nextTransaction };
            if (!cleanedActual) {
              return {
                ...trx,
                ...nextTransaction,
                actualTime: '',
                capturedAt: undefined,
                capturedByDeviceId: undefined,
                lockedByDeviceId: undefined,
                lockedAt: undefined,
                actualTimeClearedAt: clearedNow
              };
            }
            return { ...trx, ...nextTransaction, actualTimeClearedAt: undefined };
          })
        };
      })
    }));
  }

  function setGroupTimer(groupId: string, enabled: boolean) {
    const group = report?.speedGroups.find((item) => item.id === groupId);
    if (enabled && group && !groupHasCompleteRoles(group)) return;
    patch((r) => ({
      ...r,
      activeSpeedGroupId: enabled ? groupId : '',
      timerSessionActive: enabled,
      speedGroups: r.speedGroups.map((g) => ({ ...g, timerEnabled: enabled && g.id === groupId }))
    }));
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
    updateTransaction(group, trxId, {
      products: [...transaction.products, { id: uid('prd'), product: first.name, article: first.article, category: first.category, qty: 1 }]
    });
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
    const nowIso = new Date().toISOString();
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
    const nowIso = new Date().toISOString();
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
            <Link className="nso-v3-icon-btn" href="/facilitator">← NSO</Link>
            <div className="nso-v3-topbar-title">
              <b>Form NSO</b>
              <span className="nso-v3-topbar-sub">{status}</span>
            </div>
          </div>
        </header>
        <div className="nso-v3-container">
          <section className="card nso-v2-card">
            <p style={{ margin: '0 0 12px', color: '#475569', fontSize: 13.5 }}>{status}</p>
            <Link className="nso-v3-icon-btn" href="/facilitator">← Kembali ke Beranda NSO</Link>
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

  const openAudienceQr = () => setQrModal({ title: 'QR Peserta', url: audienceUrl });
  const openGroupQr = (group: SpeedAccuracyGroup) => setQrModal({ title: `QR Timer ${group.title}`, url: `${timerUrl}?group=${encodeURIComponent(group.id)}` });
  const openChecklistQr = () => setQrModal({ title: 'QR Checklist Kesiapan', url: checklistUrl });
  const openLeftoverQr = () => setQrModal({ title: 'QR Sisa Produk', url: leftoverUrl });

  const syncLabel =
    syncStatus === 'saving' ? 'Menyimpan...'
      : syncStatus === 'error' ? 'Sync error'
        : syncStatus === 'saved' ? 'Tersimpan'
          : status;

  return (
    <main className="app-shell facilitator-app nso-v2-editor nso-v3-page">
      {/* SINGLE UNIFIED 54PX PURE-WHITE STICKY HEADER */}
      <header className="nso-v3-topbar no-print">
        <div className="nso-v3-topbar-left">
          <Link className="nso-v3-icon-btn" href="/facilitator" title="Beranda NSO" aria-label="Kembali ke Beranda NSO">←</Link>
          <div className="nso-v3-topbar-title">
            <b>{report.storeName || 'STORE BARU'}</b>
            <div className="nso-v3-topbar-sub">
              <span className={`nso-v3-dot ${syncStatus}`} />
              <span>{report.general.storeCode ? `${report.general.storeCode} • ` : ''}{syncLabel}</span>
              {activeGroup ? (
                <span style={{ color: '#059669', fontWeight: 800 }}>• LIVE {activeGroup.title.replace('KELOMPOK ', 'K')}</span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="nso-v3-topbar-actions">
          {progress ? (
            <button
              type="button"
              className="nso-v3-icon-btn"
              onClick={() => setShowProgressModal(true)}
              title="Cek kelengkapan form"
            >
              {progress.percent}%
            </button>
          ) : null}
          <button
            type="button"
            className="nso-v3-icon-btn blue"
            onClick={() => setShowQrHub(true)}
            title="Pusat QR Live"
          >
            QR
          </button>
          <Link
            className="nso-v3-icon-btn primary"
            href={`/report/${report.id}?from=form`}
            title="Preview PDF"
          >
            PDF
          </Link>
        </div>
      </header>

      <div className="nso-v3-container">
        {/* SINGLE RESPONSIVE 5-PHASE ICON DOCK (Top Strip on Desktop / Thumb-Zone Bottom Navbar on Mobile) */}
        <nav className="nso-v3-phase-dock no-print" aria-label="Navigasi Section NSO">
          <button
            type="button"
            className={`nso-v3-phase-tab ${activePhase === 'info' ? 'active' : ''}`}
            onClick={() => setActivePhase('info')}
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
            onClick={() => setActivePhase('crew')}
            title={PHASE_META.crew.full}
            aria-current={activePhase === 'crew' ? 'page' : undefined}
          >
            <span className="nso-v3-phase-icon">
              <Users size={19} strokeWidth={activePhase === 'crew' ? 2.3 : 1.9} />
              {report.crews.length > 0 ? <em className="nso-v3-phase-badge">{report.crews.length}</em> : null}
            </span>
            <b>{PHASE_META.crew.short}</b>
          </button>

          <button
            type="button"
            className={`nso-v3-phase-tab ${activePhase === 'speed' ? 'active' : ''}`}
            onClick={() => setActivePhase('speed')}
            title={PHASE_META.speed.full}
            aria-current={activePhase === 'speed' ? 'page' : undefined}
          >
            <span className="nso-v3-phase-icon">
              <ClipboardCheck size={19} strokeWidth={activePhase === 'speed' ? 2.3 : 1.9} />
              {report.crews.length > 0 ? (
                <em className={`nso-v3-phase-badge ${evaluatedCrewCount === report.crews.length ? 'ok' : ''}`}>
                  {evaluatedCrewCount}/{report.crews.length}
                </em>
              ) : null}
            </span>
            <b>{PHASE_META.speed.short}</b>
          </button>

          <button
            type="button"
            className={`nso-v3-phase-tab ${activePhase === 'team' ? 'active' : ''}`}
            onClick={() => setActivePhase('team')}
            title={PHASE_META.team.full}
            aria-current={activePhase === 'team' ? 'page' : undefined}
          >
            <span className="nso-v3-phase-icon">
              <Timer size={19} strokeWidth={activePhase === 'team' ? 2.3 : 1.9} />
              {activeGroup ? (
                <i className="nso-v3-phase-dot live" aria-label="Timer aktif" />
              ) : report.speedGroups.length > 0 ? (
                <em className="nso-v3-phase-badge">{report.speedGroups.length}</em>
              ) : null}
            </span>
            <b>{PHASE_META.team.short}</b>
          </button>

          <button
            type="button"
            className={`nso-v3-phase-tab ${activePhase === 'closing' ? 'active' : ''}`}
            onClick={() => setActivePhase('closing')}
            title={PHASE_META.closing.full}
            aria-current={activePhase === 'closing' ? 'page' : undefined}
          >
            <span className="nso-v3-phase-icon">
              <Camera size={19} strokeWidth={activePhase === 'closing' ? 2.3 : 1.9} />
              {totalPhotosCount > 0 ? <em className="nso-v3-phase-badge">{totalPhotosCount}</em> : null}
            </span>
            <b>{PHASE_META.closing.short}</b>
          </button>
        </nav>

        {/* ====================================================================
            PHASE 1: INFO TOKO & COVER
            ==================================================================== */}
        {activePhase === 'info' ? (
          <section className="card nso-v2-card" id="general" style={{ display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <h2 className="nso-v2-card-title" style={{ margin: 0 }}>Info Toko &amp; Cover</h2>
              <button
                type="button"
                className="nso-v3-icon-btn"
                onClick={() => setInfoCompact((v) => !v)}
              >
                {infoCompact ? 'Edit Info' : 'Ringkas'}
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
                        <button type="button" className="nso-v3-icon-btn" style={{ height: 26, fontSize: 11 }} onClick={() => setStoreSearchQuery('')}>✕</button>
                      ) : null}
                    </div>
                    <div className="nso-v2-search-input-wrap">
                      <span aria-hidden="true" style={{ color: '#64748b' }}>⌕</span>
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
                              <span className="nso-v3-icon-btn soft-green" style={{ height: 26, fontSize: 11 }}>Pakai</span>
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
                    <input required value={report.storeName} onChange={(e) => patch((r) => ({ ...r, storeName: e.target.value.toUpperCase(), storeKey: r.general.storeCode || normalizeStoreName(e.target.value) }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="Kode Toko">
                    <input required value={report.general.storeCode ?? ''} onChange={(e) => patch((r) => ({ ...r, storeKey: e.target.value.toUpperCase(), general: { ...r.general, storeCode: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="Store Leader">
                    <input required value={report.general.storeLeader} onChange={(e) => patch((r) => ({ ...r, general: { ...r.general, storeLeader: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="Store Type">
                    <input required value={report.general.storeType} onChange={(e) => patch((r) => ({ ...r, general: { ...r.general, storeType: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="Area Manager">
                    <input required value={report.general.areaManager} onChange={(e) => patch((r) => ({ ...r, general: { ...r.general, areaManager: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="Regional Manager">
                    <input required value={report.general.regionalManager ?? ''} onChange={(e) => patch((r) => ({ ...r, general: { ...r.general, regionalManager: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="MPA / MPS">
                    <input required value={report.general.mpaMps} onChange={(e) => patch((r) => ({ ...r, general: { ...r.general, mpaMps: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="Tanggal">
                    <input required type="date" value={report.general.date} onChange={(e) => patch((r) => ({ ...r, general: { ...r.general, date: e.target.value } }))} />
                  </Field>
                  <Field label="Fasilitator 1">
                    <input required list="nso-facilitator-options" placeholder="Pilih atau ketik nama..." value={report.general.facilitator} onChange={(e) => patch((r) => ({ ...r, general: { ...r.general, facilitator: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                  <Field label="Fasilitator 2 (Opsional)">
                    <input list="nso-facilitator-options" placeholder="Opsional" value={report.general.facilitator2 ?? ''} onChange={(e) => patch((r) => ({ ...r, general: { ...r.general, facilitator2: e.target.value.toUpperCase() } }))} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} />
                  </Field>
                </div>
              </>
            )}

            {/* Cover Photo Card (Always accessible in 1 tap) */}
            <div className="field">
              <label>Foto Cover</label>
              <div className="cover-upload-box" style={{ background: '#f8fafc', borderColor: '#e2e8f0' }}>
                {report.general.coverPhotoUrl ? (
                  <img src={resolveDriveUrl(report.general.coverPhotoUrl)} alt="Cover" className="cover-thumb" />
                ) : (
                  <div className="cover-thumb empty">Belum Upload</div>
                )}
                <div>
                  <div className={`upload-status ${report.general.coverPhotoUrl ? 'ok' : ''}`}>
                    {report.general.coverPhotoUrl ? 'Cover sudah diupload' : 'Cover belum diupload'}
                  </div>
                  <ImageInput
                    highRes
                    storeId={report.id}
                    label={report.general.coverPhotoUrl ? 'Ganti Cover' : 'Upload Cover'}
                    aspect="original"
                    onUploaded={(urls) => patch((r) => ({ ...r, general: { ...r.general, coverPhotoUrl: urls[0] } }))}
                  />
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* ====================================================================
            PHASE 2: CREW & BEHAVIOR
            ==================================================================== */}
        {activePhase === 'crew' ? (
          <section className="card nso-v2-card" id="crew">
            <div className="nso-v2-card-head">
              <div className="nso-v2-subtabs" role="tablist" aria-label="Submenu Crew">
                <button type="button" role="tab" aria-selected={crewSubTab === 'list'} className={`nso-v2-subtab ${crewSubTab === 'list' ? 'active' : ''}`} onClick={() => setCrewSubTab('list')}>
                  Daftar Crew <span className="nso-v2-count-pill">{report.crews.length}</span>
                </button>
                <button type="button" role="tab" aria-selected={crewSubTab === 'behavior'} className={`nso-v2-subtab ${crewSubTab === 'behavior' ? 'active' : ''}`} onClick={() => setCrewSubTab('behavior')}>
                  Behavior <span className="nso-v2-count-pill">{behaviorDoneCount}/{report.crews.length}</span>
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button type="button" className="nso-v3-icon-btn blue" onClick={openAudienceQr}>QR Peserta</button>
                {crewSubTab === 'list' ? (
                  <button
                    type="button"
                    className="nso-v3-icon-btn primary"
                    onClick={() => {
                      const nextCrew = makeCrew();
                      patch((r) => ({ ...r, crews: [...r.crews, nextCrew] }));
                      setOpenCrewIds((prev) => ({ ...prev, [nextCrew.id]: true }));
                    }}
                  >
                    + Crew
                  </button>
                ) : (
                  <>
                    {orderedBehaviorRows.length > 0 ? (
                      <button
                        type="button"
                        className={`nso-v3-icon-btn ${allCrewsBehaviorOk ? '' : 'primary'}`}
                        onClick={() => setAllCrewsBehaviorOk(!allCrewsBehaviorOk)}
                      >
                        {allCrewsBehaviorOk ? 'Reset Semua' : '✓ Semua Crew OK'}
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
                      {orderedBehaviorRows.some((row) => openBehaviorIds[row.crewId]) ? 'Tutup' : 'Buka'}
                    </button>
                  </>
                )}
              </div>
            </div>

            {crewSubTab === 'list' ? (
              <div className="crew-card-list">
                {report.crews.length === 0 ? (
                  <p className="muted" style={{ margin: 0, fontSize: 13 }}>Belum ada crew. Klik &ldquo;+ Crew&rdquo; atau bagikan &ldquo;QR Peserta&rdquo;.</p>
                ) : null}
                {sortedCrews.map((crew) => {
                  const fromParticipant = crew.createdSource === 'audience';
                  const imageUrl = crew.photoUrl || crew.groomingPhotoUrl;
                  const isOpen = Boolean(openCrewIds[crew.id]);
                  return (
                    <div className={`nso-v2-accordion ${isOpen ? 'is-open' : ''}`} key={crew.id}>
                      <div className="nso-v2-accordion-head">
                        <button
                          type="button"
                          className="nso-v2-accordion-trigger"
                          aria-expanded={isOpen}
                          onClick={() => setOpenCrewIds((prev) => ({ ...prev, [crew.id]: !isOpen }))}
                        >
                          {imageUrl ? (
                            <img className="thumb" style={{ marginBottom: 0, width: 42, height: 42, flexShrink: 0 }} src={resolveDriveUrl(imageUrl)} alt={crew.name} />
                          ) : (
                            <div className="thumb empty-thumb" style={{ marginBottom: 0, width: 42, height: 42, flexShrink: 0 }}>Foto</div>
                          )}
                          <div style={{ minWidth: 0, textAlign: 'left' }}>
                            <b style={{ display: 'block', fontSize: 13.5, color: '#0f172a' }}>{crew.name || 'Crew Baru'}</b>
                            <small style={{ color: '#64748b', fontSize: 12 }}>
                              {crew.nik || 'NIK kosong'} • {crew.level} • {fromParticipant ? 'Peserta' : 'Fasilitator'}
                            </small>
                          </div>
                        </button>
                        <button
                          type="button"
                          className="nso-v3-icon-btn"
                          style={{ height: 30, fontSize: 11.5 }}
                          onClick={() => setOpenCrewIds((prev) => ({ ...prev, [crew.id]: !isOpen }))}
                        >
                          {isOpen ? 'Tutup ▲' : 'Edit ▾'}
                        </button>
                      </div>
                      {isOpen ? (
                        <div className="nso-v2-accordion-body">
                          <div className="grid grid-4">
                            <Field label="Nama"><input value={crew.name} placeholder="NAMA LENGKAP" onChange={(e) => patch((r) => ({ ...r, crews: r.crews.map((c) => (c.id === crew.id ? { ...c, name: e.target.value.toUpperCase() } : c)) }))} /></Field>
                            <Field label="NIK"><input value={crew.nik} placeholder="Contoh: 2024001" inputMode="numeric" pattern="[0-9]*" onChange={(e) => patch((r) => ({ ...r, crews: r.crews.map((c) => (c.id === crew.id ? { ...c, nik: e.target.value.replace(/\D/g, '') } : c)) }))} /></Field>
                            <Field label="Level"><select value={crew.level} onChange={(e) => patch((r) => ({ ...r, crews: r.crews.map((c) => (c.id === crew.id ? { ...c, level: e.target.value as any } : c)) }))}>{CREW_LEVELS.map((level) => <option key={level}>{level}</option>)}</select></Field>
                            <div className="field">
                              <label>Foto</label>
                              {fromParticipant && imageUrl ? <span className="upload-status ok small-status">Dari peserta</span> : null}
                              <ImageInput storeId={report.id} label={imageUrl ? 'Ganti Foto' : 'Upload Foto'} aspect="portrait" existingImageUrl={imageUrl} onUploaded={(urls) => patch((r) => ({ ...r, crews: r.crews.map((c) => (c.id === crew.id ? { ...c, photoUrl: urls[0] } : c)) }))} />
                            </div>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className="nso-v3-icon-btn danger"
                              onClick={() => {
                                if (!confirm(`Hapus crew ${crew.name || 'ini'}?`)) return;
                                patch((r) => ({ ...r, crews: r.crews.filter((c) => c.id !== crew.id), deletedCrewIds: [...(r.deletedCrewIds ?? []), crew.id] }));
                              }}
                            >
                              Hapus Crew
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {orderedBehaviorRows.length === 0 ? <p className="muted" style={{ margin: 0, fontSize: 13 }}>Belum ada crew.</p> : null}
                {orderedBehaviorRows.map((row) => {
                  const c = crewById.get(row.crewId);
                  return (
                    <BehaviorCrewCard
                      key={row.crewId}
                      row={row}
                      crewName={c?.name ?? '-'}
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
            PHASE 3: TES CREW (Kept mounted via section-hidden so active timers NEVER reset!)
            ==================================================================== */}
        <section className={`card nso-v2-card ${activePhase === 'speed' ? '' : 'section-hidden'}`} id="crew-speed">
          <div className="nso-v2-card-head">
            <h2 className="nso-v2-card-title" style={{ margin: 0 }}>Tes Crew</h2>
            <div className="nso-v2-subtabs" style={{ padding: 3 }} aria-label="Mode tampilan slot">
              <button
                type="button"
                className={`nso-v2-subtab ${!parallelSlots ? 'active' : ''}`}
                style={{ padding: '4px 10px', fontSize: 11.5 }}
                onClick={() => setParallelSlots(false)}
              >
                1 Slot
              </button>
              <button
                type="button"
                className={`nso-v2-subtab ${parallelSlots ? 'active' : ''}`}
                style={{ padding: '4px 10px', fontSize: 11.5 }}
                onClick={() => setParallelSlots(true)}
              >
                2 Slot
              </button>
            </div>
          </div>

          {sortedCrews.length > 0 ? (
            <div className="nso-v2-roster-strip" aria-label="Daftar crew">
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
                    <span>{(crew.name || 'Crew').split(' ')[0]}</span>
                    <span className={`nso-v2-mini-tag ${cOk ? 'ok' : ''}`}>C{cOk ? '✓' : '·'}</span>
                    <span className={`nso-v2-mini-tag ${bOk ? 'ok' : ''}`}>B{bOk ? '✓' : '·'}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>Belum ada crew.</p>
              <button type="button" className="nso-v3-icon-btn" onClick={() => setActivePhase('crew')}>Tambah di Fase 2 →</button>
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
                  />
                );
              })}
            </div>
          ) : null}
        </section>

        {/* ====================================================================
            PHASE 4: SIMULASI TEAM (LIVE MISSION CONTROL)
            ==================================================================== */}
        {activePhase === 'team' ? (
          <section className="card nso-v2-card" id="team-speed" style={{ display: 'grid', gap: 12 }}>
            <div className="nso-v2-card-head" style={{ marginBottom: 0 }}>
              <h2 className="nso-v2-card-title" style={{ margin: 0 }}>Simulasi Team</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button
                  type="button"
                  className={`nso-v3-icon-btn ${showQuickTeamProducts ? 'blue' : ''}`}
                  onClick={() => setShowQuickTeamProducts((v) => !v)}
                >
                  {showQuickTeamProducts ? 'Tutup Produk' : 'Produk & Export'}
                </button>
                <button type="button" className="nso-v3-icon-btn primary" onClick={addSpeedGroup}>+ Kelompok</button>
              </div>
            </div>

            {showQuickTeamProducts ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '10px 12px', borderRadius: 12, border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>Alat Produk &amp; Export</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <Link className="nso-v3-icon-btn" href={`/facilitator/${report.id}/products?back=team-speed`}>⚙ Master Produk</Link>
                  <button type="button" className="nso-v3-icon-btn" disabled={Boolean(busyLabel)} onClick={() => void exportUsageExcel()}>Excel Pemakaian</button>
                  <button type="button" className="nso-v3-icon-btn blue" disabled={Boolean(busyLabel)} onClick={() => void printProductList()}>PDF Voucher</button>
                </div>
              </div>
            ) : null}

            {/* Group Selector Tabs */}
            <div className="group-tab-row" style={{ marginTop: 0 }}>
              {report.speedGroups.map((group) => {
                const isSelectedGroup = selectedSpeedGroupId === group.id;
                const recordedCount = group.transactions.filter((t) => t.actualTime).length;
                return (
                  <div key={group.id} className={`group-tab-card ${isSelectedGroup ? 'active' : ''} ${group.timerEnabled ? 'live' : ''}`}>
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
                      ✕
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
                <div className={`card group-card ${isTimerLive ? 'live' : ''}`} style={{ padding: 14, marginTop: 0, display: 'grid', gap: 12 }}>
                  {/* Timer Controls + Mode Select */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {isTimerLive ? (
                        <button type="button" className="nso-v3-icon-btn danger" onClick={() => setGroupTimer(group.id, false)}>■ Stop Timer</button>
                      ) : (
                        <button
                          type="button"
                          className="nso-v3-icon-btn primary"
                          disabled={!rolesComplete}
                          style={!rolesComplete ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
                          title={!rolesComplete ? 'Lengkapi role crew terlebih dahulu' : 'Aktifkan timer customer'}
                          onClick={() => { setOpenGroupId(group.id); setGroupTimer(group.id, true); }}
                        >
                          ▶ Mulai Timer
                        </button>
                      )}
                      <button type="button" className="nso-v3-icon-btn blue" onClick={() => openGroupQr(group)}>QR Customer</button>
                    </div>

                    <select
                      aria-label="Mode kelompok"
                      value={group.modeLabel}
                      onChange={(e) => {
                        const mode = e.target.value;
                        updateGroup(group.id, { modeLabel: mode, roleComposition: buildRoleComposition(mode, group.roleAssignments) });
                      }}
                      style={{ height: 34, padding: '0 10px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#ffffff', fontSize: 12, fontWeight: 700, color: '#0f172a' }}
                    >
                      {GROUP_MODES.map((mode) => <option key={mode}>{mode}</option>)}
                    </select>
                  </div>

                  {/* Inline Clickable Role Chips (Always visible, 1-tap assign!) */}
                  <div style={{ display: 'grid', gap: 6 }}>
                    <InlineRoleChips
                      group={group}
                      report={report}
                      onChange={(patchGroup) => updateGroup(group.id, patchGroup)}
                      onGoToCrew={() => { setActivePhase('crew'); setCrewSubTab('list'); }}
                    />
                    {!rolesComplete && report.crews.length > 0 ? (
                      <small style={{ color: '#b45309', fontSize: 11.5, fontWeight: 600 }}>Pilih semua role crew untuk mengaktifkan tombol Mulai Timer.</small>
                    ) : null}
                  </div>

                  {/* All-Transactions Live Overview (Mission Control) */}
                  <div className="nso-v3-trx-list">
                    {visibleTransactions.map((trx, idx) => {
                      const isOpen = openTrxId === trx.id;
                      const { isLearning, isNonLearning } = parseTransactionGapFinding(trx.gapFinding);
                      const noteSnippet = hasMeaningfulText(trx.keterangan) ? trx.keterangan.trim() : '';
                      return (
                        <div key={trx.id} className={`nso-v3-trx-card ${isOpen ? 'open' : ''}`}>
                          <button
                            type="button"
                            className="nso-v3-trx-head"
                            aria-expanded={isOpen}
                            onClick={() => setOpenTrxIdByGroup((prev) => ({ ...prev, [group.id]: isOpen ? '' : trx.id }))}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                              <span className={`nso-v3-trx-num ${trx.actualTime ? 'recorded' : ''}`}>T{idx + 1}</span>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <b style={{ fontSize: 13, color: '#0f172a' }}>Transaksi {trx.label || idx + 1}</b>
                                  {isLearning ? <span className="nso-v2-mini-tag" style={{ background: '#eff6ff', color: '#1d4ed8' }}>Learning</span> : null}
                                  {isNonLearning ? <span className="nso-v2-mini-tag" style={{ background: '#fff7ed', color: '#c2410c' }}>Non Learning</span> : null}
                                </div>
                                {noteSnippet ? (
                                  <div style={{ fontSize: 11.5, color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 1 }}>
                                    {noteSnippet}
                                  </div>
                                ) : null}
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                              <span
                                style={{
                                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                  fontSize: 13,
                                  fontWeight: 800,
                                  color: trx.actualTime ? '#047857' : '#94a3b8'
                                }}
                              >
                                {trx.actualTime || '--:--'}
                              </span>
                              <span style={{ fontSize: 11, color: '#64748b' }}>{isOpen ? '▲' : '▾'}</span>
                            </div>
                          </button>

                          {isOpen ? (
                            <div className="nso-v3-trx-body">
                              <div className="grid grid-2 compact-transaction-fields">
                                <Field label="Actual Time">
                                  <div style={{ display: 'flex', gap: 6 }}>
                                    <input
                                      style={{ flex: 1 }}
                                      value={trx.actualTime}
                                      placeholder="00:00"
                                      onChange={(e) => updateTransaction(group, trx.id, { actualTime: e.target.value })}
                                    />
                                    {trx.actualTime ? (
                                      <button
                                        type="button"
                                        className="nso-v3-icon-btn"
                                        style={{ width: 38, height: 38, padding: 0 }}
                                        title="Hapus waktu"
                                        onClick={() => updateTransaction(group, trx.id, { actualTime: '' })}
                                      >
                                        ✕
                                      </button>
                                    ) : null}
                                  </div>
                                </Field>
                                <Field label="Label">
                                  <input value={trx.label} onChange={(e) => updateTransaction(group, trx.id, { label: e.target.value })} />
                                </Field>
                              </div>

                              <Field label="Gap Finding">
                                <div className="gap-finding-checkboxes">
                                  <label className={`gap-check-label ${isLearning ? 'active' : ''}`}>
                                    <input
                                      type="checkbox"
                                      checked={isLearning}
                                      onChange={(e) => {
                                        const nextLearning = e.target.checked;
                                        const nextGap = formatTransactionGapFinding(nextLearning, isNonLearning);
                                        const nextCorr = computeTransactionCorrection(nextLearning, isNonLearning, trx.correction);
                                        updateTransaction(group, trx.id, { gapFinding: nextGap, correction: nextCorr });
                                      }}
                                    />
                                    <span>Learning</span>
                                  </label>
                                  <label className={`gap-check-label ${isNonLearning ? 'active' : ''}`}>
                                    <input
                                      type="checkbox"
                                      checked={isNonLearning}
                                      onChange={(e) => {
                                        const nextNonLearning = e.target.checked;
                                        const nextGap = formatTransactionGapFinding(isLearning, nextNonLearning);
                                        const nextCorr = computeTransactionCorrection(isLearning, nextNonLearning, trx.correction);
                                        updateTransaction(group, trx.id, { gapFinding: nextGap, correction: nextCorr });
                                      }}
                                    />
                                    <span>Non Learning</span>
                                  </label>
                                </div>
                              </Field>

                              <div className="grid grid-2 compact-transaction-fields">
                                <Field label="Catatan">
                                  <textarea value={trx.keterangan === '-' ? '' : trx.keterangan} placeholder="Catatan transaksi..." onChange={(e) => updateTransaction(group, trx.id, { keterangan: e.target.value })} />
                                </Field>
                                <Field label="Koreksi">
                                  <textarea value={trx.correction === '-' ? '' : trx.correction} placeholder="Tindakan koreksi..." onChange={(e) => updateTransaction(group, trx.id, { correction: e.target.value })} />
                                </Field>
                              </div>

                              {showQuickTeamProducts ? (
                                <div style={{ paddingTop: 10, borderTop: '1px solid #e2e8f0', display: 'grid', gap: 8 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                    <b style={{ fontSize: 12.5, color: '#0f172a' }}>Produk ({trx.products.length})</b>
                                    <button type="button" className="nso-v3-icon-btn soft-green" style={{ height: 30, fontSize: 11.5 }} onClick={() => addProduct(group, trx.id)}>+ Produk</button>
                                  </div>
                                  {trx.products.map((prd) => (
                                    <div className="nso-v2-leftover-row" key={prd.id}>
                                      <div style={{ flex: 1, minWidth: 200 }}>
                                        <ProductSelect
                                          master={productMaster}
                                          value={prd.product}
                                          onChange={(selected) => updateProduct(group, trx.id, prd.id, { product: selected.name, article: selected.article, category: selected.category })}
                                        />
                                      </div>
                                      <div className="nso-v2-qty-stepper">
                                        <button type="button" onClick={() => updateProduct(group, trx.id, prd.id, { qty: Math.max(1, (prd.qty || 1) - 1) })}>−</button>
                                        <input
                                          aria-label="Qty produk"
                                          inputMode="numeric"
                                          value={prd.qty || ''}
                                          onChange={(e) => {
                                            const raw = e.target.value.replace(/\D/g, '');
                                            updateProduct(group, trx.id, prd.id, { qty: raw ? Math.max(1, Number(raw)) : 1 });
                                          }}
                                        />
                                        <button type="button" onClick={() => updateProduct(group, trx.id, prd.id, { qty: (prd.qty || 1) + 1 })}>+</button>
                                        <button type="button" className="nso-v3-icon-btn danger" style={{ height: 32, padding: '0 9px' }} onClick={() => deleteProduct(group, trx.id, prd.id)}>✕</button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}

                    <button type="button" className="nso-v3-add-dashed" onClick={() => addTransactionToGroup(group.id)}>
                      + Tambah Transaksi
                    </button>
                  </div>
                </div>
              );
            })() : <p className="muted" style={{ margin: 0, fontSize: 13 }}>Belum ada kelompok.</p>}
          </section>
        ) : null}

        {/* ====================================================================
            PHASE 5: PENUTUP (1. FOTO -> 2. SUMMARY & CEK -> 3. SISA)
            ==================================================================== */}
        {activePhase === 'closing' ? (
          <section className="card nso-v2-card" id="closing">
            <div className="nso-v2-card-head">
              <div className="nso-v2-subtabs" role="tablist" aria-label="Submenu Penutup">
                <button
                  type="button"
                  role="tab"
                  aria-selected={closingSubTab === 'photos'}
                  className={`nso-v2-subtab ${closingSubTab === 'photos' ? 'active' : ''}`}
                  onClick={() => setClosingSubTab('photos')}
                >
                  Foto <span className="nso-v2-count-pill">{totalPhotosCount}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={closingSubTab === 'summary'}
                  className={`nso-v2-subtab ${closingSubTab === 'summary' ? 'active' : ''}`}
                  onClick={() => setClosingSubTab('summary')}
                >
                  Summary &amp; Cek
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={closingSubTab === 'leftover'}
                  className={`nso-v2-subtab ${closingSubTab === 'leftover' ? 'active' : ''}`}
                  onClick={() => setClosingSubTab('leftover')}
                >
                  Sisa <span className="nso-v2-count-pill">{leftoverCount}</span>
                </button>
              </div>
            </div>

            {/* SUB-TAB 1: FOTO */}
            {closingSubTab === 'photos' ? (
              <div className="nso-v2-photo-panel">
                <div className="nso-v2-photo-buckets" role="tablist" aria-label="Kategori Foto">
                  <button type="button" className={`nso-v2-bucket-btn ${photoBucket === 'doc' ? 'active' : ''}`} onClick={() => setPhotoBucket('doc')}>
                    <b>Dokumentasi</b>
                    <small>{report.documentationPhotos.length} foto • 1:1</small>
                  </button>
                  <button type="button" className={`nso-v2-bucket-btn ${photoBucket === 'layout' ? 'active' : ''}`} onClick={() => setPhotoBucket('layout')}>
                    <b>Layout Counter</b>
                    <small>{report.layoutCounterPhotos.length} foto • 3:4</small>
                  </button>
                  <button type="button" className={`nso-v2-bucket-btn ${photoBucket === 'planogram' ? 'active' : ''}`} onClick={() => setPhotoBucket('planogram')}>
                    <b>Planogram</b>
                    <small>{report.planogramPhotos.length} foto • 3:4</small>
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
                    onReplace={(index, url) => patch((r) => ({ ...r, documentationPhotos: r.documentationPhotos.map((item, i) => (i === index ? url : item)) }))}
                    onDelete={(index) => patch((r) => ({ ...r, documentationPhotos: r.documentationPhotos.filter((_, i) => i !== index) }))}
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
                    onReplace={(index, url) => patch((r) => ({ ...r, layoutCounterPhotos: r.layoutCounterPhotos.map((item, i) => (i === index ? url : item)) }))}
                    onDelete={(index) => patch((r) => ({ ...r, layoutCounterPhotos: r.layoutCounterPhotos.filter((_, i) => i !== index) }))}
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
                    onReplace={(index, url) => patch((r) => ({ ...r, planogramPhotos: r.planogramPhotos.map((item, i) => (i === index ? url : item)) }))}
                    onDelete={(index) => patch((r) => ({ ...r, planogramPhotos: r.planogramPhotos.filter((_, i) => i !== index) }))}
                  />
                ) : null}
              </div>
            ) : null}

            {/* SUB-TAB 2: SUMMARY & CHECKLIST */}
            {closingSubTab === 'summary' ? (
              <div id="summary" style={{ display: 'grid', gap: 12 }}>
                <div style={{ padding: 12, borderRadius: 12, border: '1px solid #e2e8f0', background: '#f8fafc', display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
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
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <button
                        type="button"
                        className={`nso-v3-icon-btn ${report.readinessChecklistEnabled ? 'soft-green' : ''}`}
                        onClick={() => patch((r) => ({ ...r, readinessChecklistEnabled: !r.readinessChecklistEnabled }))}
                      >
                        {report.readinessChecklistEnabled ? 'Link ON' : 'Link OFF'}
                      </button>
                      <button type="button" className="nso-v3-icon-btn blue" onClick={openChecklistQr}>QR</button>
                      <Link className="nso-v3-icon-btn" href={`/checklist/${report.audienceToken}`} target="_blank">Buka</Link>
                      <Link className="nso-v3-icon-btn primary" href={`/facilitator/${report.id}/checklist`}>Setting</Link>
                    </div>
                  </div>
                  {readinessIssues.length > 0 ? (
                    <div className="readiness-issue-box" style={{ margin: 0 }}>
                      {readinessIssues.slice(0, 5).map((line) => <span key={line}>{line}</span>)}
                    </div>
                  ) : null}
                </div>

                {/* Compact Expand-on-Tap Summary List (Replaces 16 stacked textareas) */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <b style={{ fontSize: 13.5, color: '#0f172a' }}>Summary ({report.summaryItems.length} poin)</b>
                  <button
                    type="button"
                    className="nso-v3-icon-btn"
                    style={{ height: 30, fontSize: 11.5 }}
                    onClick={() => {
                      const anyOpen = report.summaryItems.some((item) => openSummaryIds[item.id]);
                      setOpenSummaryIds(anyOpen ? {} : Object.fromEntries(report.summaryItems.map((item) => [item.id, true])));
                    }}
                  >
                    {report.summaryItems.some((item) => openSummaryIds[item.id]) ? 'Tutup Semua' : 'Buka Semua'}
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
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                            <span style={{ color: filled ? '#059669' : '#94a3b8', fontWeight: 900, fontSize: 13 }}>
                              {filled ? '✓' : '○'}
                            </span>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <b style={{ display: 'block', fontSize: 13, color: '#0f172a' }}>{item.jenis}</b>
                              {preview ? (
                                <span style={{ display: 'block', fontSize: 11.5, color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 1 }}>
                                  {preview}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <span style={{ fontSize: 11.5, fontWeight: 700, color: '#2563eb', flexShrink: 0 }}>
                            {isOpen ? 'Tutup ▲' : 'Edit ▾'}
                          </span>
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
                                        ? { ...x, keterangan: value, koreksi: hasMeaningfulText(value) ? SUMMARY_AUTO_CORRECTION : x.koreksi }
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
                                    summaryItems: r.summaryItems.map((x) => (x.id === item.id ? { ...x, koreksi: value } : x))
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
              <div id="leftover" style={{ display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <b style={{ fontSize: 13.5, color: '#0f172a' }}>Sisa Produk ({leftoverCount})</b>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    <button
                      type="button"
                      className={`nso-v3-icon-btn ${report.leftoverInputEnabled ? 'soft-green' : ''}`}
                      onClick={() => patch((r) => ({ ...r, leftoverInputEnabled: !r.leftoverInputEnabled }))}
                    >
                      {report.leftoverInputEnabled ? 'Link ON' : 'Link OFF'}
                    </button>
                    <button type="button" className="nso-v3-icon-btn blue" onClick={openLeftoverQr}>QR Sisa</button>
                    <Link className="nso-v3-icon-btn" href={`/leftover/${report.audienceToken}`} target="_blank">Buka</Link>
                  </div>
                </div>

                {/* Master Data Quick Search */}
                <div className="nso-v2-search-box" style={{ marginBottom: 0 }}>
                  <div className="nso-v2-search-head">
                    <label htmlFor="nso-leftover-master-search">Tambah dari Master Produk</label>
                    <div className="nso-v2-cat-pills">
                      {(['ALL', 'Beverage', 'Kitchen', 'Grocery'] as const).map((cat) => (
                        <button
                          type="button"
                          key={cat}
                          className={`nso-v2-cat-pill ${leftoverCategoryFilter === cat ? 'active' : ''}`}
                          onClick={() => setLeftoverCategoryFilter(cat)}
                        >
                          {cat === 'ALL' ? 'Semua' : cat}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="nso-v2-search-input-wrap">
                    <span aria-hidden="true" style={{ color: '#64748b' }}>⌕</span>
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
                      <button type="button" className="nso-v3-icon-btn" style={{ height: 26, fontSize: 11 }} onClick={() => setLeftoverSearchQuery('')}>✕</button>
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
                            <span className={`nso-v3-icon-btn ${existingLine ? 'soft-green' : 'primary'}`} style={{ height: 26, fontSize: 11 }}>
                              {existingLine ? '+1' : '+ Tambah'}
                            </span>
                          </button>
                        );
                      })}
                      {leftoverSearchQuery.trim() && leftoverSearchResults.length === 0 ? (
                        <button type="button" className="nso-v2-suggestion-item" onClick={() => addManualLeftover(leftoverSearchQuery)}>
                          <div>
                            <b>+ Tambah manual &ldquo;{leftoverSearchQuery.trim()}&rdquo;</b>
                            <small>Tidak ada di master data</small>
                          </div>
                          <span className="nso-v3-icon-btn blue" style={{ height: 26, fontSize: 11 }}>Manual</span>
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {/* Recorded Leftover List */}
                <div style={{ display: 'grid', gap: 8 }}>
                  {(report.leftoverProducts ?? []).length === 0 ? (
                    <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Belum ada sisa produk dicatat.</p>
                  ) : null}
                  {(report.leftoverProducts ?? []).map((item) => {
                    const isEditing = editingLeftoverId === item.id;
                    return (
                      <div className="nso-v2-leftover-row" key={item.id}>
                        <div style={{ flex: 1, minWidth: 200 }}>
                          {isEditing ? (
                            <ProductSelect
                              master={productMaster}
                              value={item.product}
                              onChange={(selected) => {
                                patch((r) => ({
                                  ...r,
                                  leftoverProducts: (r.leftoverProducts ?? []).map((line) =>
                                    line.id === item.id
                                      ? { ...line, product: selected.name, article: selected.article, category: selected.category, source: 'facilitator', updatedAt: new Date().toISOString() }
                                      : line
                                  )
                                }));
                                setEditingLeftoverId(null);
                              }}
                            />
                          ) : (
                            <div>
                              <b style={{ fontSize: 13.5, color: '#0f172a' }}>{item.product || 'Produk belum dipilih'}</b>
                              <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                                {item.category || '-'} • {item.article || '-'} • {item.source === 'crew' ? 'Crew' : 'Fasilitator'}
                              </div>
                            </div>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                          <button type="button" className="nso-v3-icon-btn" style={{ height: 32, fontSize: 11 }} onClick={() => setEditingLeftoverId(isEditing ? null : item.id)}>
                            {isEditing ? 'Selesai' : 'Ganti'}
                          </button>
                          <div className="nso-v2-qty-stepper">
                            <button
                              type="button"
                              aria-label="Kurangi qty"
                              onClick={() =>
                                patch((r) => ({
                                  ...r,
                                  leftoverProducts: (r.leftoverProducts ?? []).map((line) =>
                                    line.id === item.id ? { ...line, qty: Math.max(1, (line.qty || 1) - 1), source: 'facilitator', updatedAt: new Date().toISOString() } : line
                                  )
                                }))
                              }
                            >
                              −
                            </button>
                            <input
                              aria-label="Qty sisa"
                              inputMode="numeric"
                              value={item.qty || ''}
                              onChange={(event) => {
                                const raw = event.target.value.replace(/\D/g, '');
                                patch((r) => ({
                                  ...r,
                                  leftoverProducts: (r.leftoverProducts ?? []).map((line) =>
                                    line.id === item.id ? { ...line, qty: raw ? Math.max(1, Number(raw)) : 0, source: 'facilitator', updatedAt: new Date().toISOString() } : line
                                  )
                                }));
                              }}
                              onBlur={() => {
                                if (!item.qty || item.qty < 1) {
                                  patch((r) => ({
                                    ...r,
                                    leftoverProducts: (r.leftoverProducts ?? []).map((line) =>
                                      line.id === item.id ? { ...line, qty: 1, source: 'facilitator', updatedAt: new Date().toISOString() } : line
                                    )
                                  }));
                                }
                              }}
                            />
                            <button
                              type="button"
                              aria-label="Tambah qty"
                              onClick={() =>
                                patch((r) => ({
                                  ...r,
                                  leftoverProducts: (r.leftoverProducts ?? []).map((line) =>
                                    line.id === item.id ? { ...line, qty: (line.qty || 0) + 1, source: 'facilitator', updatedAt: new Date().toISOString() } : line
                                  )
                                }))
                              }
                            >
                              +
                            </button>
                          </div>
                          <button
                            type="button"
                            className="nso-v3-icon-btn danger"
                            style={{ height: 32, padding: '0 9px' }}
                            onClick={() => {
                              if (!confirm(`Hapus sisa produk "${item.product}"?`)) return;
                              patch((r) => ({
                                ...r,
                                leftoverProducts: (r.leftoverProducts ?? []).filter((line) => line.id !== item.id),
                                deletedLeftoverIds: Array.from(new Set([...(r.deletedLeftoverIds ?? []), item.id]))
                              }));
                            }}
                          >
                            ✕
                          </button>
                        </div>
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
          <div className="modal-card" style={{ width: 'min(520px, 100%)', display: 'grid', gap: 12 }} onClick={(e) => e.stopPropagation()}>
            <div className="section-header compact-header" style={{ marginBottom: 0 }}>
              <div>
                <p className="eyebrow" style={{ marginBottom: 2 }}>QR Live</p>
                <h2 style={{ margin: 0, fontSize: 17, color: '#0f172a' }}>{report.storeName}</h2>
              </div>
              <button type="button" className="nso-v3-icon-btn" onClick={() => setShowQrHub(false)}>✕ Tutup</button>
            </div>

            <div style={{ display: 'grid', gap: 8 }}>
              <div className="nso-v2-hub-row">
                <div>
                  <b style={{ fontSize: 13, color: '#0f172a' }}>1. QR Peserta</b>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>Input profil &amp; foto crew</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <Link className="nso-v3-icon-btn" href={`/audience/${report.audienceToken}`} target="_blank">Buka</Link>
                  <button type="button" className="nso-v3-icon-btn primary" onClick={() => { setShowQrHub(false); openAudienceQr(); }}>QR</button>
                </div>
              </div>

              <div className="nso-v2-hub-row">
                <div>
                  <b style={{ fontSize: 13, color: '#0f172a' }}>2. QR Timer Customer {selectedSpeedGroup ? `(${selectedSpeedGroup.title})` : ''}</b>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>{activeGroup ? `Aktif: ${activeGroup.title}` : 'Aktifkan di Fase 4'}</div>
                </div>
                {selectedSpeedGroup ? (
                  <button type="button" className="nso-v3-icon-btn primary" onClick={() => { setShowQrHub(false); openGroupQr(selectedSpeedGroup); }}>QR</button>
                ) : null}
              </div>

              <div className="nso-v2-hub-row">
                <div>
                  <b style={{ fontSize: 13, color: '#0f172a' }}>3. QR Checklist Kesiapan</b>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>Link {report.readinessChecklistEnabled ? 'Aktif' : 'Nonaktif'}</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className={`nso-v3-icon-btn ${report.readinessChecklistEnabled ? 'soft-green' : ''}`} onClick={() => patch((r) => ({ ...r, readinessChecklistEnabled: !r.readinessChecklistEnabled }))}>
                    {report.readinessChecklistEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button type="button" className="nso-v3-icon-btn primary" onClick={() => { setShowQrHub(false); openChecklistQr(); }}>QR</button>
                </div>
              </div>

              <div className="nso-v2-hub-row">
                <div>
                  <b style={{ fontSize: 13, color: '#0f172a' }}>4. QR Sisa Produk</b>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>Link {report.leftoverInputEnabled ? 'Aktif' : 'Nonaktif'}</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className={`nso-v3-icon-btn ${report.leftoverInputEnabled ? 'soft-green' : ''}`} onClick={() => patch((r) => ({ ...r, leftoverInputEnabled: !r.leftoverInputEnabled }))}>
                    {report.leftoverInputEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button type="button" className="nso-v3-icon-btn primary" onClick={() => { setShowQrHub(false); openLeftoverQr(); }}>QR</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* PROGRESS & JUMP-TO-MISSING MODAL */}
      {showProgressModal && progress ? (
        <div className="modal-backdrop" onClick={() => setShowProgressModal(false)}>
          <div className="modal-card" style={{ width: 'min(460px, 100%)', display: 'grid', gap: 10 }} onClick={(e) => e.stopPropagation()}>
            <div className="section-header compact-header" style={{ marginBottom: 0 }}>
              <div>
                <p className="eyebrow" style={{ marginBottom: 2 }}>Kelengkapan Laporan</p>
                <h2 style={{ margin: 0, fontSize: 17, color: '#0f172a' }}>{progress.percent}% ({progress.completed}/{progress.total})</h2>
              </div>
              <button type="button" className="nso-v3-icon-btn" onClick={() => setShowProgressModal(false)}>✕ Tutup</button>
            </div>
            <div style={{ display: 'grid', gap: 6, maxHeight: '55vh', overflowY: 'auto' }}>
              {progress.checks.map((item) => (
                <button key={item.label} type="button" className={`nso-v2-progress-item ${item.ok ? 'done' : 'missing'}`} onClick={() => jumpToItem(item)}>
                  <span>{item.ok ? '✓' : '○'} {item.label}</span>
                  <span style={{ color: item.ok ? '#059669' : '#2563eb', fontWeight: 800, fontSize: 11.5 }}>{item.ok ? 'OK' : 'Isi →'}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {busyLabel ? <div className="global-loading"><span className="spinner large" />{busyLabel}</div> : null}
      {qrModal ? <QrModal title={qrModal.title} url={qrModal.url} onClose={() => setQrModal(null)} /> : null}
    </main>
  );
}

function PhotoBucketPanel({
  id,
  title,
  storeId,
  photos,
  aspect,
  onAdd,
  onReplace,
  onDelete
}: {
  id: string;
  title: string;
  storeId: string;
  photos: string[];
  aspect: 'portrait' | 'square';
  onAdd: (urls: string[]) => void;
  onReplace: (index: number, url: string) => void;
  onDelete: (index: number) => void;
}) {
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
          Belum ada foto. Klik &ldquo;+ Tambah Foto&rdquo; di atas.
        </div>
      ) : (
        <div className="photo-list">
          {photos.map((photo, index) => {
            const displayUrl = photo.includes('drive.google.com/uc?export=view&id=') ? resolveDriveUrl(photo) : photo;
            return (
              <div className="photo-card" key={`${photo}-${index}`} style={{ background: '#ffffff', borderColor: '#e2e8f0' }}>
                <img src={displayUrl} alt={title} style={aspect === 'square' ? { aspectRatio: '1/1' } : undefined} />
                <div className="photo-card-actions" style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <ImageInput storeId={storeId} label="Crop" aspect={aspect} existingImageUrl={photo} editOnly onUploaded={(urls) => onReplace(index, urls[0])} />
                  <button
                    type="button"
                    className="nso-v3-icon-btn danger"
                    style={{ height: 32, padding: '0 9px', fontSize: 11 }}
                    onClick={() => {
                      if (!confirm('Hapus foto ini?')) return;
                      onDelete(index);
                    }}
                  >
                    Hapus
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
