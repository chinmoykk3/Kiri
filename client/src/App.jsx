import { useEffect, useState } from 'react';
import { apiFetch } from './api/client.js';

export default function App() {
  const [state, setState] = useState({ loading: true, data: null, error: null });

  useEffect(() => {
    let active = true;

    apiFetch('/api/health')
      .then((data) => {
        if (active) setState({ loading: false, data, error: null });
      })
      .catch((error) => {
        if (active) setState({ loading: false, data: null, error: error.message });
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="setup-shell">
      <p className="section-label">Kiri · Phase 0 Setup</p>
      <h1 className="setup-headline">Multi-vendor marketplace, ready to build.</h1>

      <section className="status-card" aria-live="polite">
        <p className="section-label">API Health (/api/health)</p>

        {state.loading && (
          <>
            <div className="skeleton" aria-label="Loading API status" />
            <p className="status-meta">Checking server connection...</p>
          </>
        )}

        {!state.loading && state.data && (
          <>
            <p className="status-value status-value--ok">{state.data.status.toUpperCase()}</p>
            <p className="status-meta">database: {state.data.db}</p>
          </>
        )}

        {!state.loading && state.error && (
          <>
            <p className="status-value">ERROR</p>
            <p className="status-meta">
              Could not reach the API ({state.error}). Start the server on port 5000 and refresh.
            </p>
          </>
        )}
      </section>
    </main>
  );
}
