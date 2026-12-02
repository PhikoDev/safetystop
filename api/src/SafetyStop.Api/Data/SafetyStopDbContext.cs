using Microsoft.EntityFrameworkCore;
using SafetyStop.Domain;

namespace SafetyStop.Api.Data;

/// <summary>
/// EF Core unit of work + repository in one, roughly what a Prisma client is in Node.
/// Registered as *scoped* in DI: one instance per HTTP request, disposed at its end.
/// </summary>
public sealed class SafetyStopDbContext(DbContextOptions<SafetyStopDbContext> options) : DbContext(options)
{
    // `=> Set<T>()` exposes a queryable table; LINQ on it is translated to SQL.
    public DbSet<Species> Species => Set<Species>();
    public DbSet<Dive> Dives => Set<Dive>();
    public DbSet<DivePhoto> DivePhotos => Set<DivePhoto>();

    /// <summary>
    /// The model, configured in code (Fluent API) instead of attributes on the entities.
    /// EF diffs this model against the last migration's snapshot to generate the next one,
    /// the way `prisma migrate dev` diffs schema.prisma.
    /// </summary>
    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<Species>(e =>
        {
            e.Property(s => s.Rarity).HasConversion<string>().HasMaxLength(16);
            // Seed data lives in the migrations: when species.json changes, EF notices the
            // model differs from its snapshot and `migrations add` generates the UPDATEs.
            e.HasData(SpeciesCatalog.All.Select(s => new Species
            {
                Id = s.Id,
                Name = s.Name,
                ScientificName = s.ScientificName,
                Rarity = s.Rarity,
                Points = s.Points,
                DepthMinM = s.DepthMinM,
                DepthMaxM = s.DepthMaxM,
                Behaviour = s.Behaviour,
                Fact = s.Fact,
            }));
        });

        model.Entity<Dive>(e =>
        {
            e.Property(d => d.Handle).HasMaxLength(64);
            e.Property(d => d.EndReason).HasConversion<string>().HasMaxLength(16);
            e.ComplexProperty(d => d.ScoreDetails);
            e.HasMany(d => d.Photos).WithOne().HasForeignKey(p => p.DiveId).OnDelete(DeleteBehavior.Cascade);

            // Leaderboards: best per handle, per reef and overall, sorted by score.
            e.HasIndex(d => new { d.Seed, d.Score, d.CreatedAt }).IsDescending(false, true, false);
            e.HasIndex(d => new { d.Score, d.CreatedAt }).IsDescending(true, false);
            e.HasIndex(d => new { d.ChallengeDate, d.Score, d.CreatedAt }).IsDescending(false, true, false);
        });

        model.Entity<DivePhoto>(e =>
        {
            e.Property(p => p.State).HasConversion<string>().HasMaxLength(16);
            e.HasOne(p => p.Species).WithMany().HasForeignKey(p => p.SpeciesId).OnDelete(DeleteBehavior.Restrict);
        });
    }
}
