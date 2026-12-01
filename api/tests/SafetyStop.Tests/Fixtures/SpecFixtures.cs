using System.Text.Json;

namespace SafetyStop.Tests.Fixtures;

/// <summary>
/// Loads the shared spec/fixtures JSON (copied next to the test DLL by the .csproj),
/// the same files the Vitest suite reads.
/// </summary>
public static class SpecFixtures
{
    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);

    public static T Load<T>(string relativePath)
    {
        var path = Path.Combine(AppContext.BaseDirectory, "fixtures", relativePath);
        return JsonSerializer.Deserialize<T>(File.ReadAllText(path), Options)
            ?? throw new InvalidOperationException($"Fixture {relativePath} deserialized to null.");
    }
}
