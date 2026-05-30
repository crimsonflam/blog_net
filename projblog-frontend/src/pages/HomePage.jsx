// ============================================================================
//  HomePage — landing page + one-shot "become first admin" button
// ----------------------------------------------------------------------------
//  If the user is logged in and not yet admin, we offer a button that calls
//  POST /api/auth/bootstrap-admin. The backend only honours it when there is
//  NO existing admin (otherwise 409), so the button is harmless to click.
// ============================================================================

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function HomePage() {
  const { token, isAuthenticated, isAdmin, isSuperAdmin, refreshMe } = useAuth()
  const [bootstrapping, setBootstrapping] = useState(false)
  const [bootstrapMsg, setBootstrapMsg] = useState('')

  async function becomeAdmin() {
    setBootstrapping(true); setBootstrapMsg('')
    try {
      await api.post('/api/auth/bootstrap-admin', null, token)
      await refreshMe()
      setBootstrapMsg('You are now an admin. Reload to see the Admin link.')
    } catch (e) {
      setBootstrapMsg(e.status === 409
        ? 'An admin already exists.'
        : 'Failed: ' + e.message)
    } finally {
      setBootstrapping(false)
    }
  }

  return (
    <div className="text-center py-16">
      <h1 className="text-4xl font-bold text-gray-900 mb-4">Welcome to ProjBlog</h1>
      <p className="text-lg text-gray-600 mb-8">
        A personal blog built with React + Tailwind on top of an ASP.NET Core JSON API.
      </p>
      <Link
        to="/articles"
        className="inline-block bg-indigo-600 text-white px-6 py-3 rounded-md font-medium hover:bg-indigo-700 transition"
      >
        Browse articles →
      </Link>

      {isAuthenticated && !isSuperAdmin && (
        <div className="mt-12 p-4 max-w-md mx-auto bg-amber-50 border border-amber-200 rounded-md">
          <p className="text-sm text-amber-800 mb-2">
            No super admin exists yet? Click below to claim the role (one-shot).
            {isAdmin && <span className="block text-xs italic mt-1">You are currently a regular Admin.</span>}
          </p>
          <button
            onClick={becomeAdmin}
            disabled={bootstrapping}
            className="text-sm bg-amber-600 text-white px-3 py-1.5 rounded hover:bg-amber-700 disabled:opacity-50"
          >
            {bootstrapping ? 'Working…' : 'Become Super Admin'}
          </button>
          {bootstrapMsg && <p className="text-xs text-amber-900 mt-2">{bootstrapMsg}</p>}
        </div>
      )}
    </div>
  )
}
