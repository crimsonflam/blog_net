// ============================================================================
//  ArticleFormPage — create or edit (mode prop switches behaviour)
// ----------------------------------------------------------------------------
//  Image upload flow:
//   1. User picks a file in <input type="file"> → we validate size + type
//      locally so they don't waste an upload round-trip.
//   2. Local preview is shown via URL.createObjectURL (no upload yet).
//   3. On Publish/Save, we first POST the file to /api/uploads/image, get
//      back a URL, then include that URL in the article body.
//   4. If the user picks a NEW file in edit mode, we upload it and replace
//      the previous URL (the old file isn't deleted; cleanup is out of scope).
// ============================================================================

import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api, apiBaseUrl } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

const MAX_BYTES = 5 * 1024 * 1024
const ACCEPTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']

export default function ArticleFormPage({ mode }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const { token } = useAuth()
  const fileInputRef = useRef(null)

  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  // `imageUrl` is what we'll send to the API — already uploaded.
  const [imageUrl, setImageUrl] = useState(null)
  // `pendingFile` is what the user just picked but we haven't uploaded yet.
  const [pendingFile, setPendingFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)

  const [loading, setLoading] = useState(mode === 'edit')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Pre-fill on edit.
  useEffect(() => {
    if (mode !== 'edit') return
    let cancelled = false
    api.get(`/api/articles/${id}`)
      .then((data) => {
        if (cancelled) return
        setTitle(data.title)
        setContent(data.content)
        setImageUrl(data.imageUrl ?? null)
        setLoading(false)
      })
      .catch((e) => { if (!cancelled) { setError(e.message); setLoading(false) } })
    return () => { cancelled = true }
  }, [mode, id])

  // Revoke the preview blob URL when the file changes / on unmount to avoid
  // memory leaks — URL.createObjectURL holds a reference until released.
  useEffect(() => {
    if (!pendingFile) { setPreviewUrl(null); return }
    const url = URL.createObjectURL(pendingFile)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [pendingFile])

  function handleFileSelect(e) {
    const f = e.target.files?.[0]
    if (!f) return
    if (!ACCEPTED_TYPES.includes(f.type)) {
      setError('Only JPG, PNG and WebP images are allowed.')
      e.target.value = ''
      return
    }
    if (f.size > MAX_BYTES) {
      setError('Image too large (max 5 MB).')
      e.target.value = ''
      return
    }
    setError('')
    setPendingFile(f)
  }

  function clearImage() {
    setPendingFile(null)
    setImageUrl(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true); setError('')
    try {
      // If a new file is pending, upload it first.
      let finalUrl = imageUrl
      if (pendingFile) {
        const fd = new FormData()
        fd.append('file', pendingFile)
        const upload = await api.upload('/api/uploads/image', fd, token)
        finalUrl = upload.url
      }

      const body = { title, content, imageUrl: finalUrl }
      if (mode === 'create') {
        const created = await api.post('/api/articles', body, token)
        navigate(`/articles/${created.id}`)
      } else {
        await api.put(`/api/articles/${id}`, body, token)
        navigate(`/articles/${id}`)
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <p className="text-gray-500">Loading...</p>

  const shownImageSrc = previewUrl ?? (imageUrl ? `${apiBaseUrl}${imageUrl}` : null)

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">
        {mode === 'create' ? 'New article' : 'Edit article'}
      </h1>

      <form onSubmit={handleSubmit} className="space-y-4 bg-white p-6 rounded-lg shadow">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={200}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Content</label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
            rows={10}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Cover image <span className="text-gray-400">(optional, max 5MB; jpg/png/webp)</span>
          </label>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_TYPES.join(',')}
            onChange={handleFileSelect}
            className="text-sm"
          />
          {shownImageSrc && (
            <div className="mt-3">
              <img src={shownImageSrc} alt="Preview"
                   className="rounded-md max-h-64 border border-gray-200" />
              <button
                type="button"
                onClick={clearImage}
                className="mt-2 text-xs text-red-600 hover:underline"
              >
                Remove image
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="bg-red-50 text-red-700 text-sm p-3 rounded">{error}</div>
        )}

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={saving}
            className="bg-indigo-600 text-white px-4 py-2 rounded-md font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? 'Saving...' : (mode === 'create' ? 'Publish' : 'Save')}
          </button>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="bg-gray-200 text-gray-800 px-4 py-2 rounded-md hover:bg-gray-300"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  )
}
