// ============================================================================
//  ApplicationUser — our custom user type
// ----------------------------------------------------------------------------
//  Extends Identity's IdentityUser with project-specific fields:
//   - IsActive    : when false, the account is fully locked out (any auth call
//                   returns 401/403 thanks to ActiveUserClaimsTransformation).
//   - Role        : User / Admin / SuperAdmin (replaces the old IsAdmin bool).
//                   See `UserRole` enum below for what each tier can do.
//   - CreatedAt   : for the admin user list ("joined on").
//
//  Why a role enum instead of two booleans (IsAdmin + IsSuperAdmin)?
//  Roles are mutually exclusive in our model (you're exactly one of the three).
//  An enum makes that constraint explicit and stops "IsSuperAdmin without
//  IsAdmin" bugs from being representable at all.
//
//  Naming note on UserName:
//  IdentityUser already ships with a `UserName` column (the unique handle for
//  login + display). We use that column directly for the @username shown in
//  the UI. `Email` is stored separately and only revealed in private contexts
//  (the user's own /me, the admin dashboard).
// ============================================================================

using Microsoft.AspNetCore.Identity;

namespace ProjBlog.Models;

public enum UserRole
{
    User       = 0,   // default: regular blog reader/writer
    Admin      = 1,   // normal admin, scoped powers (see DOCUMENTATION.md matrix)
    SuperAdmin = 2,   // omnipotent (with the self-protection rails)
}

public class ApplicationUser : IdentityUser
{
    public bool IsActive { get; set; } = true;

    public UserRole Role { get; set; } = UserRole.User;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
