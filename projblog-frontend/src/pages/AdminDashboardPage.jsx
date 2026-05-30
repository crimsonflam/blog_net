// ============================================================================
//  AdminDashboardPage — role-aware admin UI
// ----------------------------------------------------------------------------
//  Two roles can land here (gated by AdminRoute):
//   - SuperAdmin: sees every control (create user, toggle admin role, etc.)
//   - Admin:      sees only the controls allowed by their tier (manage
//                 regular users, delete blogs, view stats).
//
//  The backend is the source of truth — the UI hides controls the user is
//  not allowed to use, but the API also rejects forbidden actions (403)
//  in case the UI is bypassed.
//
//  Per-row rules implemented client-side (mirroring AdminController.cs):
//   - SuperAdmin's row is read-only (you can't deactivate/demote a super
//     admin from the UI; backend also forbids).
//   - Admin's row is read-only for normal admins (only super can touch admins).
//   - Self row: never offer deactivate / demote (backend also forbids).
// ============================================================================

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function AdminDashboardPage() {
  const { token, user, isSuperAdmin } = useAuth()

  const [stats, setStats]     = useState(null)
  const [users, setUsers]     = useState([])
  const [articles, setArticles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState('')

  // Create-user form (SuperAdmin only)
  const [newEmail, setNewEmail] = useState('')
  const [newUserName, setNewUserName] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newIsAdmin, setNewIsAdmin] = useState(false)
  const [creating, setCreating] = useState(false)

  async function loadAll() {
    setLoading(true)
    try {
      const [s, u, a] = await Promise.all([
        api.get('/api/admin/stats', token),
        api.get('/api/admin/users', token),
        api.get('/api/articles', token),
      ])
      setStats(s); setUsers(u); setArticles(a)
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadAll() /* eslint-disable-line */ }, [token])

  // ---- mutation helpers --------------------------------------------------
  async function createUser(e) {
    e.preventDefault()
    setCreating(true)
    try {
      await api.post('/api/admin/users',
        { email: newEmail, userName: newUserName, password: newPassword, isAdmin: newIsAdmin }, token)
      setNewEmail(''); setNewUserName(''); setNewPassword(''); setNewIsAdmin(false)
      await loadAll()
    } catch (e) {
      const errs = e.data?.errors
      const first = errs && (typeof errs === 'object'
        ? Object.values(errs).flat()[0]
        : errs[0])
      alert('Create failed: ' + (first || e.message))
    } finally {
      setCreating(false)
    }
  }

  async function updateUser(userId, changes) {
    try {
      await api.put(`/api/admin/users/${userId}`, changes, token)
      await loadAll()
    } catch (e) {
      alert('Update failed: ' + (e.data?.error || e.message))
    }
  }

  async function deleteArticle(id) {
    if (!confirm('Delete this article?')) return
    try {
      await api.delete(`/api/admin/articles/${id}`, token)
      await loadAll()
    } catch (e) {
      alert('Delete failed: ' + e.message)
    }
  }

  if (loading) return <p className="text-gray-500">Loading admin dashboard…</p>
  if (error)   return <p className="text-red-600">Error: {error}</p>

  // Per-row capability calculator: which buttons should be shown for THIS user.
  function rowCaps(target) {
    const isSelf       = target.id === user?.id
    const isTargetSuper = target.role === 'SuperAdmin'
    const isTargetAdmin = target.role === 'Admin'

    // Nobody (not even themselves) can deactivate / demote a SuperAdmin via UI.
    if (isTargetSuper) return { canActive: false, canEditEmail: isSelf, canRole: false }

    // Self row: backend forbids deactivate + demote-self.
    if (isSelf) return { canActive: false, canEditEmail: true, canRole: false }

    // Normal admin cannot touch other admins.
    if (!isSuperAdmin && isTargetAdmin) return { canActive: false, canEditEmail: false, canRole: false }

    // SuperAdmin: can touch anything except themselves (handled above).
    // Admin: can touch regular users only.
    return {
      canActive:    true,
      canEditEmail: true,
      canRole:      isSuperAdmin,   // only super can flip the admin flag
    }
  }

  return (
    <div className="space-y-10">
      <h1 className="text-2xl font-bold">Admin dashboard</h1>

      {/* ============================== STATS ============================== */}
      <section>
        <h2 className="text-lg font-semibold mb-3">Statistics</h2>
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <Stat label="Total users"   value={stats.totalUsers} />
            <Stat label="Active users"  value={stats.activeUsers} />
            <Stat label="Articles"      value={stats.totalArticles} />
            <Stat label="Comments"      value={stats.totalComments} />
            <Stat label="Likes"         value={stats.totalLikes} />
          </div>
        )}
      </section>

      {/* ============================== USERS ============================== */}
      <section>
        <h2 className="text-lg font-semibold mb-3">Users</h2>

        {/* Create-user form: SuperAdmin only */}
        {isSuperAdmin && (
          <form onSubmit={createUser}
                className="bg-white p-4 rounded-md border border-gray-100 mb-4 grid sm:grid-cols-5 gap-2">
            <input
              type="email" placeholder="email"
              value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required
              className="text-sm px-2 py-1.5 border border-gray-300 rounded"
            />
            <input
              type="text" placeholder="username" pattern="[a-zA-Z0-9_]{3,20}"
              value={newUserName} onChange={(e) => setNewUserName(e.target.value)} required
              className="text-sm px-2 py-1.5 border border-gray-300 rounded"
            />
            <input
              type="password" placeholder="password"
              value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={6}
              className="text-sm px-2 py-1.5 border border-gray-300 rounded"
            />
            <label className="text-sm flex items-center gap-2">
              <input type="checkbox" checked={newIsAdmin} onChange={(e) => setNewIsAdmin(e.target.checked)} />
              Admin
            </label>
            <button
              type="submit" disabled={creating}
              className="text-sm bg-indigo-600 text-white px-3 py-1.5 rounded hover:bg-indigo-700 disabled:opacity-50"
            >
              {creating ? 'Adding…' : 'Add user'}
            </button>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b">
                <th className="py-2 pr-3">@username</th>
                <th className="py-2 pr-3">Email</th>
                <th className="py-2 pr-3">Joined</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const caps = rowCaps(u)
                return (
                  <tr key={u.id} className="border-b">
                    <td className="py-2 pr-3 font-medium">@{u.userName}</td>
                    <td className="py-2 pr-3 text-gray-600">{u.email}</td>
                    <td className="py-2 pr-3">{new Date(u.createdAt).toLocaleDateString()}</td>
                    <td className="py-2 pr-3">
                      <span className={u.isActive ? 'text-green-700' : 'text-red-600'}>
                        {u.isActive ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="py-2 pr-3">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="py-2 pr-3 space-x-2 whitespace-nowrap">
                      {caps.canActive && (
                        <button
                          onClick={() => updateUser(u.id, { isActive: !u.isActive })}
                          className="text-xs px-2 py-1 rounded border border-gray-300 hover:bg-gray-50"
                        >
                          {u.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                      {caps.canRole && (
                        <button
                          onClick={() => updateUser(u.id, { isAdmin: u.role !== 'Admin' })}
                          className="text-xs px-2 py-1 rounded border border-gray-300 hover:bg-gray-50"
                        >
                          {u.role === 'Admin' ? 'Demote' : 'Promote'}
                        </button>
                      )}
                      {caps.canEditEmail && (
                        <button
                          onClick={() => {
                            const next = prompt('New email:', u.email)
                            if (next && next !== u.email) updateUser(u.id, { email: next })
                          }}
                          className="text-xs px-2 py-1 rounded border border-gray-300 hover:bg-gray-50"
                        >
                          Edit email
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ============================ ARTICLES ============================ */}
      <section>
        <h2 className="text-lg font-semibold mb-3">Blogs</h2>
        {articles.length === 0 ? (
          <p className="text-gray-500">No articles.</p>
        ) : (
          <ul className="divide-y divide-gray-100 bg-white rounded-md border border-gray-100">
            {articles.map((a) => (
              <li key={a.id} className="p-3 flex items-center justify-between">
                <div className="min-w-0 mr-3">
                  <Link to={`/articles/${a.id}`} className="font-medium text-indigo-700 hover:underline">
                    {a.title}
                  </Link>
                  <div className="text-xs text-gray-500">
                    by @{a.author.userName} · {new Date(a.createdAt).toLocaleString()} · ♥ {a.likeCount} · 💬 {a.commentCount}
                  </div>
                </div>
                <button
                  onClick={() => deleteArticle(a.id)}
                  className="text-xs px-3 py-1.5 rounded bg-red-600 text-white hover:bg-red-700"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function Stat({ label, value }) {
  return (
    <div className="bg-white p-4 rounded-md border border-gray-100">
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs text-gray-500">{label}</div>
    </div>
  )
}

function RoleBadge({ role }) {
  const styles = {
    User:       'bg-gray-100 text-gray-700',
    Admin:      'bg-indigo-100 text-indigo-700',
    SuperAdmin: 'bg-amber-100 text-amber-800 font-semibold',
  }[role] ?? 'bg-gray-100 text-gray-700'
  return (
    <span className={`text-xs px-2 py-0.5 rounded ${styles}`}>{role}</span>
  )
}
