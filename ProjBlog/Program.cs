// ============================================================================
//  Program.cs — backend entry point (API only)
// ----------------------------------------------------------------------------
//  Wires up:
//    - DbContext (SQLite)
//    - Identity with ApplicationUser + bearer-token API endpoints
//    - Authorization with an "Admin" policy
//    - CORS for the React dev server (http://localhost:5173)
//    - Controllers + JSON ref-cycle handling
//    - Static files (so uploaded images at /uploads/* are served)
//    - ActiveUserClaimsTransformation (deactivated users are blocked)
//    - NotificationService DI registration
// ============================================================================

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using ProjBlog.Data;
using ProjBlog.Models;
using ProjBlog.Services;

var builder = WebApplication.CreateBuilder(args);

// ---------- 1) Database ----------------------------------------------------
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("Connection string 'DefaultConnection' not found.");

builder.Services.AddDbContext<ApplicationDbContext>(opt => opt.UseSqlite(connectionString));
builder.Services.AddDatabaseDeveloperPageExceptionFilter();

// ---------- 2) Identity (with our ApplicationUser) -------------------------
// AddIdentityApiEndpoints<ApplicationUser> registers the bearer-token API,
// including /login and /refresh that we keep using as-is. We replace /register
// with our own (Controllers/AuthController) so we can set IsActive/CreatedAt.
builder.Services.AddIdentityApiEndpoints<ApplicationUser>(opt =>
{
    opt.SignIn.RequireConfirmedAccount = false;
})
.AddEntityFrameworkStores<ApplicationDbContext>();

// Claims transformation: runs on every request, blocks deactivated users.
builder.Services.AddScoped<IClaimsTransformation, ActiveUserClaimsTransformation>();

// ---------- 3) Authorization policies --------------------------------------
// Two policies, both keyed off the "projblog:role" claim injected by
// ActiveUserClaimsTransformation:
//   - "Admin"      : grants entry to normal admins AND super-admins
//   - "SuperAdmin" : grants entry ONLY to super-admins (used for
//                    role promotion/demotion endpoints)
// Per-row guards (e.g. "an admin can't deactivate another admin") live in
// AdminController where the target user identity is known.
builder.Services.AddAuthorization(opt =>
{
    opt.AddPolicy("Admin",
        p => p.RequireClaim(ActiveUserClaimsTransformation.RoleClaim, "Admin", "SuperAdmin"));

    opt.AddPolicy("SuperAdmin",
        p => p.RequireClaim(ActiveUserClaimsTransformation.RoleClaim, "SuperAdmin"));
});

// ---------- 4) CORS --------------------------------------------------------
const string CorsPolicy = "AllowReactDev";
builder.Services.AddCors(opt => opt.AddPolicy(CorsPolicy, p =>
    p.WithOrigins("http://localhost:5173", "http://127.0.0.1:5173")
     .AllowAnyHeader()
     .AllowAnyMethod()
     .AllowCredentials()));

// ---------- 5) Controllers + JSON ------------------------------------------
builder.Services.AddControllers().AddJsonOptions(opt =>
{
    opt.JsonSerializerOptions.ReferenceHandler =
        System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles;
});

// ---------- 6) Application services ----------------------------------------
builder.Services.AddScoped<NotificationService>();

var app = builder.Build();

// ---------- 7) Pipeline ----------------------------------------------------
if (app.Environment.IsDevelopment())
{
    app.UseMigrationsEndPoint();
}

// Static files: serves wwwroot/* and especially wwwroot/uploads/<file>.
// We add it BEFORE auth so uploaded images can be reached without a token
// (the URLs themselves contain unguessable GUIDs, which is enough for dev).
app.UseStaticFiles();

app.UseCors(CorsPolicy);
app.UseAuthentication();
app.UseAuthorization();

// Identity endpoints (POST /login etc.). Our /api/auth/register supersedes
// the built-in /register — we just instruct the React app to use ours.
app.MapIdentityApi<ApplicationUser>();

app.MapControllers();

app.Run();
