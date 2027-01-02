import React, { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { User } from '../types';
import { NsoRouterProvider } from './routerShim';
import globalsCss from './styles/globals.css?inline';
import reportCss from './styles/report.css?inline';
import reportOverridesCss from './styles/report-overrides.css?inline';

// Route-level code splitting: QR customer pages (/timer, /audience, /checklist, /leftover)
// no longer download the entire Facilitator Editor & PDF Report suite!
const FacilitatorHomePage = lazy(() => import('./pages/FacilitatorHomePage'));
const FacilitatorEditorPage = lazy(() => import('./pages/FacilitatorEditorPage'));
const FacilitatorChecklistPage = lazy(() => import('./pages/FacilitatorChecklistPage'));
const FacilitatorProductsPage = lazy(() => import('./pages/FacilitatorProductsPage'));
const ReportPage = lazy(() => import('./pages/ReportPage'));
const AudiencePage = lazy(() => import('./pages/AudiencePage'));
const ChecklistTokenPage = lazy(() => import('./pages/ChecklistTokenPage'));
const LeftoverTokenPage = lazy(() => import('./pages/LeftoverTokenPage'));
const TimerTokenPage = lazy(() => import('./pages/TimerTokenPage'));

const NSO_STYLE_ELEMENT_ID = 'fmcu-nso-isolated-styles';

/** Public QR-scanned NSO routes (must work without requiring FMCU Teams login) */
export function isNsoPublicRoute(pathname: string): boolean {
  return /^\/(audience|checklist|leftover|timer)\/[^/]+/.test(pathname);
}

/** Protected NSO routes (accessible after FMCU Teams login) */
export function isNsoProtectedRoute(pathname: string): boolean {
  return (
    pathname === '/facilitator' ||
    pathname.startsWith('/facilitator/') ||
    pathname.startsWith('/report/')
  );
}

interface ParsedNsoRoute {
  kind:
    | 'facilitator-home'
    | 'facilitator-editor'
    | 'facilitator-checklist'
    | 'facilitator-products'
    | 'report'
    | 'audience'
    | 'checklist-token'
    | 'leftover-token'
    | 'timer-token';
  params: Record<string, string>;
}

function safeDecodeSegment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function matchNsoRoute(pathname: string): ParsedNsoRoute {
  const clean = pathname.replace(/\/+$/, '') || '/facilitator';

  let m = clean.match(/^\/facilitator\/([^/]+)\/checklist$/);
  if (m) return { kind: 'facilitator-checklist', params: { id: safeDecodeSegment(m[1]) } };

  m = clean.match(/^\/facilitator\/([^/]+)\/products$/);
  if (m) return { kind: 'facilitator-products', params: { id: safeDecodeSegment(m[1]) } };

  m = clean.match(/^\/facilitator\/([^/]+)$/);
  if (m) return { kind: 'facilitator-editor', params: { id: safeDecodeSegment(m[1]) } };

  m = clean.match(/^\/report\/([^/]+)$/);
  if (m) return { kind: 'report', params: { id: safeDecodeSegment(m[1]) } };

  m = clean.match(/^\/audience\/([^/]+)$/);
  if (m) return { kind: 'audience', params: { token: safeDecodeSegment(m[1]) } };

  m = clean.match(/^\/checklist\/([^/]+)$/);
  if (m) return { kind: 'checklist-token', params: { token: safeDecodeSegment(m[1]) } };

  m = clean.match(/^\/leftover\/([^/]+)$/);
  if (m) return { kind: 'leftover-token', params: { token: safeDecodeSegment(m[1]) } };

  m = clean.match(/^\/timer\/([^/]+)$/);
  if (m) return { kind: 'timer-token', params: { token: safeDecodeSegment(m[1]) } };

  return { kind: 'facilitator-home', params: {} };
}

export interface NsoModuleHostProps {
  user?: User | null;
  initialPath?: string;
  initialStoreName?: string;
  onExit?: () => void;
}

export const NsoModuleHost: React.FC<NsoModuleHostProps> = ({
  user,
  initialPath,
  initialStoreName,
  onExit,
}) => {
  const [locationState, setLocationState] = useState<{ pathname: string; search: string }>(() => {
    const startPath =
      initialPath ||
      (typeof window !== 'undefined' &&
      (isNsoPublicRoute(window.location.pathname) || isNsoProtectedRoute(window.location.pathname))
        ? window.location.pathname
        : '/facilitator');
    const startSearch = typeof window !== 'undefined' ? window.location.search : '';
    return { pathname: startPath, search: startSearch };
  });

  // 1. Bridge FMCU Teams login session into NSO sessionStorage (zero duplicate login form!)
  useEffect(() => {
    if (!user) return;
    try {
      sessionStorage.setItem('nso-regional-bestie-auth', '1');
      if (user.nik) sessionStorage.setItem('nso-regional-bestie-nik', String(user.nik));
      if (user.name) sessionStorage.setItem('nso-regional-bestie-name', String(user.name));
    } catch {
      // ignore storage errors
    }
  }, [user]);

  // 1b. Non-disruptive SW form lock (never force-reload on unmount!)
  useEffect(() => {
    const win = window as any;
    win.__fmcuActiveFormLock = true;
    return () => {
      win.__fmcuActiveFormLock = false;
    };
  }, []);

  // 2. Mount NSO's exact original stylesheets ONLY while NSO view is active (0% bleed into FMCU Teams!)
  useLayoutEffect(() => {
    let styleEl = document.getElementById(NSO_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = NSO_STYLE_ELEMENT_ID;
      document.head.appendChild(styleEl);
    }

    // Native document scroll (avoids iOS 26 Safari/PWA inner-scroller top progressive blur over header!)
    const hostBridgeCss = `
      html.fmcu-nso-active {
        height: auto !important;
        min-height: 100% !important;
        max-height: none !important;
        overflow-y: auto !important;
        overflow-x: clip !important;
        background-color: #ffffff !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      html.fmcu-nso-active body {
        height: auto !important;
        min-height: 100% !important;
        max-height: none !important;
        overflow: visible !important;
        background-color: #f8fafc !important;
        margin: 0 !important;
        padding: 0 !important;
        user-select: text !important;
        -webkit-user-select: text !important;
      }
      html.fmcu-nso-active #root {
        height: auto !important;
        min-height: 100% !important;
        max-height: none !important;
        overflow: visible !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      .nso-module-host {
        position: relative !important;
        width: 100% !important;
        min-height: 100vh !important;
        min-height: 100dvh !important;
        height: auto !important;
        max-height: none !important;
        overflow: visible !important;
      }
      :where(.nso-module-host) h1 { font-size: 2em; font-weight: 700; }
      :where(.nso-module-host) h2 { font-size: 1.5em; font-weight: 700; }
      :where(.nso-module-host) h3 { font-size: 1.17em; font-weight: 700; }
      :where(.nso-module-host) img, :where(.nso-module-host) svg { display: inline-block; }
      @media print {
        html.fmcu-nso-active,
        html.fmcu-nso-active body,
        html.fmcu-nso-active #root,
        .nso-module-host {
          height: auto !important;
          max-height: none !important;
          overflow: visible !important;
        }
      }
    `;

    styleEl.textContent = `${hostBridgeCss}\n${globalsCss}\n${reportCss}\n${reportOverridesCss}`;
    document.documentElement.classList.add('fmcu-nso-active');

    // Match iOS/mobile browser status bar theme-color to pure-white NSO topbar
    const mTheme = document.querySelector('meta[name="theme-color"]');
    const prevThemeColor = mTheme?.getAttribute('content') || '#F8F9FD';
    if (mTheme) mTheme.setAttribute('content', '#ffffff');

    return () => {
      document.documentElement.classList.remove('fmcu-nso-active');
      if (mTheme) mTheme.setAttribute('content', prevThemeColor);
      const existing = document.getElementById(NSO_STYLE_ELEMENT_ID);
      if (existing) existing.remove();
    };
  }, []);

  // 3. Keep URL & browser back/forward synchronized cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentFull = `${window.location.pathname}${window.location.search}`;
    const targetFull = `${locationState.pathname}${locationState.search}`;
    if (currentFull !== targetFull) {
      window.history.pushState({ fmcuNso: true }, '', targetFull);
    }
  }, [locationState.pathname, locationState.search]);

  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;
  const hasExitHandler = Boolean(onExit);

  useEffect(() => {
    const onPopState = () => {
      const nextPath = window.location.pathname;
      const nextSearch = window.location.search;
      if (isNsoPublicRoute(nextPath) || isNsoProtectedRoute(nextPath)) {
        setLocationState({ pathname: nextPath, search: nextSearch });
      } else if (onExitRef.current) {
        onExitRef.current();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const hostRef = useRef<HTMLDivElement | null>(null);

  const navigate = useCallback((to: string) => {
    const parsed = new URL(to, window.location.origin);
    setLocationState({ pathname: parsed.pathname, search: parsed.search });
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (hostRef.current && hostRef.current.scrollTop > 0) {
      hostRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleExitToFmcu = useMemo(
    () =>
      hasExitHandler
        ? () => {
            if (
              typeof window !== 'undefined' &&
              (isNsoProtectedRoute(window.location.pathname) || isNsoPublicRoute(window.location.pathname))
            ) {
              window.history.replaceState({}, '', '/');
            }
            onExitRef.current?.();
          }
        : undefined,
    [hasExitHandler]
  );

  const matched = useMemo(() => matchNsoRoute(locationState.pathname), [locationState.pathname]);

  const routerValue = useMemo(
    () => ({
      pathname: locationState.pathname,
      search: locationState.search,
      params: matched.params,
      navigate,
      onExitNso: handleExitToFmcu,
      initialStoreName,
    }),
    [locationState.pathname, locationState.search, matched.params, navigate, handleExitToFmcu, initialStoreName]
  );

  return (
    <div
      ref={hostRef}
      className="nso-module-host min-h-[100dvh] w-full bg-[#f8fafc] select-text"
    >
      <NsoRouterProvider value={routerValue}>
        <Suspense
          fallback={
            <div className="w-full h-full flex items-center justify-center p-8 text-slate-500 text-sm font-semibold">
              Memuat modul NSO...
            </div>
          }
        >
          {matched.kind === 'facilitator-home' && <FacilitatorHomePage />}
          {matched.kind === 'facilitator-editor' && <FacilitatorEditorPage />}
          {matched.kind === 'facilitator-checklist' && <FacilitatorChecklistPage />}
          {matched.kind === 'facilitator-products' && <FacilitatorProductsPage />}
          {matched.kind === 'report' && <ReportPage />}
          {matched.kind === 'audience' && <AudiencePage />}
          {matched.kind === 'checklist-token' && <ChecklistTokenPage />}
          {matched.kind === 'leftover-token' && <LeftoverTokenPage />}
          {matched.kind === 'timer-token' && <TimerTokenPage />}
        </Suspense>
      </NsoRouterProvider>
    </div>
  );
};

export default NsoModuleHost;
