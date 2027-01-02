'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  MessageSquare,
  Pause,
  Play,
  ReceiptText,
  RotateCcw,
  ShoppingBag,
  Square,
} from 'lucide-react';
import { useParams, useSearchParams } from '@nso/routerShim';
import { ReportData, TimerRecord } from '@nso/lib/types';
import { findReportByToken } from '@nso/lib/localStore';
import {
  autoClaimAudienceTransaction,
  getPublicStoreByToken,
  submitAudienceTimer,
  submitAudienceTransactionNote,
  subscribeReportByToken,
  switchAudienceTransaction,
  syncAudienceTimerState,
} from '@nso/lib/remoteStore';
import { computeSyncedElapsedMs, getServerNowIso, getServerNowMs, syncServerClock } from '@nso/lib/serverTime';
import { msToTimer, uid } from '@nso/lib/normalize';
import { syncCrewDependentRows } from '@nso/lib/reportDefaults';
import { showToast } from '../../components/common/ToastHost';
import { triggerHaptic } from '../../utils/haptics';

const SERVICE_CATEGORIES = [
  {
    key: 'Service',
    shortLabel: 'Service',
    label: 'Service',
    placeholder: 'Contoh: Tidak senyum, kurang ramah, tidak eye contact',
    quickTags: ['Tidak senyum', 'Tidak salam', 'Kurang ramah', 'Tidak eye contact'],
  },
  {
    key: 'Promosi',
    shortLabel: 'Promosi',
    label: 'Promosi',
    placeholder: 'Contoh: Tidak upselling, tidak menawarkan promo',
    quickTags: ['Tidak upselling', 'Tidak cross selling', 'Tidak suggestive selling'],
  },
  {
    key: 'Pengetahuan Produk',
    shortLabel: 'Produk',
    label: 'Pengetahuan Produk',
    placeholder: 'Contoh: Penjelasan produk kurang jelas',
    quickTags: ['Penjelasan kurang jelas', 'Kurang paham produk'],
  },
  {
    key: 'Transaksi',
    shortLabel: 'Transaksi',
    label: 'Transaksi',
    placeholder: 'Contoh: Tidak tawarkan kantong, tidak sebut total, salah input',
    quickTags: ['Tidak tawarkan kantong', 'Tidak sebut total', 'Salah input'],
  },
  {
    key: 'Barang yang diterima',
    shortLabel: 'Pesanan',
    label: 'Barang yang diterima',
    placeholder: 'Contoh: Request salah, kelengkapan kurang, tanpa supplies',
    quickTags: ['Request salah', 'Produk kurang lengkap', 'Penyajian salah', 'Tanpa supplies'],
  },
] as const;

type ServiceCategoryKey = (typeof SERVICE_CATEGORIES)[number]['key'];
type FeedbackTabKey = ServiceCategoryKey | 'Catatan';
type ServiceRatings = Record<ServiceCategoryKey, { selected: boolean; desc: string }>;

function makeEmptyRatings(): ServiceRatings {
  return SERVICE_CATEGORIES.reduce((acc, category) => {
    acc[category.key] = { selected: false, desc: '' };
    return acc;
  }, {} as ServiceRatings);
}

function formalizeNote(value: string) {
  const clean = value
    .replace(/\s+/g, ' ')
    .replace(/\btdk\b/gi, 'tidak')
    .replace(/\byg\b/gi, 'yang')
    .trim();
  if (!clean) return '';
  const sentence = clean.charAt(0).toUpperCase() + clean.slice(1);
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}

function serializeRatings(ratings: ServiceRatings, extraOption: string) {
  const rows = SERVICE_CATEGORIES.map((category) => {
    const value = ratings[category.key];
    if (!value.desc.trim()) return '';
    return `${category.label}: ${formalizeNote(value.desc.trim())}`;
  }).filter(Boolean);
  if (extraOption.trim()) rows.push(`Opsi tambahan: ${formalizeNote(extraOption.trim())}`);
  return rows.join('\n');
}

function toggleTagInText(current: string, tag: string): string {
  const parts = current
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const exists = parts.some((p) => p.toLowerCase() === tag.toLowerCase());
  const next = exists ? parts.filter((p) => p.toLowerCase() !== tag.toLowerCase()) : [...parts, tag];
  return next.join(', ');
}

function hasTagInText(current: string, tag: string): boolean {
  return current
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .includes(tag.toLowerCase());
}

let memoryDeviceId = '';

function safeStorageGet(key: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function safeStorageSet(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore storage quota/privacy mode errors
  }
}

function safeStorageRemove(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

interface PersistedTimerState {
  transactionId: string;
  startedAtMs: number | null;
  pausedElapsedMs: number;
  running: boolean;
}

function timerStateStorageKey(token: string, groupId: string) {
  return `regional-bestie-timer-state:${token}:${groupId}`;
}

function readPersistedTimerState(token: string, groupId: string): PersistedTimerState | null {
  const raw = safeStorageGet(timerStateStorageKey(token, groupId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.transactionId) return null;
    return {
      transactionId: String(parsed.transactionId),
      startedAtMs: typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : null,
      pausedElapsedMs: typeof parsed.pausedElapsedMs === 'number' ? Math.max(0, parsed.pausedElapsedMs) : 0,
      running: Boolean(parsed.running),
    };
  } catch {
    return null;
  }
}

function savePersistedTimerState(token: string, groupId: string, state: PersistedTimerState | null): void {
  const key = timerStateStorageKey(token, groupId);
  if (!state) {
    safeStorageRemove(key);
    return;
  }
  safeStorageSet(key, JSON.stringify(state));
}

function getDeviceId() {
  if (memoryDeviceId) return memoryDeviceId;
  if (typeof window === 'undefined') {
    memoryDeviceId = uid('device');
    return memoryDeviceId;
  }
  const key = 'regional-bestie-timer-device-id';
  const existing = safeStorageGet(key);
  if (existing) {
    memoryDeviceId = existing;
    return existing;
  }
  const next = uid('device');
  memoryDeviceId = next;
  safeStorageSet(key, next);
  return next;
}

function normalizeCrewName(value?: string) {
  return String(value ?? '').trim().toUpperCase();
}

function groupCustomerVisibleNames(group: ReportData['speedGroups'][number]) {
  return [
    ...(group.roleAssignments?.Cashier ?? []),
    ...(group.roleAssignments?.Support ?? []),
  ]
    .map(normalizeCrewName)
    .filter(Boolean);
}

export default function CustomerTimerPage() {
  const params = useParams<{ token: string }>();
  const searchParams = useSearchParams();
  const token = params.token;
  const queryGroupId = searchParams.get('group') ?? '';

  const [report, setReport] = useState<ReportData | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [errorBanner, setErrorBanner] = useState('');

  const [selectedTransactionId, setSelectedTransactionId] = useState('');
  const [lockedTransactionId, setLockedTransactionId] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [allTaken, setAllTaken] = useState(false);

  const [customerName, setCustomerName] = useState('CUSTOMER');
  const [selectedCashierCrewId, setSelectedCashierCrewId] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [serviceRatings, setServiceRatings] = useState<ServiceRatings>(() => makeEmptyRatings());
  const [extraOption, setExtraOption] = useState('');
  const [activeFeedbackTab, setActiveFeedbackTab] = useState<FeedbackTabKey | null>(null);
  const [checkedProducts, setCheckedProducts] = useState<Record<string, boolean>>({});

  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [confirmStop, setConfirmStop] = useState(false);
  const [countdown, setCountdown] = useState(30);
  const [busy, setBusy] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteSavedFlash, setNoteSavedFlash] = useState(false);

  const startRef = useRef<number | null>(null);
  const runningRef = useRef(false);
  runningRef.current = running;
  const hasInteractedFeedbackRef = useRef(false);
  const savingRef = useRef(false);
  const switchingRef = useRef(false);
  const autoClaimInFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const activeGroupIdRef = useRef('');
  const deviceIdRef = useRef('');
  const lastSelectedRef = useRef('');
  const noteDebounceRef = useRef<number | null>(null);
  const confirmStopDeadlineRef = useRef<number | null>(null);
  const saveCurrentTimerRef = useRef<() => Promise<void>>(async () => {});
  const [claimRetryNonce, setClaimRetryNonce] = useState(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  function ensureDeviceId() {
    if (!deviceIdRef.current) {
      deviceIdRef.current = getDeviceId();
    }
    return deviceIdRef.current;
  }

  function applyLoadedReport(loaded: ReportData | null, fromRealtime = false) {
    const synced = loaded ? syncCrewDependentRows(loaded) : null;
    setReport(synced);
    setInitialLoading(false);
    if (!synced) {
      setErrorBanner('Link timer tidak valid atau koneksi database belum aktif.');
    } else if (!fromRealtime) {
      setErrorBanner('');
    }
  }

  async function load(fromRealtime = false) {
    let loaded: ReportData | null = null;
    try {
      loaded = await getPublicStoreByToken(token);
    } catch {
      /* fallback */
    }
    loaded = loaded ?? findReportByToken(token);
    applyLoadedReport(loaded, fromRealtime);
  }

  useEffect(() => {
    deviceIdRef.current = getDeviceId();
    void syncServerClock();
    const onFocusOrOnline = () => {
      if (!runningRef.current) {
        void syncServerClock();
      }
    };
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);

    let receivedSnapshot = false;
    setInitialLoading(true);
    const unsubscribe = subscribeReportByToken(token, (liveReport) => {
      receivedSnapshot = true;
      if (liveReport) applyLoadedReport(liveReport, true);
      else void load(true);
    });
    const fallbackTimer = window.setTimeout(() => {
      if (!receivedSnapshot) void load(false);
    }, 3000);
    return () => {
      window.clearTimeout(fallbackTimer);
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
      unsubscribe();
    };
  }, [token, queryGroupId]);

  useEffect(() => {
    if (!running) return;
    const syncElapsed = () => {
      if (startRef.current != null) setElapsed(Math.max(0, getServerNowMs() - startRef.current));
    };
    syncElapsed();
    const timer = window.setInterval(syncElapsed, 90);
    document.addEventListener('visibilitychange', syncElapsed);
    window.addEventListener('focus', syncElapsed);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', syncElapsed);
      window.removeEventListener('focus', syncElapsed);
    };
  }, [running]);

  const activeGroup = useMemo(() => {
    if (!report) return null;
    const enabledGroups = report.speedGroups.filter((group) => group.timerEnabled);
    const active = (queryGroupId ? enabledGroups.find((group) => group.id === queryGroupId) : null) ?? enabledGroups[0] ?? null;
    if (active) return active;
    if (lockedTransactionId && (running || confirmStop || savingRef.current)) {
      return report.speedGroups.find((group) => group.transactions.some((trx) => trx.id === lockedTransactionId)) ?? null;
    }
    return null;
  }, [report, queryGroupId, lockedTransactionId, running, confirmStop]);

  // Lightweight 1s live ticker for displaying other devices' running timers on slot pills
  const [livePeerNowMs, setLivePeerNowMs] = useState(() => getServerNowMs());
  const hasAnyRunningPeerTimer = useMemo(
    () => Boolean(activeGroup?.transactions.some((trx) => !trx.actualTime && trx.timerStatus === 'running' && typeof trx.timerStartedAtMs === 'number')),
    [activeGroup]
  );

  useEffect(() => {
    if (!hasAnyRunningPeerTimer) return;
    setLivePeerNowMs(getServerNowMs());
    const interval = window.setInterval(() => {
      setLivePeerNowMs(getServerNowMs());
    }, 500);
    return () => window.clearInterval(interval);
  }, [hasAnyRunningPeerTimer]);

  const cashierCrewOptions = useMemo(() => {
    if (!report || !activeGroup) return [];
    const cashierNames = new Set(groupCustomerVisibleNames(activeGroup));
    if (cashierNames.size) {
      const filtered = report.crews.filter((crew) => cashierNames.has(normalizeCrewName(crew.name)));
      if (filtered.length) return filtered;
    }
    const assignedNames = new Set(
      Object.values(activeGroup.roleAssignments ?? {})
        .flat()
        .map(normalizeCrewName)
        .filter(Boolean)
    );
    if (assignedNames.size) return report.crews.filter((crew) => assignedNames.has(normalizeCrewName(crew.name)));
    return [];
  }, [report, activeGroup]);

  activeGroupIdRef.current = activeGroup?.id ?? '';

  // Helper to apply a selected transaction and restore authoritative live timer state (Firestore first, localStorage fallback)
  function applySelectedTransaction(group: ReportData['speedGroups'][number], trxId: string) {
    const lockKey = `regional-bestie-timer-lock:${token}:${group.id}`;
    if (trxId) safeStorageSet(lockKey, trxId);
    else safeStorageRemove(lockKey);

    setLockedTransactionId(trxId);
    setSelectedTransactionId(trxId);
    lastSelectedRef.current = trxId;

    const nextTransaction = group.transactions.find((trx) => trx.id === trxId);
    setKeterangan(nextTransaction?.keterangan && nextTransaction.keterangan !== '-' ? nextTransaction.keterangan : '');
    setServiceRatings(makeEmptyRatings());
    setExtraOption('');
    setActiveFeedbackTab(null);
    setCheckedProducts({});

    if (nextTransaction && !nextTransaction.actualTime && nextTransaction.timerStatus === 'running' && typeof nextTransaction.timerStartedAtMs === 'number') {
      const acc = Math.max(0, Number(nextTransaction.timerAccumulatedMs || 0));
      const virtualStart = nextTransaction.timerStartedAtMs - acc;
      startRef.current = virtualStart;
      setElapsed(Math.max(0, getServerNowMs() - virtualStart));
      setRunning(true);
      setConfirmStop(false);
      return;
    }

    if (nextTransaction && !nextTransaction.actualTime && nextTransaction.timerStatus === 'paused' && Number(nextTransaction.timerAccumulatedMs || 0) > 0) {
      startRef.current = null;
      setElapsed(Math.max(0, Number(nextTransaction.timerAccumulatedMs || 0)));
      setRunning(false);
      setConfirmStop(false);
      return;
    }

    // If Firestore explicitly marks slot idle (fresh claim / switch / facilitator reset), clear any stale localStorage timer
    if (nextTransaction?.timerStatus === 'idle' || nextTransaction?.actualTime) {
      savePersistedTimerState(token, group.id, null);
      startRef.current = null;
      setElapsed(0);
      setRunning(false);
      setConfirmStop(false);
      return;
    }

    // Legacy offline fallback only when Firestore has no timerStatus field yet
    const savedState = trxId ? readPersistedTimerState(token, group.id) : null;
    const clearedAtMs = nextTransaction?.actualTimeClearedAt ? Date.parse(nextTransaction.actualTimeClearedAt) : NaN;
    const savedIsStale = Boolean(
      Number.isFinite(clearedAtMs) &&
        savedState?.startedAtMs != null &&
        savedState.startedAtMs <= clearedAtMs
    );

    if (savedState && savedState.transactionId === trxId && !nextTransaction?.actualTime && !savedIsStale) {
      if (savedState.running && savedState.startedAtMs != null) {
        startRef.current = savedState.startedAtMs;
        setElapsed(Math.max(0, getServerNowMs() - savedState.startedAtMs));
        setRunning(true);
        setConfirmStop(false);
      } else {
        startRef.current = null;
        setElapsed(savedState.pausedElapsedMs);
        setRunning(false);
        setConfirmStop(false);
      }
    } else {
      if (savedIsStale) savePersistedTimerState(token, group.id, null);
      startRef.current = null;
      setElapsed(0);
      setRunning(false);
      setConfirmStop(false);
    }
  }

  // Signature of transaction slots availability for reactive auto-claim when facilitator adds/resets slots
  const groupSlotsSignature = useMemo(() => {
    if (!activeGroup) return '';
    return activeGroup.transactions
      .map((trx) => `${trx.id}:${trx.lockedByDeviceId || ''}:${trx.actualTime || ''}`)
      .join('|');
  }, [activeGroup]);

  // Reset local state whenever switching to a DIFFERENT active group (e.g. Kelompok 1 -> Kelompok 2) OR when simulation stops
  const prevGroupIdRef = useRef<string>('');
  useEffect(() => {
    const nextGroupId = activeGroup?.id ?? '';
    if (prevGroupIdRef.current !== nextGroupId) {
      prevGroupIdRef.current = nextGroupId;
      autoClaimInFlightRef.current = false;
      switchingRef.current = false;
      confirmStopDeadlineRef.current = null;
      startRef.current = null;
      setClaiming(false);
      setAllTaken(false);
      setErrorBanner('');
      setMessage('');
      setLockedTransactionId('');
      setSelectedTransactionId('');
      setElapsed(0);
      setRunning(false);
      setConfirmStop(false);
    }
  }, [activeGroup?.id]);

  // AUTOMATIC TRANSACTION SELECTION:
  // Automatically claims the first available transaction (dynamically matching whatever count of transactions exist)
  // or resumes this device's existing/completed transaction seamlessly without cancelling mid-flight on peer snapshots.
  useEffect(() => {
    if (!activeGroup || !activeGroup.timerEnabled) return;
    if (running || confirmStop || savingRef.current || busy || switchingRef.current || autoClaimInFlightRef.current) return;

    const devId = ensureDeviceId();
    const transactions = activeGroup.transactions;
    if (!transactions.length) {
      setLockedTransactionId('');
      setSelectedTransactionId('');
      setAllTaken(true);
      setClaiming(false);
      return;
    }

    // Check if our current selected/locked transaction is still valid in this group
    const currentTrx = lockedTransactionId ? transactions.find((trx) => trx.id === lockedTransactionId) : undefined;
    const currentStillOwned = Boolean(
      currentTrx &&
        (currentTrx.lockedByDeviceId === devId || currentTrx.capturedByDeviceId === devId)
    );
    if (currentStillOwned) {
      setAllTaken(false);
      setClaiming(false);
      return;
    }

    // If we had a lock that disappeared (facilitator deleted or reset it), clear local pointer first
    if (lockedTransactionId && !currentStillOwned) {
      setLockedTransactionId('');
      setSelectedTransactionId('');
    }

    // Check if there is any own active, own completed, or free slot before triggering Firestore transaction
    const ownActive = transactions.find((trx) => trx.lockedByDeviceId === devId && !trx.actualTime);
    const ownCompleted = [...transactions]
      .reverse()
      .find((trx) => (trx.capturedByDeviceId === devId || trx.lockedByDeviceId === devId) && trx.actualTime);
    const firstFree = transactions.find((trx) => !trx.actualTime && !trx.lockedByDeviceId);

    if (!ownActive && !ownCompleted && !firstFree) {
      setAllTaken(true);
      setClaiming(false);
      return;
    }

    // Fast path: already owned/completed in live snapshot — bind immediately without extra write
    if (ownActive) {
      setAllTaken(false);
      setClaiming(false);
      applySelectedTransaction(activeGroup, ownActive.id);
      return;
    }
    if (ownCompleted) {
      setAllTaken(false);
      setClaiming(false);
      applySelectedTransaction(activeGroup, ownCompleted.id);
      return;
    }

    // Atomic auto-claim first available slot.
    // Guarded by mountedRef + activeGroupIdRef (NOT effect cleanup) so concurrent peer snapshots
    // updating groupSlotsSignature NEVER cancel our in-flight claim or leave `claiming` stuck true!
    const targetGroupId = activeGroup.id;
    autoClaimInFlightRef.current = true;
    setClaiming(true);
    setErrorBanner('');

    void autoClaimAudienceTransaction(token, {
      groupId: targetGroupId,
      deviceId: devId,
    })
      .then((res) => {
        if (!mountedRef.current || activeGroupIdRef.current !== targetGroupId) return;
        const synced = syncCrewDependentRows(res.report);
        setReport(synced);
        const updatedGroup = synced.speedGroups.find((g) => g.id === targetGroupId) ?? activeGroup;
        if (res.status === 'all_taken' || !res.transactionId) {
          setAllTaken(true);
          setLockedTransactionId('');
          setSelectedTransactionId('');
        } else {
          setAllTaken(false);
          applySelectedTransaction(updatedGroup, res.transactionId);
        }
      })
      .catch((err) => {
        if (!mountedRef.current || activeGroupIdRef.current !== targetGroupId) return;
        setErrorBanner(err instanceof Error ? err.message : 'Gagal memilih transaksi otomatis.');
      })
      .finally(() => {
        autoClaimInFlightRef.current = false;
        if (mountedRef.current) setClaiming(false);
      });
  }, [activeGroup?.id, activeGroup?.timerEnabled, groupSlotsSignature, lockedTransactionId, running, confirmStop, busy, token, claimRetryNonce]);

  const activeTransaction = useMemo(() => {
    if (!activeGroup) return null;
    return activeGroup.transactions.find((transaction) => transaction.id === selectedTransactionId) ?? null;
  }, [activeGroup, selectedTransactionId]);

  const selectedCashierCrew = useMemo(() => {
    if (!report) return null;
    return report.crews.find((crew) => crew.id === selectedCashierCrewId) ?? null;
  }, [report, selectedCashierCrewId]);

  useEffect(() => {
    if (!selectedCashierCrewId) return;
    if (cashierCrewOptions.length && !cashierCrewOptions.some((crew) => crew.id === selectedCashierCrewId)) {
      setSelectedCashierCrewId('');
    }
  }, [cashierCrewOptions, selectedCashierCrewId]);

  useEffect(() => {
    if (!activeGroup) return;
    setCustomerName((current) => current || 'CUSTOMER');
    if (!selectedCashierCrewId && cashierCrewOptions[0]?.id) {
      setSelectedCashierCrewId(cashierCrewOptions[0].id);
    }
  }, [activeGroup?.id, cashierCrewOptions, selectedCashierCrewId]);

  useEffect(() => {
    if (!activeTransaction) return;
    if (lastSelectedRef.current !== activeTransaction.id) {
      setKeterangan(activeTransaction.keterangan && activeTransaction.keterangan !== '-' ? activeTransaction.keterangan : '');
      lastSelectedRef.current = activeTransaction.id;
    }
  }, [activeTransaction?.id]);

  const lastActiveGroupIdRef = useRef<string>('');
  useEffect(() => {
    if (activeGroup?.id) {
      lastActiveGroupIdRef.current = activeGroup.id;
    }
  }, [activeGroup?.id]);

  useEffect(() => {
    if (!activeGroup && (running || confirmStop || elapsed > 0)) {
      if (lastActiveGroupIdRef.current) {
        savePersistedTimerState(token, lastActiveGroupIdRef.current, null);
      }
      startRef.current = null;
      setRunning(false);
      setConfirmStop(false);
      setElapsed(0);
      setMessage('Timer dinonaktifkan fasilitator.');
    }
  }, [activeGroup?.id, running, confirmStop, elapsed, token]);

  // React immediately when Facilitator resets/unlocks or records actualTime on another device
  useEffect(() => {
    if (!activeGroup || !lockedTransactionId || savingRef.current || busy || switchingRef.current) return;
    const trx = activeGroup.transactions.find((t) => t.id === lockedTransactionId);
    const devId = ensureDeviceId();

    // 1. Facilitator deleted or reset/unlocked this transaction while timer was active/locked
    if (!trx || (!trx.lockedByDeviceId && !trx.actualTime && trx.actualTimeClearedAt)) {
      savePersistedTimerState(token, activeGroup.id, null);
      startRef.current = null;
      confirmStopDeadlineRef.current = null;
      setRunning(false);
      setConfirmStop(false);
      setElapsed(0);
      setLockedTransactionId('');
      setSelectedTransactionId('');
      setMessage('Transaksi direset oleh fasilitator.');
      return;
    }

    // 2. Transaction was recorded on another device or manually filled by facilitator
    if (trx.actualTime && (running || confirmStop)) {
      savePersistedTimerState(token, activeGroup.id, null);
      startRef.current = null;
      confirmStopDeadlineRef.current = null;
      setRunning(false);
      setConfirmStop(false);
      setMessage('');
      return;
    }

    // 3. Another device took over this transaction (safety guard)
    if (trx.lockedByDeviceId && trx.lockedByDeviceId !== devId && (running || confirmStop)) {
      savePersistedTimerState(token, activeGroup.id, null);
      startRef.current = null;
      confirmStopDeadlineRef.current = null;
      setRunning(false);
      setConfirmStop(false);
      setElapsed(0);
      setLockedTransactionId('');
      setSelectedTransactionId('');
    }
  }, [
    activeGroup?.id,
    lockedTransactionId,
    activeTransaction?.actualTime,
    activeTransaction?.lockedByDeviceId,
    activeTransaction?.actualTimeClearedAt,
    running,
    confirmStop,
    busy,
    token,
  ]);

  const currentDevId = ensureDeviceId();
  const groupEnabled = Boolean(activeGroup?.timerEnabled || (lockedTransactionId && (running || confirmStop)));
  const transactionRecorded = Boolean(activeTransaction?.actualTime);
  const ownedByOther = Boolean(activeTransaction?.lockedByDeviceId && activeTransaction.lockedByDeviceId !== currentDevId);
  const canStart = Boolean(groupEnabled && activeTransaction && !transactionRecorded && !ownedByOther && !running && !confirmStop && lockedTransactionId && !claiming);
  const canSendNote = Boolean(groupEnabled && activeTransaction && !ownedByOther && lockedTransactionId);
  const canSwitchSlot = Boolean(groupEnabled && !running && !confirmStop && !busy && !claiming && (elapsed === 0 || transactionRecorded));

  const nextAvailableTransaction = useMemo(() => {
    if (!activeGroup) return null;
    return activeGroup.transactions.find((trx) => !trx.actualTime && !trx.lockedByDeviceId) ?? null;
  }, [activeGroup]);

  useEffect(() => {
    if (!confirmStop) return;
    const deadline = confirmStopDeadlineRef.current;
    if (deadline === null) return;
    let interval: number | undefined;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setCountdown(remaining);
      if (remaining <= 0) {
        if (interval !== undefined) window.clearInterval(interval);
        confirmStopDeadlineRef.current = null;
        void saveCurrentTimerRef.current();
      }
    };
    interval = window.setInterval(tick, 500);
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      if (interval !== undefined) window.clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [confirmStop]);

  useEffect(() => {
    const note = serializeRatings(serviceRatings, extraOption);
    if (!note.trim()) {
      if (!hasInteractedFeedbackRef.current) return;
      hasInteractedFeedbackRef.current = false;
      setKeterangan('');
      if (!canSendNote || busy || savingRef.current) return;
      void sendNote('', true);
      return;
    }
    hasInteractedFeedbackRef.current = true;
    setKeterangan(note);
    if (!canSendNote || busy || savingRef.current) return;
    if (noteDebounceRef.current !== null) {
      window.clearTimeout(noteDebounceRef.current);
    }
    const timer = window.setTimeout(() => {
      noteDebounceRef.current = null;
      void sendNote(note, true);
    }, 1000);
    noteDebounceRef.current = timer;
    return () => {
      window.clearTimeout(timer);
      if (noteDebounceRef.current === timer) noteDebounceRef.current = null;
    };
  }, [serviceRatings, extraOption, canSendNote, busy]);

  async function switchToTransaction(targetTransactionId: string) {
    if (!activeGroup || !canSwitchSlot || targetTransactionId === selectedTransactionId) return;
    const devId = ensureDeviceId();
    const target = activeGroup.transactions.find((trx) => trx.id === targetTransactionId);
    if (!target || target.actualTime || (target.lockedByDeviceId && target.lockedByDeviceId !== devId)) return;

    switchingRef.current = true;
    setBusy(true);
    setErrorBanner('');
    setMessage('');
    try {
      const updated = await switchAudienceTransaction(token, {
        groupId: activeGroup.id,
        fromTransactionId: transactionRecorded ? '' : lockedTransactionId,
        toTransactionId: targetTransactionId,
        deviceId: devId,
      });
      if (!mountedRef.current) return;
      const synced = syncCrewDependentRows(updated);
      setReport(synced);
      const nextGroup = synced.speedGroups.find((g) => g.id === activeGroup.id) ?? activeGroup;
      setAllTaken(false);
      applySelectedTransaction(nextGroup, targetTransactionId);
      setMessage('');
    } catch (error) {
      if (mountedRef.current) {
        setErrorBanner(error instanceof Error ? error.message : 'Gagal berpindah transaksi.');
      }
    } finally {
      switchingRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }

  async function takeNextTransaction() {
    if (!activeGroup || busy || claiming || running || confirmStop) return;
    const devId = ensureDeviceId();
    switchingRef.current = true;
    setBusy(true);
    setErrorBanner('');
    try {
      const res = await autoClaimAudienceTransaction(token, {
        groupId: activeGroup.id,
        deviceId: devId,
        allowNextAfterCompleted: true,
      });
      if (!mountedRef.current) return;
      const synced = syncCrewDependentRows(res.report);
      setReport(synced);
      const nextGroup = synced.speedGroups.find((g) => g.id === activeGroup.id) ?? activeGroup;
      if (res.status === 'all_taken' || !res.transactionId) {
        setMessage('Semua transaksi pada kelompok ini sudah terpakai.');
      } else {
        setAllTaken(false);
        applySelectedTransaction(nextGroup, res.transactionId);
        setMessage('');
      }
    } catch (error) {
      if (mountedRef.current) {
        setErrorBanner(error instanceof Error ? error.message : 'Gagal mengambil transaksi berikutnya.');
      }
    } finally {
      switchingRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }

  function start() {
    if (!canStart) return;
    window.navigator?.vibrate?.(30);
    const nowServerMs = getServerNowMs();
    const startedAtMs = nowServerMs - elapsed;
    startRef.current = startedAtMs;
    setRunning(true);
    setErrorBanner('');
    if (activeGroup && lockedTransactionId) {
      savePersistedTimerState(token, activeGroup.id, {
        transactionId: lockedTransactionId,
        startedAtMs,
        pausedElapsedMs: elapsed,
        running: true,
      });
      void syncAudienceTimerState(token, {
        groupId: activeGroup.id,
        transactionId: lockedTransactionId,
        deviceId: ensureDeviceId(),
        timerStatus: 'running',
        timerStartedAtMs: nowServerMs,
        timerAccumulatedMs: elapsed,
      }).catch(() => {});
    }
    setMessage('');
  }

  function pauseTimer() {
    if (!running || startRef.current === null) return;
    window.navigator?.vibrate?.(25);
    const total = Math.max(0, getServerNowMs() - startRef.current);
    startRef.current = null;
    setElapsed(total);
    setRunning(false);
    setConfirmStop(false);
    confirmStopDeadlineRef.current = null;
    if (activeGroup && lockedTransactionId) {
      savePersistedTimerState(token, activeGroup.id, {
        transactionId: lockedTransactionId,
        startedAtMs: null,
        pausedElapsedMs: total,
        running: false,
      });
      void syncAudienceTimerState(token, {
        groupId: activeGroup.id,
        transactionId: lockedTransactionId,
        deviceId: ensureDeviceId(),
        timerStatus: 'paused',
        timerAccumulatedMs: total,
      }).catch(() => {});
    }
    setMessage('');
  }

  function requestStop() {
    if (confirmStop) return;
    if (!running && elapsed === 0) return;
    window.navigator?.vibrate?.(40);
    const total = running && startRef.current !== null ? Math.max(0, getServerNowMs() - startRef.current) : elapsed;
    startRef.current = null;
    setElapsed(total);
    setRunning(false);
    confirmStopDeadlineRef.current = Date.now() + 30_000;
    setCountdown(30);
    setConfirmStop(true);
    if (activeGroup && lockedTransactionId) {
      savePersistedTimerState(token, activeGroup.id, {
        transactionId: lockedTransactionId,
        startedAtMs: null,
        pausedElapsedMs: total,
        running: false,
      });
      void syncAudienceTimerState(token, {
        groupId: activeGroup.id,
        transactionId: lockedTransactionId,
        deviceId: ensureDeviceId(),
        timerStatus: 'paused',
        timerAccumulatedMs: total,
      }).catch(() => {});
    }
  }

  function cancelStop() {
    const nowServerMs = getServerNowMs();
    const startedAtMs = nowServerMs - elapsed;
    startRef.current = startedAtMs;
    setRunning(true);
    setConfirmStop(false);
    confirmStopDeadlineRef.current = null;
    setCountdown(30);
    if (activeGroup && lockedTransactionId) {
      savePersistedTimerState(token, activeGroup.id, {
        transactionId: lockedTransactionId,
        startedAtMs,
        pausedElapsedMs: elapsed,
        running: true,
      });
      void syncAudienceTimerState(token, {
        groupId: activeGroup.id,
        transactionId: lockedTransactionId,
        deviceId: ensureDeviceId(),
        timerStatus: 'running',
        timerStartedAtMs: nowServerMs,
        timerAccumulatedMs: elapsed,
      }).catch(() => {});
    }
  }

  async function sendNote(note = keterangan, silent = false) {
    if (savingRef.current || busy) return;
    if (!report || !activeGroup || !activeTransaction || !canSendNote) return;
    const devId = ensureDeviceId();
    setNoteSaving(true);
    try {
      await submitAudienceTransactionNote(token, {
        groupId: activeGroup.id,
        transactionId: activeTransaction.id,
        deviceId: devId,
        keterangan: note,
      });
      setNoteSavedFlash(true);
      window.setTimeout(() => setNoteSavedFlash(false), 1800);
      if (!silent) setMessage('Feedback tersimpan.');
    } catch (error) {
      if (!silent) setErrorBanner(error instanceof Error ? error.message : 'Gagal menyimpan feedback.');
    } finally {
      setNoteSaving(false);
    }
  }

  async function saveCurrentTimer() {
    if (savingRef.current || !report || !activeGroup || !activeTransaction) return;
    if (startRef.current === null && elapsed === 0 && !confirmStop) return;
    const devId = ensureDeviceId();
    if (noteDebounceRef.current !== null) {
      window.clearTimeout(noteDebounceRef.current);
      noteDebounceRef.current = null;
    }
    confirmStopDeadlineRef.current = null;
    savingRef.current = true;
    const total = startRef.current !== null ? Math.max(0, getServerNowMs() - startRef.current) : elapsed;
    startRef.current = null;
    setRunning(false);
    setConfirmStop(false);
    setElapsed(total);
    setMessage('Menyimpan waktu...');
    setErrorBanner('');

    const currentCustomerName =
      customerName.trim().toUpperCase() ||
      `CUSTOMER ${activeGroup.transactions.findIndex((trx) => trx.id === activeTransaction.id) + 1}`;
    const note = serializeRatings(serviceRatings, extraOption).trim() || keterangan.trim();
    const record: TimerRecord = {
      id: uid('timer'),
      crewName: currentCustomerName,
      crewNik: '',
      storeName: report.storeName,
      role: 'Customer',
      elapsedMs: total,
      elapsedText: msToTimer(total),
      createdAt: getServerNowIso(),
      groupId: activeGroup.id,
      groupTitle: activeGroup.title,
      transactionId: activeTransaction.id,
      transactionLabel: activeTransaction.label,
      customerName: currentCustomerName,
      keterangan: note,
      deviceId: devId,
      cashierCrewId: selectedCashierCrewId,
      cashierCrewName: selectedCashierCrew?.name ?? '',
    };

    try {
      const saved = await submitAudienceTimer(token, record);
      savePersistedTimerState(token, activeGroup.id, null);
      triggerHaptic('success');
      showToast(`Waktu ${record.elapsedText} berhasil terekam`, 'success', 2200);
      setMessage('');
      applyLoadedReport(saved, true);
    } catch (error) {
      setErrorBanner(
        `${error instanceof Error ? error.message : 'Gagal menyimpan timer.'} Tap "Ya, Simpan" untuk coba ulang.`
      );
      confirmStopDeadlineRef.current = null;
      setConfirmStop(true);
      setCountdown(0);
    } finally {
      savingRef.current = false;
    }
  }

  saveCurrentTimerRef.current = saveCurrentTimer;

  // Loading state
  if (initialLoading && !report) {
    return (
      <main className="nso-v3-page ct-page ct-centered">
        <div className="ct-state-card">
          <div className="ct-state-icon">
            <Loader2 size={24} className="ct-spin" />
          </div>
          <h1>Memuat Timer Customer</h1>
          <p>Menghubungkan ke sesi simulasi realtime...</p>
        </div>
      </main>
    );
  }

  // Invalid token / offline error state
  if (!report) {
    return (
      <main className="nso-v3-page ct-page ct-centered">
        <div className="ct-state-card">
          <div className="ct-state-icon danger">
            <AlertCircle size={24} />
          </div>
          <h1>Link Timer Tidak Valid</h1>
          <p>{errorBanner || 'Periksa kembali QR Code dari fasilitator.'}</p>
        </div>
      </main>
    );
  }

  // Waiting for facilitator to enable group simulation
  if (!activeGroup) {
    return (
      <main className="nso-v3-page ct-page ct-centered">
        <div className="ct-state-card">
          <div className="ct-state-icon pulse">
            <Clock size={24} />
          </div>
          <span className="ct-store-pill">{report.storeName}</span>
          <h1>Menunggu Simulasi Dimulai</h1>
          <p>Halaman akan otomatis aktif begitu fasilitator menyalakan timer kelompok.</p>
        </div>
      </main>
    );
  }

  const totalSlots = activeGroup.transactions.length;
  const currentTransactionIndex = activeTransaction
    ? activeGroup.transactions.findIndex((trx) => trx.id === activeTransaction.id) + 1
    : 0;
  const selectedProducts = activeTransaction?.products ?? [];
  const checkedCount = selectedProducts.filter((item) => checkedProducts[item.id]).length;
  const displayTime = transactionRecorded && activeTransaction?.actualTime
    ? activeTransaction.actualTime
    : msToTimer(elapsed);

  const timerTone = transactionRecorded
    ? 'done'
    : running
      ? 'running'
      : elapsed > 0
        ? 'paused'
        : 'idle';

  const filledFeedbackCount =
    SERVICE_CATEGORIES.filter((c) => Boolean(serviceRatings[c.key].desc.trim())).length +
    (extraOption.trim() ? 1 : 0);

  return (
    <main className="nso-v3-page ct-page">
      {/* Pure-White Viewport-Fixed Minimalist Topbar (iOS 26 Blur-Proof) */}
      <header className="ct-topbar">
        <div className="ct-topbar-left">
          <b className="ct-topbar-store">{report.storeName}</b>
          <span className="ct-topbar-meta">
            {activeGroup.title} • {activeGroup.modeLabel}
          </span>
        </div>

        <div className="ct-topbar-right">
          {running ? (
            <button type="button" className="ct-live-chip running" onClick={requestStop} title="Tap untuk Stop">
              <span className="ct-live-dot" />
              <span>{msToTimer(elapsed)}</span>
              <Square size={10} fill="currentColor" />
            </button>
          ) : transactionRecorded ? (
            <span className="ct-live-chip done">
              <Check size={12} strokeWidth={3} />
              <span>Selesai</span>
            </span>
          ) : elapsed > 0 ? (
            <span className="ct-live-chip paused">
              <Pause size={11} />
              <span>Jeda</span>
            </span>
          ) : (
            <span className="ct-live-chip live">
              <span className="ct-live-dot" />
              <span>Live</span>
            </span>
          )}
        </div>
      </header>

      <div className="ct-container">
        {errorBanner ? (
          <div className="ct-alert danger" role="alert" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <AlertCircle size={15} style={{ flexShrink: 0 }} />
              <span>{errorBanner}</span>
            </div>
            {!activeTransaction && !claiming ? (
              <button
                type="button"
                className="nso-v3-icon-btn compact"
                style={{ flexShrink: 0 }}
                onClick={() => {
                  setErrorBanner('');
                  setClaimRetryNonce((n) => n + 1);
                }}
              >
                <RotateCcw size={12} />
                <span>Coba Lagi</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {/* 1. AUTO-SELECTED TRANSACTION BAR (Adapts dynamically to available transaction count) */}
        <section className="ct-card ct-trx-card" aria-label="Transaksi Anda">
          <div className="ct-card-head">
            <div className="ct-card-title">
              <ReceiptText size={15} />
              <span>
                {claiming
                  ? 'Memilih Transaksi...'
                  : activeTransaction
                    ? `Transaksi ${currentTransactionIndex}`
                    : 'Slot Transaksi'}
              </span>
            </div>
            <span className={`ct-pill ${transactionRecorded ? 'ok' : activeTransaction ? 'emerald' : ''}`}>
              {claiming
                ? 'Auto...'
                : transactionRecorded
                  ? 'Terekam'
                  : running
                    ? 'Terkunci'
                    : activeTransaction
                      ? totalSlots > 1
                        ? `Auto • ${currentTransactionIndex}/${totalSlots}`
                        : 'Auto-dipilih'
                      : `${totalSlots} slot`}
            </span>
          </div>

          {totalSlots > 1 ? (
            <div
              className={`ct-trx-grid ${
                totalSlots === 2 ? 'cols-2' : totalSlots === 3 || totalSlots === 5 || totalSlots === 6 ? 'cols-3' : 'cols-4'
              }`}
            >
              {activeGroup.transactions.map((transaction, index) => {
                const isSelected = transaction.id === selectedTransactionId;
                const isRecorded = Boolean(transaction.actualTime);
                const lockedByOther = Boolean(!isRecorded && transaction.lockedByDeviceId && transaction.lockedByDeviceId !== currentDevId);
                const isPeerRunning = Boolean(!isRecorded && !isSelected && transaction.timerStatus === 'running' && typeof transaction.timerStartedAtMs === 'number');
                const isPeerPaused = Boolean(!isRecorded && !isSelected && transaction.timerStatus === 'paused' && Number(transaction.timerAccumulatedMs || 0) > 0);
                const peerElapsedText = isPeerRunning
                  ? msToTimer(computeSyncedElapsedMs('running', transaction.timerStartedAtMs, transaction.timerAccumulatedMs, livePeerNowMs))
                  : isPeerPaused
                    ? msToTimer(computeSyncedElapsedMs('paused', undefined, transaction.timerAccumulatedMs, livePeerNowMs))
                    : '';
                const isClickable = Boolean(canSwitchSlot && !isSelected && !isRecorded && !lockedByOther);
                const pillStateClass = isSelected
                  ? 'selected'
                  : isRecorded
                    ? 'recorded'
                    : isPeerRunning
                      ? 'peer-running'
                      : isPeerPaused
                        ? 'peer-paused'
                        : lockedByOther
                          ? 'other'
                          : '';

                return (
                  <button
                    type="button"
                    key={transaction.id}
                    className={`ct-trx-pill ${pillStateClass}`}
                    disabled={!isClickable && !isSelected}
                    onClick={() => {
                      if (isClickable) {
                        triggerHaptic('light');
                        void switchToTransaction(transaction.id);
                      }
                    }}
                    title={
                      isSelected
                        ? `Transaksi ${index + 1} (Aktif)`
                        : isRecorded
                          ? `Transaksi ${index + 1} selesai (${transaction.actualTime})`
                          : isPeerRunning
                            ? `Transaksi ${index + 1} sedang berjalan (${peerElapsedText})`
                            : isPeerPaused
                              ? `Transaksi ${index + 1} dijeda (${peerElapsedText})`
                              : lockedByOther
                                ? `Transaksi ${index + 1} sedang dipakai customer lain`
                                : `Pindah ke Transaksi ${index + 1}`
                    }
                  >
                    <span className="ct-trx-num">T{index + 1}</span>
                    <span className="ct-trx-sub">
                      {isRecorded ? (
                        <>
                          <Check size={10} strokeWidth={3} className="nso-v3-check-pop" />
                          <span>{transaction.actualTime}</span>
                        </>
                      ) : isSelected && running ? (
                        <span style={{ color: '#059669', fontWeight: 800 }}>● {msToTimer(elapsed)}</span>
                      ) : isPeerRunning ? (
                        <span style={{ color: '#059669', fontWeight: 800 }}>● {peerElapsedText}</span>
                      ) : isPeerPaused ? (
                        <span style={{ color: '#b45309', fontWeight: 700 }}>{peerElapsedText}</span>
                      ) : lockedByOther ? (
                        <>
                          <Lock size={9} />
                          <span>Dipakai</span>
                        </>
                      ) : isSelected ? (
                        <span>Aktif</span>
                      ) : (
                        <span>Kosong</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </section>

        {/* 2. HERO MINIMALIST STOPWATCH CARD */}
        <section className={`ct-card ct-timer-card ${timerTone}`}>
          <div className="ct-timer-status-row">
            <span className={`ct-status-badge ${timerTone}`}>
              {claiming ? (
                <>
                  <Loader2 size={12} className="ct-spin" />
                  <span>Menyiapkan slot transaksi...</span>
                </>
              ) : transactionRecorded ? (
                <>
                  <CheckCircle2 size={13} />
                  <span>Waktu Tercatat</span>
                </>
              ) : running ? (
                <>
                  <span className="ct-pulse-dot" />
                  <span>Sedang Berjalan</span>
                </>
              ) : elapsed > 0 ? (
                <>
                  <Pause size={12} />
                  <span>Timer Dijeda</span>
                </>
              ) : allTaken ? (
                <>
                  <Lock size={12} />
                  <span>Semua Transaksi Terpakai</span>
                </>
              ) : (
                <>
                  <Clock size={12} />
                  <span>Siap Dimulai</span>
                </>
              )}
            </span>
          </div>

          <div className="ct-timer-clock" aria-live="polite">
            {allTaken && !activeTransaction ? (() => {
              const liveTrx =
                activeGroup.transactions.find((t) => !t.actualTime && t.timerStatus === 'running' && typeof t.timerStartedAtMs === 'number') ??
                activeGroup.transactions.find((t) => !t.actualTime && t.timerStatus === 'paused' && Number(t.timerAccumulatedMs || 0) > 0);
              if (!liveTrx) return displayTime;
              const ms =
                liveTrx.timerStatus === 'running'
                  ? computeSyncedElapsedMs('running', liveTrx.timerStartedAtMs, liveTrx.timerAccumulatedMs, livePeerNowMs)
                  : computeSyncedElapsedMs('paused', undefined, liveTrx.timerAccumulatedMs, livePeerNowMs);
              return msToTimer(ms);
            })() : displayTime}
          </div>

          {/* Context-aware clean symmetric action buttons */}
          {allTaken && !activeTransaction ? (
            <div style={{ display: 'grid', gap: 8, width: '100%' }}>
              <p className="ct-timer-hint" style={{ margin: 0 }}>
                Seluruh slot di {activeGroup.title} sedang dipakai/selesai. Anda sedang melihat timer live secara sinkron — slot baru akan otomatis dipilih jika tersedia.
              </p>
              <div style={{ display: 'grid', gap: 6 }}>
                {activeGroup.transactions.map((trx, idx) => {
                  const isLiveRun = !trx.actualTime && trx.timerStatus === 'running' && typeof trx.timerStartedAtMs === 'number';
                  const isLivePause = !trx.actualTime && trx.timerStatus === 'paused' && Number(trx.timerAccumulatedMs || 0) > 0;
                  const liveText = trx.actualTime
                    ? trx.actualTime
                    : isLiveRun
                      ? msToTimer(computeSyncedElapsedMs('running', trx.timerStartedAtMs, trx.timerAccumulatedMs, livePeerNowMs))
                      : isLivePause
                        ? msToTimer(computeSyncedElapsedMs('paused', undefined, trx.timerAccumulatedMs, livePeerNowMs))
                        : 'Siap';
                  return (
                    <div
                      key={trx.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '7px 11px',
                        borderRadius: 10,
                        border: '1px solid #e2e8f0',
                        background: isLiveRun ? '#f0fdf4' : '#f8fafc',
                        fontSize: 12.5,
                      }}
                    >
                      <span style={{ fontWeight: 700, color: '#0f172a' }}>
                        T{idx + 1} • Transaksi {trx.label || idx + 1}
                      </span>
                      <span
                        style={{
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                          fontWeight: 800,
                          color: trx.actualTime ? '#047857' : isLiveRun ? '#059669' : isLivePause ? '#b45309' : '#64748b',
                        }}
                      >
                        {trx.actualTime ? `✓ ${liveText}` : isLiveRun ? `● ${liveText}` : isLivePause ? `Jeda ${liveText}` : liveText}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : transactionRecorded ? (
            <div className="ct-done-stack">
              <div className="ct-done-banner">
                <CheckCircle2 size={16} />
                <span>Waktu Transaksi {currentTransactionIndex} terkirim ke fasilitator.</span>
              </div>
              {nextAvailableTransaction ? (
                <button
                  type="button"
                  className="ct-btn secondary full"
                  disabled={busy}
                  onClick={() => void takeNextTransaction()}
                >
                  <ArrowRight size={15} />
                  <span>Ambil Transaksi Berikutnya</span>
                </button>
              ) : null}
            </div>
          ) : running ? (
            <div className="ct-action-row running">
              <button type="button" className="ct-btn secondary" onClick={pauseTimer}>
                <Pause size={16} />
                <span>Jeda</span>
              </button>
              <button type="button" className="ct-btn danger" onClick={requestStop}>
                <Square size={14} fill="currentColor" />
                <span>Selesai</span>
              </button>
            </div>
          ) : elapsed > 0 ? (
            <div className="ct-action-row paused">
              <button type="button" className="ct-btn primary" disabled={!canStart} onClick={start}>
                <Play size={16} fill="currentColor" />
                <span>Lanjutkan</span>
              </button>
              <button type="button" className="ct-btn danger-soft" onClick={requestStop}>
                <Square size={14} fill="currentColor" />
                <span>Selesai</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="ct-btn primary full"
              disabled={!canStart}
              onClick={start}
            >
              {claiming ? <Loader2 size={17} className="ct-spin" /> : <Play size={17} fill="currentColor" />}
              <span>{claiming ? 'Menyiapkan...' : 'Mulai Timer'}</span>
            </button>
          )}

          {message ? <p className="ct-timer-hint">{message}</p> : null}
        </section>

        {/* 3. ORDER MENU CHECKLIST (Auto-synced to selected transaction) */}
        {activeTransaction ? (
          <section className="ct-card ct-menu-card" aria-label="Pesanan Anda">
            <div className="ct-card-head">
              <div className="ct-card-title">
                <ShoppingBag size={15} />
                <span>Pesanan Transaksi {currentTransactionIndex}</span>
              </div>
              <span className={`ct-pill ${selectedProducts.length > 0 && checkedCount === selectedProducts.length ? 'ok' : ''}`}>
                {selectedProducts.length
                  ? checkedCount > 0
                    ? `${checkedCount}/${selectedProducts.length} diterima`
                    : `${selectedProducts.length} item`
                  : 'Kosong'}
              </span>
            </div>

            {selectedProducts.length ? (
              <div className="ct-menu-list">
                {selectedProducts.map((item) => {
                  const isChecked = Boolean(checkedProducts[item.id]);
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={`ct-menu-row ${isChecked ? 'checked' : ''}`}
                      onClick={() =>
                        setCheckedProducts((prev) => ({
                          ...prev,
                          [item.id]: !prev[item.id],
                        }))
                      }
                    >
                      <span className="ct-menu-check" aria-hidden="true">
                        <Check size={12} strokeWidth={3} />
                      </span>
                      <span className="ct-menu-name">{item.product}</span>
                      <span className="ct-menu-qty">×{item.qty}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="ct-empty-note">Menu belum diatur oleh fasilitator.</p>
            )}
          </section>
        ) : null}

        {/* 4. MINIMALIST CHIP-BASED REALTIME FEEDBACK */}
        {activeTransaction ? (
          <section className="ct-card ct-feedback-card" aria-label="Feedback Pelayanan">
            <div className="ct-card-head">
              <div className="ct-card-title">
                <MessageSquare size={15} />
                <span>Feedback Pelayanan</span>
              </div>
              <span className={`ct-pill ${noteSavedFlash ? 'ok' : ''}`}>
                {noteSaving
                  ? 'Menyimpan...'
                  : noteSavedFlash
                    ? 'Tersimpan'
                    : filledFeedbackCount > 0
                      ? `${filledFeedbackCount} diisi`
                      : 'Opsional'}
              </span>
            </div>

            <div className="ct-chip-grid" role="tablist" aria-label="Kategori feedback">
              {SERVICE_CATEGORIES.map((category) => {
                const filled = Boolean(serviceRatings[category.key].desc.trim());
                const isOpen = activeFeedbackTab === category.key;
                return (
                  <button
                    type="button"
                    key={category.key}
                    role="tab"
                    aria-selected={isOpen}
                    className={`ct-cat-chip ${isOpen ? 'open' : ''} ${filled ? 'filled' : ''}`}
                    onClick={() => setActiveFeedbackTab((prev) => (prev === category.key ? null : category.key))}
                  >
                    {filled ? <span className="ct-cat-dot" aria-hidden="true" /> : null}
                    <span>{category.shortLabel}</span>
                  </button>
                );
              })}
              <button
                type="button"
                role="tab"
                aria-selected={activeFeedbackTab === 'Catatan'}
                className={`ct-cat-chip ${activeFeedbackTab === 'Catatan' ? 'open' : ''} ${extraOption.trim() ? 'filled' : ''}`}
                onClick={() => setActiveFeedbackTab((prev) => (prev === 'Catatan' ? null : 'Catatan'))}
              >
                {extraOption.trim() ? <span className="ct-cat-dot" aria-hidden="true" /> : null}
                <span>Lainnya</span>
              </button>
            </div>

            {activeFeedbackTab ? (
              <div className="ct-feedback-editor">
                {activeFeedbackTab === 'Catatan' ? (
                  <>
                    <label className="ct-feedback-label" htmlFor="ct-extra-note">
                      Catatan Tambahan
                    </label>
                    <input
                      id="ct-extra-note"
                      className="ct-feedback-input"
                      value={extraOption}
                      placeholder="Tambahkan catatan lain tentang pelayanan..."
                      onChange={(event) => setExtraOption(event.target.value)}
                    />
                  </>
                ) : (() => {
                  const category = SERVICE_CATEGORIES.find((c) => c.key === activeFeedbackTab)!;
                  const currentVal = serviceRatings[category.key].desc;
                  return (
                    <>
                      <div className="ct-feedback-label">{category.label}</div>
                      <div className="ct-quick-tags">
                        {category.quickTags.map((tag) => {
                          const active = hasTagInText(currentVal, tag);
                          return (
                            <button
                              type="button"
                              key={tag}
                              className={`ct-qtag ${active ? 'active' : ''}`}
                              onClick={() => {
                                const next = toggleTagInText(currentVal, tag);
                                setServiceRatings((curr) => ({
                                  ...curr,
                                  [category.key]: { desc: next, selected: Boolean(next.trim()) },
                                }));
                              }}
                            >
                              {active ? <Check size={11} strokeWidth={3} /> : null}
                              <span>{tag}</span>
                            </button>
                          );
                        })}
                      </div>
                      <input
                        className="ct-feedback-input"
                        value={currentVal}
                        placeholder={category.placeholder}
                        onChange={(event) =>
                          setServiceRatings((curr) => ({
                            ...curr,
                            [category.key]: {
                              desc: event.target.value,
                              selected: Boolean(event.target.value.trim()),
                            },
                          }))
                        }
                      />
                    </>
                  );
                })()}
              </div>
            ) : filledFeedbackCount > 0 || keterangan.trim() ? (
              <div className="ct-feedback-preview">
                {(filledFeedbackCount > 0 ? serializeRatings(serviceRatings, extraOption) : keterangan)
                  .split('\n')
                  .filter((line) => line.trim())
                  .map((line, i) => (
                    <div key={i} className="ct-feedback-line">
                      {line}
                    </div>
                  ))}
              </div>
            ) : null}
          </section>
        ) : null}
      </div>

      {/* CLEAN MINIMALIST STOP CONFIRMATION MODAL */}
      {confirmStop ? (
        <div className="ct-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ct-stop-title">
          <div className="ct-modal-card">
            <div className="ct-modal-ring" aria-label={`Simpan otomatis dalam ${countdown} detik`}>
              <b>{countdown}</b>
              <small>dtk</small>
            </div>
            <div className="ct-modal-time">
              Transaksi {currentTransactionIndex} • {msToTimer(elapsed)}
            </div>
            <h2 id="ct-stop-title">Semua pesanan sudah diterima?</h2>
            <p>
              Tekan <b>Ya, Simpan</b> jika pesanan sudah lengkap. Timer akan tersimpan otomatis saat hitungan habis.
            </p>
            <div className="ct-modal-actions">
              <button type="button" className="ct-btn primary full" onClick={() => void saveCurrentTimer()}>
                <Check size={16} strokeWidth={2.8} />
                <span>Ya, Simpan Waktu</span>
              </button>
              <button type="button" className="ct-btn secondary full" onClick={cancelStop}>
                <RotateCcw size={15} />
                <span>Batal, Lanjut Timer</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
