// ProtectedRoute: simple guard for pages that require login.
// If there is no token, redirect to /login (preserving the original URL so
// we could send the user back after login — left as an exercise).
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return children
}
