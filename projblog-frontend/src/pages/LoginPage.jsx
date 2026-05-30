// ============================================================================
//  LoginPage
// ----------------------------------------------------------------------------
//  Accepts either an @username OR an email — the backend resolves whichever.
//  Surfaces the special "DEACTIVATED" error code with a friendlier message
//  than the generic catch-all (per follow-up Feature 5).
// ============================================================================

import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()

  const [emailOrUserName, setHandle] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      await login(emailOrUserName, password)
      navigate('/articles')
    } catch (err) {
      // The backend tags the deactivation error with code:"DEACTIVATED".
      // We pull the user-facing copy straight from the API response.
      if (err.data?.code === 'DEACTIVATED') {
        setError(err.data.error || 'Your account has been deactivated.')
      } else {
        setError(err.data?.error || err.message || 'Login failed')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-md mx-auto bg-white p-8 rounded-lg shadow">
      <h1 className="text-2xl font-bold mb-6">Log in</h1>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Email or username
          </label>
          <input
            type="text"
            value={emailOrUserName}
            onChange={(e) => setHandle(e.target.value)}
            required
            autoComplete="username"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {error && (
          <div className="bg-red-50 text-red-700 text-sm p-3 rounded">{error}</div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-indigo-600 text-white py-2 rounded-md font-medium hover:bg-indigo-700 transition disabled:opacity-50"
        >
          {loading ? 'Logging in…' : 'Log in'}
        </button>
      </form>

      <p className="text-sm text-gray-600 mt-4 text-center">
        No account?{' '}
        <Link to="/register" className="text-indigo-600 hover:underline">Register</Link>
      </p>
    </div>
  )
}
