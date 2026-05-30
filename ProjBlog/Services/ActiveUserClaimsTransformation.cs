// ============================================================================
//  ActiveUserClaimsTransformation
// ----------------------------------------------------------------------------
//  Runs after the bearer token is validated, before the controller fires.
//
//  Responsibilities:
//   1. Look up the user in the database.
//   2. If they are deactivated → strip the principal (every [Authorize] then
//      returns 401/403).
//   3. Inject a "role" claim ("User", "Admin", or "SuperAdmin") so the
//      authorization policies in Program.cs can be checked WITHOUT a DB
//      round-trip on every request.
//
//  Why ClaimsTransformation?
//   - It's the standard ASP.NET hook for "augment principal after the auth
//     scheme runs", invoked exactly once per request.
//   - Keeps controllers free of admin-checking boilerplate.
// ============================================================================

using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Identity;
using ProjBlog.Models;

namespace ProjBlog.Services;

public class ActiveUserClaimsTransformation : IClaimsTransformation
{
    private readonly UserManager<ApplicationUser> _users;

    // Marker so we don't transform the same principal twice (the transformation
    // runs on every Authorize call; we cache the result on the principal itself).
    private const string TransformedMarker = "projblog:transformed";

    // The single claim type used by the "Admin" and "SuperAdmin" policies
    // (registered in Program.cs).
    public const string RoleClaim = "projblog:role";

    public ActiveUserClaimsTransformation(UserManager<ApplicationUser> users) => _users = users;

    public async Task<ClaimsPrincipal> TransformAsync(ClaimsPrincipal principal)
    {
        if (principal.Identity is not ClaimsIdentity id || !id.IsAuthenticated) return principal;
        if (principal.HasClaim(c => c.Type == TransformedMarker)) return principal;

        var user = await _users.GetUserAsync(principal);
        if (user == null) return principal;

        if (!user.IsActive)
        {
            // Replace the principal with an anonymous one. Any [Authorize]
            // beyond this point sees an unauthenticated user → 401.
            return new ClaimsPrincipal(new ClaimsIdentity());
        }

        id.AddClaim(new Claim(TransformedMarker, "1"));
        // Always add the role claim — value is one of "User", "Admin", "SuperAdmin".
        id.AddClaim(new Claim(RoleClaim, user.Role.ToString()));

        return principal;
    }
}
