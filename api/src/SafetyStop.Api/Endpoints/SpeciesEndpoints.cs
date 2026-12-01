using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SafetyStop.Api.Data;
using SafetyStop.Domain;

namespace SafetyStop.Api.Endpoints;

/// <summary>
/// GET /species and GET /species/{id}: the field guide.
/// </summary>
/// <remarks>
/// Endpoint groups as extension methods keep Program.cs a table of contents, the way you'd
/// split an Express app into routers and <c>app.use('/species', speciesRouter)</c>.
/// </remarks>
public static class SpeciesEndpoints
{
    public static IEndpointRouteBuilder MapSpeciesEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/species").WithTags("Species");
        group.MapGet("/", List).WithSummary("The species catalog, most valuable first.");
        group.MapGet("/{id}", Get).WithSummary("One field-guide entry.");
        return app;
    }

    // Handler parameters are resolved by type: SafetyStopDbContext comes from DI,
    // CancellationToken is the request's abort signal (like an AbortSignal in fetch).
    private static async Task<Ok<SpeciesInfo[]>> List(SafetyStopDbContext db, CancellationToken ct)
    {
        var species = await db.Species
            .AsNoTracking() // read-only query: skip EF's change tracking
            .OrderByDescending(s => s.Points).ThenBy(s => s.Name)
            .Select(s => ToInfo(s))
            .ToArrayAsync(ct);
        return TypedResults.Ok(species);
    }

    // Results<A, B> is a union return type, like `Promise<Ok | NotFound>` in TS. It
    // documents both outcomes in OpenAPI and the compiler rejects any other return.
    private static async Task<Results<Ok<SpeciesInfo>, NotFound>> Get(string id, SafetyStopDbContext db, CancellationToken ct)
    {
        var species = await db.Species.AsNoTracking().FirstOrDefaultAsync(s => s.Id == id, ct);
        return species is null ? TypedResults.NotFound() : TypedResults.Ok(ToInfo(species));
    }

    private static SpeciesInfo ToInfo(Species s) =>
        new(s.Id, s.Name, s.ScientificName, s.Rarity, s.Points, s.DepthMinM, s.DepthMaxM, s.Behaviour, s.Fact);
}
