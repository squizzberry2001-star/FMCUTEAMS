'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CloudUpload,
  Download,
  ExternalLink,
  Loader2,
  Pencil,
  Share2,
} from 'lucide-react';
import { NsoLink as Link, useParams, useSearchParams } from '@nso/routerShim';
import { CoffeePopup } from '@nso/components/CoffeePopup';
import { ReportPreview } from '@nso/components/ReportPreview';
import { getReport } from '@nso/lib/localStore';
import {
  loadRemoteReport,
  mergeRemoteAudienceData,
  subscribeReport,
  uploadNsoPdfToDrive,
} from '@nso/lib/remoteStore';
import { ReportData } from '@nso/lib/types';
import { exportReportToPdfBlob, triggerPdfBlobDownload } from '@nso/lib/pdfExport';
import { syncCrewDependentRows } from '@nso/lib/reportDefaults';
import { notifyMonitoringSheetNsoExport } from '../../services/monitoringSheetSyncService';
import { showToast } from '../../components/common/ToastHost';
import { triggerHaptic } from '../../utils/haptics';

const COFFEE_SEEN_KEY = 'nso_coffee_popup_seen_v1';

type BusyMode = '' | 'download' | 'share' | 'drive';

export default function ReportPage() {
  const [showCoffeePopup, setShowCoffeePopup] = useState<boolean>(() => {
    try {
      return !sessionStorage.getItem(COFFEE_SEEN_KEY);
    } catch {
      return false;
    }
  });
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const id = params.id;
  const isFromForm = searchParams.get('from') === 'form';

  const [report, setReport] = useState<ReportData | null>(null);
  const [message, setMessage] = useState('Memuat preview laporan...');
  const [busyMode, setBusyMode] = useState<BusyMode>('');
  const [progressText, setProgressText] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);
  const [exportError, setExportError] = useState('');
  const [savedDriveUrl, setSavedDriveUrl] = useState('');
  const busyRef = useRef(false);
  const cachedPdfRef = useRef<{ sig: string; blob: Blob; fileName: string } | null>(null);

  const closeCoffeePopup = () => {
    setShowCoffeePopup(false);
    try {
      sessionStorage.setItem(COFFEE_SEEN_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    async function load() {
      let remote: ReportData | null = null;
      try {
        remote = await loadRemoteReport(id);
      } catch {
        /* ignore */
      }
      const local = getReport(id);
      const loaded =
        remote && local
          ? mergeRemoteAudienceData(local, remote)
          : remote ?? local;
      if (!loaded) {
        setReport(null);
        setMessage('Report tidak ditemukan.');
        return;
      }
      const synced = syncCrewDependentRows(loaded);
      setReport(synced);
      setMessage('');
    }
    void load();
  }, [id]);

  useEffect(() => {
    if (!report) return;
    const unsub = subscribeReport(id, (newData) => {
      if (busyRef.current) return;
      const synced = syncCrewDependentRows(newData);
      setReport(synced);
    });
    return unsub;
  }, [id, report?.id]);

  function getPdfCacheSig(r: ReportData) {
    return `${r.id}|${r.storeName}|${r.updatedAt}|${r.crews.length}|${r.documentationPhotos.length}|${r.layoutCounterPhotos.length}|${r.planogramPhotos.length}`;
  }

  async function ensurePdfBlob(r: ReportData, progressCap = 98): Promise<{ blob: Blob; fileName: string }> {
    const sig = getPdfCacheSig(r);
    if (cachedPdfRef.current && cachedPdfRef.current.sig === sig) {
      setProgressPercent(progressCap);
      setProgressText('Menggunakan PDF HD siap pakai...');
      return { blob: cachedPdfRef.current.blob, fileName: cachedPdfRef.current.fileName };
    }

    const baseName = `Regional Bestie NSO Report - ${r.storeName}`;
    const built = await exportReportToPdfBlob(baseName, ({ current, total, stage }) => {
      setProgressText(stage);
      if (total > 0) {
        const pct = Math.min(progressCap, Math.max(10, Math.round((current / total) * progressCap)));
        setProgressPercent(pct);
      }
    });
    cachedPdfRef.current = { sig, blob: built.blob, fileName: built.fileName };
    return built;
  }

  async function downloadPdf() {
    if (!report || busyRef.current) return;
    busyRef.current = true;
    setBusyMode('download');
    setExportError('');
    setProgressPercent(8);
    setProgressText('Menyiapkan halaman & foto HD...');
    triggerHaptic('light');
    try {
      const { blob, fileName } = await ensurePdfBlob(report, 98);
      setProgressPercent(100);
      triggerPdfBlobDownload(blob, fileName);
      notifyMonitoringSheetNsoExport(report);
      triggerHaptic('success');
      showToast('PDF laporan NSO HD berhasil didownload', 'success', 2800);
    } catch (err) {
      console.error('Export PDF NSO gagal:', err);
      const detail = err instanceof Error ? err.message : String(err || '');
      const errMsg = detail
        ? `Gagal membuat PDF: ${detail}`
        : 'Gagal membuat PDF. Coba ulangi beberapa saat lagi.';
      setExportError(errMsg);
      showToast(errMsg, 'error', 4200);
    } finally {
      busyRef.current = false;
      setBusyMode('');
      setProgressText('');
      setProgressPercent(0);
    }
  }

  async function sharePdf() {
    if (!report || busyRef.current) return;
    busyRef.current = true;
    setBusyMode('share');
    setExportError('');
    setProgressPercent(8);
    setProgressText('Menyiapkan PDF HD untuk dibagikan...');
    triggerHaptic('light');
    try {
      const { blob, fileName } = await ensurePdfBlob(report, 96);
      const pdfFile = new File([blob], fileName, { type: 'application/pdf' });
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };

      if (typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [pdfFile] })) {
        setProgressPercent(100);
        setProgressText('Membuka menu Bagikan...');
        try {
          await nav.share({
            files: [pdfFile],
            title: `Laporan NSO - FamilyMart ${report.storeName}`,
            text: `Berikut laporan NSO FamilyMart ${report.storeName} (${report.general.date || '-'}).`,
          });
          notifyMonitoringSheetNsoExport(report);
          triggerHaptic('success');
          showToast('PDF NSO berhasil dibagikan', 'success', 2500);
        } catch (shareErr) {
          if (shareErr instanceof Error && shareErr.name === 'AbortError') return;
          if (shareErr instanceof Error && shareErr.name === 'NotAllowedError') {
            // Mobile browsers expire user-gesture activation if PDF rendering took >5s;
            // fall back cleanly to download instead of showing a red failure banner.
            triggerPdfBlobDownload(blob, fileName);
            notifyMonitoringSheetNsoExport(report);
            triggerHaptic('success');
            showToast('PDF sudah siap & diunduh (tap Bagikan sekali lagi untuk share instan).', 'info', 4200);
            return;
          }
          throw shareErr;
        }
      } else {
        // Clean desktop fallback: download file immediately so user can drop into WhatsApp Web
        triggerPdfBlobDownload(blob, fileName);
        notifyMonitoringSheetNsoExport(report);
        showToast('Share file langsung tersedia di HP — PDF didownload agar siap dikirim.', 'info', 3800);
      }
    } catch (err) {
      // User cancelling native Share Sheet is not an error
      if (err instanceof Error && err.name === 'AbortError') return;
      console.error('Share PDF NSO gagal:', err);
      const detail = err instanceof Error ? err.message : String(err || '');
      const errMsg = detail ? `Gagal membagikan PDF: ${detail}` : 'Gagal membagikan PDF.';
      setExportError(errMsg);
      showToast(errMsg, 'error', 4000);
    } finally {
      busyRef.current = false;
      setBusyMode('');
      setProgressText('');
      setProgressPercent(0);
    }
  }

  async function savePdfToDrive() {
    if (!report || busyRef.current) return;
    busyRef.current = true;
    setBusyMode('drive');
    setExportError('');
    setProgressPercent(6);
    setProgressText('Merender PDF HD untuk arsip Google Drive...');
    triggerHaptic('light');
    try {
      const { blob, fileName } = await ensurePdfBlob(report, 75);
      setProgressPercent(82);
      setProgressText('Mengunggah PDF NSO ke Google Drive...');
      const uploaded = await uploadNsoPdfToDrive(blob, fileName, report.id, {
        maxRetries: 2,
        onRetry: (attempt, max) =>
          setProgressText(`Sinyal lambat, mencoba ulang upload Drive (${attempt}/${max})...`),
      });
      setProgressPercent(100);
      setSavedDriveUrl(uploaded.driveUrl);
      notifyMonitoringSheetNsoExport(report, uploaded.driveUrl);
      triggerHaptic('success');
      showToast('PDF NSO berhasil disimpan ke Google Drive!', 'success', 3200);
    } catch (err) {
      console.error('Simpan PDF NSO ke Drive gagal:', err);
      const detail = err instanceof Error ? err.message : String(err || '');
      const errMsg = detail || 'Gagal menyimpan PDF NSO ke Google Drive.';
      setExportError(errMsg);
      showToast(errMsg, 'error', 4500);
    } finally {
      busyRef.current = false;
      setBusyMode('');
      setProgressText('');
      setProgressPercent(0);
    }
  }

  if (!report) {
    return (
      <main className="nso-aud-shell">
        <section className="nso-aud-card">
          <div className="nso-aud-stripe" aria-hidden="true" />
          <div className="nso-aud-body" style={{ textAlign: 'center', padding: '28px 18px' }}>
            {message.includes('Memuat') ? (
              <Loader2 size={24} className="ct-spin" style={{ margin: '0 auto', color: '#00a651' }} />
            ) : null}
            <p className="nso-aud-sub">{message}</p>
            <Link
              className="nso-v3-icon-btn"
              style={{ margin: '6px auto 0' }}
              href="/facilitator"
            >
              <ArrowLeft size={14} />
              <span>Kembali ke Beranda NSO</span>
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const isBusy = Boolean(busyMode);

  return (
    <main>
      {showCoffeePopup ? <CoffeePopup onClose={closeCoffeePopup} /> : null}

      <header className="nso-rpt-topbar no-print">
        <div className="nso-rpt-topbar-inner">
          <div className="nso-rpt-left">
            <Link
              className="nso-v3-icon-btn square"
              href={isFromForm ? `/facilitator/${report.id}` : '/facilitator'}
              title={isFromForm ? 'Kembali ke Form' : 'Beranda NSO'}
              aria-label={isFromForm ? 'Kembali ke Form' : 'Kembali ke Beranda NSO'}
            >
              <ArrowLeft size={16} />
            </Link>
            <div className="nso-rpt-title-wrap">
              <span className="nso-rpt-eyebrow">Preview Laporan NSO</span>
              <h1 className="nso-rpt-title">{report.storeName}</h1>
            </div>
          </div>

          <div className="nso-rpt-actions">
            {isFromForm ? (
              <Link
                className="nso-v3-icon-btn square"
                href={`/facilitator/${report.id}`}
                title="Edit Data Form"
                aria-label="Edit Data Form"
              >
                <Pencil size={14} />
              </Link>
            ) : null}
            <button
              type="button"
              className="nso-v3-icon-btn blue compact"
              disabled={isBusy}
              onClick={sharePdf}
              title="Bagikan PDF langsung (WhatsApp / Share)"
              aria-label="Bagikan PDF langsung"
            >
              {busyMode === 'share' ? <Loader2 size={14} className="ct-spin" /> : <Share2 size={14} />}
              <span className="nso-rpt-btn-label">Share</span>
            </button>
            <button
              type="button"
              className="nso-v3-icon-btn compact"
              disabled={isBusy}
              onClick={savePdfToDrive}
              title="Arsipkan PDF NSO ke Google Drive"
              aria-label="Simpan PDF ke Google Drive"
            >
              {busyMode === 'drive' ? <Loader2 size={14} className="ct-spin" /> : <CloudUpload size={14} />}
              <span className="nso-rpt-btn-label">Drive</span>
            </button>
            <button
              type="button"
              className="nso-v3-icon-btn primary compact"
              disabled={isBusy}
              onClick={downloadPdf}
              title="Download file PDF HD"
            >
              {busyMode === 'download' ? <Loader2 size={14} className="ct-spin" /> : <Download size={14} />}
              <span>{busyMode === 'download' ? `${progressPercent}%` : 'PDF'}</span>
            </button>
          </div>
        </div>

        {isBusy ? (
          <div className="nso-rpt-progress-bar-wrap" role="status" aria-live="polite">
            <div className="nso-rpt-progress-meta">
              <span>{progressText || 'Menyiapkan PDF HD...'}</span>
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>{progressPercent}%</span>
            </div>
            <div className="nso-rpt-progress-track">
              <div
                className="nso-rpt-progress-fill"
                style={{ width: `${Math.max(6, progressPercent)}%` }}
              />
            </div>
          </div>
        ) : null}

        {savedDriveUrl && !isBusy ? (
          <div className="nso-rpt-drive-ok" role="status">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={15} />
              <span>PDF NSO tersimpan di Google Drive</span>
            </span>
            <a
              href={savedDriveUrl}
              target="_blank"
              rel="noreferrer"
              className="nso-rpt-drive-link"
            >
              <ExternalLink size={12} />
              <span>Buka Drive</span>
            </a>
          </div>
        ) : null}

        {exportError ? (
          <div className="nso-rpt-error" role="alert">
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            <span>{exportError}</span>
          </div>
        ) : null}
      </header>

      <ReportPreview report={report} variant="corporate" />
    </main>
  );
}
