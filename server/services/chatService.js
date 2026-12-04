import mongoose from 'mongoose';
import Message from '../models/Message.js';
import Room from '../models/Room.js';

const ALLOWED_MESSAGE_TYPES = new Set(['text', 'system', 'announcement']);

export class ServiceError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'ServiceError';
    this.statusCode = statusCode;
  }
}

/**
 * Canonical Socket.io room channel name for a Yap room ID.
 */
export function roomChannel(roomId) {
  return `room:${String(roomId)}`;
}

/**
 * Verifies that a room exists and the user has permission to access it.
 * Optionally adds the user to a public room's members list.
 */
export async function verifyRoomAccess(
  roomId,
  userId,
  { joinIfPublic = false, RoomModel = Room } = {}
) {
  if (!roomId || !mongoose.isValidObjectId(String(roomId))) {
    throw new ServiceError('Invalid Room ID format.', 404);
  }

  const room = await RoomModel.findById(roomId);
  if (!room) {
    throw new ServiceError('Room not found.', 404);
  }

  const isMember = Array.isArray(room.members)
    ? room.members.some((memberId) => String(memberId) === String(userId))
    : false;

  if (room.isPrivate && !isMember) {
    throw new ServiceError(
      'Access denied: You must be a member of this private room.',
      403
    );
  }

  if (joinIfPublic && !room.isPrivate && !isMember && typeof RoomModel.updateOne === 'function') {
    await RoomModel.updateOne({ _id: room._id }, { $addToSet: { members: userId } });
  }

  return room;
}

/**
 * Validates, persists, and populates a new chat message inside a room.
 * Shared between REST endpoints and WebSocket message:send handlers.
 */
export async function createRoomMessage(
  { roomId, senderId, content, messageType = 'text' },
  { RoomModel = Room, MessageModel = Message } = {}
) {
  if (content !== undefined && typeof content !== 'string') {
    throw new ServiceError('Message content must be a text string.', 400);
  }

  const trimmedContent = typeof content === 'string' ? content.trim() : '';
  if (!trimmedContent) {
    throw new ServiceError('Message content cannot be empty.', 400);
  }
  if (trimmedContent.length > 2000) {
    throw new ServiceError('Message cannot exceed 2000 characters.', 400);
  }

  if (
    messageType !== undefined &&
    (typeof messageType !== 'string' || !ALLOWED_MESSAGE_TYPES.has(messageType))
  ) {
    throw new ServiceError(
      'Invalid messageType. Allowed values: text, system, announcement.',
      400
    );
  }

  const normalizedType = messageType || 'text';
  await verifyRoomAccess(roomId, senderId, { RoomModel });

  const newMessage = await MessageModel.create({
    roomId,
    senderId,
    content: trimmedContent,
    messageType: normalizedType,
  });

  const populatedMessage = await MessageModel.findById(newMessage._id).populate(
    'senderId',
    'username email avatar status'
  );

  return populatedMessage;
}
