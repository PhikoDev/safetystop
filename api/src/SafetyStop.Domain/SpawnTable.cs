namespace SafetyStop.Domain;

/// <summary>A game-ms window <c>[StartMs, EndMs)</c> during which a creature is on the reef.</summary>
/// <remarks>
/// <c>record struct</c>: a value type (copied, no heap allocation) with record conveniences.
/// Good for small immutable pairs like this, where TS would use a <c>[number, number]</c> tuple.
/// </remarks>
public readonly record struct SpawnWindow(int StartMs, int EndMs);

public sealed record SpawnEntry(
    string Id,
    string SpeciesId,
    IReadOnlyList<SpawnWindow>? Windows = null,
    bool SafetyStopOnly = false);

/// <summary>Port of web/src/lib/sim/spawns.ts (spec/RULES.md § Spawn table).</summary>
public static class SpawnTable
{
    /// <summary>The reef's logbook: distinct species of the seed's spawn table, in table order.</summary>
    public static IReadOnlyList<string> ReefSpecies(uint seed) =>
        [.. For(seed).Select(e => e.SpeciesId).Distinct()]; // Distinct keeps first-seen order

    public static IReadOnlyList<SpawnEntry> For(uint seed)
    {
        var sp = Rules.Current.Spawns;
        var rng = new Mulberry32(seed ^ sp.SeedXor);
        // A local function, capturing `rng` like a TS arrow function would.
        int Pick(int n) => (int)Math.Floor(rng.NextDouble() * n);

        // The PRNG draw order is part of the contract: never reorder these lines.
        var table = new List<SpawnEntry>();
        for (var i = 0; i < sp.Schools; i++)
            table.Add(new SpawnEntry($"school-{i}", sp.SchoolSpecies[Pick(sp.SchoolSpecies.Count)]));

        table.Add(new SpawnEntry(
            "turtle-0",
            rng.NextDouble() < sp.HawksbillChance ? "hawksbill-turtle" : "green-sea-turtle"));

        for (var i = 0; i < sp.Octopuses; i++)
            table.Add(new SpawnEntry($"octopus-{i}", "day-octopus"));

        int first = sp.MantaFirstPassMinMs + Pick(sp.MantaFirstPassSlots) * sp.MantaSlotMs;
        int passes = 1 + Pick(sp.MantaMaxPasses);
        var windows = Enumerable.Range(0, passes)
            .Select(k => first + k * sp.MantaPassIntervalMs)
            .Select(start => new SpawnWindow(start, start + sp.MantaPassDurationMs))
            .ToList();
        table.Add(new SpawnEntry("manta-0", "reef-manta-ray", Windows: windows));

        table.Add(new SpawnEntry("eagle-ray-0", "spotted-eagle-ray", SafetyStopOnly: true));

        foreach (var r in sp.Residents)
            for (var i = 0; i < r.Count; i++)
                table.Add(new SpawnEntry($"{r.Prefix}-{i}", r.SpeciesId));

        // New PRNG draws only ever come after the existing ones (append-only table).
        int sharkFirst = sp.SharkFirstPassMinMs + Pick(sp.SharkFirstPassSlots) * sp.SharkSlotMs;
        int sharkPasses = 1 + Pick(sp.SharkMaxPasses);
        var sharkWindows = Enumerable.Range(0, sharkPasses)
            .Select(k => sharkFirst + k * sp.SharkPassIntervalMs)
            .Select(start => new SpawnWindow(start, start + sp.SharkPassDurationMs))
            .ToList();
        table.Add(new SpawnEntry("shark-0", "whitetip-reef-shark", Windows: sharkWindows));
        return table;
    }
}
