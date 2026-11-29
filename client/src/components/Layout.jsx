import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Hash, LogOut, Menu, User, X, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/rooms', label: 'Rooms Directory', icon: Hash },
  { to: '/profile', label: 'My Profile', icon: User },
];

/**
 * Common authenticated application layout featuring topbar, responsive sidebar,
 * user session badge, and logout action.
 */
export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="btn btn-ghost mobile-only"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            style={{ padding: '8px', minWidth: '44px' }}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <NavLink to="/rooms" className="topbar-brand">
            <span className="topbar-brand-icon" aria-hidden="true">
              <Zap size={18} strokeWidth={2.4} />
            </span>
            <span>Yapster</span>
          </NavLink>

          <nav className="topbar-nav" aria-label="Primary navigation">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="topbar-right">
          <NavLink to="/profile" className="user-chip" aria-label={`Signed in as ${user?.username}`}>
            <img
              src={user?.avatar}
              alt={`${user?.username || 'User'} avatar`}
              className="user-avatar"
            />
            <span className="user-name">@{user?.username}</span>
            <span className="status-dot online" title="Online" aria-hidden="true" />
          </NavLink>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleLogout}
            aria-label="Log out"
          >
            <LogOut size={16} aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </header>

      <div className="app-body">
        <aside
          className={`sidebar${mobileMenuOpen ? ' sidebar-open' : ''}`}
          aria-label="Workspace sidebar"
        >
          <div>
            <p className="sidebar-section-title">Workspace</p>
            <nav className="sidebar-menu">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="sidebar-footer">
            <span className="status-pill" style={{ alignSelf: 'flex-start' }}>
              <span className="status-dot online" aria-hidden="true" />
              JWT Session Active
            </span>
            <p>
              Signed in as <strong style={{ color: 'var(--color-text)' }}>@{user?.username}</strong>
            </p>
          </div>
        </aside>

        <main className="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
