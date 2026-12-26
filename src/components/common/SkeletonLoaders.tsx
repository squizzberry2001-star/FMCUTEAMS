import React from 'react';

interface AgendaListSkeletonProps {
  variant?: 'mobile' | 'desktop';
  count?: number;
}

/**
 * Lightweight GPU-composited shimmer skeleton matching ScheduleCard geometry.
 * Keeps initial cloud sync feeling calm, structured, and responsive.
 */
export const AgendaListSkeleton: React.FC<AgendaListSkeletonProps> = ({
  variant = 'mobile',
  count = 4,
}) => {
  const items = Array.from({ length: count });

  if (variant === 'desktop') {
    return (
      <>
        {items.map((_, idx) => (
          <div
            key={idx}
            className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-100/90 shadow-soft-card flex flex-col gap-3"
            aria-hidden="true"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="w-16 h-5 rounded-full fmcu-skeleton" />
                <div className="w-20 h-4 rounded-full fmcu-skeleton" />
              </div>
              <div className="w-7 h-7 rounded-full fmcu-skeleton shrink-0" />
            </div>
            <div className="space-y-2">
              <div className="w-3/4 h-4 rounded-lg fmcu-skeleton" />
              <div className="w-1/2 h-3 rounded-lg fmcu-skeleton" />
            </div>
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
              <div className="w-28 h-3 rounded-full fmcu-skeleton" />
              <div className="w-24 h-6 rounded-xl fmcu-skeleton" />
            </div>
          </div>
        ))}
      </>
    );
  }

  return (
    <div className="space-y-3" aria-busy="true" aria-label="Memuat jadwal...">
      {items.map((_, idx) => (
        <div
          key={idx}
          className="bg-white rounded-3xl p-4 border border-slate-100/90 shadow-soft-card flex items-center gap-3.5"
          aria-hidden="true"
        >
          <div className="w-11 h-11 rounded-2xl fmcu-skeleton shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center gap-2">
              <div className="w-14 h-4 rounded-full fmcu-skeleton" />
              <div className="w-20 h-3 rounded-full fmcu-skeleton" />
            </div>
            <div className="w-4/5 h-3.5 rounded-lg fmcu-skeleton" />
            <div className="w-3/5 h-3 rounded-lg fmcu-skeleton" />
          </div>
          <div className="w-8 h-8 rounded-full fmcu-skeleton shrink-0" />
        </div>
      ))}
    </div>
  );
};

interface PdfPreviewSkeletonProps {
  progressText?: string;
  dark?: boolean;
}

/**
 * 16:9 widescreen PDF slide silhouette skeleton shown while PDF.js renders slides
 * or Google Drive preview prepares.
 */
export const PdfPreviewSkeleton: React.FC<PdfPreviewSkeletonProps> = ({
  progressText = 'Menyiapkan pratinjau dokumen PDF...',
  dark = false,
}) => {
  const skelClass = dark ? 'fmcu-skeleton-dark' : 'fmcu-skeleton';

  return (
    <div
      className="w-full max-w-5xl mx-auto space-y-5 animate-in fade-in duration-150"
      aria-live="polite"
      aria-busy="true"
    >
      {/* Compact status bar above slide silhouette */}
      <div className="flex items-center justify-center">
        <div
          className={`inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full text-xs font-bold border ${
            dark
              ? 'bg-slate-800/90 border-slate-700 text-slate-200'
              : 'bg-white/95 border-slate-200/80 text-slate-700 shadow-xs'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-teal-500 animate-pulse shrink-0" />
          <span>{progressText}</span>
        </div>
      </div>

      {/* Primary 16:9 Landscape Slide Silhouette */}
      <div
        className={`w-full aspect-[16/9] rounded-2xl sm:rounded-3xl p-5 sm:p-8 flex flex-col justify-between border shadow-lg ${
          dark
            ? 'bg-slate-800/70 border-slate-700/80'
            : 'bg-white border-slate-200/90'
        }`}
        aria-hidden="true"
      >
        {/* Slide Header Band */}
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2 flex-1">
            <div className={`w-28 h-3 rounded-full ${skelClass}`} />
            <div className={`w-2/3 sm:w-1/2 h-5 sm:h-6 rounded-xl ${skelClass}`} />
          </div>
          <div className={`w-20 sm:w-28 h-8 sm:h-10 rounded-xl shrink-0 ${skelClass}`} />
        </div>

        {/* Slide Body: 2-Column Content & Photo Evidence Silhouette */}
        <div className="grid grid-cols-12 gap-3 sm:gap-5 flex-1 my-4 sm:my-6">
          <div className="col-span-5 flex flex-col justify-between gap-2.5">
            <div className={`w-full flex-1 rounded-2xl ${skelClass}`} />
            <div className={`w-4/5 h-3.5 rounded-lg ${skelClass}`} />
            <div className={`w-3/5 h-3 rounded-lg ${skelClass}`} />
          </div>
          <div className="col-span-7 grid grid-cols-2 gap-3">
            <div className={`w-full h-full rounded-2xl ${skelClass}`} />
            <div className={`w-full h-full rounded-2xl ${skelClass}`} />
          </div>
        </div>

        {/* Slide Footer */}
        <div className="flex items-center justify-between gap-3">
          <div className={`w-36 h-2.5 rounded-full ${skelClass}`} />
          <div className={`w-16 h-2.5 rounded-full ${skelClass}`} />
        </div>
      </div>

      {/* Secondary Slide Preview Edge Silhouette */}
      <div
        className={`w-full h-24 sm:h-32 rounded-2xl sm:rounded-3xl p-5 border opacity-60 hidden sm:flex flex-col justify-between ${
          dark
            ? 'bg-slate-800/50 border-slate-700/60'
            : 'bg-white/80 border-slate-200/70'
        }`}
        aria-hidden="true"
      >
        <div className="flex items-center justify-between">
          <div className={`w-44 h-4 rounded-lg ${skelClass}`} />
          <div className={`w-20 h-4 rounded-full ${skelClass}`} />
        </div>
        <div className="grid grid-cols-3 gap-4">
          <div className={`h-8 rounded-xl ${skelClass}`} />
          <div className={`h-8 rounded-xl ${skelClass}`} />
          <div className={`h-8 rounded-xl ${skelClass}`} />
        </div>
      </div>
    </div>
  );
};

/**
 * Lightweight shimmer silhouette for History / Coverage Store lazy views.
 */
export const HistorySectionSkeleton: React.FC = () => (
  <div
    className="flex flex-col h-full bg-[#F8F9FD] px-4 sm:px-6 lg:px-8 pt-5 pb-20 max-w-6xl mx-auto w-full space-y-5 animate-in fade-in duration-150"
    aria-busy="true"
    aria-label="Memuat data coverage dan riwayat..."
  >
    {/* Header Silhouette */}
    <div className="flex items-center justify-between">
      <div className="w-10 h-10 rounded-full fmcu-skeleton" />
      <div className="space-y-1.5 flex flex-col items-center">
        <div className="w-28 h-2.5 rounded-full fmcu-skeleton" />
        <div className="w-36 h-4 rounded-lg fmcu-skeleton" />
      </div>
      <div className="w-10 h-10 rounded-full fmcu-skeleton" />
    </div>

    {/* Coverage Summary Card Silhouette */}
    <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-soft-card space-y-4">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="w-28 h-3 rounded-full fmcu-skeleton" />
          <div className="w-24 h-7 rounded-xl fmcu-skeleton" />
        </div>
        <div className="w-14 h-14 rounded-2xl fmcu-skeleton" />
      </div>
      <div className="w-full h-2.5 rounded-full fmcu-skeleton" />
      <div className="grid grid-cols-3 gap-3">
        <div className="h-14 rounded-2xl fmcu-skeleton" />
        <div className="h-14 rounded-2xl fmcu-skeleton" />
        <div className="h-14 rounded-2xl fmcu-skeleton" />
      </div>
    </div>

    {/* Store History Cards Grid Silhouette */}
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white rounded-2xl p-4 border border-slate-100 shadow-soft-card flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="w-10 h-10 rounded-xl fmcu-skeleton shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="w-3/4 h-3.5 rounded-lg fmcu-skeleton" />
              <div className="w-1/2 h-3 rounded-lg fmcu-skeleton" />
            </div>
          </div>
          <div className="w-20 h-7 rounded-xl fmcu-skeleton shrink-0" />
        </div>
      ))}
    </div>
  </div>
);
