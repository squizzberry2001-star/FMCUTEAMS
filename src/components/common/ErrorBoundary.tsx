import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  fullScreen?: boolean;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an unhandled error:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  private handleHardReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      const card = (
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 20,
            padding: '24px 20px',
            maxWidth: 420,
            width: '100%',
            margin: '16px auto',
            textAlign: 'center',
            boxShadow: '0 12px 32px rgba(15, 23, 42, 0.08)',
            display: 'grid',
            gap: 12,
          }}
        >
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 14,
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#dc2626',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto',
            }}
          >
            <AlertTriangle size={22} />
          </div>
          <div style={{ display: 'grid', gap: 4 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
              {this.props.fallbackTitle || 'Terjadi Gangguan Tampilan'}
            </h3>
            <p style={{ margin: 0, fontSize: 12.5, color: '#475569', lineHeight: 1.5 }}>
              Halaman ini mengalami kendala sementara. Data dan draft lokal Anda tetap aman tersimpan di perangkat.
            </p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, paddingTop: 4 }}>
            <button
              type="button"
              onClick={this.handleReset}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                height: 38,
                borderRadius: 11,
                border: 0,
                background: '#00a651',
                color: '#ffffff',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <RotateCcw size={14} />
              <span>Coba Lagi</span>
            </button>
            <button
              type="button"
              onClick={this.handleHardReload}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                height: 38,
                borderRadius: 11,
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#1e293b',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={14} />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>
      );

      if (this.props.fullScreen) {
        return (
          <div
            style={{
              minHeight: '100svh',
              background: '#f8fafc',
              display: 'grid',
              placeItems: 'center',
              padding: 16,
            }}
          >
            {card}
          </div>
        );
      }

      return card;
    }

    return this.props.children;
  }
}
