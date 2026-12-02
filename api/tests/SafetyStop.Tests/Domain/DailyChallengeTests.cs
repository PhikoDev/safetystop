using SafetyStop.Domain;
using SafetyStop.Tests.Fixtures;

namespace SafetyStop.Tests.Domain;

public class DailyChallengeTests
{
    public sealed record DailyCase(DateOnly Date, uint Seed);

    public sealed record DailyFixture(IReadOnlyList<DailyCase> Cases);

    public static TheoryData<DateOnly, uint> Cases() =>
        [.. SpecFixtures.Load<DailyFixture>("daily/seeds.json").Cases.Select(c => (c.Date, c.Seed))];

    [Theory]
    [MemberData(nameof(Cases))]
    public void Matches_shared_fixture(DateOnly date, uint seed) =>
        Assert.Equal(seed, DailyChallenge.SeedFor(date));

    [Fact]
    public void Accepts_todays_and_yesterdays_challenge_only()
    {
        var now = new DateTimeOffset(2026, 12, 2, 0, 30, 0, TimeSpan.Zero); // just after midnight UTC
        var today = new DateOnly(2026, 12, 2);
        var yesterday = new DateOnly(2026, 12, 1);

        Assert.True(DailyChallenge.Accepts(today, DailyChallenge.SeedFor(today), now));
        Assert.True(DailyChallenge.Accepts(yesterday, DailyChallenge.SeedFor(yesterday), now));
        Assert.False(DailyChallenge.Accepts(today.AddDays(-2), DailyChallenge.SeedFor(today.AddDays(-2)), now));
        Assert.False(DailyChallenge.Accepts(today.AddDays(1), DailyChallenge.SeedFor(today.AddDays(1)), now));
        Assert.False(DailyChallenge.Accepts(today, DailyChallenge.SeedFor(today) + 1, now));
    }

    [Fact]
    public void Uses_the_UTC_date_whatever_the_offset()
    {
        // 23:30 on 1 Dec in New York is 04:30 on 2 Dec in UTC.
        var newYork = new DateTimeOffset(2026, 12, 1, 23, 30, 0, TimeSpan.FromHours(-5));
        var dec2 = new DateOnly(2026, 12, 2);
        Assert.True(DailyChallenge.Accepts(dec2, DailyChallenge.SeedFor(dec2), newYork));
    }
}
