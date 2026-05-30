// ============================================================================
//  LikesController — toggle a like on an article
// ----------------------------------------------------------------------------
//  Single endpoint POST /api/articles/{articleId}/like that toggles:
//   - if no like exists  -> insert a row + notify the author
//   - if a like exists   -> delete it
//  The endpoint always returns the new state {liked: bool, likeCount: int}.
//
//  We rely on the UNIQUE index (UserId, ArticleId) configured in DbContext.
//  Even if two concurrent requests slip past the in-memory check, the
//  database itself rejects the duplicate, and we catch DbUpdateException.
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
[Route("api/articles/{articleId:int}/like")]
[Authorize]
public class LikesController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly UserManager<ApplicationUser> _users;
    private readonly NotificationService _notify;

    public LikesController(
        ApplicationDbContext db,
        UserManager<ApplicationUser> users,
        NotificationService notify)
    {
        _db = db; _users = users; _notify = notify;
    }

    [HttpPost]
    public async Task<IActionResult> Toggle(int articleId)
    {
        var article = await _db.Articles.FindAsync(articleId);
        if (article == null) return NotFound();

        var userId = _users.GetUserId(User)!;

        var existing = await _db.BlogLikes
            .FirstOrDefaultAsync(l => l.ArticleId == articleId && l.UserId == userId);

        bool nowLiked;
        if (existing != null)
        {
            _db.BlogLikes.Remove(existing);
            nowLiked = false;
        }
        else
        {
            _db.BlogLikes.Add(new BlogLike
            {
                ArticleId = articleId,
                UserId = userId,
                CreatedAt = DateTime.UtcNow,
            });
            _notify.Enqueue(article.AuthorId, userId, NotificationType.LikeOnYourArticle, articleId: articleId);
            nowLiked = true;
        }

        try { await _db.SaveChangesAsync(); }
        catch (DbUpdateException)
        {
            // Possible race against the unique index — pretend the second
            // request was a no-op rather than 500'ing.
            return Conflict(new { error = "Like state changed concurrently. Retry." });
        }

        var count = await _db.BlogLikes.CountAsync(l => l.ArticleId == articleId);
        return Ok(new { liked = nowLiked, likeCount = count });
    }
}
