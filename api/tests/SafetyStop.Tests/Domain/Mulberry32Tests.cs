using SafetyStop.Domain;
using SafetyStop.Tests.Fixtures;

namespace SafetyStop.Tests.Domain;

public class Mulberry32Tests
{
    // Records: immutable, value-equality DTOs in one line, the C# answer to a TS `type`.
    public sealed record PrngCase(uint Seed, uint[] First);
    public sealed record PrngFixture(PrngCase[] Cases);

    // xUnit's equivalent of Vitest's `it.each`: each row becomes its own test case.
    public static TheoryData<uint, uint[]> Cases()
    {
        var data = new TheoryData<uint, uint[]>();
        foreach (var c in SpecFixtures.Load<PrngFixture>("prng/mulberry32.json").Cases)
            data.Add(c.Seed, c.First);
        return data;
    }

    [Theory]
    [MemberData(nameof(Cases))]
    public void Matches_shared_fixture(uint seed, uint[] expected)
    {
        var rng = new Mulberry32(seed);
        var actual = expected.Select(_ => rng.NextUInt()).ToArray();
        Assert.Equal(expected, actual);
    }

    [Fact]
    public void NextDouble_is_in_unit_interval()
    {
        var rng = new Mulberry32(7);
        for (var i = 0; i < 10_000; i++)
            Assert.InRange(rng.NextDouble(), 0.0, 0.9999999999);
    }
}
