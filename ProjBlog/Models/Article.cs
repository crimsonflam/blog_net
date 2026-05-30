// ============================================================================
//  Article entity
// ----------------------------------------------------------------------------
//  Represents one blog post stored in the "Articles" table.
//  Relationships:
//   - 1 article → many Comments
//   - 1 article → many BlogLikes
//   - 1 article → 1 Author (ApplicationUser)
//
//  We expose Likes as a navigation list so we can use Comments.Count and
//  Likes.Count directly in LINQ projections (single SQL query, no N+1).
// ============================================================================

using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ProjBlog.Models;

public class Article
{
    public int Id { get; set; }

    [Required(ErrorMessage = "Title is required.")]
    [StringLength(200, ErrorMessage = "Title must be 200 characters or fewer.")]
    public string Title { get; set; } = string.Empty;

    [Required(ErrorMessage = "Content is required.")]
    public string Content { get; set; } = string.Empty;

    // Optional cover image. Stored as a relative URL (e.g. "/uploads/abc.jpg")
    // that the API serves from wwwroot. NULL means "no image".
    public string? ImageUrl { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }

    // Foreign key to the author. Set by the controller AFTER validation,
    // so no [Required] attribute here (would fail ModelState).
    public string AuthorId { get; set; } = string.Empty;

    [ForeignKey(nameof(AuthorId))]
    public ApplicationUser? Author { get; set; }

    // Navigation collections — populated by EF when we .Include() them.
    public List<Comment> Comments { get; set; } = new();
    public List<BlogLike> Likes { get; set; } = new();
}
