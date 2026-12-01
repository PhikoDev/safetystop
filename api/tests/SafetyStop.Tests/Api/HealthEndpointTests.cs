using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace SafetyStop.Tests.Api;

/// <summary>
/// In-memory integration tests: WebApplicationFactory boots the real Program.cs
/// on a test server (no sockets), similar to supertest against an Express app.
/// IClassFixture shares one factory across the tests in this class.
/// </summary>
public class HealthEndpointTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task Liveness_is_healthy_without_a_database()
    {
        var client = factory.CreateClient();

        var response = await client.GetAsync("/health", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Healthy", await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken));
    }

    // The factory boots in "Development" by default, which loads appsettings.Development.json
    // (localhost origins only). WithWebHostBuilder derives a factory with an override.
    [Theory]
    [InlineData("Production", "https://safetystop.phiko.dev", true)]
    [InlineData("Production", "https://phiko.dev", true)]
    [InlineData("Production", "https://evil.example", false)]
    [InlineData("Production", "http://localhost:5173", false)]
    [InlineData("Development", "http://localhost:5173", true)]
    public async Task Cors_allows_only_configured_origins(string environment, string origin, bool allowed)
    {
        var client = factory
            .WithWebHostBuilder(b => b.UseEnvironment(environment))
            .CreateClient();
        var request = new HttpRequestMessage(HttpMethod.Get, "/health");
        request.Headers.Add("Origin", origin);

        var response = await client.SendAsync(request, TestContext.Current.CancellationToken);

        Assert.Equal(allowed, response.Headers.Contains("Access-Control-Allow-Origin"));
    }
}
