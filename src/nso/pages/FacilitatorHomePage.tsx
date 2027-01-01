'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Cloud, FileText, FolderOpen, KeyRound, LockOpen, Plus, RefreshCw, Save, Shuffle, Trash2, User, UserPlus, X } from 'lucide-react';
import { PinAccessModal } from '@nso/components/PinAccessModal';
import { createBlankReport } from '@nso/lib/reportDefaults';
import { deleteReport, getHistory, saveReport, saveHistory, getReport } from '@nso/lib/localStore';
import { DEFAULT_STORE_PIN, StoreHistoryItem } from '@nso/lib/types';
import { deleteRemoteReport, listRemoteReports, subscribeReports, convex, upsertRemoteReport, testFirebaseConnection } from '@nso/lib/remoteStore';
import { normalizeStoreName } from '@nso/lib/normalize';
import { useNsoRouter } from '@nso/routerShim';
import { getMasterStores, MasterStore } from '../../data/masterStoresData';
import { showToast } from '../../components/common/ToastHost';
import { confirmDialog } from '../../components/common/ConfirmDialogHost';
import { triggerHaptic } from '../../utils/haptics';

// SHA-256 hashes for offline/local-dev fallback only (zero plaintext secret in client bundle)
const OFFLINE_NSO_SECRET_HASHES = new Set([
  '186cf774c97b60a1c106ef718d10970a6a06e06bef89553d9ae65d938a886eae',
  '382132701c4733c3402706cfdd3c8fc7f41f80a88dce5428d145259a41c5f12f',
  '355604dde8b7a3b431e7124b2badaaf42884d037e633814b9d03df10c8518dc4',
]);

async function sha256Hex(value: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return '';
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function formatHistoryDate(value?: string) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function validHistoryItem(item: StoreHistoryItem | null | undefined): item is StoreHistoryItem {
  return Boolean(item?.id && item?.storeName);
}

function normalizePin(value: string | null) {
  return String(value ?? '').replace(/\D/g, '');
}

function normalizeCode(value: string | null) {
  return normalizePin(value).slice(0, 4);
}

function pinMatches(input: string, expected: string) {
  const cleanInput = normalizeCode(input);
  const cleanExpected = normalizePin(expected);
  return cleanInput === cleanExpected || (cleanInput.length === 4 && cleanExpected.length > 4 && cleanExpected.startsWith(cleanInput));
}

function generateUniquePin(usedPins: Set<string>): string {
  for (let i = 0; i < 40; i++) {
    const candidate = String(1000 + Math.floor(Math.random() * 9000));
    if (!usedPins.has(candidate)) return candidate;
  }
  return String(1000 + (Date.now() % 9000));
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

export default function FacilitatorHome() {
  const { navigate, initialStoreName, onExitNso } = useNsoRouter();
  const [items, setItems] = useState<StoreHistoryItem[]>([]);
  const [storeName, setStoreName] = useState(() => (initialStoreName || '').trim().toUpperCase());
  const [selectedMaster, setSelectedMaster] = useState<MasterStore | null>(null);
  const [storePin, setStorePin] = useState(() => generateUniquePin(new Set()));
  const [historySearch, setHistorySearch] = useState('');
  const [message, setMessage] = useState('');
  const [firebaseCheck, setFirebaseCheck] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [showSecretPanel, setShowSecretPanel] = useState(false);
  const [showSecretAuthModal, setShowSecretAuthModal] = useState(false);
  const [secretPinInput, setSecretPinInput] = useState('');
  const [secretAuthError, setSecretAuthError] = useState('');
  const [secretAuthLoading, setSecretAuthLoading] = useState(false);
  const [editingPinItemId, setEditingPinItemId] = useState<string | null>(null);
  const [editingPinValue, setEditingPinValue] = useState('');
  const [secretPanelNotice, setSecretPanelNotice] = useState('');
  const [showAddNikForm, setShowAddNikForm] = useState(false);
  const [newNikInput, setNewNikInput] = useState('');
  const [newNikNameInput, setNewNikNameInput] = useState('');
  const [isSavingNik, setIsSavingNik] = useState(false);
  const [isCleaningOldStores, setIsCleaningOldStores] = useState(false);
  const [topbarScrolled, setTopbarScrolled] = useState(false);
  const secretTapCountRef = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 8;
      setTopbarScrolled((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const secretTapResetTimerRef = useRef<number | null>(null);
  const secretPinInputRef = useRef<HTMLInputElement | null>(null);
  const [pinAccess, setPinAccess] = useState<{ item: StoreHistoryItem; action: 'open' | 'clear'; targetUrl?: string; error?: string } | null>(null);

  const oldStores90d = useMemo(() => {
    const cutoffMs = Date.now() - 90 * 24 * 60 * 60 * 1000;
    return items.filter((item) => {
      const ts = Date.parse(item.updatedAt || '');
      return Number.isFinite(ts) && ts > 0 && ts < cutoffMs;
    });
  }, [items]);

  const masterStores = useMemo(() => {
    try { return getMasterStores(); } catch { return [] as MasterStore[]; }
  }, []);

  const storeSuggestions = useMemo(() => {
    const q = storeName.trim().toLowerCase();
    if (!q || (selectedMaster && selectedMaster.name.toLowerCase() === q)) return [];
    return masterStores
      .filter((s) =>
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        (s.city || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [masterStores, storeName, selectedMaster]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.storeName.toLowerCase().includes(q) ||
        (item.storeKey || '').toLowerCase().includes(q) ||
        (item.facilitator || '').toLowerCase().includes(q) ||
        (item.facilitator2 || '').toLowerCase().includes(q)
    );
  }, [items, historySearch]);

  useEffect(() => {
    if (initialStoreName && !storeName) {
      setStoreName(initialStoreName.trim().toUpperCase());
    }
  }, [initialStoreName]);

  useEffect(() => {
    return () => {
      if (secretTapResetTimerRef.current !== null) {
        window.clearTimeout(secretTapResetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!showSecretAuthModal) return;
    setSecretPinInput('');
    setSecretAuthError('');
    const timer = window.setTimeout(() => {
      secretPinInputRef.current?.focus();
    }, 100);
    return () => window.clearTimeout(timer);
  }, [showSecretAuthModal]);

  function expectedPin(item: StoreHistoryItem) {
    return normalizePin(item.accessCode || DEFAULT_STORE_PIN) || DEFAULT_STORE_PIN;
  }

  // Ensure auto-suggested PIN never collides with existing stores
  useEffect(() => {
    if (!items.length) return;
    const used = new Set(items.map((item) => expectedPin(item)));
    if (!storePin || used.has(storePin)) {
      setStorePin(generateUniquePin(used));
    }
  }, [items]);

  async function saveChangedPin(item: StoreHistoryItem, rawPin: string) {
    const cleanPin = normalizeCode(rawPin);
    if (!/^\d{4}$/.test(cleanPin)) {
      setSecretPanelNotice('PIN wajib 4 digit angka.');
      return;
    }

    const history = getHistory();
    const existing = history.find((h) => h.id === item.id);
    if (existing) {
      existing.accessCode = cleanPin;
      saveHistory(history);
    }

    const report = getReport(item.id);
    if (report) {
      report.accessCode = cleanPin;
      saveReport(report);
    }

    if (convex) {
      try {
        const { doc, updateDoc } = await import('firebase/firestore');
        const { firebaseDb } = await import('@nso/lib/firebaseClient');
        if (firebaseDb) {
          const ref = doc(firebaseDb, 'stores', item.id);
          await updateDoc(ref, { accessCode: cleanPin, 'reportData.accessCode': cleanPin });
        }
      } catch (error) {
        console.error('Gagal update remote PIN:', error);
      }
    }

    setEditingPinItemId(null);
    setEditingPinValue('');
    setSecretPanelNotice(`PIN untuk ${item.storeName} berhasil diubah menjadi ${cleanPin}.`);
    await refresh();
  }

  async function submitNewNik(event: FormEvent) {
    event.preventDefault();
    const cleanNik = newNikInput.replace(/\D/g, '');
    const cleanName = newNikNameInput.trim();
    if (!cleanNik) {
      setSecretPanelNotice('NIK harus berupa angka.');
      return;
    }
    if (!cleanName) {
      setSecretPanelNotice('Nama untuk NIK wajib diisi.');
      return;
    }

    setIsSavingNik(true);
    try {
      const { setDoc, doc, arrayUnion } = await import('firebase/firestore');
      const { firebaseDb } = await import('@nso/lib/firebaseClient');
      if (!firebaseDb) throw new Error('Koneksi Firebase tidak aktif.');

      const ref = doc(firebaseDb, 'settings', 'globalUsers');
      await setDoc(ref, { users: arrayUnion({ nik: cleanNik, name: cleanName }) }, { merge: true });

      try {
        const raw = localStorage.getItem('nso-regional-bestie-extra-users');
        const users = raw ? JSON.parse(raw) : [];
        users.push({ nik: cleanNik, name: cleanName });
        localStorage.setItem('nso-regional-bestie-extra-users', JSON.stringify(users));
      } catch {
        // Ignore localStorage quota warning; NIK is already saved to Firebase Firestore above
      }

      setNewNikInput('');
      setNewNikNameInput('');
      setShowAddNikForm(false);
      setSecretPanelNotice(`NIK ${cleanNik} atas nama ${cleanName} berhasil didaftarkan ke server!`);
    } catch (e) {
      setSecretPanelNotice('Gagal mendaftarkan NIK ke server: ' + String(e));
    } finally {
      setIsSavingNik(false);
    }
  }

  function applyMergedHistory(remoteRaw: StoreHistoryItem[]) {
    const local = getHistory().filter(validHistoryItem);
    const remote = remoteRaw.filter(validHistoryItem);
    const merged = [...remote, ...local.filter((l) => !remote.some((r) => r.id === l.id))];

    try {
      const validIds = new Set(merged.map((x) => x.id));
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('nso-store-pin-ok:')) {
          const id = key.substring('nso-store-pin-ok:'.length);
          if (!validIds.has(id)) {
            toRemove.push(key);
          }
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {}

    setItems(merged);
    setMessage('');
    setLoadingHistory(false);
  }

  async function refresh() {
    setLoadingHistory(true);
    const local = getHistory().filter(validHistoryItem);
    try {
      const remote = await listRemoteReports();
      applyMergedHistory(remote);
    } catch (error: any) {
      setItems(local);
      const errMsg = error?.message || String(error);
      setMessage(`Mode offline lokal (${errMsg})`);
      setLoadingHistory(false);
    }
  }

  useEffect(() => {
    if (!convex) {
      applyMergedHistory([]);
      return;
    }
    setLoadingHistory(true);
    let receivedSnapshot = false;
    const unsubscribe = subscribeReports((remoteItems) => {
      receivedSnapshot = true;
      applyMergedHistory(remoteItems);
    });
    const fallbackTimer = window.setTimeout(() => {
      if (!receivedSnapshot) {
        applyMergedHistory([]);
      }
    }, 6000);
    return () => {
      window.clearTimeout(fallbackTimer);
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  function revealSecretPanel() {
    if (showSecretAuthModal || showSecretPanel) return;
    if (secretTapResetTimerRef.current !== null) {
      window.clearTimeout(secretTapResetTimerRef.current);
    }
    const next = secretTapCountRef.current + 1;
    if (next >= 10) {
      secretTapCountRef.current = 0;
      secretTapResetTimerRef.current = null;
      setSecretPanelNotice('');
      setShowSecretAuthModal(true);
      return;
    }
    secretTapCountRef.current = next;
    secretTapResetTimerRef.current = window.setTimeout(() => {
      secretTapCountRef.current = 0;
      secretTapResetTimerRef.current = null;
    }, 4000);
  }

  async function submitSecretPanelAuth(event: FormEvent) {
    event.preventDefault();
    const cleanPin = secretPinInput.trim();
    if (!cleanPin) {
      setSecretAuthError('Sandi Superuser atau PIN Admin wajib diisi.');
      return;
    }

    setSecretAuthLoading(true);
    setSecretAuthError('');
    let shouldTryOfflineFallback = false;

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-FMCU-Client': '1' },
        body: JSON.stringify({ mode: 'nso-secret', pin: cleanPin }),
      });

      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (json?.ok) {
          setShowSecretAuthModal(false);
          setSecretPinInput('');
          setSecretAuthError('');
          setSecretPanelNotice('');
          setShowSecretPanel(true);
          setMessage('');
          return;
        }
      }

      if (res.status === 401) {
        setSecretAuthError('Sandi Superuser / PIN Admin salah.');
        return;
      }

      shouldTryOfflineFallback = true;
    } catch {
      shouldTryOfflineFallback = true;
    } finally {
      setSecretAuthLoading(false);
    }

    if (shouldTryOfflineFallback) {
      try {
        const [exactHash, lowerHash] = await Promise.all([
          sha256Hex(cleanPin),
          sha256Hex(cleanPin.toLowerCase()),
        ]);
        if (OFFLINE_NSO_SECRET_HASHES.has(exactHash) || OFFLINE_NSO_SECRET_HASHES.has(lowerHash)) {
          setShowSecretAuthModal(false);
          setSecretPinInput('');
          setSecretAuthError('');
          setSecretPanelNotice('');
          setShowSecretPanel(true);
          setMessage('');
          return;
        }
      } catch {
        // ignore
      }

      try {
        const rawSess = localStorage.getItem('fmcu_user_session_v3');
        const sess = rawSess ? JSON.parse(rawSess) : null;
        if (sess && sess.isAdmin && !sess.isExecutiveViewer) {
          setShowSecretAuthModal(false);
          setSecretPinInput('');
          setSecretAuthError('');
          setSecretPanelNotice('');
          setShowSecretPanel(true);
          setMessage('');
          return;
        }
      } catch {
        // ignore
      }
    }

    setSecretAuthError('Sandi salah atau server tidak terjangkau.');
  }

  function openProtected(item: StoreHistoryItem, targetUrl: string) {
    setPinAccess({ item, action: 'open', targetUrl });
  }

  function requestClearStore(item: StoreHistoryItem) {
    setPinAccess({ item, action: 'clear' });
  }

  async function submitHistoryPin(pin: string) {
    if (!pinAccess) return;
    if (!pinMatches(pin, expectedPin(pinAccess.item))) {
      setPinAccess({ ...pinAccess, error: 'PIN 4 digit tidak sesuai.' });
      return;
    }

    if (pinAccess.action === 'clear') {
      const item = pinAccess.item;
      setPinAccess(null);
      setMessage(`Menghapus ${item.storeName}...`);
      deleteReport(item.id);
      try { localStorage.removeItem(`nso-store-pin-ok:${item.id}`); } catch { /* ignore */ }
      try { await deleteRemoteReport(item.id); } catch { /* local mode fallback */ }
      await refresh();
      setMessage(`${item.storeName} dihapus.`);
      return;
    }

    try { localStorage.setItem(`nso-store-pin-ok:${pinAccess.item.id}`, '1'); } catch { /* ignore */ }
    navigate(pinAccess.targetUrl || `/facilitator/${pinAccess.item.id}`);
  }

  async function runFirebaseCheck() {
    setFirebaseCheck('Mengecek...');
    const result = await testFirebaseConnection();
    setFirebaseCheck(result.ok ? 'Cloud OK' : 'Offline');
    window.setTimeout(() => setFirebaseCheck(''), 3500);
  }

  async function createNew() {
    const cleanStoreName = storeName.trim().toUpperCase();
    if (!cleanStoreName) {
      setMessage('Pilih atau ketik nama store terlebih dahulu.');
      return;
    }

    const enteredCode = normalizeCode(storePin);
    if (!/^\d{4}$/.test(enteredCode)) {
      setMessage('PIN wajib 4 digit angka.');
      return;
    }
    if (items.some((item) => expectedPin(item) === enteredCode)) {
      setMessage('PIN sudah dipakai store lain. Gunakan PIN berbeda.');
      return;
    }

    const base = createBlankReport(cleanStoreName);
    const loggedInFac = getLoggedInFacilitatorName();
    const matched =
      selectedMaster ||
      masterStores.find((s) => s.name.toUpperCase() === cleanStoreName) ||
      null;

    const report = {
      ...base,
      storeKey: matched?.code ? matched.code.toUpperCase() : normalizeStoreName(cleanStoreName),
      accessCode: enteredCode,
      general: {
        ...base.general,
        storeCode: matched?.code ? matched.code.toUpperCase() : base.general.storeCode,
        storeLeader: matched?.storeHead ? matched.storeHead.toUpperCase() : base.general.storeLeader,
        areaManager: matched?.areaManager ? matched.areaManager.toUpperCase() : base.general.areaManager,
        regionalManager: matched?.regionalManager ? matched.regionalManager.toUpperCase() : base.general.regionalManager,
        storeType: matched?.type ? matched.type.toUpperCase() : base.general.storeType,
        facilitator: loggedInFac || base.general.facilitator,
      },
    };

    saveReport(report);
    if (convex) {
      try {
        await upsertRemoteReport(report);
      } catch (e: any) {
        showToast(`Gagal sinkronisasi ke server: ${e.message || String(e)}`, 'error', 4200);
      }
    }
    triggerHaptic('success');
    try { localStorage.setItem(`nso-store-pin-ok:${report.id}`, '1'); } catch { /* ignore */ }
    navigate(`/facilitator/${report.id}`);
  }

  return (
    <main className="app-shell nso-v3-page">
      {/* Single Clean White Header */}
      <header className={`nso-v3-topbar ${topbarScrolled ? 'scrolled' : ''}`}>
        <div className="nso-v3-topbar-left">
          {onExitNso ? (
            <button type="button" className="nso-v3-icon-btn" onClick={onExitNso}>
              <ArrowLeft size={15} />
              <span>FMCU</span>
            </button>
          ) : null}
          <div className="nso-v3-topbar-title" onClick={revealSecretPanel} style={{ cursor: 'default' }}>
            <b>Form NSO</b>
            <span className="nso-v3-topbar-sub">Regional Bestie • FamilyMart</span>
          </div>
        </div>
        <div className="nso-v3-topbar-actions">
          <button
            type="button"
            className="nso-v3-icon-btn soft-green"
            onClick={runFirebaseCheck}
            title="Cek koneksi Cloud"
          >
            <Cloud size={14} />
            <span>{firebaseCheck || (convex ? 'Cloud Aktif' : 'Lokal')}</span>
          </button>
          <button type="button" className="nso-v3-icon-btn square" onClick={refresh} title="Muat ulang daftar" aria-label="Muat ulang daftar">
            <RefreshCw size={15} />
          </button>
        </div>
      </header>

      <div className="nso-v3-container">
        {message ? (
          <div style={{ padding: '10px 12px', borderRadius: 12, border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1e40af', fontSize: 12.5, fontWeight: 700 }}>
            {message}
          </div>
        ) : null}

        {/* Create New NSO Store Card — Clean White with Master Store Quick-Pick & Auto-PIN */}
        <section className="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#0f172a' }}>Buat Laporan Baru</h2>
            {selectedMaster ? (
              <span className="nso-v2-code-chip" style={{ background: '#ecfdf5', color: '#047857', borderColor: '#a7f3d0' }}>
                Auto-fill {selectedMaster.code}
              </span>
            ) : null}
          </div>

          <div style={{ display: 'grid', gap: 10 }}>
            <div className="field" style={{ gap: 5 }}>
              <label>Pilih / Ketik Nama Store</label>
              <input
                value={storeName}
                onChange={(event) => {
                  setStoreName(event.target.value.toUpperCase());
                  setSelectedMaster(null);
                }}
                autoCapitalize="characters"
                style={{ textTransform: 'uppercase' }}
                placeholder="Cari kode atau nama toko (contoh: 3004, Braga)..."
              />
              {storeSuggestions.length > 0 ? (
                <div className="nso-v2-suggestions" style={{ marginTop: 4 }}>
                  {storeSuggestions.map((st) => (
                    <button
                      type="button"
                      key={st.code}
                      className="nso-v2-suggestion-item"
                      onClick={() => {
                        setSelectedMaster(st);
                        setStoreName(st.name.toUpperCase());
                      }}
                    >
                      <div>
                        <b>{st.code} — {st.name}</b>
                        <small>{st.city || '-'} • SH: {st.storeHead || '-'}</small>
                      </div>
                      <span className="nso-v3-icon-btn soft-green compact"><Check size={12} />Pilih</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8 }}>
              <div className="field" style={{ gap: 5, width: 155 }}>
                <label>PIN Akses (4 Digit)</label>
                <div style={{ display: 'flex', gap: 5 }}>
                  <input
                    value={storePin}
                    onChange={(event) => setStorePin(normalizeCode(event.target.value))}
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="1234"
                    style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontWeight: 800, letterSpacing: '0.1em', textAlign: 'center' }}
                  />
                  <button
                    type="button"
                    className="nso-v3-icon-btn square"
                    style={{ height: 38, width: 38 }}
                    title="Buat PIN acak baru"
                    aria-label="Buat PIN acak baru"
                    onClick={() => {
                      const used = new Set(items.map((item) => expectedPin(item)));
                      setStorePin(generateUniquePin(used));
                    }}
                  >
                    <Shuffle size={15} />
                  </button>
                </div>
              </div>

              <button
                type="button"
                className="nso-v3-icon-btn primary"
                style={{ height: 38, padding: '0 18px', flex: '1 1 160px', fontSize: 13 }}
                onClick={createNew}
              >
                <Plus size={16} />
                <span>Buat &amp; Mulai</span>
              </button>
            </div>
          </div>
        </section>

        {/* Searchable History Store List */}
        <section className="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#0f172a' }}>History Store</h2>
              <span className="nso-v2-code-chip">{items.length}</span>
            </div>
            <input
              type="search"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Cari store / fasilitator..."
              style={{ width: 'min(220px, 100%)', minHeight: 34, padding: '6px 10px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 12.5, background: '#f8fafc' }}
            />
          </div>

          <div style={{ display: 'grid', gap: 8 }}>
            {loadingHistory ? (
              Array.from({ length: 3 }).map((_, index) => (
                <div className="history-skeleton" key={index}><i /><b /><span /></div>
              ))
            ) : null}

            {!loadingHistory && filteredHistory.length === 0 ? (
              <div style={{ padding: '24px 12px', textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                {items.length === 0 ? 'Belum ada laporan NSO. Buat laporan baru di atas.' : 'Store tidak ditemukan.'}
              </div>
            ) : null}

            {!loadingHistory && filteredHistory.map((item, idx) => {
              const localFallback = !item.facilitator ? getReport(item.id) : null;
              const fac1 = (item.facilitator || localFallback?.general?.facilitator || '').trim();
              const fac2 = (item.facilitator2 || localFallback?.general?.facilitator2 || '').trim();
              const facilitatorLabel = [fac1, fac2].filter(Boolean).join(' & ');
              return (
              <div
                key={item.id}
                className="nso-v3-history-card"
                style={{
                  ['--stagger-idx' as any]: Math.min(idx, 5),
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '11px 13px',
                  borderRadius: 12,
                  border: '1px solid #e2e8f0',
                  background: '#ffffff',
                }}
              >
                <div style={{ minWidth: 0, flex: '1 1 180px' }}>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a' }}>{item.storeName}</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 8px', fontSize: 11.5, color: '#64748b', marginTop: 3 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: facilitatorLabel ? '#334155' : '#94a3b8', fontWeight: facilitatorLabel ? 700 : 600 }}>
                      <User size={11} style={{ color: '#059669', flexShrink: 0 }} />
                      <span>{facilitatorLabel || 'Fasilitator belum diisi'}</span>
                    </span>
                    <span style={{ color: '#cbd5e1' }}>•</span>
                    <span>Update: {formatHistoryDate(item.updatedAt)}</span>
                  </div>
                </div>
                <div className="nso-v3-btn-grid cols-3" style={{ flex: '1 1 220px', maxWidth: 280 }}>
                  <button
                    type="button"
                    className="nso-v3-icon-btn primary compact"
                    onClick={() => openProtected(item, `/facilitator/${item.id}`)}
                  >
                    <FolderOpen size={13} />
                    <span>Buka</span>
                  </button>
                  <button
                    type="button"
                    className="nso-v3-icon-btn blue compact"
                    onClick={() => openProtected(item, `/report/${item.id}`)}
                  >
                    <FileText size={13} />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    className="nso-v3-icon-btn danger compact"
                    onClick={() => requestClearStore(item)}
                  >
                    <Trash2 size={13} />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </section>
      </div>

      <PinAccessModal
        open={Boolean(pinAccess)}
        storeName={pinAccess?.item.storeName}
        error={pinAccess?.error}
        eyebrow={pinAccess?.action === 'clear' ? 'Konfirmasi Hapus Store' : 'Akses Store'}
        submitLabel={pinAccess?.action === 'clear' ? 'Hapus' : 'Buka'}
        onSubmit={submitHistoryPin}
        onCancel={() => setPinAccess(null)}
      />

      {showSecretAuthModal ? (
        <div
          className="modal-backdrop pin-access-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Akses Panel Superuser NSO"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !secretAuthLoading) setShowSecretAuthModal(false);
          }}
        >
          <form
            className="modal-card pin-access-card"
            onClick={(event) => event.stopPropagation()}
            onSubmit={submitSecretPanelAuth}
          >
            <p className="eyebrow">Akses Superuser</p>
            <h2>Panel Kode Store</h2>
            <div className="field">
              <label>Sandi Superuser / PIN Admin</label>
              <input
                ref={secretPinInputRef}
                type="password"
                value={secretPinInput}
                onChange={(event) => {
                  setSecretPinInput(event.target.value);
                  if (secretAuthError) setSecretAuthError('');
                }}
                autoComplete="current-password"
                placeholder="Masukkan sandi"
                disabled={secretAuthLoading}
              />
            </div>
            {secretAuthError ? <p className="notice pin-error">{secretAuthError}</p> : null}
            <div className="nso-v3-btn-grid cols-2">
              <button className="nso-v3-icon-btn primary" type="submit" disabled={secretAuthLoading || !secretPinInput.trim()}>
                <LockOpen size={14} />
                <span>{secretAuthLoading ? 'Memverifikasi...' : 'Buka Panel'}</span>
              </button>
              <button className="nso-v3-icon-btn" type="button" disabled={secretAuthLoading} onClick={() => setShowSecretAuthModal(false)}>
                <X size={14} />
                <span>Batal</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {showSecretPanel ? (
        <div
          className="modal-backdrop"
          onClick={() => {
            setShowSecretPanel(false);
            setEditingPinItemId(null);
            setShowAddNikForm(false);
          }}
        >
          <div className="modal-card secret-code-panel" onClick={(event) => event.stopPropagation()}>
            <div className="nso-v3-modal-head" style={{ marginBottom: 12 }}>
              <div className="nso-v3-modal-title">
                <span className="nso-v3-modal-eyebrow">Panel Rahasia</span>
                <h2>Kode History Store</h2>
              </div>
              <button
                className="nso-v3-icon-btn square"
                type="button"
                aria-label="Tutup panel rahasia"
                onClick={() => {
                  setShowSecretPanel(false);
                  setEditingPinItemId(null);
                  setShowAddNikForm(false);
                }}
              >
                <X size={16} />
              </button>
            </div>
            {secretPanelNotice ? <p className="notice" style={{ marginBottom: 12 }}>{secretPanelNotice}</p> : null}
            <div className="secret-code-list">
              {items.length === 0 ? <p className="muted">Belum ada kode.</p> : null}
              {items.map((item) => (
                <div
                  className="secret-code-row"
                  key={item.id}
                  style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8, paddingBottom: 8, borderBottom: '1px solid #e2e8f0' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ flex: 1, fontWeight: 600, fontSize: 13 }}>{item.storeName}</span>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <b style={{ fontSize: 15, color: '#0284c7' }}>{expectedPin(item)}</b>
                      <button
                        className="nso-v3-icon-btn compact"
                        type="button"
                        onClick={() => {
                          if (editingPinItemId === item.id) {
                            setEditingPinItemId(null);
                            setEditingPinValue('');
                          } else {
                            setEditingPinItemId(item.id);
                            setEditingPinValue(expectedPin(item));
                            setSecretPanelNotice('');
                          }
                        }}
                      >
                        {editingPinItemId === item.id ? <X size={12} /> : <KeyRound size={12} />}
                        <span>{editingPinItemId === item.id ? 'Batal' : 'Ubah PIN'}</span>
                      </button>
                    </div>
                  </div>
                  {editingPinItemId === item.id ? (
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4 }}>
                      <input
                        value={editingPinValue}
                        onChange={(event) => setEditingPinValue(normalizeCode(event.target.value))}
                        inputMode="numeric"
                        maxLength={4}
                        placeholder="4 digit PIN baru"
                        style={{ flex: 1, height: 32, padding: '4px 10px', fontSize: 13, borderRadius: 8, border: '1px solid #cbd5e1' }}
                      />
                      <button
                        className="nso-v3-icon-btn primary compact"
                        type="button"
                        onClick={() => void saveChangedPin(item, editingPinValue)}
                      >
                        <Save size={13} />
                        <span>Simpan</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
            <div
              style={{
                marginTop: 14,
                padding: '10px 12px',
                borderRadius: 12,
                border: '1px solid #e2e8f0',
                background: '#f8fafc',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div style={{ display: 'grid', gap: 2 }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: '#0f172a' }}>
                  Maintenance &amp; Kapasitas NSO
                </span>
                <span style={{ fontSize: 11, color: '#64748b' }}>
                  Total {items.length} store • {oldStores90d.length} store &gt; 90 hari
                </span>
              </div>
              <button
                className="nso-v3-icon-btn danger compact"
                type="button"
                disabled={isCleaningOldStores || oldStores90d.length === 0}
                onClick={async () => {
                  if (oldStores90d.length === 0 || isCleaningOldStores) return;
                  const confirmed = await confirmDialog({
                    title: 'Bersihkan Store > 90 Hari',
                    message: `Hapus ${oldStores90d.length} laporan NSO yang terakhir diperbarui lebih dari 90 hari lalu?\n\nPastikan PDF laporan store lama sudah diarsipkan terlebih dahulu.`,
                    confirmLabel: `Hapus ${oldStores90d.length} Store`,
                    tone: 'danger',
                  });
                  if (!confirmed) return;
                  setIsCleaningOldStores(true);
                  setSecretPanelNotice(`Membersihkan ${oldStores90d.length} store lama...`);
                  let deletedCount = 0;
                  for (const oldItem of oldStores90d) {
                    try {
                      deleteReport(oldItem.id);
                      try {
                        localStorage.removeItem(`nso-store-pin-ok:${oldItem.id}`);
                      } catch {
                        // ignore
                      }
                      await deleteRemoteReport(oldItem.id);
                      deletedCount += 1;
                    } catch {
                      // continue cleaning remaining stores safely
                    }
                  }
                  await refresh();
                  setIsCleaningOldStores(false);
                  setSecretPanelNotice(`Selesai membersihkan ${deletedCount} dari ${oldStores90d.length} store > 90 hari.`);
                }}
              >
                <Trash2 size={12} />
                <span>{isCleaningOldStores ? 'Membersihkan...' : 'Bersihkan > 90 Hari'}</span>
              </button>
            </div>
            <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px dashed #cbd5e1' }}>
              {showAddNikForm ? (
                <form onSubmit={submitNewNik} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <input value={newNikInput} onChange={(e) => setNewNikInput(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="NIK baru (angka)" disabled={isSavingNik} style={{ padding: '8px 10px', borderRadius: 10, border: '1px solid #cbd5e1' }} />
                  <input value={newNikNameInput} onChange={(e) => setNewNikNameInput(e.target.value)} placeholder="Nama lengkap" disabled={isSavingNik} style={{ padding: '8px 10px', borderRadius: 10, border: '1px solid #cbd5e1' }} />
                  <div className="nso-v3-btn-grid cols-2">
                    <button className="nso-v3-icon-btn primary" type="submit" disabled={isSavingNik}>
                      <Save size={14} />
                      <span>{isSavingNik ? 'Menyimpan...' : 'Simpan NIK'}</span>
                    </button>
                    <button className="nso-v3-icon-btn" type="button" disabled={isSavingNik} onClick={() => { setShowAddNikForm(false); setNewNikInput(''); setNewNikNameInput(''); }}>
                      <X size={14} />
                      <span>Batal</span>
                    </button>
                  </div>
                </form>
              ) : (
                <button className="nso-v3-icon-btn primary" type="button" style={{ width: '100%' }} onClick={() => { setShowAddNikForm(true); setSecretPanelNotice(''); }}>
                  <UserPlus size={15} />
                  <span>Daftarkan NIK</span>
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
