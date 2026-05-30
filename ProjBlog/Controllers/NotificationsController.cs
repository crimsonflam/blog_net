// ============================================================================
//  NotificationsController — read / mark-read / clear notifications
// ----------------------------------------------------------------------------
//  Only the recipient can see their own notifications. We always filter
//  WHERE RecipientUserId = current user, so there is no risk of leaking
//  another user's data even if the IDs were guessed.
// ============================================================================

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjBlog.Data;
using ProjBlog.Models;

namespace ProjBlog.Controllers;

[ApiController]
[Route("api/notifications")]
[Authorize]
public class NotificationsController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly UserManager<ApplicationUser> _users;

    public NotificationsController(ApplicationDbContext db, UserManager<ApplicationUser> users)
    {
        _db = db; _users = users;
    }

    // List newest 50 notifications.
    [HttpGet]
    public async Task<ActionResult<IEnumerable<NotificationDto>>> List()
    {
        var meId = _users.GetUserId(User)!;

        var rows = await _db.Notifications
            .Where(n => n.RecipientUserId == meId)
            .OrderByDescending(n => n.CreatedAt)
            .Take(50)
            .Select(n => new
            {
                n.Id, n.Type, n.ArticleId, n.CommentId, n.IsRead, n.CreatedAt,
                ActorUserName = n.Actor!.UserName ?? "anonymous",
                ArticleTitle = n.ArticleId == null
                    ? null
                    : _db.Articles.Where(a => a.Id == n.ArticleId).Select(a => a.Title).FirstOrDefault(),
            })
            .ToListAsync();

        return Ok(rows.Select(n => new NotificationDto(
            n.Id, n.Type.ToString(), n.ActorUserName,
            n.ArticleId, n.ArticleTitle, n.CommentId,
            n.IsRead, n.CreatedAt)));
    }

    // Lightweight endpoint the navbar polls every 30 seconds.
    [HttpGet("unread-count")]
    public async Task<ActionResult<object>> UnreadCount()
    {
        var meId = _users.GetUserId(User)!;
        var count = await _db.Notifications
            .CountAsync(n => n.RecipientUserId == meId && !n.IsRead);
        return Ok(new { count });
    }

    [HttpPost("{id:int}/mark-read")]
    public async Task<IActionResult> MarkRead(int id)
    {
        var meId = _users.GetUserId(User)!;
        var n = await _db.Notifications
            .FirstOrDefaultAsync(x => x.Id == id && x.RecipientUserId == meId);
        if (n == null) return NotFound();
        n.IsRead = true;
        await _db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("mark-all-read")]
    public async Task<IActionResult> MarkAllRead()
    {
        var meId = _users.GetUserId(User)!;
        await _db.Notifications
            .Where(n => n.RecipientUserId == meId && !n.IsRead)
            .ExecuteUpdateAsync(u => u.SetProperty(n => n.IsRead, true));
        return NoContent();
    }

    [HttpDelete]
    public async Task<IActionResult> ClearAll()
    {
        var meId = _users.GetUserId(User)!;
        await _db.Notifications
            .Where(n => n.RecipientUserId == meId)
            .ExecuteDeleteAsync();
        return NoContent();
    }
}
