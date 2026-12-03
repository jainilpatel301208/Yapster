import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createChatSocket,
  emitWithAck,
  formatTypingLabel,
  getSocketServerUrl,
  mergeRoomMembersWithPresence,
  messageMatchesSearch,
} from '../src/services/socket.js';

test('getSocketServerUrl trims trailing slash and returns undefined when unset', () => {
  assert.equal(getSocketServerUrl('http://localhost:5001/'), 'http://localhost:5001');
  assert.equal(getSocketServerUrl('  '), undefined);
  assert.equal(getSocketServerUrl(''), undefined);
});

test('createChatSocket configures JWT handshake auth and websocket transports', () => {
  let capturedUrl;
  let capturedOpts;

  const fakeSocket = { id: 'sock-1' };
  const result = createChatSocket('jwt-123', {
    url: 'http://localhost:5001/',
    autoConnect: false,
    ioFactory: (url, opts) => {
      capturedUrl = url;
      capturedOpts = opts;
      return fakeSocket;
    },
  });

  assert.equal(result, fakeSocket);
  assert.equal(capturedUrl, 'http://localhost:5001');
  assert.deepEqual(capturedOpts.auth, { token: 'jwt-123' });
  assert.equal(capturedOpts.autoConnect, false);
  assert.equal(capturedOpts.reconnection, true);
  assert.deepEqual(capturedOpts.transports, ['websocket', 'polling']);
});

test('emitWithAck resolves on ok ack, rejects on error ack, offline socket, or timeout', async () => {
  const okSocket = {
    connected: true,
    emit: (event, payload, ack) => {
      ack({ ok: true, event, payload });
    },
  };
  const okRes = await emitWithAck(okSocket, 'room:join', { roomId: 'r1' });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.payload.roomId, 'r1');

  const errSocket = {
    connected: true,
    emit: (_event, _payload, ack) => {
      ack({ ok: false, statusCode: 403, message: 'Access denied' });
    },
  };
  await assert.rejects(
    () => emitWithAck(errSocket, 'room:join', { roomId: 'r2' }),
    (err) => err.message === 'Access denied' && err.statusCode === 403
  );

  await assert.rejects(
    () => emitWithAck({ connected: false }, 'room:join', { roomId: 'r1' }),
    /offline/i
  );

  const timeoutSocket = {
    connected: true,
    emit: () => {},
  };
  await assert.rejects(
    () => emitWithAck(timeoutSocket, 'room:join', { roomId: 'r1' }, 25),
    /timed out/i
  );
});

test('formatTypingLabel excludes current user and formats 1, 2, and 3+ typers', () => {
  assert.equal(formatTypingLabel([], 'u1'), '');
  assert.equal(formatTypingLabel([{ _id: 'u1', username: 'alex' }], 'u1'), '');
  assert.equal(
    formatTypingLabel(
      [
        { _id: 'u1', username: 'alex' },
        { _id: 'u2', username: 'maya' },
      ],
      'u1'
    ),
    '@maya is yapping…'
  );
  assert.equal(
    formatTypingLabel(
      [
        { _id: 'u2', username: 'maya' },
        { _id: 'u3', username: 'sam' },
      ],
      'u1'
    ),
    '@maya and @sam are yapping…'
  );
  assert.equal(
    formatTypingLabel(
      [
        { _id: 'u2', username: 'maya' },
        { _id: 'u3', username: 'sam' },
        { _id: 'u4', username: 'zoe' },
      ],
      'u1'
    ),
    '@maya, @sam, and 1 other are yapping…'
  );
});

test('mergeRoomMembersWithPresence merges live presence, typing state, and new visitors', () => {
  const roomMembers = [
    { _id: 'u1', username: 'alex' },
    { _id: 'u2', username: 'zoe' },
  ];
  const onlineUsers = [
    { _id: 'u2', username: 'zoe' },
    { _id: 'u3', username: 'bella' },
  ];
  const typingUsers = [{ _id: 'u3', username: 'bella' }];

  const merged = mergeRoomMembersWithPresence(roomMembers, onlineUsers, typingUsers);
  assert.deepEqual(
    merged.map((m) => ({
      username: m.username,
      liveStatus: m.liveStatus,
      isOnline: m.isOnline,
      isTyping: m.isTyping,
    })),
    [
      { username: 'bella', liveStatus: 'yapping', isOnline: true, isTyping: true },
      { username: 'zoe', liveStatus: 'online', isOnline: true, isTyping: false },
      { username: 'alex', liveStatus: 'offline', isOnline: false, isTyping: false },
    ]
  );
});

test('messageMatchesSearch filters incoming real-time messages cleanly', () => {
  const msg = { content: 'Hey squad, WebSockets are live!' };
  assert.equal(messageMatchesSearch(msg, ''), true);
  assert.equal(messageMatchesSearch(msg, '  WEBSOCKETS '), true);
  assert.equal(messageMatchesSearch(msg, 'graphql'), false);
});
