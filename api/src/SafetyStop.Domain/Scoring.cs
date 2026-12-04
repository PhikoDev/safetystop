namespace SafetyStop.Domain;

public enum CreatureState { Calm, Fleeing, Hidden }

/// <summary>One shutter press with a subject in frame (spec/RULES.md § Photo scoring).</summary>
public sealed record PhotoEvent(
    int TMs,
    string InstanceId,
    string SpeciesId,
    int DistanceCm,
    int CenterOffsetPermille,
    CreatureState State);

public sealed record PhotoGrade(int Points, int DistancePct, int FramingPct);

public sealed record PhotoResult(int Points, bool Accepted);

public sealed record ScoreBreakdown(
    IReadOnlyList<PhotoResult> Photos,
    int PhotoTotal,
    int AscentPenalty,
    int StopAdjustment,
    int LogbookBonus,
    int QuizBonus,
    int OutOfAirPenalty,
    int Total);

/// <summary>Port of web/src/lib/sim/scoring.ts. Integer arithmetic only.</summary>
public static class Scoring
{
    private static readonly PhotoGrade Zero = new(0, 0, 0);

    public static PhotoGrade GradePhoto(PhotoEvent e)
    {
        var ph = Rules.Current.Photo;
        if (e.State != CreatureState.Calm) return Zero;

        // Switch expressions with relational patterns (C# 9): the TS nested ternary,
        // but the compiler checks the arms in order and warns about unreachable ones.
        int d = e.DistanceCm;
        int distancePct = d switch
        {
            _ when d < ph.TooCloseCm => ph.TooClosePct,
            _ when d <= ph.IdealMaxCm => 100,
            _ when d <= ph.MaxCm => 100 - (d - ph.IdealMaxCm) * (100 - ph.FarMinPct) / (ph.MaxCm - ph.IdealMaxCm),
            _ => 0,
        };

        int o = e.CenterOffsetPermille;
        int framingPct = o <= ph.CenteredPermille ? 100
            : o <= ph.GoodFramingPermille ? ph.GoodFramingPct
            : ph.PoorFramingPct;

        // Here we *want* integer division: it truncates toward zero, like Math.trunc.
        int points = SpeciesCatalog.ById[e.SpeciesId].Points * distancePct * framingPct / 10000;
        return new PhotoGrade(points, distancePct, framingPct);
    }

    /// <param name="reef">The reef's logbook (<see cref="SpawnTable.ReefSpecies"/>): the species that count toward the logbook bonus.</param>
    /// <param name="quiz">The safety-stop quiz answers; only correct ones count.</param>
    public static ScoreBreakdown ScoreDive(
        IEnumerable<PhotoEvent> photos, IDiveOutcome dive, IReadOnlyList<string> reef, IReadOnlyList<QuizAnswer>? quiz = null)
    {
        var sc = Rules.Current.Score;
        var perPhoto = new List<PhotoResult>();
        var best = new Dictionary<string, int>();
        var logged = new HashSet<string>(); // ≈ TS Set<string>
        int? lastAcceptedT = null;

        foreach (var e in photos)
        {
            bool accepted = lastAcceptedT is null || e.TMs - lastAcceptedT >= Rules.Current.Photo.RecycleGameMs;
            int points = GradePhoto(e).Points;
            perPhoto.Add(new PhotoResult(points, accepted));
            if (!accepted) continue;
            lastAcceptedT = e.TMs;
            best[e.InstanceId] = Math.Max(best.GetValueOrDefault(e.InstanceId), points);
            if (points > 0) logged.Add(e.SpeciesId);
        }

        int photoTotal = best.Values.Sum();
        int ascentPenalty = sc.AscentViolationPenalty * dive.AscentViolations;
        int stopAdjustment = (dive.EndReason, dive.StopCompleted, dive.StopRequired) switch
        {
            (EndReason.Surfaced, true, _) => sc.StopCompletedBonus,
            (EndReason.Surfaced, false, true) => -sc.StopSkippedPenalty,
            _ => 0,
        };
        bool skipped = dive.StopRequired && !dive.StopCompleted;
        int logbookBonus = dive.EndReason == EndReason.Surfaced && !skipped && reef.All(logged.Contains)
            // Integer division truncates toward zero like Math.trunc; Math.Max floors it at 0.
            ? sc.LogbookCompleteBonus + sc.SpeedBonusPerGameMinute * Math.Max(0, (sc.SpeedParGameMs - dive.TMs) / 60000)
            : 0;
        int quizBonus = Rules.Current.Quiz.CorrectBonus * (quiz ?? []).Count(QuizBank.IsCorrect);
        int subtotal = Math.Max(0, photoTotal - ascentPenalty + stopAdjustment + logbookBonus + quizBonus);
        int total = dive.EndReason == EndReason.OutOfAir ? subtotal / sc.OutOfAirDivisor : subtotal;

        return new ScoreBreakdown(perPhoto, photoTotal, ascentPenalty, stopAdjustment, logbookBonus, quizBonus, subtotal - total, total);
    }
}
