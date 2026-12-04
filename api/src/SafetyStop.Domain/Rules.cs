namespace SafetyStop.Domain;

// Typed view of spec/constants.json. Positional records are one-line immutable DTOs:
// the compiler generates the constructor, init-only properties, value equality and
// ToString. System.Text.Json binds JSON to the constructor parameters by name.
// In TS this whole file is `type Rules = typeof constants`, inferred for free; C# makes
// you spell the shape out, and in exchange a typo in constants.json fails at startup.

public sealed record TimeRules(int GameSecondsPerRealSecond, int SampleIntervalGameMs);

public sealed record PressureRules(double SurfaceBar, double BarPerMetre);

public sealed record AirRules(double CylinderLitres, double StartBar, double ReserveBar, double SacLitresPerMinute);

public sealed record AscentRules(int WindowSamples, double CautionMetresPerMinute, double ViolationMetresPerMinute);

public sealed record SafetyStopRules(int RequiredAfterMaxDepthCm, int MinDepthCm, int MaxDepthCm, int RequiredGameMs);

public sealed record SurfaceRules(int SurfacedAtDepthCm);

public sealed record PhotoRules(
    int RecycleGameMs,
    int MaxShots,
    int TooCloseCm,
    int TooClosePct,
    int IdealMaxCm,
    int MaxCm,
    int FarMinPct,
    int CenteredPermille,
    int GoodFramingPermille,
    int GoodFramingPct,
    int PoorFramingPct);

public sealed record ScoreRules(
    int AscentViolationPenalty,
    int StopCompletedBonus,
    int StopSkippedPenalty,
    int OutOfAirDivisor,
    int LogbookCompleteBonus,
    int SpeedParGameMs,
    int SpeedBonusPerGameMinute);

public sealed record QuizRules(int MaxAnswers, int CorrectBonus);

/// <summary>A reef regular: <c>{Prefix}-0</c> … <c>{Prefix}-{Count-1}</c>, always present.</summary>
public sealed record ResidentRule(string Prefix, string SpeciesId, int Count);

public sealed record SpawnRules(
    uint SeedXor,
    int Schools,
    IReadOnlyList<string> SchoolSpecies,
    int Octopuses,
    double HawksbillChance,
    int MantaFirstPassMinMs,
    int MantaFirstPassSlots,
    int MantaSlotMs,
    int MantaPassDurationMs,
    int MantaPassIntervalMs,
    int MantaMaxPasses,
    int BonusAfterStopElapsedMs,
    int EagleRayPassMs,
    IReadOnlyList<ResidentRule> Residents,
    int SharkFirstPassMinMs,
    int SharkFirstPassSlots,
    int SharkSlotMs,
    int SharkPassDurationMs,
    int SharkPassIntervalMs,
    int SharkMaxPasses);

public sealed record DailyRules(uint SeedXor);

public sealed record ValidationRules(
    int StartDepthCm,
    int MaxDepthCm,
    int MaxStepCm,
    int MaxSamples,
    int MaxSubjectDistanceCm,
    int PresenceToleranceMs,
    double AirToleranceBar);

public sealed record Rules(
    int Version,
    TimeRules Time,
    PressureRules Pressure,
    AirRules Air,
    AscentRules Ascent,
    SafetyStopRules SafetyStop,
    SurfaceRules Surface,
    PhotoRules Photo,
    ScoreRules Score,
    QuizRules Quiz,
    SpawnRules Spawns,
    ValidationRules Validation,
    DailyRules Daily)
{
    /// <summary>
    /// The rules this build was compiled with. A static property initializer runs once,
    /// lazily and thread-safely, on first access: a module-level `const` in TS.
    /// </summary>
    public static Rules Current { get; } = SpecJson.LoadEmbedded<Rules>("constants.json");
}
