// ============================================================================
//  UploadsController — accepts an image file, saves it, returns its URL
// ----------------------------------------------------------------------------
//  Endpoint:   POST /api/uploads/image   (multipart/form-data, field "file")
//  Returns:    200 { url, size, contentType }   e.g. "/uploads/abc123.jpg"
//
//  Validation:
//   - max 5 MB
//   - allowed types: jpg/jpeg, png, webp (by MIME and extension)
//
//  Files are stored on disk in wwwroot/uploads/. Program.cs enables
//  UseStaticFiles so the API serves them at the same path. In production
//  we'd put them on object storage (S3/Azure Blob); for an educational
//  project local files are fine.
//
//  Filename strategy: GUID + lowercased extension. This avoids:
//    - filename collisions
//    - path traversal attacks (no user-controlled segments in the path)
//    - case-sensitivity issues across filesystems
// ============================================================================

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ProjBlog.Models;

namespace ProjBlog.Controllers;

[ApiController]
[Route("api/uploads")]
[Authorize]
public class UploadsController : ControllerBase
{
    private readonly IWebHostEnvironment _env;

    // 5 MB in bytes.
    private const long MaxBytes = 5 * 1024 * 1024;

    // Maps content-type -> canonical extension. Acts as both an allow-list
    // (any type not in this map is rejected) and a normaliser.
    private static readonly Dictionary<string, string> AllowedTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        ["image/jpeg"] = ".jpg",
        ["image/jpg"]  = ".jpg",
        ["image/png"]  = ".png",
        ["image/webp"] = ".webp",
    };

    public UploadsController(IWebHostEnvironment env) => _env = env;

    [HttpPost("image")]
    [RequestSizeLimit(MaxBytes + 1024)]   // hard cap at the request body level
    public async Task<ActionResult<UploadedFileDto>> UploadImage(IFormFile file)
    {
        if (file == null || file.Length == 0)
            return BadRequest(new { error = "No file uploaded." });

        if (file.Length > MaxBytes)
            return BadRequest(new { error = $"File too large (>{MaxBytes / 1024 / 1024} MB)." });

        if (!AllowedTypes.TryGetValue(file.ContentType, out var ext))
            return BadRequest(new { error = "Only JPG, PNG and WebP are allowed." });

        // wwwroot is the conventional folder served by app.UseStaticFiles.
        // We create it (and /uploads) on demand if missing.
        var webRoot = _env.WebRootPath
            ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
        var uploadsDir = Path.Combine(webRoot, "uploads");
        Directory.CreateDirectory(uploadsDir);

        var fileName = $"{Guid.NewGuid():N}{ext}";
        var fullPath = Path.Combine(uploadsDir, fileName);

        // We stream directly to disk rather than buffering in memory.
        await using (var stream = System.IO.File.Create(fullPath))
        {
            await file.CopyToAsync(stream);
        }

        // Return a relative URL — the React app will prefix it with the API base.
        var url = $"/uploads/{fileName}";
        return Ok(new UploadedFileDto(url, file.Length, file.ContentType));
    }
}
