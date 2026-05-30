// ============================================================================
//  VoteButtons — upvote / downvote arrows + numeric score
// ----------------------------------------------------------------------------
//  Backend contract (VotesController):
//      POST /api/comments/{commentId}/vote   body: { value: +1 | -1 | 0 }
//      response: { score, myVote }
//
//  Click rules implemented here (Reddit-style):
//    - click ▲ when not voted   → send +1
//    - click ▲ when current +1  → send  0 (un-vote)
//    - click ▲ when current -1  → send +1 (flip)
//    Same logic mirrored for ▼.
//
//  We optimistically update the visible state right away, then reconcile
//  with the server response. On failure we revert and toast the error.
// ============================================================================

import { useState } from 'react'
import { api } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useToast } from '../context/ToastContext.jsx'

export default function VoteButtons({ commentId, score, myVote }) {
  const { token, isAuthenticated } = useAuth()
  const { toast } = useToast()
  const [localScore, setLocalScore] = useState(score)
  const [localVote, setLocalVote] = useState(myVote ?? 0)
  const [busy, setBusy] = useState(false)

  async function cast(direction /* +1 or -1 */) {
    if (!isAuthenticated) {
      toast.info('Sign in to vote.')
      return
    }
    if (busy) return

    // Compute the value to send: tap same direction → 0 (un-vote), else direction.
    const valueToSend = localVote === direction ? 0 : direction
    const prevScore = localScore
    const prevVote = localVote
    setBusy(true)
    try {
      const res = await api.post(`/api/comments/${commentId}/vote`, { value: valueToSend }, token)
      setLocalScore(res.score)
      setLocalVote(res.myVote ?? 0)
    } catch (err) {
      setLocalScore(prevScore)
      setLocalVote(prevVote)
      toast.error('Vote failed: ' + err.message)
    } finally {
      setBusy(false)
    }
  }

  const upClass = localVote === 1
    ? 'text-orange-500'
    : 'text-gray-400 hover:text-orange-500'
  const downClass = localVote === -1
    ? 'text-blue-500'
    : 'text-gray-400 hover:text-blue-500'

  const scoreColor =
    localScore > 0 ? 'text-orange-600' :
    localScore < 0 ? 'text-blue-600'   :
                     'text-gray-600'

  return (
    <div className="flex flex-col items-center text-sm select-none w-7">
      <button
        type="button"
        onClick={() => cast(1)}
        disabled={busy}
        className={`${upClass} text-lg leading-none disabled:opacity-40`}
        aria-label="Upvote"
        title={isAuthenticated ? 'Upvote' : 'Sign in to vote'}
      >▲</button>
      <span className={`font-semibold ${scoreColor}`}>{localScore}</span>
      <button
        type="button"
        onClick={() => cast(-1)}
        disabled={busy}
        className={`${downClass} text-lg leading-none disabled:opacity-40`}
        aria-label="Downvote"
        title={isAuthenticated ? 'Downvote' : 'Sign in to vote'}
      >▼</button>
    </div>
  )
}
