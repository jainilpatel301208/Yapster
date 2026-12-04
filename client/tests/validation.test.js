import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRoomSlug,
  validateLoginForm,
  validateMessageContent,
  validateRoomForm,
  validateSignupForm,
} from '../src/utils/validation.js';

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

test('validateRoomForm normalizes slug and enforces create/edit limits', () => {
  assert.equal(normalizeRoomSlug('  Dev Squad  '), 'dev-squad');

  const invalid = validateRoomForm({ name: 'a', displayName: 'x'.repeat(51) });
  assert.equal(invalid.name, 'Room name must be at least 2 characters.');
  assert.equal(invalid.displayName, 'Display name cannot exceed 50 characters.');

  const invalidChars = validateRoomForm({ name: 'dev_squad!' });
  assert.equal(invalidChars.name, 'Use only lowercase letters, numbers, and hyphens.');

  const validCreate = validateRoomForm({ name: 'Dev Squad', topic: 'React' });
  assert.deepEqual(validCreate, {});

  const validEdit = validateRoomForm({ name: '', displayName: 'Updated' }, { isEdit: true });
  assert.deepEqual(validEdit, {});
});

test('validateSignupForm rejects whitespace-only and oversized passwords', () => {
  const wsErrors = validateSignupForm({
    username: 'jainil_dev',
    email: 'jainil@college.edu',
    password: '      ',
    confirmPassword: '      ',
  });
  assert.equal(wsErrors.password, 'Password cannot be whitespace only.');

  const longPw = 'a'.repeat(129);
  const longErrors = validateSignupForm({
    username: 'jainil_dev',
    email: 'jainil@college.edu',
    password: longPw,
    confirmPassword: longPw,
  });
  assert.equal(longErrors.password, 'Password cannot exceed 128 characters.');
});

test('validateMessageContent rejects empty or oversized messages', () => {
  assert.equal(validateMessageContent('   '), 'Please type a message before sending.');
  assert.equal(validateMessageContent('a'.repeat(2001)), 'Message cannot exceed 2000 characters.');
  assert.equal(validateMessageContent('Hello squad!'), '');
});
