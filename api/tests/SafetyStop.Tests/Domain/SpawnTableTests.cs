using SafetyStop.Domain;
using SafetyStop.Tests.Fixtures;

namespace SafetyStop.Tests.Domain;

public class SpawnTableTests
{
    // The fixture stores windows as [[start, end], ...], the JSON shape of the TS tuples.
    public sealed record FixtureEntry(string Id, string SpeciesId, IReadOnlyList<int[]>? Windows = null, bool SafetyStopOnly = false);

    public sealed record SpawnCase(uint Seed, IReadOnlyList<FixtureEntry> Table);

    public sealed record SpawnFixture(IReadOnlyList<SpawnCase> Cases);

    public static TheoryData<uint> Seeds() =>
        [.. SpecFixtures.Load<SpawnFixture>("spawns/tables.json").Cases.Select(c => c.Seed)];

    [Theory]
    [MemberData(nameof(Seeds))]
    public void Matches_shared_fixture(uint seed)
    {
        var expected = SpecFixtures.Load<SpawnFixture>("spawns/tables.json").Cases.Single(c => c.Seed == seed).Table;

        var actual = SpawnTable.For(seed);

        // Project both sides to strings: one assertion, and a failure shows the exact line.
        static string Show(string id, string species, IEnumerable<(int, int)>? windows, bool stopOnly) =>
            $"{id} {species} [{string.Join(", ", windows ?? [])}] {(stopOnly ? "stop-only" : "")}";
        Assert.Equal(
            expected.Select(e => Show(e.Id, e.SpeciesId, e.Windows?.Select(w => (w[0], w[1])), e.SafetyStopOnly)),
            actual.Select(a => Show(a.Id, a.SpeciesId, a.Windows?.Select(w => (w.StartMs, w.EndMs)), a.SafetyStopOnly)));
    }

    [Fact]
    public void Every_species_in_any_table_is_in_the_catalog()
    {
        for (uint seed = 0; seed < 500; seed++)
            Assert.All(SpawnTable.For(seed), e => Assert.Contains(e.SpeciesId, SpeciesCatalog.ById.Keys));
    }
}
