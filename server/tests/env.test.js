import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAllowedOrigins,
  getJwtSecret,
  isOriginAllowed,
  validateProductionEnv,
} from '../config/env.js';

test('getJwtSecret requires explicit JWT_SECRET in production and falls back in non-prod', () => {
  const prevEnv = process.env.NODE_ENV;
  const prevSecret = process.env.JWT_SECRET;

  try {
    process.env.NODE_ENV = 'test';
    delete process.env.JWT_SECRET;
    assert.ok(getJwtSecret().length > 10);

    process.env.NODE_ENV = 'production';
    assert.throws(() => getJwtSecret(), /JWT_SECRET environment variable is required/i);

    process.env.JWT_SECRET = 'prod-secret-value-123456';
    assert.equal(getJwtSecret(), 'prod-secret-value-123456');
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = prevSecret;
    }
  }
});

test('getAllowedOrigins and isOriginAllowed handle comma-separated URLs, wildcards, and trailing slashes', () => {
  const origins = getAllowedOrigins(
    'https://yapster.vercel.app/, https://yapster-*-jainil4.vercel.app, http://localhost:5173 '
  );
  assert.deepEqual(origins, [
    'https://yapster.vercel.app',
    'https://yapster-*-jainil4.vercel.app',
    'http://localhost:5173',
  ]);

  assert.equal(isOriginAllowed('https://yapster.vercel.app', origins), true);
  assert.equal(isOriginAllowed('https://yapster-git-main-jainil4.vercel.app', origins), true);
  assert.equal(isOriginAllowed('http://localhost:5173/', origins), true);
  assert.equal(isOriginAllowed(undefined, origins), true);
  assert.equal(isOriginAllowed('https://evil.example.com', origins), false);
  assert.equal(isOriginAllowed('https://yapster-git-main-jainil4.vercel.app.evil.com', origins), false);
  assert.equal(isOriginAllowed('https://any.example.com', getAllowedOrigins('*')), true);
});

test('validateProductionEnv enforces MONGODB_URI and JWT_SECRET only in production', () => {
  const prevEnv = process.env.NODE_ENV;
  const prevMongo = process.env.MONGODB_URI;
  const prevSecret = process.env.JWT_SECRET;

  try {
    process.env.NODE_ENV = 'test';
    delete process.env.MONGODB_URI;
    delete process.env.JWT_SECRET;
    assert.deepEqual(validateProductionEnv(), { valid: true, missing: [] });

    process.env.NODE_ENV = 'production';
    assert.throws(() => validateProductionEnv(), /MONGODB_URI, JWT_SECRET/);

    process.env.MONGODB_URI = 'mongodb+srv://user:pass@cluster.mongodb.net/yapster';
    process.env.JWT_SECRET = 'super-secure-random-key';
    assert.deepEqual(validateProductionEnv(), { valid: true, missing: [] });
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevMongo === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = prevMongo;
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  }
});
