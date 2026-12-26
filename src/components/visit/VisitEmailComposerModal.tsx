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
  Copy,
  Check,
  Settings2,
  ShieldCheck,
  Download,
  RefreshCw,
  Plus,
  Clock,
} from 'lucide-react';
import { VisitReportData } from '../../types/visitReport';
import { GDriveSyncResult } from '../../services/pdfGeneratorService';
import {
  VISIT_EMAIL_FROM_ADDRESS,
  MAX_EMAIL_ATTACHMENT_BYTES,
  PreparedEmailAttachment,
  VisitEmailBackendStatus,
  VisitEmailSendResult,
  buildDefaultVisitRecipients,
  buildVisitEmailDraft,
  buildVisitEmailHtml,
  checkVisitEmailBackendStatus,
  formatFileSize,
  getConfiguredVisitEmailGasUrl,
  getLastSentEmailForReport,
  getPersonalVisitEmailGasUrl,
  getVisitEmailGasScriptSnippet,
  isServerProxyEmailUrl,
  isValidEmailAddress,
  isValidGasWebAppUrl,
  normalizeEmailList,
  prepareCaExcelAttachment,
  preparePdfReportAttachment,
  prepareQscPdfAttachment,
  resolvePersonalSenderProfile,
  resolveVisitEmailGasConfig,
  resolveVisitRecipientHints,
  sendVisitReportEmail,
  setConfiguredVisitEmailGasUrl,
  setPersonalVisitEmailGasUrl,
  setPersonalVisitEmailOptOut,
} from '../../services/visitEmailService';

interface VisitEmailComposerModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: VisitReportData;
  currentUserName?: string;
  syncResult?: GDriveSyncResult | null;
  cachedPdfBlob?: Blob | null;
  onEmailSent?: (result: VisitEmailSendResult) => void;
}

export const VisitEmailComposerModal: React.FC<VisitEmailComposerModalProps> = ({
  isOpen,
  onClose,
  data,
  currentUserName,
  syncResult,
  cachedPdfBlob,
  onEmailSent,
}) => {
  // Detect dedicated personal Gmail GAS profile strictly from logged-in user (never hijack Widia/Marisa personal Gmail when Admin opens their report!)
  const personalProfile = useMemo(
    () =>
      currentUserName && currentUserName.trim()
        ? resolvePersonalSenderProfile(currentUserName)
        : resolvePersonalSenderProfile(data.visitorName),
    [currentUserName, data.visitorName]
  );
  const senderIdentityKey =
    personalProfile?.displayName ||
    (currentUserName && currentUserName.trim()) ||
    data.visitorName ||
    '';
  // Email Compose Fields (Auto-filled on open: To = Store Email, CC = 4 Default CC + AM + RM)
  const [toList, setToList] = useState<string[]>([]);
  const [toInput, setToInput] = useState<string>('');
  const [ccList, setCcList] = useState<string[]>([]);
  const [ccInput, setCcInput] = useState<string>('');
  const [fieldWarning, setFieldWarning] = useState<string>('');

  const [subject, setSubject] = useState<string>('');
  const [body, setBody] = useState<string>('');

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

  // Backend GAS Connection State (Hybrid: Personal GAS for Widia/Marisa, Shared Regional GAS for others)
  const [gasUrl, setGasUrl] = useState<string>(() =>
    getConfiguredVisitEmailGasUrl(senderIdentityKey)
  );
  const [gasUrlDraft, setGasUrlDraft] = useState<string>(() =>
    personalProfile
      ? getPersonalVisitEmailGasUrl(personalProfile)
      : getConfiguredVisitEmailGasUrl(null)
  );
  const [isUsingPersonalGas, setIsUsingPersonalGas] = useState<boolean>(() =>
    Boolean(personalProfile && getPersonalVisitEmailGasUrl(personalProfile))
  );
  const [defaultRegionalGasUrl, setDefaultRegionalGasUrl] = useState<string>(() =>
    getConfiguredVisitEmailGasUrl(null)
  );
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

  // Initialize Recipients, Draft, Backend Status, and Auto-Attachments ONCE per modal open
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    const currentData = latestDataRef.current;
    const currentSyncResult = latestSyncResultRef.current;
    const currentCachedBlob = latestCachedPdfBlobRef.current;

    setSendError('');
    setFieldWarning('');
    setSendResult(null);

    // 1. Auto-populate To (Email Toko) & CC (4 Email Default + AM + RM + auto-CC Regional jika pakai Gmail pribadi)
    const initialPersonalConfigured = Boolean(
      personalProfile && getPersonalVisitEmailGasUrl(personalProfile)
    );
    const defaults = buildDefaultVisitRecipients(currentData, {
      includeRegionalArchiveCc: Boolean(personalProfile?.autoCcRegional && initialPersonalConfigured),
    });
    setToList(defaults.to);
    setCcList(defaults.cc);
    setToInput('');
    setCcInput('');

    // 2. Auto-generate subject & body
    const draft = buildVisitEmailDraft(currentData, {
      preset: 'ringkas',
      trialMode: false,
      syncResult: currentSyncResult,
    });
    setSubject(draft.subject);
    setBody(draft.body);

    // 3. Resolve & verify Email GAS Backend (Personal GAS untuk Widia/Marisa atau Regional Default)
    const initBackend = async () => {
      setIsCheckingBackend(true);
      try {
        const cfg = await resolveVisitEmailGasConfig(senderIdentityKey);
        if (cancelled) return;
        setDefaultRegionalGasUrl(cfg.defaultGasUrl || '');
        setIsUsingPersonalGas(cfg.isUsingPersonalGas);
        const rawDraft = cfg.personalProfile ? cfg.personalGasUrl || '' : cfg.url || '';
        setGasUrlDraft(isServerProxyEmailUrl(rawDraft) ? '' : rawDraft);

        if (cfg.url) {
          setGasUrl(cfg.url);
          const pingProfileKey = cfg.isUsingPersonalGas ? cfg.personalProfile?.key : 'regional';
          const status = await checkVisitEmailBackendStatus(cfg.url, pingProfileKey);
          if (cancelled) return;
          setBackendStatus(status);
          const activePersonal = Boolean(cfg.isUsingPersonalGas || status.isPersonalSender);
          if (activePersonal) {
            const selfEmailLower = String(status.accountExecuting || '').trim().toLowerCase();
            setCcList((prev) =>
              normalizeEmailList([
                ...prev,
                ...(cfg.personalProfile?.autoCcRegional !== false ? [VISIT_EMAIL_FROM_ADDRESS] : []),
              ]).filter((addr) => !selfEmailLower || addr.toLowerCase() !== selfEmailLower)
            );
          }
          if (!status.emailSenderReady) {
            setShowSetupPanel(true);
          }
        } else {
          setGasUrl('');
          setBackendStatus(null);
          setShowSetupPanel(true);
        }
      } finally {
        if (!cancelled) setIsCheckingBackend(false);
      }
    };
    initBackend();

    // 4. Auto-Prepare BOTH mandatory attachments: PDF Laporan + CA Assignment (.xlsx)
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
        setAttachmentError('Sebagian lampiran PDF gagal disiapkan. Klik Muat Ulang Lampiran.');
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
            : 'Lampiran CA Assignment (.xlsx) gagal disiapkan. Klik Muat Ulang Lampiran.'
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

  // Commit email chip into To or CC
  const commitEmailInput = (target: 'to' | 'cc', rawValue?: string) => {
    const raw = (rawValue !== undefined ? rawValue : target === 'to' ? toInput : ccInput).trim();
    if (!raw) return;

    const parts = raw
      .split(/[,;\s\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const invalid: string[] = [];
    const valid: string[] = [];

    parts.forEach((email) => {
      if (!isValidEmailAddress(email)) {
        invalid.push(email);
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

    if (invalid.length > 0) {
      setFieldWarning(`Format alamat email tidak valid: ${invalid.join(', ')}`);
    } else {
      setFieldWarning('');
    }
  };

  const handleRemoveChip = (target: 'to' | 'cc', email: string) => {
    if (target === 'to') {
      setToList((prev) => prev.filter((item) => item.toLowerCase() !== email.toLowerCase()));
    } else {
      setCcList((prev) => prev.filter((item) => item.toLowerCase() !== email.toLowerCase()));
    }
    setFieldWarning('');
  };

  const handleQuickAddRecipient = (target: 'to' | 'cc', email: string) => {
    if (!email || !isValidEmailAddress(email)) return;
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
        if (personalProfile) {
          setPersonalVisitEmailGasUrl(personalProfile, trimmed);
          setIsUsingPersonalGas(true);
          const selfEmailLower = String(status.accountExecuting || '').trim().toLowerCase();
          if (personalProfile.autoCcRegional) {
            setCcList((prev) =>
              normalizeEmailList([...prev, VISIT_EMAIL_FROM_ADDRESS]).filter(
                (addr) => !selfEmailLower || addr.toLowerCase() !== selfEmailLower
              )
            );
          }
        } else {
          setConfiguredVisitEmailGasUrl(trimmed, null);
        }
        setShowSetupPanel(false);
      }
    } finally {
      setIsCheckingBackend(false);
    }
  };

  const handleResetPersonalGasToRegional = async () => {
    if (!personalProfile) return;
    setPersonalVisitEmailGasUrl(personalProfile, '');
    setPersonalVisitEmailOptOut(personalProfile, true);
    setGasUrlDraft('');
    setIsUsingPersonalGas(false);
    setSendError('');
    if (defaultRegionalGasUrl) {
      setIsCheckingBackend(true);
      try {
        setGasUrl(defaultRegionalGasUrl);
        const status = await checkVisitEmailBackendStatus(defaultRegionalGasUrl, 'regional');
        setBackendStatus(status);
        setCcList((prev) =>
          prev.filter((addr) => addr.toLowerCase() !== VISIT_EMAIL_FROM_ADDRESS.toLowerCase())
        );
      } finally {
        setIsCheckingBackend(false);
      }
    } else {
      setGasUrl('');
      setBackendStatus(null);
    }
  };

  const handleCopyGasScript = async () => {
    const scriptText = getVisitEmailGasScriptSnippet(personalProfile);
    try {
      await navigator.clipboard.writeText(scriptText);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = scriptText;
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

    let effectiveTo = [...toList];
    let effectiveCc = [...ccList];

    const invalidTypedEmails: string[] = [];
    if (toInput.trim()) {
      const tokens = toInput
        .split(/[,;\s\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const valid = tokens.filter((s) => isValidEmailAddress(s));
      const invalid = tokens.filter((s) => !isValidEmailAddress(s));
      if (valid.length > 0) {
        effectiveTo = normalizeEmailList([...effectiveTo, ...valid]);
        setToList(effectiveTo);
      }
      if (invalid.length > 0) {
        invalidTypedEmails.push(...invalid);
      } else {
        setToInput('');
      }
    }
    if (ccInput.trim()) {
      const tokens = ccInput
        .split(/[,;\s\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const valid = tokens.filter((s) => isValidEmailAddress(s));
      const invalid = tokens.filter((s) => !isValidEmailAddress(s));
      if (valid.length > 0) {
        effectiveCc = normalizeEmailList([...effectiveCc, ...valid]);
        setCcList(effectiveCc);
      }
      if (invalid.length > 0) {
        invalidTypedEmails.push(...invalid);
      } else {
        setCcInput('');
      }
    }

    if (invalidTypedEmails.length > 0) {
      setSendError(
        `Alamat email berikut tidak valid dan belum dikirim: ${invalidTypedEmails.join(', ')}. Mohon perbaiki atau hapus dulu.`
      );
      return;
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
        personalProfile
          ? `Backend Email GAS pribadi (${personalProfile.displayName}) atau Regional belum terhubung. Tempel URL Web App ${personalProfile.scriptFileName} pada panel pengaturan di atas lalu klik "Tes & Simpan".`
          : 'Backend Email Google Apps Script (regional.bestie@familymartindonesia.com) belum terhubung. Tempel URL Web App VisitEmailSender.gs pada panel pengaturan di atas lalu klik "Tes & Simpan".'
      );
      return;
    }

    const activePersonalMode = Boolean(isUsingPersonalGas || backendStatus?.isPersonalSender);
    const activeSenderAddress = String(
      backendStatus?.accountExecuting || VISIT_EMAIL_FROM_ADDRESS
    ).trim();
    const activeSenderName = activePersonalMode
      ? personalProfile?.displayName ||
        backendStatus?.ownerName ||
        data.visitorName ||
        'FMCU Regional Bestie'
      : 'FMCU Regional Bestie';
    const activeReplyTo =
      activePersonalMode && isValidEmailAddress(activeSenderAddress)
        ? activeSenderAddress
        : VISIT_EMAIL_FROM_ADDRESS;

    setIsSending(true);
    setSendStageText(
      `Menyiapkan ${activeAttachments.length} lampiran (${formatFileSize(totalAttachmentBytes)})...`
    );

    try {
      const finalHtml = buildVisitEmailHtml({
        report: data,
        plainBody: body,
        trialMode: false,
        attachedFileNames: activeAttachments.map((a) => a.fileName),
        includeSummaryTable: false,
        syncResult,
      });

      setSendStageText(
        `Mengirim email via ${activeSenderAddress} ke ${effectiveTo.join(', ')}...`
      );

      const res = await sendVisitReportEmail({
        report: data,
        gasUrl: activeGasUrl,
        trialMode: false,
        to: effectiveTo,
        cc: effectiveCc,
        subject,
        plainBody: body,
        htmlBody: finalHtml,
        attachments: activeAttachments,
        senderName: activeSenderName,
        replyTo: activeReplyTo,
        senderEmailDisplay: activeSenderAddress,
        senderProfileKey: activePersonalMode ? personalProfile?.key : undefined,
        forceRegional: !activePersonalMode,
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

  const isPersonalSenderActive = Boolean(isUsingPersonalGas || backendStatus?.isPersonalSender);
  const displayedFromAddress = String(
    backendStatus?.accountExecuting || VISIT_EMAIL_FROM_ADDRESS
  ).trim();
  const displayedFromLabel = isPersonalSenderActive
    ? personalProfile?.displayName || backendStatus?.ownerName || data.visitorName || 'Email Pribadi'
    : 'FMCU Regional Bestie';

  const isPreparingAnyAttachment = loadingPdfAtt || loadingCaAtt || loadingQscAtt;
  const formattedLastSentTime = lastSentLog?.sentAtIso
    ? new Date(lastSentLog.sentAtIso).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const showStoreQuickAdd =
    Boolean(recipientHints.storeEmail) &&
    !toList.some((e) => e.toLowerCase() === recipientHints.storeEmail.toLowerCase());
  const showAmQuickAdd =
    Boolean(recipientHints.areaManagerEmail) &&
    !ccList.some((e) => e.toLowerCase() === recipientHints.areaManagerEmail.toLowerCase());
  const showRmQuickAdd =
    Boolean(recipientHints.regionalManagerEmail) &&
    !ccList.some((e) => e.toLowerCase() === recipientHints.regionalManagerEmail.toLowerCase());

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
              <h2 className="text-sm sm:text-base font-black tracking-tight truncate">
                Kirim Email Laporan Visit
              </h2>
              <p className="text-[11px] text-slate-300 truncate mt-0.5">
                FamilyMart{' '}
                {String(data.storeName || 'Store')
                  .replace(/^family\s*mart\s+/i, '')
                  .trim()}{' '}
                ({data.storeCode || '-'})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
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
                    Email laporan resmi beserta lampiran telah dikirimkan ke penerima.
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
                      Engine:{' '}
                      <strong className="text-slate-700">{sendResult.deliveryEngine || 'GmailApp'}</strong>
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
              {/* COLLAPSIBLE GAS BACKEND SETUP PANEL (Shown only if needed)   */}
              {/* ============================================================ */}
              {showSetupPanel && (
                <div className="px-4 sm:px-5 py-4 bg-slate-900 text-slate-100 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      <h3 className="text-xs font-black tracking-wide uppercase text-white">
                        {personalProfile
                          ? `Koneksi Gmail Pribadi — ${personalProfile.displayName}`
                          : `Koneksi Pengirim Gmail (${VISIT_EMAIL_FROM_ADDRESS})`}
                      </h3>
                    </div>
                    <div className="flex items-center gap-3">
                      {personalProfile && isUsingPersonalGas && (
                        <button
                          type="button"
                          onClick={handleResetPersonalGasToRegional}
                          className="text-[11px] text-amber-300 hover:text-amber-200 font-semibold cursor-pointer"
                        >
                          Pakai Regional
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowSetupPanel(false)}
                        className="text-[11px] text-slate-400 hover:text-white font-semibold cursor-pointer"
                      >
                        Sembunyikan
                      </button>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {personalProfile ? (
                      <>
                        Tempel Web App URL{' '}
                        <code className="text-amber-300">{personalProfile.scriptFileName}</code> yang
                        di-deploy memakai akun Gmail pribadi{' '}
                        <strong className="text-emerald-300">
                          {personalProfile.displayName} (@familymartindonesia.com)
                        </strong>
                        . Email akan terkirim langsung dari akun pribadi + auto-CC arsip regional:
                      </>
                    ) : (
                      <>
                        Tempel Web App URL <code className="text-amber-300">VisitEmailSender.gs</code>{' '}
                        yang di-deploy menggunakan akun{' '}
                        <strong className="text-emerald-300">{VISIT_EMAIL_FROM_ADDRESS}</strong>:
                      </>
                    )}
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
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold max-w-full ${
                        isPersonalSenderActive
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-slate-100 border-slate-200 text-slate-800'
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      <span className="truncate">{displayedFromAddress}</span>
                    </span>
                    <span className="text-[11px] text-slate-400 hidden sm:inline">
                      {displayedFromLabel}
                    </span>
                    {personalProfile && !isPersonalSenderActive && (
                      <button
                        type="button"
                        onClick={() => setShowSetupPanel(true)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[10.5px] font-bold transition cursor-pointer"
                        title={`Hubungkan GAS email pribadi khusus ${personalProfile.displayName}`}
                      >
                        <span>Hubungkan Gmail Pribadi</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* TO ROW (Auto Email Toko) */}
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
                          className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-bold max-w-full"
                        >
                          <span className="truncate">{email}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveChip('to', email)}
                            className="w-4 h-4 rounded-full hover:bg-black/10 flex items-center justify-center cursor-pointer shrink-0"
                            title="Hapus penerima"
                          >
                            <X className="w-3 h-3" />
                          </button>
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
                        placeholder="Ketik alamat email toko lalu Enter..."
                        className="flex-1 min-w-[160px] text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none bg-transparent py-1"
                      />
                    </div>

                    {showStoreQuickAdd && (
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

                {/* CC ROW (Auto 4 Email Manajemen + AM + RM) */}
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
                        placeholder="Tambah CC lalu Enter..."
                        className="flex-1 min-w-[140px] text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none bg-transparent py-1"
                      />
                    </div>

                    {(showAmQuickAdd || showRmQuickAdd) && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {showAmQuickAdd && (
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
                        {showRmQuickAdd && (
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
                      </div>
                    )}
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
              {/* CLEAN BODY EDITOR                                            */}
              {/* ============================================================ */}
              <div className="bg-white px-4 sm:px-5 py-3.5">
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={9}
                  placeholder="Isi pesan email laporan kunjungan..."
                  className="w-full min-h-[200px] sm:min-h-[225px] p-3.5 rounded-2xl border border-slate-200 bg-slate-50/40 focus:bg-white text-xs sm:text-[13px] leading-relaxed text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 resize-y font-sans"
                />
                <div className="mt-1.5 flex items-center justify-end text-[10.5px] text-slate-400">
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

              {/* ============================================================ */}
              {/* ATTACHMENTS SECTION (PDF LAPORAN + CA ASSIGNMENT .XLSX)      */}
              {/* ============================================================ */}
              <div className="bg-slate-50/90 px-4 sm:px-5 py-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Paperclip className="w-4 h-4 text-slate-600" />
                    <span className="text-xs font-black text-slate-800">Lampiran</span>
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

                {/* Optional Attachment 3: Lembar QSC PDF */}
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
                  </span>
                </span>
              ) : (
                <span className="truncate">
                  Pengirim: <strong className="text-slate-700">{displayedFromAddress}</strong>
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
                className="h-10 px-5 rounded-xl font-black text-xs text-white flex items-center justify-center gap-2 shadow-md transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-gradient-to-r from-emerald-600 via-teal-600 to-[#009944] hover:brightness-105"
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
                    <span>Kirim Email Laporan</span>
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
