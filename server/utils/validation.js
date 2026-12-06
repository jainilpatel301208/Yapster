/**
 * Shared backend input validation and sanitization helpers.
 */

const USERNAME_REGEX = /^[a-zA-Z0-9_]+$/;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const ROOM_SLUG_REGEX = /^[a-z0-9-]+$/;

/**
 * Escapes special RegExp characters so user search queries cannot throw
 * invalid-regex 500 errors or trigger ReDoS in MongoDB $regex queries.
 * @param {string} value
 * @returns {string}
 */
export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeRoomSlug(name) {
  return name.trim().toLowerCase().replace(/\s+/g, '-');
}

export function validateSignupInput(body) {
  const { username, email, password } = body || {};

  if (username === undefined || email === undefined || password === undefined) {
    return {
      error: 'Please provide all required fields: username, email, and password.',
    };
  }

  if (
    typeof username !== 'string' ||
    typeof email !== 'string' ||
    typeof password !== 'string'
  ) {
    return {
      error: 'Username, email, and password must be text strings.',
    };
  }

  const trimmedUsername = username.trim().toLowerCase();
  if (trimmedUsername.length < 3) {
    return { error: 'Username must be at least 3 characters long.' };
  }
  if (trimmedUsername.length > 30) {
    return { error: 'Username cannot exceed 30 characters.' };
  }
  if (!USERNAME_REGEX.test(trimmedUsername)) {
    return { error: 'Username can only contain alphanumeric characters and underscores.' };
  }

  const trimmedEmail = email.trim().toLowerCase();
  if (trimmedEmail.length > 254 || !EMAIL_REGEX.test(trimmedEmail)) {
    return { error: 'Please provide a valid email address.' };
  }

  if (!password.trim()) {
    return { error: 'Password cannot be empty or whitespace only.' };
  }
  if (password.length < 6) {
    return { error: 'Password must be at least 6 characters long.' };
  }
  if (password.length > 128) {
    return { error: 'Password cannot exceed 128 characters.' };
  }

  return {
    data: {
      username: trimmedUsername,
      email: trimmedEmail,
      password,
    },
  };
}

export function validateLoginInput(body) {
  const { email, username, password } = body || {};
  const identifier = email !== undefined ? email : username;

  if (identifier === undefined || password === undefined) {
    return { error: 'Please provide email/username and password.' };
  }

  if (typeof identifier !== 'string' || typeof password !== 'string') {
    return { error: 'Email/username and password must be text strings.' };
  }

  const trimmedIdentifier = identifier.trim().toLowerCase();
  if (!trimmedIdentifier || !password) {
    return { error: 'Please provide email/username and password.' };
  }

  return {
    data: {
      identifier: trimmedIdentifier,
      password,
    },
  };
}

function validateOptionalRoomTextFields({ displayName, description, topic }) {
  const cleaned = {};

  if (displayName !== undefined) {
    if (typeof displayName !== 'string') {
      return { error: 'Display name must be a text string.' };
    }
    const trimmed = displayName.trim();
    if (trimmed.length > 50) {
      return { error: 'Display name cannot exceed 50 characters.' };
    }
    cleaned.displayName = trimmed;
  }

  if (description !== undefined) {
    if (typeof description !== 'string') {
      return { error: 'Description must be a text string.' };
    }
    const trimmed = description.trim();
    if (trimmed.length > 250) {
      return { error: 'Description cannot exceed 250 characters.' };
    }
    cleaned.description = trimmed;
  }

  if (topic !== undefined) {
    if (typeof topic !== 'string') {
      return { error: 'Topic must be a text string.' };
    }
    const trimmed = topic.trim();
    if (trimmed.length > 120) {
      return { error: 'Topic cannot exceed 120 characters.' };
    }
    cleaned.topic = trimmed;
  }

  return { data: cleaned };
}

export function validateCreateRoomInput(body) {
  const { name, displayName, description, topic, isPrivate } = body || {};

  if (name === undefined || name === null) {
    return { error: 'Room name is required (e.g. dev-squad, campus-memes).' };
  }
  if (typeof name !== 'string') {
    return { error: 'Room name must be a text string.' };
  }

  const cleanName = normalizeRoomSlug(name);
  if (!cleanName) {
    return { error: 'Room name is required (e.g. dev-squad, campus-memes).' };
  }
  if (cleanName.length < 2) {
    return { error: 'Room name must be at least 2 characters.' };
  }
  if (cleanName.length > 40) {
    return { error: 'Room name cannot exceed 40 characters.' };
  }
  if (!ROOM_SLUG_REGEX.test(cleanName)) {
    return {
      error: 'Room name can only contain lowercase alphanumeric characters and hyphens.',
    };
  }

  if (isPrivate !== undefined && typeof isPrivate !== 'boolean') {
    return { error: 'isPrivate must be a boolean value.' };
  }

  const textValidation = validateOptionalRoomTextFields({ displayName, description, topic });
  if (textValidation.error) {
    return textValidation;
  }

  return {
    data: {
      name: cleanName,
      displayName: textValidation.data.displayName || undefined,
      description: textValidation.data.description || undefined,
      topic: textValidation.data.topic || undefined,
      isPrivate: Boolean(isPrivate),
    },
  };
}

export function validateUpdateRoomInput(body) {
  const { displayName, description, topic, isPrivate } = body || {};

  if (
    displayName === undefined &&
    description === undefined &&
    topic === undefined &&
    isPrivate === undefined
  ) {
    return {
      error: 'Please provide at least one field to update (displayName, description, topic, or isPrivate).',
    };
  }

  if (isPrivate !== undefined && typeof isPrivate !== 'boolean') {
    return { error: 'isPrivate must be a boolean value.' };
  }

  const textValidation = validateOptionalRoomTextFields({ displayName, description, topic });
  if (textValidation.error) {
    return textValidation;
  }

  const data = { ...textValidation.data };
  if (isPrivate !== undefined) {
    data.isPrivate = isPrivate;
  }

  return { data };
}

export function validateAddRoomMemberInput(body) {
  const { identifier, username, email } = body || {};
  const raw = identifier !== undefined ? identifier : username !== undefined ? username : email;

  if (raw === undefined || raw === null) {
    return { error: 'Please enter a username or email to add.' };
  }
  if (typeof raw !== 'string') {
    return { error: 'Username or email must be a text string.' };
  }

  const trimmed = raw.trim().replace(/^@+/, '').toLowerCase();
  if (!trimmed) {
    return { error: 'Please enter a username or email to add.' };
  }
  if (trimmed.length > 254) {
    return { error: 'Username or email cannot exceed 254 characters.' };
  }

  return { data: { identifier: trimmed } };
}
