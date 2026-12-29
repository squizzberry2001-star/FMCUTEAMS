'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { AppHeader } from '@nso/components/AppHeader';
import { PinAccessModal } from '@nso/components/PinAccessModal';
import { createBlankReport } from '@nso/lib/reportDefaults';
import { deleteReport, getHistory, saveReport, saveHistory, getReport } from '@nso/lib/localStore';
import { DEFAULT_STORE_PIN, StoreHistoryItem } from '@nso/lib/types';
import { deleteRemoteReport, listRemoteReports, subscribeReports, convex, upsertRemoteReport, testFirebaseConnection } from '@nso/lib/remoteStore';
import { firebaseDiagnostics } from '@nso/lib/firebaseClient';
import { useNsoRouter } from '@nso/routerShim';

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
  return date.toLocaleString('id-ID');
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


export default function FacilitatorHome() {
  const { navigate, initialStoreName } = useNsoRouter();
  const [items, setItems] = useState<StoreHistoryItem[]>([]);
  const [storeName, setStoreName] = useState(() => (initialStoreName || '').trim().toUpperCase());
  const [storePin, setStorePin] = useState('');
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
  const secretTapCountRef = useRef(0);
  const secretTapResetTimerRef = useRef<number | null>(null);
  const secretPinInputRef = useRef<HTMLInputElement | null>(null);
  const [pinAccess, setPinAccess] = useState<{ item: StoreHistoryItem; action: 'open' | 'clear'; targetUrl?: string; error?: string } | null>(null);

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

  async function saveChangedPin(item: StoreHistoryItem, rawPin: string) {
    const cleanPin = normalizeCode(rawPin);
    if (!/^\d{4}$/.test(cleanPin)) {
      setSecretPanelNotice('PIN wajib 4 digit angka.');
      return;
    }

    // Save locally
    const history = getHistory();
    const existing = history.find((h) => h.id === item.id);
    if (existing) {
      existing.accessCode = cleanPin;
      saveHistory(history);
    }

    // Also save in full report locally
    const report = getReport(item.id);
    if (report) {
      report.accessCode = cleanPin;
      saveReport(report);
    }

    // Try to save to remote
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

    // Cleanup leftover PIN flags for deleted stores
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
      setMessage(`Firebase belum bisa dimuat: ${errMsg}`);
      setLoadingHistory(false);
    }
  }

  useEffect(() => {
    // Use single live onSnapshot subscription (zero triple-read amplification on mount/edits!)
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
    // Fallback timeout only if snapshot fails to arrive within 6s (e.g. offline)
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
        setSecretAuthError('Sandi Superuser / PIN Admin salah. Silakan periksa kembali.');
        return;
      }

      // 404 (local Vite dev without serverless API) or 5xx -> use secure offline hash fallback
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
        if (
          OFFLINE_NSO_SECRET_HASHES.has(exactHash) ||
          OFFLINE_NSO_SECRET_HASHES.has(lowerHash)
        ) {
          setShowSecretAuthModal(false);
          setSecretPinInput('');
          setSecretAuthError('');
          setSecretPanelNotice('');
          setShowSecretPanel(true);
          setMessage('');
          return;
        }
      } catch {
        // ignore crypto fallback errors
      }

      // Also allow offline unlock if currently signed in as non-executive Admin FMCU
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
        // ignore storage errors
      }
    }

    setSecretAuthError('Sandi Superuser / PIN Admin salah atau server autentikasi tidak terjangkau.');
  }

  function expectedPin(item: StoreHistoryItem) {
    return normalizePin(item.accessCode || DEFAULT_STORE_PIN) || DEFAULT_STORE_PIN;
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
      setPinAccess({ ...pinAccess, error: 'PIN salah. Pastikan PIN akses 4 digit sesuai store.' });
      return;
    }

    if (pinAccess.action === 'clear') {
      const item = pinAccess.item;
      setPinAccess(null);
      setMessage(`Menghapus data ${item.storeName}...`);
      deleteReport(item.id);
      try { localStorage.removeItem(`nso-store-pin-ok:${item.id}`); } catch { /* ignore */ }
      try { await deleteRemoteReport(item.id); } catch { /* local mode fallback */ }
      await refresh();
      setMessage(`Data ${item.storeName} berhasil di-clear.`);
      return;
    }

    try { localStorage.setItem(`nso-store-pin-ok:${pinAccess.item.id}`, '1'); } catch { /* ignore */ }
    navigate(pinAccess.targetUrl || `/facilitator/${pinAccess.item.id}`);
  }

  async function runFirebaseCheck() {
    setFirebaseCheck('Mengecek koneksi Firebase...');
    const result = await testFirebaseConnection();
    setFirebaseCheck(result.message);
  }

  async function createNew() {
    const cleanStoreName = storeName.trim().toUpperCase();
    if (!cleanStoreName) {
      setMessage('Isi nama store terlebih dahulu.');
      return;
    }

    const enteredCode = normalizeCode(storePin);
    if (!/^\d{4}$/.test(enteredCode)) {
      setMessage('PIN wajib diisi 4 digit angka.');
      return;
    }
    if (items.some((item) => expectedPin(item) === enteredCode)) {
      setMessage('PIN sudah dipakai store lain. Gunakan PIN berbeda.');
      return;
    }

    const report = { ...createBlankReport(cleanStoreName), accessCode: enteredCode };
    saveReport(report);
    if (convex) {
      try { 
        await upsertRemoteReport(report); 
      } catch (e: any) { 
        alert(`Gagal membuat ke server Firebase: ${e.message || String(e)}`);
      }
    }
    try { localStorage.setItem(`nso-store-pin-ok:${report.id}`, '1'); } catch { /* ignore */ }
    navigate(`/facilitator/${report.id}`);
  }

  return (
    <main className="app-shell">
      <AppHeader />
      <div className="container grid dashboard-home pb-16">
        <section className="card hero-card dashboard-create-card">
          <h1 className="dashboard-secret-title" onClick={revealSecretPanel}>Dashboard Fasilitator</h1>
          <div className="notice firebase-diagnostic-notice">
            <button className="btn secondary mini-btn" type="button" onClick={runFirebaseCheck}>Cek Status Firebase</button>
            {firebaseCheck ? <small style={{ display: 'block', marginTop: '8px' }}>{firebaseCheck}</small> : null}
          </div>
          {message ? <p className="notice">{message}</p> : null}
          <div className="grid grid-2 align-end">
            <div className="field">
              <label>Nama Store Baru</label>
              <input
                value={storeName}
                onChange={(event) => setStoreName(event.target.value.toUpperCase())}
                autoCapitalize="characters"
                style={{ textTransform: 'uppercase' }}
                placeholder="CONTOH: FAMILYMART BRAGA BDG 3004"
              />
            </div>
            <div className="field store-pin-field">
              <label>PIN AKSES 4 DIGIT</label>
              <input
                value={storePin}
                onChange={(event) => setStorePin(normalizeCode(event.target.value))}
                inputMode="numeric"
                maxLength={4}
                placeholder="1234"
              />
            </div>
            <div className="actions">
              <button className="btn green icon-home-btn" onClick={createNew}>＋ Create</button>
              <button className="btn secondary icon-home-btn" onClick={refresh}>↻ Refresh</button>
            </div>
          </div>
        </section>

        <section className="card history-card">
          <div className="section-header compact-header history-header">
            <h2>History Store</h2>
            {loadingHistory ? <span className="history-loading-pill"><span className="spinner" /> Load</span> : null}
          </div>
          <div className="history-list">
            {loadingHistory ? (
              Array.from({ length: 4 }).map((_, index) => <div className="history-skeleton" key={index}><i /><b /><span /></div>)
            ) : null}
            {!loadingHistory && items.length === 0 ? <div className="empty-state-card"><div className="empty-state-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg></div><div><h3>Belum Ada Evaluasi</h3><p>Yuk mulai kunjungan store pertamamu hari ini! Ketik nama store di atas.</p></div></div> : null}
            {!loadingHistory && items.map((item) => (
              <div className="history-item" key={item.id}>
                <div>
                  <b>{item.storeName}</b><br />
                  <span className="muted">Updated: {formatHistoryDate(item.updatedAt)}</span>
                </div>
                <div className="actions">
                  <button className="btn blue icon-home-btn" type="button" onClick={() => openProtected(item, `/facilitator/${item.id}`)}>✎ Buka</button>
                  <button className="btn secondary icon-home-btn" type="button" onClick={() => openProtected(item, `/report/${item.id}`)}>PDF</button>
                  <button className="btn danger icon-home-btn" type="button" onClick={() => requestClearStore(item)}>Clear</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <PinAccessModal
        open={Boolean(pinAccess)}
        storeName={pinAccess?.item.storeName}
        error={pinAccess?.error}
        eyebrow={pinAccess?.action === 'clear' ? 'Konfirmasi Clear Store' : 'Akses Store'}
        submitLabel={pinAccess?.action === 'clear' ? 'Hapus / Clear' : 'Buka'}
        onSubmit={submitHistoryPin}
        onCancel={() => setPinAccess(null)}
      />

      {showSecretAuthModal ? (
        <div
          className="modal-backdrop pin-access-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Akses Panel Superuser NSO"
          onClick={() => !secretAuthLoading && setShowSecretAuthModal(false)}
        >
          <form
            className="modal-card pin-access-card"
            onClick={(event) => event.stopPropagation()}
            onSubmit={submitSecretPanelAuth}
          >
            <div className="pin-access-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false">
                <path
                  d="M7 10V7a5 5 0 0 1 10 0v3h1.2A1.8 1.8 0 0 1 20 11.8v8.4a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 20.2v-8.4A1.8 1.8 0 0 1 5.8 10H7Zm2 0h6V7a3 3 0 0 0-6 0v3Zm2 4v4h2v-4h-2Z"
                  fill="currentColor"
                />
              </svg>
            </div>
            <p className="eyebrow">Akses Superuser NSO</p>
            <h2>Panel Kode Store</h2>
            <div className="field">
              <label>SANDI SUPERUSER / PIN ADMIN</label>
              <input
                ref={secretPinInputRef}
                type="password"
                value={secretPinInput}
                onChange={(event) => {
                  setSecretPinInput(event.target.value);
                  if (secretAuthError) setSecretAuthError('');
                }}
                autoComplete="current-password"
                placeholder="Masukkan sandi superuser atau PIN Admin"
                disabled={secretAuthLoading}
              />
            </div>
            {secretAuthError ? <p className="notice pin-error">{secretAuthError}</p> : null}
            <div className="actions pin-actions">
              <button className="btn green" type="submit" disabled={secretAuthLoading || !secretPinInput.trim()}>
                {secretAuthLoading ? 'Memverifikasi...' : 'Buka Panel'}
              </button>
              <button
                className="btn secondary"
                type="button"
                disabled={secretAuthLoading}
                onClick={() => setShowSecretAuthModal(false)}
              >
                Batal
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
            <div className="section-header compact-header">
              <div>
                <p className="eyebrow">Panel Rahasia</p>
                <h2>Kode History Store</h2>
              </div>
              <button
                className="icon-btn secondary small-icon"
                type="button"
                onClick={() => {
                  setShowSecretPanel(false);
                  setEditingPinItemId(null);
                  setShowAddNikForm(false);
                }}
                aria-label="Tutup"
              >
                <span>×</span>
                <b>Tutup</b>
              </button>
            </div>
            {secretPanelNotice ? <p className="notice" style={{ marginBottom: '12px' }}>{secretPanelNotice}</p> : null}
            <div className="secret-code-list">
              {items.length === 0 ? <p className="muted">Belum ada kode.</p> : null}
              {items.map((item) => (
                <div
                  className="secret-code-row"
                  key={item.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    marginBottom: '8px',
                    paddingBottom: '8px',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <span style={{ flex: 1, fontWeight: 500, fontSize: '13px' }}>{item.storeName}</span>
                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                      <b style={{ fontSize: '15px', color: 'var(--blue)' }}>{expectedPin(item)}</b>
                      <button
                        className="btn secondary"
                        type="button"
                        style={{ padding: '4px 10px', fontSize: '11px', minHeight: 'unset', height: '24px' }}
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
                        {editingPinItemId === item.id ? 'Batal' : 'Ubah PIN'}
                      </button>
                    </div>
                  </div>
                  {editingPinItemId === item.id ? (
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '4px' }}>
                      <input
                        value={editingPinValue}
                        onChange={(event) => setEditingPinValue(normalizeCode(event.target.value))}
                        inputMode="numeric"
                        maxLength={4}
                        placeholder="4 digit PIN baru"
                        style={{ flex: 1, height: '32px', padding: '4px 10px', fontSize: '13px' }}
                      />
                      <button
                        className="btn green"
                        type="button"
                        style={{ padding: '4px 12px', fontSize: '12px', minHeight: 'unset', height: '32px' }}
                        onClick={() => void saveChangedPin(item, editingPinValue)}
                      >
                        Simpan
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
            <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '2px dashed var(--border)' }}>
              {showAddNikForm ? (
                <form onSubmit={submitNewNik} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <input
                    value={newNikInput}
                    onChange={(event) => setNewNikInput(event.target.value.replace(/\D/g, ''))}
                    inputMode="numeric"
                    placeholder="NIK baru (angka)"
                    disabled={isSavingNik}
                  />
                  <input
                    value={newNikNameInput}
                    onChange={(event) => setNewNikNameInput(event.target.value)}
                    placeholder="Nama lengkap untuk NIK"
                    disabled={isSavingNik}
                  />
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      className="btn green"
                      type="submit"
                      disabled={isSavingNik}
                      style={{ flex: 1, padding: '8px 12px', fontSize: '13px' }}
                    >
                      {isSavingNik ? 'Menyimpan...' : 'Simpan NIK'}
                    </button>
                    <button
                      className="btn secondary"
                      type="button"
                      disabled={isSavingNik}
                      style={{ padding: '8px 12px', fontSize: '13px' }}
                      onClick={() => {
                        setShowAddNikForm(false);
                        setNewNikInput('');
                        setNewNikNameInput('');
                      }}
                    >
                      Batal
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  className="btn green"
                  type="button"
                  style={{ width: '100%', padding: '8px 12px', fontSize: '13px' }}
                  onClick={() => {
                    setShowAddNikForm(true);
                    setSecretPanelNotice('');
                  }}
                >
                  + Daftarkan NIK
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}



