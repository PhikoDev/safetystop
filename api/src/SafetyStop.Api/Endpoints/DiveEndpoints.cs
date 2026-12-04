using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SafetyStop.Api.Data;
using SafetyStop.Domain;

namespace SafetyStop.Api.Endpoints;

/// <summary>POST /dives (submit a dive log) and GET /dives/{id} (a shareable result).</summary>
public static class DiveEndpoints
{
    public const string SubmissionRateLimit = "dive-submissions";

    public static IEndpointRouteBuilder MapDiveEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/dives").WithTags("Dives");
        group.MapPost("/", Submit)
            .RequireRateLimiting(SubmissionRateLimit)
            .WithSummary("Submit a finished dive. The server replays it and stores its own score.");
        group.MapGet("/{id:guid}", Get).WithSummary("A logged dive, for sharing a result.");
        return app;
    }

    /// <remarks>
    /// The body binds straight to the Domain's <see cref="DiveLog"/> record. Malformed JSON,
    /// a missing field or an unknown enum string never reaches this method: binding fails
    /// first and the framework answers 400. Only well-formed logs get validated here.
    /// </remarks>
    private static async Task<Results<Created<DiveAccepted>, ProblemHttpResult>> Submit(
        DiveLog log,
        SafetyStopDbContext db,
        TimeProvider clock,
        CancellationToken ct)
    {
        var result = DiveLogValidator.Validate(log);
        // The challenge check needs the clock, so it lives here rather than in the pure validator.
        if (log.Challenge is { } day && !DailyChallenge.Accepts(day, log.Seed, clock.GetUtcNow()))
        {
            result = result with { Errors = [.. result.Errors, new ValidationError(ValidationCode.InvalidChallenge)] };
        }
        if (!result.IsValid)
        {
            // RFC 9457 problem details, with the machine-readable codes as an extension.
            return TypedResults.Problem(
                statusCode: StatusCodes.Status422UnprocessableEntity,
                title: "Dive log rejected",
                detail: "The submitted dive doesn't replay to the claimed result.",
                extensions: new Dictionary<string, object?> { ["errors"] = result.Errors });
        }

        // A valid result always carries the replay and the score; `!` tells the compiler
        // what we know (the TS non-null assertion, same caveats).
        var final = result.Final!;
        var score = result.Score!;
        var counted = CountedPhotoIndexes(log.Photos, score);

        var dive = new Dive
        {
            Seed = log.Seed,
            Handle = log.Handle,
            RulesVersion = log.RulesVersion,
            ChallengeDate = log.Challenge,
            Score = score.Total,
            ScoreDetails = new ScoreDetails(score.PhotoTotal, score.AscentPenalty, score.StopAdjustment, score.OutOfAirPenalty, score.LogbookBonus, score.QuizBonus),
            DurationMs = final.TMs,
            MaxDepthCm = final.MaxDepthCm,
            EndReason = final.EndReason!.Value,
            AscentViolations = final.AscentViolations,
            StopRequired = final.StopRequired,
            StopCompleted = final.StopCompleted,
            AirBar = final.AirBar,
            SamplesCm = [.. log.SamplesCm],
            CreatedAt = clock.GetUtcNow(),
            Photos = [.. log.Photos.Select((p, i) => new DivePhoto
            {
                Index = i,
                TMs = p.TMs,
                InstanceId = p.InstanceId,
                SpeciesId = p.SpeciesId,
                DistanceCm = p.DistanceCm,
                CenterOffsetPermille = p.CenterOffsetPermille,
                State = p.State,
                Points = score.Photos[i].Points,
                Counted = counted.Contains(i),
            })],
        };

        db.Dives.Add(dive);
        // One INSERT for the dive and its photos, in one transaction. Nothing touches the
        // database before this line: EF only records the changes until SaveChanges.
        await db.SaveChangesAsync(ct);

        var (rank, divers) = await Leaderboards.RankOnReefAsync(db, dive, ct);
        var accepted = new DiveAccepted(dive.Id, dive.Score, dive.ScoreDetails, rank, divers);
        return TypedResults.Created($"/dives/{dive.Id}", accepted);
    }

    private static async Task<Results<Ok<DiveView>, NotFound>> Get(Guid id, SafetyStopDbContext db, CancellationToken ct)
    {
        // Projecting with Select builds exactly the SQL columns we need, joins included.
        var view = await db.Dives
            .Where(d => d.Id == id)
            .Select(d => new DiveView(
                d.Id,
                (uint)d.Seed,
                d.Handle,
                d.Score,
                d.ScoreDetails,
                d.DurationMs,
                d.MaxDepthCm,
                d.EndReason,
                d.AscentViolations,
                d.StopCompleted,
                d.CreatedAt,
                d.Photos.OrderBy(p => p.Index)
                    .Select(p => new DivePhotoView(p.TMs, p.InstanceId, p.SpeciesId, p.Species!.Name, p.Points, p.Counted))
                    .ToList()))
            .FirstOrDefaultAsync(ct);
        return view is null ? TypedResults.NotFound() : TypedResults.Ok(view);
    }

    /// <summary>The photo that scored for each instance: its best accepted one, earliest on ties.</summary>
    private static HashSet<int> CountedPhotoIndexes(IReadOnlyList<PhotoEvent> photos, ScoreBreakdown score) =>
        [.. photos
            .Select((p, i) => (p.InstanceId, Index: i, score.Photos[i].Points, score.Photos[i].Accepted))
            .Where(x => x.Accepted && x.Points > 0)
            .GroupBy(x => x.InstanceId)
            .Select(g => g.OrderByDescending(x => x.Points).ThenBy(x => x.Index).First().Index)];
}
