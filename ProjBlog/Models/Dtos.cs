// ============================================================================
//  DTOs — every shape that crosses the API boundary
// ----------------------------------------------------------------------------
//  Naming convention:
//   - "Dto"          = read shape (server -> client)
//   - "CreateXxxDto" = write shape for POST (client -> server)
//   - "UpdateXxxDto" = write shape for PUT  (client -> server)
//
//  Roles in DTOs:
//   - Email is included ONLY in shapes the user is privileged to see
//     (their own /me, the admin dashboard's user list). Everywhere else
//     (article author, comment author, replies) we ship UserName as the
//     public @handle.
// ============================================================================

using System.ComponentModel.DataAnnotations;

namespace ProjBlog.Models;

// ---------------------- Common (PUBLIC author info) ------------------------
// Used inside articles, comments and replies — NEVER includes email.
public record AuthorDto(string Id, string UserName);

// ---------------------- Comments + replies + votes -------------------------
public record CommentDto(
    int Id,
    int ArticleId,
    string Body,
    DateTime CreatedAt,
    AuthorDto Author,
    int? ParentCommentId,
    // Display-only: @username of the parent comment's author, for the
    // "replied to @bob" line in the UI. Null for top-level comments.
    string? ReplyToAuthorName,
    int Score,                // SUM(votes.value)
    int? MyVote,              // -1 / +1 / null for the currently logged-in user
    List<CommentDto> Replies);

public class CreateCommentDto
{
    [Required]
    public int ArticleId { get; set; }

    // NULL → top-level comment; otherwise → reply to this comment.
    public int? ParentCommentId { get; set; }

    [Required, StringLength(1000)]
    public string Body { get; set; } = string.Empty;
}

public class VoteDto
{
    // +1 to upvote, -1 to downvote, 0 to remove the vote.
    [Range(-1, 1)]
    public int Value { get; set; }
}

// ---------------------- Articles + likes -----------------------------------
public record ArticleListItemDto(
    int Id,
    string Title,
    string Excerpt,
    string? ImageUrl,
    DateTime CreatedAt,
    AuthorDto Author,
    int CommentCount,
    int LikeCount,
    bool LikedByMe);

public record ArticleDto(
    int Id,
    string Title,
    string Content,
    string? ImageUrl,
    DateTime CreatedAt,
    DateTime? UpdatedAt,
    AuthorDto Author,
    int LikeCount,
    bool LikedByMe,
    List<CommentDto> Comments);

public class CreateArticleDto
{
    [Required, StringLength(200)]
    public string Title { get; set; } = string.Empty;

    [Required]
    public string Content { get; set; } = string.Empty;

    public string? ImageUrl { get; set; }
}

public class UpdateArticleDto
{
    [Required, StringLength(200)]
    public string Title { get; set; } = string.Empty;

    [Required]
    public string Content { get; set; } = string.Empty;

    public string? ImageUrl { get; set; }
}

// ---------------------- Uploads --------------------------------------------
public record UploadedFileDto(string Url, long Size, string ContentType);

// ---------------------- Notifications --------------------------------------
public record NotificationDto(
    int Id,
    string Type,            // e.g. "CommentOnYourArticle"
    string ActorUserName,
    int? ArticleId,
    string? ArticleTitle,
    int? CommentId,
    bool IsRead,
    DateTime CreatedAt);

// ---------------------- Admin ----------------------------------------------
// Email IS shown here — this DTO is only returned to admins.
public record AdminUserDto(
    string Id,
    string Email,
    string UserName,
    bool IsActive,
    string Role,                 // "User" / "Admin" / "SuperAdmin"
    DateTime CreatedAt);

public class AdminCreateUserDto
{
    [Required, EmailAddress]
    public string Email { get; set; } = string.Empty;

    [Required]
    [RegularExpression("^[a-zA-Z0-9_]{3,20}$",
        ErrorMessage = "Username must be 3-20 chars, letters/digits/underscore.")]
    public string UserName { get; set; } = string.Empty;

    [Required, MinLength(6)]
    public string Password { get; set; } = string.Empty;

    // Admins can mark new users as Admin. Only a SuperAdmin's request will
    // actually be accepted by the controller — see role-checking logic there.
    public bool IsAdmin { get; set; } = false;
}

public class AdminUpdateUserDto
{
    [EmailAddress]
    public string? Email { get; set; }

    public bool? IsActive { get; set; }

    // True = promote to Admin, False = demote to User.
    // Only SuperAdmin can flip this.
    public bool? IsAdmin { get; set; }
}

public record AdminStatsDto(
    int TotalUsers,
    int ActiveUsers,
    int TotalArticles,
    int TotalComments,
    int TotalLikes);

// ---------------------- Auth -----------------------------------------------
public class RegisterDto
{
    [Required, EmailAddress]
    public string Email { get; set; } = string.Empty;

    // The public @handle. We enforce alphanumerics + underscore, 3-20 chars,
    // both at the DTO layer (early friendly error) and via a unique index
    // (UserName is already UNIQUE under Identity's NormalizedUserName column).
    [Required]
    [RegularExpression("^[a-zA-Z0-9_]{3,20}$",
        ErrorMessage = "Username must be 3-20 chars, letters/digits/underscore.")]
    public string UserName { get; set; } = string.Empty;

    [Required, MinLength(6)]
    public string Password { get; set; } = string.Empty;
}

public class LoginDto
{
    // We accept either an email or a username here.
    [Required]
    public string EmailOrUserName { get; set; } = string.Empty;

    [Required]
    public string Password { get; set; } = string.Empty;
}

public record MeDto(
    string Id,
    string Email,
    string UserName,
    bool IsActive,
    string Role);            // "User" / "Admin" / "SuperAdmin"

// Username availability probe used by the registration form.
public record UserNameAvailabilityDto(string UserName, bool Available, string? Reason);
