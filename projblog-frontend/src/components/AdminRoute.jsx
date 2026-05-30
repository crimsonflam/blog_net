// AdminRoute — only renders children when the current user is admin.
// Behaviour mirrors ProtectedRoute but with an additional admin check.
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function AdminRoute({ children }) {
  const { isAuthenticated, isAdmin, loadingMe } = useAuth()

  // Wait for /me to resolve so we don't bounce admin users to "/" too eagerly.
  if (loadingMe) return <p className="text-gray-500 p-8">Checking permissions...</p>
  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (!isAdmin)         return <Navigate to="/" replace />
  return children
}
