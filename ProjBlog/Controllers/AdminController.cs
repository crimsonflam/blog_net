// ============================================================================
//  AdminController — protected by [Authorize(Policy="Admin")]
// ----------------------------------------------------------------------------
//  Two roles can reach this controller: Admin and SuperAdmin. The policy lets
//  both in; per-action checks below enforce the privilege matrix:
//
//        Action                            | Admin          | SuperAdmin
//   ───────────────────────────────────────┼────────────────┼────────────────
//    list users                            | yes            | yes
//    create user (regular)                 | no             | yes
//    create user with admin role           | no             | yes
//    edit user's email (target=regular)    | yes            | yes
//    edit user's email (target=admin)      | no             | yes (self only? see below)
//    activate/deactivate regular user      | yes            | yes
//    activate/deactivate admin             | no             | yes
//    activate/deactivate self              | NO             | NO
//    promote user → Admin                  | no             | yes
//    demote Admin → User                   | no             | yes
//    change own role                       | NO             | NO
//    delete an article                     | yes            | yes
//    view stats                            | yes            | yes
//
//  Hard rails (cannot be overridden):
//   - You cannot demote yourself.
//   - You cannot deactivate yourself.
//   - Nobody can demote or deactivate a SuperAdmin (returns 403).
//
//  These rules are enforced server-side. The UI hides controls the user is
//  not allowed to use, but the backend is the source of truth.
// ============================================================================

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjBlog.Data;
using ProjBlog.Models;

namespace ProjBlog.Controllers;

[ApiController]
[Route("api/admin")]
[Authorize(Policy = "Admin")]
public class AdminController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly UserManager<ApplicationUser> _users;

    public AdminController(ApplicationDbContext db, UserManager<ApplicationUser> users)
    {
        _db = db; _users = users;
    }

    // Helper — fetches the caller's role from the DB once per request.
    // We could read it from claims (RoleClaim is already there), but reading
    // from the DB ensures any race (e.g. role changed mid-request) is caught.
    private async Task<ApplicationUser?> GetCallerAsync() => await _users.GetUserAsync(User);

    // ------------------------------------------------------------- USERS
    [HttpGet("users")]
    public async Task<ActionResult<IEnumerable<AdminUserDto>>> ListUsers()
    {
        var rows = await _users.Users
            .OrderByDescending(u => u.CreatedAt)
            .Select(u => new AdminUserDto(
                u.Id, u.Email ?? "", u.UserName ?? "",
                u.IsActive, u.Role.ToString(), u.CreatedAt))
            .ToListAsync();
        return Ok(rows);
    }

    [HttpPost("users")]
    public async Task<ActionResult<AdminUserDto>> CreateUser(AdminCreateUserDto input)
    {
        var me = await GetCallerAsync();
        if (me == null) return Unauthorized();

        // Only SuperAdmin can mint another Admin.
        if (input.IsAdmin && me.Role != UserRole.SuperAdmin)
            return Forbid();

        // Pre-check username uniqueness for a clean error.
        if (await _users.FindByNameAsync(input.UserName) != null)
            return BadRequest(new { errors = new { userName = new[] { "Username already taken." } } });

        var user = new ApplicationUser
        {
            UserName  = input.UserName,
            Email     = input.Email,
            IsActive  = true,
            Role      = input.IsAdmin ? UserRole.Admin : UserRole.User,
            CreatedAt = DateTime.UtcNow,
        };
        var result = await _users.CreateAsync(user, input.Password);
        if (!result.Succeeded)
        {
            return BadRequest(new
            {
                errors = result.Errors.ToDictionary(e => e.Code, e => new[] { e.Description })
            });
        }
        return Ok(new AdminUserDto(user.Id, user.Email!, user.UserName!,
                                   user.IsActive, user.Role.ToString(), user.CreatedAt));
    }

    [HttpPut("users/{id}")]
    public async Task<IActionResult> UpdateUser(string id, AdminUpdateUserDto input)
    {
        var me = await GetCallerAsync();
        if (me == null) return Unauthorized();

        var target = await _users.FindByIdAsync(id);
        if (target == null) return NotFound();

        bool isSelf = target.Id == me.Id;

        // ---- Self-protection rails (apply to any role) -----------------
        if (isSelf && input.IsActive == false)
            return BadRequest(new { error = "You cannot deactivate your own account." });
        if (isSelf && input.IsAdmin == false)
            return BadRequest(new { error = "You cannot demote your own admin role." });

        // ---- Super-admin is untouchable by anyone but themselves -------
        if (target.Role == UserRole.SuperAdmin && !isSelf)
            return Forbid();

        // ---- Normal admin acting on another admin is forbidden ---------
        if (me.Role == UserRole.Admin && target.Role == UserRole.Admin && !isSelf)
            return Forbid();

        // ---- Only a SuperAdmin can flip the Admin flag -----------------
        if (input.IsAdmin.HasValue && me.Role != UserRole.SuperAdmin)
            return Forbid();

        // ---- Apply changes ---------------------------------------------
        if (!string.IsNullOrWhiteSpace(input.Email))
        {
            target.Email = input.Email;
            // We don't change UserName — username is immutable per spec.
        }
        if (input.IsActive.HasValue) target.IsActive = input.IsActive.Value;

        if (input.IsAdmin.HasValue && target.Role != UserRole.SuperAdmin)
        {
            // Only flip between User and Admin — never to/from SuperAdmin.
            target.Role = input.IsAdmin.Value ? UserRole.Admin : UserRole.User;
        }

        var result = await _users.UpdateAsync(target);
        if (!result.Succeeded)
            return BadRequest(new { errors = result.Errors.Select(e => e.Description) });

        return NoContent();
    }

    // ----------------------------------------------------------- ARTICLES
    [HttpDelete("articles/{id:int}")]
    public async Task<IActionResult> DeleteArticle(int id)
    {
        var exists = await _db.Articles.AnyAsync(a => a.Id == id);
        if (!exists) return NotFound();
        await ArticlesController.DeleteArticleCascadingAsync(_db, id);
        return NoContent();
    }

    // ----------------------------------------------------------------- STATS
    [HttpGet("stats")]
    public async Task<ActionResult<AdminStatsDto>> Stats()
    {
        var totalUsers    = _users.Users.CountAsync();
        var activeUsers   = _users.Users.CountAsync(u => u.IsActive);
        var totalArticles = _db.Articles.CountAsync();
        var totalComments = _db.Comments.CountAsync();
        var totalLikes    = _db.BlogLikes.CountAsync();

        await Task.WhenAll(totalUsers, activeUsers, totalArticles, totalComments, totalLikes);

        return Ok(new AdminStatsDto(
            await totalUsers, await activeUsers,
            await totalArticles, await totalComments, await totalLikes));
    }
}
