using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using SafetyStop.Domain;

namespace SafetyStop.Tests.Api;

/// <summary>
/// POST /dives paths that never reach the database: rejection, binding errors, rate
/// limits. These run everywhere, with or without Postgres.
/// </summary>
public class DiveSubmissionTests : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client;

    // A regular constructor works too; the primary-constructor form is just shorter.
    public DiveSubmissionTests(ApiFactory factory) => _client = factory.CreateClient();

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task A_tampered_log_is_rejected_with_every_reason()
    {
        var log = Logs.Realistic with
        {
            Handle = "Hacker99",
            Claimed = Logs.Realistic.Claimed with { AscentViolations = 3, Score = 9999 },
        };

        var response = await _client.PostAsJsonAsync("/dives", log, SpecJson.Options, Ct);

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        using var problem = JsonDocument.Parse(await response.Content.ReadAsStringAsync(Ct));
        var codes = problem.RootElement.GetProperty("errors").EnumerateArray()
            .Select(e => e.GetProperty("code").GetString());
        Assert.Equal(["invalidHandle", "ascentViolationsMismatch", "scoreMismatch"], codes);
    }

    [Fact]
    public async Task Error_indexes_point_at_the_offending_sample()
    {
        var samples = Logs.Realistic.SamplesCm.ToArray();
        samples[77] = 2400;
        var log = Logs.Realistic with { SamplesCm = samples };

        var response = await _client.PostAsJsonAsync("/dives", log, SpecJson.Options, Ct);

        using var problem = JsonDocument.Parse(await response.Content.ReadAsStringAsync(Ct));
        var error = problem.RootElement.GetProperty("errors")[0];
        Assert.Equal("impossibleDepthChange", error.GetProperty("code").GetString());
        Assert.Equal(77, error.GetProperty("at").GetInt32());
    }

    [Theory]
    [InlineData("""{ "rulesVersion": 4 }""")]                                        // fields missing
    [InlineData("""not json""")]
    [InlineData("""{ "rulesVersion": 4, "seed": -1, "handle": "SilentGrouper42", "samplesCm": [], "photos": [], "claimed": { "score": 0, "ascentViolations": 0, "airBar": 0, "endReason": null } }""")]
    [InlineData("""{ "rulesVersion": 4, "seed": 1, "handle": null, "samplesCm": [], "photos": [], "claimed": { "score": 0, "ascentViolations": 0, "airBar": 0, "endReason": null } }""")]
    [InlineData("""{ "rulesVersion": 4, "seed": 1, "handle": "SilentGrouper42", "samplesCm": [], "photos": [], "claimed": { "score": 0, "ascentViolations": 0, "airBar": 0, "endReason": "teleported" } }""")]
    public async Task Malformed_bodies_never_reach_the_validator(string body)
    {
        var response = await _client.PostAsync(
            "/dives", new StringContent(body, System.Text.Encoding.UTF8, "application/json"), Ct);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Submissions_are_rate_limited_per_client()
    {
        // A fresh factory with a tiny limit; rejected logs count too, so no database needed.
        await using var factory = new ApiFactory { SubmissionsPerMinute = 2 };
        var client = factory.CreateClient();
        var bad = Logs.Realistic with { RulesVersion = 1 };

        var statuses = new List<HttpStatusCode>();
        for (var i = 0; i < 3; i++)
            statuses.Add((await client.PostAsJsonAsync("/dives", bad, SpecJson.Options, Ct)).StatusCode);

        Assert.Equal(
            [HttpStatusCode.UnprocessableEntity, HttpStatusCode.UnprocessableEntity, HttpStatusCode.TooManyRequests],
            statuses);
    }

    [Fact]
    public async Task Behind_a_proxy_each_client_gets_its_own_limit()
    {
        // On Fly.io every request arrives from the proxy; the real client is in Fly-Client-IP.
        await using var factory = new ApiFactory { SubmissionsPerMinute = 1, ClientIpHeader = "Fly-Client-IP" };
        var client = factory.CreateClient();
        var bad = Logs.Realistic with { RulesVersion = 1 };

        async Task<HttpStatusCode> Submit(string ip)
        {
            var request = new HttpRequestMessage(HttpMethod.Post, "/dives") { Content = JsonContent.Create(bad, options: SpecJson.Options) };
            request.Headers.Add("Fly-Client-IP", ip);
            return (await client.SendAsync(request, Ct)).StatusCode;
        }

        Assert.Equal(HttpStatusCode.UnprocessableEntity, await Submit("203.0.113.1"));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, await Submit("203.0.113.2"));
        Assert.Equal(HttpStatusCode.TooManyRequests, await Submit("203.0.113.1"));
    }

    [Fact]
    public async Task The_OpenAPI_document_describes_the_endpoints()
    {
        using var doc = JsonDocument.Parse(await _client.GetStringAsync("/openapi/v1.json", Ct));

        var paths = doc.RootElement.GetProperty("paths").EnumerateObject().Select(p => p.Name).ToList();
        Assert.Contains("/dives", paths);
        Assert.Contains("/leaderboard", paths);
        Assert.Contains("/species/{id}", paths);
    }
}
