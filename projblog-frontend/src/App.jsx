// ============================================================================
//  App.jsx — top-level component & route table
// ----------------------------------------------------------------------------
//  Routes:
//   /                      home (anyone)
//   /login, /register      auth (anyone, but blocked by ProtectedRoute below)
//   /articles              list (anyone)
//   /articles/:id          read article + comments (anyone)
//   /articles/new          create (auth required)
//   /articles/:id/edit     edit (auth required, owner enforced server-side)
//   /notifications         list (auth required)
//   /admin                 admin dashboard (admin only)
// ============================================================================

import { Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import AdminRoute from './components/AdminRoute.jsx'
import HomePage from './pages/HomePage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import RegisterPage from './pages/RegisterPage.jsx'
import ArticlesPage from './pages/ArticlesPage.jsx'
import ArticleDetailPage from './pages/ArticleDetailPage.jsx'
import ArticleFormPage from './pages/ArticleFormPage.jsx'
import NotificationsPage from './pages/NotificationsPage.jsx'
import AdminDashboardPage from './pages/AdminDashboardPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'

export default function App() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/articles" element={<ArticlesPage />} />
          <Route path="/articles/:id" element={<ArticleDetailPage />} />

          <Route path="/articles/new" element={
            <ProtectedRoute><ArticleFormPage mode="create" /></ProtectedRoute>
          } />
          <Route path="/articles/:id/edit" element={
            <ProtectedRoute><ArticleFormPage mode="edit" /></ProtectedRoute>
          } />
          <Route path="/notifications" element={
            <ProtectedRoute><NotificationsPage /></ProtectedRoute>
          } />

          <Route path="/admin" element={
            <AdminRoute><AdminDashboardPage /></AdminRoute>
          } />

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <footer className="text-center text-gray-500 text-sm py-4 border-t bg-white">
        ProjBlog · React + Tailwind · ASP.NET Core API
      </footer>
    </div>
  )
}
