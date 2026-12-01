using System.Text.Json;
using System.Text.Json.Serialization;

namespace SafetyStop.Domain;

/// <summary>JSON conventions shared by the spec files, the fixtures and the HTTP API.</summary>
public static class SpecJson
{
    /// <summary>
    /// camelCase properties and enums as camelCase strings ("outOfAir", "calm"), matching
    /// the TS string unions. <c>JsonSerializerDefaults.Web</c> is what ASP.NET uses by default.
    /// </summary>
    public static JsonSerializerOptions Options { get; } = Configure(new JsonSerializerOptions(JsonSerializerDefaults.Web));

    /// <summary>Applies the conventions to an existing options object (e.g. ASP.NET's).</summary>
    public static JsonSerializerOptions Configure(JsonSerializerOptions options)
    {
        options.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false));
        // Make the C# nullability annotations count at runtime: a missing or null
        // non-nullable field fails deserialization instead of silently becoming null.
        options.RespectNullableAnnotations = true;
        options.RespectRequiredConstructorParameters = true;
        return options;
    }

    /// <summary>Reads one of the spec files embedded in this assembly (see the .csproj).</summary>
    internal static T LoadEmbedded<T>(string name)
    {
        using var stream = typeof(SpecJson).Assembly.GetManifestResourceStream(name)
            ?? throw new InvalidOperationException($"Embedded spec file '{name}' not found.");
        return JsonSerializer.Deserialize<T>(stream, Options)
            ?? throw new InvalidOperationException($"Embedded spec file '{name}' is empty.");
    }
}
