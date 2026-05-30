// ============================================================================
//  AuthContext — global "current user" state + token lifecycle
// ----------------------------------------------------------------------------
//  State exposed to consumers:
//   - token              : current bearer (access) token
//   - user               : { id, email, userName, isActive, role } from /me
//   - email              : convenience alias of user.email
//   - userName           : convenience alias of user.userName (the @handle)
//   - isAuthenticated    : token AND user are loaded
//   - isAdmin            : role is "Admin" OR "SuperAdmin"
//   - isSuperAdmin       : role is "SuperAdmin"
//   - loadingMe          : true while we re-fetch /me on app boot
//
//  Token persistence model:
//   - access + refresh tokens are kept in localStorage so a page refresh
//     does NOT log the user out (this fixes the "refresh = bounced to login"
//     bug described in the follow-up spec).
//   - On every request the api/client.js helper attaches the access token.
//   - When the API returns 401, api/client.js calls our `tryRefresh()` ONCE.
//     That hits POST /refresh on Identity's endpoint, gets a brand new pair,
//     stores them, and the original request is retried with the fresh token.
//   - Only if the refresh ALSO fails do we clear state and bounce to /login.
//
//  Why these two tokens are stored in localStorage (vs httpOnly cookie):
//   - localStorage is simpler and visible during teaching.
//   - For a hardened production app, prefer httpOnly cookies + CSRF tokens.
// ============================================================================

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { api, setUnauthorizedHandler, setTokenRefresher } from '../api/client.js'

const AuthContext = createContext(null)
const ACCESS_KEY  = 'projblog.accessToken'
const REFRESH_KEY = 'projblog.refreshToken'

export function AuthProvider({ children }) {
  // Read any cached tokens on first render.
  const [token, setTokenState] = useState(() => localStorage.getItem(ACCESS_KEY))
  // We keep refresh token in a ref AND state so the refresher closure
  // always has the latest value without re-creating itself.
  const refreshTokenRef = useRef(localStorage.getItem(REFRESH_KEY))

  const [user, setUser] = useState(null)
  const [loadingMe, setLoadingMe] = useState(!!token)

  // ------------------------------------------------------------- helpers
  const setTokens = useCallback((access, refresh) => {
    if (access)  localStorage.setItem(ACCESS_KEY, access);   else localStorage.removeItem(ACCESS_KEY)
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh); else localStorage.removeItem(REFRESH_KEY)
    refreshTokenRef.current = refresh || null
    setTokenState(access || null)
  }, [])

  const logout = useCallback(() => {
    setTokens(null, null)
    setUser(null)
    setLoadingMe(false)
  }, [setTokens])

  // ---- The refresher passed to api/client.js -----------------------------
  // Returns a fresh access token (and stores both for future calls), or
  // null if the refresh failed (which causes the original 401 to surface).
  const tryRefresh = useCallback(async () => {
    const rt = refreshTokenRef.current
    if (!rt) return null
    try {
      // Identity's /refresh endpoint accepts { refreshToken } and returns
      // a brand-new token bundle. We never call it with our request helper
      // (would loop on 401) — use raw fetch instead.
      const res = await fetch('http://localhost:5104/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: rt }),
      })
      if (!res.ok) return null
      const bundle = await res.json()
      setTokens(bundle.accessToken, bundle.refreshToken)
      return bundle.accessToken
    } catch { return null }
  }, [setTokens])

  // Register globals ONCE (per logout closure identity change). The handlers
  // close over the most recent logout/tryRefresh.
  useEffect(() => {
    setUnauthorizedHandler(() => logout())
    setTokenRefresher(tryRefresh)
    return () => {
      setUnauthorizedHandler(null)
      setTokenRefresher(null)
    }
  }, [logout, tryRefresh])

  // --------------------------------------------------- re-fetch /me on token
  useEffect(() => {
    if (!token) { setUser(null); setLoadingMe(false); return }
    let cancelled = false
    setLoadingMe(true)
    api.get('/api/auth/me', token)
      .then((me) => { if (!cancelled) setUser(me) })
      .catch(() => {
        // /me failed even after the transparent refresh attempt. Clear state.
        if (!cancelled) logout()
      })
      .finally(() => { if (!cancelled) setLoadingMe(false) })
    return () => { cancelled = true }
  }, [token, logout])

  // -------------------------------------------------------------- public API
  // login(emailOrUserName, password) — accepts either an email or a username.
  // Throws on failure; the error carries .status and .data so the LoginPage
  // can show the right message (e.g. "deactivated").
  const login = useCallback(async (emailOrUserName, password) => {
    const res = await api.post('/api/auth/login', { emailOrUserName, password })
    setTokens(res.accessToken, res.refreshToken)
    // The /me effect above will run because `token` changed.
  }, [setTokens])

  const register = useCallback(async (email, userName, password) => {
    await api.post('/api/auth/register', { email, userName, password })
  }, [])

  const refreshMe = useCallback(async () => {
    if (!token) return
    try { setUser(await api.get('/api/auth/me', token)) } catch { /* no-op */ }
  }, [token])

  const value = {
    token,
    user,
    email:        user?.email ?? null,
    userName:     user?.userName ?? null,
    role:         user?.role ?? null,
    isAuthenticated: !!token && !!user,
    isAdmin:      user?.role === 'Admin' || user?.role === 'SuperAdmin',
    isSuperAdmin: user?.role === 'SuperAdmin',
    loadingMe,
    login, register, logout, refreshMe,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
