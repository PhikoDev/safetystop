using Microsoft.EntityFrameworkCore;

namespace SafetyStop.Api.Data;

/// <summary>
/// EF Core unit of work + repository in one, roughly what a Prisma client is in Node.
/// Empty for now; Species, Dive and friends arrive with their migrations in Phase 4.
/// </summary>
public sealed class SafetyStopDbContext(DbContextOptions<SafetyStopDbContext> options)
    : DbContext(options);
