import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Hash, Lock, LogOut, Menu, User, Wifi, WifiOff, X, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { roomsApi } from '../services/api';

const NAV_ITEMS = [
  { to: '/rooms', label: 'Rooms Directory', icon: Hash, end: true },
  { to: '/profile', label: 'My Profile', icon: User, end: true },
];

/**
 * Common authenticated application layout featuring topbar, responsive sidebar
 * with quick room channels, user session badge, and logout action.
 */
export default function Layout() {
  const { user, logout } = useAuth();
  const { connectionStatus, reconnect } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarRooms, setSidebarRooms] = useState([]);
  const [isLoadingChannels, setIsLoadingChannels] = useState(true);
  const [channelsTick, setChannelsTick] = useState(0);

  useEffect(() => {
    const handleRoomsChanged = () => setChannelsTick((n) => n + 1);
    window.addEventListener('yapster:rooms-changed', handleRoomsChanged);
    return () => window.removeEventListener('yapster:rooms-changed', handleRoomsChanged);
  }, []);

  useEffect(() => {
    let active = true;
    setIsLoadingChannels(true);

    roomsApi
      .list({ limit: 8 })
      .then((data) => {
        if (active) {
          setSidebarRooms(Array.isArray(data?.rooms) ? data.rooms : []);
        }
      })
      .catch(() => {
        if (active) setSidebarRooms([]);
      })
      .finally(() => {
        if (active) setIsLoadingChannels(false);
      });

    return () => {
      active = false;
    };
  }, [location.pathname, channelsTick]);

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
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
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
              {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>

          <div>
            <p className="sidebar-section-title">Active Channels</p>
            <nav className="sidebar-menu" aria-label="Active room channels">
              {isLoadingChannels ? (
                <span className="sidebar-empty">Loading channels…</span>
              ) : sidebarRooms.length === 0 ? (
                <span className="sidebar-empty">No rooms available</span>
              ) : (
                sidebarRooms.map((room) => (
                  <NavLink
                    key={room._id}
                    to={`/rooms/${room._id}`}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `nav-link nav-link--channel${isActive ? ' active' : ''}`
                    }
                  >
                    {room.isPrivate ? (
                      <Lock size={15} aria-hidden="true" />
                    ) : (
                      <Hash size={15} aria-hidden="true" />
                    )}
                    <span className="sidebar-channel-name">{room.name}</span>
                  </NavLink>
                ))
              )}
            </nav>
          </div>

          <div className="sidebar-footer">
            <div className="sidebar-socket-row">
              <span className="status-pill" style={{ alignSelf: 'flex-start' }}>
                <span
                  className={`status-dot ${
                    connectionStatus === 'connected'
                      ? 'online'
                      : connectionStatus === 'connecting' || connectionStatus === 'reconnecting'
                        ? 'yapping'
                        : 'offline'
                  }`}
                  aria-hidden="true"
                />
                {connectionStatus === 'connected' ? (
                  <>
                    <Wifi size={12} aria-hidden="true" />
                    <span>Real-Time Live</span>
                  </>
                ) : connectionStatus === 'connecting' || connectionStatus === 'reconnecting' ? (
                  <span>
                    {connectionStatus === 'connecting' ? 'Connecting…' : 'Reconnecting…'}
                  </span>
                ) : (
                  <>
                    <WifiOff size={12} aria-hidden="true" />
                    <span>Socket Offline</span>
                  </>
                )}
              </span>

              {connectionStatus === 'error' ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={reconnect}
                >
                  Retry
                </button>
              ) : null}
            </div>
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
