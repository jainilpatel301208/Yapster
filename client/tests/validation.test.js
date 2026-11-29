import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLoginForm, validateSignupForm } from '../src/utils/validation.js';

test('validateLoginForm rejects empty identifier and password', () => {
  const errors = validateLoginForm({ identifier: '   ', password: '' });
  assert.equal(errors.identifier, 'Please enter your email or username.');
  assert.equal(errors.password, 'Please enter your password.');
});

test('validateLoginForm accepts valid credentials', () => {
  const errors = validateLoginForm({
    identifier: 'jainil@college.edu',
    password: 'secret123',
  });
  assert.deepEqual(errors, {});
});

test('validateSignupForm enforces username, email, password, and confirmation rules', () => {
  const errors = validateSignupForm({
    username: 'ab!',
    email: 'not-an-email',
    password: '123',
    confirmPassword: '456',
  });

  assert.equal(errors.username, 'Only letters, numbers, and underscores are allowed.');
  assert.equal(errors.email, 'Please enter a valid email address.');
  assert.equal(errors.password, 'Password must be at least 6 characters long.');
  assert.equal(errors.confirmPassword, 'Passwords do not match.');
});

test('validateSignupForm accepts valid signup payload', () => {
  const errors = validateSignupForm({
    username: 'jainil_dev',
    email: 'jainil@college.edu',
    password: 'password123',
    confirmPassword: 'password123',
  });
  assert.deepEqual(errors, {});
});
