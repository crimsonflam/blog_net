// ============================================================================
//  ArticleDetailPage
// ----------------------------------------------------------------------------
//  Shows one article + a like button + comment tree + new-comment form.
//
//  Re-fetch strategy:
//   - After ANY mutation (post comment / post reply / vote / delete) we call
//     loadArticle() which refreshes the full DTO. This is the simplest
//     consistent way to keep the tree, scores and like state in sync.
//     For a higher-traffic app you'd prefer optimistic updates per item.
// ============================================================================

import { useCallback, useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { api, apiBaseUrl } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import CommentItem from '../components/CommentItem.jsx'

// We compare on @username (public handle) now that user profiles use it.

export default function ArticleDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isAuthenticated, token, userName } = useAuth()

  const [article, setArticle] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [commentBody, setCommentBody] = useState('')
  const [posting, setPosting] = useState(false)
  const [postError, setPostError] = useState('')

  const loadArticle = useCallback(async () => {
    try {
      const data = await api.get(`/api/articles/${id}`, token)
      setArticle(data)
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [id, token])

  useEffect(() => { loadArticle() }, [loadArticle])

  // ---------------------------------------------------------- actions
  async function toggleLike() {
    if (!isAuthenticated) return navigate('/login')
    try {
      const res = await api.post(`/api/articles/${id}/like`, null, token)
      // Update only the affected fields rather than re-fetch the whole tree.
      setArticle((a) => a && { ...a, likedByMe: res.liked, likeCount: res.likeCount })
    } catch (e) {
      alert('Like failed: ' + e.message)
    }
  }

  async function handleDeleteArticle() {
    if (!confirm('Delete this article? This cannot be undone.')) return
    try {
      await api.delete(`/api/articles/${id}`, token)
      navigate('/articles')
    } catch (e) {
      alert('Delete failed: ' + e.message)
    }
  }

  async function postComment(e) {
    e.preventDefault()
    if (!commentBody.trim()) return
    setPosting(true); setPostError('')
    try {
      await api.post('/api/comments', {
        articleId: Number(id),
        parentCommentId: null,
        body: commentBody,
      }, token)
      setCommentBody('')
      await loadArticle()
    } catch (e) {
      setPostError(e.message)
    } finally {
      setPosting(false)
    }
  }

  // -------------------------------------------------------------- render
  if (loading) return <p className="text-gray-500">Loading...</p>
  if (error)   return <p className="text-red-600">Error: {error}</p>
  if (!article) return null

  const isAuthor = userName === article.author.userName

  return (
    <article>
      <h1 className="text-3xl font-bold mb-2">{article.title}</h1>
      <p className="text-sm text-gray-500 mb-1">
        by @{article.author.userName} · {new Date(article.createdAt).toLocaleString()}
        {article.updatedAt && (
          <em> · updated {new Date(article.updatedAt).toLocaleString()}</em>
        )}
      </p>

      <div className="flex items-center gap-3 my-3">
        <button
          onClick={toggleLike}
          className={`px-3 py-1.5 rounded-md text-sm font-medium border transition ${
            article.likedByMe
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
          }`}
        >
          {article.likedByMe ? '♥ Liked' : '♡ Like'} · {article.likeCount}
        </button>

        {isAuthor && (
          <>
            <Link to={`/articles/${article.id}/edit`}
                  className="bg-amber-500 text-white px-3 py-1.5 rounded text-sm hover:bg-amber-600">
              Edit
            </Link>
            <button onClick={handleDeleteArticle}
                    className="bg-red-600 text-white px-3 py-1.5 rounded text-sm hover:bg-red-700">
              Delete
            </button>
          </>
        )}
      </div>

      <div className="whitespace-pre-line text-gray-800 my-6">{article.content}</div>

      {/* Optional cover image at the END of the content, per spec */}
      {article.imageUrl && (
        <figure className="my-6">
          <img
            src={`${apiBaseUrl}${article.imageUrl}`}
            alt="Article illustration"
            className="rounded-lg max-h-[480px] w-auto mx-auto"
          />
        </figure>
      )}

      <hr className="my-6" />

      <section>
        <h2 className="text-xl font-semibold mb-4">
          Comments ({countAll(article.comments)})
        </h2>

        {article.comments.length === 0 && (
          <p className="text-gray-500 mb-4">No comments yet.</p>
        )}

        {article.comments.map((c) => (
          <CommentItem
            key={c.id}
            comment={c}
            onReplyCreated={loadArticle}
            onCommentDeleted={loadArticle}
          />
        ))}

        {isAuthenticated ? (
          <form onSubmit={postComment} className="mt-4 space-y-2">
            <textarea
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              required
              maxLength={1000}
              rows={3}
              placeholder="Your comment..."
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {postError && <p className="text-sm text-red-600">{postError}</p>}
            <button
              type="submit"
              disabled={posting}
              className="bg-indigo-600 text-white px-4 py-2 rounded-md font-medium hover:bg-indigo-700 disabled:opacity-50"
            >
              {posting ? 'Posting...' : 'Publish comment'}
            </button>
          </form>
        ) : (
          <p className="text-sm text-gray-600">
            <Link to="/login" className="text-indigo-600 hover:underline">Log in</Link>
            {' '}to leave a comment.
          </p>
        )}
      </section>

      <p className="mt-8">
        <Link to="/articles" className="text-indigo-600 hover:underline">← Back to list</Link>
      </p>
    </article>
  )
}

// Walks the comment tree summing one for every node + its replies recursively.
function countAll(comments) {
  return comments.reduce((sum, c) => sum + 1 + countAll(c.replies ?? []), 0)
}
