// ============================================================================
//  Comment entity (supports nested replies)
// ----------------------------------------------------------------------------
//  Replies are modelled with a self-referencing foreign key:
//      Comment.ParentCommentId -> Comment.Id
//
//  A top-level comment has ParentCommentId = NULL. A reply points to the
//  comment it answers. We keep the tree flat (one level deep in UI) for
//  simplicity, but the schema supports arbitrary depth.
//
//  Score = sum of Votes.Value. Voting is one row per (Comment, User) thanks
//  to a unique index in DbContext.OnModelCreating, so a user cannot vote
//  twice. Switching vote direction is an UPDATE, not an INSERT (see VotesController).
// ============================================================================

using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ProjBlog.Models;

public class Comment
{
    public int Id { get; set; }

    [Required(ErrorMessage = "Comment body cannot be empty.")]
    [StringLength(1000, ErrorMessage = "Comment must be 1000 characters or fewer.")]
    public string Body { get; set; } = string.Empty;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // ---- Parent article ----
    public int ArticleId { get; set; }
    [ForeignKey(nameof(ArticleId))]
    public Article? Article { get; set; }

    // ---- Author ----
    public string AuthorId { get; set; } = string.Empty;
    [ForeignKey(nameof(AuthorId))]
    public ApplicationUser? Author { get; set; }

    // ---- Self-reference: NULL for top-level, otherwise = parent comment id ----
    public int? ParentCommentId { get; set; }
    [ForeignKey(nameof(ParentCommentId))]
    public Comment? ParentComment { get; set; }

    public List<Comment> Replies { get; set; } = new();

    // ---- Votes (one row per user) ----
    public List<CommentVote> Votes { get; set; } = new();
}
