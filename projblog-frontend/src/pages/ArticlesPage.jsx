// ============================================================================
//  ArticlesPage — list articles, with sort selector and like count
// ----------------------------------------------------------------------------
//  Sort options:
//   - "new"   : newest first (default)
//   - "likes" : most liked first
//  The selector value is stored in component state. Switching it re-fires
//  the useEffect because we put `sort` in the dependency array.
// ============================================================================

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, apiBaseUrl } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function ArticlesPage() {
  const { isAuthenticated, token } = useAuth()

  const [articles, setArticles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [sort, setSort] = useState('new')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api.get(`/api/articles?sort=${sort}`, token)
      .then((data) => { if (!cancelled) { setArticles(data); setError('') } })
      .catch((e) => { if (!cancelled) setError(e.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [sort, token])

  return (
    <div>
      <div className="flex flex-wrap gap-3 justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">All articles</h1>
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-600">Sort by</label>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="text-sm border border-gray-300 rounded px-2 py-1.5"
          >
            <option value="new">Newest</option>
            <option value="likes">Most liked</option>
          </select>
          {isAuthenticated && (
            <Link
              to="/articles/new"
              className="bg-indigo-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-indigo-700"
            >
              + New
            </Link>
          )}
        </div>
      </div>

      {loading && <p className="text-gray-500">Loading articles...</p>}
      {error && <p className="text-red-600">Error: {error}</p>}
      {!loading && !error && articles.length === 0 && (
        <p className="text-gray-500">No articles yet. Be the first to publish!</p>
      )}

      <ul className="space-y-4">
        {articles.map((a) => (
          <li key={a.id} className="bg-white rounded-lg shadow-sm border border-gray-100 hover:shadow transition overflow-hidden">
            <Link to={`/articles/${a.id}`} className="block">
              {a.imageUrl && (
                <img
                  src={`${apiBaseUrl}${a.imageUrl}`}
                  alt=""
                  className="w-full h-40 object-cover"
                />
              )}
              <div className="p-5">
                <h2 className="text-xl font-semibold text-indigo-700 mb-1">{a.title}</h2>
                <p className="text-sm text-gray-500 mb-2">
                  by @{a.author.userName}
                  {' · '}
                  {new Date(a.createdAt).toLocaleString()}
                  {' · '}
                  💬 {a.commentCount}
                  {' · '}
                  <span className={a.likedByMe ? 'text-red-600 font-semibold' : ''}>♥ {a.likeCount}</span>
                </p>
                <p className="text-gray-700 whitespace-pre-line">{a.excerpt}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
