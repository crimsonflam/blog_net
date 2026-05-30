// ============================================================================
//  CommentItem — one comment + its replies + vote controls + reply form
// ----------------------------------------------------------------------------
//  Recursive component: each item may render its replies by calling
//  CommentItem on each child. Visual indentation is capped at depth 2 to
//  stay readable on mobile, but the data model supports arbitrary depth.
//
//  Reply-to indicator (follow-up Feature 1):
//   - Replies (parentCommentId != null) show "replied to @username".
//   - Clicking it scrolls to the parent comment (using a stable DOM id
//     "comment-<id>") and flashes a yellow highlight for 1.5 seconds so
//     the eye finds it.
//
//  Score / vote state is held locally so vote clicks update immediately
//  without re-fetching the article. A useEffect keeps the local state in
//  sync if the parent re-fetches and passes a fresh `comment` prop.
// ============================================================================

import { useEffect, useState } from 'react'
import { api } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function CommentItem({
  comment,
  depth = 0,
  onReplyCreated,
  onCommentDeleted,
}) {
  const { isAuthenticated, token, userName } = useAuth()

  const [score, setScore] = useState(comment.score)
  const [myVote, setMyVote] = useState(comment.myVote ?? null)

  // Keep local state in sync when the parent re-fetches (e.g. after a reply).
  useEffect(() => {
    setScore(comment.score)
    setMyVote(comment.myVote ?? null)
  }, [comment.score, comment.myVote])

  const [replying, setReplying] = useState(false)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // "Mine" is the author check that decides whether to show the Delete button.
  // We compare on the public @username from /me — that's what AuthorDto.userName carries.
  const isMine = userName && userName === comment.author.userName

  const indentClass = depth >= 2
    ? 'ml-0'
    : ['', 'ml-6 border-l border-gray-200 pl-3', 'ml-10'][depth]

  async function castVote(value) {
    if (!isAuthenticated) return
    const target = myVote === value ? 0 : value
    try {
      const res = await api.post(`/api/comments/${comment.id}/vote`, { value: target }, token)
      setScore(res.score)
      setMyVote(res.myVote ?? null)
    } catch (e) {
      setError(e.message)
    }
  }

  async function submitReply(e) {
    e.preventDefault()
    if (!draft.trim()) return
    setBusy(true); setError('')
    try {
      await api.post('/api/comments', {
        articleId: comment.articleId,
        parentCommentId: comment.id,
        body: draft,
      }, token)
      setDraft('')
      setReplying(false)
      onReplyCreated?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function deleteSelf() {
    if (!confirm('Delete this comment? Replies will be deleted too.')) return
    try {
      await api.delete(`/api/comments/${comment.id}`, token)
      onCommentDeleted?.()
    } catch (e) {
      alert('Delete failed: ' + e.message)
    }
  }

  // Smooth-scroll to parent comment + flash highlight.
  function scrollToParent() {
    if (!comment.parentCommentId) return
    const el = document.getElementById(`comment-${comment.parentCommentId}`)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.classList.add('ring-2', 'ring-amber-400')
    setTimeout(() => el.classList.remove('ring-2', 'ring-amber-400'), 1500)
  }

  return (
    <div className={`${indentClass} mb-3`}>
      {/* Stable DOM id so scrollToParent can find us */}
      <div
        id={`comment-${comment.id}`}
        className="bg-white p-3 rounded-md border border-gray-100 flex gap-3 transition"
      >
        {/* Vote column */}
        <div className="flex flex-col items-center min-w-[28px] select-none">
          <button
            onClick={() => castVote(1)}
            disabled={!isAuthenticated}
            title={isAuthenticated ? 'Upvote' : 'Log in to vote'}
            className={`text-lg leading-none ${myVote === 1 ? 'text-indigo-600' : 'text-gray-400 hover:text-gray-700'}`}
          >▲</button>
          <span className={`text-sm font-semibold ${score > 0 ? 'text-indigo-700' : score < 0 ? 'text-red-600' : 'text-gray-500'}`}>
            {score}
          </span>
          <button
            onClick={() => castVote(-1)}
            disabled={!isAuthenticated}
            title={isAuthenticated ? 'Downvote' : 'Log in to vote'}
            className={`text-lg leading-none ${myVote === -1 ? 'text-red-600' : 'text-gray-400 hover:text-gray-700'}`}
          >▼</button>
        </div>

        {/* Body column */}
        <div className="flex-1 min-w-0">
          {/* Author line — and, for replies, "replied to @username" */}
          <div className="text-xs text-gray-500 mb-1">
            <strong className="text-gray-800">@{comment.author.userName}</strong>
            {' · '}
            {new Date(comment.createdAt).toLocaleString()}
            {comment.replyToAuthorName && (
              <>
                {' · '}
                <button
                  onClick={scrollToParent}
                  className="text-gray-500 italic hover:text-indigo-600 hover:underline"
                  title="Jump to original comment"
                >
                  replied to @{comment.replyToAuthorName}
                </button>
              </>
            )}
          </div>

          <p className="whitespace-pre-line text-gray-800 break-words">{comment.body}</p>

          <div className="flex flex-wrap items-center gap-3 mt-2 text-xs">
            {isAuthenticated && (
              <button
                onClick={() => setReplying((v) => !v)}
                className="text-indigo-600 hover:underline"
              >
                {replying ? 'Cancel' : 'Reply'}
              </button>
            )}
            {isMine && (
              <button onClick={deleteSelf} className="text-red-600 hover:underline">
                Delete
              </button>
            )}
            {error && <span className="text-red-600">{error}</span>}
          </div>

          {replying && (
            <form onSubmit={submitReply} className="mt-2 space-y-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={2}
                maxLength={1000}
                placeholder={`Reply to @${comment.author.userName}…`}
                className="w-full text-sm px-2 py-1.5 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
              <button
                type="submit"
                disabled={busy}
                className="text-xs bg-indigo-600 text-white px-3 py-1.5 rounded hover:bg-indigo-700 disabled:opacity-50"
              >
                {busy ? 'Posting…' : 'Post reply'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Recursive children */}
      {comment.replies?.length > 0 && (
        <div className="mt-2">
          {comment.replies.map((r) => (
            <CommentItem
              key={r.id}
              comment={r}
              depth={depth + 1}
              onReplyCreated={onReplyCreated}
              onCommentDeleted={onCommentDeleted}
            />
          ))}
        </div>
      )}
    </div>
  )
}
