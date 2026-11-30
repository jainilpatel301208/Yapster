import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMessageTime, getMemberCount, getUserInitials } from '../src/utils/format.js';

test('getUserInitials handles single, multi-part, and empty usernames', () => {
  assert.equal(getUserInitials('jainil'), 'JA');
  assert.equal(getUserInitials('alex_dev'), 'AD');
  assert.equal(getUserInitials('@dev.squad'), 'DS');
  assert.equal(getUserInitials(''), '?');
});

test('getMemberCount derives count from members array or numeric fallback', () => {
  assert.equal(getMemberCount({ members: ['u1', 'u2', 'u3'] }), 3);
  assert.equal(getMemberCount({ memberCount: 7 }), 7);
  assert.equal(getMemberCount(null), 0);
});

test('formatMessageTime handles invalid and valid timestamps', () => {
  assert.equal(formatMessageTime(''), '');
  assert.equal(formatMessageTime('not-a-date'), '');
  const formatted = formatMessageTime(new Date().toISOString());
  assert.ok(formatted.length > 0);
});
