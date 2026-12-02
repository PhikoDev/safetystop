using SafetyStop.Api.Data;
using SafetyStop.Domain;

namespace SafetyStop.Api;

// Response shapes of the HTTP API. Requests reuse the Domain records directly
// (POST /dives binds straight to SafetyStop.Domain.DiveLog), so the validator sees
// exactly what the client sent. Responses get their own records so the wire format
// doesn't change by accident when an entity does.

/// <summary>201 response to POST /dives.</summary>
/// <param name="Rank">This dive's place on its reef, among each diver's best dive.</param>
/// <param name="Divers">How many divers have logged a dive on this reef.</param>
public sealed record DiveAccepted(Guid Id, int Score, ScoreDetails Breakdown, int Rank, int Divers);

public sealed record DivePhotoView(int TMs, string InstanceId, string SpeciesId, string SpeciesName, int Points, bool Counted);

public sealed record DiveView(
    Guid Id,
    uint Seed,
    string Handle,
    int Score,
    ScoreDetails Breakdown,
    int DurationMs,
    int MaxDepthCm,
    EndReason EndReason,
    int AscentViolations,
    bool StopCompleted,
    DateTimeOffset CreatedAt,
    IReadOnlyList<DivePhotoView> Photos);

public sealed record LeaderboardEntry(int Rank, string Handle, int Score, uint Seed, Guid DiveId, DateTimeOffset CreatedAt);

/// <param name="Seed">The reef, or null for the global board (best dive per diver on any reef).</param>
/// <param name="Challenge">The daily challenge the board is for, if any.</param>
public sealed record Leaderboard(uint? Seed, DateOnly? Challenge, IReadOnlyList<LeaderboardEntry> Entries);

public sealed record ChallengeInfo(DateOnly Date, uint Seed);
