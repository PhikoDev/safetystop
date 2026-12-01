using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.EntityFrameworkCore;
using SafetyStop.Api.Data;

var builder = WebApplication.CreateBuilder(args);

// ---- Services (the DI container) -------------------------------------------------
// Everything registered here can be constructor- or parameter-injected later.

builder.Services.AddDbContext<SafetyStopDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("Postgres")));

builder.Services
    .AddHealthChecks()
    // Runs `SELECT 1` through EF; tagged so only the readiness probe executes it.
    .AddDbContextCheck<SafetyStopDbContext>("postgres", tags: ["ready"]);

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options =>
    options.AddDefaultPolicy(policy => policy
        .WithOrigins(allowedOrigins)
        .WithMethods("GET", "POST")
        .AllowAnyHeader()));

// ---- HTTP pipeline (middleware, in order) ---------------------------------------

var app = builder.Build();

app.UseCors();

// Liveness: the process is up. No dependencies, so Fly.io won't restart us when the DB blips.
app.MapHealthChecks("/health", new HealthCheckOptions { Predicate = _ => false });

// Readiness: the process can actually serve traffic (database reachable).
app.MapHealthChecks("/health/ready", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("ready"),
});

app.Run();
