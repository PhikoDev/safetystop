using System.Collections.Frozen;

namespace SafetyStop.Domain;

public enum Rarity { Common, Uncommon, Rare, Legendary }

public sealed record SpeciesInfo(
    string Id,
    string Name,
    string ScientificName,
    Rarity Rarity,
    int Points,
    int DepthMinM,
    int DepthMaxM,
    string Behaviour,
    string Fact);

/// <summary>spec/species.json, the field guide shared with the client.</summary>
public static class SpeciesCatalog
{
    private sealed record File(IReadOnlyList<SpeciesInfo> Species);

    public static IReadOnlyList<SpeciesInfo> All { get; } = SpecJson.LoadEmbedded<File>("species.json").Species;

    /// <summary>
    /// FrozenDictionary (.NET 8+) spends extra time once at construction to make every
    /// later lookup as fast as possible: right for read-only reference data like this.
    /// </summary>
    public static FrozenDictionary<string, SpeciesInfo> ById { get; } = All.ToFrozenDictionary(s => s.Id);
}
