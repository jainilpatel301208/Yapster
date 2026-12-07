const DEV_FALLBACK_JWT_SECRET = 'yapster_dev_only_secret_change_in_production';

/**
 * Resolves the JWT signing/verification secret.
 * In production, JWT_SECRET must be explicitly provided via environment variables.
 */
export function getJwtSecret() {
  const configured = typeof process.env.JWT_SECRET === 'string' ? process.env.JWT_SECRET.trim() : '';
  if (configured) {
    return configured;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: JWT_SECRET environment variable is required in production.');
  }

  return DEV_FALLBACK_JWT_SECRET;
}

/**
 * Parses comma-separated CLIENT_URL origins and normalizes trailing slashes.
 * Returns null when unrestricted (development/test default when CLIENT_URL is unset).
 */
export function getAllowedOrigins(rawClientUrl = process.env.CLIENT_URL) {
  if (!rawClientUrl || typeof rawClientUrl !== 'string') {
    return null;
  }

  const list = rawClientUrl
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);

  if (list.length === 0 || list.includes('*')) {
    return null;
  }

  return list;
}

/**
 * Converts an origin pattern (supporting `*` wildcards) into a safe RegExp.
 */
function originPatternToRegex(pattern) {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  const regexBody = escaped.replace(/\*/g, '[a-zA-Z0-9.-]+');
  return new RegExp(`^${regexBody}$`, 'i');
}

/**
 * Checks whether an incoming request Origin is allowed by CLIENT_URL policy.
 * Supports exact origins and `*` wildcard patterns (e.g. `https://yapster-*-user.vercel.app`).
 */
export function isOriginAllowed(origin, allowedOrigins = getAllowedOrigins()) {
  // Allow same-origin / non-browser requests (curl, server health checks, mobile apps)
  if (!origin) return true;
  if (!allowedOrigins) return true;
  const normalized = String(origin).trim().replace(/\/$/, '');
  return allowedOrigins.some((entry) => {
    if (entry === normalized) return true;
    if (entry.includes('*')) {
      return originPatternToRegex(entry).test(normalized);
    }
    return false;
  });
}

/**
 * Express / Socket.io compatible CORS origin callback.
 */
export function createCorsOptions() {
  const allowedOrigins = getAllowedOrigins();
  return {
    origin(origin, callback) {
      if (isOriginAllowed(origin, allowedOrigins)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  };
}

/**
 * Validates required environment variables before starting in production.
 */
export function validateProductionEnv() {
  if (process.env.NODE_ENV !== 'production') {
    return { valid: true, missing: [] };
  }

  const missing = [];
  if (!process.env.MONGODB_URI || !process.env.MONGODB_URI.trim()) {
    missing.push('MONGODB_URI');
  }
  if (!process.env.JWT_SECRET || !process.env.JWT_SECRET.trim()) {
    missing.push('JWT_SECRET');
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required production environment variables: ${missing.join(', ')}`
    );
  }

  return { valid: true, missing: [] };
}
