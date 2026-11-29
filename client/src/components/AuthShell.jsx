import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Zap } from 'lucide-react';
import { healthApi } from '../services/api';

/**
 * Shared authentication shell with Yapster branding, Login/Sign Up route tabs,
 * and subtle backend connectivity status indicator.
 */
export default function AuthShell({ title, subtitle, footer, children }) {
  const [serverStatus, setServerStatus] = useState('checking');

  useEffect(() => {
    let active = true;
    healthApi
      .check()
      .then((res) => {
        if (!active) return;
        setServerStatus(res?.status === 'OK' ? 'online' : 'degraded');
      })
      .catch(() => {
        if (!active) return;
        setServerStatus('offline');
      });

    return () => {
      active = false;
    };
  }, []);

  const statusLabel =
    serverStatus === 'online'
      ? 'API Connected'
      : serverStatus === 'offline'
        ? 'API Unreachable'
        : 'Checking API...';

  return (
    <main className="auth-page">
      <div className="auth-container">
        <header className="auth-brand">
          <div className="brand-mark">
            <span className="brand-badge" aria-hidden="true">
              <Zap size={20} strokeWidth={2.4} />
            </span>
            <span>YAPSTER</span>
          </div>
          <p className="auth-tagline">Less waiting, more yapping.</p>
        </header>

        <section className="auth-card" aria-labelledby="auth-heading">
          <nav className="auth-tabs" aria-label="Authentication mode">
            <NavLink
              to="/login"
              className={({ isActive }) => `auth-tab${isActive ? ' active' : ''}`}
            >
              Login
            </NavLink>
            <NavLink
              to="/signup"
              className={({ isActive }) => `auth-tab${isActive ? ' active' : ''}`}
            >
              Sign Up
            </NavLink>
          </nav>

          <div>
            <h1 id="auth-heading" style={{ fontSize: '1.35rem' }}>
              {title}
            </h1>
            {subtitle && (
              <p className="field-hint" style={{ marginTop: '4px' }}>
                {subtitle}
              </p>
            )}
          </div>

          {children}

          {footer && <div className="auth-footer">{footer}</div>}
        </section>

        <div className="auth-meta-bar">
          <span className="status-pill" aria-live="polite">
            <span
              className={`status-dot${
                serverStatus === 'online'
                  ? ' online'
                  : serverStatus === 'offline'
                    ? ' offline'
                    : ''
              }`}
              aria-hidden="true"
            />
            {statusLabel}
          </span>
        </div>
      </div>
    </main>
  );
}
