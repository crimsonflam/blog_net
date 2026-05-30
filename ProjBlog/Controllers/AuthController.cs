// ============================================================================
//  AuthController — registration, login, "who am I", admin bootstrap
// ----------------------------------------------------------------------------
//  We OWN both /api/auth/register and /api/auth/login so we can enforce
//  product rules at the door:
//   - Register: chooses a username separate from email; auto-set IsActive/CreatedAt.
//   - Login   : refuses deactivated accounts with a clear error before issuing
//               a token (the bearer scheme would otherwise hand out one and
//               every subsequent call would 403 with no explanation).
//
//  The built-in MapIdentityApi (/login, /refresh, ...) is still mounted in
//  Program.cs; we just instruct the frontend to use our endpoints.
// ============================================================================

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.BearerToken;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjBlog.Data;
using ProjBlog.Models;

namespace ProjBlog.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly UserManager<ApplicationUser> _users;
    private readonly SignInManager<ApplicationUser> _signInManager;
    private readonly ApplicationDbContext _db;

    public AuthController(
        UserManager<ApplicationUser> users,
        SignInManager<ApplicationUser> signInManager,
        ApplicationDbContext db)
    {
        _users = users;
        _signInManager = signInManager;
        _db = db;
    }

    // ----------------------------------------------------------------- REGISTER
    // Body: { email, userName, password }
    // The userName is the user-chosen @handle. Email is required for account
    // recovery (and shown only in private contexts).
    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterDto input)
    {
        // Uniqueness for UserName is enforced by Identity (NormalizedUserName
        // has a unique index). We pre-check here so we can return a clear
        // {field: errors} shape rather than Identity's generic one.
        var taken = await _users.FindByNameAsync(input.UserName);
        if (taken != null)
            return BadRequest(new { errors = new { userName = new[] { "Username already taken." } } });

        var user = new ApplicationUser
        {
            UserName  = input.UserName,
            Email     = input.Email,
            IsActive  = true,
            Role      = UserRole.User,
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

        return Ok(new { id = user.Id, userName = user.UserName });
    }

    // ----------------------------------------------------- USERNAME AVAILABILITY
    // Polled live from the registration form. Returns:
    //   { userName, available, reason? }
    [HttpGet("check-username")]
    public async Task<ActionResult<UserNameAvailabilityDto>> CheckUserName([FromQuery] string userName)
    {
        // Validate format up front so the API gives the same answer as the form would.
        if (string.IsNullOrWhiteSpace(userName) ||
            !System.Text.RegularExpressions.Regex.IsMatch(userName, "^[a-zA-Z0-9_]{3,20}$"))
        {
            return Ok(new UserNameAvailabilityDto(userName ?? "", false,
                "3-20 characters, letters/digits/underscore only."));
        }

        var taken = await _users.FindByNameAsync(userName);
        return Ok(taken == null
            ? new UserNameAvailabilityDto(userName, true,  null)
            : new UserNameAvailabilityDto(userName, false, "Already taken."));
    }

    // ----------------------------------------------------------------- LOGIN
    // Body: { emailOrUserName, password }
    //
    // Status-code contract:
    //   200  + bearer token bundle (written by SignInManager via the bearer scheme)
    //   400  invalid credentials (wrong username/email or wrong password)
    //   403  deactivated account — the body carries { error, code: "DEACTIVATED" }
    //
    // We check IsActive BEFORE handing out a token, otherwise the user would
    // receive a valid token and then get unexplained 401/403s on every call.
    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginDto input)
    {
        // Resolve user — accept either an email or a username.
        var user = input.EmailOrUserName.Contains('@')
            ? await _users.FindByEmailAsync(input.EmailOrUserName)
            : await _users.FindByNameAsync(input.EmailOrUserName);

        // Generic "invalid credentials" message — don't leak whether the account exists.
        if (user == null)
            return BadRequest(new { error = "Invalid credentials.", code = "INVALID_CREDENTIALS" });

        if (!user.IsActive)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new
            {
                error = "Your account has been deactivated. Please contact support.",
                code  = "DEACTIVATED"
            });
        }

        // Confirm password without writing any cookie/auth state yet.
        var ok = await _users.CheckPasswordAsync(user, input.Password);
        if (!ok)
            return BadRequest(new { error = "Invalid credentials.", code = "INVALID_CREDENTIALS" });

        // Hand off to SignInManager configured for the Bearer scheme.
        // PasswordSignInAsync with the bearer scheme writes the token bundle
        // ({ tokenType, accessToken, expiresIn, refreshToken }) directly to
        // the response body — we just return Empty so the framework doesn't
        // overwrite it.
        _signInManager.AuthenticationScheme = IdentityConstants.BearerScheme;
        await _signInManager.PasswordSignInAsync(user, input.Password,
            isPersistent: false, lockoutOnFailure: true);

        return Empty;
    }

    // ----------------------------------------------------------------- ME
    [Authorize]
    [HttpGet("me")]
    public async Task<ActionResult<MeDto>> Me()
    {
        var me = await _users.GetUserAsync(User);
        if (me == null) return Unauthorized();
        return Ok(new MeDto(me.Id, me.Email ?? "", me.UserName ?? "",
                            me.IsActive, me.Role.ToString()));
    }

    // ------------------------------------------------------- BOOTSTRAP ADMIN
    // First authenticated caller becomes SUPER ADMIN when no super admin
    // exists yet. After that, returns 409 Conflict.
    [Authorize]
    [HttpPost("bootstrap-admin")]
    public async Task<IActionResult> BootstrapAdmin()
    {
        var superExists = await _db.Users.AnyAsync(u => u.Role == UserRole.SuperAdmin);
        if (superExists) return Conflict(new { error = "A super admin already exists." });

        var me = await _users.GetUserAsync(User);
        if (me == null) return Unauthorized();

        me.Role = UserRole.SuperAdmin;
        await _users.UpdateAsync(me);
        return NoContent();
    }
}
