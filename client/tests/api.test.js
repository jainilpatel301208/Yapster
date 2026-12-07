import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiError,
  apiRequest,
  authApi,
  messagesApi,
  roomsApi,
} from '../src/services/api.js';

test('authApi.login sends POST /api/auth/login with email identifier and password', async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedOptions = null;

  globalThis.fetch = async (url, options) => {
    capturedUrl = url;
    capturedOptions = options;
    return new Response(
      JSON.stringify({
        success: true,
        token: 'jwt-token-123',
        user: { _id: '1', username: 'jainil_dev', email: 'jainil@college.edu' },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };

  try {
    const res = await authApi.login({
      identifier: 'jainil@college.edu',
      password: 'password123',
    });

    assert.equal(capturedUrl, '/api/auth/login');
    assert.equal(capturedOptions.method, 'POST');
    assert.equal(capturedOptions.headers['Content-Type'], 'application/json');
    assert.equal(capturedOptions.headers.Authorization, undefined);
    assert.deepEqual(JSON.parse(capturedOptions.body), {
      email: 'jainil@college.edu',
      password: 'password123',
    });
    assert.equal(res.token, 'jwt-token-123');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('authApi.getMe attaches Bearer token and throws ApiError on 401', async () => {
  const originalFetch = globalThis.fetch;
  let capturedHeaders = null;

  globalThis.fetch = async (_url, options) => {
    capturedHeaders = options.headers;
    return new Response(
      JSON.stringify({ success: false, message: 'Not authorized: Invalid or expired token.' }),
      { status: 401, headers: { 'content-type': 'application/json' } }
    );
  };

  try {
    await assert.rejects(
      () => authApi.getMe('bad-token'),
      (err) =>
        err instanceof ApiError &&
        err.status === 401 &&
        err.message === 'Not authorized: Invalid or expired token.'
    );
    assert.equal(capturedHeaders.Authorization, 'Bearer bad-token');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('apiRequest surfaces helpful message on network failure', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new TypeError('fetch failed');
  };

  try {
    await assert.rejects(
      () => apiRequest('/health', { token: null }),
      (err) => err instanceof ApiError && err.status === 0
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('apiRequest rejects unexpected HTML fallback responses with helpful ApiError', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response('<!doctype html><html></html>', {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });

  try {
    await assert.rejects(
      () => apiRequest('/api/auth/login', { method: 'POST', token: null }),
      (err) => err instanceof ApiError && /VITE_API_URL/i.test(err.message)
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('roomsApi.list serializes search, privacy, and pagination params cleanly', async () => {
  const originalFetch = globalThis.fetch;
  const urls = [];

  globalThis.fetch = async (url) => {
    urls.push(url);
    return new Response(JSON.stringify({ success: true, rooms: [], pagination: {} }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    await roomsApi.list({ search: '  dev  ', isPrivate: 'false', page: 2, limit: 6 });
    await roomsApi.list({ search: '   ', isPrivate: 'all', page: 1 });

    assert.equal(urls[0], '/api/rooms?search=dev&isPrivate=false&page=2&limit=6');
    assert.equal(urls[1], '/api/rooms?page=1');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('roomsApi.getById and messagesApi.list call expected endpoints', async () => {
  const originalFetch = globalThis.fetch;
  const urls = [];

  globalThis.fetch = async (url) => {
    urls.push(url);
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    await roomsApi.getById('room_42');
    await messagesApi.list('room_42', { search: 'hello', page: 1, limit: 20 });

    assert.equal(urls[0], '/api/rooms/room_42');
    assert.equal(urls[1], '/api/rooms/room_42/messages?search=hello&page=1&limit=20');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('roomsApi.create, update, remove and messagesApi.send issue expected mutations', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];

  globalThis.fetch = async (url, options) => {
    calls.push({ url, method: options.method, body: options.body });
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    await roomsApi.create({
      name: 'dev-squad',
      displayName: 'Dev Squad',
      description: 'Hackathon chat',
      topic: 'React + Node',
      isPrivate: false,
    });
    await roomsApi.update('room_42', {
      displayName: 'Dev Squad 2',
      topic: 'Testing',
      isPrivate: true,
    });
    await roomsApi.remove('room_42');
    await roomsApi.addMember('room_42', { identifier: 'alex_dev' });
    await messagesApi.send('room_42', { content: 'Hey squad!' });

    assert.equal(calls[0].url, '/api/rooms');
    assert.equal(calls[0].method, 'POST');
    assert.equal(JSON.parse(calls[0].body).name, 'dev-squad');

    assert.equal(calls[1].url, '/api/rooms/room_42');
    assert.equal(calls[1].method, 'PUT');
    assert.equal(JSON.parse(calls[1].body).isPrivate, true);

    assert.equal(calls[2].url, '/api/rooms/room_42');
    assert.equal(calls[2].method, 'DELETE');

    assert.equal(calls[3].url, '/api/rooms/room_42/members');
    assert.equal(calls[3].method, 'POST');
    assert.deepEqual(JSON.parse(calls[3].body), { identifier: 'alex_dev' });

    assert.equal(calls[4].url, '/api/rooms/room_42/messages');
    assert.equal(calls[4].method, 'POST');
    assert.deepEqual(JSON.parse(calls[4].body), {
      content: 'Hey squad!',
      messageType: 'text',
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
