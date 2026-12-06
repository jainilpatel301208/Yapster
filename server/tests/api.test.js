import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { app, io } from '../server.js';
import User from '../models/User.js';
import Room from '../models/Room.js';
import Message from '../models/Message.js';

function makeThenableQuery(resolver) {
  const query = {
    select() {
      return query;
    },
    populate() {
      return query;
    },
    sort() {
      return query;
    },
    skip() {
      return query;
    },
    limit() {
      return query;
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve().then(resolver).then(onFulfilled, onRejected);
    },
    catch(onRejected) {
      return Promise.resolve().then(resolver).catch(onRejected);
    },
  };
  return query;
}

function matchesCondition(doc, cond) {
  if (!cond || typeof cond !== 'object') return true;
  if (cond.$and) return cond.$and.every((sub) => matchesCondition(doc, sub));
  if (cond.$or) return cond.$or.some((sub) => matchesCondition(doc, sub));

  for (const [key, expected] of Object.entries(cond)) {
    const actual = doc[key];
    if (expected && typeof expected === 'object' && '$regex' in expected) {
      const re = new RegExp(expected.$regex, expected.$options || '');
      if (!re.test(String(actual || ''))) return false;
    } else if (Array.isArray(actual)) {
      if (!actual.some((item) => String(item?._id || item) === String(expected))) {
        return false;
      }
    } else if (String(actual) !== String(expected)) {
      return false;
    }
  }
  return true;
}

let server;
let baseUrl;
let dbReadyState = 1;
const store = {
  users: [],
  rooms: [],
  messages: [],
};

const originals = {
  userFindOne: User.findOne,
  userCreate: User.create,
  userFindById: User.findById,
  roomFindOne: Room.findOne,
  roomCreate: Room.create,
  roomCountDocuments: Room.countDocuments,
  roomFind: Room.find,
  roomFindById: Room.findById,
  roomUpdateOne: Room.updateOne,
  msgCreate: Message.create,
  msgFindById: Message.findById,
  msgCountDocuments: Message.countDocuments,
  msgFind: Message.find,
  msgDeleteMany: Message.deleteMany,
};

function attachRoomMethods(room) {
  return Object.assign(room, {
    async save() {
      if (!this.displayName) {
        this.displayName = this.name
          .split('-')
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
      }
      this.updatedAt = new Date().toISOString();
      const idx = store.rooms.findIndex((r) => String(r._id) === String(this._id));
      if (idx !== -1) store.rooms[idx] = this;
      return this;
    },
    async deleteOne() {
      store.rooms = store.rooms.filter((r) => String(r._id) !== String(this._id));
    },
  });
}

function populateUserSummary(userId) {
  const user = store.users.find((u) => String(u._id) === String(userId));
  if (!user) return { _id: String(userId), username: 'unknown' };
  return {
    _id: user._id,
    username: user.username,
    email: user.email,
    avatar: user.avatar,
    status: user.status,
  };
}

before(async () => {
  Object.defineProperty(mongoose.connection, 'readyState', {
    get: () => dbReadyState,
    configurable: true,
  });

  User.findOne = (query) => {
    let omitPassword = true;
    const q = {
      select(fields) {
        if (fields === '+password') omitPassword = false;
        return q;
      },
      then(onFulfilled, onRejected) {
        return Promise.resolve()
          .then(() => {
            const match = store.users.find((u) => matchesCondition(u, query));
            if (!match) return null;
            if (!omitPassword) return match;
            const { password: _pw, ...safe } = match;
            return safe;
          })
          .then(onFulfilled, onRejected);
      },
    };
    return q;
  };

  User.create = async ({ username, email, password }) => {
    const hashedPassword = await bcrypt.hash(password, 4);
    const id = new mongoose.Types.ObjectId().toString();
    const doc = {
      _id: id,
      username,
      email,
      password: hashedPassword,
      avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${username}`,
      bio: 'Ready to yap on Yapster! 🗣️⚡',
      status: 'offline',
      createdAt: new Date().toISOString(),
      matchPassword: (entered) => bcrypt.compare(entered, hashedPassword),
    };
    store.users.push(doc);
    return doc;
  };

  User.findById = (id) =>
    makeThenableQuery(() => {
      const user = store.users.find((u) => String(u._id) === String(id));
      if (!user) return null;
      const { password: _pw, matchPassword: _mp, ...safe } = user;
      return safe;
    });

  Room.findOne = async ({ name }) => {
    const found = store.rooms.find((r) => r.name === name);
    return found ? attachRoomMethods({ ...found }) : null;
  };

  Room.create = async ({
    name,
    displayName,
    description,
    topic,
    createdBy,
    isPrivate,
    members,
  }) => {
    const formattedDisplay =
      displayName ||
      name
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
    const doc = attachRoomMethods({
      _id: new mongoose.Types.ObjectId().toString(),
      name,
      displayName: formattedDisplay,
      description: description || 'A place for the squad to yap! 🗣️',
      topic: topic || 'General chatter & updates',
      createdBy: String(createdBy),
      isPrivate: Boolean(isPrivate),
      members: (members || []).map(String),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    store.rooms.push(doc);
    return doc;
  };

  Room.countDocuments = async (query) =>
    store.rooms.filter((r) => matchesCondition(r, query)).length;

  Room.find = (query) => {
    let skipCount = 0;
    let limitCount = 10;
    const q = {
      populate() {
        return q;
      },
      sort() {
        return q;
      },
      skip(n) {
        skipCount = n;
        return q;
      },
      limit(n) {
        limitCount = n;
        return q;
      },
      then(onFulfilled, onRejected) {
        return Promise.resolve()
          .then(() => {
            const matched = store.rooms
              .filter((r) => matchesCondition(r, query))
              .slice()
              .reverse()
              .slice(skipCount, skipCount + limitCount)
              .map((r) => ({
                ...r,
                createdBy: populateUserSummary(r.createdBy),
              }));
            return matched;
          })
          .then(onFulfilled, onRejected);
      },
    };
    return q;
  };

  Room.findById = (id) => {
    let populated = false;
    const q = {
      populate() {
        populated = true;
        return q;
      },
      then(onFulfilled, onRejected) {
        return Promise.resolve()
          .then(() => {
            const room = store.rooms.find((r) => String(r._id) === String(id));
            if (!room) return null;
            if (!populated) return attachRoomMethods({ ...room });
            return {
              ...room,
              createdBy: populateUserSummary(room.createdBy),
              members: room.members.map(populateUserSummary),
            };
          })
          .then(onFulfilled, onRejected);
      },
    };
    return q;
  };

  Room.updateOne = async ({ _id }, update) => {
    const room = store.rooms.find((r) => String(r._id) === String(_id));
    if (room && update?.$addToSet?.members) {
      const memberId = String(update.$addToSet.members);
      if (!room.members.includes(memberId)) {
        room.members.push(memberId);
      }
    }
  };

  Message.create = async ({ roomId, senderId, content, messageType }) => {
    const doc = {
      _id: new mongoose.Types.ObjectId().toString(),
      roomId: String(roomId),
      senderId: String(senderId),
      content,
      messageType: messageType || 'text',
      isEdited: false,
      createdAt: new Date().toISOString(),
    };
    store.messages.push(doc);
    return doc;
  };

  Message.findById = (id) => ({
    populate: async () => {
      const msg = store.messages.find((m) => String(m._id) === String(id));
      if (!msg) return null;
      return { ...msg, senderId: populateUserSummary(msg.senderId) };
    },
  });

  Message.countDocuments = async (query) =>
    store.messages.filter((m) => matchesCondition(m, query)).length;

  Message.find = (query) => {
    let skipCount = 0;
    let limitCount = 20;
    const q = {
      populate() {
        return q;
      },
      sort() {
        return q;
      },
      skip(n) {
        skipCount = n;
        return q;
      },
      limit(n) {
        limitCount = n;
        return q;
      },
      then(onFulfilled, onRejected) {
        return Promise.resolve()
          .then(() => {
            return store.messages
              .filter((m) => matchesCondition(m, query))
              .slice()
              .reverse()
              .slice(skipCount, skipCount + limitCount)
              .map((m) => ({
                ...m,
                senderId: populateUserSummary(m.senderId),
              }));
          })
          .then(onFulfilled, onRejected);
      },
    };
    return q;
  };

  Message.deleteMany = async ({ roomId }) => {
    store.messages = store.messages.filter((m) => String(m.roomId) !== String(roomId));
  };

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

beforeEach(() => {
  dbReadyState = 1;
  store.users = [];
  store.rooms = [];
  store.messages = [];
});

after(async () => {
  delete mongoose.connection.readyState;
  User.findOne = originals.userFindOne;
  User.create = originals.userCreate;
  User.findById = originals.userFindById;
  Room.findOne = originals.roomFindOne;
  Room.create = originals.roomCreate;
  Room.countDocuments = originals.roomCountDocuments;
  Room.find = originals.roomFind;
  Room.findById = originals.roomFindById;
  Room.updateOne = originals.roomUpdateOne;
  Message.create = originals.msgCreate;
  Message.findById = originals.msgFindById;
  Message.countDocuments = originals.msgCountDocuments;
  Message.find = originals.msgFind;
  Message.deleteMany = originals.msgDeleteMany;

  io.close();
  await new Promise((resolve) => server.close(resolve));
});

async function apiFetch(path, { method = 'GET', body, rawBody, token } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined || rawBody !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

async function signupUser({ username, email, password = 'password123' }) {
  return apiFetch('/api/auth/signup', {
    method: 'POST',
    body: { username, email, password },
  });
}

test('GET /health returns OK and unknown routes / malformed JSON return clean 404 & 400 errors', async () => {
  const health = await apiFetch('/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'OK');

  const missing = await apiFetch('/api/does-not-exist');
  assert.equal(missing.status, 404);
  assert.equal(missing.data.success, false);

  const malformed = await apiFetch('/api/auth/login', {
    method: 'POST',
    rawBody: '{"email": "broken"',
  });
  assert.equal(malformed.status, 400);
  assert.match(malformed.data.message, /Invalid JSON/i);
});

test('POST /api/auth/signup validates bad input, prevents duplicates, and returns safe user + JWT', async () => {
  const nonString = await apiFetch('/api/auth/signup', {
    method: 'POST',
    body: { username: { $ne: '' }, email: 'a@b.com', password: 'password123' },
  });
  assert.equal(nonString.status, 400);

  const whitespacePw = await signupUser({
    username: 'alex_dev',
    email: 'alex@college.edu',
    password: '      ',
  });
  assert.equal(whitespacePw.status, 400);
  assert.match(whitespacePw.data.message, /whitespace/i);

  const tooLongUsername = await signupUser({
    username: 'a'.repeat(31),
    email: 'alex@college.edu',
  });
  assert.equal(tooLongUsername.status, 400);

  const created = await signupUser({
    username: 'Alex_Dev',
    email: 'Alex@College.edu',
    password: 'secret123',
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.user.username, 'alex_dev');
  assert.equal(created.data.user.email, 'alex@college.edu');
  assert.equal(created.data.user.password, undefined);
  assert.ok(created.data.token);

  const duplicate = await signupUser({
    username: 'alex_2',
    email: 'alex@college.edu',
  });
  assert.equal(duplicate.status, 400);
  assert.match(duplicate.data.message, /Email is already taken/i);
});

test('POST /api/auth/login validates credentials and supports email or username login', async () => {
  await signupUser({ username: 'maya_yap', email: 'maya@college.edu', password: 'password123' });

  const badType = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: { email: { $gt: '' }, password: 'password123' },
  });
  assert.equal(badType.status, 400);

  const wrongPw = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: { email: 'maya@college.edu', password: 'wrong-password' },
  });
  assert.equal(wrongPw.status, 401);

  const byUsername = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: { username: 'MAYA_YAP', password: 'password123' },
  });
  assert.equal(byUsername.status, 200);
  assert.ok(byUsername.data.token);
  assert.equal(byUsername.data.user.username, 'maya_yap');
});

test('Protected routes reject missing/invalid JWT with 401 and allow valid Bearer token', async () => {
  const noAuth = await apiFetch('/api/auth/me');
  assert.equal(noAuth.status, 401);

  const badAuth = await apiFetch('/api/rooms', { token: 'not.a.real.jwt' });
  assert.equal(badAuth.status, 401);

  const signup = await signupUser({ username: 'sam_dev', email: 'sam@college.edu' });
  const me = await apiFetch('/api/auth/me', { token: signup.data.token });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.username, 'sam_dev');
});

test('Room CRUD validates bad input, escapes regex search, and enforces private room access', async () => {
  const creator = await signupUser({ username: 'creator_1', email: 'c1@college.edu' });
  const outsider = await signupUser({ username: 'outsider_1', email: 'o1@college.edu' });

  const badSlug = await apiFetch('/api/rooms', {
    method: 'POST',
    token: creator.data.token,
    body: { name: 'a' },
  });
  assert.equal(badSlug.status, 400);

  const badPrivacyType = await apiFetch('/api/rooms', {
    method: 'POST',
    token: creator.data.token,
    body: { name: 'valid-room', isPrivate: 'yes' },
  });
  assert.equal(badPrivacyType.status, 400);

  const createdPublic = await apiFetch('/api/rooms', {
    method: 'POST',
    token: creator.data.token,
    body: {
      name: 'cpp-squad',
      displayName: 'C++ Squad',
      description: 'Learning c++ and algorithms',
      topic: 'DSA & C++',
      isPrivate: false,
    },
  });
  assert.equal(createdPublic.status, 201);
  assert.equal(createdPublic.data.room.name, 'cpp-squad');

  const createdPrivate = await apiFetch('/api/rooms', {
    method: 'POST',
    token: creator.data.token,
    body: { name: 'secret-ops', isPrivate: true },
  });
  assert.equal(createdPrivate.status, 201);

  // Regex metacharacters in ?search must not crash with 500
  const regexSearch = await apiFetch('/api/rooms?search=c%2B%2B%20(alg', {
    token: creator.data.token,
  });
  assert.equal(regexSearch.status, 200);

  const exactRegexMatch = await apiFetch('/api/rooms?search=c%2B%2B', {
    token: creator.data.token,
  });
  assert.equal(exactRegexMatch.status, 200);
  assert.equal(exactRegexMatch.data.rooms.length, 1);

  const invalidFilter = await apiFetch('/api/rooms?isPrivate=maybe', {
    token: creator.data.token,
  });
  assert.equal(invalidFilter.status, 400);

  // Outsider cannot view private room details
  const forbiddenPrivate = await apiFetch(`/api/rooms/${createdPrivate.data.room._id}`, {
    token: outsider.data.token,
  });
  assert.equal(forbiddenPrivate.status, 403);

  // Invalid ObjectId returns 404
  const badRoomId = await apiFetch('/api/rooms/not-an-id', {
    token: creator.data.token,
  });
  assert.equal(badRoomId.status, 404);
});

test('Room update & delete enforce creator ownership, validate payload, and clean up messages', async () => {
  const creator = await signupUser({ username: 'owner_1', email: 'owner@college.edu' });
  const peer = await signupUser({ username: 'peer_1', email: 'peer@college.edu' });

  const roomRes = await apiFetch('/api/rooms', {
    method: 'POST',
    token: creator.data.token,
    body: { name: 'dev-squad', topic: 'Initial' },
  });
  const roomId = roomRes.data.room._id;

  // Send a message into the room
  const msgRes = await apiFetch(`/api/rooms/${roomId}/messages`, {
    method: 'POST',
    token: creator.data.token,
    body: { content: 'First message in dev-squad' },
  });
  assert.equal(msgRes.status, 201);
  assert.equal(store.messages.length, 1);

  // Empty PUT body rejected with 400
  const emptyUpdate = await apiFetch(`/api/rooms/${roomId}`, {
    method: 'PUT',
    token: creator.data.token,
    body: {},
  });
  assert.equal(emptyUpdate.status, 400);

  // Non-creator PUT & DELETE rejected with 403
  const peerUpdate = await apiFetch(`/api/rooms/${roomId}`, {
    method: 'PUT',
    token: peer.data.token,
    body: { topic: 'Hijacked' },
  });
  assert.equal(peerUpdate.status, 403);

  const peerDelete = await apiFetch(`/api/rooms/${roomId}`, {
    method: 'DELETE',
    token: peer.data.token,
  });
  assert.equal(peerDelete.status, 403);

  // Creator update succeeds
  const validUpdate = await apiFetch(`/api/rooms/${roomId}`, {
    method: 'PUT',
    token: creator.data.token,
    body: { topic: 'Release Testing', isPrivate: false },
  });
  assert.equal(validUpdate.status, 200);
  assert.equal(validUpdate.data.room.topic, 'Release Testing');

  // Creator delete removes room AND orphaned messages
  const deleted = await apiFetch(`/api/rooms/${roomId}`, {
    method: 'DELETE',
    token: creator.data.token,
  });
  assert.equal(deleted.status, 200);
  assert.equal(store.rooms.length, 0);
  assert.equal(store.messages.length, 0);
});

test('Messages API validates input, enforces private access, supports regex-safe search, and paginates', async () => {
  const creator = await signupUser({ username: 'msg_owner', email: 'm1@college.edu' });
  const outsider = await signupUser({ username: 'msg_other', email: 'm2@college.edu' });

  const pubRoom = await apiFetch('/api/rooms', {
    method: 'POST',
    token: creator.data.token,
    body: { name: 'general-yap', isPrivate: false },
  });
  const privRoom = await apiFetch('/api/rooms', {
    method: 'POST',
    token: creator.data.token,
    body: { name: 'vip-yap', isPrivate: true },
  });

  const pubId = pubRoom.data.room._id;
  const privId = privRoom.data.room._id;

  // Bad inputs
  const emptyMsg = await apiFetch(`/api/rooms/${pubId}/messages`, {
    method: 'POST',
    token: creator.data.token,
    body: { content: '   ' },
  });
  assert.equal(emptyMsg.status, 400);

  const badType = await apiFetch(`/api/rooms/${pubId}/messages`, {
    method: 'POST',
    token: creator.data.token,
    body: { content: 'Hello', messageType: 'invalid_type' },
  });
  assert.equal(badType.status, 400);

  // Outsider blocked from private room messages
  const privSend = await apiFetch(`/api/rooms/${privId}/messages`, {
    method: 'POST',
    token: outsider.data.token,
    body: { content: 'Sneak in' },
  });
  assert.equal(privSend.status, 403);

  // Create 3 messages
  await apiFetch(`/api/rooms/${pubId}/messages`, {
    method: 'POST',
    token: creator.data.token,
    body: { content: 'Msg 1: hello' },
  });
  await apiFetch(`/api/rooms/${pubId}/messages`, {
    method: 'POST',
    token: creator.data.token,
    body: { content: 'Msg 2: c++ bug [fixed]' },
  });
  await apiFetch(`/api/rooms/${pubId}/messages`, {
    method: 'POST',
    token: outsider.data.token,
    body: { content: 'Msg 3: testing pagination' },
  });

  // Search with regex special chars
  const searchRes = await apiFetch(
    `/api/rooms/${pubId}/messages?search=${encodeURIComponent('c++ bug [fixed]')}`,
    { token: creator.data.token }
  );
  assert.equal(searchRes.status, 200);
  assert.equal(searchRes.data.messages.length, 1);
  assert.equal(searchRes.data.messages[0].content, 'Msg 2: c++ bug [fixed]');

  // Pagination page=1&limit=2 returns latest 2 messages in chronological order
  const page1 = await apiFetch(`/api/rooms/${pubId}/messages?page=1&limit=2`, {
    token: creator.data.token,
  });
  assert.equal(page1.status, 200);
  assert.equal(page1.data.pagination.totalMessages, 3);
  assert.equal(page1.data.pagination.totalPages, 2);
  assert.equal(page1.data.pagination.hasMore, true);
  assert.deepEqual(
    page1.data.messages.map((m) => m.content),
    ['Msg 2: c++ bug [fixed]', 'Msg 3: testing pagination']
  );
});

test('POST /api/rooms/:id/members validates input, enforces creator ownership, and grants Squad Only access', async () => {
  const creator = await signupUser({ username: 'squad_lead', email: 'lead@college.edu' });
  const friend = await signupUser({ username: 'squad_mate', email: 'mate@college.edu' });
  const stranger = await signupUser({ username: 'stranger_user', email: 'stranger@college.edu' });

  const privRoom = await apiFetch('/api/rooms', {
    method: 'POST',
    token: creator.data.token,
    body: { name: 'secret-squad', isPrivate: true },
  });
  const roomId = privRoom.data.room._id;

  // Friend cannot view private room before being added
  const blockedBefore = await apiFetch(`/api/rooms/${roomId}`, {
    token: friend.data.token,
  });
  assert.equal(blockedBefore.status, 403);

  // Non-creator cannot add members
  const nonCreatorAdd = await apiFetch(`/api/rooms/${roomId}/members`, {
    method: 'POST',
    token: stranger.data.token,
    body: { identifier: 'squad_mate' },
  });
  assert.equal(nonCreatorAdd.status, 403);

  // Empty identifier returns 400
  const emptyInput = await apiFetch(`/api/rooms/${roomId}/members`, {
    method: 'POST',
    token: creator.data.token,
    body: { identifier: '   ' },
  });
  assert.equal(emptyInput.status, 400);

  // Unknown user returns 404
  const unknownUser = await apiFetch(`/api/rooms/${roomId}/members`, {
    method: 'POST',
    token: creator.data.token,
    body: { identifier: 'nobody_here' },
  });
  assert.equal(unknownUser.status, 404);

  // Creator adds friend with leading @ and mixed case
  const added = await apiFetch(`/api/rooms/${roomId}/members`, {
    method: 'POST',
    token: creator.data.token,
    body: { identifier: '@Squad_Mate' },
  });
  assert.equal(added.status, 200);
  assert.equal(added.data.room.members.length, 2);
  assert.ok(added.data.room.members.some((m) => m.username === 'squad_mate'));

  // Duplicate add returns 400
  const duplicate = await apiFetch(`/api/rooms/${roomId}/members`, {
    method: 'POST',
    token: creator.data.token,
    body: { identifier: 'mate@college.edu' },
  });
  assert.equal(duplicate.status, 400);

  // Friend can now access the Squad Only room
  const allowedAfter = await apiFetch(`/api/rooms/${roomId}`, {
    token: friend.data.token,
  });
  assert.equal(allowedAfter.status, 200);
});
