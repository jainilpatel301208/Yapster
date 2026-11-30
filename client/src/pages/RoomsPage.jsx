import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Globe,
  Hash,
  Lock,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { healthApi, roomsApi } from '../services/api';
import { getMemberCount } from '../utils/format';

const PAGE_LIMIT = 6;

const PRIVACY_FILTERS = [
  { value: 'all', label: 'All Rooms' },
  { value: 'false', label: 'Public' },
  { value: 'true', label: 'Squad Only' },
];

export default function RoomsPage() {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [privacyFilter, setPrivacyFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [rooms, setRooms] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    totalRooms: 0,
    totalPages: 1,
    hasMore: false,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [healthStatus, setHealthStatus] = useState('Checking…');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    healthApi
      .check()
      .then((data) => {
        if (active) {
          setHealthStatus(data?.status === 'OK' ? 'API Connected' : 'API Online');
        }
      })
      .catch(() => {
        if (active) setHealthStatus('API Offline');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError('');

    roomsApi
      .list({
        search: debouncedSearch,
        isPrivate: privacyFilter === 'all' ? undefined : privacyFilter,
        page,
        limit: PAGE_LIMIT,
      })
      .then((data) => {
        if (!active) return;
        setRooms(Array.isArray(data?.rooms) ? data.rooms : []);
        setPagination(
          data?.pagination || {
            page,
            limit: PAGE_LIMIT,
            totalRooms: 0,
            totalPages: 1,
            hasMore: false,
          }
        );
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Unable to load Yap rooms.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, privacyFilter, page, refreshTick]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setDebouncedSearch(searchInput.trim());
    setPage(1);
  };

  const handleFilterChange = (nextFilter) => {
    setPrivacyFilter(nextFilter);
    setPage(1);
  };

  const handleClearFilters = useCallback(() => {
    setSearchInput('');
    setDebouncedSearch('');
    setPrivacyFilter('all');
    setPage(1);
  }, []);

  const hasActiveFilters = Boolean(debouncedSearch || privacyFilter !== 'all');

  return (
    <section className="page-stack" aria-labelledby="rooms-heading">
      <div className="card">
        <div className="page-header" style={{ marginBottom: 0 }}>
          <div>
            <h1 id="rooms-heading" className="page-title">
              Discover Squad Rooms
            </h1>
            <p className="page-subtitle">
              Browse live topic channels and jump into active squad conversations.
            </p>
          </div>

          <span className="status-pill" aria-live="polite">
            <span
              className={`status-dot ${
                healthStatus === 'API Offline' ? 'offline' : 'online'
              }`}
              aria-hidden="true"
            />
            <span>{healthStatus}</span>
          </span>
        </div>

        <div className="rooms-toolbar">
          <form className="search-form" onSubmit={handleSearchSubmit} role="search">
            <div className="input-wrap">
              <span className="input-icon" aria-hidden="true">
                <Search size={18} />
              </span>
              <label htmlFor="room-search-input" className="sr-only">
                Search rooms
              </label>
              <input
                id="room-search-input"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search rooms by name, topic, or vibe…"
                className="input has-left-icon has-right-action"
              />
              {searchInput ? (
                <button
                  type="button"
                  className="input-action-btn"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedSearch('');
                    setPage(1);
                  }}
                  aria-label="Clear room search"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </form>

          <div className="filter-group" role="group" aria-label="Filter rooms by privacy">
            {PRIVACY_FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => handleFilterChange(filter.value)}
                className={`filter-pill ${
                  privacyFilter === filter.value ? 'filter-pill--active' : ''
                }`}
                aria-pressed={privacyFilter === filter.value}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error ? (
        <div className="card">
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <div className="error-banner-body">
              <span>{error}</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setRefreshTick((n) => n + 1)}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isLoading ? (
        <div className="rooms-grid" aria-busy="true" aria-label="Loading rooms">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="card room-card--skeleton" aria-hidden="true">
              <div className="skeleton-line skeleton-line--short" />
              <div className="skeleton-line skeleton-line--title" />
              <div className="skeleton-line" />
              <div className="skeleton-line skeleton-line--medium" />
            </div>
          ))}
        </div>
      ) : !error && rooms.length === 0 ? (
        <div className="card empty-state">
          <Hash size={32} style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
          <h2 className="empty-state-title">
            {hasActiveFilters ? 'No matching rooms found' : 'No Yap rooms yet'}
          </h2>
          <p className="empty-state-copy">
            {hasActiveFilters
              ? 'Try another search keyword or reset your privacy filter.'
              : 'Once rooms are created in Yapster, they will appear right here.'}
          </p>
          {hasActiveFilters ? (
            <button type="button" className="btn btn-secondary" onClick={handleClearFilters}>
              Clear filters
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="rooms-meta-bar">
            <span>
              Showing <strong style={{ color: 'var(--color-text)' }}>{rooms.length}</strong> of{' '}
              <strong style={{ color: 'var(--color-text)' }}>{pagination.totalRooms}</strong>{' '}
              {pagination.totalRooms === 1 ? 'room' : 'rooms'}
            </span>
            {debouncedSearch ? (
              <span>
                Filtered by &ldquo;
                <strong style={{ color: 'var(--color-text)' }}>{debouncedSearch}</strong>
                &rdquo;
              </span>
            ) : null}
          </div>

          <div className="rooms-grid">
            {rooms.map((room) => {
              const memberCount = getMemberCount(room);
              const creatorName = room.createdBy?.username || 'squad';

              return (
                <article key={room._id} className="card room-card">
                  <div className="room-card-top">
                    <div className="room-slug mono">
                      <Hash size={15} aria-hidden="true" />
                      <span>{room.name}</span>
                    </div>
                    <span
                      className={`privacy-badge ${
                        room.isPrivate ? 'privacy-badge--private' : 'privacy-badge--public'
                      }`}
                    >
                      {room.isPrivate ? (
                        <>
                          <Lock size={12} aria-hidden="true" />
                          <span>Squad Only</span>
                        </>
                      ) : (
                        <>
                          <Globe size={12} aria-hidden="true" />
                          <span>Public</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="room-card-body">
                    <h2 className="room-card-title">{room.displayName || room.name}</h2>
                    <p className="room-card-description">{room.description}</p>
                    {room.topic ? (
                      <p className="room-card-topic">
                        <span className="room-topic-label">Topic:</span> {room.topic}
                      </p>
                    ) : null}
                  </div>

                  <div className="room-card-footer">
                    <div className="room-meta">
                      <span className="room-meta-item">
                        <Users size={14} aria-hidden="true" />
                        <span>
                          {memberCount} {memberCount === 1 ? 'member' : 'members'}
                        </span>
                      </span>
                      <span aria-hidden="true">•</span>
                      <span className="room-meta-item">by @{creatorName}</span>
                    </div>

                    <Link to={`/rooms/${room._id}`} className="room-open-link">
                      <span>Open Room</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>

          <nav className="pagination-bar" aria-label="Rooms pagination">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={16} aria-hidden="true" />
              <span>Prev</span>
            </button>

            <span className="pagination-status">
              Page <strong style={{ color: 'var(--color-text)' }}>{pagination.page}</strong> of{' '}
              <strong style={{ color: 'var(--color-text)' }}>{pagination.totalPages}</strong>
            </span>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!pagination.hasMore && pagination.page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              <span>Next</span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </nav>
        </>
      )}
    </section>
  );
}
