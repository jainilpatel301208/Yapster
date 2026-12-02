import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {
  createRoomMessage,
  roomChannel,
  ServiceError,
  verifyRoomAccess,
} from '../services/chatService.js';

const validRoomId = new mongoose.Types.ObjectId().toString();
const ownerId = new mongoose.Types.ObjectId().toString();
const outsiderId = new mongoose.Types.ObjectId().toString();

test('roomChannel formats canonical channel string', () => {
  assert.equal(roomChannel(validRoomId), `room:${validRoomId}`);
});

test('verifyRoomAccess rejects invalid IDs, missing rooms, and unauthorized private rooms', async () => {
  await assert.rejects(
    () => verifyRoomAccess('not-an-object-id', ownerId),
    (err) => err instanceof ServiceError && err.statusCode === 404
  );

  const missingRoomModel = { findById: async () => null };
  await assert.rejects(
    () => verifyRoomAccess(validRoomId, ownerId, { RoomModel: missingRoomModel }),
    (err) => err instanceof ServiceError && err.statusCode === 404
  );

  const privateRoomModel = {
    findById: async () => ({
      _id: validRoomId,
      isPrivate: true,
      members: [ownerId],
    }),
  };
  await assert.rejects(
    () => verifyRoomAccess(validRoomId, outsiderId, { RoomModel: privateRoomModel }),
    (err) => err instanceof ServiceError && err.statusCode === 403
  );
});

test('verifyRoomAccess adds public room visitor when joinIfPublic is true', async () => {
  const updates = [];
  const publicRoomModel = {
    findById: async () => ({
      _id: validRoomId,
      isPrivate: false,
      members: [ownerId],
    }),
    updateOne: async (filter, update) => {
      updates.push({ filter, update });
    },
  };

  const room = await verifyRoomAccess(validRoomId, outsiderId, {
    joinIfPublic: true,
    RoomModel: publicRoomModel,
  });

  assert.equal(room._id, validRoomId);
  assert.equal(updates.length, 1);
  assert.deepEqual(updates[0].update, { $addToSet: { members: outsiderId } });
});

test('createRoomMessage validates content and returns populated message', async () => {
  await assert.rejects(
    () => createRoomMessage({ roomId: validRoomId, senderId: ownerId, content: '   ' }),
    (err) => err instanceof ServiceError && err.statusCode === 400
  );

  await assert.rejects(
    () =>
      createRoomMessage({
        roomId: validRoomId,
        senderId: ownerId,
        content: 'x'.repeat(2001),
      }),
    (err) => err instanceof ServiceError && err.statusCode === 400
  );

  const RoomModel = {
    findById: async () => ({
      _id: validRoomId,
      isPrivate: false,
      members: [ownerId],
    }),
  };
  const fakePopulated = {
    _id: 'msg-1',
    roomId: validRoomId,
    content: 'Hello squad!',
    senderId: { _id: ownerId, username: 'alex' },
  };
  const MessageModel = {
    create: async (doc) => ({ _id: 'msg-1', ...doc }),
    findById: () => ({
      populate: async () => fakePopulated,
    }),
  };

  const msg = await createRoomMessage(
    { roomId: validRoomId, senderId: ownerId, content: '  Hello squad!  ' },
    { RoomModel, MessageModel }
  );

  assert.equal(msg.content, 'Hello squad!');
  assert.equal(msg.senderId.username, 'alex');
});
