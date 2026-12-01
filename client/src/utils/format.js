/**
 * Formats an ISO timestamp into a concise local time/date label for messages.
 */
export function formatMessageTime(isoDate) {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Returns 1-2 uppercase initials from a username for avatar fallbacks.
 */
export function getUserInitials(username) {
  if (!username || typeof username !== 'string') return '?';
  const cleaned = username.trim().replace(/^@/, '');
  if (!cleaned) return '?';
  const parts = cleaned.split(/[_.\-\s]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

/**
 * Safely derives the member count from a room object.
 */
export function getMemberCount(room) {
  if (!room) return 0;
  if (Array.isArray(room.members)) return room.members.length;
  if (typeof room.memberCount === 'number') return room.memberCount;
  return 0;
}

/**
 * Checks whether the given user is the creator/admin of a room.
 */
export function isRoomCreator(room, user) {
  if (!room?.createdBy || !user?._id) return false;
  const creatorId =
    typeof room.createdBy === 'object' ? room.createdBy._id : room.createdBy;
  return Boolean(creatorId && String(creatorId) === String(user._id));
}

/**
 * Notifies workspace layout listeners that the rooms directory changed.
 */
export function notifyRoomsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('yapster:rooms-changed'));
  }
}
