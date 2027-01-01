'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { useParams } from '@nso/routerShim';
import { ImageInput } from '@nso/components/ImageInput';
import { CREW_LEVELS, CrewLevel, ReportData } from '@nso/lib/types';
import { findReportByToken, saveReport } from '@nso/lib/localStore';
import { getPublicStoreByToken, submitAudienceProfile, subscribeReportByToken, convex } from '@nso/lib/remoteStore';
import { syncServerClock } from '@nso/lib/serverTime';
import { makeCrew, syncCrewDependentRows } from '@nso/lib/reportDefaults';
import { showToast } from '../../components/common/ToastHost';
import { triggerHaptic } from '../../utils/haptics';

function resolvePhotoPreview(url: string): string {
  const m =
    url.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/) ||
    url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=view&)?id=)([a-zA-Z0-9_-]+)/);
  if (m?.[1]) return `https://lh3.googleusercontent.com/d/${m[1]}=w1200`;
  return url;
}

export default function AudiencePage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [nik, setNik] = useState('');
  const [level, setLevel] = useState<CrewLevel>('MG1');
  const [groomingPhoto, setGroomingPhoto] = useState('');
  const [errorText, setErrorText] = useState('');
  const [saving, setSaving] = useState(false);
  const [submittedName, setSubmittedName] = useState('');

  async function load() {
    let loaded: ReportData | null = null;
    try {
      loaded = await getPublicStoreByToken(token);
    } catch {
      /* fallback */
    }
    loaded = loaded ?? findReportByToken(token);
    setReport(loaded ? syncCrewDependentRows(loaded) : null);
    setLoading(false);
    if (!loaded) {
      setErrorText('Link QR peserta tidak valid atau sesi store belum aktif.');
    }
  }

  useEffect(() => {
    void syncServerClock();
    let receivedSnapshot = false;
    const unsubscribe = subscribeReportByToken(token, (liveReport) => {
      if (!liveReport) return;
      receivedSnapshot = true;
      setReport(syncCrewDependentRows(liveReport));
      setLoading(false);
      setErrorText('');
    });
    const fallbackTimer = window.setTimeout(() => {
      if (!receivedSnapshot) void load();
    }, 2800);
    return () => {
      window.clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, [token]);

  async function submitProfile(e?: React.FormEvent) {
    e?.preventDefault();
    if (!report || saving) return;

    const missing: string[] = [];
    if (!name.trim()) missing.push('Nama Lengkap');
    if (!nik.trim()) missing.push('NIK');
    if (!level) missing.push('Level');
    if (!groomingPhoto) missing.push('Foto Grooming');

    if (missing.length) {
      const text = `Lengkapi data terlebih dahulu: ${missing.join(', ')}.`;
      setErrorText(text);
      triggerHaptic('warning');
      showToast(text, 'warning', 3200);
      return;
    }
    if (!/^\d+$/.test(nik)) {
      const text = 'NIK wajib berupa angka.';
      setErrorText(text);
      triggerHaptic('warning');
      showToast(text, 'warning', 3000);
      return;
    }

    setErrorText('');
    setSaving(true);
    const cleanName = name.trim().toUpperCase();
    const payload = {
      name: cleanName,
      nik,
      level,
      storeName: report.storeName,
      groomingPhotoUrl: groomingPhoto,
    };

    try {
      await submitAudienceProfile(token, payload);
      if (!convex) {
        const existing = report.crews.find((crew) => crew.nik === nik);
        const nextCrews = existing
          ? report.crews.map((crew) =>
              crew.nik === nik
                ? {
                    ...crew,
                    name: cleanName,
                    level,
                    groomingPhotoUrl: groomingPhoto,
                    photoUrl: crew.photoUrl || groomingPhoto,
                    createdSource: 'audience' as const,
                  }
                : crew
            )
          : [
              ...report.crews,
              makeCrew({
                name: cleanName,
                nik,
                level,
                groomingPhotoUrl: groomingPhoto,
                photoUrl: groomingPhoto,
                createdSource: 'audience',
              }),
            ];
        const next = syncCrewDependentRows({ ...report, crews: nextCrews });
        saveReport(next);
        setReport(next);
      }
      triggerHaptic('success');
      showToast('Data peserta berhasil dikirim', 'success', 2600);
      setSubmittedName(cleanName);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Gagal menyimpan data peserta.';
      setErrorText(msg);
      showToast(msg, 'error', 4000);
    } finally {
      setSaving(false);
    }
  }

  function resetForNextParticipant() {
    triggerHaptic('light');
    setName('');
    setNik('');
    setLevel('MG1');
    setGroomingPhoto('');
    setErrorText('');
    setSubmittedName('');
  }

  if (loading && !report) {
    return (
      <main className="nso-aud-shell">
        <section className="nso-aud-card">
          <div className="nso-aud-stripe" aria-hidden="true" />
          <div className="nso-aud-body" style={{ textAlign: 'center', padding: '32px 18px' }}>
            <Loader2 size={24} className="ct-spin" style={{ margin: '0 auto', color: '#00a651' }} />
            <p className="nso-aud-sub">Menghubungkan ke sesi store...</p>
          </div>
        </section>
      </main>
    );
  }

  if (!report) {
    return (
      <main className="nso-aud-shell">
        <section className="nso-aud-card">
          <div className="nso-aud-stripe" aria-hidden="true" />
          <div className="nso-aud-body">
            <div className="nso-aud-alert">
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{errorText || 'Link peserta tidak ditemukan.'}</span>
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (submittedName) {
    return (
      <main className="nso-aud-shell">
        <section className="nso-aud-card">
          <div className="nso-aud-stripe" aria-hidden="true" />
          <div className="nso-aud-body" style={{ textAlign: 'center', gap: 12 }}>
            <div className="nso-aud-success-icon">
              <CheckCircle2 size={28} />
            </div>
            <div style={{ display: 'grid', gap: 4 }}>
              <span className="nso-aud-badge" style={{ margin: '0 auto' }}>
                {report.storeName}
              </span>
              <h1 className="nso-aud-title" style={{ marginTop: 6 }}>
                Data Berhasil Terkirim
              </h1>
              <p className="nso-aud-sub">
                Terima kasih, <b>{submittedName}</b>. Profil & foto grooming Anda sudah masuk ke laporan fasilitator.
              </p>
            </div>
            <button
              type="button"
              className="nso-v3-icon-btn"
              style={{ width: '100%', height: 42, justifyContent: 'center', marginTop: 4 }}
              onClick={resetForNextParticipant}
            >
              <UserPlus size={15} />
              <span>Daftarkan Peserta Lain</span>
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="nso-aud-shell">
      <section className="nso-aud-card">
        <div className="nso-aud-stripe" aria-hidden="true" />
        <form className="nso-aud-body" onSubmit={submitProfile} noValidate>
          <div className="nso-aud-head">
            <span className="nso-aud-badge">
              <Users size={11} />
              <span>Registrasi Crew NSO</span>
            </span>
            <h1 className="nso-aud-title">{report.storeName}</h1>
            <p className="nso-aud-sub">
              Lengkapi biodata & foto grooming 3:4 untuk simulasi NSO.
            </p>
          </div>

          {errorText ? (
            <div className="nso-aud-alert" role="alert">
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{errorText}</span>
            </div>
          ) : null}

          <div className="nso-aud-photo-box">
            {groomingPhoto ? (
              <div className="nso-aud-photo-preview">
                <img src={resolvePhotoPreview(groomingPhoto)} alt="Preview Foto Grooming" />
              </div>
            ) : (
              <div className="nso-aud-photo-empty">
                <User size={22} />
                <span>3:4</span>
              </div>
            )}
            <div className="nso-aud-photo-side">
              <div>
                <b>Foto Grooming</b>
                <span className={groomingPhoto ? 'nso-aud-photo-ok' : ''}>
                  {groomingPhoto
                    ? 'Foto siap dikirim • Tap ikon untuk ganti'
                    : 'Ambil pasfoto lewat kamera atau galeri'}
                </span>
              </div>
              <ImageInput
                storeId={report.id}
                label={groomingPhoto ? 'Ganti Foto Grooming' : 'Foto Grooming'}
                aspect="portrait"
                minimal
                onUploaded={(urls) => {
                  setGroomingPhoto(urls[0]);
                  setErrorText('');
                  showToast('Foto grooming siap dikirim', 'success', 2000);
                }}
              />
            </div>
          </div>

          <div className="nso-v3-crew-form">
            <div className="nso-v3-crew-field">
              <label htmlFor="nso-aud-name">Nama Lengkap</label>
              <input
                id="nso-aud-name"
                value={name}
                placeholder="NAMA LENGKAP"
                autoCapitalize="characters"
                style={{ textTransform: 'uppercase' }}
                onChange={(e) => {
                  setName(e.target.value.toUpperCase());
                  if (errorText) setErrorText('');
                }}
              />
            </div>

            <div className="nso-v3-crew-form-row2">
              <div className="nso-v3-crew-field">
                <label htmlFor="nso-aud-nik">NIK</label>
                <input
                  id="nso-aud-nik"
                  value={nik}
                  placeholder="Contoh: 2024001"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  onChange={(e) => {
                    setNik(e.target.value.replace(/\D/g, ''));
                    if (errorText) setErrorText('');
                  }}
                />
              </div>

              <div className="nso-v3-crew-field">
                <label htmlFor="nso-aud-level">Level</label>
                <select
                  id="nso-aud-level"
                  value={level}
                  onChange={(e) => setLevel(e.target.value as CrewLevel)}
                >
                  {CREW_LEVELS.map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <button className="nso-aud-submit" type="submit" disabled={saving}>
            {saving ? <Loader2 size={16} className="ct-spin" /> : <Check size={16} />}
            <span>{saving ? 'Menyimpan...' : 'Kirim Data Peserta'}</span>
          </button>
        </form>
      </section>
    </main>
  );
}
