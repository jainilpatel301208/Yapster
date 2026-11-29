import { useState } from 'react';
import { Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState('');

  const handleRefresh = async () => {
    setRefreshing(true);
    setFeedback('');
    const updated = await refreshUser();
    setRefreshing(false);
    setFeedback(
      updated
        ? 'Profile synced with /api/auth/me.'
        : 'Could not refresh profile from server.'
    );
  };

  return (
    <section aria-labelledby="profile-heading">
      <div className="page-header">
        <div>
          <h1 id="profile-heading" className="page-title">
            Account Profile
          </h1>
          <p className="page-subtitle">
            Live user details returned from your protected <span className="mono">/api/auth/me</span>{' '}
            endpoint.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleRefresh}
          disabled={refreshing}
        >
          {refreshing ? (
            <Loader2 size={16} className="spin" aria-hidden="true" />
          ) : (
            <RefreshCw size={16} aria-hidden="true" />
          )}
          <span>Sync Session</span>
        </button>
      </div>

      {feedback && (
        <div className="alert alert-success" role="status" style={{ marginBottom: '18px' }}>
          <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      <article className="card">
        <div className="profile-hero">
          <img
            src={user?.avatar}
            alt={`${user?.username || 'User'} avatar`}
            className="profile-avatar-lg"
          />
          <div>
            <h2 style={{ fontSize: '1.25rem' }}>@{user?.username}</h2>
            <p className="field-hint" style={{ marginTop: '4px' }}>
              {user?.bio || 'Ready to yap on Yapster!'}
            </p>
          </div>
        </div>

        <div className="kv-list" style={{ marginTop: '8px' }}>
          <div className="kv-row">
            <span className="kv-label">User ID</span>
            <span className="kv-value mono">{user?._id}</span>
          </div>
          <div className="kv-row">
            <span className="kv-label">Username</span>
            <span className="kv-value">@{user?.username}</span>
          </div>
          <div className="kv-row">
            <span className="kv-label">Email</span>
            <span className="kv-value">{user?.email}</span>
          </div>
          <div className="kv-row">
            <span className="kv-label">Joined</span>
            <span className="kv-value">
              {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}
            </span>
          </div>
        </div>
      </article>
    </section>
  );
}
