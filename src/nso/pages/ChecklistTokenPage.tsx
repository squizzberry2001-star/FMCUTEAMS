'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from '@nso/routerShim';
import { Filter, Printer, Search, X } from 'lucide-react';
import { findReportByToken, saveReport } from '@nso/lib/localStore';
import {
  applyReadinessToSummary,
  getPublicStoreByToken,
  mergeRemoteAudienceData,
  remoteDb,
  submitAudienceReadinessChecklist,
  subscribeReportByToken,
} from '@nso/lib/remoteStore';
import { getServerNowIso, syncServerClock } from '@nso/lib/serverTime';
import { syncCrewDependentRows } from '@nso/lib/reportDefaults';
import { READINESS_ACTIONS, MACHINE_STATUSES } from '@nso/lib/preparationChecklist';
import { ReadinessItem, ReportData } from '@nso/lib/types';

function isReady(item: ReadinessItem) {
  return item.checked || item.status === 'OK';
}

function groupItems(items: ReadinessItem[]) {
  const map = new Map<string, ReadinessItem[]>();
  items.forEach((item) => {
    const key = `${item.area} - ${item.section}`;
    map.set(key, [...(map.get(key) ?? []), item]);
  });
  return Array.from(map.entries());
}

function areaLabel(key: string) {
  return key.split(' - ')[0] || key;
}

type ReadinessRowProps = {
  item: ReadinessItem;
  onUpdate: (itemId: string, patchItem: Partial<ReadinessItem>) => void;
};

const ReadinessRow = memo(function ReadinessRow({ item, onUpdate }: ReadinessRowProps) {
  const ready = isReady(item);

  function handleCheck(checked: boolean) {
    window.navigator?.vibrate?.(30);
    onUpdate(item.id, {
      checked,
      status: checked ? 'OK' : (item.status === 'OK' ? 'Pending' : item.status)
    });
  }

  return (
    <div className={`nso-v3-checklist-row ${ready ? '' : 'pending'}`}>
      <div className="nso-v3-checklist-top">
        <label className="nso-v3-checklist-check">
          <input
            type="checkbox"
            checked={ready}
            onChange={(event) => handleCheck(event.target.checked)}
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <b style={{ fontSize: 13, color: ready ? '#0f172a' : '#0f172a' }}>{item.name}</b>
              {item.qty ? (
                <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', background: '#f1f5f9', padding: '1px 6px', borderRadius: 6 }}>
                  {item.qty}
                </span>
              ) : null}
            </div>
            {ready && item.note.trim() ? (
              <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>{item.note}</div>
            ) : null}
          </div>
        </label>

        <span
          className="nso-v2-mini-tag"
          style={
            ready
              ? { background: '#dcfce7', color: '#15803d', padding: '3px 9px', fontSize: 11, flexShrink: 0 }
              : { background: '#fef3c7', color: '#b45309', padding: '3px 9px', fontSize: 11, flexShrink: 0 }
          }
        >
          {ready ? 'OK' : 'Belum OK'}
        </span>
      </div>

      {/* Single-rule collapse: detail fields only appear when item is Belum OK */}
      {!ready ? (
        <div
          className="nso-v3-checklist-details"
          style={item.area !== 'Equipment' ? { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' } : undefined}
        >
          {item.area === 'Equipment' ? (
            <select
              aria-label={`Status ${item.name}`}
              value={item.status}
              onChange={(event) =>
                onUpdate(item.id, {
                  status: event.target.value as ReadinessItem['status'],
                  checked: event.target.value === 'OK'
                })
              }
            >
              {MACHINE_STATUSES.map((st) => <option key={st}>{st}</option>)}
            </select>
          ) : null}

          <select
            aria-label={`Tindak lanjut ${item.name}`}
            required
            value={item.action}
            onChange={(event) => onUpdate(item.id, { action: event.target.value })}
          >
            <option value="">Tindak lanjut...</option>
            {READINESS_ACTIONS.map((action) => <option key={action}>{action}</option>)}
          </select>

          <input
            aria-label={`Catatan ${item.name}`}
            value={item.note}
            placeholder="Catatan (opsional)"
            onChange={(event) => onUpdate(item.id, { note: event.target.value })}
          />
        </div>
      ) : null}
    </div>
  );
});

export default function StoreReadinessChecklistPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const [report, setReport] = useState<ReportData | null>(null);
  const [status, setStatus] = useState('Memuat checklist...');
  const [activeArea, setActiveArea] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);

  const lastSnapshotRef = useRef('');
  const latestReportRef = useRef<ReportData | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const ignoreRealtimeUntilRef = useRef(0);
  const dirtyItemIdsRef = useRef<Set<string>>(new Set());

  const persistLatest = useCallback(async () => {
    const current = latestReportRef.current;
    if (!current) return;

    const synced = syncCrewDependentRows(applyReadinessToSummary({ ...current, updatedAt: getServerNowIso() }));
    const snapshot = JSON.stringify(synced);
    if (snapshot === lastSnapshotRef.current) return;

    const dirtyIds = Array.from(dirtyItemIdsRef.current);
    const changedItems = (synced.readinessChecklist ?? []).filter((item) => dirtyIds.includes(item.id));
    const sentUpdatedAt = new Map(changedItems.map((item) => [item.id, item.updatedAt ?? '']));

    ignoreRealtimeUntilRef.current = Date.now() + 2500;
    try {
      if (remoteDb) {
        if (changedItems.length > 0) {
          const saved = await submitAudienceReadinessChecklist(token, changedItems);
          const latestAfter = latestReportRef.current;
          const merged = latestAfter
            ? mergeRemoteAudienceData(latestAfter, saved)
            : saved;
          // Only clear dirty flags for items not modified again while request was in flight
          const latestById = new Map((merged.readinessChecklist ?? []).map((item) => [item.id, item]));
          sentUpdatedAt.forEach((sentTs, itemId) => {
            const cur = latestById.get(itemId);
            if (!cur || (cur.updatedAt ?? '') === sentTs) {
              dirtyItemIdsRef.current.delete(itemId);
            }
          });
          latestReportRef.current = merged;
          lastSnapshotRef.current = JSON.stringify(merged);
          setReport(merged);
          if (dirtyItemIdsRef.current.size > 0) {
            if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
            saveTimerRef.current = window.setTimeout(() => { void persistLatest(); }, 350);
          }
        } else {
          saveReport(synced);
          latestReportRef.current = synced;
          lastSnapshotRef.current = snapshot;
        }
      } else {
        saveReport(synced);
        dirtyIds.forEach((id) => dirtyItemIdsRef.current.delete(id));
        latestReportRef.current = synced;
        lastSnapshotRef.current = snapshot;
      }
      setStatus('Tersimpan');
    } catch {
      saveReport(synced);
      latestReportRef.current = synced;
      lastSnapshotRef.current = snapshot;
      setStatus('Tersimpan lokal');
    }
  }, [token]);

  const scheduleSave = useCallback((nextReport: ReportData) => {
    latestReportRef.current = nextReport;
    ignoreRealtimeUntilRef.current = Date.now() + 2500;
    setStatus('Menyimpan...');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void persistLatest();
    }, 320);
  }, [persistLatest]);

  const load = useCallback(async (fromRealtime = false) => {
    if (fromRealtime && Date.now() < ignoreRealtimeUntilRef.current) return;

    let loaded: ReportData | null = null;
    try { loaded = await getPublicStoreByToken(token); } catch { /* local fallback */ }
    if (fromRealtime && Date.now() < ignoreRealtimeUntilRef.current) return;

    loaded = loaded ?? findReportByToken(token);
    const synced = loaded ? syncCrewDependentRows(loaded) : null;
    latestReportRef.current = synced;
    lastSnapshotRef.current = synced ? JSON.stringify(synced) : '';
    setReport(synced);
    setStatus(synced ? (fromRealtime ? 'Realtime update' : 'Siap diisi') : 'Link checklist tidak valid.');
  }, [token]);

  useEffect(() => {
    void syncServerClock();
    let receivedSnapshot = false;
    const unsubscribe = subscribeReportByToken(token, (liveReport) => {
      if (!liveReport) return;
      const isInitial = !receivedSnapshot;
      receivedSnapshot = true;
      const synced = syncCrewDependentRows(liveReport);
      const current = latestReportRef.current;
      if (!current || isInitial) {
        latestReportRef.current = synced;
        lastSnapshotRef.current = JSON.stringify(synced);
        setReport(synced);
        setStatus('Siap diisi');
        return;
      }
      const isEditing = Date.now() < ignoreRealtimeUntilRef.current || dirtyItemIdsRef.current.size > 0;
      const merged = isEditing
        ? mergeRemoteAudienceData(current, synced)
        : mergeRemoteAudienceData(synced, current);
      latestReportRef.current = merged;
      if (!isEditing) {
        lastSnapshotRef.current = JSON.stringify(merged);
      }
      setReport(merged);
      if (!isEditing) setStatus('Realtime update');
    });
    const fallbackTimer = window.setTimeout(() => {
      if (!receivedSnapshot) void load(false);
    }, 3500);
    return () => {
      window.clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, [load, token]);

  useEffect(() => {
    const flushLocalDraft = () => {
      const current = latestReportRef.current;
      if (!current) return;
      saveReport(syncCrewDependentRows(applyReadinessToSummary({ ...current, updatedAt: getServerNowIso() })));
    };
    window.addEventListener('pagehide', flushLocalDraft);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      flushLocalDraft();
      window.removeEventListener('pagehide', flushLocalDraft);
    };
  }, []);

  const patch = useCallback((next: (current: ReportData) => ReportData) => {
    const current = latestReportRef.current;
    if (!current) return;
    const nextReport = syncCrewDependentRows(next(current));
    latestReportRef.current = nextReport;
    setReport(nextReport);
    scheduleSave(nextReport);
  }, [scheduleSave]);

  const updateItem = useCallback((itemId: string, patchItem: Partial<ReadinessItem>) => {
    dirtyItemIdsRef.current.add(itemId);
    const stampedAt = getServerNowIso();
    patch((current) => ({
      ...current,
      readinessChecklist: (current.readinessChecklist ?? []).map((item) => item.id === itemId ? { ...item, ...patchItem, updatedAt: stampedAt } : item)
    }));
  }, [patch]);

  const allItems = report?.readinessChecklist ?? [];

  const areas = useMemo(() => {
    const map = new Map<string, { total: number; done: number }>();
    allItems.forEach((item) => {
      const key = item.area || 'Lainnya';
      const current = map.get(key) ?? { total: 0, done: 0 };
      map.set(key, { total: current.total + 1, done: current.done + (isReady(item) ? 1 : 0) });
    });
    return Array.from(map.entries()).map(([area, stats]) => ({ area, ...stats }));
  }, [allItems]);

  const summary = useMemo(() => {
    const done = allItems.filter(isReady).length;
    return { total: allItems.length, done, pending: allItems.length - done };
  }, [allItems]);

  useEffect(() => {
    if (!activeArea && areas.length) setActiveArea(areas[0].area);
    if (activeArea && areas.length && !areas.some((item) => item.area === activeArea)) setActiveArea(areas[0].area);
  }, [areas, activeArea]);

  const visibleGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = allItems.filter((item) => {
      if (onlyPending && isReady(item)) return false;
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.section.toLowerCase().includes(q) ||
          item.area.toLowerCase().includes(q)
        );
      }
      return !activeArea || (item.area || 'Lainnya') === activeArea;
    });
    return groupItems(filtered);
  }, [allItems, activeArea, searchQuery, onlyPending]);

  if (!report) {
    return (
      <main className="app-shell nso-v3-page">
        <div className="nso-v3-container">
          <section className="card" style={{ padding: 20 }}>
            <p style={{ margin: 0, color: '#475569', fontSize: 14 }}>{status}</p>
          </section>
        </div>
      </main>
    );
  }

  if (!report.readinessChecklistEnabled) {
    return (
      <main className="app-shell nso-v3-page">
        <div className="nso-v3-container" style={{ maxWidth: 520, marginTop: 32 }}>
          <section className="card" style={{ padding: 24, textAlign: 'center', display: 'grid', gap: 10 }}>
            <p className="eyebrow" style={{ margin: 0 }}>Checklist Kesiapan NSO</p>
            <h1 style={{ margin: 0, fontSize: 20, color: '#0f172a' }}>{report.storeName}</h1>
            <p style={{ margin: 0, color: '#475569', fontSize: 13.5 }}>
              Checklist belum diaktifkan oleh Fasilitator. Hubungi fasilitator untuk membuka akses.
            </p>
          </section>
        </div>
      </main>
    );
  }

  const isSaving = status.includes('Menyimpan');

  return (
    <main className="app-shell nso-v3-page">
      <header className="nso-v3-topbar no-print">
        <div className="nso-v3-topbar-left">
          <div className="nso-v3-topbar-title">
            <b>Checklist Kesiapan — {report.storeName}</b>
            <div className="nso-v3-topbar-sub">
              <span className={`nso-v3-dot ${isSaving ? 'saving' : 'saved'}`} />
              <span>{status} • {summary.done}/{summary.total} OK</span>
            </div>
          </div>
        </div>
        <div className="nso-v3-topbar-actions">
          <button className="nso-v3-icon-btn blue" type="button" onClick={() => window.print()}>
            <Printer size={14} />
            <span>PDF</span>
          </button>
        </div>
      </header>

      <div className="nso-v3-container">
        {/* Clean 3-Stat Summary */}
        <div className="nso-v3-stat-strip">
          <div className="nso-v3-stat-box">
            <span>Total Item</span>
            <b>{summary.total}</b>
          </div>
          <div className="nso-v3-stat-box">
            <span>Sudah OK</span>
            <b style={{ color: '#059669' }}>{summary.done}</b>
          </div>
          <div className="nso-v3-stat-box">
            <span>Belum OK</span>
            <b style={{ color: summary.pending > 0 ? '#d97706' : '#059669' }}>{summary.pending}</b>
          </div>
        </div>

        {/* Pure-White Controls Card: Area Tabs + Search + Filter */}
        <section className="card no-print" style={{ padding: 14, display: 'grid', gap: 10 }}>
          <div className="nso-v3-checklist-areas" role="tablist" aria-label="Area Checklist">
            {areas.map((area) => (
              <button
                key={area.area}
                type="button"
                className={`nso-v3-area-pill ${!searchQuery.trim() && activeArea === area.area ? 'active' : ''}`}
                onClick={() => { setActiveArea(area.area); setSearchQuery(''); }}
              >
                <b>{area.area}</b>
                <span>{area.done}/{area.total}</span>
              </button>
            ))}
          </div>

          <div className="nso-v3-checklist-bar">
            <div className="nso-v3-checklist-search">
              <Search size={15} style={{ color: '#64748b', flexShrink: 0 }} />
              <input
                type="search"
                value={searchQuery}
                placeholder="Cari nama item di semua area..."
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery ? (
                <button type="button" className="nso-v3-icon-btn square" style={{ width: 26, height: 26 }} onClick={() => setSearchQuery('')} aria-label="Hapus pencarian">
                  <X size={13} />
                </button>
              ) : null}
            </div>
            <button
              type="button"
              className={`nso-v3-icon-btn ${onlyPending ? 'primary' : ''}`}
              onClick={() => setOnlyPending((v) => !v)}
            >
              <Filter size={14} />
              <span>Belum OK ({summary.pending})</span>
            </button>
          </div>
        </section>

        {/* Grouped Checklist Items */}
        <div className="printable-readiness-list" style={{ display: 'grid', gap: 12 }}>
          {visibleGroups.length === 0 ? (
            <section className="card" style={{ padding: 20, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
              {onlyPending && summary.pending === 0
                ? 'Semua item checklist sudah OK.'
                : 'Tidak ada item yang cocok dengan pencarian.'}
            </section>
          ) : null}

          {visibleGroups.map(([group, items]) => {
            const groupDone = items.filter(isReady).length;
            return (
              <section className="card" key={group} style={{ padding: 14, display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <b style={{ fontSize: 14, color: '#0f172a' }}>{group}</b>
                  <span
                    className="nso-v2-mini-tag"
                    style={
                      groupDone === items.length
                        ? { background: '#dcfce7', color: '#15803d', padding: '3px 8px', fontSize: 11 }
                        : { padding: '3px 8px', fontSize: 11 }
                    }
                  >
                    {groupDone}/{items.length} OK
                  </span>
                </div>
                <div style={{ display: 'grid', gap: 8 }}>
                  {items.map((item) => (
                    <ReadinessRow key={item.id} item={item} onUpdate={updateItem} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </main>
  );
}
