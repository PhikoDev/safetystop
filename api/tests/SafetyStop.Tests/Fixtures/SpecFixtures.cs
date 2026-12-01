using System.Text.Json;
using SafetyStop.Domain;

namespace SafetyStop.Tests.Fixtures;

/// <summary>
/// Loads the shared spec/fixtures JSON (copied next to the test DLL by the .csproj),
/// the same files the Vitest suite reads.
/// </summary>
public static class SpecFixtures
{
    /// <summary>Deserialized fixtures, cached per file: theories look cases up by name.</summary>
    private static readonly Dictionary<(string, Type), object> Cache = [];

    public static T Load<T>(string relativePath)
    {
        lock (Cache)
        {
            if (Cache.TryGetValue((relativePath, typeof(T)), out var cached)) return (T)cached;
            var path = Path.Combine(AppContext.BaseDirectory, "fixtures", relativePath);
            // The same JSON conventions as the API (camelCase enums, strict nullability).
            var value = JsonSerializer.Deserialize<T>(File.ReadAllText(path), SpecJson.Options)
                ?? throw new InvalidOperationException($"Fixture {relativePath} deserialized to null.");
            Cache[(relativePath, typeof(T))] = value;
            return value;
        }
    }
}

/// <summary>Expands a fixture depth profile into samples (spec/RULES.md § Dive model).</summary>
public sealed record ProfileSegment(int? To = null, int? Samples = null, int? Hold = null);

public sealed record DiveProfile(int Start, IReadOnlyList<ProfileSegment> Segments)
{
    public List<int> Expand()
    {
        var samples = new List<int> { Start };
        var prev = Start;
        foreach (var seg in Segments)
        {
            if (seg.Hold is { } hold)
            {
                samples.AddRange(Enumerable.Repeat(prev, hold));
                continue;
            }
            int to = seg.To!.Value, n = seg.Samples!.Value;
            for (var i = 1; i <= n; i++) samples.Add(prev + (to - prev) * i / n); // int `/` truncates, as specified
            prev = to;
        }
        return samples;
    }
}
