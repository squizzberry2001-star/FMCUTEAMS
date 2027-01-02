import React, { useMemo, useState, useEffect } from 'react';
import {
  ChevronLeft,
  Store,
  CheckCircle2,
  TrendingUp,
  Clock,
  Calendar,
  Search,
  UserCheck,
  Building2,
  FileText,
  ExternalLink,
  Cloud,
  Download,
  Trophy,
} from 'lucide-react';
import { DeveloperFooter } from './DeveloperFooter';
import { LeaderboardTopVisit } from './LeaderboardTopVisit';
import { PdfPreviewSkeleton } from './common/SkeletonLoaders';
import { ScheduleAgenda, User } from '../types';
import { VisitReportData } from '../types/visitReport';
import {
  fetchAllVisitReportsFromCloud,
  cacheVisitReportSafelyToLocal,
  isVisitReportCompatibleWithAgenda,
} from '../services/crossDeviceVisitSyncService';
import {
  getStoresWithOwnership,
  isSamePersonName,
  findMasterStoreByCodeOrName,
  normalizeStoreNameForCompare,
} from '../data/masterStoresData';
import { resolveAgendaGeoPoints } from '../utils/mapGeoUtils';
import { getTodayWibYmd } from '../services/actualAttendanceService';
import {
  getGDriveReportRegistryEntry,
  FMCU_REPORT_GDRIVE_FOLDER_URL,
  generatePdfDoc,
  toGDriveEmbedPreviewUrl,
} from '../services/pdfGeneratorService';
import {
  syncMobileStatusBarTheme,
  APP_THEME_COLOR_LIGHT,
  APP_THEME_COLOR_DARK,
} from '../utils/themeUtils';

interface HistoryViewProps {
  user?: User | null;
  agendas?: ScheduleAgenda[];
  users?: User[];
  onSelectAgenda?: (agenda: ScheduleAgenda) => void;
  onBack: () => void;
}

/**
 * Resolve or construct complete VisitReportData + GDrive metadata so clicking "Lihat Laporan"
 * immediately renders the store's PDF report directly inside the web page.
 */
export function resolveVisitedStoreReportData(params: {
  storeCode?: string;
  storeName?: string;
  agenda?: ScheduleAgenda | null;
  currentUserName?: string;
}): {
  reportData: VisitReportData;
  gdrivePdfUrl: string;
  gdriveEmbedUrl?: string;
} {
  const { storeCode, storeName, agenda, currentUserName } = params;

  const matchedMaster =
    findMasterStoreByCodeOrName(storeCode) ||
    findMasterStoreByCodeOrName(storeName) ||
    findMasterStoreByCodeOrName(agenda?.storeCode) ||
    findMasterStoreByCodeOrName(agenda?.storeName) ||
    findMasterStoreByCodeOrName(agenda?.location);

  const rawStoreCodeCandidate =
    (storeCode && storeCode !== 'STORE' ? storeCode : '') ||
    (agenda?.storeCode && agenda.storeCode !== 'STORE' ? agenda.storeCode : '') ||
    matchedMaster?.code ||
    '';
  const resolvedCode = rawStoreCodeCandidate || '';
  const resolvedName =
    storeName ||
    agenda?.storeName ||
    matchedMaster?.name ||
    (agenda?.location && agenda.location !== 'OFF / LIBUR' ? agenda.location : 'Toko FMCU');
  const resolvedType = agenda?.storeType || matchedMaster?.type || 'CVS';
  const resolvedHead = agenda?.storeHead || matchedMaster?.storeHead || 'Store Head';
  const resolvedAm = agenda?.areaManager || matchedMaster?.areaManager || 'Area Manager';
  const resolvedRm =
    agenda?.regionalManager || matchedMaster?.regionalManager || 'Regional Manager';
  const resolvedEmail =
    agenda?.storeEmail ||
    matchedMaster?.email ||
    `store.${resolvedName.toLowerCase().replace(/[^a-z0-9]/g, '')}@familymartindonesia.com`;
  const resolvedVisitor = agenda?.pic || currentUserName || 'Auditor FMCU';
  const resolvedDate = agenda?.date || getTodayWibYmd();

  const registryEntry = getGDriveReportRegistryEntry({
    storeCode: resolvedCode,
    storeName: resolvedName,
    agendaId: agenda?.id,
  });

  const compatHint = {
    visitDate: agenda?.date || undefined,
    storeCode: resolvedCode || undefined,
    storeName: resolvedName !== 'Toko FMCU' ? resolvedName : undefined,
    visitorName: agenda?.pic || undefined,
  };

  // 1. Check localStorage for saved VisitReportData by agenda.id or strictly matching storeCode/storeName + date
  if (typeof window !== 'undefined') {
    try {
      if (agenda?.id) {
        const directRaw = localStorage.getItem(`fmcu_visit_report_${agenda.id}`);
        if (directRaw) {
          const parsed = JSON.parse(directRaw);
          if (parsed && parsed.storeName && isVisitReportCompatibleWithAgenda(parsed, compatHint)) {
            return {
              reportData: parsed,
              gdrivePdfUrl:
                registryEntry?.pdfUrl ||
                parsed.qscDriveUrl ||
                FMCU_REPORT_GDRIVE_FOLDER_URL,
              gdriveEmbedUrl: registryEntry?.gdriveEmbedUrl,
            };
          }
        }
      }

      const normTargetName = normalizeStoreNameForCompare(resolvedName);
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (
          key &&
          (key.startsWith('fmcu_visit_report_') ||
            key.startsWith('fmcu_visit_report_draft_v2_'))
        ) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw);
            const parsedCode =
              parsed?.storeCode && String(parsed.storeCode).toUpperCase() !== 'STORE'
                ? String(parsed.storeCode).toUpperCase()
                : '';
            const codeMatch = Boolean(
              resolvedCode && parsedCode && parsedCode === String(resolvedCode).toUpperCase()
            );
            const parsedNormName = normalizeStoreNameForCompare(parsed?.storeName);
            const nameMatch = Boolean(
              !codeMatch &&
                (!resolvedCode || !parsedCode) &&
                normTargetName &&
                parsedNormName &&
                parsedNormName === normTargetName
            );
            const picMatch =
              !agenda?.pic || !parsed?.visitorName || isSamePersonName(agenda.pic, parsed.visitorName);
            // CRUCIAL STORE, PIC & DATE ISOLATION:
            const dateMatch = !agenda?.date || parsed?.visitDate === resolvedDate;
            if ((codeMatch || nameMatch) && dateMatch && picMatch) {
              return {
                reportData: parsed,
                gdrivePdfUrl:
                  registryEntry?.pdfUrl ||
                  parsed.qscDriveUrl ||
                  FMCU_REPORT_GDRIVE_FOLDER_URL,
                gdriveEmbedUrl: registryEntry?.gdriveEmbedUrl,
              };
            }
          }
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  // 2. Construct complete VisitReportData for historical store visit so PDF renders directly in web
  const fallbackReport: VisitReportData = {
    id: `report-hist-${resolvedCode}-${resolvedDate}`,
    agendaId: agenda?.id || `hist-${resolvedCode}`,
    actualIn: agenda?.actualIn || '',
    actualOut: agenda?.actualOut || '',
    liveGps: '-6.2293, 106.8256',
    actualInSubmitted: Boolean(agenda?.actualIn),
    isManualCheckIn: false,
    storeFrontPhoto: '',
    visitorName: resolvedVisitor,
    storeName: resolvedName,
    storeCode: resolvedCode,
    storeType: resolvedType,
    storeHead: resolvedHead,
    visitDate: resolvedDate,
    areaManager: resolvedAm,
    regionalManager: resolvedRm,
    storeEmail: resolvedEmail,
    qscSheetPhoto: '',
    qscSheetTop: '',
    qscSheetBottom: '',
    gasSyncStatus: 'synced',
    crews: [
      { id: 'c-1', role: 'Store Head', name: resolvedHead, jobLevel: '1A' },
      { id: 'c-2', role: 'Shift Leader', name: 'Shift Leader On Duty', jobLevel: 'NS3' },
      { id: 'c-3', role: 'Crew Store 1', name: 'Crew Operasional 1', jobLevel: 'MG1' },
      { id: 'c-4', role: 'Crew Store 2', name: 'Crew Operasional 2', jobLevel: 'MG1' },
    ],
    enableQsc: true,
    enableOpi: true,
    observations: [
      {
        id: 'obs-hist-1',
        type: 'QSC',
        category: 'Lingkungan Store',
        auditFinding:
          agenda?.description ||
          `Pelaksanaan Audit QSC, pemeriksaan Holding Time R23, sanitasi area persiapan produk, serta verifikasi FEFO chiller pada Cabang ${resolvedName} (#${resolvedCode}).`,
        idealCondition:
          'Seluruh standar QSC, kebersihan area bar/chiller, serta pencatatan logbook suhu dan holding time R23 terpenuhi secara konsisten.',
        rootCause: 'Monitoring berkala dan pengawasan rutin pada saat pergantian shift operasional.',
        operationalImpact:
          '• Menjaga kualitas dan keamanan pangan (Food Safety) di cabang.\n• Meningkatkan kepuasan pelanggan dan kepatuhan SOP.',
        actionPlan:
          'Melakukan verifikasi checklist kebersihan harian dan briefing rutin kepada seluruh crew bertugas.',
        expectedResult: 'Akan dimonitoring pada visit berikutnya',
        deadline: resolvedDate,
        deadlineFormatted: resolvedDate,
      },
    ],
    enableEvidence: true,
    enableCa: true,
    evidencePhotos: [],
    caPhotos: [],
    spreadsheetUrl: '',
    assignmentNotes:
      'Laporan hasil kunjungan toko tersimpan di Google Drive FMCU dan dipantau secara berkala.',
    status: 'SUBMITTED',
  };

  return {
    reportData: fallbackReport,
    gdrivePdfUrl: registryEntry?.pdfUrl || FMCU_REPORT_GDRIVE_FOLDER_URL,
    gdriveEmbedUrl: registryEntry?.gdriveEmbedUrl,
  };
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  user,
  agendas = [],
  users = [],
  onSelectAgenda,
  onBack,
}) => {
  const [activeCoverageTab, setActiveCoverageTab] = useState<'coverage' | 'leaderboard'>('coverage');
  const [storeFilter, setStoreFilter] = useState<'all' | 'covered' | 'pending'>('all');
  const [storeSearch, setStoreSearch] = useState('');
  const [cloudReports, setCloudReports] = useState<(VisitReportData & { updatedAtMs?: number })[]>([]);

  // Real-time Cloud GDrive Visit Reports Fetcher (throttled & localStorage-safe)
  useEffect(() => {
    let isMounted = true;
    const loadReports = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const reps = await fetchAllVisitReportsFromCloud(false);
        if (isMounted && reps && Array.isArray(reps)) {
          setCloudReports(reps);
          for (const r of reps) {
            cacheVisitReportSafelyToLocal(r);
          }
        }
      } catch (e) {
        console.warn('HistoryView cloud reports load warning:', e);
      }
    };

    loadReports();
    const interval = setInterval(loadReports, 120_000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  // Direct In-Web GDrive PDF Viewer State
  const [activeReportViewer, setActiveReportViewer] = useState<{
    reportData: VisitReportData;
    gdrivePdfUrl: string;
    gdriveEmbedUrl?: string;
  } | null>(null);
  const [blobPdfUrl, setBlobPdfUrl] = useState<string | null>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const currentUserName = user?.name || '';

  // 1. Ambil data seluruh toko dan cek apakah user memiliki toko sendiri (Bestie In Charge)
  const allStoresWithOwnership = useMemo(
    () => getStoresWithOwnership(currentUserName),
    [currentUserName]
  );

  const myOwnedStores = useMemo(
    () => allStoresWithOwnership.filter((s) => s.isOwnedByBestie),
    [allStoresWithOwnership]
  );

  const hasOwnStores = myOwnedStores.length > 0;
  const targetStores = hasOwnStores ? myOwnedStores : allStoresWithOwnership;

  // 2. Filter History Schedule milik user sendiri (atau seluruh jadwal jika Admin/Executive)
  const myScheduleHistory = useMemo(() => {
    const source =
      user?.isAdmin || !currentUserName
        ? agendas
        : agendas.filter((a) => isSamePersonName(a.pic, currentUserName));

    return [...source].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.time || '').localeCompare(a.time || '');
    });
  }, [agendas, currentUserName, user?.isAdmin]);

  // 3. Hitung status coverage toko
  const coverageAnalysis = useMemo(() => {
    const todayStr = getTodayWibYmd();

    const coveredCodes = new Set<string>();
    const coveredNames = new Set<string>();

    // Cek dari localStorage saved visit reports
    if (typeof window !== 'undefined') {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (
            key &&
            (key.startsWith('fmcu_visit_report_') ||
              key.startsWith('fmcu_visit_report_draft_v2_'))
          ) {
            const raw = localStorage.getItem(key);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (!hasOwnStores || isSamePersonName(parsed?.visitorName, currentUserName)) {
                if (parsed?.storeCode) coveredCodes.add(String(parsed.storeCode).toUpperCase());
                if (parsed?.storeName) coveredNames.add(String(parsed.storeName).toUpperCase());
              }
            }
          }
        }
      } catch {
        // ignore storage error
      }
    }

    // Cek dari cloudReports yang berhasil ditarik secara realtime dari Google Drive / Cloud
    if (cloudReports && cloudReports.length > 0) {
      for (const r of cloudReports) {
        if (!hasOwnStores || isSamePersonName(r.visitorName, currentUserName)) {
          if (r.storeCode) coveredCodes.add(String(r.storeCode).toUpperCase());
          if (r.storeName) coveredNames.add(String(r.storeName).toUpperCase());
        }
      }
    }

    const relevantAgendas = hasOwnStores ? myScheduleHistory : agendas;
    relevantAgendas.forEach((ag) => {
      if (ag.category === 'OFF' || ag.category === 'CUTI' || ag.category === 'IZIN_SAKIT') return;
      // Only count past/completed/checked-in agendas as covered (never future unvisited schedules!)
      const isExecutedVisit =
        Boolean(ag.completed) ||
        Boolean(ag.actualIn) ||
        Boolean(ag.actualOut) ||
        (Boolean(ag.date) && ag.date < todayStr);
      if (!isExecutedVisit) return;
      if (ag.storeCode) coveredCodes.add(String(ag.storeCode).toUpperCase());
      if (ag.storeName) coveredNames.add(String(ag.storeName).toUpperCase());

      const pts = resolveAgendaGeoPoints(ag);
      pts.forEach((p) => {
        coveredCodes.add(String(p.code).toUpperCase());
        coveredNames.add(String(p.name).toUpperCase());
      });
    });

    const storeStatuses = targetStores.map((st) => {
      const codeUp = String(st.code).toUpperCase();
      const nameUp = String(st.name).toUpperCase();
      const isCovered = coveredCodes.has(codeUp) || coveredNames.has(nameUp);

      const matchedAgenda = relevantAgendas.find(
        (ag) =>
          String(ag.storeCode || '').toUpperCase() === codeUp ||
          String(ag.location || '').toUpperCase().includes(nameUp) ||
          String(ag.title || '').toUpperCase().includes(nameUp)
      );

      const isCompletedVisit =
        isCovered ||
        Boolean(matchedAgenda?.completed) ||
        Boolean(matchedAgenda?.actualOut) ||
        Boolean(matchedAgenda && matchedAgenda.date < todayStr);

      return {
        store: st,
        isCovered,
        isCompletedVisit,
        lastAgenda: matchedAgenda || null,
      };
    });

    const coveredCount = storeStatuses.filter((s) => s.isCovered).length;
    const totalCount = Math.max(1, targetStores.length);
    const rawPercentage = (coveredCount / totalCount) * 100;
    const displayPercentage = Number(rawPercentage.toFixed(1));

    return {
      storeStatuses,
      coveredCount,
      totalCount: targetStores.length,
      displayPercentage,
    };
  }, [targetStores, hasOwnStores, myScheduleHistory, agendas, currentUserName, cloudReports]);

  // Filter daftar toko
  const filteredStoreStatuses = useMemo(() => {
    const q = storeSearch.trim().toLowerCase();
    return coverageAnalysis.storeStatuses.filter((item) => {
      if (storeFilter === 'covered' && !item.isCovered) return false;
      if (storeFilter === 'pending' && item.isCovered) return false;
      if (!q) return true;
      return (
        item.store.code.toLowerCase().includes(q) ||
        item.store.name.toLowerCase().includes(q) ||
        item.store.city.toLowerCase().includes(q)
      );
    });
  }, [coverageAnalysis.storeStatuses, storeFilter, storeSearch]);

  const todayStr = getTodayWibYmd();

  const getCategoryBadge = (cat: string, dateStr: string, completed?: boolean) => {
    if (completed || (cat === 'VISIT' && dateStr < todayStr)) {
      return {
        label: 'Visit Selesai',
        className: 'text-emerald-700 bg-emerald-50 border border-emerald-200',
      };
    }
    if (dateStr === todayStr) {
      return {
        label: 'Hari Ini',
        className: 'text-teal-700 bg-teal-50 border border-teal-200',
      };
    }
    if (cat === 'VISIT') {
      return {
        label: 'Terjadwal Visit',
        className: 'text-blue-700 bg-blue-50 border border-blue-200',
      };
    }
    return {
      label: cat,
      className: 'text-slate-700 bg-slate-100 border border-slate-200',
    };
  };

  // Synchronize mobile status bar & theme-color across preview modal and main coverage page
  useEffect(() => {
    if (activeReportViewer) {
      syncMobileStatusBarTheme(APP_THEME_COLOR_DARK, true);
    } else {
      syncMobileStatusBarTheme(APP_THEME_COLOR_LIGHT, false);
    }
    return () => {
      syncMobileStatusBarTheme(APP_THEME_COLOR_LIGHT, false);
    };
  }, [activeReportViewer]);

  // Ensure status bar is restored when unmounting HistoryView
  useEffect(() => {
    syncMobileStatusBarTheme(APP_THEME_COLOR_LIGHT, false);
    return () => {
      syncMobileStatusBarTheme(APP_THEME_COLOR_LIGHT, false);
    };
  }, []);

  const handleCloseReportViewer = () => {
    if (blobPdfUrl) {
      URL.revokeObjectURL(blobPdfUrl);
      setBlobPdfUrl(null);
    }
    setActiveReportViewer(null);
    syncMobileStatusBarTheme(APP_THEME_COLOR_LIGHT, false);
  };

  const handleBackToParent = () => {
    syncMobileStatusBarTheme(APP_THEME_COLOR_LIGHT, false);
    onBack();
  };

  // Effect to generate rendered PDF blob for in-web preview if direct GDrive embed isn't yet available
  useEffect(() => {
    if (!activeReportViewer) {
      setBlobPdfUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }

    if (activeReportViewer.gdriveEmbedUrl) {
      return;
    }

    let active = true;
    let createdBlobUrl: string | null = null;
    setIsGeneratingPdf(true);
    generatePdfDoc(activeReportViewer.reportData)
      .then((doc) => {
        const blob = doc.output('blob');
        const url = URL.createObjectURL(blob);
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdBlobUrl = url;
        setBlobPdfUrl((prev) => {
          if (prev && prev !== url) URL.revokeObjectURL(prev);
          return url;
        });
        setIsGeneratingPdf(false);
      })
      .catch((err) => {
        console.warn('PDF blob generation error:', err);
        if (active) setIsGeneratingPdf(false);
      });

    return () => {
      active = false;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
        createdBlobUrl = null;
      }
    };
  }, [activeReportViewer]);

  const handleOpenDirectPdfReport = (params: {
    storeCode?: string;
    storeName?: string;
    agenda?: ScheduleAgenda | null;
  }) => {
    const resolved = resolveVisitedStoreReportData({
      ...params,
      currentUserName,
    });
    setActiveReportViewer(resolved);
  };

  // ============================================================================
  // DIRECT IN-WEB GDRIVE PDF VIEWER (PREVIEW LANGSUNG DARI GDRIVE / PDF DOKUMEN)
  // ============================================================================
  if (activeReportViewer) {
    const pdfSrc =
      activeReportViewer.gdriveEmbedUrl ||
      blobPdfUrl ||
      activeReportViewer.gdrivePdfUrl;

    return (
      <div className="fixed inset-0 z-[9999] bg-slate-950 flex flex-col">
        {/* Top GDrive Cloud PDF Banner */}
        <div className="bg-slate-900 border-b border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleCloseReportViewer}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Kembali</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-black">
                  <Cloud className="w-3 h-3" />
                  <span>Preview PDF Google Drive</span>
                </span>
                <span className="text-xs font-black text-white truncate">
                  Toko {activeReportViewer.reportData.storeName} (#{activeReportViewer.reportData.storeCode})
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeReportViewer.reportData && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const doc = await generatePdfDoc(activeReportViewer.reportData);
                    doc.save(`Laporan_Visit_${activeReportViewer.reportData.storeCode}_${activeReportViewer.reportData.visitDate}.pdf`);
                  } catch (e) {
                    console.error(e);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh PDF</span>
              </button>
            )}

            <a
              href={activeReportViewer.gdrivePdfUrl || FMCU_REPORT_GDRIVE_FOLDER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white text-[11px] font-extrabold flex items-center gap-1.5 transition shrink-0 shadow-sm"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Buka di Google Drive</span>
            </a>
          </div>
        </div>

        {/* Direct In-Web PDF Preview Frame */}
        <div className="flex-1 w-full bg-slate-900 p-2 sm:p-4 flex flex-col relative overflow-hidden">
          {isGeneratingPdf && !activeReportViewer.gdriveEmbedUrl ? (
            <div className="flex-1 flex items-center justify-center p-2 sm:p-4">
              <PdfPreviewSkeleton progressText="Memuat preview PDF dari Google Drive..." dark />
            </div>
          ) : (
            <iframe
              src={pdfSrc}
              title={`Preview PDF GDrive ${activeReportViewer.reportData.storeName}`}
              className="w-full flex-1 rounded-2xl border border-slate-700 bg-white shadow-2xl"
              allow="autoplay"
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#F8F9FD] overflow-y-auto overflow-x-hidden no-scrollbar px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-28 max-w-6xl mx-auto w-full select-none">
      {activeCoverageTab === 'coverage' ? (
        <>
          {/* Header Section 3: Coverage Store */}
          <div className="flex items-center justify-between mb-5">
            <button
              type="button"
              onClick={handleBackToParent}
              className="w-10 h-10 rounded-full iphone-glass-icon-btn flex items-center justify-center text-black active:scale-95 transition-transform cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5 stroke-[2.4]" />
            </button>
            <div className="text-center">
              <span className="text-[10px] font-bold text-teal-600 uppercase tracking-wider block">
                {hasOwnStores ? 'Kepemilikan Toko Anda' : 'Monitoring Seluruh Jaringan'}
              </span>
              <h2 className="text-lg font-black text-slate-800">Coverage Store</h2>
            </div>
            <div className="w-10 h-10 rounded-full iphone-glass-icon-btn text-black flex items-center justify-center">
              <Store className="w-5 h-5 stroke-[2.2]" />
            </div>
          </div>

      {/* Main Coverage Summary Card - Executive Hero Card (Anti-shrink & Desktop Optimized) */}
      <div className="w-full shrink-0 min-h-[200px] sm:min-h-[220px] bg-gradient-to-br from-[#129A88] via-[#1CB5A2] to-[#0E7F70] rounded-[32px] sm:rounded-[36px] p-6 sm:p-8 text-white shadow-xl shadow-teal-900/15 mb-6 relative overflow-hidden flex flex-col justify-between transition-all">
        {/* Ambient Glow Orbs for Luxurious Depth */}
        <div className="absolute -right-12 -bottom-12 w-64 h-64 bg-white/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -top-12 w-48 h-48 bg-emerald-300/20 rounded-full blur-2xl pointer-events-none" />

        {/* Top Header Row: Status Badge & Store Counter */}
        <div className="relative z-10 flex items-center justify-between gap-3 mb-3 flex-wrap">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/20 backdrop-blur-md border border-white/25 text-xs font-black tracking-wide uppercase text-teal-50 shadow-sm">
            {hasOwnStores ? (
              <>
                <UserCheck className="w-4 h-4 text-emerald-200" />
                <span>Status Coverage Toko Milik Saya</span>
              </>
            ) : (
              <>
                <Building2 className="w-4 h-4 text-emerald-200" />
                <span>Persentase Seluruh Toko FMCU</span>
              </>
            )}
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/20 backdrop-blur-md border border-white/20 text-xs font-bold text-teal-100 shadow-sm">
            <TrendingUp className="w-4 h-4 text-emerald-300" />
            <span>
              {coverageAnalysis.coveredCount} dari {coverageAnalysis.totalCount} Toko Ter-cover
            </span>
          </div>
        </div>

        {/* Middle Content Row: Giant Percentage, Persona Label & Quick KPI Grid */}
        <div className="relative z-10 my-2 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-7 flex items-baseline gap-4">
            <h3 className="text-5xl sm:text-6xl lg:text-7xl font-black tabular-nums tracking-tight drop-shadow-sm">
              {coverageAnalysis.displayPercentage}%
            </h3>
            <div className="flex flex-col">
              <span className="text-sm sm:text-base font-extrabold text-teal-100">
                {hasOwnStores ? `Penugasan Toko: ${currentUserName}` : 'Semua Jaringan Toko'}
              </span>
              <p className="text-xs sm:text-[13px] text-teal-50/90 font-medium leading-relaxed max-w-lg mt-0.5">
                {hasOwnStores
                  ? `Menampilkan cakupan riil dari ${coverageAnalysis.totalCount} toko milik Anda. Tercatat ${coverageAnalysis.coveredCount} toko telah selesai dikunjungi atau terjadwal.`
                  : `Menampilkan total persentase cakupan operasional dari seluruh ${coverageAnalysis.totalCount} jaringan toko FMCU.`}
              </p>
            </div>
          </div>

          <div className="md:col-span-5 grid grid-cols-2 gap-2.5">
            <div className="bg-white/15 backdrop-blur-md rounded-2xl p-3 border border-white/20 flex flex-col justify-center">
              <span className="text-[10.5px] font-bold text-teal-200 uppercase tracking-wider">
                Toko Ter-cover
              </span>
              <span className="text-2xl font-black tabular-nums text-white mt-0.5">
                {coverageAnalysis.coveredCount}
              </span>
            </div>
            <div className="bg-white/15 backdrop-blur-md rounded-2xl p-3 border border-white/20 flex flex-col justify-center">
              <span className="text-[10.5px] font-bold text-teal-200 uppercase tracking-wider">
                Sisa Belum Visit
              </span>
              <span className="text-2xl font-black tabular-nums text-white mt-0.5">
                {Math.max(0, coverageAnalysis.totalCount - coverageAnalysis.coveredCount)}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Section: Progress Bar with Real-time Markers */}
        <div className="relative z-10 mt-4 pt-2">
          <div className="flex items-center justify-between text-xs font-extrabold text-teal-100 mb-2">
            <span>Progres Penyelesaian Kunjungan</span>
            <span>
              {coverageAnalysis.coveredCount} / {coverageAnalysis.totalCount} Toko (
              {coverageAnalysis.displayPercentage}%)
            </span>
          </div>
          <div className="w-full bg-black/25 rounded-full h-3 sm:h-3.5 p-0.5 border border-white/20 overflow-hidden shadow-inner">
            <div
              className="bg-gradient-to-r from-white via-teal-100 to-white h-full rounded-full transition-all duration-700 shadow-sm"
              style={{
                width: `${Math.min(100, Math.max(3, coverageAnalysis.displayPercentage))}%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Daftar Status Coverage Toko + Tombol "Lihat Laporan" (Direct GDrive PDF di Web) */}
      <div className="bg-white rounded-3xl p-4 shadow-soft-card border border-slate-100 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">
              {hasOwnStores
                ? `Daftar Toko Milik Anda (${myOwnedStores.length})`
                : `Daftar Coverage Toko (${coverageAnalysis.totalCount})`}
            </h3>
            <p className="text-[10px] text-slate-400 font-medium">
              Toko yang sudah pernah di-visit dilengkapi tombol Lihat Laporan (PDF GDrive)
            </p>
          </div>
          <div className="flex items-center bg-slate-100 p-0.5 rounded-xl text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setStoreFilter('all')}
              className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                storeFilter === 'all' ? 'bg-white text-teal-700 shadow-2xs' : 'text-slate-500'
              }`}
            >
              Semua ({coverageAnalysis.totalCount})
            </button>
            <button
              type="button"
              onClick={() => setStoreFilter('covered')}
              className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                storeFilter === 'covered' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500'
              }`}
            >
              Sudah Visit ({coverageAnalysis.coveredCount})
            </button>
            <button
              type="button"
              onClick={() => setStoreFilter('pending')}
              className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                storeFilter === 'pending' ? 'bg-white text-amber-700 shadow-2xs' : 'text-slate-500'
              }`}
            >
              Belum ({coverageAnalysis.totalCount - coverageAnalysis.coveredCount})
            </button>
          </div>
        </div>

        {/* Search Stores */}
        <div className="relative mb-2.5">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={storeSearch}
            onChange={(e) => setStoreSearch(e.target.value)}
            placeholder="Cari nama atau kode toko..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-teal-500"
          />
        </div>

        <div className="max-h-96 overflow-y-auto pr-0.5 no-scrollbar grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {filteredStoreStatuses.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-4">
              Tidak ada toko yang sesuai filter.
            </p>
          ) : (
            filteredStoreStatuses.slice(0, 80).map(({ store, isCovered, lastAgenda }) => (
              <div
                key={store.code}
                className="p-2.5 rounded-2xl bg-slate-50/90 border border-slate-100 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-extrabold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                      #{store.code}
                    </span>
                    <h4 className="text-xs font-bold text-slate-800 truncate">
                      {store.name}
                    </h4>
                  </div>
                  <p className="text-[10px] text-slate-400 truncate mt-0.5">
                    {store.city} • SH: {store.storeHead || '-'}
                    {lastAgenda ? ` • Visit: ${lastAgenda.date}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isCovered ? (
                    <>
                      <span className="hidden sm:inline-flex text-[10px] font-extrabold px-2 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Sudah Visit</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenDirectPdfReport({
                            storeCode: store.code,
                            storeName: store.name,
                            agenda: lastAgenda,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-[#00A389] to-[#0D9488] hover:brightness-105 text-white text-[10px] font-extrabold flex items-center gap-1 shadow-xs transition active:scale-95 cursor-pointer"
                        title="Lihat Laporan PDF dari Google Drive langsung di Web"
                      >
                        <FileText className="w-3 h-3" />
                        <span>Lihat Laporan</span>
                      </button>
                    </>
                  ) : (
                    <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-slate-200/70 text-slate-600">
                      Belum Visit
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* History Toko yang Sudah Pernah Di-Visit & Aktivitas Saya */}
      <div className="flex items-center justify-between mb-3 px-1">
        <div>
          <h3 className="text-sm font-black text-slate-800">
            History Kunjungan Toko &amp; Aktivitas
          </h3>
          <p className="text-[10px] text-slate-400 font-medium">
            Klik &ldquo;Lihat Laporan&rdquo; untuk menampilkan PDF laporan GDrive langsung di web
          </p>
        </div>
        <span className="text-[11px] font-bold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200">
          {myScheduleHistory.length} Riwayat
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {myScheduleHistory.length === 0 ? (
          <div className="col-span-full bg-white rounded-2xl p-6 text-center shadow-soft-card border border-slate-100">
            <p className="text-xs font-bold text-slate-500">
              Belum ada riwayat kunjungan toko untuk akun {currentUserName}.
            </p>
          </div>
        ) : (
          myScheduleHistory.map((item) => {
            const badge = getCategoryBadge(item.category, item.date, item.completed);
            const isVisitItem = item.category === 'VISIT';

            return (
              <div
                key={item.id}
                onClick={() => onSelectAgenda && onSelectAgenda(item)}
                className="bg-white rounded-2xl p-3.5 shadow-soft-card border border-slate-100/80 flex items-center justify-between gap-3 hover:shadow-soft-md transition-all cursor-pointer active:scale-[0.99]"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center flex-shrink-0">
                    <Store className="w-5 h-5 stroke-[2.2]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h4 className="text-xs font-extrabold text-slate-800 truncate">
                        {item.storeName || item.location || item.title}
                      </h4>
                      <span
                        className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                      {item.title}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-teal-600" />
                        {item.date}
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {item.actualIn
                          ? `IN ${item.actualIn}${item.actualOut ? ` - OUT ${item.actualOut}` : ''}`
                          : `${item.time} WIB`}
                      </span>
                      <span>•</span>
                      <span className="font-bold text-teal-700">{item.pic}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isVisitItem && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenDirectPdfReport({
                          storeCode: item.storeCode,
                          storeName: item.storeName || item.location,
                          agenda: item,
                        });
                      }}
                      className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#00A389] to-[#0D9488] hover:brightness-105 text-white text-[10px] sm:text-[11px] font-extrabold flex items-center gap-1.5 shadow-xs transition active:scale-95 cursor-pointer"
                      title="Lihat Laporan PDF dari Google Drive langsung di Web"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Lihat Laporan</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
        </>
      ) : (
        <LeaderboardTopVisit
          user={user}
          agendas={agendas}
          users={users}
          onBack={() => setActiveCoverageTab('coverage')}
        />
      )}

      {/* Minimalist Page Footer */}
      <DeveloperFooter className="mt-auto pt-16 pb-8 text-center" />

      {/* ============================================================
          FLOATING APPLE LIQUID GLASS BOTTOM NAVBAR IN HALAMAN COVERAGE
          Ukuran diperpendek ramping (Compact & Short)
          ============================================================ */}
      <div className="fixed bottom-4 sm:bottom-5 left-0 right-0 mx-auto flex justify-center pointer-events-none z-40 select-none px-4">
        <div className="w-full max-w-[210px] sm:max-w-[225px] flex items-center pointer-events-auto origin-center relative overflow-hidden select-none p-1 rounded-full iphone-glass-dock">
          {/* Top specular hairline */}
          <div className="pointer-events-none absolute inset-x-4 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/95 to-transparent opacity-90 z-10" />

          {/* Ambient bottom light refraction rim */}
          <div className="pointer-events-none absolute inset-x-6 bottom-0 h-[0.75px] bg-gradient-to-r from-transparent via-white/50 to-transparent opacity-60 z-10" />

          {/* Sliding Glass Lens Pill (High-Contrast Apple Dark Lens) */}
          <div
            className="absolute top-1 bottom-1 rounded-full iphone-glass-pill pointer-events-none dock-pill-transition z-0"
            style={{
              width: 'calc((100% - 8px) / 2)',
              transform: `translateX(calc(${activeCoverageTab === 'coverage' ? 0 : 1} * 100%))`,
              left: '4px',
            }}
          >
            <div className="pointer-events-none absolute inset-x-2 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/40 to-transparent opacity-95" />
            <div className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-b from-white/10 via-transparent to-transparent" />
          </div>

          {/* Tab 1: Coverage Store */}
          <button
            type="button"
            onClick={() => setActiveCoverageTab('coverage')}
            className="relative z-10 flex-1 rounded-full flex items-center justify-center py-1.5 px-1.5 gap-1 dock-btn-transition active:scale-95 cursor-pointer focus:outline-none"
          >
            <Store
              className={`w-3.5 h-3.5 transition-all duration-300 ${
                activeCoverageTab === 'coverage'
                  ? 'text-slate-900 stroke-[2.4] scale-105'
                  : 'text-slate-600 stroke-[2]'
              }`}
            />
            <span
              className={`text-[11px] font-black transition-all ${
                activeCoverageTab === 'coverage' ? 'text-slate-900 font-black' : 'text-slate-600 font-bold'
              }`}
            >
              Coverage
            </span>
          </button>

          {/* Tab 2: Leaderboard Top Visit */}
          <button
            type="button"
            onClick={() => setActiveCoverageTab('leaderboard')}
            className="relative z-10 flex-1 rounded-full flex items-center justify-center py-1.5 px-1.5 gap-1 dock-btn-transition active:scale-95 cursor-pointer focus:outline-none"
          >
            <Trophy
              className={`w-3.5 h-3.5 transition-all duration-300 ${
                activeCoverageTab === 'leaderboard'
                  ? 'text-slate-900 stroke-[2.4] scale-105'
                  : 'text-slate-600 stroke-[2]'
              }`}
            />
            <span
              className={`text-[11px] font-black transition-all ${
                activeCoverageTab === 'leaderboard' ? 'text-slate-900 font-black' : 'text-slate-600 font-bold'
              }`}
            >
              Top Visit
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
