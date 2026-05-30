// ============================================================================
//  api/client.js — central HTTP helper
// ----------------------------------------------------------------------------
//  Three call shapes are supported:
//   1. JSON request:  api.post('/api/articles', { title, content }, token)
//   2. File upload:   api.upload('/api/uploads/image', formData, token)
//   3. No body:       api.get(...) / api.delete(...)
//
//  Cross-cutting concerns we centralise here:
//   - prepend the API base URL
//   - attach the Bearer token when given
//   - parse JSON / handle 204 No Content
//   - turn non-2xx responses into thrown Error objects with `.status` and
//     `.data` so callers can `catch (e) { e.status === 401 ? ... }`
//
//  Refresh-token handling (transparent to callers):
//   - AuthContext registers a token refresher via `setTokenRefresher`.
//   - If a request gets 401 AND we have a refresher AND we haven't already
//     retried, we ask the refresher for a fresh access token, then replay
//     the same request once. Only if the refresh fails do we surface 401.
//   - This is what stops "refresh the page after an hour → bounced to login"
//     — the token-refresh round-trip happens silently on the very next call.
//
//  Global 401 hook:
//   - AuthContext also registers an `onUnauthorized` handler that runs ONLY
//     when refresh fails (or no refresher is set). It clears the local
//     session and bounces to /login.
// ============================================================================

const BASE_URL = 'http://localhost:5104'

// Frontend code can subscribe to "server told us we're not allowed".
// We expose a setter rather than coupling to the AuthContext directly to
// keep this file dependency-free.
let onUnauthorized = null
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler
}

// AuthContext provides this: an async () => string | null that returns a
// fresh access token (or null on failure). We call it at most once per request.
let tokenRefresher = null
export function setTokenRefresher(fn) {
  tokenRefresher = fn
}

async function doFetch(path, headers, finalBody, method) {
  let res
  try {
    res = await fetch(`${BASE_URL}${path}`, { method, headers, body: finalBody })
  } catch (networkErr) {
    const err = new Error('Network error — is the API running?')
    err.cause = networkErr
    err.status = 0
    throw err
  }
  return res
}

async function request(path, { method = 'GET', body, token, formData } = {}, _isRetry = false) {
  const headers = {}
  let finalBody
  if (formData) {
    finalBody = formData
  } else if (body !== undefined && body !== null) {
    finalBody = JSON.stringify(body)
    headers['Content-Type'] = 'application/json'
  }
  if (token) headers['Authorization'] = `Bearer ${token}`

  let res = await doFetch(path, headers, finalBody, method)

  // ---- Transparent token refresh on 401 (only once per call) ------------
  if (res.status === 401 && token && tokenRefresher && !_isRetry) {
    const fresh = await tokenRefresher()
    if (fresh) {
      headers['Authorization'] = `Bearer ${fresh}`
      res = await doFetch(path, headers, finalBody, method)
    }
  }

  if (res.status === 204) return null

  const text = await res.text()
  let data = null
  if (text) {
    try { data = JSON.parse(text) } catch { data = text }
  }

  if (!res.ok) {
    // Tell the global handler the session is dead (refresh already failed
    // above if it was going to help us). For non-401 errors we don't bother.
    if (res.status === 401 && typeof onUnauthorized === 'function') {
      try { onUnauthorized() } catch { /* never break the caller */ }
    }
    const msg = data?.title || data?.error || data?.detail || `HTTP ${res.status}`
    const err = new Error(msg)
    err.status = res.status
    err.data = data
    throw err
  }

  return data
}

export const api = {
  get:    (path, token)             => request(path, { token }),
  post:   (path, body, token)       => request(path, { method: 'POST',   body, token }),
  put:    (path, body, token)       => request(path, { method: 'PUT',    body, token }),
  patch:  (path, body, token)       => request(path, { method: 'PATCH',  body, token }),
  delete: (path, token)             => request(path, { method: 'DELETE', token }),
  upload: (path, formData, token)   => request(path, { method: 'POST',   formData, token }),
}

// Exposed so components can build full URLs for static assets (uploaded images).
export const apiBaseUrl = BASE_URL
