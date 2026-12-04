const USERNAME_REGEX = /^[a-zA-Z0-9_]+$/;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const ROOM_SLUG_REGEX = /^[a-z0-9-]+$/;

/**
 * Normalize a room name into a lowercase hyphenated slug matching backend Room rules.
 * @param {string} value
 * @returns {string}
 */
export function normalizeRoomSlug(value) {
  return (value || '').trim().toLowerCase().replace(/\s+/g, '-');
}

/**
 * Validate login form inputs.
 * @param {{ identifier: string, password: string }} values
 * @returns {{ identifier?: string, password?: string }}
 */
export function validateLoginForm(values) {
  const errors = {};
  const identifier = (values.identifier || '').trim();
  const password = values.password || '';

  if (!identifier) {
    errors.identifier = 'Please enter your email or username.';
  }

  if (!password) {
    errors.password = 'Please enter your password.';
  }

  return errors;
}

/**
 * Validate signup form inputs matching backend User model & authController rules.
 * @param {{ username: string, email: string, password: string, confirmPassword: string }} values
 * @returns {{ username?: string, email?: string, password?: string, confirmPassword?: string }}
 */
export function validateSignupForm(values) {
  const errors = {};
  const username = (values.username || '').trim();
  const email = (values.email || '').trim();
  const password = values.password || '';
  const confirmPassword = values.confirmPassword || '';

  if (!username) {
    errors.username = 'Username is required.';
  } else if (username.length < 3) {
    errors.username = 'Username must be at least 3 characters long.';
  } else if (username.length > 30) {
    errors.username = 'Username cannot exceed 30 characters.';
  } else if (!USERNAME_REGEX.test(username)) {
    errors.username = 'Only letters, numbers, and underscores are allowed.';
  }

  if (!email) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!password) {
    errors.password = 'Password is required.';
  } else if (!password.trim()) {
    errors.password = 'Password cannot be whitespace only.';
  } else if (password.length < 6) {
    errors.password = 'Password must be at least 6 characters long.';
  } else if (password.length > 128) {
    errors.password = 'Password cannot exceed 128 characters.';
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
}

/**
 * Validate create/edit room form inputs matching backend Room model rules.
 * @param {{ name?: string, displayName?: string, description?: string, topic?: string }} values
 * @param {{ isEdit?: boolean }} [options]
 */
export function validateRoomForm(values, { isEdit = false } = {}) {
  const errors = {};

  if (!isEdit) {
    const slug = normalizeRoomSlug(values.name);
    if (!slug) {
      errors.name = 'Room name is required (e.g. dev-squad).';
    } else if (slug.length < 2) {
      errors.name = 'Room name must be at least 2 characters.';
    } else if (slug.length > 40) {
      errors.name = 'Room name cannot exceed 40 characters.';
    } else if (!ROOM_SLUG_REGEX.test(slug)) {
      errors.name = 'Use only lowercase letters, numbers, and hyphens.';
    }
  }

  const displayName = (values.displayName || '').trim();
  if (displayName.length > 50) {
    errors.displayName = 'Display name cannot exceed 50 characters.';
  }

  const topic = (values.topic || '').trim();
  if (topic.length > 120) {
    errors.topic = 'Topic cannot exceed 120 characters.';
  }

  const description = (values.description || '').trim();
  if (description.length > 250) {
    errors.description = 'Description cannot exceed 250 characters.';
  }

  return errors;
}

/**
 * Validate message composer input matching backend Message model rules.
 * @param {string} content
 * @returns {string} Error message or empty string when valid.
 */
export function validateMessageContent(content) {
  const trimmed = (content || '').trim();
  if (!trimmed) {
    return 'Please type a message before sending.';
  }
  if (trimmed.length > 2000) {
    return 'Message cannot exceed 2000 characters.';
  }
  return '';
}
