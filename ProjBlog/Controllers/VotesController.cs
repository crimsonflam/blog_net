// ============================================================================
//  VotesController — upvote / downvote / clear a vote on a comment
// ----------------------------------------------------------------------------
//  POST /api/comments/{commentId}/vote
//  body: { value: +1 | -1 | 0 }
//
//  Behaviour:
//   - first call           : INSERT a row
//   - same value again     : no-op (idempotent)
//   - opposite value       : UPDATE the existing row (flip)
//   - value=0              : DELETE the existing row (un-vote)
//
//  Returns the new score and the caller's vote so the UI can refresh without
//  another round-trip.
// ============================================================================

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjBlog.Data;
using ProjBlog.Models;
using ProjBlog.Services;

namespace ProjBlog.Controllers;

[ApiController]
[Route("api/comments/{commentId:int}/vote")]
[Authorize]
public class VotesController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly UserManager<ApplicationUser> _users;
    private readonly NotificationService _notify;

    public VotesController(
        ApplicationDbContext db,
        UserManager<ApplicationUser> users,
        NotificationService notify)
    {
        _db = db; _users = users; _notify = notify;
    }

    [HttpPost]
    public async Task<IActionResult> Vote(int commentId, VoteDto input)
    {
        if (input.Value is < -1 or > 1)
            return BadRequest(new { error = "value must be -1, 0 or 1" });

        var comment = await _db.Comments.FindAsync(commentId);
        if (comment == null) return NotFound();

        var userId = _users.GetUserId(User)!;

        var existing = await _db.CommentVotes
            .FirstOrDefaultAsync(v => v.CommentId == commentId && v.UserId == userId);

        bool shouldNotify = false;

        if (input.Value == 0)
        {
            // Caller wants to remove their vote.
            if (existing != null) _db.CommentVotes.Remove(existing);
        }
        else if (existing == null)
        {
            // First-time vote.
            _db.CommentVotes.Add(new CommentVote
            {
                CommentId = commentId,
                UserId = userId,
                Value = input.Value,
                CreatedAt = DateTime.UtcNow,
            });
            shouldNotify = true;
        }
        else if (existing.Value != input.Value)
        {
            // Flip the existing vote.
            existing.Value = input.Value;
            existing.CreatedAt = DateTime.UtcNow;
            shouldNotify = true;
        }
        // else: same value already cast -> no-op.

        if (shouldNotify)
        {
            _notify.Enqueue(comment.AuthorId, userId, NotificationType.VoteOnYourComment,
                            articleId: comment.ArticleId, commentId: commentId);
        }

        try { await _db.SaveChangesAsync(); }
        catch (DbUpdateException)
        {
            return Conflict(new { error = "Concurrent vote conflict, please retry." });
        }

        var score   = await _db.CommentVotes.Where(v => v.CommentId == commentId).SumAsync(v => v.Value);
        var myVote  = await _db.CommentVotes
            .Where(v => v.CommentId == commentId && v.UserId == userId)
            .Select(v => (int?)v.Value)
            .FirstOrDefaultAsync();

        return Ok(new { score, myVote });
    }
}
