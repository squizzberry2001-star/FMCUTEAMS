import React, { useState, useEffect, useRef, useCallback, useLayoutEffect } from 'react';
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Type,
  Eraser,
} from 'lucide-react';

export interface AutoResizeTextareaProps {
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

export function escapeRichTextHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function applyInlineMarkdownToEscaped(escapedText: string): string {
  return escapedText
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(?<!\*)\*([^*<>\n]+?)\*(?!\*)/g, '<i>$1</i>');
}

export function sanitizeVisitRichHtml(rawHtml: string, convertInlineMarkdown = false): string {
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

export function isRichHtmlEmpty(raw?: string): boolean {
  if (!raw) return true;
  if (/<li\b/i.test(raw)) return false;
  return raw
    .replace(/<\/?(b|i|u|strong|em|ul|ol|li|p|div|br|span)(\s[^>]*)?>/gi, '')
    .replace(/&nbsp;/gi, ' ')
    .trim() === '';
}

export const AutoResizeTextarea: React.FC<AutoResizeTextareaProps> = React.memo(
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
