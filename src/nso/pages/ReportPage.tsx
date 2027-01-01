'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, Download, Loader2, Pencil } from 'lucide-react';
import { NsoLink as Link, useParams, useSearchParams } from '@nso/routerShim';
import { CoffeePopup } from '@nso/components/CoffeePopup';
import { ReportPreview } from '@nso/components/ReportPreview';
import { getReport } from '@nso/lib/localStore';
import { loadRemoteReport, subscribeReport } from '@nso/lib/remoteStore';
import { ReportData } from '@nso/lib/types';
import { exportReportToPdf } from '@nso/lib/pdfExport';
import { syncCrewDependentRows } from '@nso/lib/reportDefaults';
import { notifyMonitoringSheetNsoExport } from '../../services/monitoringSheetSyncService';
import { showToast } from '../../components/common/ToastHost';
import { triggerHaptic } from '../../utils/haptics';

const COFFEE_SEEN_KEY = 'nso_coffee_popup_seen_v1';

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
  const [downloading, setDownloading] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);
  const [exportError, setExportError] = useState('');
  const downloadingRef = useRef(false);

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
      const loaded = remote ?? local;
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
      if (downloadingRef.current) return;
      const synced = syncCrewDependentRows(newData);
      setReport(synced);
    });
    return unsub;
  }, [id, report?.id]);

  async function downloadPdf() {
    if (!report || downloadingRef.current) return;
    downloadingRef.current = true;
    setDownloading(true);
    setExportError('');
    setProgressPercent(8);
    setProgressText('Menyiapkan halaman & foto HD...');
    triggerHaptic('light');
    try {
      await exportReportToPdf(
        `Regional Bestie NSO Report - ${report.storeName}`,
        ({ current, total, stage }) => {
          setProgressText(stage);
          if (total > 0) {
            const pct = Math.min(99, Math.max(10, Math.round((current / total) * 100)));
            setProgressPercent(pct);
          }
        }
      );
      setProgressPercent(100);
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
      downloadingRef.current = false;
      setDownloading(false);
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
                className="nso-v3-icon-btn compact"
                href={`/facilitator/${report.id}`}
                title="Edit Data"
              >
                <Pencil size={13} />
                <span>Edit</span>
              </Link>
            ) : null}
            <button
              type="button"
              className="nso-v3-icon-btn primary compact"
              disabled={downloading}
              onClick={downloadPdf}
            >
              {downloading ? <Loader2 size={14} className="ct-spin" /> : <Download size={14} />}
              <span>{downloading ? `${progressPercent}%` : 'Download PDF'}</span>
            </button>
          </div>
        </div>

        {downloading ? (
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
