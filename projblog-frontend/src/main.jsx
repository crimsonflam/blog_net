// ============================================================================
//  main.jsx — the very first React file that runs
// ----------------------------------------------------------------------------
//  1) ReactDOM.createRoot connects React to the <div id="root"> in index.html
//  2) <BrowserRouter> turns the URL bar into something React Router can read
//  3) <AuthProvider> shares the "current user / token" with every component
//  4) <App /> contains the actual page tree (Navbar + routes)
// ============================================================================

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.jsx'
import App from './App.jsx'
import './index.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
