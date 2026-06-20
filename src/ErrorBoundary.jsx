import React from 'react';
import { reportError } from './firebase';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('App crashed:', error, errorInfo);
    // Best-effort crash report (no-op when Firebase is unconfigured).
    reportError(error, { kind: 'react', componentStack: String(errorInfo?.componentStack ?? '').slice(0, 4000) });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          width: '100vw', height: '100dvh', background: '#0f172a',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          color: '#e2e8f0', fontFamily: 'system-ui, sans-serif', textAlign: 'center', padding: '2rem',
        }}>
          <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>字</div>
          <h1 style={{ fontSize: '1.5rem', marginBottom: '0.5rem', color: '#fbbf24' }}>
            Something went wrong
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#94a3b8', marginBottom: '2rem' }}>
            The app hit a snag and needs a quick reset.
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: '0.75rem 2rem', background: '#dc2626', color: 'white',
              border: 'none', borderRadius: '0.5rem', fontSize: '1rem',
              fontWeight: 'bold', cursor: 'pointer', minHeight: '44px',
            }}
          >
            Tap to Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
