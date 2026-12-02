namespace SafetyStop.Domain;

/// <summary>Daily challenge seeds (spec/RULES.md § Daily challenge).</summary>
public static class DailyChallenge
{
    /// <remarks>
    /// <c>DateOnly</c> (.NET 6+) is a calendar date with no time or zone attached: the type
    /// JS never had, where a "date" is always an instant and timezone bugs creep in.
    /// </remarks>
    public static uint SeedFor(DateOnly date)
    {
        var key = (uint)(date.Year * 10000 + date.Month * 100 + date.Day);
        return new Mulberry32(key ^ Rules.Current.Daily.SeedXor).NextUInt();
    }

    /// <summary>
    /// Whether a dive on <paramref name="seed"/> can count for <paramref name="date"/>'s
    /// challenge right now: the seed must be that day's, and the day today or yesterday
    /// in UTC (a dive started just before midnight finishes the next day).
    /// </summary>
    public static bool Accepts(DateOnly date, uint seed, DateTimeOffset now)
    {
        var today = DateOnly.FromDateTime(now.UtcDateTime);
        return seed == SeedFor(date) && (date == today || date == today.AddDays(-1));
    }
}
