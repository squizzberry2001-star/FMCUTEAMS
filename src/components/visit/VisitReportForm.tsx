import React, { useState, useEffect, useRef, useCallback, useLayoutEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Camera,
  Upload,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  FileSpreadsheet,
  Users,
  Eye,
  Store,
  Calendar,
  MapPin,
  Sparkles,
  Save,
  Check,
  FileText,
  Clock,
  Printer,
  X,
  Mic,
  MicOff,
  Brain,
  Wand2,
  RotateCw,
  Maximize2,
  ArrowRight,
  ShieldAlert,
  Sliders,
  CheckCheck,
  Home,
  ClipboardCheck,
  Info,
  Lock,
  Bot,
  Image as ImageIcon,
  Images,
  Cloud,
  WifiOff,
  Navigation,
  Star,
  Pencil,
  Cpu,
  Zap,
  Bold,
  Italic,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Type,
  Eraser
} from 'lucide-react';
import { ScheduleAgenda, User } from '../../types';
import {
  VisitReportData,
  StoreCrew,
  ObservationFinding,
  EvidencePhoto
} from '../../types/visitReport';
import { VisitPdfPreview, preloadPdfJsEngine } from './VisitPdfPreview';
import { PageTransitionLoader } from '../PageTransitionLoader';
import { DeveloperFooter } from '../DeveloperFooter';
import { HoldingTimeR23Modal } from './HoldingTimeR23Modal';
import { PhotoEditModal } from './PhotoEditModal';
import { ErrorBoundary } from '../common/ErrorBoundary';
import {
  stitchTwoImagesVertically,
  preloadStaticPdfAssets,
  formatIndonesianDate,
} from '../../services/pdfGeneratorService';
import { generateTaroObservationAnalysis, generateTaroBatchAnalysis } from '../../services/taroAiService';
import {
  MasterStore,
  findMasterStoreByCodeOrName,
  getStoresWithOwnership,
  getBestieByStoreCode,
  normalizeStoreNameForCompare,
  isSamePersonName,
} from '../../data/masterStoresData';
import {
  performSilentActualCheckIn,
  performSilentActualCheckOut,
  subscribeSilentGpsUpdates,
  startStoreGeofenceWatch,
  canUserManuallyEditAttendance,
  saveManualActualAttendanceOverride,
  STRICT_STORE_RADIUS_METERS,
  getTrustedNow,
  formatTimeWib,
  getTodayWibYmd,
} from '../../services/actualAttendanceService';
import {
  fetchVisitReportFromCloud,
  pushVisitReportToCloud,
  flushVisitReportImmediate,
  subscribeToCrossDeviceVisit,
  saveVisitPhotosToIdb,
  loadVisitPhotosFromIdb,
  saveVisitDraftToIdb,
  findBestIdbVisitDraft,
  safeWriteVisitDraftToLocalStorage,
  getDeletedObsIds,
  markObsDeletedLocally,
  getDeletedPhotoIds,
  markPhotoDeletedLocally,
  getDeletedCrewIds,
  markCrewDeletedLocally,
  filterReportWithTombstones,
  uploadVisitPhotoToGDrive,
  computeVisitReportRichness,
  findBestLocalVisitReport,
  buildLightVisitReportStub,
  computeVisitPhotosBinarySignature,
  isLikelyPrivateDrivePhotoUrl,
  isVisitReportCompatibleWithAgenda,
} from '../../services/crossDeviceVisitSyncService';
import { confirmDialog } from '../common/ConfirmDialogHost';
import { showToast } from '../common/ToastHost';

interface VisitReportFormProps {
  agenda: ScheduleAgenda;
  allAgendas?: ScheduleAgenda[];
  onUpdateAgenda?: (updated: ScheduleAgenda) => void;
  user: User | null;
  onBack: () => void;
}

// ============================================================================
// ============================================================================
// AUTO-RESIZE TEXTAREA WITH SMOOTH RESIZE OBSERVER ENGINE
// Menyesuaikan tinggi secara presisi saat nilai dimuat (draft/refresh)
// dan saat tab/section berubah dari hidden menjadi visible.
// ============================================================================
// ============================================================================
// PROPER WYSIWYG RICH TEXT INPUT COMPONENT (SECTION BUKTI & OBSERVASI)
// - True inline Bold & Italic (tebal dan miring langsung terlihat)
// - Auto-continue Bullet list (•) & Numbered list (1., 2.) on Enter
// - Auto-exit on Enter on empty bullet/number line
// - Seamless bidirectional sync with HTML and plain text
// - Smooth collapsible toolbar (only icons, spacious padding)
// ============================================================================
interface AutoResizeTextareaProps {
  value?: string;
  onChange?: (e: { target: { value: string } } | React.ChangeEvent<HTMLTextAreaElement>) => void;
  minRows?: number;
  enableRichText?: boolean;
  className?: string;
  style?: React.CSSProperties;
  onFocus?: (e: any) => void;
  onBlur?: (e: any) => void;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  registerFlush?: (fn: () => void) => () => void;
}

const ALLOWED_RICH_HTML_TAGS = new Set([
  'b',
  'i',
  'u',
  'strong',
  'em',
  'ul',
  'ol',
  'li',
  'p',
  'div',
  'br',
  'span',
]);

const DROP_SUBTREE_HTML_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'template',
  'noscript',
  'img',
  'video',
  'audio',
  'link',
  'meta',
]);

function escapeRichTextHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function applyInlineMarkdownToEscaped(escapedText: string): string {
  return escapedText
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(?<!\*)\*([^*<>\n]+?)\*(?!\*)/g, '<i>$1</i>');
}

function sanitizeVisitRichHtml(rawHtml: string, convertInlineMarkdown = false): string {
  if (!rawHtml) return '';
  if (typeof DOMParser === 'undefined') {
    const escaped = escapeRichTextHtml(rawHtml);
    return convertInlineMarkdown ? applyInlineMarkdownToEscaped(escaped) : escaped;
  }
  try {
    const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
    const serializeNode = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) {
        const escaped = escapeRichTextHtml(node.textContent || '');
        return convertInlineMarkdown ? applyInlineMarkdownToEscaped(escaped) : escaped;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const el = node as Element;
      const tag = el.tagName.toLowerCase();
      if (DROP_SUBTREE_HTML_TAGS.has(tag)) return '';
      if (tag === 'br') return '<br>';
      let inner = '';
      for (let i = 0; i < el.childNodes.length; i++) {
        inner += serializeNode(el.childNodes[i]);
      }
      if (ALLOWED_RICH_HTML_TAGS.has(tag)) {
        return `<${tag}>${inner}</${tag}>`;
      }
      return inner;
    };
    let out = '';
    for (let i = 0; i < doc.body.childNodes.length; i++) {
      out += serializeNode(doc.body.childNodes[i]);
    }
    return out;
  } catch {
    const escaped = escapeRichTextHtml(rawHtml);
    return convertInlineMarkdown ? applyInlineMarkdownToEscaped(escaped) : escaped;
  }
}

function isRichHtmlEmpty(raw?: string): boolean {
  if (!raw) return true;
  if (/<li\b/i.test(raw)) return false;
  return raw
    .replace(/<\/?(b|i|u|strong|em|ul|ol|li|p|div|br|span)(\s[^>]*)?>/gi, '')
    .replace(/&nbsp;/gi, ' ')
    .trim() === '';
}

const AutoResizeTextarea: React.FC<AutoResizeTextareaProps> = React.memo(
  ({
    value = '',
    onChange,
    minRows = 2,
    className = '',
    style,
    enableRichText = true,
    onFocus,
    onBlur,
    placeholder,
    disabled,
    readOnly,
    registerFlush,
  }) => {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isFocusedRef = useRef(false);
  const isComposingRef = useRef(false);
  const hasMountedDomRef = useRef(false);
  const lastEmittedValueRef = useRef<string>(value || '');
  const prevPropValueRef = useRef<string>(value || '');
  const recentCommitsRef = useRef<Set<string>>(new Set());
  const lastLocalCommitAtRef = useRef<number>(0);
  const pendingHtmlRef = useRef<string | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [isFocused, setIsFocused] = useState(false);
  const [hasLocalContent, setHasLocalContent] = useState<boolean>(() => !isRichHtmlEmpty(value));
  const blurTimeoutRef = useRef<any>(null);
  const [activeFormats, setActiveFormats] = useState({
    bold: false,
    italic: false,
    bullet: false,
    number: false,
  });

  const isAmberTheme = className.includes('amber');

  // Convert incoming value (markdown or plain text) to sanitized HTML
  const toHtml = useCallback((raw: string): string => {
    if (!raw) return '';

    // Check BEFORE markdown conversion so math expressions like "**Suhu** < 4°C" are NOT misclassified as HTML
    if (/<\/?(b|i|u|strong|em|ul|ol|li|p|div|br|span)(\s[^>]*)?>/i.test(raw)) {
      return sanitizeVisitRichHtml(raw, true);
    }

    // Escape special HTML characters FIRST, then apply safe inline markdown
    const html = applyInlineMarkdownToEscaped(escapeRichTextHtml(raw));

    const lines = html.split('\n');
    const result: string[] = [];
    let inUl = false;
    let inOl = false;

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('• ') || trimmed.startsWith('- ')) {
        if (inOl) {
          result.push('</ol>');
          inOl = false;
        }
        if (!inUl) {
          result.push('<ul>');
          inUl = true;
        }
        result.push(`<li>${trimmed.slice(2)}</li>`);
      } else if (/^\d+\.\s/.test(trimmed)) {
        if (inUl) {
          result.push('</ul>');
          inUl = false;
        }
        if (!inOl) {
          result.push('<ol>');
          inOl = true;
        }
        result.push(`<li>${trimmed.replace(/^\d+\.\s*/, '')}</li>`);
      } else {
        if (inUl) {
          result.push('</ul>');
          inUl = false;
        }
        if (inOl) {
          result.push('</ol>');
          inOl = false;
        }
        result.push(line ? `<div>${line}</div>` : '<div><br></div>');
      }
    }

    if (inUl) result.push('</ul>');
    if (inOl) result.push('</ol>');

    return result.join('');
  }, []);

  const updateActiveFormats = useCallback(() => {
    if (typeof document === 'undefined') return;
    try {
      const isBold = document.queryCommandState('bold');
      const isItalic = document.queryCommandState('italic');
      let isBullet = document.queryCommandState('insertUnorderedList');
      let isNumber = document.queryCommandState('insertOrderedList');

      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && editorRef.current) {
        const anchor = sel.anchorNode;
        const parentLi = (anchor?.nodeType === Node.ELEMENT_NODE ? (anchor as HTMLElement) : anchor?.parentElement)?.closest('li');
        if (parentLi) {
          if (parentLi.closest('ol')) isNumber = true;
          if (parentLi.closest('ul')) isBullet = true;
        } else {
          const range = sel.getRangeAt(0);
          const rangeToStart = range.cloneRange();
          rangeToStart.setStart(editorRef.current, 0);
          const textBefore = rangeToStart.toString();
          const currentLine = textBefore.split('\n').pop() || '';
          if (/^(\s*)[•\-*]/.test(currentLine)) isBullet = true;
          if (/^(\s*)\d+\./.test(currentLine)) isNumber = true;
        }
      }

      setActiveFormats({
        bold: isBold,
        italic: isItalic,
        bullet: isBullet,
        number: isNumber,
      });
    } catch (_) {}
  }, []);

  const extractCurrentHtml = useCallback((el: HTMLDivElement): string => {
    let html = sanitizeVisitRichHtml(el.innerHTML, false);
    const textContent = el.textContent || '';
    const hasList = el.querySelector('li') !== null;
    if (!textContent.trim() && !hasList) {
      html = '';
    }
    return html;
  }, []);

  const commitPendingNow = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    let valToCommit: string | null = null;
    if (pendingHtmlRef.current !== null) {
      valToCommit = pendingHtmlRef.current;
      pendingHtmlRef.current = null;
    } else if (editorRef.current && (isFocusedRef.current || isComposingRef.current)) {
      const liveHtml = extractCurrentHtml(editorRef.current);
      if (
        liveHtml !== lastEmittedValueRef.current &&
        liveHtml !== toHtml(lastEmittedValueRef.current)
      ) {
        valToCommit = liveHtml;
      }
    }

    if (valToCommit !== null) {
      lastEmittedValueRef.current = valToCommit;
      recentCommitsRef.current.add(valToCommit);
      if (recentCommitsRef.current.size > 12) {
        const first = recentCommitsRef.current.values().next().value;
        if (first !== undefined) recentCommitsRef.current.delete(first);
      }
      lastLocalCommitAtRef.current = Date.now();
      setHasLocalContent(!isRichHtmlEmpty(valToCommit));
      if (onChangeRef.current) {
        onChangeRef.current({ target: { value: valToCommit } } as any);
      }
    }
  }, [extractCurrentHtml, toHtml]);

  // Register synchronous flush hook so section switch / TARO AI / Preview / Back NEVER lose uncommitted typing
  useEffect(() => {
    const unregister = registerFlush ? registerFlush(commitPendingNow) : undefined;
    return () => {
      if (unregister) unregister();
      commitPendingNow();
    };
  }, [registerFlush, commitPendingNow]);

  // Sync ONLY genuine external value changes (initial mount, TARO AI, Preset, Voice Dictation, Cloud Sync)
  // NEVER overwrite DOM while user is typing, composing IME text, or when delayed prop echoes arrive!
  useLayoutEffect(() => {
    const el = editorRef.current;
    if (!el) return;

    const incoming = value || '';
    if (!hasMountedDomRef.current) {
      hasMountedDomRef.current = true;
      lastEmittedValueRef.current = incoming;
      prevPropValueRef.current = incoming;
      const initialHtml = toHtml(incoming);
      if (el.innerHTML !== initialHtml) {
        el.innerHTML = initialHtml;
      }
      setHasLocalContent(!isRichHtmlEmpty(incoming));
      return;
    }

    const prevProp = prevPropValueRef.current;
    prevPropValueRef.current = incoming;

    // 1. Prop caught up with our latest local commit -> clean up echo tracking & leave DOM untouched
    if (incoming === lastEmittedValueRef.current) {
      recentCommitsRef.current.clear();
      setHasLocalContent(!isRichHtmlEmpty(incoming));
      return;
    }

    // 2. Uncommitted local typing or active mobile IME composition -> NEVER clobber DOM!
    if (pendingHtmlRef.current !== null || isComposingRef.current) {
      return;
    }

    // 3. Stale delayed echo from an earlier local commit still propagating through React -> IGNORE!
    if (
      recentCommitsRef.current.has(incoming) &&
      Date.now() - lastLocalCommitAtRef.current < 4000
    ) {
      return;
    }

    // 4. Unrelated parent re-render while focused -> leave DOM untouched
    if (isFocusedRef.current && incoming === prevProp) {
      return;
    }

    // 5. Genuine external update (e.g. TARO AI Auto-Isi, Preset Template, Voice Dictation, Remote Sync)
    const targetHtml = toHtml(incoming);
    lastEmittedValueRef.current = incoming;
    setHasLocalContent(!isRichHtmlEmpty(incoming));
    if (el.innerHTML !== targetHtml) {
      el.innerHTML = targetHtml;
    }
  }, [value, toHtml]);

  const handleInput = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;

    const html = extractCurrentHtml(el);
    setHasLocalContent(!isRichHtmlEmpty(html));

    // Wait for mobile IME composition to finish before committing to parent state
    if (isComposingRef.current) {
      return;
    }

    pendingHtmlRef.current = html;
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      commitPendingNow();
    }, 180);

    updateActiveFormats();
  }, [extractCurrentHtml, commitPendingNow, updateActiveFormats]);

  const handleFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
    isFocusedRef.current = true;
    setIsFocused(true);
    updateActiveFormats();
    if (onFocus) onFocus(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    isFocusedRef.current = false;
    isComposingRef.current = false;
    // Immediately flush latest DOM HTML synchronously on blur so mobile autocorrect commits are NEVER lost!
    if (editorRef.current) {
      pendingHtmlRef.current = extractCurrentHtml(editorRef.current);
    }
    commitPendingNow();
    blurTimeoutRef.current = setTimeout(() => {
      setIsFocused(false);
    }, 220);
    if (onBlur) onBlur(e);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // 1. Enter key handling for automatic bullet & numbered list continuation
    if (e.key === 'Enter' && !e.shiftKey) {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || !editorRef.current) return;

      const anchor = sel.anchorNode;
      const parentLi = (anchor?.nodeType === Node.ELEMENT_NODE ? (anchor as HTMLElement) : anchor?.parentElement)?.closest('li');

      // Case A: Inside native <ul> / <ol> <li>
      if (parentLi) {
        const text = parentLi.textContent?.trim() || '';
        if (!text) {
          // Empty list item -> exit list
          e.preventDefault();
          document.execCommand('outdent', false);
          document.execCommand('formatBlock', false, 'div');
          handleInput();
          return;
        }
        // If it has text, browser natively inserts next <li> on Enter
        setTimeout(() => {
          handleInput();
          updateActiveFormats();
        }, 10);
        return;
      }

      // Case B: Plain text lines with bullet (•, -, *) or number (1., 2.)
      const range = sel.getRangeAt(0);
      const rangeToStart = range.cloneRange();
      rangeToStart.setStart(editorRef.current, 0);
      const textBefore = rangeToStart.toString();
      const currentLine = textBefore.split('\n').pop() || '';

      // Check for bullet: •, -, *
      const bulletMatch = currentLine.match(/^(\s*)([•\-*])\s*(.*)$/);
      if (bulletMatch) {
        e.preventDefault();
        const [_, indent, symbol, content] = bulletMatch;
        if (!content.trim()) {
          // Empty bullet line -> clear line and exit
          document.execCommand('delete', false);
          document.execCommand('insertParagraph', false);
        } else {
          // Continue bullet on next line
          document.execCommand('insertParagraph', false);
          document.execCommand('insertText', false, `${indent}• `);
        }
        handleInput();
        return;
      }

      // Check for numbered list: 1., 2. etc.
      const numMatch = currentLine.match(/^(\s*)(\d+)\.\s*(.*)$/);
      if (numMatch) {
        e.preventDefault();
        const [_, indent, numStr, content] = numMatch;
        if (!content.trim()) {
          // Empty number line -> clear line and exit
          document.execCommand('delete', false);
          document.execCommand('insertParagraph', false);
        } else {
          // Continue next number
          const nextNum = parseInt(numStr, 10) + 1;
          document.execCommand('insertParagraph', false);
          document.execCommand('insertText', false, `${indent}${nextNum}. `);
        }
        handleInput();
        return;
      }

      // Check for checklist: ✓
      const checkMatch = currentLine.match(/^(\s*)(✓)\s*(.*)$/);
      if (checkMatch) {
        e.preventDefault();
        const [_, indent, symbol, content] = checkMatch;
        if (!content.trim()) {
          document.execCommand('delete', false);
          document.execCommand('insertParagraph', false);
        } else {
          document.execCommand('insertParagraph', false);
          document.execCommand('insertText', false, `${indent}${symbol} `);
        }
        handleInput();
        return;
      }
    }

    // 2. Backspace key handling on empty prefix
    if (e.key === 'Backspace') {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || !editorRef.current) return;
      const range = sel.getRangeAt(0);
      const rangeToStart = range.cloneRange();
      rangeToStart.setStart(editorRef.current, 0);
      const textBefore = rangeToStart.toString();
      const currentLine = textBefore.split('\n').pop() || '';
      if (/^(\s*)([•\-*]|✓|\d+\.)\s*$/.test(currentLine)) {
        e.preventDefault();
        document.execCommand('delete', false);
        handleInput();
        return;
      }
    }
  };

  const applyFormat = (
    type: 'bold' | 'italic' | 'bullet' | 'number' | 'check' | 'quote' | 'case' | 'clear'
  ) => {
    const el = editorRef.current;
    if (!el) return;

    el.focus();

    switch (type) {
      case 'bold': {
        document.execCommand('bold', false);
        break;
      }
      case 'italic': {
        document.execCommand('italic', false);
        break;
      }
      case 'bullet': {
        if (!el.textContent?.trim() && !el.querySelector('li')) {
          el.innerHTML = '<ul><li><br></li></ul>';
          const li = el.querySelector('li');
          if (li) {
            const newRange = document.createRange();
            newRange.setStart(li, 0);
            newRange.collapse(true);
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(newRange);
          }
        } else {
          document.execCommand('insertUnorderedList', false);
        }
        break;
      }
      case 'number': {
        if (!el.textContent?.trim() && !el.querySelector('li')) {
          el.innerHTML = '<ol><li><br></li></ol>';
          const li = el.querySelector('li');
          if (li) {
            const newRange = document.createRange();
            newRange.setStart(li, 0);
            newRange.collapse(true);
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(newRange);
          }
        } else {
          document.execCommand('insertOrderedList', false);
        }
        break;
      }
      case 'check': {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          const selected = range.toString();
          if (selected.startsWith('✓ ')) {
            document.execCommand('insertText', false, selected.slice(2));
          } else if (selected.length > 0) {
            document.execCommand('insertText', false, `✓ ${selected}`);
          } else {
            document.execCommand('insertText', false, '✓ ');
          }
        }
        break;
      }
      case 'quote': {
        document.execCommand('formatBlock', false, 'blockquote');
        break;
      }
      case 'case': {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
          const selected = sel.toString();
          if (selected.length > 0) {
            let transformed = selected;
            if (selected === selected.toUpperCase()) {
              transformed = selected.toLowerCase();
            } else if (selected === selected.toLowerCase()) {
              transformed = selected.replace(/\b\w/g, (c) => c.toUpperCase());
            } else {
              transformed = selected.toUpperCase();
            }
            document.execCommand('insertText', false, transformed);
          }
        }
        break;
      }
      case 'clear': {
        document.execCommand('removeFormat', false);
        document.execCommand('formatBlock', false, 'div');
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
          const text = sel.toString();
          if (/[*•✓]/.test(text) || /^\d+\.\s*/m.test(text)) {
            const cleaned = text.replace(/[*•✓]/g, '').replace(/^\d+\.\s*/gm, '');
            document.execCommand('insertText', false, cleaned);
          }
        }
        break;
      }
    }

    pendingHtmlRef.current = extractCurrentHtml(el);
    commitPendingNow();
    updateActiveFormats();
  };

  if (!enableRichText) {
    return (
      <textarea
        ref={textareaRef}
        rows={minRows}
        value={value}
        onChange={(e) => {
          if (onChange) onChange(e);
        }}
        style={{
          ...style,
          boxSizing: 'border-box',
          overflow: 'hidden',
          resize: 'none',
        }}
        className={className}
        placeholder={placeholder}
      />
    );
  }

  const isEmpty = !hasLocalContent;

  return (
    <div
      onClick={() => editorRef.current?.focus()}
      className={`relative w-full rounded-xl transition-all duration-200 cursor-text ${
        isFocused
          ? isAmberTheme
            ? 'border border-amber-400 ring-2 ring-amber-400/25 bg-white shadow-xs'
            : 'border border-teal-500 ring-2 ring-teal-500/20 bg-white shadow-xs'
          : isAmberTheme
          ? 'border border-amber-300/80 bg-amber-50/40 hover:border-amber-400'
          : 'border border-slate-200 bg-slate-50/70 hover:border-slate-300'
      }`}
    >
      {/* Mount Rich Text Toolbar ONLY when focused (eliminates ~480 hidden SVG DOM nodes across 60 editors!) */}
      {isFocused && (
      <div
        className={`w-full overflow-hidden ${
          isAmberTheme
            ? 'border-b border-amber-200/70 bg-amber-50/60 px-2 sm:px-2.5 py-1 pointer-events-auto'
            : 'border-b border-slate-100 bg-slate-50/90 px-2 sm:px-2.5 py-1 pointer-events-auto'
        }`}
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onTouchStart={() => {
          if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
        }}
      >
        <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {/* Bold */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={() => applyFormat('bold')}
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center active:scale-95 transition-all shrink-0 cursor-pointer shadow-2xs ${
              activeFormats.bold
                ? 'bg-teal-600 text-white font-bold'
                : 'text-slate-600 hover:text-teal-700 hover:bg-white'
            }`}
            title="Tebal Langsung (Bold)"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>

          {/* Italic */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={() => applyFormat('italic')}
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center active:scale-95 transition-all shrink-0 cursor-pointer shadow-2xs ${
              activeFormats.italic
                ? 'bg-teal-600 text-white font-bold'
                : 'text-slate-600 hover:text-teal-700 hover:bg-white'
            }`}
            title="Miring Langsung (Italic)"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>

          {/* Divider */}
          <div className="w-px h-3.5 bg-slate-200/90 shrink-0 mx-0.5 sm:mx-1" />

          {/* Bullet List */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={() => applyFormat('bullet')}
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center active:scale-95 transition-all shrink-0 cursor-pointer shadow-2xs ${
              activeFormats.bullet
                ? 'bg-teal-600 text-white font-bold'
                : 'text-slate-600 hover:text-teal-700 hover:bg-white'
            }`}
            title="Daftar Poin (Auto-Bullet on Enter)"
          >
            <List className="w-3.5 h-3.5" />
          </button>

          {/* Numbered List */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={() => applyFormat('number')}
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center active:scale-95 transition-all shrink-0 cursor-pointer shadow-2xs ${
              activeFormats.number
                ? 'bg-teal-600 text-white font-bold'
                : 'text-slate-600 hover:text-teal-700 hover:bg-white'
            }`}
            title="Daftar Angka (Auto-Increment on Enter)"
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>

          {/* Checklist */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={() => applyFormat('check')}
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-teal-700 hover:bg-white active:scale-95 transition-all shrink-0 cursor-pointer shadow-2xs"
            title="Daftar Centang (Checklist)"
          >
            <CheckSquare className="w-3.5 h-3.5" />
          </button>

          {/* Divider */}
          <div className="w-px h-3.5 bg-slate-200/90 shrink-0 mx-0.5 sm:mx-1" />

          {/* Quote */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={() => applyFormat('quote')}
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-teal-700 hover:bg-white active:scale-95 transition-all shrink-0 cursor-pointer shadow-2xs"
            title="Kutipan / Catatan (Quote)"
          >
            <Quote className="w-3.5 h-3.5" />
          </button>

          {/* Case Transform */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={() => applyFormat('case')}
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-teal-700 hover:bg-white active:scale-95 transition-all shrink-0 cursor-pointer shadow-2xs"
            title="Ubah Kapitalisasi (Case Transform)"
          >
            <Type className="w-3.5 h-3.5" />
          </button>

          {/* Divider */}
          <div className="w-px h-3.5 bg-slate-200/90 shrink-0 mx-0.5 sm:mx-1" />

          {/* Clear Format */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={() => applyFormat('clear')}
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 active:scale-95 transition-all shrink-0 cursor-pointer shadow-2xs"
            title="Hapus Format (Clear Formatting)"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      )}

      {/* Editor Container with Placeholder Overlay */}
      <div className="relative w-full">
        {isEmpty && placeholder && (
          <div className="pointer-events-none absolute left-2 sm:left-2.5 top-2 sm:top-2.5 text-slate-400 text-[11.6px] leading-[1.5] select-none">
            {placeholder}
          </div>
        )}

        <div
          ref={editorRef}
          contentEditable={!disabled && !readOnly}
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          onFocus={handleFocus}
          onBlur={handleBlur}
          onInput={handleInput}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={() => {
            isComposingRef.current = false;
            if (editorRef.current) {
              pendingHtmlRef.current = extractCurrentHtml(editorRef.current);
              commitPendingNow();
            }
          }}
          onKeyDown={handleKeyDown}
          onKeyUp={updateActiveFormats}
          onMouseUp={updateActiveFormats}
          style={{
            minHeight: `${minRows * 20 + 12}px`,
            outline: 'none',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            ...style,
          }}
          className={`w-full bg-transparent p-2 sm:p-2.5 text-[11.6px] leading-[1.5] outline-none transition cursor-text select-text ${
            isAmberTheme ? 'font-bold text-slate-900' : 'text-slate-800'
          } [&_b]:font-black [&_strong]:font-black [&_i]:italic [&_em]:italic [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-1 [&_li]:my-0.5 [&_blockquote]:border-l-2 [&_blockquote]:border-teal-500 [&_blockquote]:pl-2.5 [&_blockquote]:italic [&_blockquote]:text-slate-600`}
        />
      </div>
    </div>
  );
},
(prev, next) =>
  prev.value === next.value &&
  prev.minRows === next.minRows &&
  prev.className === next.className &&
  prev.placeholder === next.placeholder &&
  prev.disabled === next.disabled &&
  prev.readOnly === next.readOnly &&
  prev.enableRichText === next.enableRichText
);
AutoResizeTextarea.displayName = 'AutoResizeTextarea';
// ============================================================================
const IDB_NAME = 'fmcu_visit_gdrive_cache_db';
const savePhotosToIdb = saveVisitPhotosToIdb;
const loadPhotosFromIdb = loadVisitPhotosFromIdb;

// Default GAS WebApp Endpoint & Target GDrive Folder (1IjruNS9pl5llP4k1VAlRNUhAvIEGql1a)
const FMCU_GDRIVE_FOLDER_ID = '1IjruNS9pl5llP4k1VAlRNUhAvIEGql1a';
const FMCU_GDRIVE_FOLDER_URL =
  'https://drive.google.com/drive/u/3/folders/1IjruNS9pl5llP4k1VAlRNUhAvIEGql1a';
const DEFAULT_GAS_GDRIVE_URL =
  'https://script.google.com/macros/s/AKfycbxSL7hmNr0oGgAR19o3KYR3AMSHD2b9tY3uZ196AS_XTzTA9Wv3OGxE_NZ6ZGUnDe_EeQ/exec';

const uploadPhotoToGasGDrive = async (params: {
  base64Data: string;
  filename: string;
  storeCode: string;
  storeName: string;
  visitorName: string;
  visitDate: string;
  section: string;
}): Promise<{ driveFileId: string; driveUrl: string; synced: boolean }> => {
  const res = await uploadVisitPhotoToGDrive(params);
  return {
    driveFileId: res.driveFileId || `GDRIVE_${params.storeCode}_${Date.now()}`,
    driveUrl: res.driveUrl || FMCU_GDRIVE_FOLDER_URL,
    synced: res.synced,
  };
};

// 5 Preset Temuan Resmi FMCU
const FINDING_PRESETS = [
  {
    id: 'preset-food-safety',
    label: 'Template: Produk / Bahan Baku Expired',
    category: 'Expired',
    temuan: 'Ditemukan produk/bahan baku yang telah melewati masa expired date pada chiller penyimpanan.',
    kondisiIdeal: 'Semua produk dan bahan baku yang tersimpan di chiller/area penyimpanan tidak ada yang melewati masa kadaluarsa (expired).',
    penyebab: 'Kurangnya ketelitian saat pengecekan rutin dan tidak dilakukan double check FEFO.',
    dampak: '• Berisiko menurunkan kualitas dan keamanan pangan.\n• Dapat menyebabkan produk tidak layak konsumsi.',
    tindakanPerbaikan: 'Memisahkan dan memusnahkan (waste) produk yang expired serta melakukan pengecekan FEFO setiap pergantian shift.',
    hasil: 'Akan dimonitoring pada visit berikutnya'
  },
  {
    id: 'preset-alat-takar',
    label: 'Template: Alat Takar / SOP Produksi',
    category: 'Tools',
    temuan: 'Penggunaan alat takar di bar station tidak sesuai dengan takaran standar SOP (menggunakan sendok manual non-standar).',
    kondisiIdeal: 'Penggunaan alat takar wajib sesuai standar dan ketentuan masing-masing produk agar takaran bahan konsisten.',
    penyebab: 'Kurangnya pengawasan terhadap penggunaan alat takar saat operasional.',
    dampak: '• Rasa dan kualitas produk menjadi tidak konsisten.\n• Berpotensi menyebabkan selisih HPP / pemborosan bahan baku.',
    tindakanPerbaikan: 'Mengganti alat takar sesuai standar yang ditetapkan dan melakukan briefing ulang kepada crew.',
    hasil: 'Akan dimonitoring pada visit berikutnya'
  },
  {
    id: 'preset-kebersihan',
    label: 'Template: Kebersihan & Sanitasi Area Toko',
    category: 'Lingkungan Store',
    temuan: 'Area sink dan kolong chiller kotor, berdebu tebal, serta terdapat genangan air yang tidak segera dikeringkan.',
    kondisiIdeal: 'Area toko dan fasilitas pendukung dalam kondisi bersih, kering, tidak berbau, serta lengkap sesuai standar QSC.',
    penyebab: 'Pembersihan berkala tidak dilakukan sesuai jadwal checklist kebersihan harian.',
    dampak: '• Menurunkan kenyamanan serta kepuasan pelanggan.\n• Berpotensi menjadi sumber kontaminasi silang.',
    tindakanPerbaikan: 'Melakukan pembersihan menyeluruh segera dan memperketat pengecekan checklist kebersihan per shift.',
    hasil: 'Akan dimonitoring pada visit berikutnya'
  },
  {
    id: 'preset-logbook',
    label: 'Template: Administrasi & Pengisian Logbook',
    category: 'Kelayakan',
    temuan: 'Logbook suhu chiller dan deep fryer tidak diisi secara aktual dan terlewat selama 2 hari operasional.',
    kondisiIdeal: 'Pengisian seluruh logbook operasional wajib dilakukan secara aktual dan konsisten setiap hari per shift.',
    penyebab: 'Kurangnya kedisiplinan crew dalam melakukan pencatatan rutin.',
    dampak: 'Menurunnya tingkat keterlacakan terhadap aktivitas atau kendala operasional mutu di toko.',
    tindakanPerbaikan: 'Store Head / Shift Leader melakukan briefing kembali dan verifikasi pengisian logbook setiap hari.',
    hasil: 'Akan dimonitoring pada visit berikutnya'
  },
  {
    id: 'preset-price-card',
    label: 'Template: Merchandising & Price Card',
    category: 'Equipment',
    temuan: 'Price card pada rak chiller minuman dan snack banyak yang hilang serta tidak sesuai harga tertera di POS.',
    kondisiIdeal: 'Seluruh price card pada rak dan chiller wajib terpasang lengkap dan sesuai harga aktif di POS.',
    penyebab: 'Kurangnya verifikasi saat pergantian periode promosi/harga baru.',
    dampak: 'Berpotensi menimbulkan keluhan pelanggan akibat ketidaksesuaian informasi harga.',
    tindakanPerbaikan: 'Mencetak dan memperbarui price card sesuai update harga terbaru.',
    hasil: 'Akan dimonitoring pada visit berikutnya'
  }
];

// ============================================================================
// LIGHTWEIGHT MEMOIZED EVIDENCE PHOTO CARD (ZERO LAG / ZERO OOM ON MOBILE)
// - Native <textarea> with local state + 320ms debounced sync (no contentEditable/IME lag)
// - Single <img> with loading="lazy" decoding="async" (no duplicate blur-md bitmap layer)
// - React.memo isolates typing so sibling photo cards never re-render
// ============================================================================
function normalizeCaptionPlainText(raw?: string): string {
  if (!raw) return '';
  if (!/<[a-z/][\s\S]*>/i.test(raw)) return raw;
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p|li|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function toLightweightThumbUrl(rawUrl?: string): string {
  if (!rawUrl || rawUrl === '__IDB__') return '';
  if (rawUrl.startsWith('data:')) return rawUrl;
  // Google Fife lh3.googleusercontent.com/d/<ID> supports =w480 for 8-10x smaller mobile GPU texture RAM
  if (/^https:\/\/lh3\.googleusercontent\.com\/d\/[a-zA-Z0-9_-]+$/.test(rawUrl)) {
    return `${rawUrl}=w480`;
  }
  return rawUrl;
}

interface EvidencePhotoCardProps {
  photo: EvidencePhoto;
  index: number;
  totalCount: number;
  isCa: boolean;
  isVoiceActive: boolean;
  onEditPhoto: (photo: EvidencePhoto, index: number, isCa: boolean) => void;
  onZoomPhoto: (index: number, isCa: boolean) => void;
  onUpdateCaption: (id: string, caption: string, isCa: boolean) => void;
  onMovePhoto: (index: number, direction: -1 | 1, isCa: boolean) => void;
  onRemovePhoto: (id: string, isCa: boolean, indexDisplay: number) => void;
  onToggleVoice: (voiceKey: string, currentVal: string, onAppend: (val: string) => void) => void;
  registerFlush?: (fn: () => void) => () => void;
}

const EvidencePhotoCard = React.memo<EvidencePhotoCardProps>(
  ({
    photo,
    index,
    totalCount,
    isCa,
    isVoiceActive,
    onEditPhoto,
    onZoomPhoto,
    onUpdateCaption,
    onMovePhoto,
    onRemovePhoto,
    onToggleVoice,
    registerFlush,
  }) => {
    const initialCaption = normalizeCaptionPlainText(photo.caption);
    const [localCaption, setLocalCaption] = useState<string>(() => initialCaption);
    const isFocusedRef = useRef(false);
    const isComposingRef = useRef(false);
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingCaptionRef = useRef<string | null>(null);
    const lastCommittedCaptionRef = useRef<string>(initialCaption);
    const prevPropCaptionRef = useRef<string>(initialCaption);
    const recentCommitsRef = useRef<Set<string>>(new Set());
    const lastLocalCommitAtRef = useRef<number>(0);
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const onUpdateCaptionRef = useRef(onUpdateCaption);
    onUpdateCaptionRef.current = onUpdateCaption;

    const resizeTextarea = useCallback(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${Math.max(54, Math.min(el.scrollHeight, 260))}px`;
    }, []);

    const commitCaptionNow = useCallback(() => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      if (pendingCaptionRef.current !== null) {
        const valToCommit = pendingCaptionRef.current;
        pendingCaptionRef.current = null;
        lastCommittedCaptionRef.current = valToCommit;
        recentCommitsRef.current.add(valToCommit);
        if (recentCommitsRef.current.size > 12) {
          const first = recentCommitsRef.current.values().next().value;
          if (first !== undefined) recentCommitsRef.current.delete(first);
        }
        lastLocalCommitAtRef.current = Date.now();
        onUpdateCaptionRef.current(photo.id, valToCommit, isCa);
      }
    }, [photo.id, isCa]);

    // Sync ONLY genuine external updates (Edit Modal, Voice Dictation, Cloud Sync).
    // NEVER revert localCaption back to a stale earlier prop echo after blur!
    useEffect(() => {
      const incoming = normalizeCaptionPlainText(photo.caption);
      const prevProp = prevPropCaptionRef.current;
      prevPropCaptionRef.current = incoming;

      if (incoming === lastCommittedCaptionRef.current) {
        recentCommitsRef.current.clear();
        return;
      }
      if (isFocusedRef.current || isComposingRef.current || pendingCaptionRef.current !== null) {
        return;
      }
      if (
        recentCommitsRef.current.has(incoming) &&
        Date.now() - lastLocalCommitAtRef.current < 4000
      ) {
        return;
      }
      if (incoming === prevProp) {
        return;
      }
      lastCommittedCaptionRef.current = incoming;
      setLocalCaption((prev) => (prev === incoming ? prev : incoming));
    }, [photo.caption]);

    useLayoutEffect(() => {
      resizeTextarea();
    }, [localCaption, resizeTextarea]);

    // Register synchronous flush hook + flush cleanly on unmount (e.g. switching section / Preview / Back)
    useEffect(() => {
      const unregister = registerFlush ? registerFlush(commitCaptionNow) : undefined;
      return () => {
        if (unregister) unregister();
        commitCaptionNow();
      };
    }, [registerFlush, commitCaptionNow]);

    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const nextVal = e.target.value;
      setLocalCaption(nextVal);
      pendingCaptionRef.current = nextVal;
      if (isComposingRef.current) return;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        commitCaptionNow();
      }, 180);
    };

    const handleBlur = () => {
      isFocusedRef.current = false;
      isComposingRef.current = false;
      commitCaptionNow();
    };

    const handleVoiceClick = () => {
      commitCaptionNow();
      onToggleVoice(`ev-${photo.id}`, localCaption, (mergedText) => {
        setLocalCaption(mergedText);
        pendingCaptionRef.current = null;
        if (debounceRef.current) {
          clearTimeout(debounceRef.current);
          debounceRef.current = null;
        }
        lastCommittedCaptionRef.current = mergedText;
        recentCommitsRef.current.add(mergedText);
        lastLocalCommitAtRef.current = Date.now();
        onUpdateCaptionRef.current(photo.id, mergedText, isCa);
      });
    };

    return (
      <div className="visit-perf-card-photo border border-slate-200/90 rounded-2xl p-2 sm:p-3 bg-white space-y-2 relative shadow-xs flex flex-col justify-between">
        <div>
          {/* Single crisp thumbnail — zero duplicate blur-md bitmap or live GPU backdrop blur */}
          <div className="h-32 sm:h-40 md:h-48 bg-slate-900 rounded-xl overflow-hidden relative flex items-center justify-center border border-slate-200/90 group">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                commitCaptionNow();
                onEditPhoto({ ...photo, caption: localCaption }, index, isCa);
              }}
              className="absolute top-1.5 left-1.5 z-30 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-slate-900/90 hover:bg-black text-white flex items-center justify-center shadow-md transition active:scale-90 cursor-pointer border border-white/40 touch-manipulation"
              title="Edit Foto (Potong, Beri Tanda, Putar 90°, Keterangan)"
            >
              <Pencil className="w-3.5 h-3.5 text-teal-300 pointer-events-none" />
            </button>

            <span className="absolute top-1.5 right-1.5 z-20 text-[9px] sm:text-[10px] font-black px-1.5 sm:px-2 py-0.5 rounded-full bg-slate-900/85 text-white border border-white/20 pointer-events-none select-none">
              #{index + 1}
            </span>

            {photo.photoUrl && photo.photoUrl !== '__IDB__' ? (
              <img
                src={toLightweightThumbUrl(photo.photoUrl)}
                alt={`Evidence ${index + 1}`}
                loading="lazy"
                decoding="async"
                className="relative z-10 max-w-full max-h-full object-contain cursor-zoom-in select-none"
                onClick={() => {
                  commitCaptionNow();
                  onZoomPhoto(index, isCa);
                }}
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-slate-400 text-[10px] gap-1">
                <Camera className="w-5 h-5 opacity-60" />
                <span>Memuat foto...</span>
              </div>
            )}

            <div className="absolute inset-0 z-20 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none select-none">
              <span className="bg-slate-900/85 text-white text-[9px] font-bold px-2 py-1 rounded-full flex items-center gap-1 shadow-md">
                <Maximize2 className="w-3 h-3 text-teal-300" />
                <span>Perbesar</span>
              </span>
            </div>
          </div>

          {/* Keterangan & Actions */}
          <div className="space-y-1.5 mt-2">
            <div className="flex items-center justify-between gap-1 text-[9px] sm:text-[10px] font-bold text-slate-500">
              <div className="flex items-center gap-1 min-w-0">
                <span className="truncate">FOTO #{index + 1}</span>
                {totalCount > 1 && (
                  <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 overflow-hidden shrink-0">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => {
                        commitCaptionNow();
                        onMovePhoto(index, -1, isCa);
                      }}
                      className="w-5 h-5 flex items-center justify-center text-slate-600 hover:bg-slate-200/70 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                      title="Geser foto ke kiri"
                      aria-label={`Geser foto ${index + 1} ke kiri`}
                    >
                      <ChevronLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={index >= totalCount - 1}
                      onClick={() => {
                        commitCaptionNow();
                        onMovePhoto(index, 1, isCa);
                      }}
                      className="w-5 h-5 flex items-center justify-center text-slate-600 hover:bg-slate-200/70 border-l border-slate-200 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                      title="Geser foto ke kanan"
                      aria-label={`Geser foto ${index + 1} ke kanan`}
                    >
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleVoiceClick}
                  className={`px-1.5 py-0.5 rounded-md font-bold transition flex items-center gap-1 cursor-pointer text-[9px] sm:text-[10px] ${
                    isVoiceActive
                      ? 'bg-rose-600 text-white animate-pulse'
                      : 'bg-teal-50 text-teal-800 hover:bg-teal-100'
                  }`}
                >
                  <Mic className="w-2.5 h-2.5 text-rose-500" />
                  <span>{isVoiceActive ? 'Stop' : 'Dikte'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRemovePhoto(photo.id, isCa, index + 1)}
                  className="px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700 hover:bg-rose-100 transition cursor-pointer text-[9px] sm:text-[10px]"
                >
                  Hapus
                </button>
              </div>
            </div>

            <textarea
              ref={textareaRef}
              rows={2}
              value={localCaption}
              onFocus={() => {
                isFocusedRef.current = true;
              }}
              onBlur={handleBlur}
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={(e) => {
                isComposingRef.current = false;
                const val = (e.target as HTMLTextAreaElement).value;
                setLocalCaption(val);
                pendingCaptionRef.current = val;
                commitCaptionNow();
              }}
              onChange={handleChange}
              placeholder="Deskripsi temuan foto..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-[11px] sm:text-xs text-slate-800 focus:bg-white focus:border-teal-500 outline-none leading-[1.4] resize-none overflow-hidden"
            />
          </div>
        </div>

        <div className="text-[8.5px] sm:text-[9.5px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200 flex items-center justify-between gap-1 mt-1">
          <span className="flex items-center gap-1 truncate">
            <Cloud className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
            <span className="truncate">GDrive (GAS)</span>
          </span>
          <span className="text-[8.5px] text-emerald-600 shrink-0">{photo.timestamp}</span>
        </div>
      </div>
    );
  }
);
EvidencePhotoCard.displayName = 'EvidencePhotoCard';

export const VisitReportForm: React.FC<VisitReportFormProps> = ({
  agenda,
  allAgendas = [],
  onUpdateAgenda,
  user,
  onBack,
}) => {
  const draftKey = `fmcu_visit_report_${agenda.id}`;
  const matchedLocalDraftKeyRef = useRef<string>(draftKey);
  const skipInitialAutoSaveRef = useRef<boolean>(true);

  // Non-disruptive SW update lock while field user is actively editing Visit Report
  useEffect(() => {
    const win = window as any;
    win.__fmcuActiveFormLock = true;
    return () => {
      win.__fmcuActiveFormLock = false;
    };
  }, []);
  const lastHydratedUpdatedAtMsRef = useRef<number>(-1);
  const lastLocalEditMsRef = useRef<number>(0);
  const lastSavedIdbPhotoSigRef = useRef<string>('');
  const pendingEditorFlushersRef = useRef<Set<() => void>>(new Set());

  const registerEditorFlush = useCallback((fn: () => void) => {
    pendingEditorFlushersRef.current.add(fn);
    return () => {
      pendingEditorFlushersRef.current.delete(fn);
    };
  }, []);

  const flushAllEditors = useCallback(() => {
    pendingEditorFlushersRef.current.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore individual editor flush errors
      }
    });
  }, []);

  const isAnyFormEditorFocused = useCallback((): boolean => {
    if (typeof document === 'undefined') return false;
    const active = document.activeElement as HTMLElement | null;
    if (!active) return false;
    return (
      active.tagName === 'TEXTAREA' ||
      active.tagName === 'INPUT' ||
      active.isContentEditable
    );
  }, []);

  const getCurrentWibTime = () => formatTimeWib(getTrustedNow().now);

  // Strict per-user privilege: ONLY Aan Bagus Permana can manually edit Actual IN/OUT times
  const canEditActualTime = React.useMemo(() => canUserManuallyEditAttendance(user), [user]);

  const toHtmlTimeInputValue = (wibStr?: string): string => {
    const match = String(wibStr || '')
      .replace(/WIB/i, '')
      .trim()
      .match(/^(\d{1,2}):(\d{2})/);
    if (!match) return '';
    return `${match[1].padStart(2, '0')}:${match[2]}`;
  };

  const handleManualActualTimeChange = (field: 'actualIn' | 'actualOut', rawTimeVal: string) => {
    if (!canEditActualTime) return;
    const list = allAgendas.length > 0 ? allAgendas : [agenda];
    const latestAgenda: ScheduleAgenda = {
      ...agenda,
      actualIn: formDataRef.current?.actualIn || agenda.actualIn,
      actualOut: formDataRef.current?.actualOut || agenda.actualOut,
    };
    const updatedAgenda = saveManualActualAttendanceOverride(
      user,
      latestAgenda,
      list,
      field === 'actualIn' ? { actualIn: rawTimeVal } : { actualOut: rawTimeVal }
    );
    if (!updatedAgenda) return;

    if (onUpdateAgenda) {
      onUpdateAgenda(updatedAgenda);
    }

    commitLocalFormMutation((prev) => ({
      ...prev,
      actualIn: updatedAgenda.actualIn || '',
      actualOut: updatedAgenda.actualOut || '',
      actualInSubmitted: Boolean(updatedAgenda.actualIn),
      isManualCheckIn: field === 'actualIn' ? Boolean(updatedAgenda.actualIn) : prev.isManualCheckIn,
    }));
  };

  // Idle background warm-up: preload PDF.js + worker + jsPDF + static cover/dividers while user fills form
  // Zero impact on app startup or typing, makes opening PDF Preview almost instant!
  useEffect(() => {
    let cancelled = false;
    const warmUp = () => {
      if (cancelled) return;
      preloadStaticPdfAssets();
      void preloadPdfJsEngine().catch(() => {});
    };

    const ric = (window as any).requestIdleCallback;
    const cic = (window as any).cancelIdleCallback;
    if (typeof ric === 'function') {
      const idleId = ric(warmUp, { timeout: 2500 });
      return () => {
        cancelled = true;
        if (typeof cic === 'function') cic(idleId);
      };
    }

    const timer = window.setTimeout(warmUp, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  // Non-disruptive SW reload guard: prevent background deploy reloads while user is inside Visit Form
  useEffect(() => {
    const win = window as any;
    win.__fmcuActiveFormLock = true;
    return () => {
      win.__fmcuActiveFormLock = false;
      if (win.__fmcuPendingSwReload) {
        win.__fmcuPendingSwReload = false;
        window.location.reload();
      }
    };
  }, []);

  // Dual durable lightweight draft persistence:
  // 1. Self-healing localStorage (~3 KB stub — auto-reclaims bloated caches if 5 MB quota is tight)
  // 2. Unlimited-quota IndexedDB 'visit_drafts' (<1ms write, 0 OOM — immune to localStorage eviction!)
  const saveLightDraftToLocalStorage = useCallback(
    (report: VisitReportData) => {
      safeWriteVisitDraftToLocalStorage(draftKey, report);
      void saveVisitDraftToIdb(draftKey, report);
    },
    [draftKey]
  );

  // Write heavy photo binaries to IndexedDB ONLY when photo binaries actually changed (0 IDB writes during typing!)
  const savePhotosToIdbIfChanged = useCallback(
    (report: VisitReportData, force = false) => {
      const sig = computeVisitPhotosBinarySignature(report);
      if (!force && sig === lastSavedIdbPhotoSigRef.current) return;
      lastSavedIdbPhotoSigRef.current = sig;
      savePhotosToIdb(draftKey, {
        storeFrontPhoto: report.storeFrontPhoto,
        qscSheetPhoto: report.qscSheetPhoto,
        qscSheetTop: report.qscSheetTop,
        qscSheetBottom: report.qscSheetBottom,
        evidencePhotos: report.evidencePhotos,
        caPhotos: report.caPhotos,
      });
    },
    [draftKey]
  );

  // Resolve canonical store & lookup identity anchored strictly to the clicked `agenda`
  // (NEVER derived from a potentially colliding draft!)
  const agendaIdentity = React.useMemo(() => {
    const rawTitleStore = String(agenda.title || '')
      .replace(/^Audit & Store Visit\s*[-–:]\s*Cabang\s*/i, '')
      .replace(/^(?:Visit\s*Store|Visit\s*Toko|Refershment\s*QSC|Refreshment\s*QSC)\s*[:\-–]?\s*/i, '')
      .replace(/\s*\(Toko Belum Ditentukan\)\s*$/i, '')
      .replace(/\s*-\s*SENSE\s*OF\s*URGENCY$/i, '')
      .trim();
    const rawLocationStore =
      agenda.location && !/^(?:belum ditentukan|toko belum ditentukan|-)$/i.test(agenda.location.trim())
        ? agenda.location.trim()
        : '';
    const explicitAgendaStoreName = String(agenda.storeName || '').trim();
    const cleanStoreName = explicitAgendaStoreName || rawTitleStore || rawLocationStore;
    const explicitAgendaCode =
      agenda.storeCode && String(agenda.storeCode).trim().toUpperCase() !== 'STORE'
        ? String(agenda.storeCode).trim()
        : '';

    const matchedByCode = explicitAgendaCode
      ? findMasterStoreByCodeOrName(explicitAgendaCode)
      : null;
    const matchedByName = !matchedByCode && cleanStoreName
      ? findMasterStoreByCodeOrName(cleanStoreName)
      : null;
    const matchedByLoc = !matchedByCode && !matchedByName && rawLocationStore
      ? findMasterStoreByCodeOrName(rawLocationStore)
      : null;

    // Guard: If the agenda specifies an explicit custom store name without a real storeCode,
    // only accept a Master Store match when its normalized name matches (never silently mutate into a different store!).
    let matchedMasterStore = matchedByCode || matchedByName || matchedByLoc || undefined;
    if (!matchedByCode && matchedMasterStore && explicitAgendaStoreName) {
      const normExplicit = normalizeStoreNameForCompare(explicitAgendaStoreName);
      const normMatched = normalizeStoreNameForCompare(matchedMasterStore.name);
      if (normExplicit && normMatched && normExplicit !== normMatched) {
        matchedMasterStore = undefined;
      }
    }

    const resolvedStoreName = matchedMasterStore?.name || cleanStoreName;
    const resolvedStoreCode = explicitAgendaCode || matchedMasterStore?.code || '';
    const resolvedStoreType = agenda.storeType || matchedMasterStore?.type || 'CVS';
    const resolvedStoreHead = agenda.storeHead || matchedMasterStore?.storeHead || '';
    const resolvedAreaManager = agenda.areaManager || matchedMasterStore?.areaManager || '';
    const resolvedRegionalManager =
      agenda.regionalManager || matchedMasterStore?.regionalManager || '';
    const resolvedStoreEmail =
      agenda.storeEmail ||
      matchedMasterStore?.email ||
      (resolvedStoreName
        ? `store.${resolvedStoreName.toLowerCase().replace(/[^a-z0-9]/g, '')}@familymartindonesia.com`
        : '');

    const isAdminOrExecViewer = user?.role === 'admin' || user?.role === 'executive';
    const resolvedVisitorName = isAdminOrExecViewer
      ? agenda.pic || user?.name || 'Marisa Giselina'
      : user?.name || agenda.pic || 'Marisa Giselina';
    const resolvedVisitDate = agenda.date || getTodayWibYmd();

    const lookupHint = {
      visitDate: resolvedVisitDate,
      storeCode: resolvedStoreCode || undefined,
      storeName: resolvedStoreName || undefined,
      visitorName: resolvedVisitorName || undefined,
    };

    const dateCompact =
      String(resolvedVisitDate || '').replace(/[^0-9]/g, '').slice(0, 8) || 'nodate';
    const storeIdSlug = (
      resolvedStoreCode ||
      normalizeStoreNameForCompare(resolvedStoreName).replace(/\s+/g, '-').slice(0, 24) ||
      'store'
    ).toLowerCase();
    // Content-scoped default report ID prevents overwriting another store/date/PIC's submitted report
    // when legacy row-index Excel agenda IDs (e.g. "xl-Sheet1-2-0-0") were reused across uploads!
    const defaultReportId = `report-${agenda.id}-${dateCompact}-${storeIdSlug}`;

    return {
      isAdminOrExecViewer,
      resolvedStoreName,
      resolvedStoreCode,
      resolvedStoreType,
      resolvedStoreHead,
      resolvedAreaManager,
      resolvedRegionalManager,
      resolvedStoreEmail,
      resolvedVisitorName,
      resolvedVisitDate,
      lookupHint,
      defaultReportId,
    };
  }, [
    agenda.title,
    agenda.location,
    agenda.storeName,
    agenda.storeCode,
    agenda.storeType,
    agenda.storeHead,
    agenda.areaManager,
    agenda.regionalManager,
    agenda.storeEmail,
    agenda.pic,
    agenda.date,
    user?.role,
    user?.name,
  ]);

  const agendaLookupHintRef = useRef(agendaIdentity.lookupHint);
  useEffect(() => {
    agendaLookupHintRef.current = agendaIdentity.lookupHint;
  }, [agendaIdentity.lookupHint]);

  const userEditedStoreNameRef = useRef(false);

  // Form State
  const [formData, setFormData] = useState<VisitReportData>(() => {
    const {
      isAdminOrExecViewer,
      resolvedStoreName,
      resolvedStoreCode,
      resolvedStoreType,
      resolvedStoreHead,
      resolvedAreaManager,
      resolvedRegionalManager,
      resolvedStoreEmail,
      resolvedVisitorName,
      resolvedVisitDate,
      lookupHint,
      defaultReportId,
    } = agendaIdentity;

    const savedGps = localStorage.getItem('fmcu_live_gps') || '-6.2293, 106.8256';
    const initialInTime = agenda.actualIn || '';
    const initialOutTime = agenda.actualOut || '';

    const bestLocal = findBestLocalVisitReport(agenda.id, lookupHint);
    if (bestLocal?.report && isVisitReportCompatibleWithAgenda(bestLocal.report, lookupHint)) {
      matchedLocalDraftKeyRef.current = bestLocal.sourceDraftKey;
      const parsed = bestLocal.report;
      const parsedStoreName = String(parsed.storeName || '').trim();
      const parsedStoreCode =
        parsed.storeCode && String(parsed.storeCode).trim().toUpperCase() !== 'STORE'
          ? String(parsed.storeCode).trim()
          : '';
      return filterReportWithTombstones({
        ...parsed,
        id: parsed.id || defaultReportId,
        agendaId: agenda.id,
        updatedAtMs: parsed.updatedAtMs || 0,
        actualIn: agenda.actualIn || parsed.actualIn || initialInTime,
        actualOut: agenda.actualOut || parsed.actualOut || initialOutTime,
        actualInSubmitted: Boolean(agenda.actualIn || parsed.actualIn),
        visitorName: isAdminOrExecViewer
          ? parsed.visitorName || agenda.pic || resolvedVisitorName
          : resolvedVisitorName || parsed.visitorName || 'Marisa Giselina',
        visitDate: resolvedVisitDate || parsed.visitDate,
        storeName: parsedStoreName || resolvedStoreName,
        storeCode: parsedStoreCode || resolvedStoreCode,
        storeType: parsed.storeType || resolvedStoreType,
        storeHead: parsed.storeHead || resolvedStoreHead,
        areaManager: parsed.areaManager || resolvedAreaManager,
        regionalManager: parsed.regionalManager || resolvedRegionalManager,
        storeEmail: parsed.storeEmail || resolvedStoreEmail,
      });
    }

    return {
      id: defaultReportId,
      agendaId: agenda.id,
      actualIn: initialInTime,
      actualOut: initialOutTime,
      liveGps: savedGps,
      actualInSubmitted: Boolean(agenda.actualIn),
      isManualCheckIn: false,
      storeFrontPhoto: '',
      visitorName: resolvedVisitorName,
      storeName: resolvedStoreName,
      storeCode: resolvedStoreCode,
      storeType: resolvedStoreType,
      storeHead: resolvedStoreHead,
      visitDate: resolvedVisitDate,
      areaManager: resolvedAreaManager,
      regionalManager: resolvedRegionalManager,
      storeEmail: resolvedStoreEmail,
      qscSheetPhoto: '',
      qscSheetTop: '',
      qscSheetBottom: '',
      gasSyncStatus: 'idle',
      updatedAtMs: 0,
      crews: [
        { id: `c-${agenda.id}-1`, role: 'Store Head', name: resolvedStoreHead, jobLevel: '' },
        { id: `c-${agenda.id}-2`, role: 'Shift Leader', name: '', jobLevel: '' },
        { id: `c-${agenda.id}-3`, role: 'Crew Store 1', name: '', jobLevel: '' },
        { id: `c-${agenda.id}-4`, role: 'Crew Store 2', name: '', jobLevel: '' },
      ],
      enableQsc: true,
      enableOpi: true,
      observations: [],
      enableEvidence: true,
      enableCa: true,
      evidencePhotos: [],
      caPhotos: [],
      spreadsheetUrl: '',
      assignmentNotes: 'Harap segera lakukan tindakan perbaikan (Corrective Action) sebelum batas waktu deadline yang ditentukan.',
      status: 'DRAFT',
    };
  });

  // Always-current synchronous ref for formData (kept in sync at T=0ms by commitLocalFormMutation & updateFormDataSynced)
  const formDataRef = useRef(formData);
  useEffect(() => {
    formDataRef.current = formData;
  }, [formData]);

  // Synchronous state updater for background callbacks (GPS IN/OUT, Drive URLs, network status) so formDataRef.current NEVER lags
  const updateFormDataSynced = useCallback((updater: (prev: VisitReportData) => VisitReportData) => {
    setFormData((prev) => {
      const next = updater(prev);
      formDataRef.current = next;
      return next;
    });
  }, []);

  // QSC sheet deletion tombstone helpers so deleted QSC photos NEVER resurrect from IDB or Cloud sync
  const qscDeletedStorageKey = `fmcu_visit_qsc_deleted_${agenda.id}`;
  const getQscDeletedAtMs = useCallback((): number => {
    const stateTs = Number(formDataRef.current?.qscDeletedAtMs || 0);
    let lsTs = 0;
    try {
      lsTs = Number(localStorage.getItem(qscDeletedStorageKey) || 0);
    } catch {}
    return Math.max(stateTs, Number.isFinite(lsTs) ? lsTs : 0);
  }, [qscDeletedStorageKey]);
  const markQscDeletedLocally = useCallback(
    (ts: number) => {
      try {
        localStorage.setItem(qscDeletedStorageKey, String(ts));
      } catch {}
    },
    [qscDeletedStorageKey]
  );
  const clearQscDeletedLocally = useCallback(() => {
    try {
      localStorage.removeItem(qscDeletedStorageKey);
    } catch {}
  }, [qscDeletedStorageKey]);

  // Cross-Device Real-time Sync Timestamp Ref
  const initialTimestamp = (() => {
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.updatedAtMs) return Number(parsed.updatedAtMs);
      }
    } catch {}
    return (formData as any)?.updatedAtMs || 0;
  })();
  const lastSyncTimestampRef = useRef<number>(initialTimestamp);

  // Synchronous state mutation + immediate durable draft persistence helper.
  // Eliminates React 18 async-updater stale-ref loss during beforeunload / F5 refresh!
  const commitLocalFormMutation = useCallback(
    (
      updater: (prev: VisitReportData, now: number) => VisitReportData | null,
      options?: { persistNow?: boolean; pushCloudNow?: boolean; savePhotosNow?: boolean }
    ): VisitReportData => {
      const now = Date.now();
      const base = formDataRef.current;
      const updated = updater(base, now);
      if (!updated) return base;

      const next: VisitReportData = {
        ...updated,
        id: updated.id || base.id || agendaIdentity.defaultReportId,
        agendaId: agenda.id,
        updatedAtMs: now,
      };
      lastLocalEditMsRef.current = now;
      lastSyncTimestampRef.current = now;
      // SYNCHRONOUS ref update at T=0ms so flushNowToLocalAndCloud / beforeunload ALWAYS sees the latest text!
      formDataRef.current = next;

      if (options?.persistNow !== false) {
        saveLightDraftToLocalStorage(next);
      }
      if (options?.savePhotosNow) {
        savePhotosToIdbIfChanged(next, true);
      }
      setFormData(next);
      if (options?.pushCloudNow) {
        queueMicrotask(() => {
          void pushVisitReportToCloud(next);
        });
      }
      return next;
    },
    [agenda.id, saveLightDraftToLocalStorage, savePhotosToIdbIfChanged]
  );

  // Master Store & Bestie Ownership Quick Picker State in Visit Form
  const [showStorePickerBar, setShowStorePickerBar] = useState(false);
  const [storePickerScope, setStorePickerScope] = useState<'ALL' | 'OWNED'>('ALL');
  const [storePickerSearch, setStorePickerSearch] = useState('');

  const pickableStoresForVisitor = React.useMemo(() => {
    const visitor = formData.visitorName || user?.name || agenda.pic;
    const all = getStoresWithOwnership(visitor);
    const q = storePickerSearch.trim().toLowerCase();
    return all
      .filter((s) => {
        if (storePickerScope === 'OWNED' && !s.isOwnedByBestie) return false;
        if (!q) return true;
        return (
          s.code.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.city.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.isOwnedByBestie !== b.isOwnedByBestie) return a.isOwnedByBestie ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [formData.visitorName, user?.name, agenda.pic, storePickerScope, storePickerSearch]);

  const currentStoreBestieOwner = React.useMemo(
    () => getBestieByStoreCode(formData.storeCode),
    [formData.storeCode]
  );

  const buildUpdatedAgendaTitle = useCallback((prevTitle: string, nextStoreName: string): string => {
    const t = String(prevTitle || '').trim();
    if (/^audit\s*&\s*store\s*visit\b/i.test(t)) {
      return `Audit & Store Visit - Cabang ${nextStoreName}`;
    }
    if (/^(?:refreshment|refershment)\s+qsc\b/i.test(t)) {
      return `Refreshment QSC - ${nextStoreName}`;
    }
    if (/^visit\s+toko\b/i.test(t)) {
      return `Visit Toko ${nextStoreName}`;
    }
    return `Visit Store - ${nextStoreName}`;
  }, []);

  // Keep parent `agenda` synchronized whenever the user deliberately selects or manually edits the store in Visit Form
  const syncStoreChangeToAgenda = useCallback(
    (nextStoreNameRaw: string, matchedMaster?: MasterStore | null) => {
      const nextName = (matchedMaster?.name || nextStoreNameRaw || '').trim();
      if (!nextName || !onUpdateAgenda) return;

      const nextCode = matchedMaster?.code || 'STORE';
      const curAgendaName = String(agenda.storeName || '').trim();
      const curAgendaCode = String(agenda.storeCode || 'STORE').trim().toUpperCase();
      const hasPlaceholderTitle = /(?:toko\s+belum\s+ditentukan|belum\s+ditentukan)/i.test(
        String(agenda.title || '')
      );
      const nextTitle = buildUpdatedAgendaTitle(agenda.title || '', nextName);

      agendaLookupHintRef.current = {
        ...agendaLookupHintRef.current,
        storeCode: matchedMaster?.code || undefined,
        storeName: nextName,
      };

      if (
        curAgendaName === nextName &&
        curAgendaCode === nextCode.toUpperCase() &&
        !hasPlaceholderTitle &&
        agenda.title === nextTitle
      ) {
        return;
      }

      const nextLocation = matchedMaster
        ? `${matchedMaster.name} (${matchedMaster.code}) - ${matchedMaster.city}`
        : nextName;
      const nextBestie = matchedMaster ? getBestieByStoreCode(matchedMaster.code) : '';
      const curForm = formDataRef.current;

      onUpdateAgenda({
        ...agenda,
        title: nextTitle,
        storeName: nextName,
        storeCode: nextCode,
        location: nextLocation,
        storeType: matchedMaster?.type || curForm?.storeType || agenda.storeType || 'CVS',
        storeHead: matchedMaster ? matchedMaster.storeHead || '' : curForm?.storeHead || '',
        areaManager: matchedMaster ? matchedMaster.areaManager || '' : curForm?.areaManager || '',
        regionalManager: matchedMaster
          ? matchedMaster.regionalManager || ''
          : curForm?.regionalManager || '',
        storeEmail: matchedMaster ? matchedMaster.email || '' : curForm?.storeEmail || '',
        bestieInCharge: nextBestie,
        tags: Array.from(
          new Set([
            ...(Array.isArray(agenda.tags)
              ? agenda.tags.filter((tag) => tag !== agenda.storeCode && tag !== 'STORE')
              : ['VISIT']),
            nextCode,
          ])
        ),
      });
    },
    [agenda, buildUpdatedAgendaTitle, onUpdateAgenda]
  );

  // If the agenda itself was updated by Admin/Cloud while the form is still completely untouched,
  // align the untouched form's store metadata immediately so Agenda and Form Visit never diverge.
  useEffect(() => {
    if (lastLocalEditMsRef.current > 0) return;
    if (computeVisitReportRichness(formDataRef.current) > 0) return;
    const cur = formDataRef.current;
    if (
      cur.storeName === agendaIdentity.resolvedStoreName &&
      cur.storeCode === agendaIdentity.resolvedStoreCode
    ) {
      return;
    }
    updateFormDataSynced((prev) => ({
      ...prev,
      storeName: agendaIdentity.resolvedStoreName,
      storeCode: agendaIdentity.resolvedStoreCode,
      storeType: agendaIdentity.resolvedStoreType,
      storeHead: agendaIdentity.resolvedStoreHead,
      areaManager: agendaIdentity.resolvedAreaManager,
      regionalManager: agendaIdentity.resolvedRegionalManager,
      storeEmail: agendaIdentity.resolvedStoreEmail,
      visitDate: agendaIdentity.resolvedVisitDate,
    }));
  }, [
    agendaIdentity.resolvedStoreName,
    agendaIdentity.resolvedStoreCode,
    agendaIdentity.resolvedStoreType,
    agendaIdentity.resolvedStoreHead,
    agendaIdentity.resolvedAreaManager,
    agendaIdentity.resolvedRegionalManager,
    agendaIdentity.resolvedStoreEmail,
    agendaIdentity.resolvedVisitDate,
    updateFormDataSynced,
  ]);

  const handleApplyMasterStore = (storeCode: string) => {
    const found = findMasterStoreByCodeOrName(storeCode);
    if (!found) return;
    userEditedStoreNameRef.current = false;
    commitLocalFormMutation((prev) => {
      const updatedCrews = [...prev.crews];
      if (updatedCrews[0] && found.storeHead) {
        updatedCrews[0] = { ...updatedCrews[0], name: found.storeHead };
      }
      return {
        ...prev,
        storeCode: found.code,
        storeName: found.name,
        storeType: found.type || 'CVS',
        storeHead: found.storeHead || prev.storeHead,
        areaManager: found.areaManager || prev.areaManager,
        regionalManager: found.regionalManager || prev.regionalManager,
        storeEmail: found.email || prev.storeEmail,
        crews: updatedCrews,
      };
    });
    syncStoreChangeToAgenda(found.name, found);
    setShowStorePickerBar(false);
  };

  const handleManualStoreNameBlur = useCallback(
    (rawValue: string) => {
      const trimmed = rawValue.trim();
      userEditedStoreNameRef.current = false;
      if (!trimmed) return;

      const exactMaster = getStoresWithOwnership(
        formDataRef.current.visitorName || user?.name || agenda.pic
      ).find((s) => s.name.trim().toLowerCase() === trimmed.toLowerCase());

      if (exactMaster) {
        commitLocalFormMutation((prev) => {
          if (
            prev.storeCode === exactMaster.code &&
            prev.storeName === exactMaster.name
          ) {
            return null;
          }
          const updatedCrews = [...prev.crews];
          if (updatedCrews[0] && (!updatedCrews[0].name || prev.storeCode !== exactMaster.code) && exactMaster.storeHead) {
            updatedCrews[0] = { ...updatedCrews[0], name: exactMaster.storeHead };
          }
          return {
            ...prev,
            storeName: exactMaster.name,
            storeCode: exactMaster.code,
            storeType: exactMaster.type || prev.storeType || 'CVS',
            storeHead:
              prev.storeCode !== exactMaster.code
                ? exactMaster.storeHead || ''
                : prev.storeHead || exactMaster.storeHead || '',
            areaManager:
              prev.storeCode !== exactMaster.code
                ? exactMaster.areaManager || ''
                : prev.areaManager || exactMaster.areaManager || '',
            regionalManager:
              prev.storeCode !== exactMaster.code
                ? exactMaster.regionalManager || ''
                : prev.regionalManager || exactMaster.regionalManager || '',
            storeEmail:
              prev.storeCode !== exactMaster.code
                ? exactMaster.email || ''
                : prev.storeEmail || exactMaster.email || '',
            crews: updatedCrews,
          };
        });
        syncStoreChangeToAgenda(exactMaster.name, exactMaster);
        return;
      }

      // Custom store name not in Master Stores: clear any stale storeCode belonging to a different store
      // and propagate the custom store name to the parent agenda so Agenda & Form Visit stay in sync!
      const prevCode = String(formDataRef.current.storeCode || '').trim();
      if (prevCode && prevCode.toUpperCase() !== 'STORE') {
        const prevMaster = findMasterStoreByCodeOrName(prevCode);
        const normTyped = normalizeStoreNameForCompare(trimmed);
        const normPrevMaster = normalizeStoreNameForCompare(prevMaster?.name);
        if (!prevMaster || (normTyped && normPrevMaster && normTyped !== normPrevMaster)) {
          commitLocalFormMutation((prev) => ({
            ...prev,
            storeName: trimmed,
            storeCode: '',
          }));
        }
      }
      syncStoreChangeToAgenda(trimmed, null);
    },
    [agenda.pic, commitLocalFormMutation, syncStoreChangeToAgenda, user?.name]
  );

  // Step Nav: 1 (General Info & QSC), 2 (Evidence), 3 (Observation)
  const [activeSection, setActiveSection] = useState<number>(1);
  const activeSectionRef = useRef<number>(1);
  const sectionScrollPosRef = useRef<Record<number, number>>({ 1: 0, 2: 0, 3: 0 });
  const formScrollContainerRef = useRef<HTMLDivElement>(null);
  const isScrollCompactRef = useRef(false);

  const setScrollCompactDom = useCallback((compact: boolean) => {
    if (isScrollCompactRef.current === compact) return;
    isScrollCompactRef.current = compact;
    const el = formScrollContainerRef.current;
    if (el) {
      el.setAttribute('data-scroll-compact', compact ? 'true' : 'false');
    }
  }, []);

  // Custom UI Delete Confirmation Modal (Bukan system dialog)
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{
    isOpen: boolean;
    type: 'photo' | 'observation';
    id: string;
    isCa?: boolean;
    title: string;
    message: string;
  } | null>(null);

  const handleSwitchSection = (nextSection: number) => {
    // Synchronously flush every active photo caption & observation editor BEFORE unmounting section
    flushAllEditors();
    const container = formScrollContainerRef.current;
    const currentScrollY = container
      ? container.scrollTop
      : (window.scrollY || window.pageYOffset || document.documentElement?.scrollTop || 0);
    sectionScrollPosRef.current[activeSectionRef.current] = currentScrollY;

    activeSectionRef.current = nextSection;
    setActiveSection(nextSection);
    setScrollCompactDom(false);

    // Kembalikan posisi gulir tepat seperti saat terakhir kali user berada di section tersebut
    const targetScrollY = sectionScrollPosRef.current[nextSection] || 0;
    lastScrollYRef.current = targetScrollY;

    requestAnimationFrame(() => {
      if (container) {
        container.scrollTop = targetScrollY;
      }
      window.scrollTo({ top: targetScrollY, behavior: 'instant' });
      setTimeout(() => {
        if (container) {
          container.scrollTop = targetScrollY;
        }
        window.scrollTo({ top: targetScrollY, behavior: 'instant' });
      }, 40);
    });
  };

  // Sub-section tabs
  const [obsSubTab, setObsSubTab] = useState<'qsc' | 'opi'>('qsc');
  const [evidenceSubTab, setEvidenceSubTab] = useState<'finding' | 'ca'>('finding');

  // Active Observation Card Index for Quick Jump without scrolling
  const [activeObsIdx, setActiveObsIdx] = useState<number>(0);
  const obsCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Preview Mode
  const [showPreview, setShowPreview] = useState(false);

  // Only show Transition Loader if a heavy render takes >200ms (never forced on fast section changes)
  const [isSectionTransitioning] = React.useTransition();
  const hasMountedSectionRef = useRef(false);

  useEffect(() => {
    if (!hasMountedSectionRef.current) {
      hasMountedSectionRef.current = true;
      return;
    }
    // Scroll handling is smoothly controlled by handleSwitchSection
  }, [showPreview]);

  // Modal zoom photo with Tap & Swipe + Description di Atas Foto
  const [zoomModalState, setZoomModalState] = useState<{
    isOpen: boolean;
    currentIndex: number;
    photos: EvidencePhoto[];
    isCa: boolean;
  }>({
    isOpen: false,
    currentIndex: 0,
    photos: [],
    isCa: false,
  });

  // Modal Edit Foto State
  const [editingPhotoState, setEditingPhotoState] = useState<{
    photoId: string;
    index: number;
    isCa: boolean;
    photoUrl: string;
    caption: string;
    rotation: number;
    originalPhoto: EvidencePhoto;
  } | null>(null);
  const editPhotoFileInputRef = useRef<HTMLInputElement>(null);

  // Swipe detection refs
  const touchStartXRef = useRef<number>(0);
  const touchStartYRef = useRef<number>(0);

  const [showR23Modal, setShowR23Modal] = useState(false);

  // AI Loading state per observation card & Global compile
  const [aiLoadingIdx, setAiLoadingIdx] = useState<number | null>(null);
  const [isAiCompiling, setIsAiCompiling] = useState(false);

  // Automatic System GPS (1-50m Radius) & Offline Auto-Detection State
  const [isGpsRefreshing, setIsGpsRefreshing] = useState(false);
  const [liveDistanceMeters, setLiveDistanceMeters] = useState<number | undefined>(
    agenda.silentAudit?.inDistanceToStoreMeters
  );
  const [isWithin50mRadius, setIsWithin50mRadius] = useState<boolean>(() => {
    const dist = agenda.silentAudit?.inDistanceToStoreMeters;
    return dist !== undefined && dist >= 0 && dist <= STRICT_STORE_RADIUS_METERS;
  });
  const [isOfflineOrWeakSignal, setIsOfflineOrWeakSignal] = useState<boolean>(() => {
    return typeof navigator !== 'undefined' && !navigator.onLine;
  });
  // Popup HANYA muncul jika sistem mendeteksi kondisi Offline (!navigator.onLine)
  const [showCheckInPopup, setShowCheckInPopup] = useState<boolean>(() => {
    return typeof navigator !== 'undefined' && !navigator.onLine;
  });
  const [systemDetectedTimeStr, setSystemDetectedTimeStr] = useState<string>(() =>
    formatTimeWib(getTrustedNow().now)
  );

  // Upload status feedback
  const [isUploadingPhoto, setIsUploadingPhoto] = useState<boolean>(false);
  const [uploadStatusMsg, setUploadStatusMsg] = useState<string | null>(null);

  // Active Voice Dictation state
  const [activeVoiceKey, setActiveVoiceKey] = useState<string | null>(null);
  const activeVoiceKeyRef = useRef<string | null>(null);
  const activeRecognitionRef = useRef<any>(null);
  useEffect(() => {
    activeVoiceKeyRef.current = activeVoiceKey;
  }, [activeVoiceKey]);

  // Restore heavy photos from IndexedDB on mount & Cross-Device Real-time Hydration
  useEffect(() => {
    let mounted = true;

    // Helper to safely merge remote photos WITHOUT losing local base64/IDB URLs,
    // newly added local photos, or newer local photo captions — while respecting tombstones!
    const mergePhotosSafely = (
      remoteList?: EvidencePhoto[],
      localList: EvidencePhoto[] = [],
      preferLocalText = false
    ): EvidencePhoto[] => {
      const deletedSet = getDeletedPhotoIds(agenda.id);
      if (!Array.isArray(remoteList) || remoteList.length === 0) {
        return localList.filter((lp) => lp?.id && !deletedSet.has(lp.id));
      }
      const localMap = new Map<string, EvidencePhoto>();
      for (const lp of localList) {
        if (lp?.id && !deletedSet.has(lp.id)) localMap.set(lp.id, lp);
      }

      const seenIds = new Set<string>();
      const merged: EvidencePhoto[] = [];

      for (const rp of remoteList) {
        if (!rp || deletedSet.has(rp.id)) continue;
        seenIds.add(rp.id);
        const localMatch = localMap.get(rp.id);
        const localHasInlineData = Boolean(
          localMatch?.photoUrl && localMatch.photoUrl.startsWith('data:image')
        );
        const useLocalUrl =
          Boolean(localMatch?.photoUrl && localMatch.photoUrl !== '__IDB__') &&
          (!rp.photoUrl ||
            rp.photoUrl === '__IDB__' ||
            (isLikelyPrivateDrivePhotoUrl(rp) && localHasInlineData));

        const localCap = String(localMatch?.caption || '').trim();
        const remoteCap = String(rp.caption || '').trim();
        const finalCaption =
          preferLocalText && localCap
            ? localMatch!.caption
            : !remoteCap && localCap
            ? localMatch!.caption
            : rp.caption ?? localMatch?.caption ?? '';

        merged.push({
          ...rp,
          caption: finalCaption,
          photoUrl: useLocalUrl ? localMatch!.photoUrl : rp.photoUrl,
          driveUrl:
            isLikelyPrivateDrivePhotoUrl(rp) && localHasInlineData
              ? undefined
              : rp.driveUrl || localMatch?.driveUrl,
          rawPhotoUrl: rp.rawPhotoUrl || localMatch?.rawPhotoUrl,
        });
      }

      // Preserve any locally added photos that haven't landed in remote yet
      for (const lp of localList) {
        if (lp?.id && !seenIds.has(lp.id) && !deletedSet.has(lp.id)) {
          merged.push(lp);
        }
      }

      return merged;
    };

    // Helper to safely merge remote observations WITHOUT wiping out local unsynced text/cards!
    const mergeObservationsSafely = (
      remoteList?: ObservationFinding[],
      localList: ObservationFinding[] = [],
      preferLocalText = false
    ): ObservationFinding[] => {
      const deletedObs = getDeletedObsIds(agenda.id);
      if (!Array.isArray(remoteList) || remoteList.length === 0) {
        return localList.filter((lo) => lo?.id && !deletedObs.has(lo.id));
      }
      const localMap = new Map<string, ObservationFinding>();
      for (const lo of localList) {
        if (lo?.id && !deletedObs.has(lo.id)) localMap.set(lo.id, lo);
      }

      const pickText = (localVal?: string, remoteVal?: string): string => {
        const lClean = String(localVal || '').replace(/<[^>]+>/g, '').trim();
        const rClean = String(remoteVal || '').replace(/<[^>]+>/g, '').trim();
        if (preferLocalText && lClean) return localVal || '';
        if (!rClean && lClean) return localVal || '';
        return remoteVal ?? localVal ?? '';
      };

      const seenIds = new Set<string>();
      const merged: ObservationFinding[] = [];

      for (const ro of remoteList) {
        if (!ro || deletedObs.has(ro.id)) continue;
        seenIds.add(ro.id);
        const lo = localMap.get(ro.id);
        if (!lo) {
          merged.push(ro);
        } else {
          const mergedDeadline = preferLocalText
            ? lo.deadline || ro.deadline
            : ro.deadline || lo.deadline;
          const mergedDeadlineFormatted = mergedDeadline
            ? formatIndonesianDate(mergedDeadline, false)
            : '';
          merged.push({
            ...ro,
            title: pickText(lo.title, ro.title),
            category: pickText(lo.category, ro.category) || ro.category,
            auditFinding: pickText(lo.auditFinding, ro.auditFinding),
            operationalImpact: pickText(lo.operationalImpact, ro.operationalImpact),
            idealCondition: pickText(lo.idealCondition, ro.idealCondition),
            actionPlan: pickText(lo.actionPlan, ro.actionPlan),
            rootCause: pickText(lo.rootCause, ro.rootCause),
            expectedResult: pickText(lo.expectedResult, ro.expectedResult),
            deadline: mergedDeadline,
            deadlineFormatted: mergedDeadlineFormatted,
          });
        }
      }

      // Preserve any newly created local observation cards not yet in remote
      for (const lo of localList) {
        if (lo?.id && !seenIds.has(lo.id) && !deletedObs.has(lo.id)) {
          merged.push(lo);
        }
      }

      return merged;
    };

    // Helper to merge IndexedDB photo binaries into existing localStorage draft WITHOUT overwriting newer captions!
    const mergeIdbPhotosIntoDraft = (
      draftList: EvidencePhoto[] = [],
      idbList: EvidencePhoto[] = [],
      deletedSet: Set<string>
    ): EvidencePhoto[] => {
      const cleanIdb = idbList.filter((p) => !deletedSet.has(p.id));
      if (draftList.length === 0) return cleanIdb;
      const idbMap = new Map<string, EvidencePhoto>();
      for (const p of cleanIdb) {
        if (p.id) idbMap.set(p.id, p);
      }
      const seenIds = new Set<string>();
      const merged = draftList
        .filter((p) => !deletedSet.has(p.id))
        .map((dp) => {
          seenIds.add(dp.id);
          const idbMatch = idbMap.get(dp.id);
          if (!idbMatch) return dp;
          const idbHasInline = Boolean(
            idbMatch.photoUrl && idbMatch.photoUrl.startsWith('data:image')
          );
          const preferIdb = isLikelyPrivateDrivePhotoUrl(dp) && idbHasInline;
          return {
            ...idbMatch,
            ...dp,
            caption: dp.caption || idbMatch.caption || '',
            photoUrl:
              !preferIdb && dp.photoUrl && dp.photoUrl !== '__IDB__'
                ? dp.photoUrl
                : idbMatch.photoUrl || dp.photoUrl,
            driveUrl: preferIdb ? undefined : dp.driveUrl,
            rawPhotoUrl:
              dp.rawPhotoUrl && dp.rawPhotoUrl !== '__IDB__'
                ? dp.rawPhotoUrl
                : idbMatch.rawPhotoUrl || dp.rawPhotoUrl,
          };
        });
      // Preserve any photo binary present in IndexedDB that wasn't yet in draftList
      for (const ip of cleanIdb) {
        if (ip.id && !seenIds.has(ip.id)) {
          merged.push(ip);
        }
      }
      return merged;
    };

    // 1. Sequential Durable Local Restore FIRST (IndexedDB visit_drafts + visit_photos)
    //    Anchor lookup strictly to the clicked `agenda`'s identity (NEVER polluted draft fields!)
    const idbSourceKey = matchedLocalDraftKeyRef.current || draftKey;
    const lookupHint = { ...agendaLookupHintRef.current };

    const hydrateLocalAndCloud = async () => {
      try {
        const [idbDraftMatch, cachedPhotosDirect] = await Promise.all([
          findBestIdbVisitDraft(agenda.id, lookupHint),
          loadPhotosFromIdb(idbSourceKey),
        ]);
        if (!mounted) return;

        // If IDB text draft came from a different legacy key, also load its photo binaries
        const cachedPhotos =
          cachedPhotosDirect ||
          (idbDraftMatch && idbDraftMatch.sourceDraftKey !== idbSourceKey
            ? await loadPhotosFromIdb(idbDraftMatch.sourceDraftKey)
            : null);
        if (!mounted) return;

        const deletedPhotos = getDeletedPhotoIds(agenda.id);
        const rawIdbDraft = idbDraftMatch?.report || null;
        const idbDraft =
          rawIdbDraft && isVisitReportCompatibleWithAgenda(rawIdbDraft, agendaLookupHintRef.current)
            ? rawIdbDraft
            : null;
        const curLocal = formDataRef.current;
        const curMs = Number(curLocal?.updatedAtMs || lastSyncTimestampRef.current || 0);
        const curRichness = computeVisitReportRichness(curLocal);
        const idbDraftMs = Number(idbDraft?.updatedAtMs || 0);
        const idbDraftRichness = computeVisitReportRichness(idbDraft);
        const shouldAdoptIdbDraft = Boolean(
          idbDraft &&
            (idbDraftMs > curMs ||
              (idbDraftMs === curMs && idbDraftRichness > curRichness) ||
              (curRichness === 0 && idbDraftRichness > 0))
        );

        if (shouldAdoptIdbDraft || cachedPhotos) {
          const basePrev = formDataRef.current;
          const userAlreadyTyped = lastLocalEditMsRef.current > 0;
          const mergedFromIdbDraft: VisitReportData =
            shouldAdoptIdbDraft && idbDraft
              ? {
                  ...basePrev,
                  ...idbDraft,
                  id: idbDraft.id || basePrev.id || agendaIdentity.defaultReportId,
                  agendaId: agenda.id,
                  storeName:
                    String(idbDraft.storeName || '').trim() ||
                    basePrev.storeName ||
                    agendaIdentity.resolvedStoreName,
                  storeCode:
                    idbDraft.storeCode && String(idbDraft.storeCode).toUpperCase() !== 'STORE'
                      ? idbDraft.storeCode
                      : basePrev.storeCode || agendaIdentity.resolvedStoreCode,
                  visitDate: agendaIdentity.resolvedVisitDate || idbDraft.visitDate || basePrev.visitDate,
                  updatedAtMs: Math.max(basePrev.updatedAtMs || 0, idbDraftMs),
                  crews:
                    Array.isArray(idbDraft.crews) && idbDraft.crews.length >= 2
                      ? idbDraft.crews
                      : basePrev.crews,
                  observations: mergeObservationsSafely(
                    idbDraft.observations,
                    basePrev.observations,
                    userAlreadyTyped
                  ),
                  evidencePhotos: mergePhotosSafely(
                    idbDraft.evidencePhotos,
                    basePrev.evidencePhotos,
                    userAlreadyTyped
                  ),
                  caPhotos: mergePhotosSafely(
                    idbDraft.caPhotos,
                    basePrev.caPhotos,
                    userAlreadyTyped
                  ),
                }
              : basePrev;

          const restoredEvidence =
            cachedPhotos && Array.isArray(cachedPhotos.evidencePhotos) && cachedPhotos.evidencePhotos.length > 0
              ? mergeIdbPhotosIntoDraft(
                  mergedFromIdbDraft.evidencePhotos,
                  cachedPhotos.evidencePhotos as EvidencePhoto[],
                  deletedPhotos
                )
              : mergedFromIdbDraft.evidencePhotos;
          const restoredCa =
            cachedPhotos && Array.isArray(cachedPhotos.caPhotos) && cachedPhotos.caPhotos.length > 0
              ? mergeIdbPhotosIntoDraft(
                  mergedFromIdbDraft.caPhotos || [],
                  cachedPhotos.caPhotos as EvidencePhoto[],
                  deletedPhotos
                )
              : mergedFromIdbDraft.caPhotos;

          const qscDeletedTs = getQscDeletedAtMs();
          const blockIdbQscRestore =
            qscDeletedTs > 0 && qscDeletedTs >= Number(mergedFromIdbDraft.updatedAtMs || 0);

          // ONLY restore scalar photo fields from IndexedDB when draft holds '__IDB__' stub!
          // Never let stale IDB entries resurrect explicitly deleted storeFrontPhoto / QSC photos.
          const restoreScalarFromIdb = (draftVal?: string, idbVal?: string, blocked = false): string => {
            if (blocked) return '';
            if (draftVal === '__IDB__') {
              return idbVal && idbVal !== '__IDB__' ? idbVal : '';
            }
            return draftVal || '';
          };

          const nextState: VisitReportData = {
            ...mergedFromIdbDraft,
            storeFrontPhoto: restoreScalarFromIdb(
              mergedFromIdbDraft.storeFrontPhoto,
              cachedPhotos?.storeFrontPhoto,
              false
            ),
            qscSheetPhoto: restoreScalarFromIdb(
              mergedFromIdbDraft.qscSheetPhoto,
              cachedPhotos?.qscSheetPhoto,
              blockIdbQscRestore
            ),
            qscSheetTop: restoreScalarFromIdb(
              mergedFromIdbDraft.qscSheetTop,
              cachedPhotos?.qscSheetTop,
              blockIdbQscRestore
            ),
            qscSheetBottom: restoreScalarFromIdb(
              mergedFromIdbDraft.qscSheetBottom,
              cachedPhotos?.qscSheetBottom,
              blockIdbQscRestore
            ),
            ...(blockIdbQscRestore ? { qscDeletedAtMs: qscDeletedTs } : {}),
            evidencePhotos: restoredEvidence,
            caPhotos: restoredCa,
          };

          const resolvedTs = Math.max(lastSyncTimestampRef.current, nextState.updatedAtMs || 0);
          lastSyncTimestampRef.current = resolvedTs;
          if (!userAlreadyTyped) {
            lastHydratedUpdatedAtMsRef.current = resolvedTs;
          }
          lastSavedIdbPhotoSigRef.current = computeVisitPhotosBinarySignature(nextState);
          formDataRef.current = nextState;
          if (shouldAdoptIdbDraft) {
            safeWriteVisitDraftToLocalStorage(draftKey, nextState);
          }
          setFormData(nextState);
        }
      } catch (idbErr) {
        console.warn('Local IDB hydration warning:', idbErr);
      }

      if (!mounted) return;

      // 2. Fetch latest data from Cloud Vault AFTER local IDB draft is fully loaded
      const rawCloudReport = await fetchVisitReportFromCloud(agenda.id, true, agendaLookupHintRef.current).catch(() => null);
      if (!mounted) return;
      const cloudReport =
        rawCloudReport && isVisitReportCompatibleWithAgenda(rawCloudReport, agendaLookupHintRef.current)
          ? rawCloudReport
          : null;
      if (!cloudReport) {
        const localCur = formDataRef.current;
        if (computeVisitReportRichness(localCur) > 0 && localCur.gasSyncStatus !== 'synced') {
          void pushVisitReportToCloud({
            ...localCur,
            id: localCur.id || agendaIdentity.defaultReportId,
            agendaId: agenda.id,
            updatedAtMs: localCur.updatedAtMs || Date.now(),
          });
        }
        return;
      }

      const remoteMs = Number(cloudReport.updatedAtMs || 0);
      const localMs = Math.max(
        lastSyncTimestampRef.current,
        Number(formDataRef.current?.updatedAtMs || 0)
      );
      const userEditedLocally = lastLocalEditMsRef.current > 0;
      const localRichness = computeVisitReportRichness(formDataRef.current);
      const remoteRichness = computeVisitReportRichness(cloudReport);
      const isLocalEmpty = localRichness === 0;
      const localIsNewer = userEditedLocally || (localMs > remoteMs && localRichness > 0);

      // If local draft is strictly newer than Cloud (e.g. user refreshed right after typing or D1 hit 503),
      // NEVER let older Cloud text overwrite local captions/observations — instead re-push local to Cloud!
      if (localIsNewer && remoteRichness <= localRichness) {
        if (localRichness > 0) {
          void pushVisitReportToCloud({
            ...formDataRef.current,
            id: formDataRef.current.id || agendaIdentity.defaultReportId,
            agendaId: agenda.id,
            updatedAtMs: localMs || Date.now(),
          });
        }
        return;
      }

      // Hydrate whenever cloud is strictly newer OR local is empty OR cloud has extra fields,
      // while strictly keeping local text on top whenever localIsNewer is true!
      if (remoteMs > localMs || isLocalEmpty || remoteRichness > localRichness) {
        const cleanReport = filterReportWithTombstones(cloudReport);
        const hydratedTs = localIsNewer
          ? Math.max(localMs, remoteMs || Date.now())
          : (remoteMs || Date.now());
        lastSyncTimestampRef.current = hydratedTs;
        if (!localIsNewer) {
          lastHydratedUpdatedAtMsRef.current = hydratedTs;
        }

        const prev = formDataRef.current;
        const finalEvidence = mergePhotosSafely(
          cleanReport.evidencePhotos,
          prev.evidencePhotos,
          localIsNewer
        );
        const finalCa = mergePhotosSafely(
          cleanReport.caPhotos,
          prev.caPhotos,
          localIsNewer
        );
        const finalObs = mergeObservationsSafely(
          cleanReport.observations,
          prev.observations,
          localIsNewer
        );
        const localQscDeletedTs = Math.max(
          getQscDeletedAtMs(),
          Number(cleanReport.qscDeletedAtMs || 0)
        );
        const suppressRemoteQsc = localQscDeletedTs > 0 && localQscDeletedTs >= remoteMs;

        const finalStoreFront =
          cleanReport.storeFrontPhoto && cleanReport.storeFrontPhoto !== '__IDB__'
            ? cleanReport.storeFrontPhoto
            : prev.storeFrontPhoto;
        const finalQsc = suppressRemoteQsc
          ? ''
          : cleanReport.qscSheetPhoto && cleanReport.qscSheetPhoto !== '__IDB__'
          ? cleanReport.qscSheetPhoto
          : prev.qscSheetPhoto;
        const finalTop = suppressRemoteQsc
          ? ''
          : cleanReport.qscSheetTop && cleanReport.qscSheetTop !== '__IDB__'
          ? cleanReport.qscSheetTop
          : prev.qscSheetTop;
        const finalBottom = suppressRemoteQsc
          ? ''
          : cleanReport.qscSheetBottom && cleanReport.qscSheetBottom !== '__IDB__'
          ? cleanReport.qscSheetBottom
          : prev.qscSheetBottom;

        const nextState: VisitReportData = {
          ...prev,
          ...(localIsNewer ? {} : cleanReport),
          id: cleanReport.id || prev.id || agendaIdentity.defaultReportId,
          agendaId: agenda.id,
          storeName: localIsNewer
            ? prev.storeName || String(cleanReport.storeName || '').trim() || agendaIdentity.resolvedStoreName
            : String(cleanReport.storeName || '').trim() || prev.storeName || agendaIdentity.resolvedStoreName,
          storeCode: localIsNewer
            ? prev.storeCode ||
              (cleanReport.storeCode && String(cleanReport.storeCode).toUpperCase() !== 'STORE'
                ? cleanReport.storeCode
                : agendaIdentity.resolvedStoreCode)
            : (cleanReport.storeCode && String(cleanReport.storeCode).toUpperCase() !== 'STORE'
                ? cleanReport.storeCode
                : prev.storeCode || agendaIdentity.resolvedStoreCode),
          visitDate: agendaIdentity.resolvedVisitDate || prev.visitDate || cleanReport.visitDate,
          updatedAtMs: hydratedTs,
          status:
            prev.status === 'SUBMITTED' || cleanReport.status === 'SUBMITTED'
              ? 'SUBMITTED'
              : prev.status,
          pdfUrl: prev.pdfUrl || cleanReport.pdfUrl,
          qscPdfUrl: prev.qscPdfUrl || cleanReport.qscPdfUrl,
          spreadsheetUrl: prev.spreadsheetUrl || cleanReport.spreadsheetUrl,
          emailSent: Boolean(prev.emailSent || cleanReport.emailSent) || undefined,
          emailSentAt: prev.emailSentAt || cleanReport.emailSentAt,
          emailSentFrom: prev.emailSentFrom || cleanReport.emailSentFrom,
          emailSentTo: prev.emailSentTo || cleanReport.emailSentTo,
          crews:
            localIsNewer && Array.isArray(prev.crews) && prev.crews.length >= 2
              ? prev.crews
              : Array.isArray(cleanReport.crews) && cleanReport.crews.length >= 2
              ? cleanReport.crews
              : prev.crews,
          observations: finalObs,
          evidencePhotos: finalEvidence,
          caPhotos: finalCa,
          storeFrontPhoto: finalStoreFront,
          qscSheetPhoto: finalQsc,
          qscSheetTop: finalTop,
          qscSheetBottom: finalBottom,
          ...(suppressRemoteQsc ? { qscDriveUrl: '', qscTopDriveUrl: '', qscBottomDriveUrl: '', qscDeletedAtMs: localQscDeletedTs } : {}),
          gasSyncStatus: 'synced',
        };
        savePhotosToIdbIfChanged(nextState);
        saveLightDraftToLocalStorage(nextState);
        formDataRef.current = nextState;
        setFormData(nextState);

        if (
          !agendaIdentity.resolvedStoreName &&
          !agendaIdentity.resolvedStoreCode &&
          nextState.storeName?.trim()
        ) {
          const recMaster = nextState.storeCode
            ? findMasterStoreByCodeOrName(nextState.storeCode)
            : findMasterStoreByCodeOrName(nextState.storeName);
          syncStoreChangeToAgenda(nextState.storeName, recMaster);
        }

        if (localIsNewer) {
          void pushVisitReportToCloud(nextState);
        }
      }
    };

    void hydrateLocalAndCloud();

    // 3. Subscribe to Real-Time Cross-Device updates (0ms BroadcastChannel + Cloud Heartbeat)
    const unsubscribeSync = subscribeToCrossDeviceVisit(
      agenda.id,
      () => lastSyncTimestampRef.current,
      (remoteReport) => {
        if (!mounted || !remoteReport) return;

        // CRITICAL WRITE-PROTECTION GUARD:
        // NEVER overwrite form state while the user is actively typing in an input/editor
        // or within 10 seconds of a local edit! (Prevents mobile window.focus / 60s poll
        // from reverting freshly typed photo descriptions & observation findings!)
        if (
          isAnyFormEditorFocused() ||
          (lastLocalEditMsRef.current > 0 && Date.now() - lastLocalEditMsRef.current < 10_000)
        ) {
          return;
        }

        const cleanReport = filterReportWithTombstones(remoteReport);
        if (!isVisitReportCompatibleWithAgenda(cleanReport, agendaLookupHintRef.current)) {
          return;
        }
        const remoteTs = Number(cleanReport.updatedAtMs || 0);
        // Ignore stale or timestamp-less remote updates older than or equal to our local timestamp
        if (remoteTs <= lastSyncTimestampRef.current) {
          return;
        }
        if (lastLocalEditMsRef.current > 0 && remoteTs <= lastLocalEditMsRef.current + 1500) {
          return;
        }

        lastSyncTimestampRef.current = remoteTs;
        lastHydratedUpdatedAtMsRef.current = remoteTs;
        const prev = formDataRef.current;
        const finalEvidence = mergePhotosSafely(cleanReport.evidencePhotos, prev.evidencePhotos, false);
        const finalCa = mergePhotosSafely(cleanReport.caPhotos, prev.caPhotos, false);
        const finalObs = mergeObservationsSafely(cleanReport.observations, prev.observations, false);
        const subQscDeletedTs = Math.max(
          getQscDeletedAtMs(),
          Number(cleanReport.qscDeletedAtMs || 0)
        );
        const suppressSubQsc = subQscDeletedTs > 0 && subQscDeletedTs >= remoteTs;

        const finalStoreFront =
          cleanReport.storeFrontPhoto && cleanReport.storeFrontPhoto !== '__IDB__'
            ? cleanReport.storeFrontPhoto
            : prev.storeFrontPhoto;
        const finalQsc = suppressSubQsc
          ? ''
          : cleanReport.qscSheetPhoto && cleanReport.qscSheetPhoto !== '__IDB__'
          ? cleanReport.qscSheetPhoto
          : prev.qscSheetPhoto;
        const finalTop = suppressSubQsc
          ? ''
          : cleanReport.qscSheetTop && cleanReport.qscSheetTop !== '__IDB__'
          ? cleanReport.qscSheetTop
          : prev.qscSheetTop;
        const finalBottom = suppressSubQsc
          ? ''
          : cleanReport.qscSheetBottom && cleanReport.qscSheetBottom !== '__IDB__'
          ? cleanReport.qscSheetBottom
          : prev.qscSheetBottom;

        const nextState: VisitReportData = {
          ...prev,
          ...cleanReport,
          id: cleanReport.id || prev.id || agendaIdentity.defaultReportId,
          agendaId: agenda.id,
          storeName:
            String(cleanReport.storeName || '').trim() ||
            prev.storeName ||
            agendaIdentity.resolvedStoreName,
          storeCode:
            cleanReport.storeCode && String(cleanReport.storeCode).toUpperCase() !== 'STORE'
              ? cleanReport.storeCode
              : prev.storeCode || agendaIdentity.resolvedStoreCode,
          visitDate: agendaIdentity.resolvedVisitDate || cleanReport.visitDate || prev.visitDate,
          updatedAtMs: remoteTs,
          emailSent: Boolean(prev.emailSent || cleanReport.emailSent) || undefined,
          emailSentAt: prev.emailSentAt || cleanReport.emailSentAt,
          emailSentFrom: prev.emailSentFrom || cleanReport.emailSentFrom,
          emailSentTo: prev.emailSentTo || cleanReport.emailSentTo,
          crews: Array.isArray(cleanReport.crews) && cleanReport.crews.length >= 2 ? cleanReport.crews : prev.crews,
          observations: finalObs,
          evidencePhotos: finalEvidence,
          caPhotos: finalCa,
          storeFrontPhoto: finalStoreFront,
          qscSheetPhoto: finalQsc,
          qscSheetTop: finalTop,
          qscSheetBottom: finalBottom,
          ...(suppressSubQsc ? { qscDriveUrl: '', qscTopDriveUrl: '', qscBottomDriveUrl: '', qscDeletedAtMs: subQscDeletedTs } : {}),
          gasSyncStatus: 'synced',
        };
        savePhotosToIdbIfChanged(nextState);
        saveLightDraftToLocalStorage(nextState);
        formDataRef.current = nextState;
        setFormData(nextState);
      },
      60000,
      () => agendaLookupHintRef.current
    );

    return () => {
      mounted = false;
      unsubscribeSync();
    };
  }, [agenda.id, draftKey]);

  // Monitor Online / Offline & Automatic System 1-50m Geofence Attendance
  useEffect(() => {
    const handleOnline = () => {
      setIsOfflineOrWeakSignal(false);
      setShowCheckInPopup(false);
      updateFormDataSynced((prev) => ({
        ...prev,
        gasSyncStatus: prev.gasSyncStatus === 'offline-queued' ? 'synced' : prev.gasSyncStatus,
      }));
    };
    const handleOffline = () => {
      setIsOfflineOrWeakSignal(true);
      setSystemDetectedTimeStr(formatTimeWib(getTrustedNow().now));
      setShowCheckInPopup(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Automatic System Actual IN & Exit Detection (Battery-Safe Adaptive GPS Lifecycle)
  // - STRICT: Only runs when the logged-in user IS the assigned PIC (never remote-check-in/out colleagues!)
  // - Reads latest agenda / allAgendas / onUpdateAgenda via refs to avoid stale closures
  const isAssignedVisitPic = Boolean(
    user?.name && agenda.pic && isSamePersonName(user.name, agenda.pic)
  );
  const canRunVisitAutoGeofence = isAssignedVisitPic && !user?.isExecutiveViewer;
  const latestAgendaPropRef = useRef<ScheduleAgenda>(agenda);
  latestAgendaPropRef.current = agenda;
  const latestAllAgendasRef = useRef<ScheduleAgenda[]>(allAgendas);
  latestAllAgendasRef.current = allAgendas;
  const latestOnUpdateAgendaRef = useRef(onUpdateAgenda);
  latestOnUpdateAgendaRef.current = onUpdateAgenda;

  const hasActualInRecorded = Boolean(formData.actualIn || agenda.actualIn);
  const hasActualOutRecorded = Boolean(formData.actualOut || agenda.actualOut);

  useEffect(() => {
    if (!canRunVisitAutoGeofence) return;
    const todayWib = getTodayWibYmd();
    if (agenda.date && agenda.date !== todayWib) return;
    if (hasActualInRecorded && hasActualOutRecorded) return;

    let active = true;
    const releaseGpsWatch = startStoreGeofenceWatch({
      mode: hasActualInRecorded ? 'monitor' : 'checkin',
    });

    const evaluateAutoAttendance = async () => {
      const currentAgenda = latestAgendaPropRef.current;
      const list =
        latestAllAgendasRef.current.length > 0 ? latestAllAgendasRef.current : [currentAgenda];
      const latestAgenda: ScheduleAgenda = {
        ...currentAgenda,
        actualIn: formDataRef.current?.actualIn || currentAgenda.actualIn,
        actualOut: formDataRef.current?.actualOut || currentAgenda.actualOut,
      };
      const res = await performSilentActualCheckIn(latestAgenda, list);
      if (!active) return;

      if (res.distanceMeters !== undefined && activeSectionRef.current === 1) {
        setLiveDistanceMeters((prev) =>
          prev === undefined || Math.abs(prev - res.distanceMeters!) >= 5 ? res.distanceMeters : prev
        );
      }
      setIsWithin50mRadius((prev) => (prev === res.withinRadius50m ? prev : res.withinRadius50m));
      const nextTimeStr = formatTimeWib(getTrustedNow().now);
      setSystemDetectedTimeStr((prev) => (prev === nextTimeStr ? prev : nextTimeStr));

      if (res.recorded && res.withinRadius50m) {
        const updateCb = latestOnUpdateAgendaRef.current;
        if (res.autoClosedPrevStore && updateCb) {
          updateCb(res.autoClosedPrevStore);
        }
        if (updateCb) {
          updateCb(res.updatedTarget);
        }
        updateFormDataSynced((prev) => ({
          ...prev,
          actualIn: prev.actualIn || res.updatedTarget.actualIn || formatTimeWib(getTrustedNow().now),
          actualInSubmitted: true,
        }));
      } else if (res.autoCheckedOutTarget) {
        const updateCb = latestOnUpdateAgendaRef.current;
        if (updateCb) {
          updateCb(res.autoCheckedOutTarget);
        }
        updateFormDataSynced((prev) => ({
          ...prev,
          actualIn: prev.actualIn || res.autoCheckedOutTarget!.actualIn || '',
          actualOut: prev.actualOut || res.autoCheckedOutTarget!.actualOut || '',
          actualInSubmitted: true,
        }));
      }
    };

    evaluateAutoAttendance();

    const unsubscribe = subscribeSilentGpsUpdates(() => {
      evaluateAutoAttendance();
    });

    return () => {
      active = false;
      unsubscribe();
      releaseGpsWatch();
    };
  }, [agenda.id, agenda.date, canRunVisitAutoGeofence, hasActualInRecorded, hasActualOutRecorded]);

  // Automatic System Actual OUT Recording when opening PDF Preview / finishing report
  useEffect(() => {
    if (!showPreview || !canRunVisitAutoGeofence) return;
    let active = true;
    const currentAgenda = latestAgendaPropRef.current;
    const list =
      latestAllAgendasRef.current.length > 0 ? latestAllAgendasRef.current : [currentAgenda];
    const latestAgenda: ScheduleAgenda = {
      ...currentAgenda,
      actualIn: formDataRef.current?.actualIn || currentAgenda.actualIn,
      actualOut: formDataRef.current?.actualOut || currentAgenda.actualOut,
    };

    performSilentActualCheckOut(latestAgenda, list, {
      allowAfterSubmit: true,
      reason: 'PREVIEW',
    }).then((res) => {
      if (!active) return;
      if (res.distanceMeters !== undefined) {
        setLiveDistanceMeters(res.distanceMeters);
      }
      setIsWithin50mRadius(res.withinRadius50m);
      if (res.recorded) {
        const updateCb = latestOnUpdateAgendaRef.current;
        if (updateCb) {
          updateCb(res.updatedTarget);
        }
        updateFormDataSynced((prev) => ({
          ...prev,
          actualIn: prev.actualIn || res.updatedTarget.actualIn || '',
          actualOut: res.updatedTarget.actualOut || prev.actualOut || formatTimeWib(getTrustedNow().now),
          actualInSubmitted: true,
        }));
      }
    });

    return () => {
      active = false;
    };
  }, [showPreview, canRunVisitAutoGeofence]);

  // Zero-React-Render Scroll Controller (toggles data-scroll-compact directly on root DOM node -> 0ms React work!)
  const lastScrollYRef = useRef(0);
  const scrollDeltaAccRef = useRef(0);
  const lastScrollToggleMsRef = useRef(0);
  const manualExpandedRef = useRef(false);
  const manualExpandedScrollTopRef = useRef(0);

  const handleResetScale = useCallback(() => {
    setScrollCompactDom(false);
    manualExpandedRef.current = true;
    manualExpandedScrollTopRef.current = formScrollContainerRef.current?.scrollTop || 0;
  }, [setScrollCompactDom]);

  useEffect(() => {
    if (showPreview) return;
    let ticking = false;
    const container = formScrollContainerRef.current;
    if (!container) return;

    lastScrollYRef.current = container.scrollTop || 0;
    scrollDeltaAccRef.current = 0;
    container.setAttribute('data-scroll-compact', isScrollCompactRef.current ? 'true' : 'false');

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        ticking = false;
        const el = formScrollContainerRef.current;
        if (!el) return;
        const top = el.scrollTop;
        sectionScrollPosRef.current[activeSectionRef.current] = top;
        const delta = top - lastScrollYRef.current;
        lastScrollYRef.current = top;

        if (top <= 24) {
          scrollDeltaAccRef.current = 0;
          manualExpandedRef.current = false;
          setScrollCompactDom(false);
          return;
        }

        // Accumulate directional delta to filter out mobile touch jitter & iOS rubber-band micro-bounces
        if ((delta > 0 && scrollDeltaAccRef.current < 0) || (delta < 0 && scrollDeltaAccRef.current > 0)) {
          scrollDeltaAccRef.current = delta;
        } else {
          scrollDeltaAccRef.current += delta;
        }

        const nowMs = Date.now();
        if (nowMs - lastScrollToggleMsRef.current < 160) return;

        if (manualExpandedRef.current) {
          if (top > manualExpandedScrollTopRef.current + 28 || scrollDeltaAccRef.current > 28) {
            manualExpandedRef.current = false;
            scrollDeltaAccRef.current = 0;
            lastScrollToggleMsRef.current = nowMs;
            setScrollCompactDom(true);
          }
        } else if (scrollDeltaAccRef.current <= -24) {
          scrollDeltaAccRef.current = 0;
          lastScrollToggleMsRef.current = nowMs;
          setScrollCompactDom(false);
        } else if (scrollDeltaAccRef.current >= 28 && top > 40) {
          scrollDeltaAccRef.current = 0;
          lastScrollToggleMsRef.current = nowMs;
          setScrollCompactDom(true);
        }
      });
    };

    container.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      container.removeEventListener('scroll', onScroll);
    };
  }, [showPreview, setScrollCompactDom]);

  // File Input References
  const qscSingleInputRef = useRef<HTMLInputElement>(null);
  const evidenceCameraInputRef = useRef<HTMLInputElement>(null);
  const evidenceGalleryInputRef = useRef<HTMLInputElement>(null);

  // Immediate flush helper (flushes all active photo/observation editors + persists lightweight draft + pushes to Cloud)
  const flushNowToLocalAndCloud = useCallback(
    (pushFullAsync = false) => {
      flushAllEditors();
      const cur = formDataRef.current;
      if (!cur || !agenda.id) return;
      // CRITICAL GUARD: NEVER flush an untouched empty form over a saved cloud report!
      if (computeVisitReportRichness(cur) === 0 && !cur.updatedAtMs) return;
      const now = cur.updatedAtMs || Date.now();
      const reportToSave: VisitReportData & { id: string; agendaId: string; updatedAtMs: number } = {
        ...cur,
        id: cur.id || agendaIdentity.defaultReportId,
        agendaId: agenda.id,
        updatedAtMs: now,
      };

      saveLightDraftToLocalStorage(reportToSave);
      if (pushFullAsync) {
        void pushVisitReportToCloud(reportToSave);
      } else {
        flushVisitReportImmediate(reportToSave);
      }
    },
    [agenda.id, flushAllEditors, saveLightDraftToLocalStorage]
  );

  const handleBackSafe = useCallback(() => {
    if (userEditedStoreNameRef.current && formDataRef.current?.storeName?.trim()) {
      handleManualStoreNameBlur(formDataRef.current.storeName);
    }
    flushNowToLocalAndCloud(true);
    onBack();
  }, [flushNowToLocalAndCloud, handleManualStoreNameBlur, onBack]);

  const handleOpenPreviewSafe = useCallback(
    (_legacyFlag = false) => {
      if (userEditedStoreNameRef.current && formDataRef.current?.storeName?.trim()) {
        handleManualStoreNameBlur(formDataRef.current.storeName);
      }
      flushNowToLocalAndCloud(true);
      setShowPreview(true);
    },
    [flushNowToLocalAndCloud, handleManualStoreNameBlur]
  );

  // Immediate flush on tab close / reload / background / unmount (lightweight stub only -> zero main-thread lag!)
  useEffect(() => {
    const handleImmediateFlush = () => {
      flushNowToLocalAndCloud(false);
    };

    window.addEventListener('beforeunload', handleImmediateFlush);
    window.addEventListener('pagehide', handleImmediateFlush);
    const onVisChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        handleImmediateFlush();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);

    return () => {
      // Flush any unsaved typing cleanly when leaving VisitReportForm
      flushNowToLocalAndCloud(true);
      window.removeEventListener('beforeunload', handleImmediateFlush);
      window.removeEventListener('pagehide', handleImmediateFlush);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [flushNowToLocalAndCloud]);

  // Lightweight Auto-save draft + Debounced Cross-Device Cloud Sync (ZERO typing jank / ZERO OOM!)
  useEffect(() => {
    // CRITICAL RACE-CONDITION GUARD:
    // 1. On initial mount render, NEVER write an empty form to localStorage or push to Cloud
    //    before fetchVisitReportFromCloud finishes (otherwise empty form overwrites saved cloud reports!).
    if (skipInitialAutoSaveRef.current) {
      skipInitialAutoSaveRef.current = false;
      return;
    }

    const richness = computeVisitReportRichness(formData);
    if (richness === 0 && !formData.updatedAtMs) {
      return;
    }

    // 2. If this state matches the exact remote/IDB hydration timestamp, persist locally without cloud echo-push
    const isFromRemoteHydration =
      lastHydratedUpdatedAtMsRef.current >= 0 &&
      (formData.updatedAtMs || 0) === lastHydratedUpdatedAtMsRef.current &&
      lastLocalEditMsRef.current < lastHydratedUpdatedAtMsRef.current;

    const now = formData.updatedAtMs || Date.now();
    lastSyncTimestampRef.current = now;
    const reportWithTime: VisitReportData & { id: string; agendaId: string; updatedAtMs: number } = {
      ...formData,
      id: formData.id || agendaIdentity.defaultReportId,
      agendaId: agenda.id,
      updatedAtMs: now,
    };

    // 1. Save heavy photo binaries to IndexedDB ONLY when photo binaries actually changed!
    //    (Typing captions/notes triggers 0 IndexedDB writes -> eliminates mobile WebView OOM/force close!)
    savePhotosToIdbIfChanged(reportWithTime);

    if (isFromRemoteHydration) {
      saveLightDraftToLocalStorage(reportWithTime);
      return;
    }

    // 2. Fast debounced lightweight localStorage save (~3 KB stub without Base64 photos)
    const localDraftTimer = setTimeout(() => {
      saveLightDraftToLocalStorage(reportWithTime);
    }, 150);

    // 3. Debounced Cloud Push (1500ms) for Cross-Device Continuity (Mobile <-> Desktop)
    const syncTimer = setTimeout(() => {
      pushVisitReportToCloud(reportWithTime).then((ok) => {
        if (ok) {
          setFormData((prev) => {
            if (prev.gasSyncStatus === 'synced') return prev;
            const next = {
              ...prev,
              gasSyncStatus: 'synced' as const,
              lastSyncedAt: getCurrentWibTime(),
            };
            formDataRef.current = next;
            return next;
          });
        }
      });
    }, 1500);

    return () => {
      clearTimeout(localDraftTimer);
      clearTimeout(syncTimer);
    };
  }, [formData, draftKey, agenda.id, saveLightDraftToLocalStorage, savePhotosToIdbIfChanged]);

  // Calculate Form Completion Progress Percentage
  const calculateProgress = (): number => {
    let score = 0;
    const total = 6;
    if (formData.storeName && formData.storeCode) score++;
    if (formData.crews.length >= 2) score++;
    if (formData.qscSheetPhoto || formData.qscSheetTop || formData.qscSheetBottom) score++;
    if (formData.observations.length > 0 && formData.observations[0].auditFinding) score++;
    if (formData.evidencePhotos.length > 0) score++;
    if (formData.spreadsheetUrl || formData.assignmentNotes) score++;
    return Math.round((score / total) * 100);
  };

  const progressPercent = calculateProgress();

  // Helper: Refresh Automatic System Geofence Check (1-50m Radius)
  const handleRefreshGps = async () => {
    setIsGpsRefreshing(true);
    try {
      const list = allAgendas.length > 0 ? allAgendas : [agenda];
      const latestAgenda: ScheduleAgenda = {
        ...agenda,
        actualIn: formDataRef.current?.actualIn || agenda.actualIn,
        actualOut: formDataRef.current?.actualOut || agenda.actualOut,
      };
      const res = await performSilentActualCheckIn(latestAgenda, list, { forceFreshGps: true });
      if (res.distanceMeters !== undefined) {
        setLiveDistanceMeters(res.distanceMeters);
      }
      setIsWithin50mRadius((prev) => (prev === res.withinRadius50m ? prev : res.withinRadius50m));
      const nextTimeStr = formatTimeWib(getTrustedNow().now);
      setSystemDetectedTimeStr((prev) => (prev === nextTimeStr ? prev : nextTimeStr));

      if (res.recorded && res.withinRadius50m) {
        if (res.autoClosedPrevStore && onUpdateAgenda) {
          onUpdateAgenda(res.autoClosedPrevStore);
        }
        if (onUpdateAgenda) {
          onUpdateAgenda(res.updatedTarget);
        }
        updateFormDataSynced((prev) => ({
          ...prev,
          actualIn: prev.actualIn || res.updatedTarget.actualIn || formatTimeWib(getTrustedNow().now),
          actualInSubmitted: true,
        }));
      } else if (res.autoCheckedOutTarget) {
        if (onUpdateAgenda) {
          onUpdateAgenda(res.autoCheckedOutTarget);
        }
        updateFormDataSynced((prev) => ({
          ...prev,
          actualOut: prev.actualOut || res.autoCheckedOutTarget!.actualOut || '',
        }));
      }
    } finally {
      setIsGpsRefreshing(false);
    }
  };

  // Confirm Offline System Auto-Detected Attendance (Zero Free-Text Input, 1-50m Radius Verified)
  const handleConfirmOfflineSystemAttendance = async () => {
    setSystemDetectedTimeStr(formatTimeWib(getTrustedNow().now));
    try {
      const list = allAgendas.length > 0 ? allAgendas : [agenda];
      const latestAgenda: ScheduleAgenda = {
        ...agenda,
        actualIn: formDataRef.current?.actualIn || agenda.actualIn,
        actualOut: formDataRef.current?.actualOut || agenda.actualOut,
      };
      const res = await performSilentActualCheckIn(latestAgenda, list, { forceFreshGps: true });
      if (res.distanceMeters !== undefined) {
        setLiveDistanceMeters(res.distanceMeters);
      }
      setIsWithin50mRadius(res.withinRadius50m);

      if (res.recorded && res.withinRadius50m) {
        if (res.autoClosedPrevStore && onUpdateAgenda) {
          onUpdateAgenda(res.autoClosedPrevStore);
        }
        if (onUpdateAgenda) {
          onUpdateAgenda(res.updatedTarget);
        }
        updateFormDataSynced((prev) => ({
          ...prev,
          actualIn: prev.actualIn || res.updatedTarget.actualIn || formatTimeWib(getTrustedNow().now),
          actualInSubmitted: true,
          isManualCheckIn: false,
        }));
      } else if (res.autoCheckedOutTarget) {
        if (onUpdateAgenda) {
          onUpdateAgenda(res.autoCheckedOutTarget);
        }
        updateFormDataSynced((prev) => ({
          ...prev,
          actualOut: prev.actualOut || res.autoCheckedOutTarget!.actualOut || '',
        }));
      }
    } catch {
      // Silent catch
    } finally {
      setShowCheckInPopup(false);
    }
  };

  // Helper: Resize & Compress Image Clean (Tanpa Watermark untuk rawPhotoUrl)
  const compressImageClean = async (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();

      const cleanup = () => {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {}
      };

      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width || 1600;
          let h = img.naturalHeight || img.height || 1200;
          const maxDim = 1600;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            cleanup();
            return reject(new Error('Canvas context unavailable'));
          }

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);
          const cleanUrl = canvas.toDataURL('image/jpeg', 0.90);
          canvas.width = 0;
          canvas.height = 0;
          cleanup();
          resolve(cleanUrl);
        } catch (err) {
          cleanup();
          reject(err);
        }
      };

      img.onerror = () => {
        cleanup();
        const reader = new FileReader();
        reader.onload = (ev) => {
          if (typeof ev.target?.result === 'string') {
            resolve(ev.target.result);
          } else {
            reject(new Error('Gagal membaca file gambar'));
          }
        };
        reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
        reader.readAsDataURL(file);
      };

      img.src = objectUrl;
    });
  };

  // Helper: Stamp Floating Minimalist Timestamp Watermark (Sleek Compact Badge, TIDAK Memanjang & TIDAK Terlalu Besar)
  const stampMinimalistTimestamp = async (
    cleanBase64Url: string,
    customTimeStr?: string
  ): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const w = img.naturalWidth || img.width || 1200;
          const h = img.naturalHeight || img.height || 900;
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(cleanBase64Url);

          ctx.drawImage(img, 0, 0, w, h);

          // 1. Timestamp Ringkas (Format: DD Mon YYYY • HH:mm WIB) menggunakan real server-calibrated WIB clock
          const now = getTrustedNow().now;
          const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
          const timeFormatted =
            customTimeStr ||
            `${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()} • ${formatTimeWib(now)}`;

          // 2. Format Nama Toko & Kode Toko (Kompak & Dibatasi Maksimal 26 Karakter agar TIDAK memanjang)
          const rawStore = (formData.storeName || 'FamilyMart').trim();
          const shortStore = rawStore.length > 26 ? rawStore.substring(0, 24).trim() + '...' : rawStore;
          const storeCodePart = formData.storeCode ? ` (${formData.storeCode})` : '';
          const line1Text = `${shortStore}${storeCodePart}`.toUpperCase();
          const line2Text = timeFormatted;

          // 3. Skala Font & Metrik Sleek Minimalis (Ukuran Kecil & Proporsional Sesuai Dimensi Terkecil Foto)
          const baseDim = Math.min(w, h);
          const fontSize = Math.max(10, Math.min(16, Math.round(baseDim * 0.0135)));
          const subFontSize = Math.max(9, Math.min(13, Math.round(fontSize * 0.84)));
          const lineGap = Math.max(2, Math.round(fontSize * 0.22));

          const padX = Math.max(12, Math.round(w * 0.018));
          const padY = Math.max(12, Math.round(h * 0.018));
          const badgePadX = Math.max(7, Math.round(fontSize * 0.65));
          const badgePadY = Math.max(5, Math.round(fontSize * 0.45));
          const radius = Math.max(4, Math.round(fontSize * 0.45));

          ctx.save();
          // Hitung lebar teks untuk bounding box badge yang kompak (Hanya membungkus teks, TIDAK melebar)
          ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
          const line1Width = ctx.measureText(line1Text).width;

          ctx.font = `500 ${subFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
          const line2Width = ctx.measureText(line2Text).width;

          const maxContentWidth = Math.max(line1Width, line2Width);
          const badgeW = maxContentWidth + badgePadX * 2;
          const badgeH = fontSize + subFontSize + lineGap + badgePadY * 2;

          const badgeX = padX;
          const badgeY = h - padY - badgeH;

          // 4. Gambar Kapsul / Badge Kaca Gelap Minimalis Transparan (Kontras di Dokumen Putih / Foto Gelap)
          const r = Math.min(radius, badgeW / 2, badgeH / 2);
          ctx.beginPath();
          ctx.moveTo(badgeX + r, badgeY);
          ctx.lineTo(badgeX + badgeW - r, badgeY);
          ctx.arcTo(badgeX + badgeW, badgeY, badgeX + badgeW, badgeY + r, r);
          ctx.lineTo(badgeX + badgeW, badgeY + badgeH - r);
          ctx.arcTo(badgeX + badgeW, badgeY + badgeH, badgeX + badgeW - r, badgeY + badgeH, r);
          ctx.lineTo(badgeX + r, badgeY + badgeH);
          ctx.arcTo(badgeX, badgeY + badgeH, badgeX, badgeY + badgeH - r, r);
          ctx.lineTo(badgeX, badgeY + r);
          ctx.arcTo(badgeX, badgeY, badgeX + r, badgeY, r);
          ctx.closePath();

          ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
          ctx.fill();

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
          ctx.lineWidth = 0.75;
          ctx.stroke();

          // 5. Render Baris 1: Nama & Kode Toko
          ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
          ctx.fillStyle = '#FFFFFF';
          ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
          ctx.shadowBlur = 2;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 1;
          ctx.fillText(line1Text, badgeX + badgePadX, badgeY + badgePadY + fontSize * 0.88);

          // 6. Render Baris 2: Timestamp Ringkas
          ctx.font = `500 ${subFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
          ctx.fillText(line2Text, badgeX + badgePadX, badgeY + badgePadY + fontSize + lineGap + subFontSize * 0.88);

          ctx.restore();

          const stampedOut = canvas.toDataURL('image/jpeg', 0.92);
          canvas.width = 0;
          canvas.height = 0;
          resolve(stampedOut);
        } catch (err) {
          console.warn('stampMinimalistTimestamp error:', err);
          resolve(cleanBase64Url);
        }
      };
      img.onerror = () => resolve(cleanBase64Url);
      img.src = cleanBase64Url;
    });
  };

  // Helper: Process and return both Clean (Raw) and Minimalist Stamped versions
  const processAndStampImage = async (file: File): Promise<{ stamped: string; raw: string }> => {
    const raw = await compressImageClean(file);
    const stamped = await stampMinimalistTimestamp(raw);
    return { stamped, raw };
  };

  // Helper: Auto-split a single full QSC sheet image into Top and Bottom halves (50% / 50%)
  const splitImageIntoTopAndBottom = (
    base64Url: string
  ): Promise<{ top: string; bottom: string }> => {
    return new Promise((resolve) => {
      if (!base64Url || !base64Url.startsWith('data:image')) {
        resolve({ top: '', bottom: '' });
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;

          // Split horizontal tepat di tengah 50%/50% dengan overlap tipis 1.5% untuk kontinuitas baris tabel
          const halfH = Math.floor(h / 2);
          const overlap = Math.min(Math.floor(h * 0.015), 25);

          // Top Canvas
          const topCanvas = document.createElement('canvas');
          topCanvas.width = w;
          topCanvas.height = halfH + overlap;
          const topCtx = topCanvas.getContext('2d');
          if (topCtx) {
            topCtx.imageSmoothingEnabled = true;
            topCtx.imageSmoothingQuality = 'high';
            topCtx.drawImage(
              img,
              0, 0, w, halfH + overlap, // source
              0, 0, w, halfH + overlap  // destination
            );
          }

          // Bottom Canvas
          const bottomCanvas = document.createElement('canvas');
          bottomCanvas.width = w;
          const sy = Math.max(0, halfH - overlap);
          const sh = h - sy;
          bottomCanvas.height = sh;
          const bottomCtx = bottomCanvas.getContext('2d');
          if (bottomCtx) {
            bottomCtx.imageSmoothingEnabled = true;
            bottomCtx.imageSmoothingQuality = 'high';
            bottomCtx.drawImage(
              img,
              0, sy, w, sh, // source
              0, 0, w, sh  // destination
            );
          }

          const topBase64 = topCanvas.toDataURL('image/jpeg', 0.92);
          const bottomBase64 = bottomCanvas.toDataURL('image/jpeg', 0.92);
          topCanvas.width = 0;
          topCanvas.height = 0;
          bottomCanvas.width = 0;
          bottomCanvas.height = 0;

          resolve({ top: topBase64, bottom: bottomBase64 });
        } catch (err) {
          console.warn('splitImageIntoTopAndBottom error:', err);
          resolve({ top: base64Url, bottom: base64Url });
        }
      };
      img.onerror = () => {
        resolve({ top: base64Url, bottom: base64Url });
      };
      img.src = base64Url;
    });
  };

  // 1x Single QSC Sheet Upload Handler with Auto Split into Top and Bottom halves
  const handleSingleQscUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setIsUploadingPhoto(true);
    setUploadStatusMsg('Menyimpan Lembar QSC & Membagi Otomatis (Auto-Split Atas/Bawah)...');

    try {
      const { stamped: fullStamped } = await processAndStampImage(file);
      const { top: topSplit, bottom: bottomSplit } = await splitImageIntoTopAndBottom(fullStamped);

      clearQscDeletedLocally();
      const latestMeta = commitLocalFormMutation(
        (prev) => ({
          ...prev,
          qscSheetPhoto: fullStamped,
          qscSheetTop: topSplit,
          qscSheetBottom: bottomSplit,
          qscDeletedAtMs: undefined,
          gasSyncStatus: 'syncing',
        }),
        { persistNow: true, savePhotosNow: true, pushCloudNow: true }
      );

      // Async upload full photo to Google Drive
      uploadPhotoToGasGDrive({
        base64Data: fullStamped,
        filename: `LEMBAR_QSC_${latestMeta.storeCode}_${latestMeta.visitDate}.jpg`,
        storeCode: latestMeta.storeCode,
        storeName: latestMeta.storeName,
        visitorName: latestMeta.visitorName,
        visitDate: latestMeta.visitDate,
        section: 'QSC_SHEET',
      }).then((uploadRes) => {
        setFormData((prev) => {
          const next = {
            ...prev,
            qscDriveUrl: uploadRes.driveUrl,
            qscTopDriveUrl: uploadRes.driveUrl,
            qscBottomDriveUrl: uploadRes.driveUrl,
            gasSyncStatus: (uploadRes.synced ? 'synced' : 'offline-queued') as 'synced' | 'offline-queued',
            lastSyncedAt: getCurrentWibTime(),
          };
          formDataRef.current = next;
          return next;
        });
      }).catch(console.warn);

      setUploadStatusMsg('Foto Lembar QSC berhasil diunggah & otomatis di-split!');
      setTimeout(() => setUploadStatusMsg(null), 3500);
    } catch (err) {
      console.error('QSC Upload & Auto-Split Error:', err);
      setUploadStatusMsg('Gagal memproses gambar. Silakan coba foto lainnya.');
      setTimeout(() => setUploadStatusMsg(null), 3500);
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleDeleteQsc = async () => {
    const ok = await confirmDialog({
      title: 'Hapus Foto QSC',
      message: 'Hapus foto lembar QSC ini dari laporan visit?',
      confirmLabel: 'Hapus',
      tone: 'danger',
    });
    if (ok) {
      const deletedTs = Date.now();
      markQscDeletedLocally(deletedTs);
      commitLocalFormMutation(
        (prev) => ({
          ...prev,
          qscSheetPhoto: '',
          qscSheetTop: '',
          qscSheetBottom: '',
          qscDriveUrl: '',
          qscTopDriveUrl: '',
          qscBottomDriveUrl: '',
          qscDeletedAtMs: deletedTs,
        }),
        { persistNow: true, savePhotosNow: true, pushCloudNow: true }
      );
      showToast('Foto lembar QSC dihapus', 'info', 2200);
    }
  };

  // Crew Management
  const handleAddCrew = () => {
    const newCrew: StoreCrew = {
      id: `c-${agenda.id}-${Date.now()}`,
      role: 'Crew Store',
      name: '',
      jobLevel: '',
    };
    commitLocalFormMutation((prev) => ({
      ...prev,
      crews: [...prev.crews, newCrew],
    }));
  };

  const handleUpdateCrew = (idx: number, field: keyof StoreCrew, val: string) => {
    commitLocalFormMutation((prev) => {
      const updated = [...prev.crews];
      updated[idx] = { ...updated[idx], [field]: val };
      return {
        ...prev,
        crews: updated,
        ...(idx === 0 && field === 'name' ? { storeHead: val } : {}),
      };
    });
  };

  const handleRemoveCrew = (idx: number) => {
    if (idx < 2) return; // Keep Store Head & Shift Leader
    const crewToRemove = formDataRef.current.crews[idx];
    if (crewToRemove?.id) {
      markCrewDeletedLocally(agenda.id, crewToRemove.id);
    }
    commitLocalFormMutation(
      (prev) => ({
        ...prev,
        crews: prev.crews.filter((_, i) => i !== idx),
        deletedCrewIds: Array.from(getDeletedCrewIds(agenda.id)),
      }),
      { persistNow: true, pushCloudNow: true }
    );
  };

  // Observations Management
  const handleAddObservation = (type: 'QSC' | 'OPI') => {
    flushAllEditors();
    const newId = `obs-${agenda.id}-${Date.now()}`;
    const newObs: ObservationFinding = {
      id: newId,
      type,
      category: type === 'QSC' ? 'Lingkungan Store' : 'OPI Project',
      title: type === 'QSC' ? 'Temuan QSC Baru' : 'Temuan OPI Project',
      auditFinding: '',
      operationalImpact: '',
      idealCondition: '',
      actionPlan: '',
      rootCause: '',
      expectedResult: 'Akan dimonitoring pada visit berikutnya',
      deadline: agenda.date || new Date().toISOString().split('T')[0],
      status: 'OPEN',
    };

    const nextReport = commitLocalFormMutation(
      (prev) => ({
        ...prev,
        observations: [...prev.observations, newObs],
      }),
      { persistNow: true, pushCloudNow: true }
    );
    const filtered = nextReport.observations.filter((o) => o.type.toUpperCase() === type);
    setTimeout(() => {
      setActiveObsIdx(Math.max(0, filtered.length - 1));
      const el = obsCardRefs.current[newId];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
  };

  const handleJumpToObsCard = (targetIdx: number, obsList: ObservationFinding[]) => {
    if (obsList.length === 0) return;
    const boundedIdx = Math.max(0, Math.min(targetIdx, obsList.length - 1));
    setActiveObsIdx(boundedIdx);
    const targetObs = obsList[boundedIdx];
    if (targetObs) {
      const el = obsCardRefs.current[targetObs.id];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  };

  const handleUpdateObs = useCallback(
    (id: string, field: keyof ObservationFinding, val: string) => {
      commitLocalFormMutation((prev) => ({
        ...prev,
        observations: prev.observations.map((o) => {
          if (o.id !== id) return o;
          if (field === 'deadline') {
            const trimmed = String(val || '').trim();
            return {
              ...o,
              deadline: val,
              deadlineFormatted: trimmed ? formatIndonesianDate(trimmed, false) : '',
            };
          }
          return { ...o, [field]: val };
        }),
      }));
    },
    [commitLocalFormMutation]
  );

  const executeRemoveObs = (id: string) => {
    flushAllEditors();
    markObsDeletedLocally(agenda.id, id);
    commitLocalFormMutation(
      (prev) => ({
        ...prev,
        observations: prev.observations.filter((o) => o.id !== id),
        deletedObsIds: Array.from(getDeletedObsIds(agenda.id)),
      }),
      { persistNow: true, pushCloudNow: true }
    );
    setActiveObsIdx((prevIdx) => Math.max(0, prevIdx - 1));
  };

  const handleRemoveObs = (id: string) => {
    const obs = formData.observations.find((o) => o.id === id);
    setDeleteConfirmModal({
      isOpen: true,
      type: 'observation',
      id,
      title: 'Hapus Kartu Temuan?',
      message: `Apakah Anda yakin ingin menghapus "${obs?.title || 'kartu temuan ini'}"? Tindakan ini tidak dapat dibatalkan.`,
    });
  };

  // Apply Preset Template to an Observation Card
  const handleApplyPreset = (obsId: string, presetId: string) => {
    const preset = FINDING_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;

    commitLocalFormMutation(
      (prev) => ({
        ...prev,
        observations: prev.observations.map((o) =>
          o.id === obsId
            ? {
                ...o,
                category: preset.category,
                auditFinding: preset.temuan,
                idealCondition: preset.kondisiIdeal,
                rootCause: preset.penyebab,
                operationalImpact: preset.dampak,
                actionPlan: preset.tindakanPerbaikan,
                expectedResult: preset.hasil,
              }
            : o
        ),
      }),
      { persistNow: true, pushCloudNow: true }
    );
  };

  // AI Auto-Isi (T.A.R.O AI) MURNI Menggunakan Hasil Analisa API Key
  // Aturan Wajib: Jika kolom temuan belum diisi, AI TIDAK memproses
  const handleAiAutoFill = async (obsIdx: number, obs: ObservationFinding) => {
    flushAllEditors();
    const latestObs =
      formDataRef.current.observations.find((o) => o.id === obs.id) || obs;
    const sourceText = latestObs.auditFinding?.replace(/<[^>]+>/g, ' ').trim() || '';

    if (!sourceText) {
      showToast('Kolom temuan wajib diisi terlebih dahulu sebelum AI dapat menganalisa.', 'warning', 3200);
      return;
    }

    setAiLoadingIdx(obsIdx);

    try {
      const aiResult = await generateTaroObservationAnalysis(
        sourceText,
        (latestObs.type?.toUpperCase() === 'OPI' ? 'OPI' : 'QSC') as 'QSC' | 'OPI'
      );

      if (aiResult) {
        commitLocalFormMutation(
          (prev) => ({
            ...prev,
            observations: prev.observations.map((o) =>
              o.id === obs.id
                ? {
                    ...o,
                    category: aiResult.category || o.category,
                    idealCondition: aiResult.idealCondition,
                    operationalImpact: aiResult.operationalImpact,
                    rootCause: aiResult.rootCause,
                    actionPlan: aiResult.actionPlan,
                    expectedResult: aiResult.expectedResult,
                  }
                : o
            ),
          }),
          { persistNow: true, pushCloudNow: true }
        );
      } else {
        showToast('Analisa AI gagal mendapatkan respon. Periksa koneksi internet atau coba lagi.', 'error', 4000);
      }
    } catch (err) {
      console.warn('TARO AI online analysis failed:', err);
      showToast('Analisa AI gagal menghubungi server. Periksa koneksi internet Anda.', 'error', 4000);
    } finally {
      setAiLoadingIdx(null);
    }
  };

  // Global T.A.R.O AI Auto-Compile: Menganalisa Kumpulan Semua Deskripsi Foto Bukti Secara Holistik & Mengklasifikasikannya Menjadi Temuan / Summary
  const handleTaroAiAutoCompile = async () => {
    flushAllEditors();
    const latestEvidencePhotos = formDataRef.current.evidencePhotos || [];
    const validEvidences = latestEvidencePhotos
      .map((p, idx) => ({ index: idx + 1, caption: (p.caption || '').trim() }))
      .filter((p) => p.caption.length > 0);

    if (validEvidences.length === 0) {
      showToast(
        'Belum ada deskripsi foto di Section Bukti. Tuliskan deskripsi temuan di foto bukti terlebih dahulu.',
        'warning',
        3800
      );
      return;
    }

    setIsAiCompiling(true);

    try {
      // Panggil analisa batch holistik terhadap seluruh kumpulan deskripsi foto
      const batchResult = await generateTaroBatchAnalysis(validEvidences);

      if (batchResult && Array.isArray(batchResult.findings) && batchResult.findings.length > 0) {
        const newObservations: ObservationFinding[] = batchResult.findings.map((f, i) => ({
          id: `obs-${Date.now()}-${i}`,
          type: f.type || 'QSC',
          category: f.category || 'Food Safety',
          title: f.title || `Temuan Terklasifikasi #${i + 1}`,
          auditFinding: f.auditFinding || '',
          idealCondition: f.idealCondition || '',
          operationalImpact: f.operationalImpact || '',
          rootCause: f.rootCause || '',
          actionPlan: f.actionPlan || '',
          expectedResult: f.expectedResult || 'Akan dimonitoring pada visit berikutnya',
          deadline: agenda.date || new Date().toISOString().split('T')[0],
          status: 'OPEN',
        }));

        commitLocalFormMutation(
          (prev) => ({
            ...prev,
            enableQsc: true,
            observations: [...newObservations, ...prev.observations],
            assignmentNotes: prev.assignmentNotes
              ? `${prev.assignmentNotes}\n\n[Summary TARO AI]:\n${batchResult.summary}`
              : batchResult.summary
              ? `[Summary TARO AI]:\n${batchResult.summary}`
              : prev.assignmentNotes,
          }),
          { persistNow: true, pushCloudNow: true }
        );
      } else {
        showToast('Analisa AI gagal mendapatkan respon. Periksa koneksi internet atau coba kembali.', 'error', 4000);
      }
    } catch (err) {
      console.error('TARO AI Analysis Error:', err);
      showToast('Terjadi kendala saat menganalisa kumpulan foto bukti dengan TARO AI.', 'error', 4000);
    } finally {
      setIsAiCompiling(false);
    }
  };

  // Evidence Photos Management (Instant Attach First + Local Storage + Background GDrive Sync)
  const handleAddEvidencePhoto = async (e: React.ChangeEvent<HTMLInputElement>, isCa = false) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files: File[] = Array.from(fileList);
    e.target.value = '';

    flushAllEditors();

    try {
      const createdPhotos: EvidencePhoto[] = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const { stamped } = await processAndStampImage(file);
        const photoId = `ev-${agenda.id}-${Date.now()}-${i}-${Math.random().toString(36).substr(2, 4)}`;

        createdPhotos.push({
          id: photoId,
          photoUrl: stamped,
          caption: '', // DEFAULT KOSONG SESUAI PERMINTAAN USER!
          timestamp: getCurrentWibTime(),
          gpsLocation: formDataRef.current.liveGps || 'Verified',
          isCa,
        });
      }

      // 1. INSTANT ATTACH KE FORM DATA (synchronous ref + immediate IDB + localStorage + cloud push!)
      flushAllEditors();
      const latestMeta = commitLocalFormMutation(
        (prev) => ({
          ...prev,
          ...(isCa
            ? { caPhotos: [...(prev.caPhotos || []), ...createdPhotos] }
            : { evidencePhotos: [...prev.evidencePhotos, ...createdPhotos] }),
        }),
        { persistNow: true, savePhotosNow: true, pushCloudNow: true }
      );

      setUploadStatusMsg(`${createdPhotos.length} foto berhasil ter-attach ke form visit & tersinkron!`);
      setTimeout(() => setUploadStatusMsg(null), 3000);

      // 2. BACKGROUND SYNC KE GDRIVE SECARA ASINKRON (FIRST LOCAL STORAGE JIKA GAGAL/OFFLINE)
      (async () => {
        try {
          for (let i = 0; i < createdPhotos.length; i++) {
            const p = createdPhotos[i];
            const filename = `${isCa ? 'CA' : 'EVIDENCE'}_${latestMeta.storeCode}_${latestMeta.visitDate}_${Date.now()}_${i + 1}.jpg`;
            const gdriveRes = await uploadPhotoToGasGDrive({
              base64Data: p.photoUrl,
              filename,
              storeCode: latestMeta.storeCode,
              storeName: latestMeta.storeName,
              visitorName: latestMeta.visitorName,
              visitDate: latestMeta.visitDate,
              section: isCa ? 'CORRECTIVE_ACTION' : 'EVIDENCE_FINDING',
            });

            if (gdriveRes.synced) {
              if (isCa) {
                setFormData((prev) => {
                  const next = {
                    ...prev,
                    caPhotos: prev.caPhotos?.map((cp) =>
                      cp.id === p.id
                        ? { ...cp, driveFileId: gdriveRes.driveFileId, driveUrl: gdriveRes.driveUrl }
                        : cp
                    ),
                    gasSyncStatus: 'synced' as const,
                    lastSyncedAt: getCurrentWibTime(),
                  };
                  formDataRef.current = next;
                  return next;
                });
              } else {
                setFormData((prev) => {
                  const next = {
                    ...prev,
                    evidencePhotos: prev.evidencePhotos.map((ep) =>
                      ep.id === p.id
                        ? { ...ep, driveFileId: gdriveRes.driveFileId, driveUrl: gdriveRes.driveUrl }
                        : ep
                    ),
                    gasSyncStatus: 'synced' as const,
                    lastSyncedAt: getCurrentWibTime(),
                  };
                  formDataRef.current = next;
                  return next;
                });
              }
            }
          }
        } catch (bgErr) {
          console.warn('Background GDrive sync queued (saved in local storage):', bgErr);
        }
      })();
    } catch (err) {
      console.error('Evidence Photo Attach Error:', err);
      setUploadStatusMsg('Gagal memproses beberapa gambar.');
      setTimeout(() => setUploadStatusMsg(null), 3000);
    }
  };

  const handleUpdateEvidenceCaption = useCallback(
    (id: string, caption: string, isCa = false) => {
      commitLocalFormMutation((prev) =>
        isCa
          ? {
              ...prev,
              caPhotos: prev.caPhotos?.map((p) => (p.id === id ? { ...p, caption } : p)),
            }
          : {
              ...prev,
              evidencePhotos: prev.evidencePhotos.map((p) => (p.id === id ? { ...p, caption } : p)),
            }
      );
    },
    [commitLocalFormMutation]
  );

  const executeRemoveEvidencePhoto = (id: string, isCa = false) => {
    flushAllEditors();
    markPhotoDeletedLocally(agenda.id, id);
    commitLocalFormMutation(
      (prev) => ({
        ...prev,
        ...(isCa
          ? { caPhotos: (prev.caPhotos || []).filter((p) => p.id !== id) }
          : { evidencePhotos: prev.evidencePhotos.filter((p) => p.id !== id) }),
        deletedPhotoIds: Array.from(getDeletedPhotoIds(agenda.id)),
      }),
      { persistNow: true, savePhotosNow: true, pushCloudNow: true }
    );
  };

  const handleRemoveEvidencePhoto = useCallback((id: string, isCa = false, indexDisplay = 1) => {
    setDeleteConfirmModal({
      isOpen: true,
      type: 'photo',
      id,
      isCa,
      title: isCa ? 'Hapus Foto Hasil Perbaikan (CA)?' : 'Hapus Foto Bukti Temuan?',
      message: `Apakah Anda yakin ingin menghapus foto #${indexDisplay}? Foto yang telah dihapus tidak dapat dipulihkan.`,
    });
  }, []);

  const handleMoveEvidencePhoto = useCallback(
    (index: number, direction: -1 | 1, isCa = false) => {
      flushAllEditors();
      commitLocalFormMutation(
        (prev) => {
          const sourceList = isCa ? [...(prev.caPhotos || [])] : [...prev.evidencePhotos];
          const targetIdx = index + direction;
          if (index < 0 || targetIdx < 0 || index >= sourceList.length || targetIdx >= sourceList.length) {
            return prev;
          }
          const [moved] = sourceList.splice(index, 1);
          sourceList.splice(targetIdx, 0, moved);
          return isCa ? { ...prev, caPhotos: sourceList } : { ...prev, evidencePhotos: sourceList };
        },
        { persistNow: true, savePhotosNow: true, pushCloudNow: true }
      );
    },
    [commitLocalFormMutation, flushAllEditors]
  );

  // Helper to rotate image base64 on client canvas
  const rotateImageBase64 = (base64Url: string, degrees: number): Promise<string> => {
    return new Promise((resolve) => {
      if (degrees % 360 === 0) return resolve(base64Url);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const rad = (degrees * Math.PI) / 180;
        const is90or270 = Math.abs(degrees) % 180 === 90;
        canvas.width = is90or270 ? img.height : img.width;
        canvas.height = is90or270 ? img.width : img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(base64Url);
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(rad);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        const out = canvas.toDataURL('image/jpeg', 0.90);
        canvas.width = 0;
        canvas.height = 0;
        resolve(out);
      };
      img.onerror = () => resolve(base64Url);
      img.src = base64Url;
    });
  };

  const handleOpenEditPhotoModal = useCallback((photo: EvidencePhoto, index: number, isCa: boolean) => {
    setEditingPhotoState({
      photoId: photo.id,
      index,
      isCa,
      photoUrl: photo.rawPhotoUrl || photo.photoUrl,
      caption: photo.caption || '',
      rotation: 0,
      originalPhoto: photo,
    });
  }, []);

  const handleRotateEditingPhoto = () => {
    setEditingPhotoState((prev) => {
      if (!prev) return null;
      return { ...prev, rotation: (prev.rotation + 90) % 360 };
    });
  };

  const handleReplaceEditingPhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingPhotoState) return;
    e.target.value = '';
    try {
      const { stamped, raw } = await processAndStampImage(file);
      setEditingPhotoState((prev) =>
        prev
          ? {
              ...prev,
              photoUrl: stamped,
              originalPhoto: {
                ...prev.originalPhoto,
                rawPhotoUrl: raw,
                photoUrl: stamped,
              },
              rotation: 0,
            }
          : null
      );
    } catch (err) {
      console.warn('Gagal memproses foto baru:', err);
    }
  };

  const handleSavePhotoFromModal = async (updated: {
    photoUrl: string;
    caption: string;
    isFreshReplacement?: boolean;
  }) => {
    if (!editingPhotoState) return;

    // Prevent double-watermark: only stamp if we started from an unstamped rawPhotoUrl OR user replaced photo with a fresh file
    const startedFromRaw =
      Boolean(editingPhotoState.originalPhoto.rawPhotoUrl) || Boolean(updated.isFreshReplacement);
    const rawClean = updated.photoUrl;
    const finalDisplayUrl = startedFromRaw
      ? await stampMinimalistTimestamp(rawClean)
      : rawClean;

    commitLocalFormMutation(
      (prev) =>
        editingPhotoState.isCa
          ? {
              ...prev,
              caPhotos: (prev.caPhotos || []).map((p) =>
                p.id === editingPhotoState.photoId
                  ? {
                      ...p,
                      photoUrl: finalDisplayUrl,
                      ...(startedFromRaw ? { rawPhotoUrl: rawClean } : {}),
                      caption: updated.caption,
                    }
                  : p
              ),
            }
          : {
              ...prev,
              evidencePhotos: prev.evidencePhotos.map((p) =>
                p.id === editingPhotoState.photoId
                  ? {
                      ...p,
                      photoUrl: finalDisplayUrl,
                      ...(startedFromRaw ? { rawPhotoUrl: rawClean } : {}),
                      caption: updated.caption,
                    }
                  : p
              ),
            },
      { persistNow: true, savePhotosNow: true, pushCloudNow: true }
    );

    // Also update zoom modal state if open
    setZoomModalState((prev) => {
      if (!prev.isOpen) return prev;
      return {
        ...prev,
        photos: prev.photos.map((p) =>
          p.id === editingPhotoState.photoId
            ? {
                ...p,
                photoUrl: finalDisplayUrl,
                ...(startedFromRaw ? { rawPhotoUrl: rawClean } : {}),
                caption: updated.caption,
              }
            : p
        ),
      };
    });

    setEditingPhotoState(null);
  };

  const handleOpenZoomPhoto = useCallback((idx: number, isCa: boolean) => {
    const cur = formDataRef.current;
    const list = isCa ? (cur.caPhotos || []) : cur.evidencePhotos;
    setZoomModalState({
      isOpen: true,
      currentIndex: idx,
      photos: list,
      isCa,
    });
  }, []);

  const handleOpenSinglePhotoZoom = (url: string, title: string) => {
    setZoomModalState({
      isOpen: true,
      currentIndex: 0,
      photos: [
        {
          id: 'single-preview',
          photoUrl: url,
          caption: title,
          timestamp: formData.visitDate || '',
          gpsLocation: formData.storeName || '',
        },
      ],
      isCa: false,
    });
  };

  const handleCloseZoomModal = () => {
    setZoomModalState((prev) => ({ ...prev, isOpen: false }));
  };

  const handlePrevZoomPhoto = () => {
    setZoomModalState((prev) => {
      if (!prev.isOpen || prev.photos.length <= 1) return prev;
      const nextIdx = prev.currentIndex > 0 ? prev.currentIndex - 1 : prev.photos.length - 1;
      return { ...prev, currentIndex: nextIdx };
    });
  };

  const handleNextZoomPhoto = () => {
    setZoomModalState((prev) => {
      if (!prev.isOpen || prev.photos.length <= 1) return prev;
      const nextIdx = prev.currentIndex < prev.photos.length - 1 ? prev.currentIndex + 1 : 0;
      return { ...prev, currentIndex: nextIdx };
    });
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const deltaX = e.changedTouches[0].clientX - touchStartXRef.current;
    const deltaY = e.changedTouches[0].clientY - touchStartYRef.current;
    if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY)) {
      if (deltaX < 0) {
        handleNextZoomPhoto();
      } else {
        handlePrevZoomPhoto();
      }
    }
  };

  // Keyboard navigation for Zoom Modal
  useEffect(() => {
    if (!zoomModalState.isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        handlePrevZoomPhoto();
      } else if (e.key === 'ArrowRight') {
        handleNextZoomPhoto();
      } else if (e.key === 'Escape') {
        handleCloseZoomModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [zoomModalState.isOpen]);

  // Stop active voice recognition cleanly on unmount so mobile microphone never stays open in background
  useEffect(() => {
    return () => {
      if (activeRecognitionRef.current) {
        try {
          activeRecognitionRef.current.stop();
        } catch {}
        activeRecognitionRef.current = null;
      }
    };
  }, []);

  // Functional Voice Dictation Helper (Active Toggle + Indonesian Speech Recognition + Fallback)
  const handleToggleVoiceDictation = useCallback((voiceKey: string, currentVal: string, onAppend: (newText: string) => void) => {
    flushAllEditors();
    // If already listening on this key, stop it
    if (activeVoiceKeyRef.current === voiceKey && activeRecognitionRef.current) {
      try {
        activeRecognitionRef.current.stop();
      } catch {
        // ignore
      }
      setActiveVoiceKey(null);
      return;
    }

    // Stop any previous session
    if (activeRecognitionRef.current) {
      try {
        activeRecognitionRef.current.stop();
      } catch {
        // ignore
      }
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      // Fallback interactive prompt when browser WebView blocks Speech API
      const manualVoiceText = window.prompt(
        'Mikrofon Browser memerlukan input langsung. Ketik atau gunakan mikrofon keyboard HP Anda untuk dikte cepat:',
        ''
      );
      if (manualVoiceText && manualVoiceText.trim()) {
        const merged = (currentVal ? currentVal.trim() + ' ' : '') + manualVoiceText.trim();
        onAppend(merged);
      }
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      activeRecognitionRef.current = recognition;
      recognition.lang = 'id-ID';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setActiveVoiceKey(voiceKey);
      };

      recognition.onresult = (event: any) => {
        const transcript = Array.from(event.results || [])
          .map((r: any) => r[0]?.transcript || '')
          .join(' ')
          .trim();
        if (transcript) {
          const merged = (currentVal ? currentVal.trim() + ' ' : '') + transcript;
          onAppend(merged);
        }
      };

      recognition.onerror = () => {
        setActiveVoiceKey(null);
        const fallbackText = window.prompt(
          'Izin mikrofon tidak tersedia di perangkat ini. Gunakan tombol mikrofon pada keyboard Anda di bawah ini:',
          ''
        );
        if (fallbackText && fallbackText.trim()) {
          const merged = (currentVal ? currentVal.trim() + ' ' : '') + fallbackText.trim();
          onAppend(merged);
        }
      };

      recognition.onend = () => {
        setActiveVoiceKey(null);
      };

      recognition.start();
    } catch {
      setActiveVoiceKey(null);
    }
  }, [flushAllEditors]);

  // If in PDF Preview mode, render VisitPdfPreview
  if (showPreview) {
    return (
      <div className="fixed inset-0 z-50 w-full h-full overflow-hidden flex flex-col bg-slate-950">
        <PageTransitionLoader visible={isSectionTransitioning} />
        <VisitPdfPreview
          data={formData}
          currentUserName={user?.name}
          onBack={() => setShowPreview(false)}
          onEmailSent={(res) => {
            if (!res?.trialMode) {
              commitLocalFormMutation(
                (prev) => ({
                  ...prev,
                  status: 'SUBMITTED',
                  emailSent: true,
                  emailSentAt: res.sentAtIso || new Date().toISOString(),
                  emailSentFrom: res.sentFrom || prev.emailSentFrom,
                  emailSentTo: res.to || prev.emailSentTo,
                }),
                { persistNow: true, pushCloudNow: true }
              );
            }
          }}
          onSyncGdrive={(syncRes) => {
            // Ensure real Actual OUT is ALWAYS finalized when submitting / syncing PDF to GDrive
            const list = allAgendas.length > 0 ? allAgendas : [agenda];
            const latestAgenda: ScheduleAgenda = {
              ...agenda,
              actualIn: formDataRef.current?.actualIn || agenda.actualIn,
              actualOut: formDataRef.current?.actualOut || agenda.actualOut,
            };
            performSilentActualCheckOut(latestAgenda, list, {
              allowAfterSubmit: true,
              reason: 'SUBMIT',
            }).then((outRes) => {
              if (outRes.recorded) {
                if (onUpdateAgenda) {
                  onUpdateAgenda(outRes.updatedTarget);
                }
                updateFormDataSynced((prev) => ({
                  ...prev,
                  actualIn: prev.actualIn || outRes.updatedTarget.actualIn || '',
                  actualOut: outRes.updatedTarget.actualOut || prev.actualOut || '',
                  actualInSubmitted: true,
                }));
              }
            }).catch(() => {});

            commitLocalFormMutation(
              (prev) => ({
                ...prev,
                gasSyncStatus: 'synced',
                status: 'SUBMITTED',
                submittedAt: prev.submittedAt || getTrustedNow().now.toISOString(),
                pdfUrl: syncRes?.pdfUrl || prev.pdfUrl,
                qscPdfUrl: syncRes?.qscPdfUrl || prev.qscPdfUrl,
                spreadsheetUrl: syncRes?.caSpreadsheetUrl || prev.spreadsheetUrl,
              }),
              { persistNow: true, pushCloudNow: true }
            );
          }}
        />
      </div>
    );
  }

  // Filter observations for current active sub-tab (QSC or OPI)
  const currentObsList = formData.observations.filter(
    (o) => String(o?.type || 'QSC').toUpperCase() === obsSubTab.toUpperCase()
  );

  return (
    <div
      ref={formScrollContainerRef}
      data-scroll-compact="false"
      style={{
        WebkitOverflowScrolling: 'touch',
      }}
      className="visit-scroll-root flex-1 min-h-0 w-full h-full overflow-y-auto overflow-x-hidden overscroll-y-contain no-scrollbar bg-[#F8F9FD] px-4 sm:px-6 pt-16 pb-44 max-w-6xl mx-auto relative flex flex-col"
    >
      {/* Section / Sub-Tab Blur + Silhouette + Mini "FMCU....." Bouncing Loader */}
      <PageTransitionLoader visible={isSectionTransitioning} />
      {/* =====================================================================
          OFFLINE SYSTEM AUTO-DETECTION POPUP
          - HANYA muncul jika terdeteksi Offline oleh sistem (!navigator.onLine)
          - TIDAK ADA input free-text / manual time picker (100% Detect by System)
          - Record Actual hanya terekam jika radius GPS user 1-50m dari koordinat toko
          ===================================================================== */}
      {showCheckInPopup && isOfflineOrWeakSignal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-rose-500 flex items-center justify-center text-white shadow-md shrink-0">
                  <WifiOff className="w-6 h-6" />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
                    Terdeteksi Offline oleh Sistem
                  </span>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 mt-0.5">
                    Deteksi Otomatis IN / OUT
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCheckInPopup(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-500">Toko Tujuan:</span>
                <span className="font-black text-slate-900">
                  {formData.storeName} ({formData.storeCode})
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-500">Visitor:</span>
                <span className="font-bold text-teal-700">{formData.visitorName}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-500">Validasi Radius Toko (1–50m):</span>
                <span
                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border ${
                    isWithin50mRadius
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-rose-50 text-rose-800 border-rose-300'
                  }`}
                >
                  {isWithin50mRadius
                    ? `Terverifikasi (${liveDistanceMeters ?? 0}m ≤ 50m)`
                    : liveDistanceMeters !== undefined
                    ? `Di Luar Radius (${liveDistanceMeters}m > 50m)`
                    : 'Menunggu Sensor Radius 1–50m'}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200/90 text-[11px] font-bold text-amber-900 leading-relaxed">
              Perangkat terdeteksi sedang <strong>Offline</strong>. Seluruh perekaman <strong>Actual IN / OUT</strong> dikunci dan dideteksi otomatis oleh sistem (tanpa input manual) apabila posisi berada dalam <strong>radius 1–50m</strong> dari titik koordinat toko.
            </div>

            {/* Read-Only System-Detected Timestamps (No Free-Text / No Manual Time Input) */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                <span className="text-[10px] font-black text-emerald-800 uppercase block">
                  Actual IN (By System)
                </span>
                <span className="text-sm font-black text-slate-900 block mt-1">
                  {formData.actualIn ||
                    (isWithin50mRadius ? systemDetectedTimeStr : 'Menunggu Radius 1–50m')}
                </span>
                <span className="text-[9.5px] text-emerald-700 font-semibold block mt-0.5">
                  Terkunci Otomatis Sistem
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200">
                <span className="text-[10px] font-black text-amber-800 uppercase block">
                  Actual OUT (By System)
                </span>
                <span className="text-sm font-black text-slate-900 block mt-1">
                  {formData.actualOut || 'Otomatis Saat Selesai'}
                </span>
                <span className="text-[9.5px] text-amber-700 font-semibold block mt-0.5">
                  Radius 1–50m Koordinat Toko
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleConfirmOfflineSystemAttendance}
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white font-black text-xs sm:text-sm shadow-lg transition active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>LANJUTKAN DENGAN DETEKSI OTOMATIS SISTEM</span>
            </button>
          </div>
        </div>
      )}

      {/* Zoom Photo Lightbox Modal with Tap & Swipe Navigation + Description di ATAS Foto */}
      {zoomModalState.isOpen && zoomModalState.photos[zoomModalState.currentIndex] && (() => {
        const activePhoto = zoomModalState.photos[zoomModalState.currentIndex];
        return (
          <div
            className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-between p-3 sm:p-5 animate-in fade-in select-none"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {/* TOP BAR & PHOTO DESCRIPTION (DI ATAS FOTO) */}
            <div className="w-full max-w-4xl z-10 flex flex-col gap-2 shrink-0">
              {/* Header: Photo Counter & Close */}
              <div className="flex items-center justify-between text-white pb-1">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-xs font-black">
                    Foto {zoomModalState.currentIndex + 1} dari {zoomModalState.photos.length}
                  </span>
                  <span className="text-xs font-bold text-slate-300">
                    {zoomModalState.isCa ? 'Hasil Perbaikan (CA)' : 'Bukti Temuan Operasional'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleOpenEditPhotoModal(
                        activePhoto,
                        zoomModalState.currentIndex,
                        zoomModalState.isCa
                      );
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-extrabold flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
                    title="Edit Foto Ini"
                  >
                    <Pencil className="w-3.5 h-3.5 text-teal-300" />
                    <span className="hidden sm:inline">Edit Foto</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseZoomModal}
                    className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center font-bold transition active:scale-95 cursor-pointer"
                    title="Tutup (Esc)"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Description Card directly ABOVE the photo */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-900/90 backdrop-blur-xl border border-white/20 text-white shadow-2xl">
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-teal-300 mb-1">
                  <span>Deskripsi Temuan Lapangan</span>
                  <span className="text-slate-400 font-semibold">
                    {activePhoto.timestamp || ''} • {activePhoto.gpsLocation || 'GPS Verified'}
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-semibold text-slate-100 leading-snug break-words">
                  {activePhoto.caption || 'Tidak ada deskripsi untuk foto ini.'}
                </p>
              </div>
            </div>

            {/* CENTER: IMAGE VIEWER WITH TAP NAVIGATION & TOUCH SWIPE */}
            <div className="relative flex-1 w-full max-w-4xl flex items-center justify-center min-h-0 my-2">
              {/* Left Tap Zone & Chevron */}
              {zoomModalState.photos.length > 1 && (
                <button
                  type="button"
                  onClick={handlePrevZoomPhoto}
                  className="absolute left-2 sm:left-4 z-20 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center transition active:scale-90 border border-white/20 shadow-xl cursor-pointer"
                  title="Foto Sebelumnya (Geser Kiri / Panah Kiri)"
                >
                  <ChevronLeft className="w-6 h-6 stroke-[2.5]" />
                </button>
              )}

              {/* Main Image */}
              <div className="w-full h-full flex items-center justify-center p-1 sm:p-3 overflow-hidden">
                <img
                  src={activePhoto.photoUrl}
                  alt={`Evidence ${zoomModalState.currentIndex + 1}`}
                  className="max-w-full max-h-[58vh] sm:max-h-[64vh] object-contain rounded-2xl shadow-2xl transition-all duration-200"
                />
              </div>

              {/* Right Tap Zone & Chevron */}
              {zoomModalState.photos.length > 1 && (
                <button
                  type="button"
                  onClick={handleNextZoomPhoto}
                  className="absolute right-2 sm:right-4 z-20 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center transition active:scale-90 border border-white/20 shadow-xl cursor-pointer"
                  title="Foto Berikutnya (Geser Kanan / Panah Kanan)"
                >
                  <ChevronRight className="w-6 h-6 stroke-[2.5]" />
                </button>
              )}
            </div>

            {/* BOTTOM DOTS INDICATOR & QUICK THUMBNAILS */}
            <div className="w-full max-w-xl flex items-center justify-center gap-1.5 py-1 shrink-0">
              {zoomModalState.photos.map((_, dotIdx) => (
                <button
                  key={dotIdx}
                  type="button"
                  onClick={() => setZoomModalState((prev) => ({ ...prev, currentIndex: dotIdx }))}
                  className={`transition-all rounded-full cursor-pointer ${
                    dotIdx === zoomModalState.currentIndex
                      ? 'w-7 h-2 bg-teal-400'
                      : 'w-2 h-2 bg-white/40 hover:bg-white/70'
                  }`}
                  title={`Pindah ke foto ${dotIdx + 1}`}
                />
              ))}
            </div>
          </div>
        );
      })()}

      {/* Full-Screen Photo Edit Modal (Crop, Markup / Tandai, Rotate, & Caption) */}
      {editingPhotoState && (
        <ErrorBoundary
          fallbackTitle="Editor Foto Mengalami Gangguan"
          onReset={() => setEditingPhotoState(null)}
        >
          <PhotoEditModal
            photo={editingPhotoState.originalPhoto}
            index={editingPhotoState.index}
            isCa={editingPhotoState.isCa}
            onSave={handleSavePhotoFromModal}
            onClose={() => setEditingPhotoState(null)}
          />
        </ErrorBoundary>
      )}

      {/* Live Toast Notification for GAS GDrive Photo Upload */}
      {uploadStatusMsg && (
        <div className="fixed top-4 left-4 right-4 z-50 max-w-md mx-auto bg-slate-900/95 backdrop-blur-md text-white px-4 py-3 rounded-2xl shadow-xl border border-teal-400/40 flex items-center gap-3 text-xs font-bold animate-in fade-in">
          {isUploadingPhoto ? (
            <RotateCw className="w-4 h-4 text-teal-400 animate-spin shrink-0" />
          ) : (
            <Cloud className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span className="flex-1">{uploadStatusMsg}</span>
        </div>
      )}

      {/* Top Navbar: Floating Apple Liquid Glass Header (Auto-Hide on Scroll Down, Zero-Render Pure GPU CSS) */}
      <header
        className="visit-top-header fixed top-0 left-0 right-0 z-40 bg-transparent pointer-events-none select-none transition-[transform,opacity] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform"
      >
        <div className="px-4 sm:px-6 pt-[max(0.6rem,env(safe-area-inset-top,12px))] pb-2 max-w-6xl mx-auto w-full flex items-center justify-between select-none">
          {/* Tombol Back: Authentic Floating Liquid Glass Round Button */}
          <button
            type="button"
            onClick={handleBackSafe}
            title="Kembali ke Beranda"
            className="w-11 h-11 rounded-full iphone-glass-icon-btn flex items-center justify-center text-slate-800 hover:text-black active:scale-95 transition-transform duration-150 cursor-pointer shrink-0 pointer-events-auto shadow-md"
          >
            <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
          </button>

          {/* Tengah: Floating Liquid Glass Title Capsule */}
          <div className="iphone-glass-mini-dock h-11 px-4 rounded-full text-center min-w-0 max-w-[210px] sm:max-w-xs flex flex-col justify-center pointer-events-auto shadow-md">
            <span className="text-[9px] font-black text-teal-800 uppercase tracking-wider flex items-center justify-center gap-1 leading-none">
              <Cloud className="w-2.5 h-2.5 text-emerald-600 inline shrink-0" />
              <span>Realtime Cross-Device</span>
            </span>
            <h2 className="text-xs sm:text-sm font-black text-slate-900 leading-tight truncate mt-0.5">
              {formData.storeName ? formData.storeName : 'Audit Toko FMCU'}
            </h2>
          </div>

          {/* Right Floating Dock: HT/R23 & PDF Buttons in Authentic Liquid Glass */}
          <div className="iphone-glass-mini-dock h-11 flex items-center gap-1 px-1.5 rounded-full shrink-0 pointer-events-auto shadow-md">
            {/* Tombol HT (Besar di atas) & R23 (Kecil di bawah) */}
            <button
              type="button"
              onClick={() => setShowR23Modal(true)}
              title="Standar Holding Time Resmi (STD/FMI/PD-QC/001/R23)"
              className="w-9 h-9 rounded-full hover:bg-emerald-500/15 text-emerald-950 flex flex-col items-center justify-center active:scale-95 transition-transform duration-150 cursor-pointer group"
            >
              <span className="text-[11px] font-black tracking-tight leading-none text-emerald-950 group-hover:text-emerald-800">
                HT
              </span>
              <span className="text-[7.5px] font-black tracking-tighter leading-none text-emerald-700 group-hover:text-emerald-900 mt-[1px]">
                R23
              </span>
            </button>

            {/* Separator Hairline Kaca */}
            <div className="w-[1px] h-5 bg-black/10 shrink-0" />

            {/* Tombol PDF: Icon + Title PDF Kecil di bawahnya */}
            <button
              type="button"
              onClick={() => handleOpenPreviewSafe(false)}
              title="Pratinjau & Cetak Laporan PDF"
              className="w-9 h-9 rounded-full hover:bg-black/5 flex flex-col items-center justify-center text-slate-800 active:scale-95 transition-transform duration-150 cursor-pointer group"
            >
              <FileText className="w-3.5 h-3.5 stroke-[2.3] text-slate-800 group-hover:text-black" />
              <span className="text-[7px] font-black tracking-wider leading-none text-slate-700 group-hover:text-black mt-[1px]">
                PDF
              </span>
            </button>
          </div>
        </div>
      </header>

      <div className="space-y-5">
        {/* ============================================================
            SECTION 1: GENERAL INFO & QSC (MOUNTED ONLY WHEN ACTIVE TO SAVE RAM/CPU)
            ============================================================ */}
        {activeSection === 1 && (
        <div className="space-y-5 animate-in fade-in">
          {/* Top Geofence Banner */}
          <div
            style={{
              background: 'linear-gradient(135deg, #022c22 0%, #042f2e 50%, #0f172a 100%)',
              border: '1px solid rgba(52, 211, 153, 0.25)',
            }}
            className="rounded-2xl p-3 sm:p-4 text-white shadow-md space-y-2.5"
          >
            {/* Row 1: Toko, Kode, Tipe & Progress Pill */}
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 shadow-[0_0_6px_#34d399]" />
                <h2 className="text-xs sm:text-sm font-black text-white truncate">
                  {formData.storeName || 'Store FamilyMart'}
                </h2>
                {formData.storeCode && (
                  <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-white/10 text-teal-200 border border-white/15 shrink-0">
                    {formData.storeCode}
                  </span>
                )}
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-slate-300 shrink-0">
                  {formData.storeType}
                </span>
              </div>

              {/* Progress Pill Minimalis */}
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 shrink-0">
                <span className="text-[10.5px] font-black">{progressPercent}%</span>
                <span className="text-[9.5px] font-bold text-emerald-200/80">Selesai</span>
              </div>
            </div>

            {/* Row 2: Actual IN & OUT Compact 2-Column Strip */}
            <div className="grid grid-cols-2 gap-2">
              {/* Actual IN */}
              <div className="px-2.5 py-1.5 rounded-xl bg-white/10 border border-emerald-400/25 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 text-[9px] font-black text-emerald-300 uppercase leading-none">
                    <span>{canEditActualTime ? 'Actual IN (Edit)' : 'Actual IN (Auto)'}</span>
                    {canEditActualTime && <Pencil className="w-2.5 h-2.5 text-emerald-300/90" />}
                  </span>
                  {canEditActualTime ? (
                    <div className="flex items-center gap-1 mt-1">
                      <input
                        type="time"
                        aria-label="Edit Actual IN"
                        value={toHtmlTimeInputValue(formData.actualIn)}
                        onChange={(e) => handleManualActualTimeChange('actualIn', e.target.value)}
                        style={{ colorScheme: 'dark' }}
                        className="w-full min-w-0 bg-emerald-950/70 hover:bg-emerald-950/90 focus:bg-emerald-950 border border-emerald-400/40 focus:border-emerald-300 rounded-lg px-2 py-0.5 text-xs font-black text-white outline-none cursor-pointer"
                      />
                    </div>
                  ) : (
                    <span className="block text-xs font-black text-white truncate mt-0.5">
                      {formData.actualIn ||
                        (isWithin50mRadius ? systemDetectedTimeStr : 'Menunggu 1–50m')}
                    </span>
                  )}
                </div>
                {!canEditActualTime && <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
              </div>

              {/* Actual OUT */}
              <div className="px-2.5 py-1.5 rounded-xl bg-white/10 border border-amber-400/25 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 text-[9px] font-black text-amber-300 uppercase leading-none">
                    <span>{canEditActualTime ? 'Actual OUT (Edit)' : 'Actual OUT (Auto)'}</span>
                    {canEditActualTime && <Pencil className="w-2.5 h-2.5 text-amber-300/90" />}
                  </span>
                  {canEditActualTime ? (
                    <div className="flex items-center gap-1 mt-1">
                      <input
                        type="time"
                        aria-label="Edit Actual OUT"
                        value={toHtmlTimeInputValue(formData.actualOut)}
                        onChange={(e) => handleManualActualTimeChange('actualOut', e.target.value)}
                        style={{ colorScheme: 'dark' }}
                        className="w-full min-w-0 bg-amber-950/60 hover:bg-amber-950/85 focus:bg-amber-950 border border-amber-400/40 focus:border-amber-300 rounded-lg px-2 py-0.5 text-xs font-black text-white outline-none cursor-pointer"
                      />
                    </div>
                  ) : (
                    <span className="block text-xs font-black text-white truncate mt-0.5">
                      {formData.actualOut || 'Saat Selesai'}
                    </span>
                  )}
                </div>
                {!canEditActualTime && <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
              </div>
            </div>

            {/* Row 3: Compact Geofence Radius Status Bar */}
            <div className="px-2.5 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-500/30 flex items-center justify-between gap-2 text-[10.5px]">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isWithin50mRadius || Boolean(formData.actualIn)
                      ? 'bg-emerald-400'
                      : 'bg-amber-400'
                  }`}
                />
                <span className="font-semibold text-emerald-200 truncate">
                  {isWithin50mRadius || Boolean(formData.actualIn)
                    ? 'Terverifikasi Dalam Radius 1–50m Toko'
                    : liveDistanceMeters !== undefined
                    ? `Di Luar Radius 1–50m Toko (${liveDistanceMeters}m)`
                    : 'Deteksi Otomatis Radius 1–50m Toko'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleRefreshGps}
                disabled={isGpsRefreshing}
                className="p-1 rounded-md bg-white/10 hover:bg-white/20 text-white transition cursor-pointer shrink-0"
                title="Segarkan Lokasi Toko"
              >
                <RotateCw className={`w-3 h-3 ${isGpsRefreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* General Info Card */}
          <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-soft-card border border-slate-200/80 space-y-4">
            {/* Header Card Section 1 */}
            <div className="border-b border-slate-100 pb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-black text-sm sm:text-base text-slate-900">
                  General Info &amp; QSC
                </h3>
                {currentStoreBestieOwner && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-300 text-[10px] font-extrabold">
                    <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-500" />
                    <span>Kepemilikan: {currentStoreBestieOwner}</span>
                  </span>
                )}
              </div>

              {Boolean(user?.isAdmin) && (
                <button
                  type="button"
                  onClick={() => setShowStorePickerBar((v) => !v)}
                  className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-[10.5px] font-extrabold transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Store className="w-3 h-3 text-teal-600" />
                  <span>{showStorePickerBar ? 'Tutup Pemilih Toko' : 'Ganti Toko (610)'}</span>
                </button>
              )}
            </div>

            {Boolean(user?.isAdmin) && showStorePickerBar && (
              <div className="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-2 animate-in fade-in">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-black text-emerald-900 uppercase">
                    Database 610 Master Toko &amp; Kepemilikan Bestie
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setStorePickerScope('ALL')}
                      className={`px-2 py-0.5 rounded-md text-[9.5px] font-extrabold transition cursor-pointer ${
                        storePickerScope === 'ALL'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white text-slate-600 border border-slate-200'
                      }`}
                    >
                      Semua (610)
                    </button>
                    <button
                      type="button"
                      onClick={() => setStorePickerScope('OWNED')}
                      className={`px-2 py-0.5 rounded-md text-[9.5px] font-extrabold transition flex items-center gap-1 cursor-pointer ${
                        storePickerScope === 'OWNED'
                          ? 'bg-amber-500 text-white'
                          : 'bg-white text-amber-800 border border-amber-300'
                      }`}
                    >
                      <Star className="w-2 h-2 fill-current" />
                      <span>Kepemilikan Saya</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Cari kode atau nama cabang..."
                    value={storePickerSearch}
                    onChange={(e) => setStorePickerSearch(e.target.value)}
                    className="w-full h-9 bg-white border border-emerald-200 rounded-xl px-3 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                  <select
                    value={formData.storeCode}
                    onChange={(e) => handleApplyMasterStore(e.target.value)}
                    className="w-full h-9 bg-white border border-emerald-200 rounded-xl px-2.5 text-xs font-extrabold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-400"
                  >
                    <option value="">-- Pilih Toko ({pickableStoresForVisitor.length}) --</option>
                    {pickableStoresForVisitor.map((st) => (
                      <option key={st.code} value={st.code}>
                        {st.isOwnedByBestie ? '★ ' : ''}
                        {st.code} - {st.name} ({st.city})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* 1. Metadata Strip */}
            <div className="p-2.5 sm:p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 sm:gap-3 flex-wrap min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Store className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span className="font-black text-slate-800 truncate">
                    {formData.storeName || 'FamilyMart'}
                  </span>
                  {formData.storeCode && (
                    <span className="font-extrabold text-[10.5px] text-teal-800 bg-teal-100/80 px-1.5 py-0.2 rounded shrink-0">
                      {formData.storeCode}
                    </span>
                  )}
                  <span className="text-[10.5px] font-bold text-slate-500 shrink-0">
                    ({formData.storeType})
                  </span>
                </div>
                <span className="text-slate-300 hidden sm:inline">•</span>
                <div className="flex items-center gap-1 text-slate-600 truncate">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                    Visitor:
                  </span>
                  <span className="font-bold text-slate-800 truncate">{formData.visitorName}</span>
                </div>
              </div>
            </div>

            {/* 2. Compact Form Inputs Grid: 2 Kolom Ramping */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
              {/* Nama Store (Editable Manual) */}
              <div className="min-w-0 sm:col-span-2">
                <label className="block text-[10.5px] font-extrabold text-slate-600 uppercase mb-1">
                  Nama Store *
                </label>
                <input
                  type="text"
                  value={formData.storeName}
                  onChange={(e) => {
                    const val = e.target.value;
                    userEditedStoreNameRef.current = true;
                    commitLocalFormMutation((prev) => ({ ...prev, storeName: val }));
                  }}
                  onBlur={(e) => handleManualStoreNameBlur(e.target.value)}
                  className="w-full h-9 sm:h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs font-bold text-slate-900 focus:bg-white focus:border-teal-500 outline-none transition"
                />
              </div>

              {/* Tanggal Visit */}
              <div className="min-w-0">
                <label className="block text-[10.5px] font-extrabold text-slate-600 uppercase mb-1">
                  Tanggal Visit *
                </label>
                <div className="relative w-full min-w-0 flex items-center">
                  <input
                    type="date"
                    value={formData.visitDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      commitLocalFormMutation((prev) => ({ ...prev, visitDate: val }));
                    }}
                    className="w-full h-9 sm:h-10 bg-slate-50 border border-slate-200 rounded-xl pl-3 pr-9 text-xs font-bold text-slate-900 focus:bg-white focus:border-teal-500 outline-none transition cursor-pointer [color-scheme:light]"
                  />
                  <Calendar className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Store Head */}
              <div className="min-w-0">
                <label className="block text-[10.5px] font-extrabold text-slate-600 uppercase mb-1">
                  Store Head *
                </label>
                <input
                  type="text"
                  value={formData.storeHead}
                  onChange={(e) => {
                    const val = e.target.value;
                    commitLocalFormMutation((prev) => {
                      const updatedCrews = [...prev.crews];
                      if (updatedCrews[0]) updatedCrews[0] = { ...updatedCrews[0], name: val };
                      return { ...prev, storeHead: val, crews: updatedCrews };
                    });
                  }}
                  placeholder="Nama Store Head..."
                  className="w-full h-9 sm:h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs font-bold text-slate-900 focus:bg-white focus:border-teal-500 outline-none transition"
                />
              </div>

              {/* Area Manager */}
              <div className="min-w-0">
                <label className="block text-[10.5px] font-extrabold text-slate-600 uppercase mb-1">
                  Area Manager *
                </label>
                <input
                  type="text"
                  value={formData.areaManager}
                  onChange={(e) => {
                    const val = e.target.value;
                    commitLocalFormMutation((prev) => ({ ...prev, areaManager: val }));
                  }}
                  placeholder="Nama Area Manager..."
                  className="w-full h-9 sm:h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs font-bold text-slate-900 focus:bg-white focus:border-teal-500 outline-none transition"
                />
              </div>

              {/* Regional Manager */}
              <div className="min-w-0">
                <label className="block text-[10.5px] font-extrabold text-slate-600 uppercase mb-1">
                  Regional Manager *
                </label>
                <input
                  type="text"
                  value={formData.regionalManager}
                  onChange={(e) => {
                    const val = e.target.value;
                    commitLocalFormMutation((prev) => ({ ...prev, regionalManager: val }));
                  }}
                  placeholder="Nama Regional Manager..."
                  className="w-full h-9 sm:h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs font-bold text-slate-900 focus:bg-white focus:border-teal-500 outline-none transition"
                />
              </div>

              {/* Email Toko (Opsional) */}
              <div className="min-w-0">
                <label className="block text-[10.5px] font-extrabold text-slate-600 uppercase mb-1">
                  Email Toko (Opsional)
                </label>
                <input
                  type="email"
                  value={formData.storeEmail || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    commitLocalFormMutation((prev) => ({ ...prev, storeEmail: val }));
                  }}
                  placeholder="store@familymartindonesia.com"
                  className="w-full h-9 sm:h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs font-medium text-slate-900 focus:bg-white focus:border-teal-500 outline-none transition"
                />
              </div>

              {/* Link Spreadsheet Form CA Toko */}
              <div className="min-w-0">
                <label className="block text-[10.5px] font-extrabold text-slate-600 uppercase mb-1">
                  Link Spreadsheet Form CA Toko
                </label>
                <input
                  type="url"
                  value={formData.spreadsheetUrl || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    commitLocalFormMutation((prev) => ({ ...prev, spreadsheetUrl: val }));
                  }}
                  placeholder="https://docs.google.com/spreadsheets/d/... (Opsional)"
                  className="w-full h-9 sm:h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs font-mono text-slate-700 focus:bg-white focus:border-teal-500 outline-none transition"
                />
              </div>
            </div>

            {/* 3. Tim Store yang Bertugas (Single-Row Streamlined Crew Cards) */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-black text-xs sm:text-sm text-slate-800">
                    Tim Store yang Bertugas
                  </h4>
                  <p className="text-[10px] text-slate-400 font-medium">
                    Store Head, Shift Leader &amp; Crew On-Duty
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddCrew}
                  className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 font-extrabold text-[10.5px] transition flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3 stroke-[2.5]" />
                  <span>Tambah Crew</span>
                </button>
              </div>

              {/* Spacious & Well-Organized Crew List */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {formData.crews.map((c, idx) => {
                  const isCoreLeader = idx < 2;
                  return (
                    <div
                      key={c.id || idx}
                      className="bg-slate-50/90 border border-slate-200/90 rounded-2xl p-2.5 space-y-2 transition-all hover:border-teal-300 hover:bg-white hover:shadow-xs"
                    >
                      {/* Row 1: Number Badge + Role + Job Level Dropdown + Delete Button */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <span className="w-5 h-5 rounded-md bg-teal-600 text-white font-black text-[10px] flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span
                            className={`text-[11px] font-black px-2.5 py-0.5 rounded-lg truncate border ${
                              isCoreLeader
                                ? 'text-teal-900 bg-teal-100/80 border-teal-200'
                                : 'text-slate-800 bg-teal-50/80 border-teal-200/70'
                            }`}
                          >
                            {idx === 0 ? 'Store Head' : idx === 1 ? 'Shift Leader' : 'Crew Store'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <div className="flex items-center gap-1 bg-white border border-teal-200 rounded-lg px-2 py-0.5 shadow-2xs">
                            <span className="text-[10px] font-bold text-slate-400">Lvl</span>
                            <select
                              value={c.jobLevel}
                              onChange={(e) => handleUpdateCrew(idx, 'jobLevel', e.target.value)}
                              className="text-xs font-black text-teal-900 bg-transparent outline-none cursor-pointer"
                              title="Pilih Job Level"
                            >
                              <option value="">-</option>
                              {['1A', 'NS3', 'NS2', 'NS1', 'MG3', 'MG2', 'MG1', 'OJT'].map((lvl) => (
                                <option key={lvl} value={lvl}>
                                  {lvl}
                                </option>
                              ))}
                            </select>
                          </div>

                          {idx >= 2 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveCrew(idx)}
                              className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition shrink-0 cursor-pointer"
                              title="Hapus Crew"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Row 2: Full-Width Name Input (Spacious & Clean) */}
                      <input
                        type="text"
                        value={c.name}
                        onChange={(e) => handleUpdateCrew(idx, 'name', e.target.value)}
                        placeholder="Nama Lengkap Crew..."
                        className="w-full h-9 bg-white border border-slate-200 rounded-xl px-3 text-xs font-bold text-slate-900 focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 outline-none transition"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 4. Evidence Form QSC / FamiTrack Result (Auto-Split Kompak) */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                <div>
                  <h4 className="font-black text-xs sm:text-sm text-slate-800">
                    Evidence Form QSC / FamiTrack Result
                  </h4>
                  <p className="text-[10px] text-slate-400 font-medium">
                    1x upload formulir QSC fisik. Sistem otomatis membagi 50% Atas &amp; 50% Bawah.
                  </p>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                  <input
                    type="file"
                    ref={qscSingleInputRef}
                    accept="image/*"
                    onChange={handleSingleQscUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isUploadingPhoto}
                    onClick={() => qscSingleInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black text-xs shadow-xs transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>
                      {formData.qscSheetPhoto || formData.qscSheetTop
                        ? 'Ganti Foto QSC'
                        : 'Upload Foto QSC'}
                    </span>
                  </button>
                  {(formData.qscSheetPhoto || formData.qscSheetTop || formData.qscSheetBottom) && (
                    <button
                      type="button"
                      onClick={handleDeleteQsc}
                      className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 transition cursor-pointer"
                      title="Hapus Foto QSC"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* 2 Auto-Split Result Cards (Kompak & Hemat Ruang) */}
              <div className="grid grid-cols-2 gap-2.5">
                {/* Slot 1: Lembar QSC Bagian Atas */}
                <div className="border border-slate-200 rounded-xl p-2 bg-white space-y-1.5 shadow-2xs">
                  <div className="flex items-center justify-between text-[11px] font-black text-slate-800">
                    <span className="truncate">Lembar QSC #1 (Atas)</span>
                    {formData.qscSheetTop && (
                      <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                    )}
                  </div>
                  <div className="h-32 sm:h-40 bg-slate-100 rounded-lg overflow-hidden relative flex items-center justify-center border border-slate-200 group">
                    {formData.qscSheetTop ? (
                      <>
                        <img
                          src={toLightweightThumbUrl(formData.qscSheetTop)}
                          alt="Lembar QSC Bagian Atas"
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-contain cursor-zoom-in"
                          onClick={() =>
                            handleOpenSinglePhotoZoom(formData.qscSheetTop, 'Lembar QSC Bagian Atas')
                          }
                        />
                        <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none select-none">
                          <span className="bg-slate-900/85 text-white text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-md">
                            <Maximize2 className="w-3 h-3 text-teal-300" />
                            <span>Perbesar</span>
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="text-center p-2 text-slate-400">
                        <Camera className="w-5 h-5 mx-auto mb-1 opacity-60" />
                        <span className="text-[10px] font-semibold block">Bagian Atas</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Slot 2: Lembar QSC Bagian Bawah */}
                <div className="border border-slate-200 rounded-xl p-2 bg-white space-y-1.5 shadow-2xs">
                  <div className="flex items-center justify-between text-[11px] font-black text-slate-800">
                    <span className="truncate">Lembar QSC #2 (Bawah)</span>
                    {formData.qscSheetBottom && (
                      <CheckCircle2 className="w-3 h-3 text-teal-600 shrink-0" />
                    )}
                  </div>
                  <div className="h-32 sm:h-40 bg-slate-100 rounded-lg overflow-hidden relative flex items-center justify-center border border-slate-200 group">
                    {formData.qscSheetBottom ? (
                      <>
                        <img
                          src={toLightweightThumbUrl(formData.qscSheetBottom)}
                          alt="Lembar QSC Bagian Bawah"
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-contain cursor-zoom-in"
                          onClick={() =>
                            handleOpenSinglePhotoZoom(formData.qscSheetBottom, 'Lembar QSC Bagian Bawah')
                          }
                        />
                        <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none select-none">
                          <span className="bg-slate-900/85 text-white text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-md">
                            <Maximize2 className="w-3 h-3 text-teal-300" />
                            <span>Perbesar</span>
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="text-center p-2 text-slate-400">
                        <Camera className="w-5 h-5 mx-auto mb-1 opacity-60" />
                        <span className="text-[10px] font-semibold block">Bagian Bawah</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Navigation Section 1 */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
              <button
                type="button"
                onClick={() => handleSwitchSection(2)}
                className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs shadow-xs transition flex items-center gap-2 cursor-pointer"
              >
                <span>Lanjut ke Section 2: Bukti Foto (Finding &amp; CA)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
        )}

        {/* ============================================================
            SECTION 2: EVIDENCE (BUKTI TEMUAN & HASIL PERBAIKAN CA)
            TANPA BANNER ACTUAL IN/OUT — MOUNTED ONLY WHEN ACTIVE
            ============================================================ */}
        {activeSection === 2 && (
        <div className="space-y-5 animate-in fade-in">
          <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-soft-card border border-slate-200/80 space-y-5 min-h-[60vh]">
            {/* Header Section 2 */}
            <div className="border-b border-slate-100 pb-3">
              <h3 className="font-black text-base sm:text-lg text-slate-900">
                Evidence (Bukti Foto)
              </h3>
            </div>

            {/* Sub-section Switcher Tabs: Bukti Temuan vs Hasil Perbaikan */}
            <div className="grid grid-cols-2 gap-2.5 p-1.5 bg-slate-100 rounded-2xl border border-slate-200">
              <div
                onClick={() => {
                  flushAllEditors();
                  setEvidenceSubTab('finding');
                }}
                className={`flex items-center justify-between px-3 sm:px-4 py-2.5 rounded-xl transition cursor-pointer ${
                  evidenceSubTab === 'finding'
                    ? 'bg-white text-slate-900 font-black shadow-xs border border-emerald-200/80'
                    : 'text-slate-600 font-bold hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Camera className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="text-xs sm:text-sm truncate">Bukti Temuan</span>
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-[11px] font-black flex items-center justify-center shrink-0">
                    {formData.evidencePhotos.length}
                  </span>
                </div>
              </div>

              <div
                onClick={() => {
                  flushAllEditors();
                  setEvidenceSubTab('ca');
                }}
                className={`flex items-center justify-between px-3 sm:px-4 py-2.5 rounded-xl transition cursor-pointer ${
                  evidenceSubTab === 'ca'
                    ? 'bg-white text-slate-900 font-black shadow-xs border border-blue-200/80'
                    : 'text-slate-600 font-bold hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCheck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="text-xs sm:text-sm truncate">Hasil Perbaikan (CA)</span>
                  <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-[11px] font-black flex items-center justify-center shrink-0">
                    {formData.caPhotos?.length || 0}
                  </span>
                </div>
              </div>
            </div>

            {/* Hidden Photo Inputs for Camera Capture & Gallery Picker */}
            <input
              type="file"
              ref={evidenceCameraInputRef}
              accept="image/*"
              capture="environment"
              onChange={(e) => handleAddEvidencePhoto(e, evidenceSubTab === 'ca')}
              className="hidden"
            />
            <input
              type="file"
              ref={evidenceGalleryInputRef}
              accept="image/*"
              multiple
              onChange={(e) => handleAddEvidencePhoto(e, evidenceSubTab === 'ca')}
              className="hidden"
            />

            {/* Evidence Photo Grid Cards: Memoized lightweight cards (0 lag / 0 OOM while typing) */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
              {(() => {
                const activePhotos = evidenceSubTab === 'finding' ? formData.evidencePhotos : formData.caPhotos || [];
                return activePhotos.map((ev, idx) => (
                  <EvidencePhotoCard
                    key={ev.id || idx}
                    photo={ev}
                    index={idx}
                    totalCount={activePhotos.length}
                    isCa={evidenceSubTab === 'ca'}
                    isVoiceActive={activeVoiceKey === `ev-${ev.id}`}
                    onEditPhoto={handleOpenEditPhotoModal}
                    onZoomPhoto={handleOpenZoomPhoto}
                    onUpdateCaption={handleUpdateEvidenceCaption}
                    onMovePhoto={handleMoveEvidencePhoto}
                    onRemovePhoto={handleRemoveEvidencePhoto}
                    onToggleVoice={handleToggleVoiceDictation}
                    registerFlush={registerEditorFlush}
                  />
                ));
              })()}
            </div>

            {/* Empty State jika belum ada foto bukti */}
            {(evidenceSubTab === 'finding' ? formData.evidencePhotos : formData.caPhotos || []).length === 0 && (
              <div className="py-12 px-4 text-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 text-teal-600 flex items-center justify-center mx-auto shadow-xs">
                  <Camera className="w-6 h-6" />
                </div>
                <h4 className="text-xs sm:text-sm font-black text-slate-700">
                  Belum Ada Foto {evidenceSubTab === 'finding' ? 'Bukti Temuan' : 'Hasil Perbaikan (CA)'}
                </h4>
                <p className="text-[10.5px] text-slate-400 font-medium">
                  Gunakan tombol aksi Kamera atau Galeri di pojok kanan bawah untuk menambahkan foto.
                </p>
              </div>
            )}

            {/* Footer Navigation Section 2 (Bukti) */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleSwitchSection(1)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 transition cursor-pointer"
              >
                &larr; Kembali ke Section 1
              </button>

              <button
                type="button"
                onClick={() => handleSwitchSection(3)}
                className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs shadow-sm transition flex items-center gap-2 cursor-pointer"
              >
                <span>Lanjut ke Section 3: Observasi &amp; Temuan</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
        )}

        {/* ============================================================
            SECTION 3: OBSERVATION (OPI PROJECT & QSC OBSERVATION)
            MOUNTED ONLY WHEN ACTIVE (STOPS HIDDEN MARQUEE/PING GPU WORK)
            ============================================================ */}
        {activeSection === 3 && (
        <div className="space-y-5 animate-in fade-in">
          <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-soft-card border border-slate-200/80 space-y-4">
            {/* Header Section 3 */}
            <div className="border-b border-slate-100 pb-3">
              <h3 className="font-black text-base sm:text-lg text-slate-900">
                Observation (Observasi &amp; Temuan)
              </h3>
            </div>

            {/* 2. Running Text Marquee Banner: PERHATIAN AI (Single Repeat Running) */}
            <div className="w-full bg-slate-950 text-amber-300 border border-amber-400/40 rounded-xl px-3 py-2 flex items-center gap-2.5 text-xs overflow-hidden shadow-xs">
              <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[9px] uppercase tracking-wider z-10 shadow-xs">
                PERHATIAN AI
              </span>
              <div className="flex-1 overflow-hidden relative">
                <div className="animate-marquee font-semibold text-[11px] text-amber-300">
                  <span className="mx-4">
                    ⚠️ Hasil analisa AI dapat membuat kesalahan. Periksa kembali jawaban di setiap kolom temuan sebelum disimpan. Pastikan setiap tindakan perbaikan (CA) dan deadline telah sesuai kesepakatan bersama tim toko.
                  </span>
                  <span className="mx-4" aria-hidden="true">
                    ⚠️ Hasil analisa AI dapat membuat kesalahan. Periksa kembali jawaban di setiap kolom temuan sebelum disimpan. Pastikan setiap tindakan perbaikan (CA) dan deadline telah sesuai kesepakatan bersama tim toko.
                  </span>
                </div>
              </div>
            </div>

            {/* 3. Minimalist Modern Futuristic T.A.R.O AI Bar */}
            <div className="relative overflow-hidden rounded-2xl p-2.5 sm:p-3 bg-gradient-to-r from-slate-950 via-[#031d1a] to-slate-900 border border-teal-500/40 hover:border-teal-400 text-white shadow-xs transition-all duration-300 group">
              {/* Laser Scanning Line saat Menganalisa */}
              {isAiCompiling && (
                <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-teal-400 to-transparent animate-[shimmer_1.5s_infinite]" />
              )}

              <div className="flex items-center justify-between gap-2.5 relative z-10">
                {/* Sisi Kiri: Mini Bot Mascot + Title + Subtext */}
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="relative flex items-center justify-center shrink-0">
                    <div className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all duration-300 ${
                      isAiCompiling
                        ? 'bg-teal-500/30 border-teal-300 text-teal-200 shadow-[0_0_12px_rgba(45,212,191,0.5)]'
                        : 'bg-teal-500/15 border-teal-500/40 text-teal-300 group-hover:border-teal-300 group-hover:text-teal-200'
                    }`}>
                      <Bot className={`w-4 h-4 stroke-[2.2] transition-transform duration-300 ${isAiCompiling ? 'animate-pulse text-emerald-300' : 'group-hover:rotate-12'}`} />
                    </div>
                    {/* Micro Live Ring Indicator (Static crisp dot — zero continuous GPU ping layer) */}
                    <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <span className="font-extrabold text-xs sm:text-[13px] text-white tracking-tight block leading-tight">
                      T.A.R.O AI
                    </span>
                    <p className="text-[10.5px] sm:text-[11px] text-slate-300 group-hover:text-teal-100 transition-colors mt-0.5 leading-snug">
                      Bantu kamu buat observasi dari deskripsi foto yang kamu tulis.
                    </p>
                  </div>
                </div>

                {/* Sisi Kanan: Action Button Minimalis */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Equalizer Wave saat Menganalisa */}
                  {isAiCompiling && (
                    <div className="hidden xs:flex items-center gap-0.5 bg-teal-950/80 border border-teal-500/40 px-1.5 py-1 rounded-lg">
                      <span className="w-0.5 h-2.5 bg-teal-400 rounded-full animate-pulse" />
                      <span className="w-0.5 h-4 bg-emerald-400 rounded-full animate-bounce" />
                      <span className="w-0.5 h-2 bg-teal-300 rounded-full animate-pulse" />
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isAiCompiling}
                    onClick={handleTaroAiAutoCompile}
                    className={`h-7 sm:h-8 px-2.5 sm:px-3 rounded-xl font-black text-[11px] sm:text-xs flex items-center gap-1.5 cursor-pointer transition-all duration-200 active:scale-95 shadow-xs ${
                      isAiCompiling
                        ? 'bg-slate-800 text-teal-300 border border-teal-500/30 opacity-80'
                        : 'bg-gradient-to-r from-teal-400 to-emerald-400 hover:from-teal-300 hover:to-emerald-300 text-slate-950 shadow-[0_0_14px_rgba(45,212,191,0.35)]'
                    }`}
                  >
                    <Sparkles className={`w-3 h-3 ${isAiCompiling ? 'animate-spin text-teal-400' : 'text-slate-950'}`} />
                    <span>{isAiCompiling ? 'Menganalisa...' : 'Auto-Kompilasi'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 4. Sub-Section Switcher: QSC & OPI Tab Switcher */}
            <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-100 rounded-2xl border border-slate-200">
              {/* QSC Sub-Section Tab */}
              <button
                type="button"
                onClick={() => {
                  flushAllEditors();
                  setObsSubTab('qsc');
                  setActiveObsIdx(0);
                }}
                className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl transition cursor-pointer ${
                  obsSubTab === 'qsc'
                    ? 'bg-white text-emerald-950 shadow-sm border border-emerald-200/80 font-black'
                    : 'text-slate-600 hover:text-slate-900 font-bold'
                }`}
              >
                <span className="text-xs sm:text-sm truncate">QSC Store</span>
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                    obsSubTab === 'qsc'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {formData.observations.filter((o) => o.type === 'QSC').length}
                </span>
              </button>

              {/* OPI Sub-Section Tab */}
              <button
                type="button"
                onClick={() => {
                  flushAllEditors();
                  setObsSubTab('opi');
                  setActiveObsIdx(0);
                }}
                className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl transition cursor-pointer ${
                  obsSubTab === 'opi'
                    ? 'bg-white text-amber-950 shadow-sm border border-amber-200/80 font-black'
                    : 'text-slate-600 hover:text-slate-900 font-bold'
                }`}
              >
                <span className="text-xs sm:text-sm truncate">OPI Store</span>
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                    obsSubTab === 'opi'
                      ? 'bg-amber-500 text-white shadow-2xs'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {formData.observations.filter((o) => o.type === 'OPI').length}
                </span>
              </button>
            </div>

            {/* Quick-Jump Bar */}
            <div className="w-full overflow-x-auto no-scrollbar py-1.5 px-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center gap-2">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider shrink-0 pl-1">
                Temuan:
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {currentObsList.map((obs, idx) => {
                  const isActiveCard = activeObsIdx === idx;
                  return (
                    <button
                      key={obs.id || idx}
                      type="button"
                      onClick={() => handleJumpToObsCard(idx, currentObsList)}
                      className={`px-3 py-1 h-7 rounded-lg text-xs font-black transition-all flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0 ${
                        isActiveCard
                          ? 'bg-teal-600 text-white shadow-xs scale-[1.02]'
                          : 'bg-white border border-slate-200 text-slate-700 hover:border-teal-400 hover:text-teal-700'
                      }`}
                      title={`Lompat ke Temuan #${idx + 1}`}
                    >
                      <span>Temuan #{idx + 1}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Observation Cards List */}
            <div className="space-y-4">
              {currentObsList.length === 0 ? (
                <div className="py-10 px-4 text-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 space-y-2">
                  <FileText className="w-8 h-8 text-slate-300 mx-auto mb-1" />
                  <p className="text-xs font-bold text-slate-600">
                    Belum ada temuan observasi {obsSubTab.toUpperCase()}.
                  </p>
                  <p className="text-[11px] text-slate-400 font-medium">
                    Gunakan tombol AI TARO di atas untuk analisa otomatis atau tombol (+) di pojok kanan bawah.
                  </p>
                </div>
              ) : (
                  currentObsList.map((obs, idx) => {
                    const isListeningFinding = activeVoiceKey === `${obs.id}-auditFinding`;
                    return (
                      <div
                        key={obs.id || idx}
                        ref={(el) => {
                          obsCardRefs.current[obs.id] = el;
                        }}
                        onClick={() => setActiveObsIdx((prev) => (prev === idx ? prev : idx))}
                        className={`visit-perf-card-obs relative bg-white border rounded-2xl p-4 sm:p-5 shadow-xs space-y-3.5 ${
                          activeObsIdx === idx
                            ? 'border-teal-400 ring-2 ring-teal-500/10'
                            : 'border-slate-200/90 hover:border-slate-300'
                        }`}
                      >
                        {/* Card Header Bar: Tombol Delete 100% SEJAJAR dengan Badge Nomor Temuan */}
                        <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100">
                          {/* Sisi Kiri: Badge Nomor Temuan, Tipe, & Deadline */}
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black text-xs shadow-2xs shrink-0">
                              Temuan #{idx + 1}
                            </span>
                            <span className="text-[10px] font-extrabold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200 shrink-0">
                              {obs.type}
                            </span>

                            {/* Deadline Date */}
                            <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-lg border border-rose-200/70 shrink-0">
                              <Calendar className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              <span className="hidden xs:inline">Deadline:</span>
                              <input
                                type="date"
                                value={obs.deadline}
                                onChange={(e) => handleUpdateObs(obs.id, 'deadline', e.target.value)}
                                className="bg-transparent text-[11px] font-bold text-rose-700 focus:outline-none cursor-pointer w-[115px]"
                              />
                            </div>
                          </div>

                          {/* Sisi Kanan: Tombol Delete Sejajar Horisontal Sempurna */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveObs(obs.id);
                            }}
                            className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-400 hover:text-rose-600 flex items-center justify-center transition cursor-pointer shrink-0 self-center"
                            title="Hapus Temuan Ini"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* 5 & 6. The 6-Box Model Form Inputs with Equal Aligned Auto-Isi AI + Dikte & Auto-Expanding Boxes */}
                        <div className="space-y-3">
                          {/* Box 1: Temuan (Finding) with Equal-Size Aligned Auto-Isi AI & Active Dikte */}
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="font-black text-xs text-amber-800 uppercase flex items-center gap-1">
                                <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                                <span>Temuan (Finding) *</span>
                              </label>

                              {/* Equal & Aligned Buttons: Auto-Isi AI & Dikte */}
                              <div className="grid grid-cols-2 gap-2 w-full sm:w-auto">
                                <button
                                  type="button"
                                  onClick={() => handleAiAutoFill(idx, obs)}
                                  disabled={aiLoadingIdx === idx || !obs.auditFinding?.trim()}
                                  className={`h-8 px-3 rounded-xl font-extrabold text-[11px] flex items-center justify-center gap-1.5 shadow-2xs transition-all duration-200 active:scale-95 group/ai ${
                                    !obs.auditFinding?.trim()
                                      ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-60'
                                      : 'text-white bg-gradient-to-r from-teal-600 via-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 border border-teal-500/40 hover:shadow-[0_0_12px_rgba(20,184,166,0.35)] cursor-pointer'
                                  }`}
                                  title={
                                    !obs.auditFinding?.trim()
                                      ? 'Isi kolom temuan terlebih dahulu untuk menggunakan AI'
                                      : 'Analisa Temuan dengan T.A.R.O AI'
                                  }
                                >
                                  <Sparkles className={`w-3.5 h-3.5 ${!obs.auditFinding?.trim() ? 'text-slate-400' : 'text-amber-300 group-hover/ai:rotate-12'} shrink-0 transition-transform duration-300 ${aiLoadingIdx === idx ? 'animate-spin text-white' : ''}`} />
                                  <span>{aiLoadingIdx === idx ? 'Menganalisa...' : 'Auto-Isi AI'}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleVoiceDictation(
                                      `${obs.id}-auditFinding`,
                                      obs.auditFinding,
                                      (val) => handleUpdateObs(obs.id, 'auditFinding', val)
                                    )
                                  }
                                  className={`h-8 px-3 rounded-xl font-extrabold text-[11px] border flex items-center justify-center gap-1.5 shadow-2xs transition active:scale-95 cursor-pointer ${
                                    isListeningFinding
                                      ? 'bg-rose-600 text-white border-rose-600 animate-pulse'
                                      : 'bg-teal-50 hover:bg-teal-100 text-teal-900 border-teal-200'
                                  }`}
                                >
                                  {isListeningFinding ? (
                                    <>
                                      <MicOff className="w-3.5 h-3.5 text-white shrink-0" />
                                      <span>Stop Dikte</span>
                                    </>
                                  ) : (
                                    <>
                                      <Mic className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                      <span>Dikte Suara</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>

                            <AutoResizeTextarea
                              minRows={2}
                              value={obs.auditFinding}
                              onChange={(e) => handleUpdateObs(obs.id, 'auditFinding', e.target.value)}
                              registerFlush={registerEditorFlush}
                              placeholder="Tuliskan temuan observasi di lapangan (atau klik Dikte Suara)..."
                              className="w-full bg-amber-50/40 border border-amber-300 rounded-xl p-2.5 text-[11.6px] font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-amber-500 transition leading-[1.45]"
                            />
                          </div>

                          {/* Boxes 2 to 6: Auto-Expanding Textareas */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <label className="font-bold text-[11px] text-slate-600 uppercase">
                                  Dampak (Impact)
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleVoiceDictation(
                                      `${obs.id}-operationalImpact`,
                                      obs.operationalImpact,
                                      (val) => handleUpdateObs(obs.id, 'operationalImpact', val)
                                    )
                                  }
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 transition cursor-pointer ${
                                    activeVoiceKey === `${obs.id}-operationalImpact`
                                      ? 'bg-rose-600 text-white animate-pulse'
                                      : 'text-teal-700 hover:bg-teal-50'
                                  }`}
                                >
                                  <Mic className="w-2.5 h-2.5 text-rose-500" />
                                  <span>{activeVoiceKey === `${obs.id}-operationalImpact` ? 'Mendengarkan...' : 'Dikte'}</span>
                                </button>
                              </div>
                              <AutoResizeTextarea
                                minRows={2}
                                value={obs.operationalImpact}
                                onChange={(e) => handleUpdateObs(obs.id, 'operationalImpact', e.target.value)}
                                registerFlush={registerEditorFlush}
                                placeholder="Dampak terhadap kualitas atau operasional..."
                                className="w-full bg-slate-50/70 border border-slate-200 focus:bg-white focus:border-teal-500 rounded-xl p-2.5 text-[11.6px] text-slate-800 focus:outline-none transition leading-[1.45]"
                              />
                            </div>

                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <label className="font-bold text-[11px] text-slate-600 uppercase">
                                  Kondisi Ideal
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleVoiceDictation(
                                      `${obs.id}-idealCondition`,
                                      obs.idealCondition,
                                      (val) => handleUpdateObs(obs.id, 'idealCondition', val)
                                    )
                                  }
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 transition cursor-pointer ${
                                    activeVoiceKey === `${obs.id}-idealCondition`
                                      ? 'bg-rose-600 text-white animate-pulse'
                                      : 'text-teal-700 hover:bg-teal-50'
                                  }`}
                                >
                                  <Mic className="w-2.5 h-2.5 text-rose-500" />
                                  <span>{activeVoiceKey === `${obs.id}-idealCondition` ? 'Mendengarkan...' : 'Dikte'}</span>
                                </button>
                              </div>
                              <AutoResizeTextarea
                                minRows={2}
                                value={obs.idealCondition}
                                onChange={(e) => handleUpdateObs(obs.id, 'idealCondition', e.target.value)}
                                registerFlush={registerEditorFlush}
                                placeholder="Standar kondisi ideal yang diharapkan..."
                                className="w-full bg-slate-50/70 border border-slate-200 focus:bg-white focus:border-teal-500 rounded-xl p-2.5 text-[11.6px] text-slate-800 focus:outline-none transition leading-[1.45]"
                              />
                            </div>

                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <label className="font-bold text-[11px] text-slate-600 uppercase">
                                  Tindakan Perbaikan (Corrective Action)
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleVoiceDictation(
                                      `${obs.id}-actionPlan`,
                                      obs.actionPlan,
                                      (val) => handleUpdateObs(obs.id, 'actionPlan', val)
                                    )
                                  }
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 transition cursor-pointer ${
                                    activeVoiceKey === `${obs.id}-actionPlan`
                                      ? 'bg-rose-600 text-white animate-pulse'
                                      : 'text-teal-700 hover:bg-teal-50'
                                  }`}
                                >
                                  <Mic className="w-2.5 h-2.5 text-rose-500" />
                                  <span>{activeVoiceKey === `${obs.id}-actionPlan` ? 'Mendengarkan...' : 'Dikte'}</span>
                                </button>
                              </div>
                              <AutoResizeTextarea
                                minRows={2}
                                value={obs.actionPlan}
                                onChange={(e) => handleUpdateObs(obs.id, 'actionPlan', e.target.value)}
                                registerFlush={registerEditorFlush}
                                placeholder="Tindakan perbaikan yang harus dilakukan..."
                                className="w-full bg-slate-50/70 border border-slate-200 focus:bg-white focus:border-teal-500 rounded-xl p-2.5 text-[11.6px] text-slate-800 focus:outline-none transition leading-[1.45]"
                              />
                            </div>

                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <label className="font-bold text-[11px] text-slate-600 uppercase">
                                  Penyebab (Root Cause)
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleVoiceDictation(
                                      `${obs.id}-rootCause`,
                                      obs.rootCause,
                                      (val) => handleUpdateObs(obs.id, 'rootCause', val)
                                    )
                                  }
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 transition cursor-pointer ${
                                    activeVoiceKey === `${obs.id}-rootCause`
                                      ? 'bg-rose-600 text-white animate-pulse'
                                      : 'text-teal-700 hover:bg-teal-50'
                                  }`}
                                >
                                  <Mic className="w-2.5 h-2.5 text-rose-500" />
                                  <span>{activeVoiceKey === `${obs.id}-rootCause` ? 'Mendengarkan...' : 'Dikte'}</span>
                                </button>
                              </div>
                              <AutoResizeTextarea
                                minRows={2}
                                value={obs.rootCause}
                                onChange={(e) => handleUpdateObs(obs.id, 'rootCause', e.target.value)}
                                registerFlush={registerEditorFlush}
                                placeholder="Akar penyebab temuan..."
                                className="w-full bg-slate-50/70 border border-slate-200 focus:bg-white focus:border-teal-500 rounded-xl p-2.5 text-[11.6px] text-slate-800 focus:outline-none transition leading-[1.45]"
                              />
                            </div>

                            <div className="space-y-1 md:col-span-2">
                              <label className="font-bold text-[11px] text-slate-600 uppercase">
                                Hasil (Result / Follow-Up)
                              </label>
                              <AutoResizeTextarea
                                minRows={1}
                                value={obs.expectedResult}
                                onChange={(e) => handleUpdateObs(obs.id, 'expectedResult', e.target.value)}
                                registerFlush={registerEditorFlush}
                                placeholder="Hasil tindak lanjut..."
                                className="w-full bg-slate-50/70 border border-slate-200 focus:bg-white focus:border-teal-500 rounded-xl p-2.5 text-[11.6px] text-slate-800 focus:outline-none transition leading-[1.45]"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

            {/* Footer Navigation Section 3 (Observasi) */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleSwitchSection(2)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 transition cursor-pointer"
              >
                &larr; Kembali ke Section 2
              </button>

              <button
                type="button"
                onClick={() => handleOpenPreviewSafe(true)}
                className="px-6 py-3 rounded-2xl bg-slate-900 hover:bg-black text-white font-black text-xs sm:text-sm shadow-md transition flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-4 h-4 text-rose-400" />
                <span>Simpan &amp; Buka Preview PDF 16:9</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
        )}

        {/* Minimalist Page Footer */}
        <DeveloperFooter className="mt-auto pt-16 pb-8 text-center" />
      </div>

      {/* =====================================================================
          FLOATING QUICK ACTIONS (POJOK KANAN BAWAH TEPAT DI ATAS NAVBAR)
          - Section 2 (Observasi): Tombol + & Navigasi Cepat Antar Card Temuan (Liquid Glass)
          - Section 3 (Bukti): Tombol Icon Camera & Gallery (Liquid Glass)
          Khusus Mobile (md:hidden). Untuk Desktop (md:flex), diposisikan di samping bottom navbar beda dock.
          ===================================================================== */}
      {activeSection === 3 && (
        <div
          className="visit-mobile-fab md:hidden fixed bottom-24 right-4 sm:right-6 z-40 flex items-center gap-2 select-none will-change-transform transition-[transform,opacity] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-auto"
        >
          {/* Quick Prev / Next Card Navigation Pill with Liquid Glass */}
          {currentObsList.length > 0 && (
            <div className="h-11 px-2.5 rounded-full iphone-glass-mini-dock text-slate-800 flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleJumpToObsCard(activeObsIdx - 1, currentObsList)}
                disabled={activeObsIdx <= 0}
                className="w-7 h-7 rounded-full hover:bg-black/10 disabled:opacity-30 flex items-center justify-center active:scale-95 transition-transform duration-150 cursor-pointer"
                title="Temuan Sebelumnya"
              >
                <ChevronUp className="w-4 h-4 stroke-[2.4]" />
              </button>
              <span className="text-[11px] font-black px-1.5 tracking-tight text-teal-800">
                #{Math.min(activeObsIdx + 1, currentObsList.length)}/{currentObsList.length}
              </span>
              <button
                type="button"
                onClick={() => handleJumpToObsCard(activeObsIdx + 1, currentObsList)}
                disabled={activeObsIdx >= currentObsList.length - 1}
                className="w-7 h-7 rounded-full hover:bg-black/10 disabled:opacity-30 flex items-center justify-center active:scale-95 transition-transform duration-150 cursor-pointer"
                title="Temuan Berikutnya"
              >
                <ChevronDown className="w-4 h-4 stroke-[2.4]" />
              </button>
            </div>
          )}

          {/* Tombol + Tambah Card Temuan Cepat with Liquid Glass */}
          <button
            type="button"
            onClick={() => handleAddObservation(obsSubTab.toUpperCase() as 'QSC' | 'OPI')}
            title={`Tambah Temuan ${obsSubTab.toUpperCase()} Baru`}
            className="w-11 h-11 rounded-full iphone-glass-icon-btn flex items-center justify-center text-teal-800 hover:text-teal-950 active:scale-95 transition-transform duration-150 cursor-pointer"
          >
            <Plus className="w-5 h-5 stroke-[2.8]" />
          </button>
        </div>
      )}

      {activeSection === 2 && (
        <div
          className="visit-mobile-fab md:hidden fixed bottom-24 right-4 sm:right-6 z-40 flex items-center gap-2.5 select-none will-change-transform transition-[transform,opacity] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-auto"
        >
          {/* Button Icon Gallery with Liquid Glass */}
          <button
            type="button"
            onClick={() => evidenceGalleryInputRef.current?.click()}
            title="Pilih Foto dari Galeri"
            className="w-12 h-12 rounded-full iphone-glass-icon-btn flex items-center justify-center text-slate-800 hover:text-black active:scale-95 transition-transform duration-150 cursor-pointer"
          >
            <ImageIcon className="w-5 h-5 stroke-[2.2]" />
          </button>

          {/* Button Icon Camera with Liquid Glass */}
          <button
            type="button"
            onClick={() => evidenceCameraInputRef.current?.click()}
            title="Ambil Foto dengan Kamera"
            className="w-12 h-12 rounded-full iphone-glass-icon-btn flex items-center justify-center text-teal-700 hover:text-teal-900 active:scale-95 transition-transform duration-150 cursor-pointer"
          >
            <Camera className="w-5 h-5 stroke-[2.4]" />
          </button>
        </div>
      )}

      {/* ============================================================
          BOTTOM NAVBAR FORM VISIT (3 SECTION: INFO, OBSERVASI, BUKTI)
          Ala Glass iPhone dengan Smooth Sliding Lens Pill (Image 1 Aesthetic)
          + DOCK ACTION KHUSUS DESKTOP DI SAMPING NAVBAR (BEDA DOCK)
          ============================================================ */}
      <div className="fixed bottom-4 sm:bottom-5 left-0 right-0 mx-auto flex justify-center pointer-events-none z-40 select-none px-4">
        <div className="relative flex items-center justify-center w-full max-w-md">
          {/* Main 3-Tab Bottom Navbar Dock */}
          <div
            onClick={handleResetScale}
            className="visit-bottom-dock w-full max-w-md flex items-center pointer-events-auto dock-transition origin-center relative overflow-hidden select-none p-1.5 rounded-full iphone-glass-dock"
          >
            {/* Top Specular Hairline Reflection */}
            <div className="pointer-events-none absolute inset-x-8 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/95 to-transparent opacity-90 z-10" />

            {/* Ambient Bottom Refraction Rim */}
            <div className="pointer-events-none absolute inset-x-12 bottom-0 h-[0.75px] bg-gradient-to-r from-transparent via-white/50 to-transparent opacity-60 z-10" />

            {/* SLIDING ACTIVE GLASS LENS PILL (High-Contrast Apple Dark Lens, Image 1 Aesthetic) */}
            <div
              className="absolute top-1.5 bottom-1.5 rounded-full iphone-glass-pill pointer-events-none dock-pill-transition z-0"
              style={{
                width: 'calc((100% - 12px) / 3)',
                transform: `translateX(calc(${activeSection - 1} * 100%))`,
                left: '6px',
              }}
            >
              <div className="pointer-events-none absolute inset-x-4 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/40 to-transparent opacity-95" />
              <div className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-b from-white/10 via-transparent to-transparent" />
            </div>

            {/* Section 1 = INFO */}
            <button
              type="button"
              onPointerDown={handleResetScale}
              onClick={() => {
                handleSwitchSection(1);
                handleResetScale();
              }}
              className="relative z-10 flex-1 rounded-full flex flex-col items-center justify-center dock-btn-transition active:scale-95 group cursor-pointer focus:outline-none py-2 px-1.5 gap-1"
            >
              <div className="relative flex items-center justify-center">
                <Store
                  className={`w-5 h-5 transition-all duration-300 ease-[cubic-bezier(0.25,1,0.35,1)] ${
                    activeSection === 1
                      ? 'scale-110 text-slate-900 stroke-[2.5] -translate-y-0.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.12)]'
                      : 'scale-100 stroke-[2] text-slate-600 group-hover:text-black group-hover:scale-105'
                  }`}
                />
              </div>
              <span
                className={`tracking-tight leading-none uppercase text-[10px] transition-all duration-300 ${
                  activeSection === 1
                    ? 'text-slate-900 font-black scale-[1.02]'
                    : 'text-slate-600 font-bold group-hover:text-black'
                }`}
              >
                INFO
              </span>
            </button>

            {/* Section 2 = BUKTI */}
            <button
              type="button"
              onPointerDown={handleResetScale}
              onClick={() => {
                handleSwitchSection(2);
                handleResetScale();
              }}
              className="relative z-10 flex-1 rounded-full flex flex-col items-center justify-center dock-btn-transition active:scale-95 group cursor-pointer focus:outline-none py-2 px-1.5 gap-1"
            >
              <div className="relative flex items-center justify-center">
                <Camera
                  className={`w-5 h-5 transition-all duration-300 ease-[cubic-bezier(0.25,1,0.35,1)] ${
                    activeSection === 2
                      ? 'scale-110 text-slate-900 stroke-[2.5] -translate-y-0.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.12)]'
                      : 'scale-100 stroke-[2] text-slate-600 group-hover:text-black group-hover:scale-105'
                  }`}
                />

                {formData.evidencePhotos.length + (formData.caPhotos?.length || 0) > 0 && (
                  <span className="absolute -top-1 -right-2 z-20 w-4 h-4 rounded-full aspect-square flex items-center justify-center text-[9px] font-black bg-[#FF3B30] text-white shadow-sm ring-2 ring-white leading-none select-none">
                    {formData.evidencePhotos.length + (formData.caPhotos?.length || 0)}
                  </span>
                )}
              </div>
              <span
                className={`tracking-tight leading-none uppercase text-[10px] transition-all duration-300 ${
                  activeSection === 2
                    ? 'text-slate-900 font-black scale-[1.02]'
                    : 'text-slate-600 font-bold group-hover:text-black'
                }`}
              >
                BUKTI
              </span>
            </button>

            {/* Section 3 = Observasi */}
            <button
              type="button"
              onPointerDown={handleResetScale}
              onClick={() => {
                handleSwitchSection(3);
                handleResetScale();
              }}
              className="relative z-10 flex-1 rounded-full flex flex-col items-center justify-center dock-btn-transition active:scale-95 group cursor-pointer focus:outline-none py-2 px-1.5 gap-1"
            >
              <div className="relative flex items-center justify-center">
                <ClipboardCheck
                  className={`w-5 h-5 transition-all duration-300 ease-[cubic-bezier(0.25,1,0.35,1)] ${
                    activeSection === 3
                      ? 'scale-110 text-slate-900 stroke-[2.5] -translate-y-0.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.12)]'
                      : 'scale-100 stroke-[2] text-slate-600 group-hover:text-black group-hover:scale-105'
                  }`}
                />

                {formData.observations.length > 0 && (
                  <span className="absolute -top-1 -right-2 z-20 w-4 h-4 rounded-full aspect-square flex items-center justify-center text-[9px] font-black bg-[#FF3B30] text-white shadow-sm ring-2 ring-white leading-none select-none">
                    {formData.observations.length}
                  </span>
                )}
              </div>
              <span
                className={`tracking-tight leading-none text-[10px] transition-all duration-300 ${
                  activeSection === 3
                    ? 'text-slate-900 font-black scale-[1.02]'
                    : 'text-slate-600 font-bold group-hover:text-black'
                }`}
              >
                Observasi
              </span>
            </button>
          </div>

          {/* DESKTOP SEPARATE ACTION DOCK - Section 2 (Bukti: Gallery & Camera) */}
          {activeSection === 2 && (
            <div
              onClick={handleResetScale}
              className="visit-desktop-side-dock hidden md:flex absolute left-[calc(100%+12px)] pointer-events-auto dock-transition origin-left select-none will-change-transform"
            >
              <div className="iphone-glass-mini-dock h-[52px] px-2.5 rounded-full flex items-center gap-1.5 shadow-lg border border-white/80">
                <button
                  type="button"
                  onClick={() => evidenceGalleryInputRef.current?.click()}
                  title="Pilih Foto dari Galeri"
                  className="w-10 h-10 rounded-full hover:bg-slate-900/5 active:bg-slate-900/10 flex items-center justify-center text-slate-700 hover:text-black active:scale-95 transition-all duration-150 cursor-pointer"
                >
                  <ImageIcon className="w-5 h-5 stroke-[2.2]" />
                </button>
                <div className="w-[1px] h-4 bg-slate-300/60" />
                <button
                  type="button"
                  onClick={() => evidenceCameraInputRef.current?.click()}
                  title="Ambil Foto dengan Kamera"
                  className="w-10 h-10 rounded-full hover:bg-teal-500/10 active:bg-teal-500/20 flex items-center justify-center text-teal-700 hover:text-teal-900 active:scale-95 transition-all duration-150 cursor-pointer"
                >
                  <Camera className="w-5 h-5 stroke-[2.4]" />
                </button>
              </div>
            </div>
          )}

          {/* DESKTOP SEPARATE ACTION DOCK - Section 3 (Observasi: Quick Nav & Tambah Temuan) */}
          {activeSection === 3 && (
            <div
              onClick={handleResetScale}
              className="visit-desktop-side-dock hidden md:flex absolute left-[calc(100%+12px)] pointer-events-auto dock-transition origin-left select-none will-change-transform"
            >
              <div className="iphone-glass-mini-dock h-[52px] px-2.5 rounded-full flex items-center gap-1.5 shadow-lg border border-white/80">
                {currentObsList.length > 0 && (
                  <>
                    <div className="flex items-center gap-0.5 px-1">
                      <button
                        type="button"
                        onClick={() => handleJumpToObsCard(activeObsIdx - 1, currentObsList)}
                        disabled={activeObsIdx <= 0}
                        className="w-7 h-7 rounded-full hover:bg-black/10 disabled:opacity-30 flex items-center justify-center active:scale-95 transition-transform duration-150 cursor-pointer"
                        title="Temuan Sebelumnya"
                      >
                        <ChevronUp className="w-4 h-4 stroke-[2.4]" />
                      </button>
                      <span className="text-[11px] font-black px-1 tracking-tight text-teal-800 whitespace-nowrap">
                        #{Math.min(activeObsIdx + 1, currentObsList.length)}/{currentObsList.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleJumpToObsCard(activeObsIdx + 1, currentObsList)}
                        disabled={activeObsIdx >= currentObsList.length - 1}
                        className="w-7 h-7 rounded-full hover:bg-black/10 disabled:opacity-30 flex items-center justify-center active:scale-95 transition-transform duration-150 cursor-pointer"
                        title="Temuan Berikutnya"
                      >
                        <ChevronDown className="w-4 h-4 stroke-[2.4]" />
                      </button>
                    </div>
                    <div className="w-[1px] h-4 bg-slate-300/60" />
                  </>
                )}

                <button
                  type="button"
                  onClick={() => handleAddObservation(obsSubTab.toUpperCase() as 'QSC' | 'OPI')}
                  title={`Tambah Temuan ${obsSubTab.toUpperCase()} Baru`}
                  className="w-10 h-10 rounded-full hover:bg-teal-500/10 active:bg-teal-500/20 flex items-center justify-center text-teal-800 hover:text-teal-950 active:scale-95 transition-all duration-150 cursor-pointer"
                >
                  <Plus className="w-5 h-5 stroke-[2.8]" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Custom UI Modal Konfirmasi Hapus (Bukan dialog sistem browser) */}
      {deleteConfirmModal && deleteConfirmModal.isOpen && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div
            className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl border border-slate-100 space-y-4 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shrink-0">
                <Trash2 className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-sm font-black text-slate-900">
                  {deleteConfirmModal.title}
                </h4>
                <p className="text-[11px] text-slate-500 font-medium line-clamp-2 mt-0.5">
                  {deleteConfirmModal.message}
                </p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 text-[11px] text-slate-600 font-medium">
              Data yang dihapus tidak dapat dipulihkan kembali. Lanjutkan proses penghapusan?
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteConfirmModal(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-black text-xs transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (deleteConfirmModal.type === 'photo') {
                    executeRemoveEvidencePhoto(deleteConfirmModal.id, deleteConfirmModal.isCa);
                  } else if (deleteConfirmModal.type === 'observation') {
                    executeRemoveObs(deleteConfirmModal.id);
                  }
                  setDeleteConfirmModal(null);
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-black text-xs shadow-md shadow-rose-600/20 transition cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Standar Holding Time R23 */}
      <HoldingTimeR23Modal
        isOpen={showR23Modal}
        onClose={() => setShowR23Modal(false)}
      />
    </div>
  );
};
