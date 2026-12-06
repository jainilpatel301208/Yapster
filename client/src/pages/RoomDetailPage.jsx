import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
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
  UserPlus,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import RoomFormModal from '../components/RoomFormModal';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { messagesApi, roomsApi } from '../services/api';
import {
  emitWithAck,
  formatTypingLabel,
  mergeRoomMembersWithPresence,
  messageMatchesSearch,
} from '../services/socket';
import {
  formatMessageTime,
  getMemberCount,
  getUserInitials,
  isRoomCreator,
  notifyRoomsChanged,
} from '../utils/format';
import { validateMessageContent } from '../utils/validation';

const MESSAGE_PAGE_LIMIT = 20;
const TYPING_STOP_DELAY_MS = 2500;

export default function RoomDetailPage() {
  const { id: roomId } = useParams();
  return <RoomDetailView key={roomId} roomId={roomId} />;
}

function RoomDetailView({ roomId }) {
  const { user } = useAuth();
  const { socket, isConnected, connectionStatus, connectionError, reconnect } = useSocket();
  const navigate = useNavigate();

  const feedRef = useRef(null);
  const debouncedSearchRef = useRef('');
  const userIdRef = useRef('');
  const knownMessageIdsRef = useRef(new Set());
  const isTypingRef = useRef(false);
  const typingTimerRef = useRef(null);
  const prevScrollHeightRef = useRef(null);
  const shouldScrollInitialRef = useRef(true);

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

  const [onlineUsers, setOnlineUsers] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [roomSocketError, setRoomSocketError] = useState('');
  const [hasUnreadBelow, setHasUnreadBelow] = useState(false);

  const [messageInput, setMessageInput] = useState('');
  const [messageFieldError, setMessageFieldError] = useState('');
  const [sendError, setSendError] = useState('');
  const [isSending, setIsSending] = useState(false);

  const [statusMessage, setStatusMessage] = useState('');
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const [memberIdentifier, setMemberIdentifier] = useState('');
  const [memberError, setMemberError] = useState('');
  const [memberSuccess, setMemberSuccess] = useState('');
  const [isAddingMember, setIsAddingMember] = useState(false);

  debouncedSearchRef.current = debouncedSearch;
  userIdRef.current = user?._id ? String(user._id) : '';

  const isFeedNearBottom = useCallback(() => {
    const el = feedRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }, []);

  const scrollFeedToBottom = useCallback((behavior = 'auto') => {
    const el = feedRef.current;
    if (!el) return;
    if (typeof el.scrollTo === 'function') {
      el.scrollTo({ top: el.scrollHeight, behavior });
    } else {
      el.scrollTop = el.scrollHeight;
    }
    setHasUnreadBelow(false);
  }, []);

  const stopTyping = useCallback(() => {
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      if (socket && socket.connected) {
        socket.emit('typing:stop', { roomId });
      }
    }
  }, [socket, roomId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = searchInput.trim();
      setDebouncedSearch(next);
      setMsgPage(1);
      shouldScrollInitialRef.current = true;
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
        if (msgPage === 1 && !debouncedSearch) {
          knownMessageIdsRef.current = new Set(incoming.map((m) => m._id));
        } else {
          incoming.forEach((m) => knownMessageIdsRef.current.add(m._id));
        }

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

        requestAnimationFrame(() => {
          if (msgPage === 1 && shouldScrollInitialRef.current && !debouncedSearch) {
            shouldScrollInitialRef.current = false;
            scrollFeedToBottom('auto');
          } else if (msgPage > 1 && prevScrollHeightRef.current !== null && feedRef.current) {
            const diff = feedRef.current.scrollHeight - prevScrollHeightRef.current;
            feedRef.current.scrollTop = Math.max(0, diff);
            prevScrollHeightRef.current = null;
          }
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
  }, [roomId, debouncedSearch, msgPage, refreshTick, scrollFeedToBottom]);

  // Clear ephemeral typing state when socket disconnects
  useEffect(() => {
    if (!isConnected) {
      setTypingUsers([]);
      isTypingRef.current = false;
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
    }
  }, [isConnected]);

  // Real-time Socket.io room subscription (join, messages, presence, typing, leave)
  useEffect(() => {
    if (!socket) {
      setOnlineUsers([]);
      setTypingUsers([]);
      return undefined;
    }

    let active = true;

    const joinCurrentRoom = async () => {
      if (!socket.connected) return;
      try {
        const res = await emitWithAck(socket, 'room:join', { roomId });
        if (!active) return;
        setRoomSocketError('');
        setOnlineUsers(Array.isArray(res.onlineUsers) ? res.onlineUsers : []);
        setTypingUsers(Array.isArray(res.typingUsers) ? res.typingUsers : []);
      } catch (err) {
        if (!active) return;
        setRoomSocketError(err.message || 'Unable to join real-time room channel.');
      }
    };

    const handleMessageNew = (payload) => {
      if (!payload || String(payload.roomId) !== String(roomId) || !payload.message) {
        return;
      }

      const incoming = payload.message;
      const matchesFilter = messageMatchesSearch(incoming, debouncedSearchRef.current);
      const senderId = incoming.senderId?._id || incoming.senderId;
      const isSelfMsg = Boolean(
        userIdRef.current && senderId && String(senderId) === userIdRef.current
      );
      const shouldAutoScroll = isSelfMsg || isFeedNearBottom();

      const isNewMessage = !knownMessageIdsRef.current.has(incoming._id);
      if (isNewMessage) {
        knownMessageIdsRef.current.add(incoming._id);
        setMsgPagination((prev) => ({
          ...prev,
          totalMessages: (prev.totalMessages || 0) + 1,
        }));
      }

      if (matchesFilter) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === incoming._id)) return prev;
          return [...prev, incoming];
        });

        if (shouldAutoScroll) {
          requestAnimationFrame(() => scrollFeedToBottom('smooth'));
        } else if (!isSelfMsg) {
          setHasUnreadBelow(true);
        }
      }
    };

    const handleRoomPresence = (payload) => {
      if (!payload || String(payload.roomId) !== String(roomId)) return;
      setOnlineUsers(Array.isArray(payload.onlineUsers) ? payload.onlineUsers : []);
    };

    const handleTypingUpdate = (payload) => {
      if (!payload || String(payload.roomId) !== String(roomId)) return;
      setTypingUsers(Array.isArray(payload.typingUsers) ? payload.typingUsers : []);
    };

    socket.on('connect', joinCurrentRoom);
    socket.on('message:new', handleMessageNew);
    socket.on('room:presence', handleRoomPresence);
    socket.on('typing:update', handleTypingUpdate);

    if (socket.connected) {
      joinCurrentRoom();
    }

    return () => {
      active = false;
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
      if (isTypingRef.current && socket.connected) {
        socket.emit('typing:stop', { roomId });
      }
      isTypingRef.current = false;

      if (socket.connected) {
        socket.emit('room:leave', { roomId });
      }

      socket.off('connect', joinCurrentRoom);
      socket.off('message:new', handleMessageNew);
      socket.off('room:presence', handleRoomPresence);
      socket.off('typing:update', handleTypingUpdate);
    };
  }, [socket, roomId, isFeedNearBottom, scrollFeedToBottom]);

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

  const handleAddMember = async (e) => {
    e.preventDefault();
    const cleaned = memberIdentifier.trim().replace(/^@+/, '');
    if (!cleaned) {
      setMemberError('Enter a username or email to add.');
      setMemberSuccess('');
      return;
    }

    setMemberError('');
    setMemberSuccess('');
    setIsAddingMember(true);
    try {
      const res = await roomsApi.addMember(roomId, { identifier: cleaned });
      if (res?.room) {
        setRoom(res.room);
      }
      setMemberIdentifier('');
      setMemberSuccess(res?.message || 'Member added to squad.');
      notifyRoomsChanged();
    } catch (err) {
      setMemberError(err.message || 'Could not add member.');
    } finally {
      setIsAddingMember(false);
    }
  };

  const appendCreatedMessage = useCallback(
    (created) => {
      if (!created?._id) return;
      const isNew = !knownMessageIdsRef.current.has(created._id);
      if (isNew) {
        knownMessageIdsRef.current.add(created._id);
        setMsgPagination((prev) => ({
          ...prev,
          totalMessages: (prev.totalMessages || 0) + 1,
        }));
      }

      if (messageMatchesSearch(created, debouncedSearchRef.current)) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === created._id)) return prev;
          return [...prev, created];
        });
        requestAnimationFrame(() => scrollFeedToBottom('smooth'));
      }
    },
    [scrollFeedToBottom]
  );

  const submitMessage = async () => {
    setSendError('');
    const validationError = validateMessageContent(messageInput);
    setMessageFieldError(validationError);
    if (validationError) {
      return;
    }

    const trimmed = messageInput.trim();
    stopTyping();
    setIsSending(true);

    try {
      let created = null;

      if (socket && socket.connected) {
        try {
          const ack = await emitWithAck(socket, 'message:send', {
            roomId,
            content: trimmed,
          });
          created = ack?.data || null;
        } catch (socketErr) {
          // Propagate explicit 4xx validation/auth errors; fall back to REST on transport failure
          if (socketErr.statusCode && socketErr.statusCode >= 400 && socketErr.statusCode < 500) {
            throw socketErr;
          }
          const res = await messagesApi.send(roomId, { content: trimmed });
          created = res?.data || null;
        }
      } else {
        const res = await messagesApi.send(roomId, { content: trimmed });
        created = res?.data || null;
      }

      if (created) {
        appendCreatedMessage(created);
      }

      setMessageInput('');
      setMessageFieldError('');
    } catch (err) {
      setSendError(err.message || 'Unable to send message. Please try again.');
    } finally {
      setIsSending(false);
    }
  };

  const handleComposerChange = (e) => {
    const nextValue = e.target.value;
    setMessageInput(nextValue);
    if (messageFieldError) setMessageFieldError('');

    if (!socket || !socket.connected) return;

    if (nextValue.trim().length > 0) {
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        socket.emit('typing:start', { roomId });
      }
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }
      typingTimerRef.current = setTimeout(() => {
        stopTyping();
      }, TYPING_STOP_DELAY_MS);
    } else {
      stopTyping();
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

  const handleFeedScroll = () => {
    if (hasUnreadBelow && isFeedNearBottom()) {
      setHasUnreadBelow(false);
    }
  };

  const handleLoadOlder = () => {
    prevScrollHeightRef.current = feedRef.current?.scrollHeight || null;
    setMsgPage((p) => p + 1);
  };

  const mergedMembers = useMemo(
    () => mergeRoomMembersWithPresence(room?.members, onlineUsers, typingUsers),
    [room?.members, onlineUsers, typingUsers]
  );

  const onlineCount = useMemo(
    () => mergedMembers.filter((m) => m.isOnline).length,
    [mergedMembers]
  );

  const typingLabel = useMemo(
    () => formatTypingLabel(typingUsers, user?._id),
    [typingUsers, user?._id]
  );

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

  const memberCount = Math.max(getMemberCount(room), mergedMembers.length);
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

              {connectionStatus === 'connected' ? (
                <span className="live-badge live-badge--online" title="WebSocket connected">
                  <span className="status-dot online" aria-hidden="true" />
                  <span>Live</span>
                </span>
              ) : connectionStatus === 'connecting' || connectionStatus === 'reconnecting' ? (
                <span className="live-badge live-badge--reconnecting">
                  <Loader2 size={12} className="spin" aria-hidden="true" />
                  <span>{connectionStatus === 'connecting' ? 'Connecting…' : 'Reconnecting…'}</span>
                </span>
              ) : (
                <button
                  type="button"
                  className="live-badge live-badge--offline"
                  onClick={reconnect}
                  title={connectionError || 'Real-time socket offline. Click to retry.'}
                >
                  <WifiOff size={12} aria-hidden="true" />
                  <span>Offline • Retry</span>
                </button>
              )}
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
                    shouldScrollInitialRef.current = true;
                  }}
                  aria-label="Clear message search"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          {roomSocketError ? (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
              <div className="error-banner-body">
                <span>{roomSocketError}</span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={reconnect}>
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>Reconnect</span>
                </button>
              </div>
            </div>
          ) : null}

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

          <div
            ref={feedRef}
            className="chat-feed"
            aria-live="polite"
            onScroll={handleFeedScroll}
          >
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
                      onClick={handleLoadOlder}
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

          {hasUnreadBelow ? (
            <div className="unread-jump-row">
              <button
                type="button"
                className="unread-jump-btn"
                onClick={() => scrollFeedToBottom('smooth')}
              >
                <ArrowDown size={14} aria-hidden="true" />
                <span>New messages below</span>
              </button>
            </div>
          ) : null}

          <div className="typing-indicator-slot" aria-live="polite">
            {typingLabel ? (
              <div className="typing-indicator">
                <span className="typing-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <span>{typingLabel}</span>
              </div>
            ) : null}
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
                onChange={handleComposerChange}
                onKeyDown={handleComposerKeyDown}
                onBlur={stopTyping}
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
            <div className="members-header-badges">
              {isConnected ? (
                <span className="live-badge live-badge--online" title="Online right now">
                  <span className="status-dot online" aria-hidden="true" />
                  <span>{onlineCount} online</span>
                </span>
              ) : null}
              <span className="count-chip">{mergedMembers.length}</span>
            </div>
          </div>

          {canManage ? (
            <form className="add-member-form" onSubmit={handleAddMember} noValidate>
              <label htmlFor="add-member-input" className="field-label">
                {room.isPrivate ? 'Add Squad Member' : 'Add Member'}
              </label>
              <div className="add-member-row">
                <input
                  id="add-member-input"
                  type="text"
                  value={memberIdentifier}
                  onChange={(e) => {
                    setMemberIdentifier(e.target.value);
                    if (memberError) setMemberError('');
                    if (memberSuccess) setMemberSuccess('');
                  }}
                  placeholder="@username or email"
                  className={`input input-sm${memberError ? ' input-error' : ''}`}
                  disabled={isAddingMember}
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={isAddingMember}
                >
                  {isAddingMember ? (
                    <Loader2 size={14} className="spin" aria-hidden="true" />
                  ) : (
                    <UserPlus size={14} aria-hidden="true" />
                  )}
                  <span>{isAddingMember ? 'Adding…' : 'Add'}</span>
                </button>
              </div>
              {memberError ? (
                <span className="field-error" role="alert">
                  {memberError}
                </span>
              ) : null}
              {memberSuccess ? (
                <span className="field-success" role="status">
                  {memberSuccess}
                </span>
              ) : null}
            </form>
          ) : null}

          {mergedMembers.length === 0 ? (
            <p className="field-hint">No members listed yet.</p>
          ) : (
            <ul className="members-list">
              {mergedMembers.map((member) => {
                const isCreator =
                  room.createdBy?._id &&
                  String(member._id) === String(room.createdBy._id);
                const status = member.liveStatus || 'offline';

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
                      <div className="member-name-group">
                        <span className="member-name">@{member.username}</span>
                        {member.isTyping ? (
                          <span className="member-typing-tag">yapping…</span>
                        ) : null}
                      </div>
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
