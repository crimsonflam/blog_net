// ============================================================================
//  NotificationService
// ----------------------------------------------------------------------------
//  Centralises notification creation so the producing controllers stay tidy.
//  Every "create notification" call is a single line at the call site:
//      await _notify.NotifyAsync(recipient, actor, NotificationType.X, articleId, commentId);
//
//  Why a service rather than a free function?
//   - Registered as scoped in DI so each request gets its own DbContext.
//   - Easy to swap (e.g. replace with a Slack/email backend later).
//
//  Guarding against self-notifications: we never create a notification when
//  actor == recipient. Nobody needs "you liked your own post".
// ============================================================================

using ProjBlog.Data;
using ProjBlog.Models;

namespace ProjBlog.Services;

public class NotificationService
{
    private readonly ApplicationDbContext _db;

    public NotificationService(ApplicationDbContext db) => _db = db;

    // Inserts a Notification row. Caller is responsible for SaveChangesAsync,
    // so we can batch with the action that triggered the notification inside
    // a single transaction (atomic: either both happen or neither).
    public void Enqueue(
        string recipientUserId,
        string actorUserId,
        NotificationType type,
        int? articleId = null,
        int? commentId = null)
    {
        // Skip self-notifications (commenting on your own post shouldn't ping you).
        if (recipientUserId == actorUserId) return;

        _db.Notifications.Add(new Notification
        {
            RecipientUserId = recipientUserId,
            ActorUserId = actorUserId,
            Type = type,
            ArticleId = articleId,
            CommentId = commentId,
            IsRead = false,
            CreatedAt = DateTime.UtcNow,
        });
    }
}
