import React, { useState, useRef } from 'react';
import {
  X,
  FileSpreadsheet,
  UploadCloud,
  CheckCircle2,
  Calendar,
  Store,
  Users,
  Clock,
  Layers,
  Sparkles,
  ArrowRight,
  Filter,
  Search,
  Check,
  AlertTriangle,
  RotateCw
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { ScheduleAgenda, User } from '../types';
import {
  ExcelWorkbookParseResult,
  parseScheduleExcelFile,
} from '../services/scheduleExcelService';
import type { CloudSyncResult } from '../services/cloudScheduleSyncService';

interface ExcelScheduleUploadModalProps {
  existingUsers: User[];
  currentAgendasCount: number;
  onClose: () => void;
  onImportSuccess: (
    updatedUsers: User[],
    newAgendas: ScheduleAgenda[],
    mode: 'merge' | 'replace',
    summaryMessage: string
  ) => Promise<CloudSyncResult | boolean | void> | CloudSyncResult | boolean | void;
}

export const ExcelScheduleUploadModal: React.FC<ExcelScheduleUploadModalProps> = ({
  existingUsers,
  currentAgendasCount,
  onClose,
  onImportSuccess,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [parseResult, setParseResult] = useState<ExcelWorkbookParseResult | null>(null);
  const [selectedSheetMode, setSelectedSheetMode] = useState<string>('AUTO');
  const [previewFilter, setPreviewFilter] = useState<'all' | 'visit' | 'nso' | 'non-store' | 'off'>('all');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<{
    ok: boolean;
    queuedOffline?: boolean;
    title: string;
    detail: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleProcessFile = async (file: File, sheetChoice = 'AUTO') => {
    setSelectedFile(file);
    setIsParsing(true);
    setErrorMessage(null);
    setSaveFeedback(null);

    try {
      const res = await parseScheduleExcelFile(file, existingUsers, sheetChoice);
      setParseResult(res);
      setSelectedSheetMode(res.resolvedSheetMode);
      confetti({ particleCount: 30, spread: 50, origin: { y: 0.6 } });
    } catch (err: any) {
      console.error('Excel Parsing Error:', err);
      setErrorMessage(
        err?.message || 'Gagal mengekstrak berkas Excel. Pastikan format kolom sesuai template (7 kolom standar atau 8 kolom dengan Job Title: Nama, [Job Title], Start Date, Start Time, End Date, End Time, Description, Location).'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isSaving) return;
    const file = e.target.files?.[0];
    if (file) {
      handleProcessFile(file, 'AUTO');
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (isSaving) return;
    const file = e.dataTransfer.files?.[0];
    if (file && (file.name.endsWith('.xlsx') || file.name.endsWith('.xls'))) {
      handleProcessFile(file, 'AUTO');
    } else if (file) {
      setErrorMessage('Harap unggah berkas berekstensi .xlsx atau .xls');
    }
  };

  const handleSheetChange = (sheetName: string) => {
    if (isSaving) return;
    setSelectedSheetMode(sheetName);
    if (selectedFile) {
      handleProcessFile(selectedFile, sheetName);
    }
  };

  const handleConfirmImport = async () => {
    if (!parseResult || parseResult.summary.agendas.length === 0 || isSaving) return;

    const { summary } = parseResult;
    const msg = `Berhasil mengimpor ${summary.agendas.length} agenda dari Excel (${summary.sheetName})!`;

    setIsSaving(true);
    setErrorMessage(null);
    setSaveFeedback(null);

    try {
      const res = await onImportSuccess(summary.updatedUsers, summary.agendas, 'merge', msg);

      if (res && typeof res === 'object' && 'ok' in res) {
        const d1Label = res.d1Synced ? 'Cloudflare D1: OK' : 'Cloudflare D1: Gagal/Tertunda';
        const gasLabel = res.gasSynced ? 'GAS Vault: OK' : 'GAS Vault: Gagal/Tertunda';

        if (res.ok && !res.queuedOffline) {
          confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 } });
          setSaveFeedback({
            ok: true,
            title: `Berhasil menyimpan & sinkronisasi ${summary.agendas.length} jadwal ke Cloud!`,
            detail: `${d1Label} • ${gasLabel}`,
          });
          setTimeout(() => {
            onClose();
          }, 1100);
        } else {
          // Saved locally + retry queue active; do NOT auto-close with fake success
          setSaveFeedback({
            ok: false,
            queuedOffline: Boolean(res.queuedOffline),
            title: 'Tersimpan di Perangkat Ini — Sinkronisasi Cloud Belum Selesai',
            detail: `${d1Label} • ${gasLabel}${res.error ? ` (${res.error})` : ''}. Jadwal sudah aktif di tampilan & masuk antrean sinkronisasi otomatis.`,
          });
        }
      } else if (res === false) {
        setErrorMessage('Gagal menyimpan jadwal ke sistem. Silakan coba lagi.');
      } else {
        confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 } });
        onClose();
      }
    } catch (err: any) {
      console.error('Excel Save Error:', err);
      setErrorMessage(err?.message || 'Terjadi kesalahan saat menyimpan jadwal ke Cloud.');
    } finally {
      setIsSaving(false);
    }
  };

  const userRoleByName = React.useMemo(() => {
    const map = new Map<string, string>();
    (parseResult?.summary.updatedUsers || []).forEach((u) => {
      if (u.name && u.role) {
        map.set(u.name.trim().toLowerCase(), u.role);
      }
    });
    return map;
  }, [parseResult]);

  const hasHiddenSheets = (parseResult?.sheetMeta || []).some((m) => m.isHidden);
  const visibleDataSheets = (parseResult?.sheetMeta || []).filter(
    (m) => !m.isHidden && m.dataRowCount > 0
  );

  // Filter agendas for preview table
  const displayedPreviewAgendas = (parseResult?.summary.agendas || []).filter((item) => {
    // Category Filter
    if (previewFilter === 'visit' && item.category !== 'VISIT') return false;
    if (previewFilter === 'nso' && item.category !== 'NSO') return false;
    if (previewFilter === 'off' && item.category !== 'OFF' && item.category !== 'CUTI') return false;
    if (
      previewFilter === 'non-store' &&
      (item.category === 'VISIT' || item.category === 'NSO' || item.category === 'OFF' || item.category === 'CUTI')
    )
      return false;

    // Search query
    if (searchFilter.trim()) {
      const q = searchFilter.toLowerCase();
      const matchTitle = item.title.toLowerCase().includes(q);
      const matchLoc = item.location.toLowerCase().includes(q);
      const matchPic = item.pic.toLowerCase().includes(q);
      const matchStore = (item.storeName || '').toLowerCase().includes(q);
      if (!matchTitle && !matchLoc && !matchPic && !matchStore) return false;
    }

    return true;
  });

  return (
    <div className="fixed inset-0 z-[999999] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in select-none">
      <div className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-100 flex flex-col max-h-[92vh] overflow-hidden">
        {/* 1. Header (Liquid Glass Accent) */}
        <header className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black text-slate-800 tracking-tight truncate">
                  Upload Schedule by Excel
                </h3>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200/80 shrink-0">
                  Auto Extract • Multi-Lokasi
                </span>
              </div>
              <p className="text-xs text-slate-400 font-medium truncate">
                Membaca jadwal 7 kolom &amp; 8 kolom (+ Job Title), auto klasifikasi nama, tanggal, jam 24H, dan toko
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-200/70 hover:bg-slate-300 text-slate-600 flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
            title="Tutup Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* 2. Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* A. Dropzone Upload Box */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDrop={handleDrop}
            onClick={() => !isSaving && fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-3xl p-6 sm:p-8 text-center transition-all group ${
              isSaving ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
            } ${
              selectedFile
                ? 'border-teal-500 bg-teal-50/30'
                : 'border-slate-300 hover:border-teal-400 bg-slate-50/60 hover:bg-teal-50/20'
            }`}
          >
            <input
              type="file"
              ref={fileInputRef}
              accept=".xlsx,.xls"
              className="hidden"
              onChange={handleFileChange}
            />

            <div className="flex flex-col items-center justify-center gap-2.5">
              <div className="w-14 h-14 rounded-3xl bg-white text-teal-600 shadow-md border border-slate-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                {isParsing ? (
                  <RotateCw className="w-7 h-7 text-teal-500 animate-spin" />
                ) : (
                  <UploadCloud className="w-7 h-7 text-teal-600" />
                )}
              </div>

              {selectedFile ? (
                <div>
                  <h4 className="font-extrabold text-sm text-slate-800 flex items-center justify-center gap-2">
                    <span>{selectedFile.name}</span>
                    <span className="text-[10px] font-bold text-teal-700 bg-teal-100 px-2 py-0.5 rounded-full">
                      {(selectedFile.size / 1024).toFixed(1)} KB
                    </span>
                  </h4>
                  <p className="text-xs text-teal-600 font-semibold mt-1">
                    Klik atau drag berkas baru jika ingin mengganti file
                  </p>
                </div>
              ) : (
                <div>
                  <h4 className="font-extrabold text-sm text-slate-800">
                    Klik untuk memilih berkas Excel atau Drag & Drop di sini
                  </h4>
                  <p className="text-xs text-slate-400 font-medium mt-1">
                    Mendukung template Excel (.xlsx / .xls) format 7 kolom maupun 8 kolom (+ Job Title) &amp; multi-sheet
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Error Message */}
          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2.5 animate-in fade-in">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Save & Cloud Sync Feedback */}
          {saveFeedback && (
            <div
              className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 animate-in fade-in ${
                saveFeedback.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              {saveFeedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <p className="font-black">{saveFeedback.title}</p>
                <p className="font-medium opacity-90">{saveFeedback.detail}</p>
              </div>
            </div>
          )}

          {/* B. Sheet Selector (Jika Workbook memiliki lebih dari 1 sheet) */}
          {parseResult && parseResult.availableSheets.length > 0 && (
            <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="font-extrabold text-slate-700 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-teal-600" />
                  <span>Pilih Periode Sheet Excel:</span>
                </span>
                <span className="text-slate-400 font-medium">
                  {parseResult.availableSheets.length} sheet terdeteksi
                  {hasHiddenSheets && visibleDataSheets.length > 0
                    ? ` (${visibleDataSheets.length} aktif)`
                    : ''}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {hasHiddenSheets && visibleDataSheets.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleSheetChange('VISIBLE')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer ${
                      selectedSheetMode === 'VISIBLE'
                        ? 'bg-teal-600 text-white shadow-sm'
                        : 'bg-white text-slate-700 border border-teal-200 hover:bg-teal-50'
                    }`}
                  >
                    ✨ Sheet Aktif ({visibleDataSheets.map((s) => s.name).join(', ')})
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleSheetChange('ALL')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer ${
                    selectedSheetMode === 'ALL'
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  📚 Semua Sheet ({parseResult.availableSheets.length})
                </button>

                {parseResult.availableSheets.map((sName) => {
                  const meta = parseResult.sheetMeta?.find((m) => m.name === sName);
                  return (
                    <button
                      key={sName}
                      type="button"
                      onClick={() => handleSheetChange(sName)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer inline-flex items-center gap-1.5 ${
                        selectedSheetMode === sName
                          ? 'bg-teal-600 text-white shadow-sm'
                          : meta?.isHidden
                          ? 'bg-slate-100/80 text-slate-500 border border-slate-200 hover:bg-slate-200/70'
                          : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span>{sName}</span>
                      {meta?.hasJobTitle && (
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded-full font-extrabold ${
                            selectedSheetMode === sName
                              ? 'bg-white/20 text-white'
                              : 'bg-indigo-50 text-indigo-700 border border-indigo-200/80'
                          }`}
                        >
                          8 Kol
                        </span>
                      )}
                      {meta?.isHidden && (
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold ${
                            selectedSheetMode === sName
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-200/80 text-slate-500'
                          }`}
                        >
                          Hidden
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {hasHiddenSheets && selectedSheetMode === 'VISIBLE' && (
                <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-amber-900">
                  <span>
                    <b>Sheet tersembunyi terdeteksi:</b>{' '}
                    {(parseResult.sheetMeta || [])
                      .filter((m) => m.isHidden && m.dataRowCount > 0)
                      .map((m) => m.name)
                      .join(', ') || 'sheet minggu sebelumnya'}
                    . Jika ingin sekaligus memulihkan jadwal minggu/bulan sebelumnya dari file ini, pilih <b>Semua Sheet</b>.
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSheetChange('ALL')}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] shrink-0 self-start sm:self-center cursor-pointer transition"
                  >
                    Pilih Semua Sheet
                  </button>
                </div>
              )}
            </div>
          )}

          {/* C. Live Summary Statistik Ekstraksi */}
          {parseResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {/* 1. Total Agenda */}
                <div className="p-3.5 rounded-2xl bg-teal-50/70 border border-teal-200/80 flex flex-col justify-between">
                  <span className="text-[10px] font-extrabold text-teal-700 uppercase tracking-wider">
                    Total Agenda
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-2xl font-black text-teal-900">
                      {parseResult.summary.stats.totalRows}
                    </span>
                    <span className="text-[11px] font-bold text-teal-600">item</span>
                  </div>
                </div>

                {/* 2. Visit Store */}
                <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 flex flex-col justify-between">
                  <span className="text-[10px] font-extrabold text-emerald-700 uppercase tracking-wider flex items-center gap-1">
                    <Store className="w-3 h-3" />
                    <span>Visit Store</span>
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-2xl font-black text-emerald-900">
                      {parseResult.summary.stats.visitCount}
                    </span>
                    <span className="text-[11px] font-bold text-emerald-600">toko</span>
                  </div>
                </div>

                {/* 3. NSO Store */}
                <div className="p-3.5 rounded-2xl bg-purple-50/70 border border-purple-200/80 flex flex-col justify-between">
                  <span className="text-[10px] font-extrabold text-purple-700 uppercase tracking-wider">
                    NSO / Reopening
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-2xl font-black text-purple-900">
                      {parseResult.summary.stats.nsoCount}
                    </span>
                    <span className="text-[11px] font-bold text-purple-600">toko</span>
                  </div>
                </div>

                {/* 4. OFF / Libur Weekend */}
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 flex flex-col justify-between">
                  <span className="text-[10px] font-extrabold text-amber-700 uppercase tracking-wider">
                    OFF / Weekend
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-2xl font-black text-amber-900">
                      {parseResult.summary.stats.offCount + parseResult.summary.stats.cutiCount}
                    </span>
                    <span className="text-[11px] font-bold text-amber-600">hari</span>
                  </div>
                </div>
              </div>

              {/* Info Bar Klasifikasi Nama & Toko */}
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between text-xs gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Users className="w-4 h-4 text-slate-500" />
                  <span className="text-slate-600 font-medium">
                    PIC Terdeteksi:{' '}
                    <strong className="text-slate-900 font-black">
                      {parseResult.summary.stats.matchedUsersCount} Karyawan
                    </strong>
                    {parseResult.summary.newUsersCount > 0 && (
                      <span className="ml-1 text-[10px] text-teal-700 bg-teal-100 px-2 py-0.5 rounded-full font-bold">
                        +{parseResult.summary.newUsersCount} Baru
                      </span>
                    )}
                    {(parseResult.summary.updatedRolesCount || 0) > 0 && (
                      <span className="ml-1 text-[10px] text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full font-bold">
                        {parseResult.summary.updatedRolesCount} Job Title Sinkron
                      </span>
                    )}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {parseResult.summary.detectedFormat && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700">
                      {parseResult.summary.detectedFormat === '8-col'
                        ? 'Format 8 Kolom (+ Job Title)'
                        : parseResult.summary.detectedFormat === 'mixed'
                        ? 'Format Campuran (7 & 8 Kolom)'
                        : 'Format 7 Kolom Standar'}
                    </span>
                  )}
                  <Store className="w-4 h-4 text-slate-500" />
                  <span className="text-slate-600 font-medium">
                    Toko Cocok Master:{' '}
                    <strong className="text-slate-900 font-black">
                      {parseResult.summary.stats.matchedStoresCount} Toko
                    </strong>
                  </span>
                </div>
              </div>

              {/* D. Filter Preview Tab & Search Bar */}
              <div className="space-y-2 pt-1">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  {/* Category Pills */}
                  <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
                    {[
                      { id: 'all', label: 'Semua' },
                      { id: 'visit', label: `Visit Store (${parseResult.summary.stats.visitCount})` },
                      { id: 'nso', label: `NSO (${parseResult.summary.stats.nsoCount})` },
                      { id: 'non-store', label: `Non-Store (${parseResult.summary.stats.nonStoreAgendaCount})` },
                      { id: 'off', label: `OFF (${parseResult.summary.stats.offCount})` },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPreviewFilter(tab.id as any)}
                        className={`px-2.5 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                          previewFilter === tab.id
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Mini Search */}
                  <div className="relative w-full sm:w-48">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Cari agenda / nama..."
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      className="w-full pl-8 pr-3 py-1 bg-slate-100 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                  </div>
                </div>

                {/* E. Preview Table Box */}
                <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-56 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-100 text-slate-500 font-extrabold text-[10px] uppercase sticky top-0 z-10">
                      <tr>
                        <th className="py-2 px-3">Tanggal & Jam</th>
                        <th className="py-2 px-3">Nama (PIC)</th>
                        <th className="py-2 px-3">Kategori</th>
                        <th className="py-2 px-3">Lokasi / Toko</th>
                        <th className="py-2 px-3">Deskripsi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                      {displayedPreviewAgendas.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-400 text-xs">
                            Tidak ada agenda yang cocok dengan filter preview ini.
                          </td>
                        </tr>
                      ) : (
                        displayedPreviewAgendas.slice(0, 250).map((ag, i) => (
                          <tr key={ag.id || i} className="hover:bg-slate-50 transition-colors">
                            <td className="py-2 px-3 whitespace-nowrap font-bold text-slate-900">
                              <div>{ag.date}</div>
                              <div className="text-[10px] text-slate-400">
                                {ag.time} - {ag.endTime || '17:30'}
                              </div>
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap font-bold text-slate-800">
                              <div>{ag.pic}</div>
                              {userRoleByName.get(ag.pic.trim().toLowerCase()) && (
                                <div className="text-[10px] font-medium text-indigo-600">
                                  {userRoleByName.get(ag.pic.trim().toLowerCase())}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span
                                className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                  ag.category === 'VISIT'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : ag.category === 'NSO'
                                    ? 'bg-purple-100 text-purple-800'
                                    : ag.category === 'OFF' || ag.category === 'CUTI'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-teal-100 text-teal-800'
                                }`}
                              >
                                {ag.category}
                              </span>
                            </td>
                            <td className="py-2 px-3 font-semibold text-slate-800 max-w-[160px] truncate">
                              {ag.storeName || ag.location}
                            </td>
                            <td className="py-2 px-3 text-slate-600 max-w-[200px] truncate">
                              {ag.title}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {displayedPreviewAgendas.length > 250 && (
                  <p className="text-[10px] text-slate-400 text-right pr-1">
                    Menampilkan 250 dari {displayedPreviewAgendas.length} agenda preview
                  </p>
                )}
              </div>

              {/* F. Auto-Merge Aman by Tanggal, Bulan & Tahun */}
              {(() => {
                const uniqueDates = Array.from(
                  new Set(
                    (parseResult?.summary.agendas || [])
                      .map((a) => String(a.date || '').slice(0, 10))
                      .filter(Boolean)
                  )
                ).sort();
                const dateRangeText =
                  uniqueDates.length > 1
                    ? `${uniqueDates[0]} s/d ${uniqueDates[uniqueDates.length - 1]} (${uniqueDates.length} hari)`
                    : uniqueDates[0] || '-';
                return (
                  <div className="p-3.5 bg-emerald-50/70 rounded-2xl border border-emerald-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-extrabold text-emerald-900 block">
                          Auto-Merge Aktif (Sesuai Tanggal, Bulan &amp; Tahun)
                        </span>
                        <span className="text-[11px] text-emerald-800/80">
                          Hanya memperbarui jadwal pada tanggal &amp; PIC yang ada di file ini ({dateRangeText}). Jadwal tanggal, bulan, dan tahun sebelumnya tetap tersimpan aman dan tidak akan tertimpa hilang.
                        </span>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-xl bg-emerald-600 text-white font-black text-[10px] shrink-0 self-start sm:self-center">
                      Auto-Merge Aman
                    </span>
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* 3. Footer Action */}
        <footer className="px-5 sm:px-6 py-3.5 border-t border-slate-100 flex items-center justify-between bg-slate-50/90 shrink-0">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saveFeedback && !saveFeedback.ok ? 'Tutup' : 'Batal'}
          </button>

          <button
            type="button"
            disabled={!parseResult || parseResult.summary.agendas.length === 0 || isSaving || isParsing}
            onClick={handleConfirmImport}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white text-xs sm:text-sm font-black shadow-lg shadow-teal-500/25 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 transition active:scale-95 cursor-pointer"
          >
            {isSaving ? (
              <>
                <RotateCw className="w-4 h-4 animate-spin" />
                <span>Menyimpan &amp; Sinkronisasi ke Cloud...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4 stroke-[3]" />
                <span>Terapkan {parseResult?.summary.agendas.length || 0} Jadwal ke Web</span>
              </>
            )}
          </button>
        </footer>
      </div>
    </div>
  );
};
