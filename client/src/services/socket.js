import { io } from 'socket.io-client';

/**
 * Resolves the Socket.io server URL from VITE_API_URL or defaults to same-origin (Vite proxy).
 */
export function getSocketServerUrl(envUrl) {
  const raw =
    envUrl !== undefined
      ? envUrl
      : typeof import.meta !== 'undefined' && import.meta.env
        ? import.meta.env.VITE_API_URL
        : '';
  const cleaned = typeof raw === 'string' ? raw.trim().replace(/\/$/, '') : '';
  return cleaned || undefined;
}

/**
 * Creates an authenticated Socket.io client instance configured for Yapster real-time chat.
 */
export function createChatSocket(token, options = {}) {
  const url = getSocketServerUrl(options.url);
  const factory = options.ioFactory || io;

  return factory(url, {
    auth: { token },
    autoConnect: options.autoConnect !== false,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    transports: ['websocket', 'polling'],
  });
}

/**
 * Emits a Socket.io event with an acknowledgement callback and timeout safeguard.
 */
export function emitWithAck(socket, eventName, payload = {}, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    if (!socket || !socket.connected) {
      reject(new Error('Real-time connection is currently offline.'));
      return;
    }

    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(`Socket request "${eventName}" timed out.`));
    }, timeoutMs);

    socket.emit(eventName, payload, (response) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      if (response && response.ok === false) {
        const err = new Error(response.message || `Socket action "${eventName}" failed.`);
        err.statusCode = response.statusCode;
        reject(err);
        return;
      }

      resolve(response || { ok: true });
    });
  });
}

/**
 * Formats active peer typers into a readable Yapster status string.
 */
export function formatTypingLabel(typingUsers = [], currentUserId = '') {
  if (!Array.isArray(typingUsers) || typingUsers.length === 0) {
    return '';
  }

  const peers = typingUsers.filter(
    (entry) => entry && entry.username && String(entry._id) !== String(currentUserId)
  );

  if (peers.length === 0) return '';
  if (peers.length === 1) {
    return `@${peers[0].username} is yapping…`;
  }
  if (peers.length === 2) {
    return `@${peers[0].username} and @${peers[1].username} are yapping…`;
  }

  const remaining = peers.length - 2;
  return `@${peers[0].username}, @${peers[1].username}, and ${remaining} ${
    remaining === 1 ? 'other' : 'others'
  } are yapping…`;
}

/**
 * Merges static room members with live Socket.io presence and typing state.
 * Online users are ordered first (preserving creator badge/info) and newly joined
 * public-room visitors appear live without requiring a full page reload.
 */
export function mergeRoomMembersWithPresence(
  roomMembers = [],
  onlineUsers = [],
  typingUsers = []
) {
  const onlineMap = new Map();
  if (Array.isArray(onlineUsers)) {
    for (const user of onlineUsers) {
      if (user && user._id) {
        onlineMap.set(String(user._id), user);
      }
    }
  }

  const typingSet = new Set();
  if (Array.isArray(typingUsers)) {
    for (const user of typingUsers) {
      if (user && user._id) {
        typingSet.add(String(user._id));
      }
    }
  }

  const mergedById = new Map();

  if (Array.isArray(roomMembers)) {
    for (const member of roomMembers) {
      if (!member || !member._id) continue;
      const id = String(member._id);
      const isOnline = onlineMap.has(id);
      const isTyping = typingSet.has(id);
      mergedById.set(id, {
        ...member,
        _id: id,
        liveStatus: isTyping ? 'yapping' : isOnline ? 'online' : 'offline',
        isOnline,
        isTyping,
      });
    }
  }

  for (const [id, onlineUser] of onlineMap.entries()) {
    const isTyping = typingSet.has(id);
    if (!mergedById.has(id)) {
      mergedById.set(id, {
        ...onlineUser,
        _id: id,
        liveStatus: isTyping ? 'yapping' : 'online',
        isOnline: true,
        isTyping,
      });
    }
  }

  return Array.from(mergedById.values()).sort((a, b) => {
    if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
    return (a.username || '').localeCompare(b.username || '');
  });
}

/**
 * Checks if an incoming real-time message matches the active search filter (if any).
 */
export function messageMatchesSearch(message, searchTerm = '') {
  const query = typeof searchTerm === 'string' ? searchTerm.trim().toLowerCase() : '';
  if (!query) return true;
  const content = typeof message?.content === 'string' ? message.content.toLowerCase() : '';
  return content.includes(query);
}
