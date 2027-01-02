'use client';

import { KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Loader2,
  Minus,
  Package,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useParams } from '@nso/routerShim';
import { findReportByToken, saveReport } from '@nso/lib/localStore';
import {
  getPublicStoreByToken,
  mergeRemoteAudienceData,
  remoteDb,
  submitAudienceLeftoverProducts,
  subscribeReportByToken,
} from '@nso/lib/remoteStore';
import { getServerNowIso, syncServerClock } from '@nso/lib/serverTime';
import { syncCrewDependentRows } from '@nso/lib/reportDefaults';
import { mergeProductMasters } from '@nso/lib/productMaster';
import { useLiveProductMaster } from '@nso/lib/liveProductMaster';
import { LeftoverProductLine, ProductCategory, ProductMasterItem, ReportData } from '@nso/lib/types';
import { uid } from '@nso/lib/normalize';
import { confirmDialog } from '../../components/common/ConfirmDialogHost';

type CategoryFilter = 'ALL' | ProductCategory;

const CATEGORY_TABS: { id: CategoryFilter; label: string }[] = [
  { id: 'ALL', label: 'Semua' },
  { id: 'Kitchen', label: 'Kitchen' },
  { id: 'Beverage', label: 'Beverage' },
  { id: 'Grocery', label: 'Grocery' },
];

function leftoverSignature(items: LeftoverProductLine[] | undefined): string {
  return JSON.stringify(
    (items ?? []).map((item) => [item.id, item.product, item.article, item.category, item.qty])
  );
}

export default function LeftoverProductPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [report, setReport] = useState<ReportData | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [syncState, setSyncState] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [errorMsg, setErrorMsg] = useState('');

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [toast, setToast] = useState('');

  const lastSavedSigRef = useRef('');
  const ignoreRealtimeUntilRef = useRef(0);
  const deletedIdsRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  function showToast(text: string) {
    setToast(text);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast('');
      toastTimerRef.current = null;
    }, 1800);
  }

  async function load(fromRealtime = false) {
    if (fromRealtime && Date.now() < ignoreRealtimeUntilRef.current) return;
    let loaded: ReportData | null = null;
    try {
      loaded = await getPublicStoreByToken(token);
    } catch {
      /* local fallback */
    }
    if (fromRealtime && Date.now() < ignoreRealtimeUntilRef.current) return;
    loaded = loaded ?? findReportByToken(token);
    const synced = loaded ? syncCrewDependentRows(loaded) : null;
    setReport(synced);
    setInitialLoading(false);
    if (synced) {
      lastSavedSigRef.current = leftoverSignature(synced.leftoverProducts);
      setErrorMsg('');
      setSyncState(remoteDb ? 'saved' : 'offline');
    } else {
      setErrorMsg('Link sisa produk tidak valid atau database belum aktif.');
    }
  }

  useEffect(() => {
    void syncServerClock();
    let receivedSnapshot = false;
    setInitialLoading(true);
    const unsubscribe = subscribeReportByToken(token, (liveReport) => {
      if (!liveReport) return;
      const isInitial = !receivedSnapshot;
      receivedSnapshot = true;
      const synced = syncCrewDependentRows(liveReport);
      setReport((current) => {
        if (!current || isInitial) {
          lastSavedSigRef.current = leftoverSignature(synced.leftoverProducts);
          return synced;
        }
        const isEditing = Date.now() < ignoreRealtimeUntilRef.current;
        const merged = isEditing
          ? mergeRemoteAudienceData(current, synced)
          : mergeRemoteAudienceData(synced, current);
        if (!isEditing) {
          lastSavedSigRef.current = leftoverSignature(merged.leftoverProducts);
        }
        return merged;
      });
      setInitialLoading(false);
      if (Date.now() >= ignoreRealtimeUntilRef.current) {
        setSyncState('saved');
      }
      setErrorMsg('');
    });
    const fallbackTimer = window.setTimeout(() => {
      if (!receivedSnapshot) void load(false);
    }, 3000);
    return () => {
      window.clearTimeout(fallbackTimer);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      unsubscribe();
    };
  }, [token]);

  const latestLeftoverReportRef = useRef<ReportData | null>(null);
  latestLeftoverReportRef.current = report;

  // Lightweight realtime autosave (only compares leftover list signature, never serializes full report photos!)
  useEffect(() => {
    if (!report) return;
    const currentSig = leftoverSignature(report.leftoverProducts);
    if (!lastSavedSigRef.current || currentSig === lastSavedSigRef.current) return;

    ignoreRealtimeUntilRef.current = Date.now() + 2500;
    setSyncState('saving');

    const timeout = window.setTimeout(async () => {
      const latestNow = latestLeftoverReportRef.current ?? report;
      const sentSig = leftoverSignature(latestNow.leftoverProducts);
      const synced = syncCrewDependentRows({ ...latestNow, updatedAt: getServerNowIso() });
      const deletedIds = Array.from(deletedIdsRef.current);
      ignoreRealtimeUntilRef.current = Date.now() + 2500;
      try {
        if (remoteDb) {
          const saved = await submitAudienceLeftoverProducts(token, {
            items: synced.leftoverProducts ?? [],
            deletedIds,
          });
          setReport((current) => {
            if (!current) return syncCrewDependentRows(saved);
            const merged = mergeRemoteAudienceData(current, saved);
            // If user made newer taps while save was in flight, keep lastSavedSigRef older so another save runs
            if (leftoverSignature(current.leftoverProducts) === sentSig) {
              lastSavedSigRef.current = leftoverSignature(merged.leftoverProducts);
              setSyncState('saved');
            }
            return merged;
          });
        } else {
          saveReport(synced);
          lastSavedSigRef.current = leftoverSignature(synced.leftoverProducts);
          setSyncState('offline');
        }
      } catch {
        saveReport(synced);
        lastSavedSigRef.current = leftoverSignature(synced.leftoverProducts);
        setSyncState('offline');
      }
    }, 320);

    return () => window.clearTimeout(timeout);
  }, [report?.leftoverProducts, token]);

  // Flush unsaved leftover changes when closing/leaving tab
  useEffect(() => {
    const flushLeftover = () => {
      const latest = latestLeftoverReportRef.current;
      if (!latest) return;
      const sig = leftoverSignature(latest.leftoverProducts);
      if (!lastSavedSigRef.current || sig === lastSavedSigRef.current) return;
      const synced = syncCrewDependentRows({ ...latest, updatedAt: getServerNowIso() });
      try { saveReport(synced); } catch { /* ignore */ }
      if (remoteDb) {
        void submitAudienceLeftoverProducts(token, {
          items: synced.leftoverProducts ?? [],
          deletedIds: Array.from(deletedIdsRef.current),
        }).catch(() => {});
      }
    };
    window.addEventListener('pagehide', flushLeftover);
    return () => {
      window.removeEventListener('pagehide', flushLeftover);
      flushLeftover();
    };
  }, [token]);

  function patch(next: (current: ReportData) => ReportData) {
    ignoreRealtimeUntilRef.current = Date.now() + 2500;
    setReport((current) => (current ? syncCrewDependentRows(next(current)) : current));
  }

  const liveMaster = useLiveProductMaster();
  const productMaster = useMemo(
    () => mergeProductMasters(liveMaster.items, report?.productMaster),
    [liveMaster.items, report?.productMaster]
  );
  const leftoverItems = report?.leftoverProducts ?? [];
  const totalQty = useMemo(
    () => leftoverItems.reduce((sum, item) => sum + (Number(item.qty) || 0), 0),
    [leftoverItems]
  );

  // Map existing item qty by normalized name+article so picker shows live badge
  const existingQtyByProduct = useMemo(() => {
    const map = new Map<string, LeftoverProductLine>();
    for (const line of leftoverItems) {
      map.set(line.product.trim().toLowerCase(), line);
    }
    return map;
  }, [leftoverItems]);

  const filteredSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return productMaster
      .filter((item) => (categoryFilter === 'ALL' ? true : item.category === categoryFilter))
      .filter((item) => {
        if (!q) return true;
        return [item.name, item.article, item.category].join(' ').toLowerCase().includes(q);
      })
      .slice(0, 10);
  }, [productMaster, categoryFilter, searchQuery]);

  function addFromMaster(item: ProductMasterItem) {
    window.navigator?.vibrate?.(25);
    const nowIso = getServerNowIso();
    const existing = leftoverItems.find(
      (line) =>
        line.product.trim().toLowerCase() === item.name.trim().toLowerCase() &&
        (!item.article || !line.article || line.article === item.article)
    );
    if (existing) {
      const nextQty = (Number(existing.qty) || 0) + 1;
      patch((current) => ({
        ...current,
        leftoverProducts: (current.leftoverProducts ?? []).map((line) =>
          line.id === existing.id
            ? { ...line, qty: nextQty, source: 'crew', updatedAt: nowIso }
            : line
        ),
      }));
      showToast(`${item.name} → ${nextQty}`);
    } else {
      patch((current) => ({
        ...current,
        leftoverProducts: [
          {
            id: uid('leftover'),
            product: item.name,
            article: item.article,
            category: item.category,
            qty: 1,
            source: 'crew',
            updatedAt: nowIso,
          },
          ...(current.leftoverProducts ?? []),
        ],
      }));
      showToast(`${item.name} ditambahkan`);
    }
    setSearchQuery('');
    setPickerOpen(false);
  }

  function addManualProduct(rawName: string) {
    const clean = rawName.trim();
    if (!clean) return;
    window.navigator?.vibrate?.(25);
    const nowIso = getServerNowIso();
    const existing = leftoverItems.find((line) => line.product.trim().toLowerCase() === clean.toLowerCase());
    if (existing) {
      const nextQty = (Number(existing.qty) || 0) + 1;
      patch((current) => ({
        ...current,
        leftoverProducts: (current.leftoverProducts ?? []).map((line) =>
          line.id === existing.id ? { ...line, qty: nextQty, source: 'crew', updatedAt: nowIso } : line
        ),
      }));
      showToast(`${existing.product} → ${nextQty}`);
    } else {
      const category: ProductCategory = categoryFilter === 'ALL' ? 'Kitchen' : categoryFilter;
      patch((current) => ({
        ...current,
        leftoverProducts: [
          {
            id: uid('leftover'),
            product: clean,
            article: '',
            category,
            qty: 1,
            source: 'crew',
            updatedAt: nowIso,
          },
          ...(current.leftoverProducts ?? []),
        ],
      }));
      showToast(`${clean} ditambahkan`);
    }
    setSearchQuery('');
    setPickerOpen(false);
  }

  function updateQty(id: string, nextQty: number) {
    const safeQty = Math.max(0, Math.min(9999, Math.floor(nextQty || 0)));
    patch((current) => ({
      ...current,
      leftoverProducts: (current.leftoverProducts ?? []).map((item) =>
        item.id === id ? { ...item, qty: safeQty, updatedAt: getServerNowIso(), source: 'crew' } : item
      ),
    }));
  }

  async function deleteLine(item: LeftoverProductLine) {
    const ok = await confirmDialog({
      title: 'Hapus Sisa Produk',
      message: `Hapus "${item.product || 'produk ini'}" dari daftar sisa?`,
      confirmLabel: 'Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    deletedIdsRef.current.add(item.id);
    patch((current) => ({
      ...current,
      leftoverProducts: (current.leftoverProducts ?? []).filter((line) => line.id !== item.id),
      deletedLeftoverIds: Array.from(new Set([...(current.deletedLeftoverIds ?? []), item.id])),
    }));
    showToast(`${item.product || 'Item'} dihapus`);
  }

  // Loading state
  if (initialLoading && !report) {
    return (
      <main className="nso-v3-page ct-page ct-centered">
        <div className="ct-state-card">
          <div className="ct-state-icon">
            <Loader2 size={24} className="ct-spin" />
          </div>
          <h1>Memuat Sisa Produk</h1>
          <p>Menghubungkan ke data store realtime...</p>
        </div>
      </main>
    );
  }

  // Invalid token state
  if (!report) {
    return (
      <main className="nso-v3-page ct-page ct-centered">
        <div className="ct-state-card">
          <div className="ct-state-icon danger">
            <AlertCircle size={24} />
          </div>
          <h1>Link Tidak Valid</h1>
          <p>{errorMsg || 'Periksa kembali QR Code dari fasilitator.'}</p>
        </div>
      </main>
    );
  }

  // Feature disabled by facilitator
  if (!report.leftoverInputEnabled) {
    return (
      <main className="nso-v3-page ct-page ct-centered">
        <div className="ct-state-card">
          <div className="ct-state-icon pulse">
            <Clock size={24} />
          </div>
          <span className="ct-store-pill">{report.storeName}</span>
          <h1>Input Sisa Produk Belum Aktif</h1>
          <p>Halaman akan otomatis terbuka setelah diaktifkan oleh fasilitator.</p>
        </div>
      </main>
    );
  }

  const syncLabel =
    syncState === 'saving' ? 'Menyimpan...' : syncState === 'offline' ? 'Lokal' : 'Tersimpan';

  const hasExactSuggestion = filteredSuggestions.some(
    (s) => s.name.trim().toLowerCase() === searchQuery.trim().toLowerCase()
  );

  return (
    <main className="nso-v3-page lo-page">
      {/* Pure-White Viewport-Fixed Minimalist Topbar (iOS 26 Blur-Proof) */}
      <header className="lo-topbar no-print">
        <div className="lo-topbar-left">
          <b className="lo-topbar-store">{report.storeName}</b>
          <div className="lo-topbar-sub">
            <span className={`lo-dot ${syncState}`} />
            <span>
              Sisa Produk • {syncLabel}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="nso-v3-icon-btn blue compact"
          onClick={() => window.print()}
          title="Cetak atau simpan PDF"
        >
          <Printer size={14} />
          <span>PDF</span>
        </button>
      </header>

      {/* Print-only clean header */}
      <div className="lo-print-head">
        <h1>Laporan Sisa Produk — {report.storeName}</h1>
        <p>
          Total {leftoverItems.length} jenis produk • {totalQty} pcs
        </p>
      </div>

      <div className="lo-container">
        {/* 1. UNIFIED QUICK-ADD SEARCH CARD (Zero duplicated pickers!) */}
        <section className="lo-card lo-add-card no-print" aria-label="Tambah sisa produk">
          <div className="lo-cat-tabs" role="tablist" aria-label="Filter kategori">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={categoryFilter === tab.id}
                className={`lo-cat-tab ${categoryFilter === tab.id ? 'active' : ''}`}
                onClick={() => {
                  setCategoryFilter(tab.id);
                  setPickerOpen(true);
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className={`lo-search-box ${pickerOpen ? 'focused' : ''}`}>
            <Search size={16} className="lo-search-ico" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              placeholder="Cari produk atau kode artikel..."
              aria-label="Cari produk sisa"
              onFocus={() => setPickerOpen(true)}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setPickerOpen(true);
              }}
              onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  if (filteredSuggestions.length === 1) {
                    addFromMaster(filteredSuggestions[0]);
                  } else if (searchQuery.trim()) {
                    addManualProduct(searchQuery);
                  }
                } else if (event.key === 'Escape') {
                  setPickerOpen(false);
                  event.currentTarget.blur();
                }
              }}
            />
            {searchQuery || pickerOpen ? (
              <button
                type="button"
                className="lo-search-clear"
                aria-label="Tutup pencarian"
                onClick={() => {
                  if (searchQuery) {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  } else {
                    setPickerOpen(false);
                  }
                }}
              >
                <X size={14} />
              </button>
            ) : null}
          </div>

          {pickerOpen ? (
            <div className="lo-suggestions" role="listbox" aria-label="Pilihan produk">
              {filteredSuggestions.map((item) => {
                const existing = existingQtyByProduct.get(item.name.trim().toLowerCase());
                return (
                  <button
                    type="button"
                    key={item.id}
                    className={`lo-sug-item ${existing ? 'in-list' : ''}`}
                    onClick={() => addFromMaster(item)}
                  >
                    <div className="lo-sug-text">
                      <b>{item.name}</b>
                      <span>
                        {item.category}
                        {item.article ? ` • ${item.article}` : ''}
                      </span>
                    </div>
                    <span className={`lo-sug-add ${existing ? 'added' : ''}`}>
                      {existing ? (
                        <>
                          <Check size={12} strokeWidth={3} />
                          <span>Qty {existing.qty} (+1)</span>
                        </>
                      ) : (
                        <>
                          <Plus size={13} strokeWidth={2.6} />
                          <span>Tambah</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })}

              {searchQuery.trim() && !hasExactSuggestion ? (
                <button
                  type="button"
                  className="lo-sug-item manual"
                  onClick={() => addManualProduct(searchQuery)}
                >
                  <div className="lo-sug-text">
                    <b>Tambah manual "{searchQuery.trim()}"</b>
                    <span>Kategori: {categoryFilter === 'ALL' ? 'Kitchen' : categoryFilter}</span>
                  </div>
                  <span className="lo-sug-add">
                    <Plus size={13} strokeWidth={2.6} />
                    <span>Tambah</span>
                  </span>
                </button>
              ) : null}

              {!filteredSuggestions.length && !searchQuery.trim() ? (
                <p className="lo-sug-empty">Tidak ada produk pada kategori ini.</p>
              ) : null}
            </div>
          ) : null}

          {toast ? (
            <div className="lo-toast" role="status">
              <Check size={13} strokeWidth={3} />
              <span>{toast}</span>
            </div>
          ) : null}
        </section>

        {/* 2. COMPACT LEFTOVER LIST WITH STEPPER CONTROLS */}
        <section className="lo-card lo-list-card" aria-label="Daftar produk sisa">
          <div className="lo-list-head">
            <div className="lo-list-title">
              <Package size={15} />
              <span>Daftar Sisa</span>
            </div>
            <span className="lo-summary-pill">
              {leftoverItems.length} item • {totalQty} pcs
            </span>
          </div>

          {leftoverItems.length ? (
            <div className="lo-rows">
              {leftoverItems.map((item) => (
                <div className="lo-row" key={item.id}>
                  <div className="lo-row-info">
                    <b className="lo-row-name">{item.product || 'Produk tanpa nama'}</b>
                    <span className="lo-row-meta">
                      {item.category}
                      {item.article ? ` • ${item.article}` : ''}
                    </span>
                  </div>

                  <div className="lo-row-controls">
                    <div className="lo-stepper">
                      <button
                        type="button"
                        className="lo-step-btn no-print"
                        aria-label={`Kurangi qty ${item.product}`}
                        disabled={(Number(item.qty) || 0) <= 0}
                        onClick={() => {
                          window.navigator?.vibrate?.(15);
                          updateQty(item.id, (Number(item.qty) || 0) - 1);
                        }}
                      >
                        <Minus size={14} strokeWidth={2.5} />
                      </button>
                      <input
                        className="lo-qty-input"
                        aria-label={`Qty sisa ${item.product}`}
                        inputMode="numeric"
                        value={String(item.qty ?? 0)}
                        onChange={(event) => {
                          const raw = event.target.value.replace(/\D/g, '');
                          updateQty(item.id, raw === '' ? 0 : Number(raw));
                        }}
                      />
                      <button
                        type="button"
                        className="lo-step-btn plus no-print"
                        aria-label={`Tambah qty ${item.product}`}
                        onClick={() => {
                          window.navigator?.vibrate?.(15);
                          updateQty(item.id, (Number(item.qty) || 0) + 1);
                        }}
                      >
                        <Plus size={14} strokeWidth={2.5} />
                      </button>
                    </div>

                    <button
                      type="button"
                      className="lo-del-btn no-print"
                      aria-label={`Hapus ${item.product}`}
                      title="Hapus produk"
                      onClick={() => deleteLine(item)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="lo-empty">
              <Package size={24} />
              <b>Belum ada produk sisa</b>
              <p>Cari produk di kolom atas lalu tap untuk menambahkan ke daftar.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
