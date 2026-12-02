using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SafetyStop.Api.Data;
using SafetyStop.Domain;

namespace SafetyStop.Api.Endpoints;

/// <summary>GET /leaderboard: each diver's best dive, globally or on one reef.</summary>
public static class Leaderboards
{
    public const int DefaultLimit = 10;
    public const int MaxLimit = 100;

    public static IEndpointRouteBuilder MapLeaderboardEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/leaderboard", Get)
            .WithTags("Leaderboard")
            .WithSummary("Best dive per diver, highest first. ?seed= for one reef, ?challenge=YYYY-MM-DD for a daily challenge.");
        app.MapGet("/challenge/today", Today)
            .WithTags("Leaderboard")
            .WithSummary("Today's daily challenge (UTC): its date and reef seed.");
        return app;
    }

    // Query-string parameters bind by name; nullable means optional (`?seed=` may be absent).
    private static async Task<Ok<Leaderboard>> Get(
        SafetyStopDbContext db,
        CancellationToken ct,
        uint? seed = null,
        DateOnly? challenge = null,
        int? limit = null)
    {
        var take = Math.Clamp(limit ?? DefaultLimit, 1, MaxLimit);
        IQueryable<Dive> dives = db.Dives.AsNoTracking();
        if (seed is { } s) dives = dives.Where(d => d.Seed == s);
        if (challenge is { } day) dives = dives.Where(d => d.ChallengeDate == day);

        // "Best dive per diver": keep a dive if none of the same diver's dives beats it
        // (higher score, or the same score earlier). EF turns the inner .Any() into a
        // correlated NOT EXISTS, one query in total. (The GroupBy(...).First() spelling
        // reads nicer but EF 10 can't translate it for this entity.)
        var best = await dives
            .Where(d => !dives.Any(o => o.Handle == d.Handle
                && (o.Score > d.Score || (o.Score == d.Score && o.CreatedAt < d.CreatedAt))))
            .OrderByDescending(d => d.Score).ThenBy(d => d.CreatedAt)
            .Take(take)
            .Select(d => new { d.Id, d.Handle, d.Score, d.Seed, d.CreatedAt })
            .ToListAsync(ct);

        var entries = best
            .Select((d, i) => new LeaderboardEntry(i + 1, d.Handle, d.Score, (uint)d.Seed, d.Id, d.CreatedAt))
            .ToList();
        return TypedResults.Ok(new Leaderboard(seed, challenge, entries));
    }

    private static Ok<ChallengeInfo> Today(TimeProvider clock)
    {
        var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
        return TypedResults.Ok(new ChallengeInfo(today, DailyChallenge.SeedFor(today)));
    }

    /// <summary>
    /// Where a just-saved dive lands on its reef: 1 + the number of *other* divers whose
    /// best dive beats it (higher score, or the same score logged earlier).
    /// </summary>
    public static async Task<(int Rank, int Divers)> RankOnReefAsync(SafetyStopDbContext db, Dive dive, CancellationToken ct)
    {
        var reef = db.Dives.Where(d => d.Seed == dive.Seed);
        var ahead = await reef
            .Where(d => d.Handle != dive.Handle)
            .Where(d => d.Score > dive.Score || (d.Score == dive.Score && d.CreatedAt < dive.CreatedAt))
            .Select(d => d.Handle)
            .Distinct()
            .CountAsync(ct);
        var divers = await reef.Select(d => d.Handle).Distinct().CountAsync(ct);
        return (ahead + 1, divers);
    }
}
