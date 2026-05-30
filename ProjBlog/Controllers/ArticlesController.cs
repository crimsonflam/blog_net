// ============================================================================
//  ArticlesController — list / read / create / update / delete blog posts
// ----------------------------------------------------------------------------
//  Notable additions vs the previous version:
//   - Optional sort=likes  -> orders by number of likes (most liked first)
//   - LikeCount and LikedByMe surfaced on every read endpoint
//   - ImageUrl supported on create/update
//
//  We deliberately do NOT include the comments tree on the LIST endpoint
//  (only on Details). Lists must stay small to scale; comments are loaded
//  lazily on the detail page.
// ============================================================================

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjBlog.Data;
using ProjBlog.Models;

namespace ProjBlog.Controllers;

[ApiController]
[Route("api/articles")]
public class ArticlesController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly UserManager<ApplicationUser> _users;

    public ArticlesController(ApplicationDbContext db, UserManager<ApplicationUser> users)
    {
        _db = db;
        _users = users;
    }

    // ----------------------------------------------------------------- LIST
    // sort: "new" (default) or "likes"
    [HttpGet]
    public async Task<ActionResult<IEnumerable<ArticleListItemDto>>> GetAll(
        [FromQuery] string sort = "new")
    {
        // GetUserId returns null for anonymous callers — that's fine, we just
        // get LikedByMe = false for everyone in that case.
        var meId = _users.GetUserId(User);

        // Build the base IQueryable. ".AsNoTracking()" is a perf hint: EF won't
        // track these entities for changes (we're only reading).
        var q = _db.Articles.AsNoTracking()
            .Include(a => a.Author)
            .AsQueryable();

        q = sort == "likes"
            ? q.OrderByDescending(a => a.Likes.Count).ThenByDescending(a => a.CreatedAt)
            : q.OrderByDescending(a => a.CreatedAt);

        var items = await q.Select(a => new ArticleListItemDto(
            a.Id,
            a.Title,
            a.Content.Length > 200 ? a.Content.Substring(0, 200) + "..." : a.Content,
            a.ImageUrl,
            a.CreatedAt,
            new AuthorDto(a.AuthorId, a.Author!.UserName ?? "anonymous"),
            a.Comments.Count,
            a.Likes.Count,
            meId != null && a.Likes.Any(l => l.UserId == meId)
        )).ToListAsync();

        return Ok(items);
    }

    // ----------------------------------------------------------------- READ
    [HttpGet("{id:int}")]
    public async Task<ActionResult<ArticleDto>> GetById(int id)
    {
        var meId = _users.GetUserId(User);

        // We need: article + author + comments (nested with replies) + votes.
        // We load the FLAT list of comments first then group them into a tree
        // in memory — much cleaner than recursive SQL.
        var article = await _db.Articles
            .Include(a => a.Author)
            .Include(a => a.Likes)
            .Include(a => a.Comments).ThenInclude(c => c.Author)
            .Include(a => a.Comments).ThenInclude(c => c.Votes)
            .FirstOrDefaultAsync(a => a.Id == id);

        if (article == null) return NotFound();

        // Build the tree: top-level first, then attach replies.
        var byParent = article.Comments
            .Where(c => c.ParentCommentId != null)
            .GroupBy(c => c.ParentCommentId!.Value)
            .ToDictionary(g => g.Key, g => g.ToList());

        // Index by id so we can look up "who am I replying to" for the
        // "replied to @username" indicator. This is a single in-memory map —
        // O(1) per lookup, no extra SQL.
        var byId = article.Comments.ToDictionary(c => c.Id);

        CommentDto ToDto(Comment c)
        {
            var score = c.Votes.Sum(v => v.Value);
            var myVote = meId == null ? (int?)null
                : c.Votes.FirstOrDefault(v => v.UserId == meId)?.Value;

            // For a reply, look up the username of the comment we're replying
            // to so the frontend can render "replied to @bob" without another
            // round-trip. Null for top-level comments.
            string? replyToAuthor = null;
            if (c.ParentCommentId.HasValue && byId.TryGetValue(c.ParentCommentId.Value, out var parent))
            {
                replyToAuthor = parent.Author?.UserName ?? "anonymous";
            }

            var replies = (byParent.TryGetValue(c.Id, out var rs) ? rs : new List<Comment>())
                .OrderByDescending(r => r.Votes.Sum(v => v.Value))   // sort replies by score too
                .ThenBy(r => r.CreatedAt)
                .Select(ToDto)
                .ToList();

            return new CommentDto(
                c.Id, c.ArticleId, c.Body, c.CreatedAt,
                new AuthorDto(c.AuthorId, c.Author!.UserName ?? "anonymous"),
                c.ParentCommentId,
                replyToAuthor,
                score, myVote, replies);
        }

        var topLevel = article.Comments
            .Where(c => c.ParentCommentId == null)
            .OrderByDescending(c => c.Votes.Sum(v => v.Value))   // <- highest score first
            .ThenBy(c => c.CreatedAt)
            .Select(ToDto)
            .ToList();

        var dto = new ArticleDto(
            article.Id, article.Title, article.Content, article.ImageUrl,
            article.CreatedAt, article.UpdatedAt,
            new AuthorDto(article.AuthorId, article.Author!.UserName ?? "anonymous"),
            article.Likes.Count,
            meId != null && article.Likes.Any(l => l.UserId == meId),
            topLevel);

        return Ok(dto);
    }

    // --------------------------------------------------------------- CREATE
    [Authorize]
    [HttpPost]
    public async Task<ActionResult<object>> Create(CreateArticleDto input)
    {
        var userId = _users.GetUserId(User)!;

        var article = new Article
        {
            Title = input.Title.Trim(),
            Content = input.Content,
            ImageUrl = input.ImageUrl,
            AuthorId = userId,
            CreatedAt = DateTime.UtcNow,
        };

        _db.Articles.Add(article);
        await _db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetById), new { id = article.Id }, new { article.Id });
    }

    // --------------------------------------------------------------- UPDATE
    [Authorize]
    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, UpdateArticleDto input)
    {
        var article = await _db.Articles.FindAsync(id);
        if (article == null) return NotFound();

        var userId = _users.GetUserId(User)!;
        if (article.AuthorId != userId) return Forbid();

        article.Title    = input.Title.Trim();
        article.Content  = input.Content;
        article.ImageUrl = input.ImageUrl;
        article.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return NoContent();
    }

    // --------------------------------------------------------------- DELETE
    [Authorize]
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var article = await _db.Articles.FindAsync(id);
        if (article == null) return NotFound();

        var userId = _users.GetUserId(User)!;
        if (article.AuthorId != userId) return Forbid();

        await DeleteArticleCascadingAsync(_db, id);
        return NoContent();
    }

    // ---------------------------------------------------------------- helper
    // Deletes an article plus all dependents in an order SQLite tolerates.
    //
    // SQLite is unhappy about "multiple cascade paths" (Article -> Comments
    // AND Comment -> Replies), so we declared the Comment self-reference as
    // Restrict and clean it up by hand here. Used by both ArticlesController.Delete
    // (author) and AdminController.DeleteArticle (admin).
    public static async Task DeleteArticleCascadingAsync(ApplicationDbContext db, int articleId)
    {
        // Replies first (they point at their parent comment).
        var replies = db.Comments.Where(c => c.ArticleId == articleId && c.ParentCommentId != null);
        await replies.ExecuteDeleteAsync();

        // Now the top-level comments (their votes cascade away).
        var topLevel = db.Comments.Where(c => c.ArticleId == articleId);
        await topLevel.ExecuteDeleteAsync();

        // And finally the article (likes cascade on its FK).
        await db.Articles.Where(a => a.Id == articleId).ExecuteDeleteAsync();
    }
}
