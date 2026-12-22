// Fetch wrapper: JSON in/out, adds the Bearer token, and turns error responses into Error objects
// carrying the server's message, HTTP status and any field errors.
const TOKEN_KEY = 'signalmap.token';
const BASE = import.meta.env.VITE_API_URL || '';

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

// sessionStorage: the token is gone when the tab closes, and it is never sent automatically like a cookie.
export const tokenStore = {
  get: () => { try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set: (t) => { try { sessionStorage.setItem(TOKEN_KEY, t); } catch { /* storage blocked */ } },
  clear: () => { try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ } },
};

export class ApiError extends Error {
  constructor(message, status, data = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
  get fields() { return this.data.fields || {}; }
}

export async function api(path, { method = 'GET', body, query, signal } = {}) {
  const qs = query ? `?${new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== ''))}` : '';
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${BASE}/api${path}${qs}`, { method, headers, signal, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('Could not reach the server. Check your connection and try again.', 0);
  }
  if (res.status === 204) return null;
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    throw new ApiError(data?.error || `Request failed (${res.status}).`, res.status, data || {});
  }
  return data;
}

/** "Please fix the highlighted fields. Floor must be…" */
export function describeError(err) {
  const fields = err?.data?.fields;
  return fields && Object.keys(fields).length ? `${err.message} ${Object.values(fields).join(' ')}` : err?.message || 'Something went wrong.';
}
