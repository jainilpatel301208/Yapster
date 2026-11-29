import { Link } from 'react-router-dom';
import { CheckCircle2, Hash, ShieldCheck, Sparkles, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function WorkspacePage() {
  const { user } = useAuth();

  return (
    <section aria-labelledby="workspace-heading">
      <div className="page-header">
        <div>
          <h1 id="workspace-heading" className="page-title">
            Welcome to Yapster, @{user?.username}
          </h1>
          <p className="page-subtitle">
            Your JWT session is authenticated and ready for squad rooms.
          </p>
        </div>

        <Link to="/profile" className="btn btn-secondary">
          <User size={16} aria-hidden="true" />
          <span>View Account</span>
        </Link>
      </div>

      <div className="card-grid">
        <article className="card">
          <div className="card-header">
            <h2 className="card-title">
              <ShieldCheck size={18} style={{ color: 'var(--color-success)' }} aria-hidden="true" />
              Authentication Verified
            </h2>
            <span className="status-pill">
              <span className="status-dot online" aria-hidden="true" />
              Protected Route
            </span>
          </div>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.94rem' }}>
            You signed in through the React frontend and your Bearer JWT was verified
            against <span className="mono">/api/auth/me</span>.
          </p>
          <div className="kv-list">
            <div className="kv-row">
              <span className="kv-label">Handle</span>
              <span className="kv-value mono">@{user?.username}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Email</span>
              <span className="kv-value">{user?.email}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Status</span>
              <span className="kv-value">{user?.status || 'offline'}</span>
            </div>
          </div>
        </article>

        <article className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Hash size={18} style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
              Yap Rooms Directory
            </h2>
            <span className="status-pill">
              <Sparkles size={13} aria-hidden="true" />
              Next Up
            </span>
          </div>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.94rem' }}>
            The routing shell and common workspace layout are wired up. Live room
            discovery, search, pagination, and room detail chat feeds connect here next.
          </p>
          <div className="alert alert-success" style={{ marginTop: '4px' }}>
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <span>
              Day 8 deliverable active: Signup, Login, protected routing, and persistent JWT
              session handling are operational.
            </span>
          </div>
        </article>
      </div>
    </section>
  );
}
