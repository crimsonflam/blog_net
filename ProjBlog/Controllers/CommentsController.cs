// ============================================================================
//  CommentsController — create / delete comments and replies
// ----------------------------------------------------------------------------
//  Voting is handled by VotesController to keep responsibilities clear.
//  Replies are just comments with ParentCommentId != null.
//
//  Notifications are fired in the same transaction as the comment INSERT so
//  that either both succeed or both fail (no orphan notifications).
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
[Route("api/comments")]
[Authorize]
public class CommentsController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly UserManager<ApplicationUser> _users;
    private readonly NotificationService _notify;

    public CommentsController(
        ApplicationDbContext db,
        UserManager<ApplicationUser> users,
        NotificationService notify)
    {
        _db = db; _users = users; _notify = notify;
    }

    [HttpPost]
    public async Task<ActionResult<object>> Create(CreateCommentDto input)
    {
        var article = await _db.Articles
            .FirstOrDefaultAsync(a => a.Id == input.ArticleId);
        if (article == null) return NotFound(new { error = "Article not found" });

        // If it's a reply, the parent must exist and belong to the same article.
        Comment? parent = null;
        if (input.ParentCommentId.HasValue)
        {
            parent = await _db.Comments
                .FirstOrDefaultAsync(c => c.Id == input.ParentCommentId.Value);
            if (parent == null || parent.ArticleId != input.ArticleId)
                return BadRequest(new { error = "Invalid parent comment" });
        }

        var userId = _users.GetUserId(User)!;
        var comment = new Comment
        {
            ArticleId = input.ArticleId,
            ParentCommentId = input.ParentCommentId,
            Body = input.Body.Trim(),
            AuthorId = userId,
            CreatedAt = DateTime.UtcNow,
        };
        _db.Comments.Add(comment);

        // Notification rules:
        //  - Reply: notify the parent comment author.
        //  - Top-level: notify the article author.
        if (parent != null)
        {
            _notify.Enqueue(parent.AuthorId, userId, NotificationType.ReplyToYourComment,
                            articleId: article.Id, commentId: comment.Id);
        }
        else
        {
            _notify.Enqueue(article.AuthorId, userId, NotificationType.CommentOnYourArticle,
                            articleId: article.Id, commentId: comment.Id);
        }

        await _db.SaveChangesAsync();
        return CreatedAtAction(null, new { id = comment.Id });
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var comment = await _db.Comments.FindAsync(id);
        if (comment == null) return NotFound();

        var userId = _users.GetUserId(User)!;
        if (comment.AuthorId != userId) return Forbid();

        // Walk the reply tree (any depth) and delete leaves-first so the
        // self-referencing FK is never left dangling. Comment.Votes cascade
        // automatically because that FK is set to Cascade in OnModelCreating.
        // ExecuteDeleteAsync commits each delete immediately — no SaveChanges needed.
        await DeleteCommentSubtreeAsync(_db, id);
        return NoContent();
    }

    // Iterative, breadth-first descendant collector + leaf-first removal.
    // We avoid recursion to keep the SQL count predictable (one query per
    // BFS layer, regardless of how many leaves each layer has).
    private static async Task DeleteCommentSubtreeAsync(ApplicationDbContext db, int rootId)
    {
        var frontier = new List<int> { rootId };
        var allIds   = new List<int> { rootId };

        while (frontier.Count > 0)
        {
            var children = await db.Comments
                .Where(c => c.ParentCommentId != null && frontier.Contains(c.ParentCommentId!.Value))
                .Select(c => c.Id)
                .ToListAsync();
            if (children.Count == 0) break;
            allIds.AddRange(children);
            frontier = children;
        }

        // Delete from deepest to shallowest: the LAST elements of allIds are
        // the deepest leaves. Reverse so we drop those first.
        allIds.Reverse();
        foreach (var cid in allIds)
        {
            await db.Comments.Where(c => c.Id == cid).ExecuteDeleteAsync();
        }
    }
}
