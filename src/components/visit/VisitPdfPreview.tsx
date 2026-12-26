import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileText,
  RotateCcw,
  Download,
  CloudUpload,
  ChevronLeft,
  Printer,
  CheckCircle2,
  Clock,
  ExternalLink,
  Store,
  Calendar,
  X,
  FileSpreadsheet,
  Images,
  Check,
  Eye,
  Maximize2,
  Loader2,
  Mail,
  Send,
  Paperclip,
  AlertTriangle
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { VisitReportData } from '../../types/visitReport';
import {
  generatePdfDoc,
  downloadReportPdf,
  getPdfFileName,
  formatIndonesianDate,
  formatDateDdMmYyyy,
  syncReportToGoogleDrive,
  resolveDirectCaSpreadsheetUrl,
  GDriveSyncResult,
  FMCU_REPORT_GDRIVE_FOLDER_URL,
  FMCU_REPORT_GDRIVE_FOLDER_ID
} from '../../services/pdfGeneratorService';
import {
  downloadCAAssignmentExcel,
  getCaAssignmentFileName
} from '../../services/caAssignmentExcelService';
import {
  VisitEmailSendResult,
  getLastSentEmailForReport
} from '../../services/visitEmailService';
import { VisitEmailComposerModal } from './VisitEmailComposerModal';
import {
  syncMobileStatusBarTheme,
  APP_THEME_COLOR_LIGHT,
  APP_THEME_COLOR_DARK
} from '../../utils/themeUtils';

const PDFJS_LOCAL_SCRIPT_URL = '/assets/pdf.min.js';
const PDFJS_LOCAL_WORKER_URL = '/assets/pdf.worker.min.js';
const PDFJS_CDN_SCRIPT_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
const PDFJS_CDN_WORKER_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

let pdfJsLoadPromise: Promise<any> | null = null;
let pdfWorkerPrewarmed = false;

const loadScriptWithTimeout = (src: string, timeoutMs: number): Promise<void> =>
  new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-fmcu-pdfjs="${src}"]`) as HTMLScriptElement | null;
    if (existing && (window as any).pdfjsLib) {
      resolve();
      return;
    }
    let settled = false;
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.setAttribute('data-fmcu-pdfjs', src);

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      script.onload = null;
      script.onerror = null;
      reject(new Error(`Timeout memuat ${src}`));
    }, timeoutMs);

    script.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };
    script.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      try {
        script.remove();
      } catch {}
      reject(new Error(`Gagal memuat ${src}`));
    };
    document.head.appendChild(script);
  });

/**
 * Singleton non-blocking preloader for PDF.js + its 1.1 MB worker.
 * Called during browser idle time in VisitReportForm AND in parallel with generatePdfDoc
 * so PDF preview opens almost instantaneously without blocking initial app load.
 */
export const preloadPdfJsEngine = (): Promise<any> => {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }

  // Warm the 1.09 MB worker into HTTP & Service Worker cache concurrently with pdf.min.js
  if (!pdfWorkerPrewarmed) {
    pdfWorkerPrewarmed = true;
    fetch(PDFJS_LOCAL_WORKER_URL, { cache: 'force-cache' }).catch(() => {});
  }

  if ((window as any).pdfjsLib) {
    const lib = (window as any).pdfjsLib;
    try {
      if (lib.GlobalWorkerOptions && !lib.GlobalWorkerOptions.workerSrc) {
        lib.GlobalWorkerOptions.workerSrc = PDFJS_LOCAL_WORKER_URL;
      }
    } catch {}
    return Promise.resolve(lib);
  }

  if (pdfJsLoadPromise) return pdfJsLoadPromise;

  pdfJsLoadPromise = (async () => {
    try {
      await loadScriptWithTimeout(PDFJS_LOCAL_SCRIPT_URL, 6_000);
      const lib = (window as any).pdfjsLib || (globalThis as any).pdfjsLib;
      if (lib) {
        // NOTE: In ES strict mode, lib.GlobalWorkerOptions is a read-only getter on the webpack UMD exports object!
        // NEVER assign `lib.GlobalWorkerOptions = ...` (throws TypeError). Only set `.workerSrc` on the existing object!
        if (lib.GlobalWorkerOptions) {
          lib.GlobalWorkerOptions.workerSrc = PDFJS_LOCAL_WORKER_URL;
        }
        return lib;
      }
    } catch (err) {
      console.warn('Local PDF.js load failed, trying CDN:', err);
    }

    try {
      await loadScriptWithTimeout(PDFJS_CDN_SCRIPT_URL, 6_000);
      const lib = (window as any).pdfjsLib || (globalThis as any).pdfjsLib;
      if (lib) {
        if (lib.GlobalWorkerOptions) {
          lib.GlobalWorkerOptions.workerSrc = PDFJS_CDN_WORKER_URL;
        }
        return lib;
      }
    } catch (err) {
      console.warn('CDN PDF.js load failed:', err);
    }

    pdfJsLoadPromise = null;
    throw new Error('Gagal memuat pustaka PDF.js');
  })();

  return pdfJsLoadPromise;
};

interface VisitPdfPreviewProps {
  data: VisitReportData;
  currentUserName?: string;
  onBack: () => void;
  onSyncGdrive?: (syncRes?: GDriveSyncResult) => Promise<void> | void;
  onEmailSent?: (result: VisitEmailSendResult) => void;
}

const PdfCanvasPage: React.FC<{
  pdfDoc: any;
  pageNum: number;
  totalPages: number;
  scale: number;
}> = ({ pdfDoc, pageNum, totalPages, scale }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isRendered, setIsRendered] = useState(false);
  // Pages 1 and 2 start rasterizing immediately; subsequent pages load when scrolling near them
  const [isVisible, setIsVisible] = useState(pageNum <= 2);
  const renderTaskRef = useRef<any>(null);

  useEffect(() => {
    if (pageNum <= 2) return;
    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.disconnect();
          }
        });
      },
      { rootMargin: '800px 0px 800px 0px' }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => observer.disconnect();
  }, [pageNum]);

  useEffect(() => {
    if (!isVisible || !pdfDoc) return;
    let isCancelled = false;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNum);
        if (isCancelled) return;

        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;

        canvas.width = viewport.width;
        canvas.height = viewport.height;

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;

        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {}
        }

        const renderTask = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = renderTask;

        await renderTask.promise;
        if (!isCancelled) {
          setIsRendered(true);
        }
      } catch (err: any) {
        if (err?.name !== 'RenderingCancelledException') {
          console.warn(`Render error on page ${pageNum}:`, err);
        }
      }
    };

    renderPage();

    return () => {
      isCancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {}
      }
    };
  }, [pdfDoc, pageNum, scale, isVisible]);

  return (
    <div
      ref={containerRef}
      className="bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden p-2.5 sm:p-4 transition hover:shadow-lg print:shadow-none print:border-none print:rounded-none print:p-0 print:m-0 print:h-screen print:page-break-after-always"
    >
      {/* Header card */}
      <div className="flex items-center justify-between text-xs font-bold text-slate-500 pb-2 mb-2 border-b border-slate-100 print:hidden">
        <span className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-teal-500" />
          <span>
            Halaman {pageNum} dari {totalPages}
          </span>
        </span>
        <span className="text-[10px] sm:text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
          Dokumen PDF Asli (16:9 Landscape)
        </span>
      </div>

      {/* Direct Canvas Hardware-Accelerated Viewport */}
      <div className="w-full bg-slate-50 rounded-xl overflow-hidden border border-slate-100 shadow-inner flex items-center justify-center relative min-h-[160px] sm:min-h-[240px] aspect-[16/9]">
        {!isRendered && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-50/90 text-slate-400 z-10">
            <div className="w-6 h-6 rounded-full border-2 border-teal-600 border-t-transparent animate-spin" />
            <span className="text-[11px] font-bold text-slate-500">Menampilkan Hal {pageNum}...</span>
          </div>
        )}
        <canvas
          ref={canvasRef}
          className={`w-full h-auto object-contain select-none pointer-events-none transition-opacity duration-200 ${
            isRendered ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>
    </div>
  );
};

export const VisitPdfPreview: React.FC<VisitPdfPreviewProps> = ({
  data,
  currentUserName,
  onBack,
  onSyncGdrive,
  onEmailSent
}) => {
  // Synchronize mobile status bar theme: dark while in PDF preview, light when exiting
  useEffect(() => {
    syncMobileStatusBarTheme(APP_THEME_COLOR_DARK, true);
    return () => {
      syncMobileStatusBarTheme(APP_THEME_COLOR_LIGHT, false);
    };
  }, []);

  const handleBackToForm = () => {
    syncMobileStatusBarTheme(APP_THEME_COLOR_LIGHT, false);
    onBack();
  };

  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isGeneratingExcel, setIsGeneratingExcel] = useState(false);
  const [isSyncingGdrive, setIsSyncingGdrive] = useState(false);
  const [syncProgress, setSyncProgress] = useState(0);
  const [syncStatusStep, setSyncStatusStep] = useState<1 | 2 | 3 | 4>(1);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [syncResult, setSyncResult] = useState<GDriveSyncResult | null>(null);
  const [isReportSaved, setIsReportSaved] = useState<boolean>(() => {
    return Boolean(
      data.status === 'SUBMITTED' ||
        (data.pdfUrl && String(data.pdfUrl).startsWith('http'))
    );
  });
  // Top Banner: Unduh PDF & CA Assignment otomatis muncul HANYA disaat user tutup modal loading save
  const [hasClosedSaveModalAfterSync, setHasClosedSaveModalAfterSync] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);

  // Real PDF Rendering State (Instant Direct Canvas)
  const [isLoadingPdf, setIsLoadingPdf] = useState<boolean>(true);
  const [loadingProgressText, setLoadingProgressText] = useState<string>('Menyusun Dokumen PDF Asli...');
  const [pdfDocInstance, setPdfDocInstance] = useState<any>(null);
  const [totalPagesCount, setTotalPagesCount] = useState<number>(0);
  const [pdfScale, setPdfScale] = useState<number>(1.25);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [cachedPdfBlob, setCachedPdfBlob] = useState<Blob | null>(null);
  const [showEmailModal, setShowEmailModal] = useState<boolean>(false);
  const [emailSentInfo, setEmailSentInfo] = useState<{ to: string[]; trialMode: boolean; sentAtIso: string } | null>(() => {
    const prev = getLastSentEmailForReport(data);
    return prev ? { to: prev.to, trialMode: prev.trialMode, sentAtIso: prev.sentAtIso } : null;
  });
  const [useIframeFallback, setUseIframeFallback] = useState<boolean>(false);
  const [refreshKey, setRefreshKey] = useState<number>(0);
  const renderGenerationRef = useRef<number>(0);
  const pdfBlobUrlRef = useRef<string | null>(null);
  const pdfDocInstanceRef = useRef<any>(null);

  // Derived immutable data with direct CA Spreadsheet URL + latest GDrive sync URLs (eliminates prop mutation & double render on mount!)
  const effectiveData = useMemo<VisitReportData>(() => {
    let nextSpreadsheetUrl = syncResult?.caSpreadsheetUrl || data.spreadsheetUrl || '';
    const directUrl = resolveDirectCaSpreadsheetUrl({ ...data, spreadsheetUrl: nextSpreadsheetUrl });
    const isDirectSpreadsheet =
      directUrl.includes('docs.google.com/spreadsheets') ||
      directUrl.includes('drive.google.com/file');
    if (
      isDirectSpreadsheet &&
      (!nextSpreadsheetUrl ||
        nextSpreadsheetUrl.includes('15Nb6vesuhbx5yZCqHekV8Fo5e9kyB0i8') ||
        nextSpreadsheetUrl.includes('tinyurl.com'))
    ) {
      nextSpreadsheetUrl = directUrl;
    }
    return {
      ...data,
      spreadsheetUrl: nextSpreadsheetUrl,
      pdfUrl: syncResult?.pdfUrl || data.pdfUrl,
      qscPdfUrl: syncResult?.qscPdfUrl || data.qscPdfUrl,
    };
  }, [data, syncResult]);

  // Revoke PDF Blob URL & destroy PDF.js document on unmount to prevent mobile memory leaks
  useEffect(() => {
    return () => {
      if (pdfBlobUrlRef.current) {
        try {
          URL.revokeObjectURL(pdfBlobUrlRef.current);
        } catch {}
        pdfBlobUrlRef.current = null;
      }
      if (pdfDocInstanceRef.current) {
        try {
          pdfDocInstanceRef.current.destroy?.();
        } catch {}
        pdfDocInstanceRef.current = null;
      }
    };
  }, []);

  // Stable Content Signature so background GPS/attendance ticks in parent form DO NOT reload the PDF preview
  const dataSignature = useMemo(() => {
    return [
      effectiveData.id || '',
      effectiveData.storeCode || '',
      effectiveData.storeName || '',
      effectiveData.visitDate || '',
      effectiveData.visitorName || '',
      effectiveData.storeHead || '',
      effectiveData.areaManager || '',
      effectiveData.regionalManager || '',
      effectiveData.crews?.length || 0,
      effectiveData.observations?.length || 0,
      (effectiveData.observations || []).map((o) => `${o.type || 'QSC'}:${(o.auditFinding || '').length}`).join(','),
      effectiveData.evidencePhotos?.length || 0,
      (effectiveData.evidencePhotos || [])
        .map((p) => `${p.id}:${p.photoUrl && p.photoUrl !== '__IDB__' ? p.photoUrl.length : 0}:${(p.caption || '').length}`)
        .join(','),
      effectiveData.caPhotos?.length || 0,
      (effectiveData.caPhotos || [])
        .map((p) => `${p.id}:${p.photoUrl && p.photoUrl !== '__IDB__' ? p.photoUrl.length : 0}:${(p.caption || '').length}`)
        .join(','),
      effectiveData.qscSheetPhoto ? 1 : 0,
      effectiveData.qscSheetTop ? 1 : 0,
      effectiveData.qscSheetBottom ? 1 : 0,
      effectiveData.spreadsheetUrl || '',
      effectiveData.assignmentNotes || '',
    ].join('::');
  }, [effectiveData]);

  // Zoom & Flexible Pan Geser Kanan-Kiri
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef<number>(1);
  const isPinchingRef = useRef<boolean>(false);
  const isDraggingRef = useRef<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastTapRef = useRef<number>(0);
  const animFrameRef = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    // 1. Double tap to toggle zoom (100% <-> 175%)
    if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        if (zoomScale > 1.1) {
          setZoomScale(1);
          setPanOffset({ x: 0, y: 0 });
        } else {
          setZoomScale(1.75);
        }
        lastTapRef.current = 0;
        isDraggingRef.current = false;
        return;
      }
      lastTapRef.current = now;

      // Start drag tracking for 1-finger horizontal/vertical panning
      const touch = e.touches[0];
      dragStartRef.current = { x: touch.clientX, y: touch.clientY };
      panStartRef.current = { ...panOffset };
      isDraggingRef.current = true;
    }

    // 2. Pinch start with 2 fingers
    if (e.touches.length === 2) {
      isPinchingRef.current = true;
      isDraggingRef.current = false;
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      pinchStartDistRef.current = dist;
      pinchStartScaleRef.current = zoomScale;
      panStartRef.current = { ...panOffset };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartDistRef.current !== null) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const ratio = dist / pinchStartDistRef.current;
      const targetScale = Math.min(3.0, Math.max(0.65, pinchStartScaleRef.current * ratio));

      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = requestAnimationFrame(() => {
        const roundedScale = Number(targetScale.toFixed(2));
        setZoomScale(roundedScale);
        if (roundedScale <= 1.05) {
          setPanOffset({ x: 0, y: 0 });
        }
      });
    } else if (e.touches.length === 1 && isDraggingRef.current && zoomScale > 1.05) {
      const touch = e.touches[0];
      const dx = touch.clientX - dragStartRef.current.x;
      const dy = touch.clientY - dragStartRef.current.y;

      const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 500;
      const maxPanX = Math.max(120, ((viewportWidth * (zoomScale - 1)) / 1.5) + 140);
      const nextX = Math.min(maxPanX, Math.max(-maxPanX, panStartRef.current.x + dx));

      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = requestAnimationFrame(() => {
        setPanOffset((prev) => ({
          ...prev,
          x: nextX,
          y: Math.min(160, Math.max(-160, panStartRef.current.y + dy * 0.35)),
        }));
      });
    }
  };

  const handleTouchEnd = () => {
    isPinchingRef.current = false;
    isDraggingRef.current = false;
    pinchStartDistRef.current = null;
    if (zoomScale <= 1.05) {
      setPanOffset({ x: 0, y: 0 });
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoomScale > 1.05 && e.button === 0) {
      isDraggingRef.current = true;
      dragStartRef.current = { x: e.clientX, y: e.clientY };
      panStartRef.current = { ...panOffset };
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDraggingRef.current && zoomScale > 1.05) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 800;
      const maxPanX = Math.max(150, ((viewportWidth * (zoomScale - 1)) / 1.5) + 180);
      const nextX = Math.min(maxPanX, Math.max(-maxPanX, panStartRef.current.x + dx));
      setPanOffset({
        x: nextX,
        y: Math.min(220, Math.max(-220, panStartRef.current.y + dy * 0.4)),
      });
    }
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      setZoomScale((prev) => {
        const next = Math.min(3.0, Math.max(0.65, Number((prev + delta).toFixed(2))));
        if (next <= 1.05) setPanOffset({ x: 0, y: 0 });
        return next;
      });
    }
  };

  const pdfFileName = useMemo(() => {
    return getPdfFileName(data);
  }, [data]);

  const showToast = (text: string, type: 'success' | 'info' | 'error' = 'info') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  // Helper to open PDF.js document with strict timeout so worker stalls NEVER hang the screen
  const openPdfDocumentWithTimeout = async (
    pdfjs: any,
    rawBytes: ArrayBuffer,
    timeoutMs: number,
    disableWorker = false
  ): Promise<any> => {
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(rawBytes.slice(0)),
      disableWorker,
      disableRange: true,
      disableStream: true,
      disableAutoFetch: true,
    });

    let timer: number | null = null;
    try {
      return await Promise.race([
        loadingTask.promise,
        new Promise((_, reject) => {
          timer = window.setTimeout(() => {
            try {
              loadingTask.destroy?.();
            } catch {}
            reject(new Error(`PDF.js open timeout (${timeoutMs}ms, worker=${!disableWorker})`));
          }, timeoutMs);
        }),
      ]);
    } finally {
      if (timer !== null) window.clearTimeout(timer);
    }
  };

  // Generate and render ALL pages of the REAL PDF (parallel PDF.js engine load + strict timeout fallback)
  useEffect(() => {
    const currentGen = ++renderGenerationRef.current;
    let isCancelled = false;

    const renderRealPdf = async () => {
      // Immediately clear stale PDF blob so Email Composer NEVER attaches an outdated pre-Drive PDF
      setCachedPdfBlob(null);
      setIsLoadingPdf(true);
      setLoadingProgressText('Menyusun lembar dokumen PDF asli...');

      // Kick off PDF.js + worker preloading IMMEDIATELY in parallel with generatePdfDoc!
      const pdfJsPromise = preloadPdfJsEngine().catch(() => null);

      try {
        // 1. Generate jsPDF document from latest effectiveData (includes resolved CA Spreadsheet URL)
        const doc = await generatePdfDoc(effectiveData, {
          onProgress: (statusText) => {
            if (!isCancelled && renderGenerationRef.current === currentGen) {
              setLoadingProgressText(statusText);
            }
          },
        });
        if (isCancelled || renderGenerationRef.current !== currentGen) return;

        // 2. Output ArrayBuffer once (instant blob creation, avoiding double serialization)
        const arrayBuffer = doc.output('arraybuffer');
        const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
        setCachedPdfBlob(blob);
        const bUrl = URL.createObjectURL(blob);
        if (pdfBlobUrlRef.current && pdfBlobUrlRef.current !== bUrl) {
          try {
            URL.revokeObjectURL(pdfBlobUrlRef.current);
          } catch {}
        }
        pdfBlobUrlRef.current = bUrl;
        setPdfBlobUrl(bUrl);

        // 3. Open PDF.js canvas viewer (already preloaded in parallel above!) with strict timeout fallback
        setLoadingProgressText('Membuka pratinjau halaman PDF...');
        const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
        try {
          const pdfjs = await pdfJsPromise;
          if (!pdfjs) throw new Error('PDF.js tidak tersedia');
          if (isCancelled || renderGenerationRef.current !== currentGen) return;

          let loadedPdf: any;
          try {
            loadedPdf = await openPdfDocumentWithTimeout(pdfjs, arrayBuffer, 6_000, false);
          } catch (workerErr) {
            if (isCancelled || renderGenerationRef.current !== currentGen) return;
            if (isMobile) {
              // On mobile (where native iframe PDF viewer is limited), try fast main-thread parse once
              console.warn('PDF.js worker slow/blocked on mobile, retrying without worker:', workerErr);
              loadedPdf = await openPdfDocumentWithTimeout(pdfjs, arrayBuffer, 5_000, true);
            } else {
              // On desktop, immediately use native browser PDF viewer (<100ms) instead of making user wait
              throw workerErr;
            }
          }

          if (isCancelled || renderGenerationRef.current !== currentGen) {
            try {
              loadedPdf?.destroy?.();
            } catch {}
            return;
          }

          if (pdfDocInstanceRef.current && pdfDocInstanceRef.current !== loadedPdf) {
            try {
              pdfDocInstanceRef.current.destroy?.();
            } catch {}
          }
          pdfDocInstanceRef.current = loadedPdf;

          const count = loadedPdf.numPages;
          setPdfDocInstance(loadedPdf);
          setTotalPagesCount(count);
          setPdfScale(isMobile ? 1.05 : 1.3);

          // INSTANT DISPLAY: Langsung matikan loading spinner, halaman langsung tampil!
          setIsLoadingPdf(false);
          setUseIframeFallback(false);
        } catch (pdfJsErr) {
          console.warn('PDF.js rendering fallback to native iframe viewer:', pdfJsErr);
          if (!isCancelled && renderGenerationRef.current === currentGen) {
            setUseIframeFallback(true);
            setIsLoadingPdf(false);
          }
        }
      } catch (err) {
        console.error('Error generating PDF document:', err);
        showToast('Gagal merender dokumen PDF. Silakan coba muat ulang.', 'error');
        setUseIframeFallback(true);
      } finally {
        if (!isCancelled && renderGenerationRef.current === currentGen) {
          setIsLoadingPdf(false);
        }
      }
    };

    renderRealPdf();

    return () => {
      isCancelled = true;
    };
  }, [dataSignature, refreshKey]);

  const handleRefresh = () => {
    setRefreshKey((prev) => prev + 1);
    showToast('Memuat ulang dokumen PDF asli...', 'info');
  };

  const handleDownloadPdf = async () => {
    try {
      setIsGeneratingPdf(true);
      // Fast path: reuse already-generated PDF blob for 0ms instant download
      if (cachedPdfBlob && cachedPdfBlob.size > 0) {
        const dlUrl = URL.createObjectURL(cachedPdfBlob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = pdfFileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => {
          try {
            URL.revokeObjectURL(dlUrl);
          } catch {}
        }, 3000);
        showToast(`PDF ${pdfFileName} berhasil diunduh!`, 'success');
        return;
      }
      showToast(`Menyusun dan mengunduh ${pdfFileName}...`, 'info');
      await downloadReportPdf(effectiveData);
      showToast(`PDF ${pdfFileName} berhasil diunduh!`, 'success');
    } catch (err) {
      console.error('Download PDF error:', err);
      showToast('Gagal mengunduh berkas PDF. Silakan coba lagi.', 'error');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleDownloadCaExcel = async () => {
    try {
      setIsGeneratingExcel(true);
      const fileName = getCaAssignmentFileName(effectiveData);
      showToast(`Menyiapkan dan mengunduh berkas ${fileName}...`, 'info');
      await downloadCAAssignmentExcel(effectiveData);
      showToast(`Berkas CA Assignment Excel (${fileName}) berhasil diunduh!`, 'success');
    } catch (err: any) {
      console.error('Download CA Assignment error:', err);
      showToast(err?.message || 'Gagal mengunduh berkas CA Assignment Excel.', 'error');
    } finally {
      setIsGeneratingExcel(false);
    }
  };

  const triggerCelebrationConfetti = () => {
    try {
      // Direct high-z-index explosion on top of the modal (z-[999999])
      confetti({
        zIndex: 9999999,
        particleCount: 130,
        spread: 85,
        origin: { y: 0.5 },
      });

      // Left & right celebration cannons
      setTimeout(() => {
        try {
          confetti({
            zIndex: 9999999,
            particleCount: 75,
            angle: 60,
            spread: 60,
            origin: { x: 0.15, y: 0.55 },
          });
          confetti({
            zIndex: 9999999,
            particleCount: 75,
            angle: 120,
            spread: 60,
            origin: { x: 0.85, y: 0.55 },
          });
        } catch {}
      }, 250);
    } catch (e) {
      console.warn('Confetti error:', e);
    }
  };

  const handleCloseSyncModal = () => {
    setShowSyncModal(false);
    // User menutup modal loading save -> aktifkan tombol download PDF & CA Assignment di top banner hanya jika sukses tersimpan!
    if (isReportSaved && !syncError) {
      setHasClosedSaveModalAfterSync(true);
    }
  };

  const handleOpenGdriveSync = async () => {
    setShowSyncModal(true);
    setIsSyncingGdrive(true);
    setSyncError(null);
    setSyncProgress(15);
    setSyncStatusStep(1);

    // Animasi Loading Dinamis & Kontinu: Berjalan halus dan terus bergerak (tidak pernah stuck di 95%)
    let simulatedPct = 15;
    const ticker = setInterval(() => {
      if (simulatedPct < 35) {
        simulatedPct += Math.floor(Math.random() * 4) + 3; // +3 to +6%
      } else if (simulatedPct < 65) {
        simulatedPct += Math.floor(Math.random() * 3) + 2; // +2 to +4%
      } else if (simulatedPct < 85) {
        simulatedPct += Math.floor(Math.random() * 2) + 1; // +1 to +2%
      } else if (simulatedPct < 94) {
        simulatedPct += 0.6; // +0.6%
      } else if (simulatedPct < 98.8) {
        // Tetap bergerak stabil mendekati 99% selagi menunggu respon GAS di background agar tidak terkesan stuck
        simulatedPct += 0.16;
      }
      const rounded = Math.min(99, Math.round(simulatedPct));
      setSyncProgress(rounded);

      if (rounded >= 88) setSyncStatusStep(4);
      else if (rounded >= 65) setSyncStatusStep(3);
      else if (rounded >= 35) setSyncStatusStep(2);
      else setSyncStatusStep(1);
    }, 250);

    try {
      const result = await syncReportToGoogleDrive({ ...effectiveData });

      clearInterval(ticker);
      setCachedPdfBlob(null); // Invalidate pre-sync PDF so Email Composer generates fresh PDF containing the new CA Spreadsheet link
      setSyncError(null);
      setSyncProgress(100);
      setSyncStatusStep(4);
      setSyncResult(result);
      setRefreshKey((prev) => prev + 1);
      setIsSyncingGdrive(false);
      setIsReportSaved(true);
      showToast('Laporan sukses tersimpan dan disinkronkan ke Google Drive Toko!', 'success');
      triggerCelebrationConfetti();
      if (onSyncGdrive) {
        try {
          onSyncGdrive(result);
        } catch (e) {
          console.warn('onSyncGdrive callback error:', e);
        }
      }
    } catch (err: any) {
      clearInterval(ticker);
      const errMsg =
        err?.message ||
        'Gagal mengunggah laporan ke Google Drive. Periksa koneksi internet Anda lalu klik Coba Lagi.';
      console.error('Google Drive sync failed:', err);
      setSyncProgress(0);
      setSyncStatusStep(1);
      setSyncError(errMsg);
      setIsSyncingGdrive(false);
      showToast(`Gagal simpan ke Drive: ${errMsg}`, 'error');
    }
  };

  const handlePrint = () => {
    if (pdfBlobUrl) {
      const printWin = window.open(pdfBlobUrl, '_blank');
      if (printWin) {
        let printed = false;
        const doPrint = () => {
          if (printed) return;
          printed = true;
          try {
            printWin.focus();
            printWin.print();
          } catch {}
        };
        try {
          printWin.addEventListener('load', doPrint, { once: true });
        } catch {}
        setTimeout(doPrint, 1200);
        return;
      }
    }
    window.print();
  };

  return (
    <div
      className="flex-1 w-full h-full overflow-y-auto overflow-x-hidden bg-slate-950 text-slate-800 print:bg-white print:text-black py-3 sm:py-6 px-2.5 sm:px-6 relative select-none scroll-smooth"
      style={{ WebkitOverflowScrolling: 'touch' }}
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-[100] max-w-md animate-in fade-in slide-in-from-top-4 duration-200">
          <div
            className={`px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold flex items-center gap-2.5 ${
              toastMessage.type === 'success'
                ? 'bg-emerald-600 text-white border-emerald-500'
                : toastMessage.type === 'error'
                ? 'bg-rose-600 text-white border-rose-500'
                : 'bg-slate-900 text-white border-slate-700'
            }`}
          >
            {toastMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-200" />
            ) : (
              <Clock className="w-4 h-4 shrink-0 text-teal-200" />
            )}
            <span>{toastMessage.text}</span>
          </div>
        </div>
      )}

      <div className="max-w-6xl mx-auto space-y-4">
        {/* ================================================================== */}
        {/* UNIFIED TOP CONTROL & STATUS BANNER (Sleek, Responsive & Modern)   */}
        {/* ================================================================== */}
        <div className="sticky top-0 z-30 bg-white/95 backdrop-blur-xl rounded-2xl sm:rounded-3xl border border-white/60 shadow-xl p-3 sm:p-4.5 print:hidden transition-all">
          {/* Row 1: Left Back + Store & Visit Metadata | Right Status & Page Count */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-100">
            {/* Left: Back Button + Store Name & Date Info */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={handleBackToForm}
                className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs transition flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95"
                title="Kembali ke Form Visit"
              >
                <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
                <span className="text-xs">Kembali</span>
              </button>

              <div className="min-w-0 flex flex-col">
                <div className="flex items-center gap-2">
                  <span className="font-black text-xs sm:text-sm text-slate-900 truncate">
                    {data.storeName || 'Store FamilyMart'}
                  </span>
                  <span className="text-[10.5px] font-extrabold text-slate-500 tabular-nums shrink-0">
                    ({data.storeCode || '-'})
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-[9px] font-black border border-emerald-200/80 shrink-0">
                    {data.storeType || 'CVS'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] sm:text-[11px] text-slate-500 font-medium truncate mt-0.5">
                  <span className="text-slate-600 font-semibold">{formatIndonesianDate(data.visitDate, true)}</span>
                  <span>•</span>
                  <span className="text-teal-700 font-extrabold truncate">
                    {totalPagesCount > 0 ? `${totalPagesCount} Halaman Landscape` : '16:9 Landscape'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: PDF Render Indicator & File Name */}
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[10.5px] font-semibold border border-slate-200/80">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="font-bold text-slate-800">Render PDF Asli</span>
                <span className="text-slate-400">•</span>
                <span className="text-slate-500 max-w-[150px] truncate">{pdfFileName}</span>
              </span>
            </div>
          </div>

          {/* Row 2: Action Buttons (Organized, Proportional, Symmetric & Responsive) */}
          <div className="flex items-center justify-between gap-2 pt-2.5 flex-wrap sm:flex-nowrap">
            {/* Left Utilities: Refresh, New Tab, Print */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleRefresh}
                className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs active:scale-95 shrink-0"
                title="Muat Ulang Render Dokumen"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Muat Ulang</span>
              </button>

              {pdfBlobUrl && (
                <button
                  type="button"
                  onClick={() => window.open(pdfBlobUrl, '_blank')}
                  className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs active:scale-95 shrink-0"
                  title="Buka Berkas PDF di Tab Baru"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-teal-600" />
                  <span className="hidden md:inline">Tab Baru</span>
                </button>
              )}

              <button
                type="button"
                onClick={handlePrint}
                className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs active:scale-95 shrink-0"
                title="Cetak Dokumen"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Cetak</span>
              </button>
            </div>

            {/* Right Core Actions: Simpan Google Drive, Unduh PDF/CA & Kirim Email Laporan */}
            <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end flex-wrap sm:flex-nowrap">
              {!hasClosedSaveModalAfterSync ? (
                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  {/* Kirim Email Laporan hanya tampil jika laporan sudah tersimpan di Drive (URL CA Assignment siap) */}
                  {isReportSaved && (
                    <button
                      type="button"
                      onClick={() => setShowEmailModal(true)}
                      className={`h-10 sm:h-11 px-3.5 sm:px-4 rounded-xl sm:rounded-2xl text-white font-extrabold text-xs sm:text-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:scale-95 shrink-0 ${
                        emailSentInfo
                          ? 'bg-teal-600 hover:bg-teal-700'
                          : 'bg-indigo-600 hover:bg-indigo-700'
                      }`}
                      title="Kirim Email Laporan Visit (PDF + CA Assignment)"
                    >
                      {emailSentInfo ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" />
                      ) : (
                        <Mail className="w-4 h-4 text-indigo-100 shrink-0" />
                      )}
                      <span className="whitespace-nowrap">
                        {emailSentInfo ? 'Email Terkirim' : 'Kirim Email'}
                      </span>
                    </button>
                  )}

                  {/* Primary Large & Proportional Save Button */}
                  <button
                    type="button"
                    onClick={handleOpenGdriveSync}
                    className="flex-1 sm:flex-initial h-10 sm:h-11 px-4 sm:px-7 rounded-xl sm:rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-[#009944] hover:brightness-105 text-white font-black text-xs sm:text-sm tracking-wide transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md hover:shadow-lg active:scale-98 shrink-0 ring-2 ring-emerald-400/40"
                    title="Simpan Laporan & Sinkronisasikan ke Google Drive Toko"
                  >
                    <CloudUpload className="w-4 h-4 sm:w-5 sm:h-5 text-white animate-pulse shrink-0" />
                    <span className="whitespace-nowrap">SIMPAN KE DRIVE</span>
                  </button>
                </div>
              ) : (
                /* Download & Email Buttons appear automatically once user completes save & closes modal */
                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-end animate-in fade-in duration-300">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-black shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="hidden sm:inline">Tersimpan</span>
                  </span>

                  {/* Unduh PDF Button */}
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={isGeneratingPdf}
                    className="h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl bg-slate-900 hover:bg-black text-white font-extrabold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:scale-95 disabled:opacity-50 shrink-0"
                    title="Unduh Berkas PDF Lengkap (16:9 Landscape)"
                  >
                    {isGeneratingPdf ? (
                      <div className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    <span>{isGeneratingPdf ? 'Membuat...' : 'PDF'}</span>
                  </button>

                  {/* Unduh CA Assignment Excel (.xlsx) Button */}
                  <button
                    type="button"
                    onClick={handleDownloadCaExcel}
                    disabled={isGeneratingExcel}
                    className="h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:scale-95 disabled:opacity-50 shrink-0"
                    title="Unduh Berkas CA Assignment Excel (.xlsx) dengan Temuan & Target Selesai Otomatis"
                  >
                    {isGeneratingExcel ? (
                      <div className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                    ) : (
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-200" />
                    )}
                    <span className="whitespace-nowrap">
                      {isGeneratingExcel ? 'Membuat...' : 'CA (.xlsx)'}
                    </span>
                  </button>

                  {/* Kirim Email Laporan Button */}
                  <button
                    type="button"
                    onClick={() => setShowEmailModal(true)}
                    className={`h-9 sm:h-10 px-3.5 sm:px-4 rounded-xl text-white font-extrabold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:scale-95 shrink-0 ${
                      emailSentInfo
                        ? 'bg-teal-600 hover:bg-teal-700'
                        : 'bg-indigo-600 hover:bg-indigo-700'
                    }`}
                    title="Buka Composer Email Laporan Visit (Auto-Attach PDF + CA Assignment)"
                  >
                    {emailSentInfo ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-200" />
                    ) : (
                      <Mail className="w-3.5 h-3.5 text-indigo-100" />
                    )}
                    <span className="whitespace-nowrap">
                      {emailSentInfo ? 'Email Terkirim' : 'Kirim Email'}
                    </span>
                  </button>

                  {/* Re-sync Button (Kecil untuk sinkronisasi ulang) */}
                  <button
                    type="button"
                    onClick={handleOpenGdriveSync}
                    className="h-9 sm:h-10 w-9 sm:w-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition flex items-center justify-center cursor-pointer shadow-2xs active:scale-95 shrink-0"
                    title="Sinkronisasi Ulang ke Google Drive Toko"
                  >
                    <CloudUpload className="w-4 h-4 text-teal-600" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ================================================================== */}
        {/* LOADING SKELETON STATE                                             */}
        {/* ================================================================== */}
        {isLoadingPdf && (
          <div className="bg-white rounded-3xl p-10 text-center shadow-lg border border-slate-200 space-y-4 max-w-2xl mx-auto">
            <div className="w-12 h-12 rounded-full border-4 border-teal-600 border-t-transparent animate-spin mx-auto" />
            <h3 className="text-base font-extrabold text-slate-900">
              {loadingProgressText}
            </h3>
            <p className="text-xs text-slate-500">
              Merender setiap halaman dokumen PDF asli secara berurutan dengan kualitas grafis tinggi...
            </p>
          </div>
        )}

        {/* ================================================================== */}
        {/* CONTINUOUS REAL PDF PAGES STREAM (SEMUA HALAMAN DENGAN PINCH & PAN ZOOM) */}
        {/* ================================================================== */}
        {!isLoadingPdf && !useIframeFallback && pdfDocInstance && totalPagesCount > 0 && (
          <div
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onWheel={handleWheel}
            className={`w-full flex-1 transition-all ${
              zoomScale > 1.05
                ? 'cursor-grab active:cursor-grabbing touch-none select-none'
                : 'touch-pan-y'
            }`}
          >
            <div
              style={{
                transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${zoomScale})`,
                transformOrigin: 'top center',
                transition:
                  isPinchingRef.current || isDraggingRef.current
                    ? 'none'
                    : 'transform 240ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
              className="space-y-6 max-w-5xl mx-auto w-full transition-transform will-change-transform"
            >
              {Array.from({ length: totalPagesCount }, (_, i) => i + 1).map((pageNum) => (
                <PdfCanvasPage
                  key={pageNum}
                  pdfDoc={pdfDocInstance}
                  pageNum={pageNum}
                  totalPages={totalPagesCount}
                  scale={pdfScale}
                />
              ))}
            </div>
          </div>
        )}

        {/* Floating Zoom Controls Bar (Pinch-to-zoom, Mouse Wheel & Pan Nudge Controls) */}
        {!isLoadingPdf && totalPagesCount > 0 && (
          <div className="fixed bottom-6 right-6 z-40 bg-slate-900/90 backdrop-blur-xl border border-white/20 text-white rounded-full p-1.5 shadow-2xl flex items-center gap-1 select-none print:hidden">
            <button
              type="button"
              onClick={() => {
                setZoomScale((prev) => {
                  const next = Math.max(0.6, Number((prev - 0.15).toFixed(2)));
                  if (next <= 1.05) setPanOffset({ x: 0, y: 0 });
                  return next;
                });
              }}
              className="w-8 h-8 rounded-full hover:bg-white/20 active:scale-95 flex items-center justify-center font-bold text-base transition cursor-pointer"
              title="Perkecil Halaman PDF (Zoom Out)"
            >
              -
            </button>
            <button
              type="button"
              onClick={() => {
                setZoomScale(1);
                setPanOffset({ x: 0, y: 0 });
              }}
              className="px-2.5 py-1 rounded-full hover:bg-white/20 text-[11px] font-black text-teal-300 transition cursor-pointer"
              title="Reset Zoom ke 100% (Fit Layar)"
            >
              {Math.round(zoomScale * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoomScale((prev) => Math.min(2.8, Number((prev + 0.15).toFixed(2))))}
              className="w-8 h-8 rounded-full hover:bg-white/20 active:scale-95 flex items-center justify-center font-bold text-base transition cursor-pointer"
              title="Perbesar Halaman PDF (Zoom In)"
            >
              +
            </button>

            {/* Quick Pan Controls when Zoomed in */}
            {zoomScale > 1.05 && (
              <div className="flex items-center gap-1 border-l border-white/20 pl-1 ml-0.5 animate-in fade-in">
                <button
                  type="button"
                  onClick={() => setPanOffset((prev) => ({ ...prev, x: prev.x + 90 }))}
                  className="w-7 h-7 rounded-full hover:bg-white/20 active:scale-90 flex items-center justify-center text-xs font-bold text-slate-200 transition cursor-pointer"
                  title="Geser Tampilan ke Kiri"
                >
                  ◀
                </button>
                <button
                  type="button"
                  onClick={() => setPanOffset((prev) => ({ ...prev, x: prev.x - 90 }))}
                  className="w-7 h-7 rounded-full hover:bg-white/20 active:scale-90 flex items-center justify-center text-xs font-bold text-slate-200 transition cursor-pointer"
                  title="Geser Tampilan ke Kanan"
                >
                  ▶
                </button>
              </div>
            )}
          </div>
        )}

        {/* Fallback Native PDF Viewer (Iframe) */}
        {!isLoadingPdf && (useIframeFallback || totalPagesCount === 0) && pdfBlobUrl && (
          <div className="bg-white rounded-3xl p-3 shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600 p-2 border-b border-slate-100 mb-2">
              <span>Viewer PDF Bawaan (Semua Halaman)</span>
              <button
                type="button"
                onClick={() => window.open(pdfBlobUrl, '_blank')}
                className="text-teal-700 hover:underline flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka Penuh Layar</span>
              </button>
            </div>
            <iframe
              src={`${pdfBlobUrl}#view=FitH&toolbar=0&navpanes=0`}
              title="Pratinjau PDF Asli"
              className="w-full h-[82vh] rounded-2xl border border-slate-100"
            />
          </div>
        )}

        {/* ================================================================== */}
        {/* FINAL STEP SECTION: EMAIL LAPORAN VISIT (BAGIAN AKHIR LAPORAN)     */}
        {/* ================================================================== */}
        {!isLoadingPdf && (
          <div className="max-w-5xl mx-auto w-full pt-2 pb-16 print:hidden">
            <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950 rounded-3xl border border-white/15 p-5 sm:p-6 shadow-2xl text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-2 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 text-[10px] font-black tracking-wide">
                    LANGKAH AKHIR
                  </span>
                  {emailSentInfo && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Terkirim ke {emailSentInfo.to[0]}</span>
                    </span>
                  )}
                </div>

                <h3 className="text-base sm:text-lg font-black tracking-tight flex items-center gap-2">
                  <Mail className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>Kirim Email Laporan Visit Store {data.storeName || ''}</span>
                </h3>

                <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                  {isReportSaved ? (
                    <>
                      Kirim email laporan kunjungan ke tim Store, Area Manager, Regional Manager, dan tim Operasional lengkap dengan lampiran{' '}
                      <strong className="text-emerald-300">PDF Laporan</strong> +{' '}
                      <strong className="text-emerald-300">CA Store Assignment (.xlsx)</strong>.
                    </>
                  ) : (
                    <>
                      Simpan laporan ke <strong className="text-emerald-300">Google Drive</strong> terlebih dahulu agar link{' '}
                      <strong className="text-emerald-300">CA Assignment Store</strong> otomatis siap sebelum mengirim email ke tim Store &amp; Operasional.
                    </>
                  )}
                </p>

                <div className="flex items-center gap-2 flex-wrap pt-0.5 text-[11px] text-slate-300">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/10 border border-white/10">
                    <Paperclip className="w-3 h-3 text-rose-300" />
                    <span className="truncate max-w-[200px] sm:max-w-[260px]">{pdfFileName}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/10 border border-white/10">
                    <FileSpreadsheet className="w-3 h-3 text-emerald-300" />
                    <span className="truncate max-w-[200px] sm:max-w-[260px]">
                      {getCaAssignmentFileName(data)}
                    </span>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isReportSaved ? (
                  <button
                    type="button"
                    onClick={() => setShowEmailModal(true)}
                    className="w-full md:w-auto h-11 px-5 sm:px-6 rounded-2xl bg-gradient-to-r from-indigo-500 via-blue-600 to-teal-500 hover:brightness-110 text-white font-black text-xs sm:text-sm shadow-lg flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>{emailSentInfo ? 'Buka & Kirim Ulang Email' : 'Kirim Email Laporan'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenGdriveSync}
                    className="w-full md:w-auto h-11 px-5 sm:px-6 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-[#009944] hover:brightness-110 text-white font-black text-xs sm:text-sm shadow-lg flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer"
                  >
                    <CloudUpload className="w-4 h-4" />
                    <span>Simpan ke Drive Dulu</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ================================================================== */}
      {/* GOOGLE DRIVE SYNC MODAL                                            */}
      {/* ================================================================== */}
      {showSyncModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseSyncModal();
          }}
          className="fixed inset-0 bg-slate-900/80 backdrop-blur-md flex flex-col items-center justify-center p-3 sm:p-4 z-[999999] overflow-y-auto animate-in fade-in duration-200"
        >
          <div className="relative bg-white/95 backdrop-blur-xl border border-slate-200/90 rounded-3xl p-5 sm:p-6 max-w-lg w-full shadow-2xl space-y-4 my-auto animate-in zoom-in-95 duration-200">
            {/* Header: Logo Drive & Persentase with SVG Circular Loading Ring */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center text-xl shadow-md shrink-0">
                  {syncProgress === 100 ? (
                    <Check className="w-6 h-6 text-white stroke-[3]" />
                  ) : (
                    <>
                      {/* SVG Circular Progress Ring */}
                      <svg className="w-12 h-12 absolute inset-0 -rotate-90">
                        <circle
                          cx="24"
                          cy="24"
                          r="19"
                          className="stroke-white/20"
                          strokeWidth="3.5"
                          fill="transparent"
                        />
                        <circle
                          cx="24"
                          cy="24"
                          r="19"
                          className="stroke-white transition-all duration-300 ease-out"
                          strokeWidth="3.5"
                          strokeDasharray={119.4}
                          strokeDashoffset={119.4 - (119.4 * syncProgress) / 100}
                          strokeLinecap="round"
                          fill="transparent"
                        />
                      </svg>
                      <Loader2 className="w-5 h-5 text-white animate-spin" />
                    </>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-black text-slate-900 text-sm sm:text-base tracking-tight truncate">
                      {syncProgress === 100 ? 'Tersimpan di Google Drive' : 'Menyimpan ke Google Drive'}
                    </h3>
                    <span
                      className={`text-xs font-black px-2.5 py-0.5 rounded-full border shrink-0 flex items-center gap-1.5 ${
                        syncProgress === 100
                          ? 'text-emerald-800 bg-emerald-100 border-emerald-300 shadow-xs ring-2 ring-emerald-400/40'
                          : 'text-teal-700 bg-teal-50 border-teal-200'
                      }`}
                    >
                      {syncProgress === 100 ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700 stroke-[3]" />
                      ) : (
                        <Loader2 className="w-3.5 h-3.5 text-teal-600 animate-spin" />
                      )}
                      <span>{syncProgress}%</span>
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium truncate">
                    {syncProgress < 100
                      ? syncProgress < 35
                        ? 'Menyiapkan layout slide & kompresi foto...'
                        : syncProgress < 65
                        ? 'Menyusun lembar QSC & mengenkripsi dokumen...'
                        : syncStatusStep === 3
                        ? 'Menyusun berkas CA Assignment Excel (.xlsx)...'
                        : syncProgress < 95
                        ? 'Mentransmisikan data ke Google Drive FMCU...'
                        : 'Memvalidasi direktori toko & menyelesaikan sinkronisasi...'
                      : 'Sinkronisasi berkas sukses selesai!'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseSyncModal}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100 transition shrink-0 cursor-pointer"
                title="Tutup Modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Overall Animated Flowing Progress Bar (Never Looks Stuck) */}
            <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden p-0.5 border border-slate-200/80 relative">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-[#009944] rounded-full transition-all duration-300 ease-out shadow-xs relative overflow-hidden"
                style={{ width: `${syncProgress}%` }}
              >
                {syncProgress < 100 && (
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent w-full h-full animate-flowing-shimmer" />
                )}
              </div>
            </div>

            {/* 3 Files Status Cards */}
            <div className="space-y-2.5">
              {/* File 1: PDF Laporan Visit 16:9 */}
              <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50/80 transition-all duration-300">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-red-50 text-red-600 flex items-center justify-center text-sm shrink-0 border border-red-100">
                      <FileText className="w-4 h-4 text-rose-600" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs text-slate-900 truncate">
                        1. Hasil Laporan PDF (Slide 16:9 HD)
                      </div>
                      <div className="text-[10px] text-slate-500 font-medium truncate">
                        {syncStatusStep > 1
                          ? 'Tersimpan di GDrive & siap diunduh'
                          : 'Menyiapkan layout slide & kompresi foto...'}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                      syncStatusStep > 1
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {syncStatusStep > 1 ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-700 stroke-[2.5]" />
                        <span>Selesai</span>
                      </>
                    ) : (
                      <>
                        <Loader2 className="w-3 h-3 text-amber-600 animate-spin" />
                        <span>Memproses</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="w-full h-1.5 bg-slate-200/80 rounded-full mt-2 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                    style={{ width: syncStatusStep > 1 ? '100%' : '50%' }}
                  />
                </div>
              </div>

              {/* File 2: Kolase Lembar QSC */}
              <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50/80 transition-all duration-300">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center text-sm shrink-0 border border-blue-100">
                      <Images className="w-4 h-4 text-blue-600" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs text-slate-900 truncate">
                        2. Lembar Kolase QSC (Vertikal HD)
                      </div>
                      <div className="text-[10px] text-slate-500 font-medium truncate">
                        {syncStatusStep > 2
                          ? 'Tersimpan aman di Google Drive'
                          : syncStatusStep === 2
                          ? 'Menyatukan form evaluasi QSC...'
                          : 'Menunggu giliran kompresi...'}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                      syncStatusStep > 2
                        ? 'bg-emerald-100 text-emerald-800'
                        : syncStatusStep === 2
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {syncStatusStep > 2 ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-700 stroke-[2.5]" />
                        <span>Selesai</span>
                      </>
                    ) : syncStatusStep === 2 ? (
                      <>
                        <Loader2 className="w-3 h-3 text-amber-600 animate-spin" />
                        <span>Memproses</span>
                      </>
                    ) : (
                      <span>Menunggu</span>
                    )}
                  </div>
                </div>
                <div className="w-full h-1.5 bg-slate-200/80 rounded-full mt-2 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                    style={{
                      width:
                        syncStatusStep > 2 ? '100%' : syncStatusStep === 2 ? '50%' : '0%',
                    }}
                  />
                </div>
              </div>

              {/* File 3: CA Assignment Excel */}
              <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50/80 transition-all duration-300">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-sm shrink-0 border border-emerald-100">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs text-slate-900 truncate">
                        3. CA Assignment Excel (.xlsx)
                      </div>
                      <div className="text-[10px] text-slate-500 font-medium truncate">
                        {syncStatusStep > 3 || syncProgress === 100
                          ? 'Daftar temuan tersimpan & siap diunduh'
                          : syncStatusStep === 3
                          ? 'Menyusun berkas Excel CA Assignment...'
                          : 'Menunggu giliran format Excel...'}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                      syncStatusStep > 3 || syncProgress === 100
                        ? 'bg-emerald-100 text-emerald-800'
                        : syncStatusStep === 3
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {syncStatusStep > 3 || syncProgress === 100 ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-700 stroke-[2.5]" />
                        <span>Selesai</span>
                      </>
                    ) : syncStatusStep === 3 ? (
                      <>
                        <Loader2 className="w-3 h-3 text-amber-600 animate-spin" />
                        <span>Memproses</span>
                      </>
                    ) : (
                      <span>Menunggu</span>
                    )}
                  </div>
                </div>
                <div className="w-full h-1.5 bg-slate-200/80 rounded-full mt-2 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                    style={{
                      width:
                        syncStatusStep > 3 || syncProgress === 100
                          ? '100%'
                          : syncStatusStep === 3
                          ? '50%'
                          : '0%',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Folder Destination Notice */}
            <div className="p-3 rounded-2xl bg-teal-50/70 border border-teal-200/80 text-[11px] text-teal-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5 text-teal-700" />
                <span>Folder Tujuan Google Drive Toko:</span>
              </div>
              <p className="text-[10px] text-teal-800/80 leading-relaxed">
                05. VISIT STORE &gt; ID: <code>{FMCU_REPORT_GDRIVE_FOLDER_ID}</code>
              </p>
            </div>

            {/* Error Banner when Google Drive Sync Fails */}
            {syncError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-black text-rose-900">
                      Upload ke Google Drive Gagal
                    </div>
                    <p className="text-[11px] text-rose-700 leading-relaxed mt-0.5 break-words">
                      {syncError}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleOpenGdriveSync}
                    disabled={isSyncingGdrive}
                    className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black flex items-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Coba Simpan Ulang ke Drive</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={isGeneratingPdf}
                    className="h-9 px-3 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-600" />
                    <span>Unduh PDF Lokal</span>
                  </button>
                </div>
              </div>
            )}

            {/* Footer Buttons */}
            {syncProgress === 100 && !syncError ? (
              <div className="pt-2 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleDownloadPdf();
                    }}
                    disabled={isGeneratingPdf}
                    className="h-10 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm transition active:scale-95 cursor-pointer disabled:opacity-50"
                  >
                    {isGeneratingPdf ? (
                      <div className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                    ) : (
                      <Download className="w-4 h-4 text-emerald-400" />
                    )}
                    <span>Unduh PDF Laporan</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleDownloadCaExcel();
                    }}
                    disabled={isGeneratingExcel}
                    className="h-10 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm transition active:scale-95 cursor-pointer disabled:opacity-50"
                  >
                    {isGeneratingExcel ? (
                      <div className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                    ) : (
                      <FileSpreadsheet className="w-4 h-4 text-emerald-200" />
                    )}
                    <span className="truncate">Unduh CA Assignment (.xlsx)</span>
                  </button>
                </div>

                {/* Primary CTA: Lanjut Kirim Email Laporan Visit */}
                <button
                  type="button"
                  onClick={() => {
                    handleCloseSyncModal();
                    setShowEmailModal(true);
                  }}
                  className="w-full h-11 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-teal-600 hover:brightness-105 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md transition active:scale-95 cursor-pointer"
                >
                  <Mail className="w-4 h-4 text-white" />
                  <span>Kirim Email Laporan (PDF & CA Store)</span>
                </button>

                <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                  <div className="flex items-center gap-3">
                    {syncResult?.caSpreadsheetUrl && (
                      <a
                        href={syncResult.caSpreadsheetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-bold text-emerald-700 hover:text-emerald-900 flex items-center gap-1"
                        title="Buka File Spreadsheet CA Assignment Langsung di Google Drive"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Buka File CA di Drive</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <a
                      href={syncResult?.storeFolderUrl || FMCU_REPORT_GDRIVE_FOLDER_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-bold text-teal-700 hover:text-teal-900 flex items-center gap-1"
                    >
                      <span>Folder Toko</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  <button
                    type="button"
                    onClick={handleCloseSyncModal}
                    className="h-8 px-4 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold transition active:scale-95 cursor-pointer shadow-sm"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            ) : (
              <div className="pt-2 flex items-center justify-between gap-2">
                {resolveDirectCaSpreadsheetUrl(data).includes('docs.google.com/spreadsheets') ? (
                  <a
                    href={resolveDirectCaSpreadsheetUrl(data)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-emerald-700 hover:text-emerald-900 flex items-center gap-1"
                    title="Buka File Spreadsheet CA Assignment Langsung di Google Drive"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Buka File CA Toko</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <a
                    href={FMCU_REPORT_GDRIVE_FOLDER_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-teal-700 hover:text-teal-900 flex items-center gap-1"
                  >
                    <span>Buka Folder Drive</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={handleCloseSyncModal}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold transition cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* VISIT REPORT EMAIL COMPOSER MODAL (TRIAL & PRODUCTION)             */}
      {/* ================================================================== */}
      <VisitEmailComposerModal
        isOpen={showEmailModal}
        onClose={() => setShowEmailModal(false)}
        data={effectiveData}
        currentUserName={currentUserName}
        syncResult={syncResult}
        cachedPdfBlob={cachedPdfBlob}
        onEmailSent={(res: VisitEmailSendResult) => {
          setEmailSentInfo({
            to: res.to,
            trialMode: res.trialMode,
            sentAtIso: res.sentAtIso,
          });
          if (onEmailSent) {
            try {
              onEmailSent(res);
            } catch (e) {
              console.warn('onEmailSent callback error:', e);
            }
          }
          showToast(
            `Email laporan berhasil dikirim ke ${res.to.join(', ')} (${res.attachmentCount} lampiran)!`,
            'success'
          );
          triggerCelebrationConfetti();
        }}
      />
    </div>
  );
};
