import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Mail,
  Send,
  X,
  Paperclip,
  FileText,
  FileSpreadsheet,
  Images,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Sparkles,
  Eye,
  Edit3,
  Copy,
  Check,
  Settings2,
  ShieldCheck,
  Download,
  RefreshCw,
  Plus,
  Info,
  Clock,
  Lock,
  Unlock,
} from 'lucide-react';
import { VisitReportData } from '../../types/visitReport';
import { GDriveSyncResult } from '../../services/pdfGeneratorService';
import {
  VISIT_EMAIL_FROM_ADDRESS,
  VISIT_EMAIL_TRIAL_RECIPIENT,
  VISIT_EMAIL_DEFAULT_TRIAL_MODE,
  MAX_EMAIL_ATTACHMENT_BYTES,
  VISIT_EMAIL_GAS_SCRIPT_SNIPPET,
  EmailTemplatePreset,
  PreparedEmailAttachment,
  VisitEmailBackendStatus,
  VisitEmailSendResult,
  buildVisitEmailDraft,
  buildVisitEmailHtml,
  checkVisitEmailBackendStatus,
  extractVisitFindingsSummary,
  formatFileSize,
  getConfiguredVisitEmailGasUrl,
  getLastSentEmailForReport,
  isValidEmailAddress,
  isValidGasWebAppUrl,
  normalizeEmailList,
  prepareCaExcelAttachment,
  preparePdfReportAttachment,
  prepareQscPdfAttachment,
  resolveVisitEmailGasUrl,
  resolveVisitRecipientHints,
  sendVisitReportEmail,
  setConfiguredVisitEmailGasUrl,
} from '../../services/visitEmailService';

interface VisitEmailComposerModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: VisitReportData;
  syncResult?: GDriveSyncResult | null;
  cachedPdfBlob?: Blob | null;
  onEmailSent?: (result: VisitEmailSendResult) => void;
}

const TEMPLATE_PRESETS: { id: EmailTemplatePreset; label: string; desc: string }[] = [
  { id: 'ringkas', label: 'Standar QSC', desc: 'Format ringkas QSC & komitmen perbaikan nyata' },
  { id: 'formal', label: 'Dengan Poin Temuan', desc: 'Menampilkan garis besar temuan & link CA' },
  { id: 'followup', label: 'Follow-Up CA', desc: 'Pengingat singkat tindak lanjut & batas waktu CA' },
];

export const VisitEmailComposerModal: React.FC<VisitEmailComposerModalProps> = ({
  isOpen,
  onClose,
  data,
  syncResult,
  cachedPdfBlob,
  onEmailSent,
}) => {
  // Trial Mode (default ON: regional.bestie -> regional.bestie)
  const [trialMode, setTrialMode] = useState<boolean>(VISIT_EMAIL_DEFAULT_TRIAL_MODE);
  const [showProdConfirm, setShowProdConfirm] = useState<boolean>(false);

  // Email Compose Fields
  const [toList, setToList] = useState<string[]>([VISIT_EMAIL_TRIAL_RECIPIENT]);
  const [toInput, setToInput] = useState<string>('');
  const [ccList, setCcList] = useState<string[]>([]);
  const [ccInput, setCcInput] = useState<string>('');
  const [fieldWarning, setFieldWarning] = useState<string>('');

  const [preset, setPreset] = useState<EmailTemplatePreset>('ringkas');
  const [subject, setSubject] = useState<string>('');
  const [body, setBody] = useState<string>('');
  const [includeSummaryTable, setIncludeSummaryTable] = useState<boolean>(false);
  const [editorTab, setEditorTab] = useState<'edit' | 'preview'>('edit');

  // Auto-Attachments State
  const [pdfAttachment, setPdfAttachment] = useState<PreparedEmailAttachment | null>(null);
  const [caAttachment, setCaAttachment] = useState<PreparedEmailAttachment | null>(null);
  const [qscAttachment, setQscAttachment] = useState<PreparedEmailAttachment | null>(null);
  const [includePdf, setIncludePdf] = useState<boolean>(true);
  const [includeCaExcel, setIncludeCaExcel] = useState<boolean>(true);
  const [includeQscPdf, setIncludeQscPdf] = useState<boolean>(false);
  const [loadingPdfAtt, setLoadingPdfAtt] = useState<boolean>(false);
  const [loadingCaAtt, setLoadingCaAtt] = useState<boolean>(false);
  const [loadingQscAtt, setLoadingQscAtt] = useState<boolean>(false);
  const [attachmentError, setAttachmentError] = useState<string>('');

  // Backend GAS Connection State
  const [gasUrl, setGasUrl] = useState<string>(() => getConfiguredVisitEmailGasUrl());
  const [gasUrlDraft, setGasUrlDraft] = useState<string>(() => getConfiguredVisitEmailGasUrl());
  const [backendStatus, setBackendStatus] = useState<VisitEmailBackendStatus | null>(null);
  const [isCheckingBackend, setIsCheckingBackend] = useState<boolean>(false);
  const [showSetupPanel, setShowSetupPanel] = useState<boolean>(false);
  const [copiedScript, setCopiedScript] = useState<boolean>(false);
  const [copiedBody, setCopiedBody] = useState<boolean>(false);

  // Sending & Result State
  const [isSending, setIsSending] = useState<boolean>(false);
  const [sendStageText, setSendStageText] = useState<string>('');
  const [sendError, setSendError] = useState<string>('');
  const [sendResult, setSendResult] = useState<VisitEmailSendResult | null>(null);

  const createdBlobUrlsRef = useRef<string[]>([]);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const latestDataRef = useRef<VisitReportData>(data);
  const latestSyncResultRef = useRef<GDriveSyncResult | null | undefined>(syncResult);
  const latestCachedPdfBlobRef = useRef<Blob | null | undefined>(cachedPdfBlob);

  latestDataRef.current = data;
  latestSyncResultRef.current = syncResult;
  latestCachedPdfBlobRef.current = cachedPdfBlob;

  const findings = useMemo(() => extractVisitFindingsSummary(data), [data]);
  const recipientHints = useMemo(() => resolveVisitRecipientHints(data), [data]);
  const lastSentLog = useMemo(() => getLastSentEmailForReport(data), [data, sendResult]);
  const hasQscSheetPhoto = Boolean(data.qscSheetPhoto || data.qscSheetTop || data.qscSheetBottom);

  // Selected attachments currently active
  const activeAttachments = useMemo(() => {
    const list: PreparedEmailAttachment[] = [];
    if (includePdf && pdfAttachment) list.push(pdfAttachment);
    if (includeCaExcel && caAttachment) list.push(caAttachment);
    if (includeQscPdf && qscAttachment) list.push(qscAttachment);
    return list;
  }, [includePdf, pdfAttachment, includeCaExcel, caAttachment, includeQscPdf, qscAttachment]);

  const totalAttachmentBytes = useMemo(
    () => activeAttachments.reduce((acc, item) => acc + (item.sizeBytes || 0), 0),
    [activeAttachments]
  );

  const isOverAttachmentLimit = totalAttachmentBytes > MAX_EMAIL_ATTACHMENT_BYTES;

  // Live HTML preview generated from current edited body + report findings + corporate CA button
  const htmlPreview = useMemo(() => {
    return buildVisitEmailHtml({
      report: data,
      plainBody: body,
      trialMode,
      attachedFileNames: activeAttachments.map((a) => a.fileName),
      includeSummaryTable,
      syncResult,
    });
  }, [data, body, trialMode, activeAttachments, includeSummaryTable, syncResult]);

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      createdBlobUrlsRef.current.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      });
      createdBlobUrlsRef.current = [];
    };
  }, []);

  // Initialize Draft, Backend Status, and Auto-Attachments ONCE per modal open
  // (immune to background GPS/attendance object identity ticks from parent VisitReportForm)
  useEffect(() => {
    if (!isOpen) {
      setShowProdConfirm(false);
      return;
    }

    let cancelled = false;
    const currentData = latestDataRef.current;
    const currentSyncResult = latestSyncResultRef.current;
    const currentCachedBlob = latestCachedPdfBlobRef.current;

    setSendError('');
    setFieldWarning('');
    setSendResult(null);
    setEditorTab('edit');

    // 1. Auto-generate subject & body from current Visit findings
    const draft = buildVisitEmailDraft(currentData, {
      preset,
      trialMode,
      syncResult: currentSyncResult,
    });
    setSubject(draft.subject);
    setBody(draft.body);

    // 2. Resolve & verify Email GAS Backend
    const initBackend = async () => {
      setIsCheckingBackend(true);
      try {
        const resolvedUrl = await resolveVisitEmailGasUrl();
        if (cancelled) return;
        if (resolvedUrl) {
          setGasUrl(resolvedUrl);
          setGasUrlDraft(resolvedUrl);
          const status = await checkVisitEmailBackendStatus(resolvedUrl);
          if (cancelled) return;
          setBackendStatus(status);
          if (!status.emailSenderReady) {
            setShowSetupPanel(true);
          }
        } else {
          setBackendStatus(null);
          setShowSetupPanel(true);
        }
      } finally {
        if (!cancelled) setIsCheckingBackend(false);
      }
    };
    initBackend();

    // 3. Auto-Prepare BOTH mandatory attachments: PDF Laporan + CA Assignment (.xlsx)
    const prepareMandatoryAttachments = async () => {
      setAttachmentError('');
      setLoadingPdfAtt(true);
      setLoadingCaAtt(true);

      const [pdfRes, caRes] = await Promise.allSettled([
        preparePdfReportAttachment(currentData, currentCachedBlob),
        prepareCaExcelAttachment(currentData),
      ]);

      if (cancelled) return;

      if (pdfRes.status === 'fulfilled') {
        createdBlobUrlsRef.current.push(pdfRes.value.blobUrl);
        setPdfAttachment(pdfRes.value);
      } else {
        console.error('Failed to prepare PDF attachment:', pdfRes.reason);
        setAttachmentError('Sebagian lampiran PDF gagal disiapkan otomatis. Klik Muat Ulang Lampiran.');
      }
      setLoadingPdfAtt(false);

      if (caRes.status === 'fulfilled') {
        createdBlobUrlsRef.current.push(caRes.value.blobUrl);
        setCaAttachment(caRes.value);
      } else {
        console.error('Failed to prepare CA Excel attachment:', caRes.reason);
        setAttachmentError((prev) =>
          prev
            ? prev
            : 'Lampiran CA Assignment (.xlsx) gagal disiapkan otomatis. Klik Muat Ulang Lampiran.'
        );
      }
      setLoadingCaAtt(false);
    };

    prepareMandatoryAttachments();

    return () => {
      cancelled = true;
    };
    // Intentionally keyed ONLY on isOpen so background form updates never disturb typing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Lock body scroll while modal is open
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  // On-demand QSC PDF preparation when user toggles it ON
  const handleToggleQscAttachment = async () => {
    const nextVal = !includeQscPdf;
    setIncludeQscPdf(nextVal);
    if (nextVal && !qscAttachment && hasQscSheetPhoto) {
      setLoadingQscAtt(true);
      try {
        const prepared = await prepareQscPdfAttachment(data);
        if (prepared) {
          createdBlobUrlsRef.current.push(prepared.blobUrl);
          setQscAttachment(prepared);
        } else {
          setIncludeQscPdf(false);
        }
      } catch (err) {
        console.warn('QSC attachment prep error:', err);
        setIncludeQscPdf(false);
      } finally {
        setLoadingQscAtt(false);
      }
    }
  };

  const handleRebuildAttachments = async () => {
    setAttachmentError('');
    setLoadingPdfAtt(true);
    setLoadingCaAtt(true);
    try {
      const [pdfAtt, caAtt] = await Promise.all([
        preparePdfReportAttachment(data, cachedPdfBlob),
        prepareCaExcelAttachment(data),
      ]);
      createdBlobUrlsRef.current.push(pdfAtt.blobUrl, caAtt.blobUrl);
      setPdfAttachment(pdfAtt);
      setCaAttachment(caAtt);
    } catch (err: any) {
      setAttachmentError(err?.message || 'Gagal menyiapkan ulang lampiran.');
    } finally {
      setLoadingPdfAtt(false);
      setLoadingCaAtt(false);
    }
  };

  // Switch template preset & regenerate auto-message
  const handleApplyTemplate = (nextPreset: EmailTemplatePreset, nextTrialMode = trialMode) => {
    setPreset(nextPreset);
    const attachedNames = [
      ...(includePdf && pdfAttachment ? [pdfAttachment.fileName] : []),
      ...(includeCaExcel && caAttachment ? [caAttachment.fileName] : []),
      ...(includeQscPdf && qscAttachment ? [qscAttachment.fileName] : []),
    ];
    const draft = buildVisitEmailDraft(data, {
      preset: nextPreset,
      trialMode: nextTrialMode,
      syncResult,
      attachedFileNames: attachedNames.length > 0 ? attachedNames : undefined,
    });
    setSubject(draft.subject);
    setBody(draft.body);
  };

  // Switch between Trial Mode and Production Mode
  const handleEnableTrialMode = () => {
    setTrialMode(true);
    setShowProdConfirm(false);
    setToList([VISIT_EMAIL_TRIAL_RECIPIENT]);
    setCcList((prev) =>
      prev.filter((addr) => addr.toLowerCase() === VISIT_EMAIL_TRIAL_RECIPIENT.toLowerCase())
    );
    setFieldWarning('');
    setSubject((prev) => (prev && !/\[TRIAL\]/i.test(prev) ? `[TRIAL] ${prev}` : prev));
  };

  const handleConfirmProductionMode = () => {
    setTrialMode(false);
    setShowProdConfirm(false);
    setFieldWarning('');
    // Auto-populate Store Email in To and AM/RM in CC if available
    const prodTo = normalizeEmailList([
      recipientHints.storeEmail || VISIT_EMAIL_TRIAL_RECIPIENT,
    ]);
    const prodCc = normalizeEmailList([
      recipientHints.areaManagerEmail,
      recipientHints.regionalManagerEmail,
    ]);
    setToList(prodTo);
    setCcList(prodCc);
    setSubject((prev) => prev.replace(/^\[TRIAL\]\s*/i, ''));
  };

  // Commit email chip into To or CC
  const commitEmailInput = (target: 'to' | 'cc', rawValue?: string) => {
    const raw = (rawValue !== undefined ? rawValue : target === 'to' ? toInput : ccInput).trim();
    if (!raw) return;

    const parts = raw
      .split(/[,;\s\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const invalid: string[] = [];
    const blockedByTrial: string[] = [];
    const valid: string[] = [];

    parts.forEach((email) => {
      if (!isValidEmailAddress(email)) {
        invalid.push(email);
        return;
      }
      if (trialMode && email.toLowerCase() !== VISIT_EMAIL_TRIAL_RECIPIENT.toLowerCase()) {
        blockedByTrial.push(email);
        return;
      }
      valid.push(email);
    });

    if (valid.length > 0) {
      if (target === 'to') {
        setToList((prev) => normalizeEmailList([...prev, ...valid]));
      } else {
        setCcList((prev) => normalizeEmailList([...prev, ...valid]));
      }
    }

    if (target === 'to') setToInput('');
    else setCcInput('');

    if (blockedByTrial.length > 0) {
      setFieldWarning(
        `Mode Trial aktif: hanya ${VISIT_EMAIL_TRIAL_RECIPIENT} yang diizinkan sebagai tujuan agar tidak salah kirim ke toko (${blockedByTrial.join(
          ', '
        )} diabaikan).`
      );
    } else if (invalid.length > 0) {
      setFieldWarning(`Format alamat email tidak valid: ${invalid.join(', ')}`);
    } else {
      setFieldWarning('');
    }
  };

  const handleRemoveChip = (target: 'to' | 'cc', email: string) => {
    if (target === 'to') {
      // In Trial Mode, keep trial recipient locked in To so user always has valid target
      if (trialMode && toList.length <= 1 && email.toLowerCase() === VISIT_EMAIL_TRIAL_RECIPIENT.toLowerCase()) {
        setFieldWarning(`Pada Mode Trial, penerima To tetap diarahkan ke ${VISIT_EMAIL_TRIAL_RECIPIENT}.`);
        return;
      }
      setToList((prev) => prev.filter((item) => item.toLowerCase() !== email.toLowerCase()));
    } else {
      setCcList((prev) => prev.filter((item) => item.toLowerCase() !== email.toLowerCase()));
    }
    setFieldWarning('');
  };

  const handleQuickAddRecipient = (target: 'to' | 'cc', email: string) => {
    if (!email || !isValidEmailAddress(email)) return;
    if (trialMode && email.toLowerCase() !== VISIT_EMAIL_TRIAL_RECIPIENT.toLowerCase()) {
      setFieldWarning(
        `Mode Trial aktif — nonaktifkan Mode Trial terlebih dahulu untuk menambahkan ${email}.`
      );
      return;
    }
    if (target === 'to') {
      setToList((prev) => normalizeEmailList([...prev, email]));
    } else {
      setCcList((prev) => normalizeEmailList([...prev, email]));
    }
    setFieldWarning('');
  };

  const handleTestAndSaveGasUrl = async () => {
    const trimmed = gasUrlDraft.trim();
    if (!isValidGasWebAppUrl(trimmed)) {
      setBackendStatus({
        ok: false,
        emailSenderReady: false,
        url: trimmed,
        error: 'Format URL harus berupa Google Apps Script Web App (https://script.google.com/macros/s/.../exec).',
      });
      return;
    }

    setIsCheckingBackend(true);
    setSendError('');
    try {
      const status = await checkVisitEmailBackendStatus(trimmed);
      setBackendStatus(status);
      if (status.emailSenderReady) {
        setGasUrl(trimmed);
        setConfiguredVisitEmailGasUrl(trimmed);
        setShowSetupPanel(false);
      }
    } finally {
      setIsCheckingBackend(false);
    }
  };

  const handleCopyGasScript = async () => {
    try {
      await navigator.clipboard.writeText(VISIT_EMAIL_GAS_SCRIPT_SNIPPET);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = VISIT_EMAIL_GAS_SCRIPT_SNIPPET;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2500);
    }
  };

  const handleCopyEmailBody = async () => {
    const fullText = `Subjek: ${subject}\n\n${body}`;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopiedBody(true);
      setTimeout(() => setCopiedBody(false), 2000);
    } catch {}
  };

  const handleDownloadAttachmentPreview = (att: PreparedEmailAttachment) => {
    const a = document.createElement('a');
    a.href = att.blobUrl;
    a.download = att.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSendEmail = async () => {
    setSendError('');

    // Commit any typed-but-not-pressed-Enter text in To/CC inputs
    let effectiveTo = [...toList];
    let effectiveCc = [...ccList];

    if (toInput.trim()) {
      const extra = toInput
        .split(/[,;\s\n]+/)
        .map((s) => s.trim())
        .filter((s) => isValidEmailAddress(s));
      effectiveTo = normalizeEmailList([...effectiveTo, ...extra]);
      setToList(trialMode ? [VISIT_EMAIL_TRIAL_RECIPIENT] : effectiveTo);
      setToInput('');
    }
    if (ccInput.trim()) {
      const extra = ccInput
        .split(/[,;\s\n]+/)
        .map((s) => s.trim())
        .filter((s) => isValidEmailAddress(s));
      effectiveCc = normalizeEmailList([...effectiveCc, ...extra]);
      setCcList(
        trialMode
          ? effectiveCc.filter((x) => x.toLowerCase() === VISIT_EMAIL_TRIAL_RECIPIENT.toLowerCase())
          : effectiveCc
      );
      setCcInput('');
    }

    if (trialMode) {
      effectiveTo = [VISIT_EMAIL_TRIAL_RECIPIENT];
      effectiveCc = effectiveCc.filter(
        (x) => x.toLowerCase() === VISIT_EMAIL_TRIAL_RECIPIENT.toLowerCase()
      );
    }

    if (effectiveTo.length === 0) {
      setSendError('Minimal satu alamat penerima (To) wajib diisi.');
      return;
    }

    if (!subject.trim()) {
      setSendError('Subjek email wajib diisi.');
      return;
    }

    if (!body.trim()) {
      setSendError('Isi pesan email tidak boleh kosong.');
      return;
    }

    if (loadingPdfAtt || loadingCaAtt || loadingQscAtt) {
      setSendError('Mohon tunggu sebentar hingga lampiran selesai disiapkan.');
      return;
    }

    if (isOverAttachmentLimit) {
      setSendError('Total ukuran lampiran melebihi batas Gmail (24 MB).');
      return;
    }

    const activeGasUrl = (gasUrl || gasUrlDraft).trim();
    if (!activeGasUrl || !backendStatus?.emailSenderReady) {
      setShowSetupPanel(true);
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      setSendError(
        'Backend Email Google Apps Script (regional.bestie@familymartindonesia.com) belum terhubung. Tempel URL Web App VisitEmailSender.gs pada panel pengaturan di atas lalu klik "Tes & Simpan".'
      );
      return;
    }

    setIsSending(true);
    setSendStageText(
      `Menyiapkan ${activeAttachments.length} lampiran (${formatFileSize(totalAttachmentBytes)})...`
    );

    try {
      const finalHtml = buildVisitEmailHtml({
        report: data,
        plainBody: body,
        trialMode,
        attachedFileNames: activeAttachments.map((a) => a.fileName),
        includeSummaryTable,
        syncResult,
      });

      setSendStageText(
        `Mengirim email via ${VISIT_EMAIL_FROM_ADDRESS} ke ${effectiveTo.join(', ')}...`
      );

      const res = await sendVisitReportEmail({
        report: data,
        gasUrl: activeGasUrl,
        trialMode,
        to: effectiveTo,
        cc: effectiveCc,
        subject,
        plainBody: body,
        htmlBody: finalHtml,
        attachments: activeAttachments,
        syncResult,
        onStageChange: (stage) => setSendStageText(stage),
      });

      setSendResult(res);
      if (onEmailSent) {
        onEmailSent(res);
      }
    } catch (err: any) {
      console.error('Send Visit Email error:', err);
      setSendError(err?.message || 'Gagal mengirim email laporan visit. Silakan coba lagi.');
    } finally {
      setIsSending(false);
      setSendStageText('');
    }
  };

  if (!isOpen) return null;

  const isPreparingAnyAttachment = loadingPdfAtt || loadingCaAtt || loadingQscAtt;
  const formattedLastSentTime = lastSentLog?.sentAtIso
    ? new Date(lastSentLog.sentAtIso).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSending) onClose();
      }}
      className="fixed inset-0 z-[1000000] bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden animate-in fade-in duration-200 select-text"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-3xl h-[94dvh] sm:h-auto sm:max-h-[92vh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200/90 flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200"
      >
        {/* ================================================================ */}
        {/* HEADER BAR (Gmail / Apple Mail Style)                            */}
        {/* ================================================================ */}
        <div className="shrink-0 px-4 sm:px-5 py-3.5 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center shadow-md shrink-0">
              <Mail className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-black tracking-tight truncate">
                  Kirim Email Laporan Visit
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black tracking-wide border ${
                    trialMode
                      ? 'bg-amber-400/20 text-amber-200 border-amber-400/40'
                      : 'bg-emerald-400/20 text-emerald-200 border-emerald-400/40'
                  }`}
                >
                  {trialMode ? 'MODE TRIAL' : 'PRODUKSI'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 truncate mt-0.5">
                {data.storeName || 'Store'} ({data.storeCode || '-'}) • {findings.all.length} Temuan (
                {findings.qsc.length} QSC, {findings.opi.length} OPI)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Backend Status Pill */}
            <button
              type="button"
              onClick={() => setShowSetupPanel((v) => !v)}
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                isCheckingBackend
                  ? 'bg-white/10 text-slate-200 border-white/15'
                  : backendStatus?.emailSenderReady
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35 hover:bg-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-200 border-amber-400/40 hover:bg-amber-500/30'
              }`}
              title="Konfigurasi Google Apps Script Pengirim Email"
            >
              {isCheckingBackend ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <span
                  className={`w-2 h-2 rounded-full ${
                    backendStatus?.emailSenderReady ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                  }`}
                />
              )}
              <span>
                {isCheckingBackend
                  ? 'Cek GAS...'
                  : backendStatus?.emailSenderReady
                  ? 'GAS Terhubung'
                  : 'Setup GAS'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowSetupPanel((v) => !v)}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer ${
                showSetupPanel
                  ? 'bg-white/20 text-white'
                  : 'bg-white/10 hover:bg-white/20 text-slate-200'
              }`}
              title="Pengaturan Backend Email (Google Apps Script)"
            >
              <Settings2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={isSending}
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center transition cursor-pointer disabled:opacity-40"
              title="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ================================================================ */}
        {/* MAIN SCROLLABLE CONTENT                                          */}
        {/* ================================================================ */}
        <div ref={scrollContainerRef} className="flex-1 min-h-0 overflow-y-auto bg-slate-50/70">
          {/* SUCCESS STATE VIEW */}
          {sendResult ? (
            <div className="p-5 sm:p-7 space-y-5 max-w-xl mx-auto">
              <div className="bg-white rounded-3xl border border-emerald-200 shadow-sm p-6 text-center space-y-3">
                <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto ring-4 ring-emerald-50">
                  <CheckCircle2 className="w-9 h-9 stroke-[2.2]" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900">
                    Email Laporan Visit Berhasil Terkirim!
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {sendResult.trialMode
                      ? 'Pengiriman Uji Coba (Mode Trial) selesai dan masuk ke Inbox & Sent Gmail.'
                      : 'Email laporan resmi beserta lampiran telah dikirimkan ke penerima.'}
                  </p>
                </div>

                <div className="text-left bg-slate-50 rounded-2xl border border-slate-200/80 p-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-slate-500 font-semibold shrink-0">Dari (From):</span>
                    <span className="font-bold text-slate-900 text-right break-all">
                      {sendResult.sentFrom}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-slate-500 font-semibold shrink-0">Kepada (To):</span>
                    <span className="font-bold text-emerald-700 text-right break-all">
                      {sendResult.to.join(', ')}
                    </span>
                  </div>
                  {sendResult.cc.length > 0 && (
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-slate-500 font-semibold shrink-0">CC:</span>
                      <span className="font-bold text-slate-800 text-right break-all">
                        {sendResult.cc.join(', ')}
                      </span>
                    </div>
                  )}
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-slate-500 font-semibold shrink-0">Subjek:</span>
                    <span className="font-bold text-slate-800 text-right">{sendResult.subject}</span>
                  </div>
                  <div className="flex items-start justify-between gap-3 pt-1.5 border-t border-slate-200/70">
                    <span className="text-slate-500 font-semibold shrink-0">Lampiran:</span>
                    <div className="text-right space-y-0.5">
                      {sendResult.attachmentNames.map((name) => (
                        <div key={name} className="font-bold text-slate-800">
                          📎 {name}
                        </div>
                      ))}
                      {typeof sendResult.totalAttachmentBytes === 'number' && (
                        <div className="text-[11px] text-slate-500">
                          Total {formatFileSize(sendResult.totalAttachmentBytes)}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-slate-200/70 text-[11px] text-slate-500">
                    <span>
                      Engine: <strong className="text-slate-700">{sendResult.deliveryEngine || 'GmailApp'}</strong>
                    </span>
                    {typeof sendResult.remainingDailyQuota === 'number' && (
                      <span>
                        Sisa Kuota Harian:{' '}
                        <strong className="text-slate-700">{sendResult.remainingDailyQuota} email</strong>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSendResult(null)}
                    className="w-full sm:flex-1 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition cursor-pointer"
                  >
                    Tulis / Kirim Ulang
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full sm:flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs transition cursor-pointer shadow-sm"
                  >
                    Selesai & Tutup
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80">
              {/* ============================================================ */}
              {/* TRIAL MODE SAFEGUARD BAR                                     */}
              {/* ============================================================ */}
              <div
                className={`px-4 sm:px-5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                  trialMode
                    ? 'bg-amber-50/95 text-amber-950'
                    : 'bg-emerald-50/90 text-emerald-950'
                }`}
              >
                <div className="flex items-start sm:items-center gap-2 min-w-0">
                  {trialMode ? (
                    <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
                  ) : (
                    <Unlock className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                  )}
                  <div className="min-w-0 leading-snug">
                    {trialMode ? (
                      <>
                        <span className="font-black">Uji Coba Aman (Trial):</span>{' '}
                        <span className="text-amber-900">
                          Pengiriman dikunci dari{' '}
                          <strong className="underline decoration-amber-400">
                            {VISIT_EMAIL_FROM_ADDRESS}
                          </strong>{' '}
                          ke{' '}
                          <strong className="underline decoration-amber-400">
                            {VISIT_EMAIL_TRIAL_RECIPIENT}
                          </strong>
                          .
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="font-black">Mode Produksi Aktif:</span>{' '}
                        <span className="text-emerald-900">
                          Email akan dikirim langsung ke alamat Store / AM / RM pada kolom To & CC.
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-1.5">
                  {trialMode ? (
                    !showProdConfirm ? (
                      <button
                        type="button"
                        onClick={() => setShowProdConfirm(true)}
                        className="px-2.5 py-1 rounded-lg bg-amber-200/70 hover:bg-amber-200 text-amber-950 font-bold text-[11px] transition cursor-pointer whitespace-nowrap"
                      >
                        Ubah ke Produksi
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleConfirmProductionMode}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] transition cursor-pointer"
                        >
                          Ya, Mode Produksi
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowProdConfirm(false)}
                          className="px-2 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold text-[11px] cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={handleEnableTrialMode}
                      className="px-2.5 py-1 rounded-lg bg-emerald-200/80 hover:bg-emerald-200 text-emerald-950 font-bold text-[11px] transition cursor-pointer whitespace-nowrap"
                    >
                      Kembali ke Trial
                    </button>
                  )}
                </div>
              </div>

              {/* ============================================================ */}
              {/* COLLAPSIBLE GAS BACKEND SETUP PANEL (1-Minute Setup)         */}
              {/* ============================================================ */}
              {showSetupPanel && (
                <div className="px-4 sm:px-5 py-4 bg-slate-900 text-slate-100 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      <h3 className="text-xs font-black tracking-wide uppercase text-white">
                        Koneksi Pengirim Gmail (Google Apps Script — {VISIT_EMAIL_FROM_ADDRESS})
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowSetupPanel(false)}
                      className="text-[11px] text-slate-400 hover:text-white font-semibold cursor-pointer"
                    >
                      Sembunyikan
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Agar email benar-benar terkirim dari akun{' '}
                    <strong className="text-emerald-300">{VISIT_EMAIL_FROM_ADDRESS}</strong> lengkap
                    dengan lampiran PDF & Excel (.xlsx) serta masuk ke folder <strong>Sent</strong>,
                    deploy 1x script <code className="text-amber-300">VisitEmailSender.gs</code> di{' '}
                    <a
                      href="https://script.google.com"
                      target="_blank"
                      rel="noreferrer"
                      className="text-teal-300 underline"
                    >
                      script.google.com
                    </a>{' '}
                    (Execute as: <strong>Me</strong>, Who has access: <strong>Anyone</strong>), lalu
                    tempel Web App URL-nya di bawah:
                  </p>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={gasUrlDraft}
                      onChange={(e) => setGasUrlDraft(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="flex-1 h-9 px-3 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleTestAndSaveGasUrl}
                        disabled={isCheckingBackend}
                        className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                      >
                        {isCheckingBackend ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        <span>Tes & Simpan</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleCopyGasScript}
                        className="h-9 px-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-100 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                        title="Salin kode Google Apps Script (VisitEmailSender.gs)"
                      >
                        {copiedScript ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Tersalin!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-teal-300" />
                            <span>Salin Script .gs</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {backendStatus && (
                    <div
                      className={`text-[11px] px-3 py-2 rounded-xl border flex items-center gap-2 ${
                        backendStatus.emailSenderReady
                          ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
                          : 'bg-rose-950/70 border-rose-500/40 text-rose-200'
                      }`}
                    >
                      {backendStatus.emailSenderReady ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span>
                            Terhubung aktif sebagai <strong>{backendStatus.accountExecuting}</strong>
                            {typeof backendStatus.remainingDailyQuota === 'number'
                              ? ` • Sisa kuota harian: ${backendStatus.remainingDailyQuota} email`
                              : ''}
                          </span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                          <span>{backendStatus.error}</span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ============================================================ */}
              {/* EMAIL CLIENT HEADER ROWS: FROM, TO, CC, SUBJECT              */}
              {/* ============================================================ */}
              <div className="bg-white divide-y divide-slate-100">
                {/* FROM ROW */}
                <div className="px-4 sm:px-5 py-2.5 flex items-center gap-3">
                  <span className="w-14 sm:w-16 text-xs font-bold text-slate-400 shrink-0">
                    Dari
                  </span>
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-bold text-slate-800 max-w-full">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      <span className="truncate">{VISIT_EMAIL_FROM_ADDRESS}</span>
                    </span>
                    <span className="text-[11px] text-slate-400 hidden sm:inline">
                      FMCU Regional Bestie
                    </span>
                  </div>
                </div>

                {/* TO ROW */}
                <div className="px-4 sm:px-5 py-2.5 flex items-start gap-3">
                  <label
                    htmlFor="visit-email-to-input"
                    className="w-14 sm:w-16 text-xs font-bold text-slate-500 pt-1.5 shrink-0"
                  >
                    Kepada
                  </label>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 min-h-[32px]">
                      {toList.map((email) => (
                        <span
                          key={email}
                          className={`inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full text-xs font-bold border max-w-full ${
                            trialMode
                              ? 'bg-amber-50 text-amber-950 border-amber-300'
                              : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                          }`}
                        >
                          <span className="truncate">{email}</span>
                          {!trialMode && (
                            <button
                              type="button"
                              onClick={() => handleRemoveChip('to', email)}
                              className="w-4 h-4 rounded-full hover:bg-black/10 flex items-center justify-center cursor-pointer shrink-0"
                              title="Hapus penerima"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      ))}
                      <input
                        id="visit-email-to-input"
                        type="text"
                        value={toInput}
                        onChange={(e) => setToInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ',' || e.key === 'Tab') {
                            if (toInput.trim()) {
                              e.preventDefault();
                              commitEmailInput('to');
                            }
                          }
                        }}
                        onBlur={() => {
                          if (toInput.trim()) commitEmailInput('to');
                        }}
                        disabled={trialMode}
                        placeholder={
                          trialMode
                            ? 'Terkunci ke regional.bestie@familymartindonesia.com (Mode Trial)'
                            : 'Ketik alamat email lalu Enter...'
                        }
                        className="flex-1 min-w-[160px] text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none bg-transparent py-1 disabled:cursor-not-allowed disabled:opacity-70"
                      />
                    </div>

                    {/* Quick suggestion chip for Store email in Production mode */}
                    {!trialMode && recipientHints.storeEmail && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleQuickAddRecipient('to', recipientHints.storeEmail)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200 text-[10.5px] font-semibold text-slate-600 transition cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Store: {recipientHints.storeEmail}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* CC ROW */}
                <div className="px-4 sm:px-5 py-2.5 flex items-start gap-3">
                  <label
                    htmlFor="visit-email-cc-input"
                    className="w-14 sm:w-16 text-xs font-bold text-slate-500 pt-1.5 shrink-0"
                  >
                    CC
                  </label>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 min-h-[32px]">
                      {ccList.map((email) => (
                        <span
                          key={email}
                          className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-sky-50 text-sky-900 border border-sky-200 text-xs font-bold max-w-full"
                        >
                          <span className="truncate">{email}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveChip('cc', email)}
                            className="w-4 h-4 rounded-full hover:bg-black/10 flex items-center justify-center cursor-pointer shrink-0"
                            title="Hapus CC"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                      <input
                        id="visit-email-cc-input"
                        type="text"
                        value={ccInput}
                        onChange={(e) => setCcInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ',' || e.key === 'Tab') {
                            if (ccInput.trim()) {
                              e.preventDefault();
                              commitEmailInput('cc');
                            }
                          }
                        }}
                        onBlur={() => {
                          if (ccInput.trim()) commitEmailInput('cc');
                        }}
                        placeholder={
                          trialMode
                            ? 'Opsional: klik chip trial di bawah untuk uji CC...'
                            : 'Tambah CC (AM / RM / PIC) lalu Enter...'
                        }
                        className="flex-1 min-w-[160px] text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none bg-transparent py-1"
                      />
                    </div>

                    {/* Quick CC chips */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {trialMode ? (
                        <>
                          {!ccList.some(
                            (e) => e.toLowerCase() === VISIT_EMAIL_TRIAL_RECIPIENT.toLowerCase()
                          ) && (
                            <button
                              type="button"
                              onClick={() =>
                                handleQuickAddRecipient('cc', VISIT_EMAIL_TRIAL_RECIPIENT)
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[10.5px] font-bold text-amber-900 transition cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Uji CC: {VISIT_EMAIL_TRIAL_RECIPIENT}</span>
                            </button>
                          )}
                          {(recipientHints.storeEmail ||
                            recipientHints.areaManagerEmail ||
                            recipientHints.regionalManagerEmail) && (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] text-slate-400"
                              title={`Referensi Produksi — Store: ${recipientHints.storeEmail || '-'} | AM: ${
                                recipientHints.areaManagerEmail || '-'
                              } | RM: ${recipientHints.regionalManagerEmail || '-'}`}
                            >
                              <Info className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[280px] sm:max-w-[440px]">
                                Ref. Produksi (nonaktif):{' '}
                                {[
                                  recipientHints.storeEmail,
                                  recipientHints.areaManagerEmail,
                                  recipientHints.regionalManagerEmail,
                                ]
                                  .filter(Boolean)
                                  .join(', ')}
                              </span>
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          {recipientHints.areaManagerEmail && (
                            <button
                              type="button"
                              onClick={() =>
                                handleQuickAddRecipient('cc', recipientHints.areaManagerEmail)
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 hover:bg-sky-50 hover:text-sky-800 border border-slate-200 text-[10.5px] font-semibold text-slate-600 transition cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>AM: {recipientHints.areaManagerEmail}</span>
                            </button>
                          )}
                          {recipientHints.regionalManagerEmail && (
                            <button
                              type="button"
                              onClick={() =>
                                handleQuickAddRecipient('cc', recipientHints.regionalManagerEmail)
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 hover:bg-sky-50 hover:text-sky-800 border border-slate-200 text-[10.5px] font-semibold text-slate-600 transition cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>RM: {recipientHints.regionalManagerEmail}</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* SUBJECT ROW */}
                <div className="px-4 sm:px-5 py-2.5 flex items-center gap-3">
                  <label
                    htmlFor="visit-email-subject-input"
                    className="w-14 sm:w-16 text-xs font-bold text-slate-500 shrink-0"
                  >
                    Subjek
                  </label>
                  <input
                    id="visit-email-subject-input"
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Subjek email laporan kunjungan..."
                    className="flex-1 text-xs sm:text-[13px] font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none bg-transparent py-1"
                  />
                </div>
              </div>

              {fieldWarning && (
                <div className="px-4 sm:px-5 py-2 bg-amber-50 text-amber-900 text-[11px] font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>{fieldWarning}</span>
                </div>
              )}

              {/* ============================================================ */}
              {/* TEMPLATE & AUTO-MESSAGE TOOLBAR + BODY EDITOR / PREVIEW      */}
              {/* ============================================================ */}
              <div className="bg-white px-4 sm:px-5 py-3.5 space-y-3">
                {/* Toolbar Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  {/* Template Preset Pills */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-extrabold text-slate-500 flex items-center gap-1 mr-0.5">
                      <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                      <span>Template:</span>
                    </span>
                    {TEMPLATE_PRESETS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleApplyTemplate(item.id)}
                        title={item.desc}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer border ${
                          preset === item.id
                            ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  {/* Regenerate + Edit/Preview Toggle */}
                  <div className="flex items-center gap-1.5 justify-between sm:justify-end">
                    <button
                      type="button"
                      onClick={() => handleApplyTemplate(preset)}
                      className="h-7 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] flex items-center gap-1 transition cursor-pointer"
                      title="Susun ulang isi pesan otomatis dari daftar temuan visit"
                    >
                      <RefreshCw className="w-3 h-3 text-teal-600" />
                      <span>Auto-Isi Ulang</span>
                    </button>

                    <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setEditorTab('edit')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                          editorTab === 'edit'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditorTab('preview')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                          editorTab === 'preview'
                            ? 'bg-white text-teal-700 shadow-2xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        <Eye className="w-3 h-3" />
                        <span>Preview</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Auto-Findings Summary Bar */}
                <div className="flex items-center justify-between gap-2 flex-wrap px-3 py-2 rounded-xl bg-teal-50/70 border border-teal-200/70 text-[11px]">
                  <div className="flex items-center gap-2 flex-wrap text-teal-900 font-semibold">
                    <span className="font-black text-teal-800">Auto-Message Temuan:</span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-teal-200 text-emerald-800 font-bold">
                      {findings.qsc.length} QSC
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-sky-200 text-sky-800 font-bold">
                      {findings.opi.length} OPI
                    </span>
                    <span className="text-teal-700/80">
                      • {findings.evidencePhotosCount} Foto Bukti
                      {findings.nearestDeadlineFormatted
                        ? ` • Target terdekat: ${findings.nearestDeadlineFormatted}`
                        : ''}
                    </span>
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-teal-900 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeSummaryTable}
                      onChange={(e) => setIncludeSummaryTable(e.target.checked)}
                      className="rounded border-teal-400 text-teal-600 focus:ring-teal-500"
                    />
                    <span>Tabel Temuan HTML</span>
                  </label>
                </div>

                {/* Body Textarea or HTML Preview Iframe */}
                {editorTab === 'edit' ? (
                  <div className="relative">
                    <textarea
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      rows={8}
                      placeholder="Isi pesan email laporan kunjungan..."
                      className="w-full min-h-[185px] sm:min-h-[210px] p-3.5 rounded-2xl border border-slate-200 bg-slate-50/40 focus:bg-white text-xs sm:text-[13px] leading-relaxed text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 resize-y font-sans"
                    />
                    <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-slate-400">
                      <span>
                        Pesan ringkas otomatis sesuai temuan — bebas diedit sebelum kirim.
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyEmailBody}
                        className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 font-bold cursor-pointer"
                      >
                        {copiedBody ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span className="text-emerald-700">Tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Salin Teks</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
                    <iframe
                      title="Preview Tampilan Email Laporan Visit"
                      srcDoc={htmlPreview}
                      sandbox=""
                      className="w-full h-[380px] sm:h-[430px] bg-white"
                    />
                  </div>
                )}
              </div>

              {/* ============================================================ */}
              {/* AUTO-ATTACHMENTS SECTION (PDF LAPORAN + CA ASSIGNMENT .XLSX) */}
              {/* ============================================================ */}
              <div className="bg-slate-50/90 px-4 sm:px-5 py-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Paperclip className="w-4 h-4 text-slate-600" />
                    <span className="text-xs font-black text-slate-800">
                      Lampiran
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                        isOverAttachmentLimit
                          ? 'bg-rose-100 text-rose-800 border-rose-300'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {activeAttachments.length} berkas • {formatFileSize(totalAttachmentBytes)} / 24 MB
                    </span>
                  </div>

                  {attachmentError && (
                    <button
                      type="button"
                      onClick={handleRebuildAttachments}
                      className="text-[11px] font-bold text-teal-700 hover:text-teal-900 flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Muat Ulang Lampiran</span>
                    </button>
                  )}
                </div>

                {attachmentError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-700 font-semibold">
                    {attachmentError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* Attachment 1: PDF Laporan Visit */}
                  <div
                    className={`p-3 rounded-2xl border transition flex items-center justify-between gap-2.5 ${
                      includePdf
                        ? 'bg-white border-emerald-200 shadow-2xs'
                        : 'bg-slate-100/70 border-slate-200 opacity-70'
                    }`}
                  >
                    <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includePdf}
                        onChange={(e) => setIncludePdf(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 shrink-0"
                      />
                      <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                        {loadingPdfAtt ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <FileText className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 truncate">
                          PDF Laporan Visit
                        </div>
                        <div className="text-[10.5px] text-slate-500 truncate">
                          {loadingPdfAtt
                            ? 'Menyiapkan dokumen PDF...'
                            : pdfAttachment
                            ? `${pdfAttachment.fileName}`
                            : 'Belum siap'}
                        </div>
                        {pdfAttachment && !loadingPdfAtt && (
                          <div className="text-[10px] font-bold text-emerald-700 mt-0.5">
                            ✓ Terlampir • {formatFileSize(pdfAttachment.sizeBytes)}
                            {pdfAttachment.optimizedForEmail ? ' (Dioptimalkan untuk kirim cepat)' : ''}
                          </div>
                        )}
                      </div>
                    </label>
                    {pdfAttachment && !loadingPdfAtt && (
                      <button
                        type="button"
                        onClick={() => handleDownloadAttachmentPreview(pdfAttachment)}
                        className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 transition cursor-pointer"
                        title="Unduh untuk cek file PDF yang dilampirkan"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Attachment 2: CA Assignment Store (.xlsx) */}
                  <div
                    className={`p-3 rounded-2xl border transition flex items-center justify-between gap-2.5 ${
                      includeCaExcel
                        ? 'bg-white border-emerald-200 shadow-2xs'
                        : 'bg-slate-100/70 border-slate-200 opacity-70'
                    }`}
                  >
                    <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeCaExcel}
                        onChange={(e) => setIncludeCaExcel(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 shrink-0"
                      />
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                        {loadingCaAtt ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <FileSpreadsheet className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 truncate">
                          CA Assignment Store (.xlsx)
                        </div>
                        <div className="text-[10.5px] text-slate-500 truncate">
                          {loadingCaAtt
                            ? 'Menyusun Excel temuan...'
                            : caAttachment
                            ? `${caAttachment.fileName}`
                            : 'Belum siap'}
                        </div>
                        {caAttachment && !loadingCaAtt && (
                          <div className="text-[10px] font-bold text-emerald-700 mt-0.5">
                            ✓ Terlampir • {formatFileSize(caAttachment.sizeBytes)}
                          </div>
                        )}
                      </div>
                    </label>
                    {caAttachment && !loadingCaAtt && (
                      <button
                        type="button"
                        onClick={() => handleDownloadAttachmentPreview(caAttachment)}
                        className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 transition cursor-pointer"
                        title="Unduh untuk cek file CA Assignment Excel"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Optional Attachment 3: Lembar QSC PDF (only shown if QSC sheet exists) */}
                {hasQscSheetPhoto && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/80 border border-slate-200/80 text-[11px]">
                    <label className="flex items-center gap-2 cursor-pointer select-none min-w-0">
                      <input
                        type="checkbox"
                        checked={includeQscPdf}
                        onChange={handleToggleQscAttachment}
                        className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                      <Images className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span className="font-bold text-slate-700 truncate">
                        Opsional: Lampirkan juga Lembar QSC (.pdf)
                      </span>
                      {loadingQscAtt && <Loader2 className="w-3 h-3 animate-spin text-teal-600" />}
                      {includeQscPdf && qscAttachment && !loadingQscAtt && (
                        <span className="text-emerald-700 font-bold shrink-0">
                          ({formatFileSize(qscAttachment.sizeBytes)})
                        </span>
                      )}
                    </label>
                  </div>
                )}
              </div>

              {/* ERROR BANNER */}
              {sendError && (
                <div className="px-4 sm:px-5 py-3 bg-rose-50 text-rose-800 text-xs font-bold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{sendError}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ================================================================ */}
        {/* FOOTER ACTION BAR                                                */}
        {/* ================================================================ */}
        {!sendResult && (
          <div className="shrink-0 px-4 sm:px-5 py-3 bg-white border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-[11px] text-slate-500 min-w-0">
              {isSending ? (
                <span className="flex items-center gap-1.5 text-teal-700 font-bold truncate">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span className="truncate">{sendStageText || 'Mengirim email...'}</span>
                </span>
              ) : lastSentLog ? (
                <span className="flex items-center gap-1.5 text-emerald-700 font-semibold truncate">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    Terakhir dikirim {formattedLastSentTime} WIB ke {lastSentLog.to[0]}
                    {lastSentLog.trialMode ? ' (Trial)' : ''}
                  </span>
                </span>
              ) : (
                <span className="truncate">
                  Pengirim: <strong className="text-slate-700">{VISIT_EMAIL_FROM_ADDRESS}</strong>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 justify-end shrink-0">
              <button
                type="button"
                disabled={isSending}
                onClick={onClose}
                className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer disabled:opacity-40"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={isSending || isPreparingAnyAttachment || isOverAttachmentLimit}
                onClick={handleSendEmail}
                className={`h-10 px-5 rounded-xl font-black text-xs text-white flex items-center justify-center gap-2 shadow-md transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  trialMode
                    ? 'bg-gradient-to-r from-amber-600 via-orange-600 to-amber-600 hover:brightness-105'
                    : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-[#009944] hover:brightness-105'
                }`}
              >
                {isSending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Mengirim...</span>
                  </>
                ) : isPreparingAnyAttachment ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Menyiapkan Lampiran...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>{trialMode ? 'Kirim Email (Trial)' : 'Kirim Email Laporan'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
