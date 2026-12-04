using SafetyStop.Domain;

namespace SafetyStop.Api.Data;

// EF Core entities: mutable classes EF can materialize and track. They're separate from
// the Domain records on purpose: the domain stays persistence-ignorant (like keeping
// Prisma types out of your pure game logic), and the table shape can evolve on its own.

/// <summary>A field-guide entry, seeded from spec/species.json by the migrations.</summary>
public sealed class Species
{
    public required string Id { get; init; } // `required`: object initializers must set it (C# 11)
    public required string Name { get; set; }
    public required string ScientificName { get; set; }
    public Rarity Rarity { get; set; }
    public int Points { get; set; }
    public int DepthMinM { get; set; }
    public int DepthMaxM { get; set; }
    public required string Behaviour { get; set; }
    public required string Fact { get; set; }
}

/// <summary>A validated, accepted dive. Rejected logs are never stored.</summary>
public sealed class Dive
{
    /// <summary>UUIDv7: random enough to share in a URL, time-ordered so inserts stay index-friendly.</summary>
    public Guid Id { get; init; } = Guid.CreateVersion7();

    /// <summary>The uint32 reef seed. Postgres has no unsigned types, so it's stored as bigint.</summary>
    public long Seed { get; init; }

    public required string Handle { get; init; }
    public int RulesVersion { get; init; }

    /// <summary>The daily challenge this dive counts for, if any (a Postgres <c>date</c>).</summary>
    public DateOnly? ChallengeDate { get; init; }

    /// <summary>The server-computed total, the leaderboard sort key.</summary>
    public int Score { get; init; }

    public required ScoreDetails ScoreDetails { get; init; }

    public int DurationMs { get; init; }
    public int MaxDepthCm { get; init; }
    public EndReason EndReason { get; init; }
    public int AscentViolations { get; init; }
    public bool StopRequired { get; init; }
    public bool StopCompleted { get; init; }
    public double AirBar { get; init; }

    /// <summary>The raw profile, as a Postgres <c>integer[]</c>: kept so dives can be re-validated after a rules fix.</summary>
    public required int[] SamplesCm { get; init; }

    public DateTimeOffset CreatedAt { get; init; }

    public List<DivePhoto> Photos { get; init; } = [];
}

/// <summary>
/// How the score came together. Mapped as an EF *complex type*: no table or key of its
/// own, its properties become columns of <c>dives</c> (score_details_photo_total, ...).
/// </summary>
public sealed record ScoreDetails(int PhotoTotal, int AscentPenalty, int StopAdjustment, int OutOfAirPenalty, int LogbookBonus = 0, int QuizBonus = 0);

public sealed class DivePhoto
{
    public long Id { get; init; }
    public Guid DiveId { get; init; }

    /// <summary>Position in the submitted log.</summary>
    public int Index { get; init; }

    public int TMs { get; init; }
    public required string InstanceId { get; init; }
    public required string SpeciesId { get; init; }
    public Species? Species { get; init; }
    public int DistanceCm { get; init; }
    public int CenterOffsetPermille { get; init; }
    public CreatureState State { get; init; }
    public int Points { get; init; }

    /// <summary>This is the photo that scored for its instance (the best accepted one).</summary>
    public bool Counted { get; init; }
}
