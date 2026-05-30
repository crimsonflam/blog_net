// ============================================================================
//  useNotifications — polling hook for the navbar badge
// ----------------------------------------------------------------------------
//  Returns { unreadCount, refresh }.
//
//  Implementation notes:
//   - Polls every 30 seconds while a token is present. We use setInterval
//     rather than something fancier (SignalR) for simplicity.
//   - We also refetch when the user logs in/out (token change).
//   - The hook is *resilient*: if the request fails (e.g. server down), we
//     silently leave the previous count alone instead of zeroing it.
//   - We expose refresh() so the NotificationsPage can call it after a
//     "mark all read" action to update the badge instantly.
// ============================================================================

import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client.js'
import { useAuth } from './AuthContext.jsx'

const POLL_MS = 10_000

export function useNotifications() {
  const { token, isAuthenticated } = useAuth()
  const [unreadCount, setUnreadCount] = useState(0)

  const refresh = useCallback(async () => {
    if (!token) { setUnreadCount(0); return }
    try {
      const r = await api.get('/api/notifications/unread-count', token)
      setUnreadCount(r.count ?? 0)
    } catch {
      /* keep previous value — don't blank the badge on a transient error */
    }
  }, [token])

  useEffect(() => {
    if (!isAuthenticated) { setUnreadCount(0); return }
    refresh()
    const id = setInterval(refresh, POLL_MS)
    return () => clearInterval(id)
  }, [isAuthenticated, refresh])

  return { unreadCount, refresh }
}
