// ============================================================================
//  Navbar — top navigation
// ----------------------------------------------------------------------------
//  Reactive bits:
//   - "+ New" only when logged in
//   - email + Logout when logged in; otherwise Login / Register
//   - NotificationBell (with unread badge) when logged in
//   - "Admin" link when user.isAdmin
//
//  Mobile responsiveness: we collapse the nav under a hamburger button on
//  small viewports. Pure CSS + state, no extra library.
// ============================================================================

import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import NotificationBell from './NotificationBell.jsx'

const navItem = ({ isActive }) =>
  `px-3 py-2 rounded-md text-sm font-medium transition ${
    isActive ? 'bg-indigo-600 text-white' : 'text-gray-700 hover:bg-gray-100'
  }`

export default function Navbar() {
  const { isAuthenticated, userName, isAdmin, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <header className="bg-white border-b sticky top-0 z-10">
      <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
        <Link to="/" className="text-xl font-bold text-indigo-700">ProjBlog</Link>

        {/* Hamburger button: only visible on small screens */}
        <button
          onClick={() => setMenuOpen((v) => !v)}
          className="sm:hidden p-2 rounded hover:bg-gray-100"
          aria-label="Toggle menu"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="3" y1="6" x2="21" y2="6"/>
            <line x1="3" y1="12" x2="21" y2="12"/>
            <line x1="3" y1="18" x2="21" y2="18"/>
          </svg>
        </button>

        {/* Nav links: always visible on sm+ ; toggled on mobile */}
        <nav className={`${menuOpen ? 'flex' : 'hidden'} sm:flex flex-col sm:flex-row items-stretch sm:items-center gap-1 absolute sm:static top-14 left-0 right-0 bg-white sm:bg-transparent border-b sm:border-0 px-4 sm:px-0 py-3 sm:py-0`}>
          <NavLink to="/articles" className={navItem} onClick={() => setMenuOpen(false)}>Articles</NavLink>

          {isAuthenticated ? (
            <>
              <NavLink to="/articles/new" className={navItem} onClick={() => setMenuOpen(false)}>+ New</NavLink>
              {isAdmin && (
                <NavLink to="/admin" className={navItem} onClick={() => setMenuOpen(false)}>Admin</NavLink>
              )}
              <NotificationBell />
              <span className="text-sm text-gray-500 ml-1 hidden sm:inline">@{userName}</span>
              <button
                onClick={() => { setMenuOpen(false); logout() }}
                className="px-3 py-2 text-sm rounded-md text-red-600 hover:bg-red-50 text-left"
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" className={navItem} onClick={() => setMenuOpen(false)}>Login</NavLink>
              <NavLink to="/register" className={navItem} onClick={() => setMenuOpen(false)}>Register</NavLink>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}
