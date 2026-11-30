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
