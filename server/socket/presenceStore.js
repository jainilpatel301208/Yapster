/**
 * Tracks online user sockets, per-room active presence, and typing indicators.
 * Supports multiple concurrent connections (tabs/devices) per user cleanly.
 */
export class PresenceStore {
  constructor() {
    /** @type {Map<string, Set<string>>} userId -> Set<socketId> */
    this.userSockets = new Map();
    /** @type {Map<string, { _id: string, username: string, avatar?: string }>} userId -> summary */
    this.userProfiles = new Map();
    /** @type {Map<string, Map<string, Set<string>>>} roomId -> Map<userId, Set<socketId>> */
    this.roomMembers = new Map();
    /** @type {Map<string, Set<string>>} roomId -> Set<userId> */
    this.roomTyping = new Map();
  }

  addConnection(socketId, user) {
    const userId = String(user._id);
    this.userProfiles.set(userId, {
      _id: userId,
      username: user.username,
      avatar: user.avatar || '',
      status: 'online',
    });

    let sockets = this.userSockets.get(userId);
    const wentOnline = !sockets || sockets.size === 0;
    if (!sockets) {
      sockets = new Set();
      this.userSockets.set(userId, sockets);
    }
    sockets.add(socketId);

    return { userId, wentOnline };
  }

  joinRoom(roomId, socketId, user) {
    const key = String(roomId);
    const userId = String(user._id);

    this.userProfiles.set(userId, {
      _id: userId,
      username: user.username,
      avatar: user.avatar || '',
      status: 'online',
    });

    let members = this.roomMembers.get(key);
    if (!members) {
      members = new Map();
      this.roomMembers.set(key, members);
    }

    let socketSet = members.get(userId);
    if (!socketSet) {
      socketSet = new Set();
      members.set(userId, socketSet);
    }
    socketSet.add(socketId);

    return this.getRoomPresence(key);
  }

  leaveRoom(roomId, socketId, userId) {
    const key = String(roomId);
    const uid = String(userId);
    const members = this.roomMembers.get(key);
    let typingChanged = false;

    if (members && members.has(uid)) {
      const socketSet = members.get(uid);
      socketSet.delete(socketId);
      if (socketSet.size === 0) {
        members.delete(uid);
        typingChanged = this.setTyping(key, uid, false).changed;
      }
      if (members.size === 0) {
        this.roomMembers.delete(key);
      }
    }

    return {
      onlineUsers: this.getRoomPresence(key),
      typingUsers: this.getTypingUsers(key),
      typingChanged,
    };
  }

  setTyping(roomId, userId, isTyping) {
    const key = String(roomId);
    const uid = String(userId);
    let typingSet = this.roomTyping.get(key);
    let changed = false;

    if (isTyping) {
      if (!typingSet) {
        typingSet = new Set();
        this.roomTyping.set(key, typingSet);
      }
      if (!typingSet.has(uid)) {
        typingSet.add(uid);
        changed = true;
      }
    } else if (typingSet && typingSet.has(uid)) {
      typingSet.delete(uid);
      changed = true;
      if (typingSet.size === 0) {
        this.roomTyping.delete(key);
      }
    }

    return {
      changed,
      typingUsers: this.getTypingUsers(key),
    };
  }

  removeConnection(socketId, userId) {
    const uid = String(userId);
    const affectedRooms = [];

    for (const [roomId, members] of this.roomMembers.entries()) {
      if (members.has(uid) && members.get(uid).has(socketId)) {
        const result = this.leaveRoom(roomId, socketId, uid);
        affectedRooms.push({
          roomId,
          onlineUsers: result.onlineUsers,
          typingUsers: result.typingUsers,
          typingChanged: result.typingChanged,
        });
      }
    }

    const sockets = this.userSockets.get(uid);
    let wentOffline = false;
    if (sockets) {
      sockets.delete(socketId);
      if (sockets.size === 0) {
        this.userSockets.delete(uid);
        this.userProfiles.delete(uid);
        wentOffline = true;
      }
    }

    return { userId: uid, wentOffline, affectedRooms };
  }

  getRoomPresence(roomId) {
    const members = this.roomMembers.get(String(roomId));
    if (!members) return [];
    const list = [];
    for (const userId of members.keys()) {
      const profile = this.userProfiles.get(userId);
      if (profile) {
        list.push(profile);
      }
    }
    return list;
  }

  getTypingUsers(roomId) {
    const typingSet = this.roomTyping.get(String(roomId));
    if (!typingSet) return [];
    const list = [];
    for (const userId of typingSet.keys()) {
      const profile = this.userProfiles.get(userId);
      if (profile) {
        list.push({ _id: profile._id, username: profile.username });
      }
    }
    return list;
  }
}
