import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ToastHost } from './components/common/ToastHost';
import { ConfirmDialogHost } from './components/common/ConfirmDialogHost';
import './index.css';

// Public QR routes (/timer/:token, /audience/:token, /checklist/:token, /leftover/:token)
// bypass the heavy FMCU Teams dashboard & 630 KB master store catalog for instant mobile scans!
const isPublicNsoQrRoute =
  typeof window !== 'undefined' &&
  /^\/(audience|checklist|leftover|timer)\/[^/]+/.test(window.location.pathname);

const PublicNsoHost = lazy(() =>
  import('./nso/NsoModuleHost').then((m) => ({ default: m.NsoModuleHost }))
);
const FullApp = lazy(() => import('./App'));

const BootFallback = () => (
  <div
    style={{
      minHeight: '100svh',
      background: '#F8F9FD',
      display: 'grid',
      placeItems: 'center',
      padding: 20,
      fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      color: '#475569',
      fontSize: 13,
      fontWeight: 600,
    }}
  >
    Memuat aplikasi...
  </div>
);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary fullScreen fallbackTitle="Aplikasi Mengalami Gangguan Sementara">
      <ToastHost />
      <ConfirmDialogHost />
      <Suspense fallback={<BootFallback />}>
        {isPublicNsoQrRoute ? (
          <PublicNsoHost initialPath={window.location.pathname} />
        ) : (
          <FullApp />
        )}
      </Suspense>
    </ErrorBoundary>
  </React.StrictMode>
);
