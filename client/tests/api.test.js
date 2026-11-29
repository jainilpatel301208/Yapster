import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, apiRequest, authApi } from '../src/services/api.js';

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
