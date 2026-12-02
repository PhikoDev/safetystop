using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.EntityFrameworkCore;
using SafetyStop.Api.Data;
using SafetyStop.Api.Endpoints;
using SafetyStop.Domain;

var builder = WebApplication.CreateBuilder(args);

// ---- Services (the DI container) -------------------------------------------------
// Everything registered here can be constructor- or parameter-injected later.

// The (sp, options) overload reads the connection string when the first DbContext is
// created, not now, so tests can swap it in through configuration.
builder.Services.AddDbContext<SafetyStopDbContext>((sp, options) => options
    .UseNpgsql(sp.GetRequiredService<IConfiguration>().GetConnectionString("Postgres"))
    .UseSnakeCaseNamingConvention()); // Dives.CreatedAt → dives.created_at: Postgres style

builder.Services
    .AddHealthChecks()
    // Runs `SELECT 1` through EF; tagged so only the readiness probe executes it.
    .AddDbContextCheck<SafetyStopDbContext>("postgres", tags: ["ready"]);

// Same JSON conventions as the spec fixtures: camelCase enums ("outOfAir"), and
// non-nullable C# properties are *required* in request bodies.
builder.Services.ConfigureHttpJsonOptions(o => SpecJson.Configure(o.SerializerOptions));

// RFC 9457 problem+json for every error response, including 400s from model binding.
builder.Services.AddProblemDetails();

// An injectable clock: `new Date()` you can replace in tests (TimeProvider, .NET 8+).
builder.Services.AddSingleton(TimeProvider.System);

// Per-IP fixed window on dive submissions. Built into ASP.NET Core, no express-rate-limit needed.
// Behind a proxy every request comes from the proxy, so the client IP is read from the
// header the platform sets (Fly.io: Fly-Client-IP, which clients can't spoof through it).
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy(DiveEndpoints.SubmissionRateLimit, http => RateLimitPartition.GetFixedWindowLimiter(
        partitionKey: ClientIp(http),
        factory: _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = http.RequestServices.GetRequiredService<IConfiguration>()
                .GetValue("RateLimits:DiveSubmissionsPerMinute", 10),
            Window = TimeSpan.FromMinutes(1),
        }));
});

// A dive log is a few KB (2500 samples at most); refuse anything absurd before parsing it.
builder.WebHost.ConfigureKestrel(k => k.Limits.MaxRequestBodySize = 256 * 1024);

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options =>
    options.AddDefaultPolicy(policy => policy
        .WithOrigins(allowedOrigins)
        .WithMethods("GET", "POST")
        .AllowAnyHeader()));

// OpenAPI document at /openapi/v1.json, generated from the endpoint signatures.
builder.Services.AddOpenApi();

var app = builder.Build();

// ---- One-off commands -----------------------------------------------------------
// `dotnet SafetyStop.Api.dll --migrate` applies pending migrations and exits. Deploys
// run it once as a release step (Fly.io release_command, the compose `migrate` service),
// so app instances never race each other to change the schema at boot.
if (args.Contains("--migrate"))
{
    // A scope is "one unit of work" for scoped services; HTTP requests get one each.
    await using var scope = app.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<SafetyStopDbContext>();
    await db.Database.MigrateAsync();
    app.Logger.LogInformation("Database migrated.");
    return;
}

// ---- HTTP pipeline (middleware, in order) ---------------------------------------

// Unhandled exceptions → problem+json, no stack traces leaked. In Development, minimal
// APIs *throw* BadHttpRequestException for unreadable bodies (for the debug page); keep
// its 400 instead of turning it into a 500.
app.UseExceptionHandler(new ExceptionHandlerOptions
{
    StatusCodeSelector = ex => ex is BadHttpRequestException bad ? bad.StatusCode : StatusCodes.Status500InternalServerError,
});
app.UseCors();
app.UseRateLimiter();

// Liveness: the process is up. No dependencies, so Fly.io won't restart us when the DB blips.
app.MapHealthChecks("/health", new HealthCheckOptions { Predicate = _ => false });

// Readiness: the process can actually serve traffic (database reachable).
app.MapHealthChecks("/health/ready", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("ready"),
});

app.MapOpenApi();
app.MapSpeciesEndpoints();
app.MapDiveEndpoints();
app.MapLeaderboardEndpoints();

app.Run();

static string ClientIp(HttpContext http)
{
    var header = http.RequestServices.GetRequiredService<IConfiguration>()["RateLimits:ClientIpHeader"];
    if (header is { Length: > 0 } && http.Request.Headers.TryGetValue(header, out var ip) && ip.Count > 0)
        return ip.ToString();
    return http.Connection.RemoteIpAddress?.ToString() ?? "unknown";
}
