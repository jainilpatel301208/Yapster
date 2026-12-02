import { Server } from 'socket.io';
import User from '../models/User.js';
import { verifyAuthToken } from '../middlewares/authMiddleware.js';
import {
  createRoomMessage,
  roomChannel,
  verifyRoomAccess,
} from '../services/chatService.js';
import { PresenceStore } from './presenceStore.js';

function extractSocketToken(socket) {
  const authToken = socket.handshake?.auth?.token;
  if (authToken && typeof authToken === 'string') {
    return authToken.replace(/^Bearer\s+/i, '').trim();
  }

  const header = socket.handshake?.headers?.authorization;
  if (header && typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }

  return '';
}

function safeAck(ack, payload) {
  if (typeof ack === 'function') {
    ack(payload);
  }
}

async function updateUserPresenceStatus(UserModel, userId, status) {
  if (!UserModel || typeof UserModel.findByIdAndUpdate !== 'function') return;
  try {
    await UserModel.findByIdAndUpdate(userId, { status });
  } catch (err) {
    // Non-fatal if DB is temporarily unavailable during local dev
    console.warn(`[Yapster Socket] Could not update status for ${userId}: ${err.message}`);
  }
}

/**
 * Initializes the Socket.io real-time server on top of the HTTP server.
 * Supports dependency injection for clean unit & integration testing.
 */
export function initChatSocket(httpServer, deps = {}) {
  const verifyToken = deps.verifyAuthToken || verifyAuthToken;
  const checkRoomAccess = deps.verifyRoomAccess || verifyRoomAccess;
  const persistMessage = deps.createRoomMessage || createRoomMessage;
  const UserModel = deps.UserModel !== undefined ? deps.UserModel : User;
  const presence = deps.presenceStore || new PresenceStore();

  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || '*',
      methods: ['GET', 'POST'],
    },
  });

  // Authenticate every WebSocket handshake using the same JWT logic as REST routes
  io.use(async (socket, next) => {
    try {
      const token = extractSocketToken(socket);
      const user = await verifyToken(token);
      socket.user = user;
      next();
    } catch (error) {
      next(new Error(error.message || 'Not authorized: Invalid socket token.'));
    }
  });

  io.on('connection', async (socket) => {
    const user = socket.user;
    const { userId, wentOnline } = presence.addConnection(socket.id, user);

    if (wentOnline) {
      await updateUserPresenceStatus(UserModel, userId, 'online');
    }

    socket.on('room:join', async (payload = {}, ack) => {
      try {
        const { roomId } = payload || {};
        const room = await checkRoomAccess(roomId, user._id, { joinIfPublic: true });
        const channel = roomChannel(room._id);

        await socket.join(channel);
        const onlineUsers = presence.joinRoom(room._id, socket.id, user);

        io.to(channel).emit('room:presence', {
          roomId: String(room._id),
          onlineUsers,
        });

        safeAck(ack, {
          ok: true,
          roomId: String(room._id),
          onlineUsers,
          typingUsers: presence.getTypingUsers(room._id),
        });
      } catch (error) {
        safeAck(ack, {
          ok: false,
          statusCode: error.statusCode || 400,
          message: error.message || 'Unable to join room.',
        });
      }
    });

    socket.on('room:leave', async (payload = {}, ack) => {
      try {
        const { roomId } = payload || {};
        if (!roomId) {
          return safeAck(ack, { ok: false, statusCode: 400, message: 'Room ID is required.' });
        }

        const channel = roomChannel(roomId);
        await socket.leave(channel);

        const { onlineUsers, typingUsers, typingChanged } = presence.leaveRoom(
          roomId,
          socket.id,
          userId
        );

        io.to(channel).emit('room:presence', {
          roomId: String(roomId),
          onlineUsers,
        });

        if (typingChanged) {
          io.to(channel).emit('typing:update', {
            roomId: String(roomId),
            typingUsers,
          });
        }

        safeAck(ack, { ok: true, roomId: String(roomId) });
      } catch (error) {
        safeAck(ack, {
          ok: false,
          statusCode: 500,
          message: error.message || 'Unable to leave room.',
        });
      }
    });

    socket.on('message:send', async (payload = {}, ack) => {
      try {
        const { roomId, content, messageType } = payload || {};
        const message = await persistMessage({
          roomId,
          senderId: user._id,
          content,
          messageType,
        });

        const channel = roomChannel(roomId);
        io.to(channel).emit('message:new', {
          roomId: String(roomId),
          message,
        });

        const typingState = presence.setTyping(roomId, userId, false);
        if (typingState.changed) {
          socket.to(channel).emit('typing:update', {
            roomId: String(roomId),
            typingUsers: typingState.typingUsers,
          });
        }

        safeAck(ack, { ok: true, data: message });
      } catch (error) {
        safeAck(ack, {
          ok: false,
          statusCode: error.statusCode || 400,
          message: error.message || 'Unable to send message.',
        });
      }
    });

    socket.on('typing:start', (payload = {}) => {
      const { roomId } = payload || {};
      if (!roomId) return;
      const channel = roomChannel(roomId);
      if (!socket.rooms.has(channel)) return;

      const { changed, typingUsers } = presence.setTyping(roomId, userId, true);
      if (changed) {
        socket.to(channel).emit('typing:update', {
          roomId: String(roomId),
          typingUsers,
        });
      }
    });

    socket.on('typing:stop', (payload = {}) => {
      const { roomId } = payload || {};
      if (!roomId) return;
      const channel = roomChannel(roomId);
      if (!socket.rooms.has(channel)) return;

      const { changed, typingUsers } = presence.setTyping(roomId, userId, false);
      if (changed) {
        socket.to(channel).emit('typing:update', {
          roomId: String(roomId),
          typingUsers,
        });
      }
    });

    socket.on('disconnect', async () => {
      const { wentOffline, affectedRooms } = presence.removeConnection(socket.id, userId);

      for (const roomUpdate of affectedRooms) {
        const channel = roomChannel(roomUpdate.roomId);
        io.to(channel).emit('room:presence', {
          roomId: roomUpdate.roomId,
          onlineUsers: roomUpdate.onlineUsers,
        });

        if (roomUpdate.typingChanged) {
          io.to(channel).emit('typing:update', {
            roomId: roomUpdate.roomId,
            typingUsers: roomUpdate.typingUsers,
          });
        }
      }

      if (wentOffline) {
        await updateUserPresenceStatus(UserModel, userId, 'offline');
      }
    });
  });

  return { io, presence };
}
