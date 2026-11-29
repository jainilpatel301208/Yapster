const USERNAME_REGEX = /^[a-zA-Z0-9_]+$/;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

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
  } else if (password.length < 6) {
    errors.password = 'Password must be at least 6 characters long.';
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
}
