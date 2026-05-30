// ============================================================================
//  RegisterPage — register with a separate username + real-time availability
// ----------------------------------------------------------------------------
//  Username validation strategy:
//   - Format check (regex) runs client-side as the user types (instant).
//   - Availability check hits GET /api/auth/check-username — debounced
//     so we don't flood the API on every keystroke (350 ms).
//   - The submit button stays disabled until both checks pass.
// ============================================================================

import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { api } from '../api/client.js'

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/

export default function RegisterPage() {
  const { register, login } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [userName, setUserName] = useState('')
  const [password, setPassword] = useState('')

  // Availability check state:
  // 'idle' | 'checking' | 'available' | 'taken' | 'invalid'
  const [usernameStatus, setUsernameStatus] = useState('idle')
  const [usernameReason, setUsernameReason] = useState('')

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Debounced availability check.
  // We restart the timer on every keystroke and cancel on unmount/change.
  useEffect(() => {
    setError('')
    if (!userName) { setUsernameStatus('idle'); setUsernameReason(''); return }
    if (!USERNAME_RE.test(userName)) {
      setUsernameStatus('invalid')
      setUsernameReason('3-20 chars, letters/digits/underscore only.')
      return
    }
    setUsernameStatus('checking')
    setUsernameReason('')
    const t = setTimeout(async () => {
      try {
        const res = await api.get(`/api/auth/check-username?userName=${encodeURIComponent(userName)}`)
        setUsernameStatus(res.available ? 'available' : 'taken')
        setUsernameReason(res.reason ?? '')
      } catch {
        // Network blip — keep the user moving; submit will revalidate server-side.
        setUsernameStatus('idle')
      }
    }, 350)
    return () => clearTimeout(t)
  }, [userName])

  const canSubmit =
    email && password && userName &&
    usernameStatus === 'available' &&
    !loading

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await register(email, userName, password)
      // Auto-login after register so the user lands in a logged-in state.
      await login(userName, password)
      navigate('/articles')
    } catch (err) {
      // Identity returns an errors object; pick first message if present.
      const errs = err.data?.errors
      const first = errs && Object.values(errs).flat()[0]
      setError(first || err.message || 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  // Visual mapping for the availability indicator
  const indicator = {
    idle:      { color: 'text-gray-400',  text: '' },
    checking:  { color: 'text-gray-500',  text: 'Checking…' },
    available: { color: 'text-green-700', text: '✓ Username is available' },
    taken:     { color: 'text-red-600',   text: usernameReason || 'Username already taken' },
    invalid:   { color: 'text-red-600',   text: usernameReason || 'Invalid username' },
  }[usernameStatus]

  return (
    <div className="max-w-md mx-auto bg-white p-8 rounded-lg shadow">
      <h1 className="text-2xl font-bold mb-6">Create an account</h1>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Username (public @handle, can't be changed later)
          </label>
          <input
            type="text"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
            required
            minLength={3}
            maxLength={20}
            placeholder="e.g. alice_42"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          {indicator.text && (
            <p className={`text-xs mt-1 ${indicator.color}`}>{indicator.text}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Password (min 6 chars, 1 upper, 1 digit, 1 special)
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {error && (
          <div className="bg-red-50 text-red-700 text-sm p-3 rounded">{error}</div>
        )}

        <button
          type="submit"
          disabled={!canSubmit}
          className="w-full bg-indigo-600 text-white py-2 rounded-md font-medium hover:bg-indigo-700 transition disabled:opacity-50"
        >
          {loading ? 'Creating…' : 'Register'}
        </button>
      </form>

      <p className="text-sm text-gray-600 mt-4 text-center">
        Already a member?{' '}
        <Link to="/login" className="text-indigo-600 hover:underline">Log in</Link>
      </p>
    </div>
  )
}
