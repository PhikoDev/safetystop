using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using SafetyStop.Api.Data;
using SafetyStop.Domain;
using SafetyStop.Tests.Fixtures;

namespace SafetyStop.Tests.Api;

/// <summary>Boots Program.cs in memory with test configuration layered on top.</summary>
/// <remarks>
/// Options are init-only properties, not constructor parameters: xUnit constructs class
/// fixtures itself and can only call a parameterless constructor.
/// </remarks>
public sealed class ApiFactory : WebApplicationFactory<Program>
{
    public string? ConnectionString { get; init; }
    public int SubmissionsPerMinute { get; init; } = 10_000;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        // UseSetting adds to configuration, overriding appsettings.json and env vars.
        builder.UseSetting("RateLimits:DiveSubmissionsPerMinute", SubmissionsPerMinute.ToString());
        if (ConnectionString is not null) builder.UseSetting("ConnectionStrings:Postgres", ConnectionString);
        // Keep test output readable: no SQL for every query.
        builder.UseSetting("Logging:LogLevel:Microsoft.EntityFrameworkCore", "Warning");
    }
}

/// <summary>
/// A real, empty Postgres database per test class: created and migrated on start,
/// dropped at the end. xUnit creates one instance per class using IClassFixture&lt;T&gt;
/// and calls the IAsyncLifetime hooks (≈ Vitest's beforeAll/afterAll).
/// </summary>
/// <remarks>
/// Needs SAFETYSTOP_TEST_POSTGRES (a connection string to a server we may create
/// databases on). Without it the database tests are skipped locally, and fail on CI,
/// so they can never be silently skipped there.
/// </remarks>
public sealed class PostgresFixture : IAsyncLifetime
{
    public const string EnvVar = "SAFETYSTOP_TEST_POSTGRES";

    private ApiFactory? _factory;

    public ApiFactory Factory
    {
        get
        {
            Assert.SkipWhen(_factory is null, $"Set {EnvVar} to run the database tests.");
            return _factory!;
        }
    }

    public async ValueTask InitializeAsync()
    {
        var server = Environment.GetEnvironmentVariable(EnvVar);
        if (string.IsNullOrEmpty(server))
        {
            if (Environment.GetEnvironmentVariable("CI") == "true")
                throw new InvalidOperationException($"{EnvVar} must be set on CI.");
            return;
        }

        var database = new NpgsqlConnectionStringBuilder(server) { Database = $"safetystop_test_{Guid.NewGuid():N}" };
        _factory = new ApiFactory { ConnectionString = database.ConnectionString };
        await using var scope = _factory.Services.CreateAsyncScope();
        // Creates the database, then applies the same migrations production runs.
        await scope.ServiceProvider.GetRequiredService<SafetyStopDbContext>().Database.MigrateAsync();
    }

    public async ValueTask DisposeAsync()
    {
        if (_factory is null) return;
        await using (var scope = _factory.Services.CreateAsyncScope())
            await scope.ServiceProvider.GetRequiredService<SafetyStopDbContext>().Database.EnsureDeletedAsync();
        await _factory.DisposeAsync();
    }
}

/// <summary>Valid dive logs for API tests, built on the shared validation fixture.</summary>
public static class Logs
{
    private sealed record Case(string Name, DiveLog Log);

    private sealed record File(IReadOnlyList<Case> Cases);

    /// <summary>The fixture's realistic dive on reef 20261201 (7 photos, score 345).</summary>
    public static DiveLog Realistic => SpecFixtures.Load<File>("validation/cases.json").Cases[0].Log;

    /// <summary>
    /// The same depth profile on any reef, photographing only the octopuses (present on
    /// every reef, all dive long). Distance sets the score: 300 cm → 60 points each.
    /// </summary>
    public static DiveLog OnReef(uint seed, string handle, params int[] octopusDistancesCm)
    {
        var photos = octopusDistancesCm
            .Select((d, i) => new PhotoEvent(30_000 + i * 6_000, $"octopus-{i}", "day-octopus", d, 0, CreatureState.Calm))
            .ToList();
        var log = Realistic with { Seed = seed, Handle = handle, Photos = photos };
        // Ask the validator for the true score, then claim exactly that.
        var score = DiveLogValidator.Validate(log).Score!.Total;
        return log with { Claimed = log.Claimed with { Score = score } };
    }
}
