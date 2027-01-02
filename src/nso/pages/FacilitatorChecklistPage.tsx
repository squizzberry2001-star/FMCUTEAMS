'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { NsoLink as Link, useParams } from '@nso/routerShim';
import { ArrowLeft, CheckCheck, ChevronUp, Filter, Pencil, Plus, Power, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { Field } from '@nso/components/Field';
import { getReport, saveReport } from '@nso/lib/localStore';
import {
  applyReadinessToSummary,
  convex,
  loadRemoteReport,
  mergeRemoteAudienceData,
  subscribeReport,
  toggleFacilitatorPublicLink,
  upsertRemoteReport,
} from '@nso/lib/remoteStore';
import { getServerNowIso, syncServerClock } from '@nso/lib/serverTime';
import { syncCrewDependentRows } from '@nso/lib/reportDefaults';
import { MACHINE_STATUSES, READINESS_ACTIONS } from '@nso/lib/preparationChecklist';
import { ReadinessItem, ReportData } from '@nso/lib/types';
import { uid } from '@nso/lib/normalize';
import { confirmDialog } from '../../components/common/ConfirmDialogHost';
import { showToast } from '../../components/common/ToastHost';

const AREA_OPTIONS = ['Equipment', 'Beverage', 'Kitchen', 'Tools', 'Raw Material', 'Other'];
const SECTION_OPTIONS = ['Cashier', 'Beverage', 'Kitchen', 'Rawmat', 'Supplies', 'Tools', 'Layout', 'Cleaning'];

function isReady(item: ReadinessItem) {
  return item.checked || item.status === 'OK';
}

function makeChecklistItem(area = 'Kitchen', section = 'Rawmat'): ReadinessItem {
  return {
    id: uid('ready_custom'),
    area,
    section,
    name: '',
    qty: '1',
    checked: false,
    status: 'Pending',
    action: '',
    note: ''
  };
}

export default function FacilitatorChecklistSettingsPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [report, setReport] = useState<ReportData | null>(null);
  const [status, setStatus] = useState('Memuat checklist...');
  const [syncing, setSyncing] = useState(false);
  const [activeArea, setActiveArea] = useState('Equipment');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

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
      const synced = syncCrewDependentRows(
        applyReadinessToSummary({ ...latestReportRef.current, updatedAt: getServerNowIso() })
      );
      try {
        saveReport(synced);
        lastSnapshotRef.current = JSON.stringify(synced);
      } catch {
        /* ignore */
      }
      if (convex) {
        void upsertRemoteReport(synced).catch(() => undefined);
      }
    };
    window.addEventListener('pagehide', flushPendingSave);
    return () => {
      window.removeEventListener('pagehide', flushPendingSave);
      flushPendingSave();
    };
  }, []);

  async function load(fromRealtime = false) {
    if (fromRealtime && Date.now() < dirtyUntilRef.current) return;
    let loaded: ReportData | null = null;
    try { loaded = await loadRemoteReport(id); } catch { /* local fallback */ }
    loaded = loaded ?? getReport(id);
    if (!loaded) {
      setStatus('Data NSO tidak ditemukan.');
      return;
    }
    const synced = syncCrewDependentRows(loaded);
    skipAutosaveRef.current = true;
    lastSnapshotRef.current = JSON.stringify(synced);
    setReport(synced);
    setStatus(fromRealtime ? 'Realtime update' : 'Siap');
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
          lastSnapshotRef.current = JSON.stringify(synced);
          return synced;
        }
        const isDirty = Date.now() < dirtyUntilRef.current;
        const merged = isDirty
          ? mergeRemoteAudienceData(current, synced)
          : mergeRemoteAudienceData(synced, current);
        const mergedStr = JSON.stringify(merged);
        if (mergedStr === JSON.stringify(current)) return current;
        if (!isDirty) {
          skipAutosaveRef.current = true;
          lastSnapshotRef.current = mergedStr;
        }
        return merged;
      });
      setStatus(isInitial ? 'Siap' : 'Realtime update');
    });
    const fallbackTimer = window.setTimeout(() => {
      if (!receivedSnapshot) void load(false);
    }, 3500);
    return () => {
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, [id]);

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
    hasPendingAutosaveRef.current = true;
    setSyncing(true);
    const timeout = window.setTimeout(async () => {
      hasPendingAutosaveRef.current = false;
      const synced = syncCrewDependentRows(
        applyReadinessToSummary({ ...report, updatedAt: getServerNowIso() })
      );
      try {
        if (convex) {
          const saved = await upsertRemoteReport(synced);
          if (saved) {
            lastSnapshotRef.current = JSON.stringify(saved);
          } else {
            lastSnapshotRef.current = JSON.stringify(synced);
          }
        } else {
          saveReport(synced);
          lastSnapshotRef.current = JSON.stringify(synced);
        }
        setStatus(convex ? 'Tersimpan' : 'Tersimpan lokal');
      } catch {
        saveReport(synced);
        lastSnapshotRef.current = JSON.stringify(synced);
        setStatus('Tersimpan lokal');
      } finally {
        setSyncing(false);
      }
      dirtyUntilRef.current = Date.now() + 700;
    }, 650);
    return () => window.clearTimeout(timeout);
  }, [report]);

  function patch(next: (current: ReportData) => ReportData) {
    dirtyUntilRef.current = Date.now() + 2200;
    setReport((current) => (current ? syncCrewDependentRows(next(current)) : current));
  }

  function updateItem(itemId: string, patchItem: Partial<ReadinessItem>) {
    const nowIso = getServerNowIso();
    patch((current) => ({
      ...current,
      readinessChecklist: (current.readinessChecklist ?? []).map((item) =>
        item.id === itemId ? { ...item, ...patchItem, updatedAt: nowIso } : item
      )
    }));
  }

  async function deleteItem(itemId: string) {
    const ok = await confirmDialog({
      title: 'Hapus Item Checklist',
      message: 'Hapus item checklist ini dari daftar kesiapan?',
      confirmLabel: 'Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    patch((current) => ({
      ...current,
      readinessChecklist: (current.readinessChecklist ?? []).filter((item) => item.id !== itemId),
      deletedReadinessIds: Array.from(new Set([...(current.deletedReadinessIds ?? []), itemId])),
    }));
    showToast('Item checklist dihapus', 'info', 2000);
  }

  function addItem() {
    const created = makeChecklistItem(activeArea, SECTION_OPTIONS[0]);
    patch((current) => ({
      ...current,
      readinessChecklist: [created, ...(current.readinessChecklist ?? [])]
    }));
    setExpandedIds((prev) => ({ ...prev, [created.id]: true }));
  }

  async function setAreaAllOk(markOk: boolean) {
    if (!markOk) {
      const ok = await confirmDialog({
        title: 'Reset Checklist Area',
        message: `Reset status OK semua item di area ${activeArea}?`,
        confirmLabel: 'Reset',
        tone: 'danger',
      });
      if (!ok) return;
    }
    window.navigator?.vibrate?.(40);
    const nowIso = getServerNowIso();
    patch((current) => ({
      ...current,
      readinessChecklist: (current.readinessChecklist ?? []).map((item) => {
        if (item.area !== activeArea) return item;
        return {
          ...item,
          checked: markOk,
          status: markOk ? 'OK' : 'Pending',
          updatedAt: nowIso
        };
      })
    }));
  }

  function handleToggleChecklistLink() {
    if (!report) return;
    const nextVal = !report.readinessChecklistEnabled;
    const ts = getServerNowIso();
    patch((r) => ({ ...r, readinessChecklistEnabled: nextVal, readinessEnabledUpdatedAt: ts }));
    if (convex) {
      void toggleFacilitatorPublicLink(report.id, 'readinessChecklistEnabled', nextVal).catch(() => {});
    }
  }

  const allItems = report?.readinessChecklist ?? [];

  const areaStats = useMemo(() => {
    const map = new Map<string, { total: number; done: number }>();
    allItems.forEach((item) => {
      const key = item.area || 'Other';
      const cur = map.get(key) ?? { total: 0, done: 0 };
      map.set(key, { total: cur.total + 1, done: cur.done + (isReady(item) ? 1 : 0) });
    });
    return map;
  }, [allItems]);

  const areaItems = useMemo(
    () => allItems.filter((item) => item.area === activeArea),
    [allItems, activeArea]
  );

  const areaAllOk = areaItems.length > 0 && areaItems.every(isReady);
  const areaPendingCount = areaItems.filter((item) => !isReady(item)).length;

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return areaItems.filter((item) => {
      if (onlyPending && isReady(item)) return false;
      if (!q) return true;
      return item.name.toLowerCase().includes(q) || item.section.toLowerCase().includes(q);
    });
  }, [areaItems, searchQuery, onlyPending]);

  if (!report) {
    return (
      <main className="app-shell nso-v3-page">
        <header className="nso-v3-topbar no-print">
          <div className="nso-v3-topbar-left">
            <Link className="nso-v3-icon-btn" href="/facilitator"><ArrowLeft size={15} /><span>NSO</span></Link>
            <div className="nso-v3-topbar-title"><b>Setting Checklist</b></div>
          </div>
        </header>
        <div className="nso-v3-container">
          <section className="card" style={{ padding: 20 }}>
            <p style={{ margin: '0 0 12px', color: '#475569' }}>{status}</p>
            <Link className="nso-v3-icon-btn" href="/facilitator"><ArrowLeft size={15} /><span>Kembali</span></Link>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="app-shell nso-v3-page">
      <header className="nso-v3-topbar no-print">
        <div className="nso-v3-topbar-left">
          <Link className="nso-v3-icon-btn" href={`/facilitator/${report.id}?section=summary`}>
            <ArrowLeft size={15} />
            <span>Summary</span>
          </Link>
          <div className="nso-v3-topbar-title">
            <b>Setting Checklist — {report.storeName}</b>
            <div className="nso-v3-topbar-sub">
              <span className={`nso-v3-dot ${syncing ? 'saving' : 'saved'}`} />
              <span>{syncing ? 'Menyimpan...' : status} • {allItems.filter(isReady).length}/{allItems.length} OK</span>
            </div>
          </div>
        </div>
        <div className="nso-v3-topbar-actions">
          <button
            className={`nso-v3-icon-btn ${report.readinessChecklistEnabled ? 'soft-green' : ''}`}
            type="button"
            onClick={handleToggleChecklistLink}
          >
            <Power size={14} />
            <span>{report.readinessChecklistEnabled ? 'ON' : 'OFF'}</span>
          </button>
          <button className="nso-v3-icon-btn primary" type="button" onClick={addItem}>
            <Plus size={15} />
            <span>Item</span>
          </button>
        </div>
      </header>

      <div className="nso-v3-container">
        <section className="card" style={{ padding: 14, display: 'grid', gap: 12 }}>
          {/* Area Tabs */}
          <div className="nso-v3-checklist-areas" role="tablist" aria-label="Area Checklist">
            {AREA_OPTIONS.map((area) => {
              const st = areaStats.get(area) ?? { total: 0, done: 0 };
              return (
                <button
                  key={area}
                  type="button"
                  className={`nso-v3-area-pill ${activeArea === area ? 'active' : ''}`}
                  onClick={() => setActiveArea(area)}
                >
                  <b>{area}</b>
                  <span>{st.done}/{st.total}</span>
                </button>
              );
            })}
          </div>

          {/* Search + Symmetric Filter & Batch OK */}
          <div className="nso-v3-checklist-bar">
            <div className="nso-v3-checklist-search">
              <Search size={15} style={{ color: '#64748b', flexShrink: 0 }} />
              <input
                type="search"
                value={searchQuery}
                placeholder={`Cari item di ${activeArea}...`}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery ? (
                <button type="button" className="nso-v3-icon-btn square" style={{ width: 26, height: 26 }} onClick={() => setSearchQuery('')} aria-label="Hapus pencarian">
                  <X size={13} />
                </button>
              ) : null}
            </div>
            <div className={`nso-v3-btn-grid ${areaItems.length > 0 ? 'cols-2' : ''}`} style={{ flex: '1 1 240px', maxWidth: 340 }}>
              <button
                type="button"
                className={`nso-v3-icon-btn ${onlyPending ? 'blue' : ''}`}
                onClick={() => setOnlyPending((v) => !v)}
              >
                <Filter size={14} />
                <span>Belum OK ({areaPendingCount})</span>
              </button>
              {areaItems.length > 0 ? (
                <button
                  type="button"
                  className={`nso-v3-icon-btn ${areaAllOk ? '' : 'primary'}`}
                  onClick={() => setAreaAllOk(!areaAllOk)}
                >
                  {areaAllOk ? <RotateCcw size={14} /> : <CheckCheck size={14} />}
                  <span>{areaAllOk ? 'Reset Area' : 'OK Semua'}</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Clean Compact Rows */}
          <div style={{ display: 'grid', gap: 8 }}>
            {visibleItems.length === 0 ? (
              <p className="muted" style={{ margin: '8px 0', fontSize: 13 }}>
                {areaItems.length === 0 ? 'Belum ada item di area ini. Klik "+ Item" untuk menambahkan.' : 'Tidak ada item yang cocok.'}
              </p>
            ) : null}

            {visibleItems.map((item, index) => {
              const ready = isReady(item);
              const isExpanded = Boolean(expandedIds[item.id]);
              return (
                <div className={`nso-v3-checklist-row ${ready ? '' : 'pending'}`} key={item.id}>
                  <div className="nso-v3-checklist-top" style={{ flexWrap: 'wrap' }}>
                    <label className="nso-v3-checklist-check" style={{ minWidth: 200 }}>
                      <input
                        type="checkbox"
                        checked={ready}
                        onChange={(e) => {
                          const nextOk = e.target.checked;
                          updateItem(item.id, {
                            checked: nextOk,
                            status: nextOk ? 'OK' : (item.status === 'OK' ? 'Pending' : item.status)
                          });
                        }}
                      />
                      <span style={{ fontSize: 11.5, fontWeight: 800, color: '#94a3b8', width: 22, flexShrink: 0 }}>{index + 1}.</span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <b style={{ display: 'block', fontSize: 13, color: '#0f172a' }}>{item.name || 'Item Baru (Klik Edit)'}</b>
                        <span style={{ fontSize: 11.5, color: '#64748b' }}>
                          {item.section} • Qty: {item.qty || '-'} • {ready ? 'OK' : item.status}
                          {!ready && item.action ? ` • ${item.action}` : ''}
                        </span>
                      </div>
                    </label>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="nso-v3-icon-btn compact"
                        onClick={() => setExpandedIds((prev) => ({ ...prev, [item.id]: !isExpanded }))}
                      >
                        {isExpanded ? <ChevronUp size={13} /> : <Pencil size={12} />}
                        <span>{isExpanded ? 'Tutup' : 'Edit'}</span>
                      </button>
                      <button
                        type="button"
                        className="nso-v3-icon-btn danger square"
                        style={{ width: 30, height: 30 }}
                        onClick={() => deleteItem(item.id)}
                        title="Hapus item"
                        aria-label="Hapus item"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {isExpanded ? (
                    <div style={{ paddingTop: 10, borderTop: '1px solid #f1f5f9', display: 'grid', gap: 10 }}>
                      <div className="grid grid-3 compact-fields">
                        <Field label="Nama Item">
                          <input value={item.name} placeholder="Nama item / produk" onChange={(event) => updateItem(item.id, { name: event.target.value })} />
                        </Field>
                        <Field label="Qty">
                          <input value={item.qty} placeholder="Contoh: 1 Unit" onChange={(event) => updateItem(item.id, { qty: event.target.value })} />
                        </Field>
                        <Field label="Status">
                          <select
                            value={item.status}
                            onChange={(event) =>
                              updateItem(item.id, {
                                status: event.target.value as ReadinessItem['status'],
                                checked: event.target.value === 'OK'
                              })
                            }
                          >
                            {MACHINE_STATUSES.map((st) => <option key={st}>{st}</option>)}
                          </select>
                        </Field>
                        <Field label="Area">
                          <select value={item.area} onChange={(event) => updateItem(item.id, { area: event.target.value })}>
                            {AREA_OPTIONS.map((area) => <option key={area}>{area}</option>)}
                          </select>
                        </Field>
                        <Field label="Section">
                          <select value={item.section} onChange={(event) => updateItem(item.id, { section: event.target.value })}>
                            {SECTION_OPTIONS.map((section) => <option key={section}>{section}</option>)}
                          </select>
                        </Field>
                        <Field label="Tindak Lanjut">
                          <select value={item.action} onChange={(event) => updateItem(item.id, { action: event.target.value })}>
                            <option value="">-</option>
                            {READINESS_ACTIONS.map((action) => <option key={action}>{action}</option>)}
                          </select>
                        </Field>
                      </div>
                      <Field label="Catatan">
                        <input value={item.note} placeholder="Catatan opsional" onChange={(event) => updateItem(item.id, { note: event.target.value })} />
                      </Field>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
