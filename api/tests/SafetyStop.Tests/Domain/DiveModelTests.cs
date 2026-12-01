using SafetyStop.Domain;
using SafetyStop.Tests.Fixtures;

namespace SafetyStop.Tests.Domain;

public class DiveModelTests
{
    public sealed record Expectation(
        int TMs,
        int DepthCm,
        double AirBar,
        int MaxDepthCm,
        double AscentRate,
        AscentLevel AscentLevel,
        int AscentViolations,
        bool StopRequired,
        int StopElapsedMs,
        bool StopCompleted,
        EndReason? EndReason,
        bool StopSkipped);

    public sealed record DiveCase(string Name, DiveProfile Profile, Expectation Expect, double? InitialAirBar = null);

    public sealed record DiveFixture(IReadOnlyList<DiveCase> Cases);

    private static DiveFixture Fixture => SpecFixtures.Load<DiveFixture>("dive/profiles.json");

    // Theory rows are the case *names*, so the test explorer shows readable test names.
    public static TheoryData<string> CaseNames() => [.. Fixture.Cases.Select(c => c.Name)];

    [Theory]
    [MemberData(nameof(CaseNames))]
    public void Matches_shared_fixture(string name)
    {
        var c = Fixture.Cases.Single(x => x.Name == name);
        var samples = c.Profile.Expand();

        // Aggregate is LINQ's reduce: fold every later sample through Step.
        var final = samples.Skip(1).Aggregate(DiveModel.Start(samples[0], c.InitialAirBar), DiveModel.Step);

        var e = c.Expect;
        Assert.Equal(e.AirBar, final.AirBar, tolerance: 1e-9);
        // Records compare by value, so the rest is one assertion with a readable diff.
        Assert.Equal(
            e with { AirBar = 0 },
            new Expectation(final.TMs, final.DepthCm, 0, final.MaxDepthCm, final.AscentRate, final.AscentLevel,
                final.AscentViolations, final.StopRequired, final.StopElapsedMs, final.StopCompleted,
                final.EndReason, final.StopSkipped));
    }

    [Fact]
    public void Air_is_bit_identical_to_the_reference_not_just_close()
    {
        // 20 samples at 10 m: 1 game minute at 2 bar, 20 L/min from 12 L → 10/3 bar.
        var dive = Enumerable.Repeat(1000, 20).Aggregate(DiveModel.Start(1000), DiveModel.Step);
        var expected = Fixture.Cases.Single(c => c.Name.StartsWith("constant 10 m")).Expect.AirBar;
        Assert.Equal(BitConverter.DoubleToInt64Bits(expected), BitConverter.DoubleToInt64Bits(dive.AirBar));
    }

    [Fact]
    public void Stepping_an_ended_dive_throws()
    {
        var surfaced = DiveModel.Step(DiveModel.Start(100), 40);
        Assert.Equal(EndReason.Surfaced, surfaced.EndReason);
        Assert.Throws<InvalidOperationException>(() => DiveModel.Step(surfaced, 40));
    }

    [Fact]
    public void Negative_depths_are_rejected()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => DiveModel.Start(-1));
        Assert.Throws<ArgumentOutOfRangeException>(() => DiveModel.Step(DiveModel.Start(300), -1));
    }

    [Fact]
    public void Step_does_not_mutate_its_input()
    {
        var start = DiveModel.Start(300);
        var next = DiveModel.Step(start, 400);
        Assert.Equal(0, start.TMs);
        Assert.Equal([300], start.RecentDepthsCm);
        Assert.Equal([300, 400], next.RecentDepthsCm);
    }
}
