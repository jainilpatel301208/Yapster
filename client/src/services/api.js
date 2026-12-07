const TOKEN_KEY = 'yapster_token';

function getApiBaseUrl() {
  const envUrl =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_API_URL
      : '';
  return (envUrl || '').replace(/\/$/, '');
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

function isRemoteBrowserWithLocalApi(baseUrl) {
  if (typeof window === 'undefined' || !window.location?.hostname) return false;
  const pageHost = window.location.hostname;
  const isLocalPage = pageHost === 'localhost' || pageHost === '127.0.0.1';
  if (isLocalPage) return false;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(baseUrl);
}

/**
 * Perform a JSON HTTP request against the Yapster backend API.
 * Automatically attaches Bearer token when available.
 */
export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, token = getStoredToken(), headers = {} } = options;
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${path}`;

  const requestHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    const message = isRemoteBrowserWithLocalApi(baseUrl)
      ? 'Yapster is pointing to localhost instead of the live backend. Set VITE_API_URL in Vercel and redeploy.'
      : 'Unable to reach the Yapster server. Please check your connection, CORS settings, or backend status.';
    throw new ApiError(message, 0);
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else if (response.ok && contentType.includes('text/html')) {
    throw new ApiError(
      'Received HTML instead of JSON from the API. Check that VITE_API_URL is configured and redeployed.',
      response.status || 502
    );
  }

  if (!response.ok) {
    const message =
      (data && data.message) || `Request failed with status ${response.status}.`;
    throw new ApiError(message, response.status, data);
  }

  return data;
}

export const authApi = {
  signup: ({ username, email, password }) =>
    apiRequest('/api/auth/signup', {
      method: 'POST',
      body: { username, email, password },
      token: null,
    }),

  login: ({ identifier, password }) =>
    apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: identifier, password },
      token: null,
    }),

  getMe: (token) =>
    apiRequest('/api/auth/me', {
      method: 'GET',
      token,
    }),
};

export const healthApi = {
  check: () =>
    apiRequest('/health', {
      method: 'GET',
      token: null,
    }),
};

function buildQueryString(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    query.set(key, String(value));
  });
  const serialized = query.toString();
  return serialized ? `?${serialized}` : '';
}

export const roomsApi = {
  list: ({ search, isPrivate, page, limit } = {}) => {
    const trimmedSearch = typeof search === 'string' ? search.trim() : '';
    const privacyParam =
      typeof isPrivate === 'boolean'
        ? String(isPrivate)
        : isPrivate === 'true' || isPrivate === 'false'
          ? isPrivate
          : undefined;

    const qs = buildQueryString({
      search: trimmedSearch || undefined,
      isPrivate: privacyParam,
      page,
      limit,
    });
    return apiRequest(`/api/rooms${qs}`, { method: 'GET' });
  },

  getById: (roomId) =>
    apiRequest(`/api/rooms/${encodeURIComponent(roomId)}`, { method: 'GET' }),

  create: ({ name, displayName, description, topic, isPrivate }) =>
    apiRequest('/api/rooms', {
      method: 'POST',
      body: { name, displayName, description, topic, isPrivate: Boolean(isPrivate) },
    }),

  update: (roomId, { displayName, description, topic, isPrivate }) =>
    apiRequest(`/api/rooms/${encodeURIComponent(roomId)}`, {
      method: 'PUT',
      body: { displayName, description, topic, isPrivate: Boolean(isPrivate) },
    }),

  remove: (roomId) =>
    apiRequest(`/api/rooms/${encodeURIComponent(roomId)}`, {
      method: 'DELETE',
    }),

  addMember: (roomId, { identifier }) =>
    apiRequest(`/api/rooms/${encodeURIComponent(roomId)}/members`, {
      method: 'POST',
      body: { identifier },
    }),
};

export const messagesApi = {
  list: (roomId, { search, page, limit } = {}) => {
    const trimmedSearch = typeof search === 'string' ? search.trim() : '';
    const qs = buildQueryString({
      search: trimmedSearch || undefined,
      page,
      limit,
    });
    return apiRequest(`/api/rooms/${encodeURIComponent(roomId)}/messages${qs}`, {
      method: 'GET',
    });
  },

  send: (roomId, { content, messageType = 'text' }) =>
    apiRequest(`/api/rooms/${encodeURIComponent(roomId)}/messages`, {
      method: 'POST',
      body: { content, messageType },
    }),
};
