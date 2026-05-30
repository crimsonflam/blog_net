// ============================================================================
//  Engagement entities: CommentVote, BlogLike, Notification
// ----------------------------------------------------------------------------
//  These three small classes live in one file because they're all simple
//  "junction" / "event log" tables that pair a user with another entity.
//
//  Why separate tables (rather than e.g. an integer "score" column)?
//   - Auditability: we keep a row per action with a timestamp.
//   - Idempotency: a unique (UserId, TargetId) index prevents double votes.
//   - Notifications: each vote/like row is a perfect trigger source.
// ============================================================================

using System.ComponentModel.DataAnnotations.Schema;

namespace ProjBlog.Models;

// ---------------------------------------------------------------------------
//  CommentVote — one row per (User, Comment) pair.
//  Value is +1 for upvote, -1 for downvote. The comment "score" is the SUM.
// ---------------------------------------------------------------------------
public class CommentVote
{
    public int Id { get; set; }

    public int CommentId { get; set; }
    [ForeignKey(nameof(CommentId))]
    public Comment? Comment { get; set; }

    public string UserId { get; set; } = string.Empty;
    [ForeignKey(nameof(UserId))]
    public ApplicationUser? User { get; set; }

    // We store -1 or +1. Stored as a small int to make SUM() cheap.
    public int Value { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

// ---------------------------------------------------------------------------
//  BlogLike — one row per (User, Article) pair. Liking is binary, no score.
// ---------------------------------------------------------------------------
public class BlogLike
{
    public int Id { get; set; }

    public int ArticleId { get; set; }
    [ForeignKey(nameof(ArticleId))]
    public Article? Article { get; set; }

    public string UserId { get; set; } = string.Empty;
    [ForeignKey(nameof(UserId))]
    public ApplicationUser? User { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

// ---------------------------------------------------------------------------
//  Notification — an event delivered to one specific user (the recipient).
//  Triggered by another user's action (the actor) on a target (article/comment).
//
//  We don't push in real-time (no WebSockets); the frontend polls every 30s.
//  This is enough for a learning project and avoids SignalR complexity.
// ---------------------------------------------------------------------------
public enum NotificationType
{
    CommentOnYourArticle = 1,
    ReplyToYourComment   = 2,
    VoteOnYourComment    = 3,
    LikeOnYourArticle    = 4,
}

public class Notification
{
    public int Id { get; set; }

    // Who RECEIVES this notification.
    public string RecipientUserId { get; set; } = string.Empty;
    [ForeignKey(nameof(RecipientUserId))]
    public ApplicationUser? Recipient { get; set; }

    // Who TRIGGERED this notification.
    public string ActorUserId { get; set; } = string.Empty;
    [ForeignKey(nameof(ActorUserId))]
    public ApplicationUser? Actor { get; set; }

    public NotificationType Type { get; set; }

    // Targets — nullable because not every notification has both. For example,
    // "LikeOnYourArticle" only has ArticleId; "VoteOnYourComment" has CommentId.
    public int? ArticleId { get; set; }
    public int? CommentId { get; set; }

    public bool IsRead { get; set; } = false;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
