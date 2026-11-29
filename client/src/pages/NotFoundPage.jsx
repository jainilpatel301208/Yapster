import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <main className="auth-page">
      <section className="auth-container" style={{ textAlign: 'center' }}>
        <div className="auth-card">
          <p className="mono" style={{ color: 'var(--color-primary)', fontWeight: 700 }}>
            404
          </p>
          <h1 style={{ fontSize: '1.5rem' }}>Room or page not found</h1>
          <p className="field-hint">
            The route you visited does not exist in Yapster yet.
          </p>
          <Link to="/rooms" className="btn btn-primary btn-full">
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back to Workspace</span>
          </Link>
        </div>
      </section>
    </main>
  );
}
