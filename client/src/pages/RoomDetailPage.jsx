import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Globe,
  Hash,
  Loader2,
  Lock,
  MessageSquare,
  Pencil,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import RoomFormModal from '../components/RoomFormModal';
import { useAuth } from '../context/AuthContext';
import { messagesApi, roomsApi } from '../services/api';
import {
  formatMessageTime,
  getMemberCount,
  getUserInitials,
  isRoomCreator,
  notifyRoomsChanged,
} from '../utils/format';
import { validateMessageContent } from '../utils/validation';

const MESSAGE_PAGE_LIMIT = 20;

export default function RoomDetailPage() {
  const { id: roomId } = useParams();
  return <RoomDetailView key={roomId} roomId={roomId} />;
}

function RoomDetailView({ roomId }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const feedRef = useRef(null);

  const [room, setRoom] = useState(null);
  const [isLoadingRoom, setIsLoadingRoom] = useState(true);
  const [roomError, setRoomError] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [messages, setMessages] = useState([]);
  const [msgPage, setMsgPage] = useState(1);
  const [msgPagination, setMsgPagination] = useState({
    page: 1,
    limit: MESSAGE_PAGE_LIMIT,
    totalMessages: 0,
    totalPages: 1,
    hasMore: false,
  });
  const [isLoadingMessages, setIsLoadingMessages] = useState(true);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [messagesError, setMessagesError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  const [messageInput, setMessageInput] = useState('');
  const [messageFieldError, setMessageFieldError] = useState('');
  const [sendError, setSendError] = useState('');
  const [isSending, setIsSending] = useState(false);

  const [statusMessage, setStatusMessage] = useState('');
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setMsgPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    setIsLoadingRoom(true);
    setRoomError('');

    roomsApi
      .getById(roomId)
      .then((data) => {
        if (!active) return;
        setRoom(data?.room || null);
      })
      .catch((err) => {
        if (!active) return;
        setRoom(null);
        setRoomError(err.message || 'Unable to load room details.');
      })
      .finally(() => {
        if (active) setIsLoadingRoom(false);
      });

    return () => {
      active = false;
    };
  }, [roomId, refreshTick]);

  useEffect(() => {
    let active = true;
    if (msgPage === 1) {
      setIsLoadingMessages(true);
    } else {
      setIsLoadingOlder(true);
    }
    setMessagesError('');

    messagesApi
      .list(roomId, {
        search: debouncedSearch,
        page: msgPage,
        limit: MESSAGE_PAGE_LIMIT,
      })
      .then((data) => {
        if (!active) return;
        const incoming = Array.isArray(data?.messages) ? data.messages : [];
        setMsgPagination(
          data?.pagination || {
            page: msgPage,
            limit: MESSAGE_PAGE_LIMIT,
            totalMessages: incoming.length,
            totalPages: 1,
            hasMore: false,
          }
        );

        setMessages((prev) => {
          if (msgPage === 1) return incoming;
          const seen = new Set(prev.map((m) => m._id));
          const olderUnique = incoming.filter((m) => !seen.has(m._id));
          return [...olderUnique, ...prev];
        });
      })
      .catch((err) => {
        if (!active) return;
        setMessagesError(err.message || 'Unable to load room messages.');
      })
      .finally(() => {
        if (active) {
          setIsLoadingMessages(false);
          setIsLoadingOlder(false);
        }
      });

    return () => {
      active = false;
    };
  }, [roomId, debouncedSearch, msgPage, refreshTick]);

  const handleUpdateRoom = async (payload) => {
    const res = await roomsApi.update(roomId, payload);
    const updated = res?.room;
    if (updated) {
      setRoom((prev) => ({
        ...prev,
        displayName: updated.displayName,
        description: updated.description,
        topic: updated.topic,
        isPrivate: updated.isPrivate,
        updatedAt: updated.updatedAt,
      }));
    }
    setIsEditOpen(false);
    setStatusMessage(res?.message || 'Room settings updated.');
    notifyRoomsChanged();
  };

  const handleDeleteRoom = async () => {
    const res = await roomsApi.remove(roomId);
    setIsDeleteOpen(false);
    notifyRoomsChanged();
    navigate('/rooms', {
      replace: true,
      state: {
        flashMessage: res?.message || `Room '#${room?.name}' deleted.`,
      },
    });
  };

  const submitMessage = async () => {
    setSendError('');
    const validationError = validateMessageContent(messageInput);
    setMessageFieldError(validationError);
    if (validationError) {
      return;
    }

    setIsSending(true);
    try {
      const res = await messagesApi.send(roomId, {
        content: messageInput.trim(),
      });
      const created = res?.data;
      if (created) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === created._id)) return prev;
          return [...prev, created];
        });
        setMsgPagination((prev) => ({
          ...prev,
          totalMessages: (prev.totalMessages || 0) + 1,
        }));
      }
      setMessageInput('');
      setMessageFieldError('');
      requestAnimationFrame(() => {
        if (feedRef.current) {
          feedRef.current.scrollTop = feedRef.current.scrollHeight;
        }
      });
    } catch (err) {
      setSendError(err.message || 'Unable to send message. Please try again.');
    } finally {
      setIsSending(false);
    }
  };

  const handleComposerSubmit = (e) => {
    e.preventDefault();
    submitMessage();
  };

  const handleComposerKeyDown = (e) => {
    if (e.nativeEvent?.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isSending) {
        submitMessage();
      }
    }
  };

  if (isLoadingRoom) {
    return (
      <section className="card detail-loading" aria-busy="true">
        <Loader2 size={24} className="spin" style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
        <span>Loading room details…</span>
      </section>
    );
  }

  if (roomError || !room) {
    return (
      <section className="card page-stack">
        <Link to="/rooms" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to Discover Rooms</span>
        </Link>

        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <div className="error-banner-body">
            <span>{roomError || 'Room not found.'}</span>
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
      </section>
    );
  }

  const members = Array.isArray(room.members) ? room.members : [];
  const memberCount = getMemberCount(room);
  const canManage = isRoomCreator(room, user);

  return (
    <section className="page-stack" aria-labelledby="room-detail-heading">
      {statusMessage ? (
        <div className="alert alert-success" role="status">
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <div className="error-banner-body">
            <span>{statusMessage}</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setStatusMessage('')}
              aria-label="Dismiss notification"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      <div className="card room-detail-header">
        <div className="room-detail-nav">
          <Link to="/rooms" className="back-link">
            <ArrowLeft size={16} aria-hidden="true" />
            <span>All Rooms</span>
          </Link>

          <div className="room-detail-badges">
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

            <span className="status-pill">
              <Users size={13} aria-hidden="true" />
              <span>
                {memberCount} {memberCount === 1 ? 'member' : 'members'}
              </span>
            </span>

            {canManage ? (
              <div className="detail-manage-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setIsEditOpen(true)}
                >
                  <Pencil size={14} aria-hidden="true" />
                  <span>Edit Room</span>
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => setIsDeleteOpen(true)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <div className="room-detail-title-row">
          <div>
            <div className="room-slug mono">
              <Hash size={16} aria-hidden="true" />
              <span>{room.name}</span>
            </div>
            <h1 id="room-detail-heading" className="page-title" style={{ marginTop: '4px' }}>
              {room.displayName || room.name}
            </h1>
            <p className="page-subtitle">{room.description}</p>
          </div>

          {room.topic ? (
            <div className="room-topic-pill">
              <span className="room-topic-label">Active Topic</span>
              <strong>{room.topic}</strong>
            </div>
          ) : null}
        </div>
      </div>

      <div className="room-detail-grid">
        <div className="card chat-panel">
          <div className="chat-panel-toolbar">
            <div className="chat-panel-heading">
              <MessageSquare size={18} style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
              <h2>Messages</h2>
              <span className="count-chip">{msgPagination.totalMessages}</span>
            </div>

            <div className="input-wrap chat-search-wrapper">
              <span className="input-icon" aria-hidden="true">
                <Search size={16} />
              </span>
              <label htmlFor="message-search-input" className="sr-only">
                Search messages in this room
              </label>
              <input
                id="message-search-input"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={`Search in #${room.name}…`}
                className="input input--compact has-left-icon has-right-action"
              />
              {searchInput ? (
                <button
                  type="button"
                  className="input-action-btn"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedSearch('');
                    setMsgPage(1);
                  }}
                  aria-label="Clear message search"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          {messagesError ? (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
              <div className="error-banner-body">
                <span>{messagesError}</span>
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
          ) : null}

          <div ref={feedRef} className="chat-feed" aria-live="polite">
            {isLoadingMessages ? (
              <div className="chat-loading" aria-busy="true">
                <Loader2 size={20} className="spin" style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
                <span>Loading messages…</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="empty-state empty-state--compact">
                <MessageSquare size={28} style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
                <h3 className="empty-state-title">
                  {debouncedSearch ? 'No matching messages' : 'No messages yet'}
                </h3>
                <p className="empty-state-copy">
                  {debouncedSearch
                    ? `Nothing matched "${debouncedSearch}" in #${room.name}.`
                    : `Be the first to yap in #${room.name} using the composer below.`}
                </p>
              </div>
            ) : (
              <>
                {msgPagination.hasMore ? (
                  <div className="load-older-row">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={isLoadingOlder}
                      onClick={() => setMsgPage((p) => p + 1)}
                    >
                      {isLoadingOlder ? (
                        <>
                          <Loader2 size={14} className="spin" aria-hidden="true" />
                          <span>Loading older…</span>
                        </>
                      ) : (
                        <span>Load older messages</span>
                      )}
                    </button>
                  </div>
                ) : null}

                <ul className="message-list">
                  {messages.map((msg) => {
                    const sender = msg.senderId || {};
                    const senderName = sender.username || 'unknown';
                    const isSelf = Boolean(
                      user?._id && sender._id && String(sender._id) === String(user._id)
                    );
                    const isSystem = msg.messageType && msg.messageType !== 'text';

                    return (
                      <li
                        key={msg._id}
                        className={`message-item ${isSelf ? 'message-item--self' : ''} ${
                          isSystem ? 'message-item--system' : ''
                        }`}
                      >
                        <div className="message-avatar" aria-hidden="true">
                          {sender.avatar ? (
                            <img src={sender.avatar} alt="" className="message-avatar-img" />
                          ) : (
                            <span>{getUserInitials(senderName)}</span>
                          )}
                        </div>

                        <div className="message-body">
                          <div className="message-header">
                            <span className="message-author">
                              @{senderName}
                              {isSelf ? ' (You)' : ''}
                            </span>
                            <time className="message-time" dateTime={msg.createdAt}>
                              {formatMessageTime(msg.createdAt)}
                            </time>
                            {msg.isEdited ? <span className="message-edited">(edited)</span> : null}
                          </div>
                          <p className="message-content">{msg.content}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>

          <form className="chat-composer" onSubmit={handleComposerSubmit} noValidate>
            {sendError ? (
              <div className="alert alert-error" role="alert">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                <span>{sendError}</span>
              </div>
            ) : null}

            <div className="chat-composer-row">
              <label htmlFor="message-composer-input" className="sr-only">
                Write a message to #{room.name}
              </label>
              <textarea
                id="message-composer-input"
                rows={2}
                value={messageInput}
                onChange={(e) => {
                  setMessageInput(e.target.value);
                  if (messageFieldError) setMessageFieldError('');
                }}
                onKeyDown={handleComposerKeyDown}
                placeholder={`Type your message in #${room.name}…`}
                className={`input textarea chat-composer-input${
                  messageFieldError ? ' input-error' : ''
                }`}
                maxLength={2000}
                disabled={isSending}
                aria-invalid={Boolean(messageFieldError)}
                aria-describedby={messageFieldError ? 'composer-error' : 'composer-hint'}
              />

              <button
                type="submit"
                className="btn btn-primary chat-send-btn"
                disabled={isSending}
              >
                {isSending ? (
                  <>
                    <Loader2 size={16} className="spin" aria-hidden="true" />
                    <span>Sending…</span>
                  </>
                ) : (
                  <>
                    <Send size={16} aria-hidden="true" />
                    <span>Send</span>
                  </>
                )}
              </button>
            </div>

            <div className="field-meta-row">
              {messageFieldError ? (
                <span id="composer-error" className="field-error">
                  {messageFieldError}
                </span>
              ) : (
                <span id="composer-hint" className="field-hint">
                  Enter to send • Shift+Enter for new line
                </span>
              )}
              <span className="field-hint">{messageInput.trim().length}/2000</span>
            </div>
          </form>
        </div>

        <aside className="card members-panel" aria-label="Squad members">
          <div className="members-panel-header">
            <h2 className="members-panel-title">Squad Members</h2>
            <span className="count-chip">{members.length}</span>
          </div>

          {members.length === 0 ? (
            <p className="field-hint">No members listed yet.</p>
          ) : (
            <ul className="members-list">
              {members.map((member) => {
                const isCreator =
                  room.createdBy?._id &&
                  String(member._id) === String(room.createdBy._id);
                const status = member.status || 'offline';

                return (
                  <li key={member._id} className="member-row">
                    <div className="member-identity">
                      <div className="message-avatar message-avatar--sm" aria-hidden="true">
                        {member.avatar ? (
                          <img src={member.avatar} alt="" className="message-avatar-img" />
                        ) : (
                          <span>{getUserInitials(member.username)}</span>
                        )}
                      </div>
                      <span className="member-name">@{member.username}</span>
                    </div>

                    <div className="member-meta">
                      {isCreator ? <span className="creator-badge">Creator</span> : null}
                      <span
                        className={`status-dot ${
                          status === 'online'
                            ? 'online'
                            : status === 'yapping'
                              ? 'yapping'
                              : ''
                        }`}
                        title={`Status: ${status}`}
                        aria-label={`Status: ${status}`}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>

      <RoomFormModal
        isOpen={isEditOpen}
        mode="edit"
        initialRoom={room}
        onClose={() => setIsEditOpen(false)}
        onSubmit={handleUpdateRoom}
      />

      <ConfirmDeleteModal
        isOpen={isDeleteOpen}
        room={room}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleDeleteRoom}
      />
    </section>
  );
}
