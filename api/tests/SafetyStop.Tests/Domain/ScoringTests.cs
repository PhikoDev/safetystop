using SafetyStop.Domain;
using SafetyStop.Tests.Fixtures;

namespace SafetyStop.Tests.Domain;

public class ScoringTests
{
    /// <summary>The fixture's dive outcome; declaring the interface makes it scoreable.</summary>
    public sealed record Outcome(EndReason? EndReason, int AscentViolations, bool StopRequired, bool StopCompleted, int TMs)
        : IDiveOutcome;

    public sealed record ScoringCase(
        string Name, IReadOnlyList<PhotoEvent> Photos, Outcome Dive, IReadOnlyList<string> ReefSpecies,
        IReadOnlyList<QuizAnswer> Quiz, ScoreBreakdown Expect);

    public sealed record ScoringFixture(IReadOnlyList<ScoringCase> Cases);

    private static ScoringFixture Fixture => SpecFixtures.Load<ScoringFixture>("scoring/cases.json");

    public static TheoryData<string> CaseNames() => [.. Fixture.Cases.Select(c => c.Name)];

    [Theory]
    [MemberData(nameof(CaseNames))]
    public void Matches_shared_fixture(string name)
    {
        var c = Fixture.Cases.Single(x => x.Name == name);

        var actual = Scoring.ScoreDive(c.Photos, c.Dive, c.ReefSpecies, c.Quiz);

        // Deep structural comparison (lists included), like Vitest's toEqual.
        Assert.Equivalent(c.Expect, actual, strict: true);
    }

    [Theory]
    [InlineData(CreatureState.Fleeing)]
    [InlineData(CreatureState.Hidden)]
    public void Only_calm_creatures_score(CreatureState state)
    {
        var photo = new PhotoEvent(0, "manta-0", "reef-manta-ray", 300, 0, state);
        Assert.Equal(0, Scoring.GradePhoto(photo).Points);
        Assert.Equal(150, Scoring.GradePhoto(photo with { State = CreatureState.Calm }).Points);
    }
}
