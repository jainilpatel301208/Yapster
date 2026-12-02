import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { io as createClient } from 'socket.io-client';
import { ServiceError } from '../services/chatService.js';
import { initChatSocket } from '../socket/chatSocket.js';
import { PresenceStore } from '../socket/presenceStore.js';

function waitForEvent(socket, eventName, predicate = () => true) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for event "${eventName}"`));
    }, 3000);

    function handler(payload) {
      if (predicate(payload)) {
        clearTimeout(timeout);
        socket.off(eventName, handler);
        resolve(payload);
      }
    }

    socket.on(eventName, handler);
  });
}

function emitWithAck(socket, eventName, payload) {
  return new Promise((resolve) => {
    socket.emit(eventName, payload, resolve);
  });
}

test('PresenceStore handles multi-socket tabs and typing cleanup cleanly', () => {
  const store = new PresenceStore();
  const alex = { _id: 'u1', username: 'alex', avatar: 'a.png' };

  assert.equal(store.addConnection('sock-1', alex).wentOnline, true);
  assert.equal(store.addConnection('sock-2', alex).wentOnline, false);

  store.joinRoom('r1', 'sock-1', alex);
  store.joinRoom('r1', 'sock-2', alex);
  store.setTyping('r1', 'u1', true);
  assert.equal(store.getRoomPresence('r1').length, 1);
  assert.equal(store.getTypingUsers('r1').length, 1);

  // Closing first tab keeps Alex online and typing via second tab
  const firstDrop = store.removeConnection('sock-1', 'u1');
  assert.equal(firstDrop.wentOffline, false);
  assert.equal(store.getRoomPresence('r1').length, 1);

  // Closing last tab drops Alex from room presence and typing state
  const lastDrop = store.removeConnection('sock-2', 'u1');
  assert.equal(lastDrop.wentOffline, true);
  assert.equal(lastDrop.affectedRooms[0].typingChanged, true);
  assert.equal(store.getRoomPresence('r1').length, 0);
  assert.equal(store.getTypingUsers('r1').length, 0);
});

test('Socket.io enforces JWT auth, room access, typing indicators, live messages, and disconnect cleanup', async () => {
  const alex = { _id: 'user-alex', username: 'alex', avatar: '' };
  const maya = { _id: 'user-maya', username: 'maya', avatar: '' };
  const statusUpdates = [];

  const httpServer = http.createServer();
  const { io } = initChatSocket(httpServer, {
    verifyAuthToken: async (token) => {
      if (token === 'token-alex') return alex;
      if (token === 'token-maya') return maya;
      throw new Error('Not authorized: Invalid token.');
    },
    verifyRoomAccess: async (roomId) => {
      if (roomId === 'private-locked') {
        throw new ServiceError('Access denied: Private room.', 403);
      }
      return { _id: roomId, name: 'dev-squad', isPrivate: false };
    },
    createRoomMessage: async ({ roomId, senderId, content, messageType }) => ({
      _id: 'msg-live-1',
      roomId,
      content: content.trim(),
      messageType: messageType || 'text',
      senderId: senderId === alex._id ? alex : maya,
      createdAt: new Date().toISOString(),
    }),
    UserModel: {
      findByIdAndUpdate: async (id, update) => {
        statusUpdates.push({ id, status: update.status });
      },
    },
  });

  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = httpServer.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  let unauthClient;
  let alexClient;
  let mayaClient;

  try {
    // 1. Unauthenticated connection must fail handshake
    unauthClient = createClient(baseUrl, { reconnection: false });
    const connectErr = await new Promise((resolve) => {
      unauthClient.on('connect_error', resolve);
    });
    assert.match(connectErr.message, /Not authorized/i);
    unauthClient.close();

    // 2. Authenticated connections succeed
    alexClient = createClient(baseUrl, {
      auth: { token: 'token-alex' },
      reconnection: false,
    });
    mayaClient = createClient(baseUrl, {
      auth: { token: 'token-maya' },
      reconnection: false,
    });

    await Promise.all([
      waitForEvent(alexClient, 'connect'),
      waitForEvent(mayaClient, 'connect'),
    ]);

    // 3. Unauthorized private room join returns 403 ack
    const deniedJoin = await emitWithAck(alexClient, 'room:join', {
      roomId: 'private-locked',
    });
    assert.equal(deniedJoin.ok, false);
    assert.equal(deniedJoin.statusCode, 403);

    // 4. Both users join room and receive updated presence
    const joinAlex = await emitWithAck(alexClient, 'room:join', { roomId: 'room-1' });
    assert.equal(joinAlex.ok, true);
    assert.equal(joinAlex.onlineUsers.length, 1);

    const presenceForAlexPromise = waitForEvent(
      alexClient,
      'room:presence',
      (p) => p.onlineUsers.length === 2
    );
    const joinMaya = await emitWithAck(mayaClient, 'room:join', { roomId: 'room-1' });
    const presenceForAlex = await presenceForAlexPromise;

    assert.equal(joinMaya.ok, true);
    assert.deepEqual(
      presenceForAlex.onlineUsers.map((u) => u.username).sort(),
      ['alex', 'maya']
    );

    // 5. Typing indicator broadcasts to peer
    const typingStartPromise = waitForEvent(
      mayaClient,
      'typing:update',
      (t) => t.typingUsers.length === 1 && t.typingUsers[0].username === 'alex'
    );
    alexClient.emit('typing:start', { roomId: 'room-1' });
    const typingStart = await typingStartPromise;
    assert.equal(typingStart.roomId, 'room-1');

    // 6. Sending a message broadcasts message:new and clears typing state
    const messageForMayaPromise = waitForEvent(mayaClient, 'message:new');
    const typingStopPromise = waitForEvent(
      mayaClient,
      'typing:update',
      (t) => t.typingUsers.length === 0
    );

    const sendAck = await emitWithAck(alexClient, 'message:send', {
      roomId: 'room-1',
      content: 'Hey Maya, WebSockets are live!',
    });

    const [messageForMaya, typingStop] = await Promise.all([
      messageForMayaPromise,
      typingStopPromise,
    ]);

    assert.equal(sendAck.ok, true);
    assert.equal(messageForMaya.message.content, 'Hey Maya, WebSockets are live!');
    assert.equal(typingStop.typingUsers.length, 0);

    // 7. Disconnecting updates remaining room member's presence
    const presenceAfterDisconnectPromise = waitForEvent(
      mayaClient,
      'room:presence',
      (p) => p.onlineUsers.length === 1
    );
    alexClient.disconnect();
    const presenceAfterDisconnect = await presenceAfterDisconnectPromise;
    assert.equal(presenceAfterDisconnect.onlineUsers[0].username, 'maya');
    assert.ok(statusUpdates.some((u) => u.id === alex._id && u.status === 'offline'));
  } finally {
    unauthClient?.close();
    alexClient?.close();
    mayaClient?.close();
    io.close();
    await new Promise((resolve) => httpServer.close(resolve));
  }
});
