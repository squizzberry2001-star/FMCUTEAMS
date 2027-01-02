import React, { useState, useEffect, useRef, useCallback, useLayoutEffect } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Maximize2,
  Mic,
  Pencil,
} from 'lucide-react';
import { EvidencePhoto } from '../../types/visitReport';

export function normalizeCaptionPlainText(raw?: string): string {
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

export function toLightweightThumbUrl(rawUrl?: string): string {
  if (!rawUrl || rawUrl === '__IDB__') return '';
  if (rawUrl.startsWith('data:')) return rawUrl;
  // Google Fife lh3.googleusercontent.com/d/<ID> supports =w480 for 8-10x smaller mobile GPU texture RAM
  if (/^https:\/\/lh3\.googleusercontent\.com\/d\/[a-zA-Z0-9_-]+$/.test(rawUrl)) {
    return `${rawUrl}=w480`;
  }
  return rawUrl;
}

export interface EvidencePhotoCardProps {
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

export const EvidencePhotoCard = React.memo<EvidencePhotoCardProps>(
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
