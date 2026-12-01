using System.Collections.Frozen;
using System.Text.RegularExpressions;

namespace SafetyStop.Domain;

/// <summary>
/// Player names like <c>SilentGrouper42</c>, built only from spec/handles.json
/// (spec/RULES.md § Diver handles). No free text means nothing to moderate.
/// </summary>
/// <remarks>
/// <c>partial</c> lets the regex source generator fill in <see cref="Shape"/> at compile
/// time: the pattern is compiled to plain C# during the build instead of at runtime.
/// </remarks>
public static partial class DiverHandle
{
    private sealed record Words(IReadOnlyList<string> Adjectives, IReadOnlyList<string> Animals);

    private static readonly Words List = SpecJson.LoadEmbedded<Words>("handles.json");
    private static readonly FrozenSet<string> Adjectives = List.Adjectives.ToFrozenSet();
    private static readonly FrozenSet<string> Animals = List.Animals.ToFrozenSet();

    // `\z` rather than `$`: in .NET, `$` also matches before a trailing "\n", so
    // "SilentGrouper42\n" would sneak through.
    [GeneratedRegex(@"^(?<adj>[A-Z][a-z]+)(?<animal>[A-Z][a-z]+)(?<num>[1-9][0-9])\z")]
    private static partial Regex Shape();

    public static bool IsValid(string? handle)
    {
        if (handle is null) return false;
        var m = Shape().Match(handle);
        return m.Success
            && Adjectives.Contains(m.Groups["adj"].Value)
            && Animals.Contains(m.Groups["animal"].Value);
    }

    /// <summary>A random handle; the web client has its own copy of this for rerolls.</summary>
    public static string Generate(Random random) =>
        $"{List.Adjectives[random.Next(List.Adjectives.Count)]}{List.Animals[random.Next(List.Animals.Count)]}{random.Next(10, 100)}";
}
