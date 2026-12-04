namespace SafetyStop.Domain;

/// <summary>What the client says its replay produced. The server checks, never trusts.</summary>
public sealed record DiveClaims(int Score, int AscentViolations, double AirBar, EndReason? EndReason);

/// <summary>The compact dive log a client submits when a dive ends.</summary>
/// <param name="Challenge">The daily challenge this dive was for, if any (checked by the API, which owns the clock).</param>
/// <param name="Quiz">The safety-stop quiz answers, in the order given (none when absent).</param>
public sealed record DiveLog(
    int RulesVersion,
    uint Seed,
    string Handle,
    IReadOnlyList<int> SamplesCm,
    IReadOnlyList<PhotoEvent> Photos,
    DiveClaims Claimed,
    DateOnly? Challenge = null,
    IReadOnlyList<QuizAnswer>? Quiz = null);

/// <summary>Stable, machine-readable rejection reasons (spec/RULES.md § Dive-log validation).</summary>
/// <remarks>Serialized camelCase ("impossibleDepthChange"); the client maps them to messages.</remarks>
public enum ValidationCode
{
    RulesVersionMismatch,
    InvalidHandle,
    TooFewSamples,
    TooManySamples,
    BadStartDepth,
    DepthOutOfRange,
    ImpossibleDepthChange,
    SamplesAfterEnd,
    DiveNotEnded,
    PhotoFieldOutOfRange,
    PhotoOutsideDive,
    StrobeNotRecycled,
    TooManyPhotos,
    UnknownInstance,
    SpeciesMismatch,
    CreatureNotPresent,
    TooManyAnswers,
    InvalidAnswer,
    RepeatedQuestion,
    AnswerOutsideStop,
    QuestionNotEarned,
    AscentViolationsMismatch,
    AirMismatch,
    EndReasonMismatch,
    ScoreMismatch,

    /// <summary>API-level (needs the clock): the challenge date doesn't match the seed, or is too old.</summary>
    InvalidChallenge,
}

/// <param name="At">Index of the first offending sample, photo or quiz answer, where that applies.</param>
public sealed record ValidationError(ValidationCode Code, int? At = null);

/// <param name="Final">The replayed dive, when the samples could be replayed.</param>
/// <param name="Score">The server's score, when every photo was valid.</param>
public sealed record ValidationResult(
    IReadOnlyList<ValidationError> Errors,
    DiveState? Final,
    ScoreBreakdown? Score)
{
    public bool IsValid => Errors.Count == 0;
}

/// <summary>
/// Replays a submitted dive log and reports every way it disagrees with the rules
/// (spec/RULES.md § Dive-log validation). Pure and synchronous: no I/O, no clock, so
/// it's exhaustively unit-testable and the API endpoint stays a thin shell around it.
/// </summary>
public static class DiveLogValidator
{
    public static ValidationResult Validate(DiveLog log)
    {
        var rules = Rules.Current;
        var v = rules.Validation;
        var errors = new Errors();

        // 1. Envelope: a different rules version makes every other check meaningless.
        if (log.RulesVersion != rules.Version)
            return errors.Reject(ValidationCode.RulesVersionMismatch);

        // 2. Handle
        if (!DiverHandle.IsValid(log.Handle)) errors.Add(ValidationCode.InvalidHandle);

        // 3. Samples. Static checks first, each across all samples, then the replay.
        var s = log.SamplesCm;
        if (s.Count < 2) return errors.Reject(ValidationCode.TooFewSamples);
        if (s.Count > v.MaxSamples) return errors.Reject(ValidationCode.TooManySamples);

        int before = errors.Count;
        if (s[0] != v.StartDepthCm) errors.Add(ValidationCode.BadStartDepth);
        for (var i = 0; i < s.Count; i++)
            if (s[i] < 0 || s[i] > v.MaxDepthCm) errors.Add(ValidationCode.DepthOutOfRange, i);
        // `long` because the input is hostile: int.MaxValue - (-1) would wrap around, and
        // Math.Abs(int.MinValue) throws, turning a bad log into a 500 instead of a 422.
        for (var i = 1; i < s.Count; i++)
            if (Math.Abs((long)s[i] - s[i - 1]) > v.MaxStepCm) errors.Add(ValidationCode.ImpossibleDepthChange, i);
        if (errors.Count > before) return errors.Reject();

        var history = new List<DiveState>(s.Count) { DiveModel.Start(s[0]) };
        for (var i = 1; i < s.Count; i++)
        {
            if (history[^1].Ended) return errors.Reject(ValidationCode.SamplesAfterEnd, i); // ^1 = last, like .at(-1)
            history.Add(DiveModel.Step(history[^1], s[i]));
        }
        var final = history[^1];
        if (!final.Ended) return errors.Reject(ValidationCode.DiveNotEnded);

        // 4. Photos
        var presence = new Presence(log.Seed, history);
        var photosValid = true;
        for (var i = 0; i < log.Photos.Count; i++)
        {
            var codes = CheckPhoto(log.Photos[i], i > 0 ? log.Photos[i - 1] : null, final.TMs, presence);
            // More exposures than the roll holds: reported first for that photo, as in the spec.
            if (i >= rules.Photo.MaxShots) codes.Insert(0, ValidationCode.TooManyPhotos);
            foreach (var code in codes) errors.Add(code, i);
            photosValid &= codes.Count == 0;
        }

        // 5. Quiz. Which species were photographed depends on the photos, so the
        // "earned" check only runs when they're all valid.
        var quiz = log.Quiz ?? [];
        int? stopStartMs = history.FirstOrDefault(h => h.StopElapsedMs > 0)?.TMs;
        int doneMs = history.FirstOrDefault(h => h.StopCompleted)?.TMs ?? final.TMs;
        var loggedAt = photosValid ? FirstScoringPhoto(log.Photos, final) : null;
        var quizValid = true;
        for (var i = 0; i < quiz.Count; i++)
        {
            var codes = CheckAnswer(quiz[i], i, quiz, stopStartMs, doneMs, loggedAt);
            foreach (var code in codes) errors.Add(code, i);
            quizValid &= codes.Count == 0;
        }

        // 6. Claims
        var claimed = log.Claimed;
        if (claimed.AscentViolations != final.AscentViolations) errors.Add(ValidationCode.AscentViolationsMismatch);
        if (Math.Abs(claimed.AirBar - final.AirBar) > v.AirToleranceBar) errors.Add(ValidationCode.AirMismatch);
        if (claimed.EndReason != final.EndReason) errors.Add(ValidationCode.EndReasonMismatch);

        ScoreBreakdown? score = null;
        if (photosValid && quizValid)
        {
            score = Scoring.ScoreDive(log.Photos, final, SpawnTable.ReefSpecies(log.Seed), quiz);
            if (claimed.Score != score.Total) errors.Add(ValidationCode.ScoreMismatch);
        }

        return new ValidationResult(errors.List, final, score);
    }

    private static List<ValidationCode> CheckPhoto(PhotoEvent p, PhotoEvent? previous, int endMs, Presence presence)
    {
        var v = Rules.Current.Validation;
        var codes = new List<ValidationCode>();

        // `is < 0 or > 1000`: a relational pattern, the readable form of `x < 0 || x > 1000`.
        if (p.DistanceCm < 0 || p.DistanceCm > v.MaxSubjectDistanceCm || p.CenterOffsetPermille is < 0 or > 1000)
            codes.Add(ValidationCode.PhotoFieldOutOfRange);
        if (p.TMs < 0 || p.TMs > endMs)
            codes.Add(ValidationCode.PhotoOutsideDive);
        if (previous is not null && (long)p.TMs - previous.TMs < Rules.Current.Photo.RecycleGameMs)
            codes.Add(ValidationCode.StrobeNotRecycled);

        if (!presence.Table.TryGetValue(p.InstanceId, out var entry))
            codes.Add(ValidationCode.UnknownInstance);
        else if (entry.SpeciesId != p.SpeciesId)
            codes.Add(ValidationCode.SpeciesMismatch);
        else if (!presence.IsPresent(entry, p.TMs))
            codes.Add(ValidationCode.CreatureNotPresent);

        return codes;
    }

    private static List<ValidationCode> CheckAnswer(
        QuizAnswer a, int index, IReadOnlyList<QuizAnswer> all, int? stopStartMs, int doneMs,
        Dictionary<string, int>? loggedAt)
    {
        var codes = new List<ValidationCode>();
        if (index >= Rules.Current.Quiz.MaxAnswers) codes.Add(ValidationCode.TooManyAnswers);

        // TryGetValue: lookup and existence in one call (TS: map.get + undefined check).
        var known = QuizBank.ById.TryGetValue(a.QuestionId, out var q);
        if (!known || a.Choice < 0 || a.Choice >= q!.Choices.Count) codes.Add(ValidationCode.InvalidAnswer);
        if (all.Take(index).Any(e => e.QuestionId == a.QuestionId)) codes.Add(ValidationCode.RepeatedQuestion);
        if (stopStartMs is not { } start || a.TMs < start || a.TMs > doneMs) codes.Add(ValidationCode.AnswerOutsideStop);

        if (known && q!.SpeciesId is { } speciesId && loggedAt is not null
            && (!loggedAt.TryGetValue(speciesId, out var t) || t > a.TMs))
            codes.Add(ValidationCode.QuestionNotEarned);
        return codes;
    }

    /// <summary>Species → time of its first accepted photo worth more than 0 points.</summary>
    private static Dictionary<string, int> FirstScoringPhoto(IReadOnlyList<PhotoEvent> photos, DiveState final)
    {
        var results = Scoring.ScoreDive(photos, final, []).Photos;
        var first = new Dictionary<string, int>();
        for (var i = 0; i < photos.Count; i++)
            if (results[i].Accepted && results[i].Points > 0) first.TryAdd(photos[i].SpeciesId, photos[i].TMs);
        return first;
    }

    /// <summary>When each spawn-table instance was on the reef, for one replayed dive.</summary>
    private sealed class Presence
    {
        public Dictionary<string, SpawnEntry> Table { get; }
        private readonly int? _bonusMs;
        private readonly int _doneMs;
        private readonly int _tolerance = Rules.Current.Validation.PresenceToleranceMs;

        public Presence(uint seed, List<DiveState> history)
        {
            var bonus = Rules.Current.Spawns.BonusAfterStopElapsedMs;
            Table = SpawnTable.For(seed).ToDictionary(e => e.Id);
            // LINQ's FirstOrDefault ≈ Array.prototype.find. `int?` keeps "not found" distinct from 0.
            _bonusMs = history.FirstOrDefault(h => h.StopElapsedMs >= bonus)?.TMs;
            _doneMs = history.FirstOrDefault(h => h.StopCompleted)?.TMs ?? history[^1].TMs;
        }

        public bool IsPresent(SpawnEntry entry, int tMs)
        {
            if (entry.Windows is { } windows) // property pattern: non-null, and bind it
                return windows.Any(w => w.StartMs <= tMs && tMs < (long)w.EndMs + _tolerance);
            if (entry.SafetyStopOnly)
                return _bonusMs is { } bonusMs
                    && bonusMs <= tMs
                    && tMs < (long)_doneMs + Rules.Current.Spawns.EagleRayPassMs + _tolerance;
            return true;
        }
    }

    /// <summary>Collects errors, keeping only the first occurrence of each code.</summary>
    private sealed class Errors
    {
        public List<ValidationError> List { get; } = [];
        public int Count => List.Count;

        public void Add(ValidationCode code, int? at = null)
        {
            if (!List.Exists(e => e.Code == code)) List.Add(new ValidationError(code, at));
        }

        public ValidationResult Reject(ValidationCode? code = null, int? at = null)
        {
            if (code is { } c) Add(c, at);
            return new ValidationResult(List, null, null);
        }
    }
}
