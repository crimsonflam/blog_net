// ============================================================================
//  ApplicationDbContext — gateway to the database
// ----------------------------------------------------------------------------
//  We use IdentityDbContext<ApplicationUser> so our custom user type with
//  IsActive / IsAdmin / CreatedAt is stored in the AspNetUsers table.
//
//  OnModelCreating configures:
//   1. Cascade deletes from Article -> Comments -> Replies -> Votes/Likes
//   2. Unique indexes that enforce "one vote per (user, comment)" and
//      "one like per (user, article)" — preventing duplicates at DB level
//      is much safer than only checking in the controller.
//   3. NO cascade from ApplicationUser deletes (we never delete users
//      because doing so would cascade-wipe their articles and comments).
// ============================================================================

using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using ProjBlog.Models;

namespace ProjBlog.Data;

public class ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
    : IdentityDbContext<ApplicationUser>(options)
{
    public DbSet<Article>       Articles      => Set<Article>();
    public DbSet<Comment>       Comments      => Set<Comment>();
    public DbSet<CommentVote>   CommentVotes  => Set<CommentVote>();
    public DbSet<BlogLike>      BlogLikes     => Set<BlogLike>();
    public DbSet<Notification>  Notifications => Set<Notification>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        base.OnModelCreating(b);

        // ---- Article / Author : do NOT cascade (would lose content if user deleted) ----
        b.Entity<Article>()
            .HasOne(a => a.Author).WithMany().HasForeignKey(a => a.AuthorId)
            .OnDelete(DeleteBehavior.Restrict);

        // ---- Article -> Comments : cascade (delete article, drop its comments) ----
        b.Entity<Comment>()
            .HasOne(c => c.Article).WithMany(a => a.Comments).HasForeignKey(c => c.ArticleId)
            .OnDelete(DeleteBehavior.Cascade);

        // ---- Comment / Author : restrict ----
        b.Entity<Comment>()
            .HasOne(c => c.Author).WithMany().HasForeignKey(c => c.AuthorId)
            .OnDelete(DeleteBehavior.Restrict);

        // ---- Comment -> Replies (self-reference) ----
        // We use Restrict here. If we used Cascade SQLite would complain about
        // multiple cascade paths (Article -> Comments AND Comment -> Replies).
        // We instead delete replies manually in CommentsController.Delete.
        b.Entity<Comment>()
            .HasOne(c => c.ParentComment).WithMany(c => c.Replies)
            .HasForeignKey(c => c.ParentCommentId)
            .OnDelete(DeleteBehavior.Restrict);

        // ---- CommentVote : unique (UserId, CommentId) ----
        b.Entity<CommentVote>()
            .HasIndex(v => new { v.UserId, v.CommentId })
            .IsUnique();

        b.Entity<CommentVote>()
            .HasOne(v => v.Comment).WithMany(c => c.Votes).HasForeignKey(v => v.CommentId)
            .OnDelete(DeleteBehavior.Cascade);

        b.Entity<CommentVote>()
            .HasOne(v => v.User).WithMany().HasForeignKey(v => v.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        // ---- BlogLike : unique (UserId, ArticleId) ----
        b.Entity<BlogLike>()
            .HasIndex(l => new { l.UserId, l.ArticleId })
            .IsUnique();

        b.Entity<BlogLike>()
            .HasOne(l => l.Article).WithMany(a => a.Likes).HasForeignKey(l => l.ArticleId)
            .OnDelete(DeleteBehavior.Cascade);

        b.Entity<BlogLike>()
            .HasOne(l => l.User).WithMany().HasForeignKey(l => l.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        // ---- Notifications : restrict on both Recipient & Actor (don't lose history) ----
        b.Entity<Notification>()
            .HasOne(n => n.Recipient).WithMany().HasForeignKey(n => n.RecipientUserId)
            .OnDelete(DeleteBehavior.Restrict);

        b.Entity<Notification>()
            .HasOne(n => n.Actor).WithMany().HasForeignKey(n => n.ActorUserId)
            .OnDelete(DeleteBehavior.Restrict);

        // Index for the common query "give me my unread notifications, newest first".
        b.Entity<Notification>()
            .HasIndex(n => new { n.RecipientUserId, n.IsRead, n.CreatedAt });
    }
}
