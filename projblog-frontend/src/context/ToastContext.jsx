// ============================================================================
//  ToastContext — small in-app notification system
// ----------------------------------------------------------------------------
//  Replaces window.alert() throughout the app with non-blocking toasts.
//
//  Usage from any component:
//      const { toast } = useToast()
//      toast.success('Saved!')
//      toast.error('Could not delete: ' + err.message)
//      toast.info('Working...')
//
//  Implementation notes:
//   - Each toast has a unique id, a kind ('success' | 'error' | 'info'),
//     a message, and an auto-dismiss timer (default 3.5 s).
//   - We render the stack via <ToastViewport/>; mounted once in main.jsx.
//   - State lives in this context so any component can push without props.
// ============================================================================

import { createContext, useCallback, useContext, useRef, useState } from 'react'

const ToastContext = createContext(null)

const DEFAULT_DURATION = 3500

export function ToastProvider({ children }) {
  // Each item: { id, kind, message }
  const [toasts, setToasts] = useState([])

  // We use a ref counter so ids stay unique even if React re-renders.
  const nextIdRef = useRef(1)

  // Push helper used by the public toast.success / toast.error / toast.info.
  const push = useCallback((kind, message, durationMs = DEFAULT_DURATION) => {
    const id = nextIdRef.current++
    setToasts((prev) => [...prev, { id, kind, message }])
    // Auto-dismiss after the configured duration. We don't bother clearing
    // the timeout on unmount: the component lives for the whole session.
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, durationMs)
  }, [])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const toast = {
    success: (msg, d) => push('success', msg, d),
    error:   (msg, d) => push('error',   msg, d ?? 5000),  // errors linger
    info:    (msg, d) => push('info',    msg, d),
  }

  return (
    <ToastContext.Provider value={{ toast, toasts, dismiss }}>
      {children}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}

// Visible UI for the toast stack. Place once in your tree (e.g. main.jsx).
export function ToastViewport() {
  const ctx = useContext(ToastContext)
  if (!ctx) return null
  const { toasts, dismiss } = ctx

  // Tailwind colour palette per kind. Kept inline for readability.
  const styleFor = (kind) =>
    kind === 'success' ? 'bg-green-600' :
    kind === 'error'   ? 'bg-red-600'   :
                         'bg-gray-800'

  return (
    <div className="fixed top-4 right-4 z-[1000] flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] sm:w-auto pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          // pointer-events-auto on the toast itself so the user can click X.
          className={`pointer-events-auto text-white rounded-md shadow-lg px-4 py-3 flex items-start gap-3 ${styleFor(t.kind)}`}
        >
          <span className="flex-1 text-sm whitespace-pre-line">{t.message}</span>
          <button
            onClick={() => dismiss(t.id)}
            className="text-white/80 hover:text-white text-lg leading-none"
            aria-label="Dismiss"
          >×</button>
        </div>
      ))}
    </div>
  )
}
