using System.Net;
using System.Net.Http.Json;
using SafetyStop.Api;
using SafetyStop.Api.Data;
using SafetyStop.Domain;

namespace SafetyStop.Tests.Api;

/// <summary>End-to-end through HTTP, EF Core and a real Postgres.</summary>
public class DatabaseTests(PostgresFixture db) : IClassFixture<PostgresFixture>
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private HttpClient Client => db.Factory.CreateClient();

    private async Task<DiveAccepted> Submit(DiveLog log)
    {
        var response = await Client.PostAsJsonAsync("/dives", log, SpecJson.Options, Ct);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<DiveAccepted>(SpecJson.Options, Ct))!;
    }

    private async Task<Leaderboard> Board(string query) =>
        (await Client.GetFromJsonAsync<Leaderboard>($"/leaderboard{query}", SpecJson.Options, Ct))!;

    [Fact]
    public async Task Readiness_reports_the_database()
    {
        var response = await Client.GetAsync("/health/ready", Ct);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task The_species_catalog_comes_from_the_seeded_table()
    {
        var species = (await Client.GetFromJsonAsync<SpeciesInfo[]>("/species", SpecJson.Options, Ct))!;

        // Seeded by the migration from spec/species.json: equal to the embedded catalog.
        Assert.Equal(SpeciesCatalog.All.OrderBy(s => s.Id), species.OrderBy(s => s.Id));
        Assert.Equal("reef-manta-ray", species[0].Id); // most valuable first
    }

    [Fact]
    public async Task A_single_species_or_404()
    {
        var octopus = await Client.GetFromJsonAsync<SpeciesInfo>("/species/day-octopus", SpecJson.Options, Ct);
        Assert.Equal("Octopus cyanea", octopus!.ScientificName);

        var missing = await Client.GetAsync("/species/kraken", Ct);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    [Fact]
    public async Task An_accepted_dive_is_stored_with_the_server_score()
    {
        var log = Logs.Realistic with { Seed = 20261201, Handle = "CuriousManta11" };

        var response = await Client.PostAsJsonAsync("/dives", log, SpecJson.Options, Ct);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var accepted = (await response.Content.ReadFromJsonAsync<DiveAccepted>(SpecJson.Options, Ct))!;
        Assert.Equal($"/dives/{accepted.Id}", response.Headers.Location?.OriginalString);
        Assert.Equal(345, accepted.Score);
        Assert.Equal(new ScoreDetails(PhotoTotal: 295, AscentPenalty: 0, StopAdjustment: 50, OutOfAirPenalty: 0, LogbookBonus: 0), accepted.Breakdown);

        var dive = (await Client.GetFromJsonAsync<DiveView>($"/dives/{accepted.Id}", SpecJson.Options, Ct))!;
        Assert.Equal("CuriousManta11", dive.Handle);
        Assert.Equal(20261201u, dive.Seed);
        Assert.Equal(EndReason.Surfaced, dive.EndReason);
        Assert.True(dive.StopCompleted);
        Assert.Equal(7, dive.Photos.Count);
        // The hidden octopus scored nothing, so it isn't the counted photo of anything.
        Assert.Equal([true, true, false, true, true, true, true], dive.Photos.Select(p => p.Counted));
        Assert.Equal("Reef manta ray", dive.Photos[4].SpeciesName);
    }

    [Fact]
    public async Task Unknown_dives_are_404()
    {
        var response = await Client.GetAsync($"/dives/{Guid.CreateVersion7()}", Ct);
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task A_reef_board_ranks_each_divers_best_dive()
    {
        const uint reef = 1001;
        await Submit(Logs.OnReef(reef, "SleepyGoby10", 300));          // 60 + 50
        await Submit(Logs.OnReef(reef, "SleepyGoby10", 300, 300));     // 120 + 50, this diver's best
        await Submit(Logs.OnReef(reef, "BraveSquid20", 600, 300));     // 37 (6 m: 63 %) + 60 + 50
        await Submit(Logs.OnReef(reef + 1, "LuckyTang30", 300, 300));  // another reef

        var board = await Board($"?seed={reef}");

        Assert.Equal(reef, board.Seed);
        Assert.Equal(
            [(1, "SleepyGoby10", 170), (2, "BraveSquid20", 147)],
            board.Entries.Select(e => (e.Rank, e.Handle, e.Score)));
    }

    [Fact]
    public async Task Submitting_returns_the_dives_rank_on_its_reef()
    {
        const uint reef = 2002;
        var first = await Submit(Logs.OnReef(reef, "MistyMoray40", 300, 300));   // 170
        var lower = await Submit(Logs.OnReef(reef, "JollyDugong50", 300));       // 110
        var tie = await Submit(Logs.OnReef(reef, "SunnyBlenny60", 300, 300));    // 170, but later
        var top = await Submit(Logs.OnReef(reef, "JollyDugong50", 300, 200));    // 170, but later still

        Assert.Equal((1, 1), (first.Rank, first.Divers));
        Assert.Equal((2, 2), (lower.Rank, lower.Divers));
        Assert.Equal((2, 3), (tie.Rank, tie.Divers));
        Assert.Equal((3, 3), (top.Rank, top.Divers));
    }

    [Fact]
    public async Task The_global_board_has_one_entry_per_diver_and_honours_the_limit()
    {
        await Submit(Logs.OnReef(3003, "GoldenTurtle70", 300));
        await Submit(Logs.OnReef(3004, "GoldenTurtle70", 300, 300));

        var board = await Board("?limit=500"); // clamped to 100

        Assert.Null(board.Seed);
        Assert.InRange(board.Entries.Count, 1, 100);
        Assert.Equal(board.Entries.Count, board.Entries.Select(e => e.Handle).Distinct().Count());
        Assert.Equal(board.Entries.OrderByDescending(e => e.Score).Select(e => e.Score), board.Entries.Select(e => e.Score));
        var mine = Assert.Single(board.Entries, e => e.Handle == "GoldenTurtle70");
        Assert.Equal((170, 3004u), (mine.Score, mine.Seed));

        Assert.Single((await Board("?limit=1")).Entries);
    }

    [Fact]
    public async Task Daily_challenge_dives_get_their_own_board()
    {
        var today = DateOnly.FromDateTime(ApiFactory.Now.UtcDateTime);
        var seed = DailyChallenge.SeedFor(today);
        await Submit(Logs.OnReef(seed, "CalmSquid10", 300) with { Challenge = today });
        await Submit(Logs.OnReef(seed, "CalmTang11", 300, 300) with { Challenge = today });
        await Submit(Logs.OnReef(seed, "CalmMoray12", 300, 200)); // same reef, not entered

        var board = await Board($"?challenge={today:yyyy-MM-dd}");

        Assert.Equal(today, board.Challenge);
        Assert.Equal(["CalmTang11", "CalmSquid10"], board.Entries.Select(e => e.Handle));

        var info = await Client.GetFromJsonAsync<ChallengeInfo>("/challenge/today", SpecJson.Options, Ct);
        Assert.Equal(new ChallengeInfo(today, seed), info);
    }

    [Theory]
    [InlineData(0, 1)]  // right day, wrong reef
    [InlineData(-2, 0)] // a challenge two days old
    [InlineData(1, 0)]  // tomorrow's challenge
    public async Task A_challenge_entry_must_match_the_days_reef_and_be_recent(int dayOffset, uint seedOffset)
    {
        var day = DateOnly.FromDateTime(ApiFactory.Now.UtcDateTime).AddDays(dayOffset);
        var log = Logs.OnReef(DailyChallenge.SeedFor(day) + seedOffset, "LuckyCrab13", 300) with { Challenge = day };

        var response = await Client.PostAsJsonAsync("/dives", log, SpecJson.Options, Ct);

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Contains("invalidChallenge", await response.Content.ReadAsStringAsync(Ct));
    }
}
