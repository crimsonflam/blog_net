// ============================================================================
//  NotificationsPage — list + individual mark-read + clear-all
// ----------------------------------------------------------------------------
//  Follow-up Feature 4 behaviour:
//   - Badge in the navbar shows UNREAD count only (the useNotifications hook
//     polls /api/notifications/unread-count every 30s, and we call refresh()
//     locally after each mutation for instant feedback).
//   - Clicking an UNREAD notification marks it as read (POST /:id/mark-read).
//     Both the per-item style AND the badge update immediately.
//   - Read notifications stay visible (greyed out) — users can see history.
//   - "Clear all" marks every notification as read (POST /mark-all-read).
//     We show a 2-second success banner: "All notifications cleared".
//
//  We do NOT bulk auto-mark-read on mount — the spec wants explicit per-item
//  click. Auto-marking would make the read/unread distinction meaningless.
// ============================================================================

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useNotifications } from '../context/useNotifications.js'

// Human-readable verb for each notification type from the backend enum.
const TYPE_LABEL = {
  CommentOnYourArticle: 'commented on your article',
  ReplyToYourComment:   'replied to your comment',
  VoteOnYourComment:    'voted on your comment',
  LikeOnYourArticle:    'liked your article',
}

export default function NotificationsPage() {
  const { token } = useAuth()
  const { refresh } = useNotifications()

  const [items, setItems]   = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError]   = useState('')
  const [banner, setBanner] = useState('')

  // Load (or reload) the list.
  async function load() {
    try {
      const data = await api.get('/api/notifications', token)
      setItems(data)
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() /* eslint-disable-line */ }, [token])

  // Mark a single notification as read AND update local state in place so
  // the user sees the colour change without a re-fetch round-trip.
  async function markRead(id) {
    // Optimistic: flip the local row first, then call API. Roll back on error.
    setItems((prev) => prev.map((n) => n.id === id ? { ...n, isRead: true } : n))
    try {
      await api.post(`/api/notifications/${id}/mark-read`, null, token)
      refresh()      // tells the navbar bell to drop its badge by 1
    } catch (e) {
      // Roll back the optimistic update if the server complained.
      setItems((prev) => prev.map((n) => n.id === id ? { ...n, isRead: false } : n))
      alert('Could not mark as read: ' + e.message)
    }
  }

  // "Clear all" = mark everything read (per spec: keep them visible as history).
  async function clearAll() {
    if (items.length === 0) return
    try {
      await api.post('/api/notifications/mark-all-read', null, token)
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })))
      refresh()
      setBanner('All notifications cleared')
      setTimeout(() => setBanner(''), 2000)
    } catch (e) {
      alert('Clear failed: ' + e.message)
    }
  }

  // We render the same <li> for both read and unread, switching only the
  // styles. Read items get muted colour + lighter weight; unread keep the
  // indigo background so they stand out.
  if (loading) return <p className="text-gray-500">Loading…</p>

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">Notifications</h1>
        {items.length > 0 && items.some((n) => !n.isRead) && (
          <button
            onClick={clearAll}
            className="text-sm text-red-600 hover:underline"
          >
            Clear all
          </button>
        )}
      </div>

      {banner && (
        <div className="mb-3 bg-green-50 border border-green-200 text-green-800 text-sm px-3 py-2 rounded">
          {banner}
        </div>
      )}

      {error && <p className="text-red-600 mb-3">{error}</p>}

      {items.length === 0 ? (
        <p className="text-gray-500">No notifications.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((n) => {
            const body = (
              <>
                <div className={`text-sm ${n.isRead ? 'text-gray-500' : 'text-gray-800 font-medium'}`}>
                  <strong>@{n.actorUserName}</strong>{' '}
                  {TYPE_LABEL[n.type] ?? n.type}
                  {n.articleId && n.articleTitle && (
                    <>
                      {': '}
                      <Link
                        to={`/articles/${n.articleId}`}
                        onClick={() => !n.isRead && markRead(n.id)}
                        className="text-indigo-600 hover:underline"
                      >
                        {n.articleTitle}
                      </Link>
                    </>
                  )}
                </div>
                <div className="text-xs text-gray-400 mt-1">
                  {new Date(n.createdAt).toLocaleString()}
                </div>
              </>
            )

            // Whole row clickable when unread; toggles to read state in place.
            // For read items we still want the article link to work, but no
            // mark-read side effect — using a div with onClick when unread,
            // and a non-clickable wrapper when already read.
            return (
              <li
                key={n.id}
                onClick={() => !n.isRead && markRead(n.id)}
                className={`p-3 rounded-md border transition cursor-pointer ${
                  n.isRead
                    ? 'bg-white border-gray-100 cursor-default'
                    : 'bg-indigo-50 border-indigo-100 hover:bg-indigo-100'
                }`}
              >
                {body}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
