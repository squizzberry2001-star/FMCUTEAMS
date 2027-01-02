'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkCheck,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Layers,
  Loader2,
  Minus,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { NsoLink as Link, useParams } from '@nso/routerShim';
import { getReport, saveReport, evictNsoLocalStorageReports } from '@nso/lib/localStore';
import { loadRemoteReport, mergeRemoteAudienceData, remoteDb, subscribeReport, upsertRemoteReport } from '@nso/lib/remoteStore';
import { getServerNowIso, syncServerClock } from '@nso/lib/serverTime';
import { makeSpeedGroup, makeTransaction, syncCrewDependentRows } from '@nso/lib/reportDefaults';
import { uid } from '@nso/lib/normalize';
import { mergeProductMasters, NSO_PRODUCT_MASTER_SHEET_URL } from '@nso/lib/productMaster';
import { useLiveProductMaster } from '@nso/lib/liveProductMaster';
import { exportProductListPdf } from '@nso/lib/productListPdf';
import { exportProductUsageExcel } from '@nso/lib/productUsageExcel';
import { ProductLine, ProductMasterItem, ReportData, SpeedAccuracyGroup } from '@nso/lib/types';
import { confirmDialog } from '../../components/common/ConfirmDialogHost';
import { showToast } from '../../components/common/ToastHost';
import { triggerHaptic } from '../../utils/haptics';

function productDisplayName(item: ProductMasterItem) {
  return `${item.category} - ${item.name}${item.article ? ` (${item.article})` : ''}`;
}

function ProductSelect({
  master,
  value,
  onChange,
}: {
  master: ProductMasterItem[];
  value: string;
  onChange: (item: ProductMasterItem) => void;
}) {
  const [query, setQuery] = useState('');
  const selected = master.find((item) => item.name === value) ?? master[0];
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!normalizedQuery) return master;
    return master
      .filter((item) => [item.category, item.article, item.name].join(' ').toLowerCase().includes(normalizedQuery))
      .slice(0, 90);
  }, [master, normalizedQuery]);

  const kitchen = useMemo(() => filtered.filter((item) => item.category === 'Kitchen'), [filtered]);
  const beverage = useMemo(() => filtered.filter((item) => item.category === 'Beverage'), [filtered]);
  const grocery = useMemo(() => filtered.filter((item) => item.category === 'Grocery'), [filtered]);

  return (
    <div className="nso-prd-select">
      <div className="nso-prd-search-box">
        <Search size={14} className="nso-prd-search-icon" aria-hidden="true" />
        <input
          type="search"
          value={query}
          placeholder="Cari nama produk / kode artikel..."
          onChange={(event) => setQuery(event.target.value)}
        />
        {query ? (
          <button
            type="button"
            className="nso-prd-search-clear"
            aria-label="Bersihkan pencarian"
            onClick={() => setQuery('')}
          >
            <X size={13} />
          </button>
        ) : null}
      </div>

      {normalizedQuery && filtered.length ? (
        <div className="nso-prd-suggestions">
          {filtered.slice(0, 6).map((item) => (
            <button
              type="button"
              key={item.id}
              className="nso-prd-suggestion-item"
              onClick={() => {
                triggerHaptic('light');
                onChange(item);
                setQuery('');
              }}
            >
              <b>{item.name}</b>
              <small>
                {item.category} • {item.article || '-'}
              </small>
            </button>
          ))}
        </div>
      ) : null}

      {normalizedQuery && !filtered.length ? (
        <small className="nso-prd-empty-hint">Produk tidak ditemukan.</small>
      ) : null}

      <select
        className="nso-prd-native-select"
        value={selected?.id ?? ''}
        onChange={(event) => {
          const item = master.find((option) => option.id === event.target.value);
          if (item) onChange(item);
        }}
      >
        <option value="">Pilih produk</option>
        {beverage.length ? (
          <optgroup label="Beverage">
            {beverage.map((item) => (
              <option key={item.id} value={item.id}>
                {productDisplayName(item)}
              </option>
            ))}
          </optgroup>
        ) : null}
        {kitchen.length ? (
          <optgroup label="Kitchen">
            {kitchen.map((item) => (
              <option key={item.id} value={item.id}>
                {productDisplayName(item)}
              </option>
            ))}
          </optgroup>
        ) : null}
        {grocery.length ? (
          <optgroup label="Grocery">
            {grocery.map((item) => (
              <option key={item.id} value={item.id}>
                {productDisplayName(item)}
              </option>
            ))}
          </optgroup>
        ) : null}
      </select>
    </div>
  );
}

function QtyStepper({ value, onCommit }: { value: number; onCommit: (qty: number) => void }) {
  const safeVal = Math.max(1, Math.floor(Number(value) || 1));
  const [draft, setDraft] = useState(String(safeVal));
  useEffect(() => {
    setDraft(String(safeVal));
  }, [safeVal]);

  function commit(raw?: string) {
    const parsed = Number(raw ?? draft);
    const next = Number.isFinite(parsed) && parsed > 0 ? Math.min(999, Math.floor(parsed)) : 1;
    setDraft(String(next));
    onCommit(next);
  }

  return (
    <div className="nso-prd-qty">
      <button
        type="button"
        className="nso-prd-qty-btn"
        aria-label="Kurangi qty"
        disabled={safeVal <= 1}
        onClick={() => {
          triggerHaptic('light');
          commit(String(Math.max(1, safeVal - 1)));
        }}
      >
        <Minus size={13} strokeWidth={2.5} />
      </button>
      <input
        aria-label="Qty"
        type="text"
        inputMode="numeric"
        value={draft}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, ''))}
        onBlur={() => commit()}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
      />
      <button
        type="button"
        className="nso-prd-qty-btn"
        aria-label="Tambah qty"
        onClick={() => {
          triggerHaptic('light');
          commit(String(safeVal + 1));
        }}
      >
        <Plus size={13} strokeWidth={2.5} />
      </button>
    </div>
  );
}

export default function ProductAdminPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [report, setReport] = useState<ReportData | null>(null);
  const [status, setStatus] = useState('Memuat data produk...');
  const [syncState, setSyncState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [busyLabel, setBusyLabel] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [selectedTransactionId, setSelectedTransactionId] = useState('');
  const lastSnapshotRef = useRef('');
  const dirtyUntilRef = useRef(0);
  const skipAutosaveRef = useRef(false);
  const latestReportRef = useRef<ReportData | null>(null);
  const hasPendingAutosaveRef = useRef(false);
  latestReportRef.current = report;

  useEffect(() => {
    const flushPendingSave = () => {
      if (!hasPendingAutosaveRef.current || !latestReportRef.current) return;
      hasPendingAutosaveRef.current = false;
      const synced = syncCrewDependentRows({ ...latestReportRef.current, updatedAt: getServerNowIso() });
      try {
        saveReport(synced);
        lastSnapshotRef.current = JSON.stringify({ ...synced, updatedAt: '' });
      } catch {
        /* ignore */
      }
      if (remoteDb) {
        void upsertRemoteReport(synced).catch(() => undefined);
      }
    };
    window.addEventListener('pagehide', flushPendingSave);
    return () => {
      window.removeEventListener('pagehide', flushPendingSave);
      flushPendingSave();
    };
  }, []);

  async function load() {
    let loaded: ReportData | null = null;
    try {
      loaded = await loadRemoteReport(id);
    } catch {
      /* local fallback */
    }
    loaded = loaded ?? getReport(id);
    const synced = loaded ? syncCrewDependentRows(loaded) : null;
    skipAutosaveRef.current = true;
    lastSnapshotRef.current = synced ? JSON.stringify({ ...synced, updatedAt: '' }) : '';
    setReport(synced);
    setStatus(synced ? 'Tersimpan' : 'Data store tidak ditemukan.');
  }

  useEffect(() => {
    void syncServerClock();
    let receivedSnapshot = false;
    const unsub = subscribeReport(id, (liveReport) => {
      const isInitial = !receivedSnapshot;
      receivedSnapshot = true;
      const synced = syncCrewDependentRows(liveReport);
      setReport((current) => {
        if (!current || isInitial) {
          skipAutosaveRef.current = true;
          lastSnapshotRef.current = JSON.stringify({ ...synced, updatedAt: '' });
          return synced;
        }
        const isDirty = Date.now() < dirtyUntilRef.current;
        const merged = isDirty
          ? mergeRemoteAudienceData(current, synced)
          : mergeRemoteAudienceData(synced, current);
        const mergedSig = JSON.stringify({ ...merged, updatedAt: '' });
        if (mergedSig === JSON.stringify({ ...current, updatedAt: '' })) return current;
        if (!isDirty) {
          skipAutosaveRef.current = true;
          lastSnapshotRef.current = mergedSig;
        }
        return merged;
      });
      setStatus(isInitial ? 'Tersimpan' : 'Realtime update');
      setSyncState('saved');
    });
    const fallbackTimer = window.setTimeout(() => {
      if (!receivedSnapshot) void load();
    }, 2800);
    return () => {
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, [id]);

  useEffect(() => {
    if (!report) return;
    const snapshot = JSON.stringify({ ...report, updatedAt: '' });
    if (skipAutosaveRef.current) {
      skipAutosaveRef.current = false;
      lastSnapshotRef.current = snapshot;
      hasPendingAutosaveRef.current = false;
      return;
    }
    if (!lastSnapshotRef.current || snapshot === lastSnapshotRef.current) return;
    dirtyUntilRef.current = Date.now() + 2500;
    hasPendingAutosaveRef.current = true;
    setSyncState('saving');
    setStatus('Menyimpan...');
    const timeout = window.setTimeout(async () => {
      hasPendingAutosaveRef.current = false;
      const synced = syncCrewDependentRows({ ...report, updatedAt: getServerNowIso() });
      try {
        if (remoteDb) {
          const saved = await upsertRemoteReport(synced);
          lastSnapshotRef.current = JSON.stringify({ ...(saved ?? synced), updatedAt: '' });
        } else {
          saveReport(synced);
          lastSnapshotRef.current = JSON.stringify({ ...synced, updatedAt: '' });
        }
        setSyncState('saved');
        setStatus('Tersimpan');
      } catch {
        saveReport(synced);
        lastSnapshotRef.current = JSON.stringify({ ...synced, updatedAt: '' });
        setSyncState('error');
        setStatus('Tersimpan lokal');
      }
      dirtyUntilRef.current = Date.now() + 800;
    }, 700);
    return () => window.clearTimeout(timeout);
  }, [report]);

  const liveMaster = useLiveProductMaster();
  const productMaster = useMemo(
    () => mergeProductMasters(liveMaster.items, report?.productMaster),
    [liveMaster.items, report?.productMaster]
  );
  const selectedGroup = useMemo(() => {
    if (!report) return null;
    return report.speedGroups.find((group) => group.id === selectedGroupId) ?? report.speedGroups[0] ?? null;
  }, [report, selectedGroupId]);
  const selectedTransaction = useMemo(() => {
    if (!selectedGroup) return null;
    return (
      selectedGroup.transactions.find((trx) => trx.id === selectedTransactionId) ??
      selectedGroup.transactions[0] ??
      null
    );
  }, [selectedGroup, selectedTransactionId]);

  useEffect(() => {
    if (!report) return;
    const firstGroup = report.speedGroups[0]?.id ?? '';
    if (!selectedGroupId || !report.speedGroups.some((group) => group.id === selectedGroupId)) {
      setSelectedGroupId(firstGroup);
    }
  }, [report?.speedGroups, selectedGroupId, report]);

  useEffect(() => {
    if (!selectedGroup) return;
    const firstTrx = selectedGroup.transactions[0]?.id ?? '';
    if (!selectedTransactionId || !selectedGroup.transactions.some((trx) => trx.id === selectedTransactionId)) {
      setSelectedTransactionId(firstTrx);
    }
  }, [selectedGroup, selectedTransactionId]);

  function patch(next: (current: ReportData) => ReportData) {
    dirtyUntilRef.current = Date.now() + 2500;
    setReport((current) => (current ? syncCrewDependentRows(next(current)) : current));
  }

  function updateGroup(groupId: string, nextGroup: Partial<SpeedAccuracyGroup>) {
    const ts = getServerNowIso();
    patch((r) => ({
      ...r,
      speedGroups: r.speedGroups.map((g) => (g.id === groupId ? { ...g, ...nextGroup, updatedAt: ts } : g)),
    }));
  }

  function updateTransaction(
    group: SpeedAccuracyGroup,
    trxId: string,
    nextTransaction: Partial<SpeedAccuracyGroup['transactions'][number]>
  ) {
    const groupId = group.id;
    const ts = getServerNowIso();
    patch((r) => ({
      ...r,
      speedGroups: r.speedGroups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              updatedAt: ts,
              transactions: g.transactions.map((trx) =>
                trx.id === trxId ? { ...trx, ...nextTransaction, updatedAt: ts } : trx
              ),
            }
          : g
      ),
    }));
  }

  async function deleteTransaction(group: SpeedAccuracyGroup, trxId: string) {
    const groupId = group.id;
    const latestGroup = latestReportRef.current?.speedGroups.find((g) => g.id === groupId) ?? group;
    if (latestGroup.transactions.length <= 1) {
      showToast('Minimal harus ada 1 transaksi.', 'warning', 2600);
      return;
    }
    const ok = await confirmDialog({
      title: 'Hapus Transaksi',
      message: 'Hapus transaksi ini dari kelompok simulasi?',
      confirmLabel: 'Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    let fallbackNextTrxId = '';
    const ts = getServerNowIso();
    patch((r) => {
      const targetGroup = r.speedGroups.find((g) => g.id === groupId);
      if (!targetGroup || targetGroup.transactions.length <= 1) return r;
      const remaining = targetGroup.transactions.filter((trx) => trx.id !== trxId);
      fallbackNextTrxId = remaining[0]?.id ?? '';
      return {
        ...r,
        deletedTransactionIds: Array.from(new Set([...(r.deletedTransactionIds ?? []), trxId])),
        speedGroups: r.speedGroups.map((g) =>
          g.id === groupId ? { ...g, updatedAt: ts, transactions: remaining } : g
        ),
      };
    });
    if (fallbackNextTrxId) setSelectedTransactionId(fallbackNextTrxId);
    showToast('Transaksi dihapus', 'info', 2000);
  }

  function nextTransactionNumber(group: SpeedAccuracyGroup) {
    return (
      Math.max(
        0,
        ...group.transactions.map((t, i) => {
          const n = Number(t.label);
          return Number.isFinite(n) && n > 0 ? n : i + 1;
        })
      ) + 1
    );
  }

  function addTransaction(group: SpeedAccuracyGroup) {
    const groupId = group.id;
    const latestGroup = latestReportRef.current?.speedGroups.find((g) => g.id === groupId) ?? group;
    const nextNum = nextTransactionNumber(latestGroup);
    const created = makeTransaction(nextNum, undefined, productMaster);
    const ts = getServerNowIso();
    patch((r) => ({
      ...r,
      speedGroups: r.speedGroups.map((g) =>
        g.id === groupId ? { ...g, updatedAt: ts, transactions: [...g.transactions, created] } : g
      ),
    }));
    setSelectedTransactionId(created.id);
    triggerHaptic('light');
    showToast(`Transaksi ${nextNum} ditambahkan`, 'success', 1800);
  }

  function duplicateTransaction(group: SpeedAccuracyGroup, source: SpeedAccuracyGroup['transactions'][number]) {
    const groupId = group.id;
    const latestGroup = latestReportRef.current?.speedGroups.find((g) => g.id === groupId) ?? group;
    const latestSource = latestGroup.transactions.find((t) => t.id === source.id) ?? source;
    const nextNum = nextTransactionNumber(latestGroup);
    const base = makeTransaction(nextNum, undefined, productMaster);
    const clonedProducts: ProductLine[] = latestSource.products.map((p) => ({
      ...p,
      id: uid('prd'),
    }));
    const duplicated = {
      ...base,
      label: String(nextNum),
      products: clonedProducts.length ? clonedProducts : base.products,
    };
    const nextLength = latestGroup.transactions.length + 1;
    const ts = getServerNowIso();
    patch((r) => ({
      ...r,
      speedGroups: r.speedGroups.map((g) =>
        g.id === groupId ? { ...g, updatedAt: ts, transactions: [...g.transactions, duplicated] } : g
      ),
    }));
    setSelectedTransactionId(duplicated.id);
    triggerHaptic('success');
    showToast(`Transaksi diduplikasi ke T${nextLength}`, 'success', 2000);
  }

  function updateProduct(
    group: SpeedAccuracyGroup,
    trxId: string,
    productId: string,
    nextProduct: Partial<ProductLine>
  ) {
    const groupId = group.id;
    const ts = getServerNowIso();
    patch((r) => ({
      ...r,
      speedGroups: r.speedGroups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              updatedAt: ts,
              transactions: g.transactions.map((trx) =>
                trx.id === trxId
                  ? {
                      ...trx,
                      updatedAt: ts,
                      products: trx.products.map((product) =>
                        product.id === productId ? { ...product, ...nextProduct } : product
                      ),
                    }
                  : trx
              ),
            }
          : g
      ),
    }));
  }

  function addGroup() {
    const nextGroup = makeSpeedGroup((report?.speedGroups.length ?? 0) + 1);
    patch((r) => ({ ...r, speedGroups: [...r.speedGroups, nextGroup] }));
    setSelectedGroupId(nextGroup.id);
    setSelectedTransactionId(nextGroup.transactions[0]?.id ?? '');
    triggerHaptic('light');
    showToast(`${nextGroup.title} ditambahkan`, 'success', 1800);
  }

  function addProduct(group: SpeedAccuracyGroup, trxId: string) {
    const groupId = group.id;
    const first = productMaster[0];
    if (!first) return;
    const ts = getServerNowIso();
    const addedLine: ProductLine = {
      id: uid('prd'),
      product: first.name,
      article: first.article,
      category: first.category,
      qty: 1,
    };
    patch((r) => ({
      ...r,
      speedGroups: r.speedGroups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              updatedAt: ts,
              transactions: g.transactions.map((trx) =>
                trx.id === trxId
                  ? { ...trx, updatedAt: ts, products: [...trx.products, addedLine] }
                  : trx
              ),
            }
          : g
      ),
    }));
    triggerHaptic('light');
  }

  async function deleteProduct(group: SpeedAccuracyGroup, trxId: string, productId: string) {
    const groupId = group.id;
    const ok = await confirmDialog({
      title: 'Hapus Produk',
      message: 'Hapus produk ini dari transaksi?',
      confirmLabel: 'Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    const first = productMaster[0];
    const ts = getServerNowIso();
    patch((r) => ({
      ...r,
      speedGroups: r.speedGroups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              updatedAt: ts,
              transactions: g.transactions.map((trx) => {
                if (trx.id !== trxId) return trx;
                const nextProducts = trx.products.filter((product) => product.id !== productId);
                return {
                  ...trx,
                  updatedAt: ts,
                  products: nextProducts.length
                    ? nextProducts
                    : first
                      ? [{ id: uid('prd'), product: first.name, article: first.article, category: first.category, qty: 1 }]
                      : [],
                };
              }),
            }
          : g
      ),
    }));
    showToast('Produk dihapus', 'info', 2000);
  }

  async function printProductList() {
    if (!report) return;
    setBusyLabel('Membuat Reservasi List...');
    try {
      await exportProductListPdf(report);
      showToast('Daftar reservasi produk siap dicetak', 'success', 2200);
    } finally {
      setBusyLabel('');
    }
  }

  async function saveGlobalTemplate() {
    if (!report) return;
    const ok = await confirmDialog({
      title: 'Simpan Template Bawaan',
      message: 'Jadikan kelompok dan produk saat ini sebagai Template Bawaan untuk pembuatan report NSO baru?',
      confirmLabel: 'Simpan Template',
      tone: 'primary',
    });
    if (!ok) return;
    try {
      const sanitizedGroups: SpeedAccuracyGroup[] = (latestReportRef.current ?? report).speedGroups.map(
        (group) => ({
          ...group,
          timerEnabled: false,
          roleAssignments: { Cashier: [], Kitchen: [], Beverage: [], Support: [] },
          transactions: group.transactions.map((trx) => ({
            ...trx,
            products: trx.products.map((p) => ({ ...p })),
            actualTime: '',
            keterangan: '',
            gapFinding: '',
            correction: '',
            customerName: undefined,
            cashierCrewId: undefined,
            cashierCrewName: undefined,
            lockedByDeviceId: undefined,
            capturedByDeviceId: undefined,
            timerStatus: undefined,
            timerStartedAtMs: undefined,
            timerAccumulatedMs: undefined,
          })),
        })
      );
      const templateData = {
        speedGroups: sanitizedGroups,
        productMaster: (latestReportRef.current ?? report).productMaster,
        updatedAt: new Date().toISOString(),
      };
      const serialized = JSON.stringify(templateData);
      try {
        localStorage.setItem('nso_global_template', serialized);
      } catch {
        evictNsoLocalStorageReports(report.id, 0);
        localStorage.setItem('nso_global_template', serialized);
      }
      showToast('Template bawaan disimpan untuk report NSO baru!', 'success', 3200);
    } catch (e) {
      showToast('Gagal menyimpan template: ' + String(e), 'error', 4000);
    }
  }

  async function exportUsageExcel() {
    if (!report) return;
    setBusyLabel('Membuat Excel pemakaian produk...');
    try {
      const exported = await exportProductUsageExcel(report);
      if (exported) {
        showToast('Excel pemakaian produk berhasil didownload', 'success', 2600);
      }
    } finally {
      setBusyLabel('');
    }
  }

  if (!report) {
    return (
      <main className="nso-aud-shell">
        <section className="nso-aud-card">
          <div className="nso-aud-stripe" aria-hidden="true" />
          <div className="nso-aud-body" style={{ textAlign: 'center', padding: '28px 18px' }}>
            {status.includes('Memuat') ? (
              <Loader2 size={24} className="ct-spin" style={{ margin: '0 auto', color: '#00a651' }} />
            ) : null}
            <p className="nso-aud-sub">{status}</p>
            <Link className="nso-v3-icon-btn" style={{ margin: '6px auto 0' }} href="/facilitator">
              <ArrowLeft size={14} />
              <span>Kembali ke Beranda NSO</span>
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const selectedTrxIndex =
    selectedGroup && selectedTransaction
      ? selectedGroup.transactions.findIndex((trx) => trx.id === selectedTransaction.id)
      : -1;

  return (
    <main className="app-shell facilitator-app nso-v2-editor nso-v3-page">
      {/* STICKY MINIMALIST v3 TOPBAR */}
      <header className="nso-v3-topbar no-print">
        <div className="nso-v3-topbar-left">
          <Link
            className="nso-v3-icon-btn square"
            href={`/facilitator/${report.id}?phase=team`}
            title="Kembali ke Simulasi Team"
            aria-label="Kembali ke Simulasi Team"
          >
            <ArrowLeft size={16} />
          </Link>
          <div className="nso-v3-topbar-title">
            <b>Produk &amp; Export • {report.storeName}</b>
            <div className="nso-v3-topbar-sub">
              <span className={`nso-v3-dot ${syncState}`} />
              <span>{status}</span>
            </div>
          </div>
        </div>

        <div className="nso-v3-topbar-actions">
          <button
            type="button"
            className="nso-v3-icon-btn compact"
            disabled={liveMaster.syncing || Boolean(busyLabel)}
            onClick={async () => {
              setBusyLabel('Menyinkronkan master produk dari Google Sheet...');
              try {
                const syncedItems = await liveMaster.refresh();
                showToast(`Master produk tersinkronisasi (${syncedItems.length} item)`, 'success', 2600);
              } finally {
                setBusyLabel('');
              }
            }}
            title="Sinkronisasi master produk terbaru dari Google Sheet"
          >
            <RefreshCw size={13} className={liveMaster.syncing ? 'ct-spin' : ''} />
            <span>Sync</span>
          </button>
          <button
            type="button"
            className="nso-v3-icon-btn primary compact"
            disabled={Boolean(busyLabel)}
            onClick={exportUsageExcel}
            title="Export rekap pemakaian produk ke Excel"
          >
            <FileSpreadsheet size={14} />
            <span>Excel</span>
          </button>
        </div>
      </header>

      <div className="nso-v3-container" style={{ paddingBottom: 32 }}>
        {busyLabel ? (
          <div className="nso-v3-crop-status" role="status" aria-live="polite">
            <Loader2 size={14} className="ct-spin" />
            <span>{busyLabel}</span>
          </div>
        ) : null}

        {/* MASTER DATA & QUICK ACTIONS CARD */}
        <section className="nso-prd-card">
          <div className="nso-prd-master-top">
            <div className="nso-prd-master-info">
              <span className="nso-prd-master-icon" aria-hidden="true">
                <Package size={16} />
              </span>
              <div style={{ minWidth: 0 }}>
                <b>{productMaster.length} Master Produk Aktif</b>
                <span>
                  {liveMaster.syncing
                    ? 'Menyinkronkan Google Sheet...'
                    : liveMaster.error
                      ? `Mode offline (${liveMaster.error})`
                      : `Terhubung Google Sheet${
                          liveMaster.syncedAt
                            ? ` • ${new Date(liveMaster.syncedAt).toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}`
                            : ''
                        }`}
                </span>
              </div>
            </div>
            <a
              href={liveMaster.sourceUrl || NSO_PRODUCT_MASTER_SHEET_URL}
              target="_blank"
              rel="noreferrer"
              className="nso-v3-icon-btn blue compact"
              style={{ textDecoration: 'none' }}
            >
              <ExternalLink size={13} />
              <span>Sheet</span>
            </a>
          </div>

          <div className="nso-prd-quick-actions">
            <button
              type="button"
              className="nso-v3-icon-btn compact"
              disabled={Boolean(busyLabel)}
              onClick={printProductList}
              title="Cetak daftar reservasi produk"
            >
              <Printer size={13} />
              <span>Cetak List</span>
            </button>
            <button
              type="button"
              className="nso-v3-icon-btn compact"
              onClick={() => void saveGlobalTemplate()}
              title="Simpan sebagai template bawaan untuk store NSO baru"
            >
              <BookmarkCheck size={13} />
              <span>Template</span>
            </button>
          </div>
        </section>

        {/* STEP 1: KELOMPOK SIMULASI */}
        <section className="nso-prd-card">
          <div className="nso-prd-section-head">
            <div className="nso-prd-step-title">
              <span className="nso-prd-step-num">1</span>
              <div>
                <h2>Pilih Kelompok</h2>
                <span>{report.speedGroups.length} kelompok tersedia</span>
              </div>
            </div>
            <button type="button" className="nso-v3-icon-btn primary compact" onClick={addGroup}>
              <Plus size={14} />
              <span>Kelompok</span>
            </button>
          </div>

          <div className="nso-prd-group-grid">
            {report.speedGroups.map((group) => {
              const active = selectedGroup?.id === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  className={`nso-prd-group-pill ${active ? 'active' : ''}`}
                  onClick={() => {
                    triggerHaptic('light');
                    setSelectedGroupId(group.id);
                    setSelectedTransactionId(group.transactions[0]?.id ?? '');
                  }}
                >
                  <div className="nso-prd-group-pill-top">
                    <b>{group.title}</b>
                    <span className="nso-prd-count-chip">{group.transactions.length} trx</span>
                  </div>
                  <small>{group.modeLabel}</small>
                </button>
              );
            })}
          </div>
        </section>

        {/* STEP 2: PILIH / DUPLIKAT TRANSAKSI */}
        {selectedGroup ? (
          <section className="nso-prd-card">
            <div className="nso-prd-section-head">
              <div className="nso-prd-step-title">
                <span className="nso-prd-step-num">2</span>
                <div>
                  <h2>Transaksi • {selectedGroup.title}</h2>
                  <span>Tap transaksi untuk atur daftar produk</span>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {selectedTransaction ? (
                  <button
                    type="button"
                    className="nso-v3-icon-btn blue compact"
                    title="Duplikat daftar produk transaksi aktif ke transaksi baru"
                    onClick={() => duplicateTransaction(selectedGroup, selectedTransaction)}
                  >
                    <Copy size={13} />
                    <span>Duplikat</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  className="nso-v3-icon-btn primary compact"
                  onClick={() => addTransaction(selectedGroup)}
                >
                  <Plus size={14} />
                  <span>Transaksi</span>
                </button>
              </div>
            </div>

            <div className="nso-prd-trx-row">
              {selectedGroup.transactions.map((trx, index) => {
                const active = selectedTransaction?.id === trx.id;
                return (
                  <div className={`nso-prd-trx-chip ${active ? 'active' : ''}`} key={trx.id}>
                    <button
                      type="button"
                      className="nso-prd-trx-main"
                      onClick={() => {
                        triggerHaptic('light');
                        setSelectedTransactionId(trx.id);
                      }}
                    >
                      <b>T{index + 1}</b>
                      <small>{trx.products.length} item</small>
                    </button>
                    {selectedGroup.transactions.length > 1 ? (
                      <button
                        type="button"
                        className="nso-prd-trx-del"
                        title={`Hapus Transaksi ${index + 1}`}
                        aria-label={`Hapus Transaksi ${index + 1}`}
                        onClick={() => void deleteTransaction(selectedGroup, trx.id)}
                      >
                        <X size={12} />
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* STEP 3: LIST PRODUK TRANSAKSI AKTIF */}
        {selectedGroup && selectedTransaction ? (
          <section className="nso-prd-card">
            <div className="nso-prd-section-head">
              <div className="nso-prd-step-title">
                <span className="nso-prd-step-num">3</span>
                <div>
                  <h2>
                    List Produk • T{selectedTrxIndex + 1}
                  </h2>
                  <span>
                    {selectedTransaction.products.length} produk • Total qty{' '}
                    {selectedTransaction.products.reduce((acc, p) => acc + Math.max(1, Number(p.qty) || 1), 0)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="nso-v3-icon-btn primary compact"
                onClick={() => addProduct(selectedGroup, selectedTransaction.id)}
              >
                <Plus size={14} />
                <span>Produk</span>
              </button>
            </div>

            <div className="nso-prd-label-row">
              <label htmlFor="nso-prd-trx-label">
                <Layers size={12} />
                <span>Label Transaksi</span>
              </label>
              <input
                id="nso-prd-trx-label"
                value={selectedTransaction.label}
                placeholder={`Contoh: ${selectedTrxIndex + 1}`}
                onChange={(event) =>
                  updateTransaction(selectedGroup, selectedTransaction.id, { label: event.target.value })
                }
              />
            </div>

            <div className="nso-prd-item-list">
              {selectedTransaction.products.map((product, idx) => (
                <div className="nso-prd-item-row" key={product.id}>
                  <div className="nso-prd-item-head">
                    <span className="nso-prd-item-badge">
                      #{idx + 1} • {product.category || 'Produk'}
                    </span>
                    <div className="nso-prd-item-controls">
                      <QtyStepper
                        value={product.qty}
                        onCommit={(qty) => updateProduct(selectedGroup, selectedTransaction.id, product.id, { qty })}
                      />
                      <button
                        type="button"
                        className="nso-v3-icon-btn danger square"
                        style={{ width: 32, height: 32, minWidth: 32, borderRadius: 9 }}
                        title="Hapus produk"
                        aria-label={`Hapus produk ${product.product}`}
                        onClick={() => void deleteProduct(selectedGroup, selectedTransaction.id, product.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  <ProductSelect
                    master={productMaster}
                    value={product.product}
                    onChange={(item) =>
                      updateProduct(selectedGroup, selectedTransaction.id, product.id, {
                        product: item.name,
                        article: item.article,
                        category: item.category,
                      })
                    }
                  />
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}
