using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Xml.Linq;
using MeridianSubsea.Domain;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace MeridianSubsea.Tests;

public sealed class SubseaApiIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() }
    };

    public SubseaApiIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task GetV1HealthReturnsHealthyPayload()
    {
        var response = await _client.GetAsync("/api/v1/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("healthy", json.GetProperty("status").GetString());
        Assert.Equal("3.0.0", json.GetProperty("version").GetString());
        Assert.Equal(8, json.GetProperty("hubs").GetInt32());
        Assert.Equal(11, json.GetProperty("cables").GetInt32());
    }

    [Fact]
    public async Task GetRootHealthReturnsHealthyPayload()
    {
        var response = await _client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task GetCablesCatalogReturnsAllHubsAndComputedMetrics()
    {
        var response = await _client.GetAsync("/api/v1/cables");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var catalog = await response.Content.ReadFromJsonAsync<CablesCatalogResponse>(JsonOpts);
        Assert.NotNull(catalog);
        Assert.Equal(8, catalog.Hubs.Count);
        Assert.Equal(11, catalog.Cables.Count);
        Assert.Contains(catalog.Hubs, h => h.Id == "NY");
        Assert.Contains(catalog.Hubs, h => h.Id == "CRW");
        Assert.Contains(catalog.Hubs, h => h.Id == "MRS");
        Assert.Contains(catalog.Hubs, h => h.Id == "SUZ");
        Assert.Contains(catalog.Hubs, h => h.Id == "BOM");
        Assert.Contains(catalog.Hubs, h => h.Id == "SGP");
        Assert.Contains(catalog.Hubs, h => h.Id == "TYO");
        Assert.Contains(catalog.Hubs, h => h.Id == "LAX");
    }

    [Fact]
    public async Task PostLinkBudgetComputesSawtoothAndShannonCapacity()
    {
        var req = new LinkBudgetRequest(
            CableId: "CABLE-REDSEA-BAB",
            CableLengthKm: 4680.0,
            RepeaterSpacingKm: 70.0,
            AttenuationDbPerKm: 0.16,
            NoiseFigureDb: 4.5,
            LaunchPowerDbm: 0.0,
            FiberPairs: 16,
            BandMode: BandMode.C_PLUS_L_BAND);

        var response = await _client.PostAsJsonAsync("/api/v1/link-budget", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<LinkBudgetResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Equal(67, body.SpanCount);
        Assert.Equal(66, body.RepeaterCount);
        Assert.True(body.TerminalGsnrDb > 20.0);
        Assert.True(body.TotalCableCapacityTbps > 600.0);
        Assert.Equal("PCS-64QAM", body.ModulationFormat);
    }

    [Fact]
    public async Task PostLinkBudgetCBandReturns96Channels()
    {
        var req = new LinkBudgetRequest(
            CableId: "CABLE-TA-NORTH",
            CableLengthKm: 5580.0,
            RepeaterSpacingKm: 72.0,
            BandMode: BandMode.C_BAND);

        var response = await _client.PostAsJsonAsync("/api/v1/link-budget", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<LinkBudgetResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Equal(96, body.ChannelsPerFiber);
        Assert.Equal(BandMode.C_BAND, body.BandMode);
    }

    [Fact]
    public async Task PostLinkBudgetRejectsInvalidRepeaterSpacingWith400()
    {
        var req = new LinkBudgetRequest(CableLengthKm: 5000.0, RepeaterSpacingKm: 10.0);
        var response = await _client.PostAsJsonAsync("/api/v1/link-budget", req);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PostLinkBudgetRejectsInvalidAttenuationWith400()
    {
        var req = new LinkBudgetRequest(CableLengthKm: 5000.0, AttenuationDbPerKm: 0.99);
        var response = await _client.PostAsJsonAsync("/api/v1/link-budget", req);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PostFaultRerouteComputesCapeBypassAndOtdrTrace()
    {
        var req = new FaultRerouteRequest(
            FaultCableId: "CABLE-REDSEA-BAB",
            FaultDistanceKm: 1620.0,
            FaultType: FaultType.ANCHOR_DRAG,
            SourceHubId: "MRS",
            TargetHubId: "BOM",
            BaselineTrafficTbps: 120.0);

        var response = await _client.PostAsJsonAsync("/api/v1/fault-reroute", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<FaultRerouteResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.True(body.ConnectivityRestored);
        Assert.NotNull(body.ActiveReroute);
        Assert.Equal(CorridorId.CAPE_OF_GOOD_HOPE, body.ActiveReroute.PrimaryCorridor);
        Assert.NotEmpty(body.Otdr.Trace);
        Assert.Equal("CS Rene Descartes", body.Otdr.RepairVessel);
    }

    [Fact]
    public async Task PostFaultRerouteComputesTransPacificBypass()
    {
        var req = new FaultRerouteRequest(
            FaultCableId: "CABLE-TP-NORTH",
            FaultDistanceKm: 3200.0,
            FaultType: FaultType.SEISMIC_TURBIDITY,
            SourceHubId: "TYO",
            TargetHubId: "LAX",
            BaselineTrafficTbps: 150.0);

        var response = await _client.PostAsJsonAsync("/api/v1/fault-reroute", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<FaultRerouteResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.True(body.ConnectivityRestored);
        Assert.NotNull(body.ActiveReroute);
        Assert.Contains("CABLE-TP-SOUTH", body.ActiveReroute.CableIds);
    }

    [Fact]
    public async Task PostFaultRerouteRejectsUnknownCableWith400()
    {
        var req = new FaultRerouteRequest(FaultCableId: "CABLE-UNKNOWN", FaultDistanceKm: 500.0);
        var response = await _client.PostAsJsonAsync("/api/v1/fault-reroute", req);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PostFaultRerouteRejectsExcessiveFaultDistanceWith400()
    {
        var req = new FaultRerouteRequest(FaultCableId: "CABLE-REDSEA-BAB", FaultDistanceKm: 9000.0);
        var response = await _client.PostAsJsonAsync("/api/v1/fault-reroute", req);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PostExportNetconfReturnsValidXmlPayload()
    {
        var req = new ExportNetconfRequest(
            CableId: "CABLE-REDSEA-BAB",
            Format: ExportFormat.NETCONF_XML,
            FaultCableId: "CABLE-REDSEA-BAB",
            FaultDistanceKm: 1580.0,
            SourceHubId: "MRS",
            TargetHubId: "BOM");

        var response = await _client.PostAsJsonAsync("/api/v1/export-netconf", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<ExportNetconfResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Equal("application/xml", body.MimeType);
        var parsed = XDocument.Parse(body.Payload);
        Assert.NotNull(parsed.Root);
    }

    [Fact]
    public async Task PostExportOpenConfigJsonReturnsValidJsonPayload()
    {
        var req = new ExportNetconfRequest(
            CableId: "CABLE-TA-NORTH",
            Format: ExportFormat.OPENCONFIG_JSON);

        var response = await _client.PostAsJsonAsync("/api/v1/export-netconf", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<ExportNetconfResponse>(JsonOpts);
        Assert.NotNull(body);
        using var doc = JsonDocument.Parse(body.Payload);
        Assert.Equal("CABLE-TA-NORTH", doc.RootElement.GetProperty("cableId").GetString());
    }

    [Fact]
    public async Task PostExportNetconfRejectsUnknownCableWith400()
    {
        var req = new ExportNetconfRequest(CableId: "BAD-CABLE", Format: ExportFormat.NETCONF_XML);
        var response = await _client.PostAsJsonAsync("/api/v1/export-netconf", req);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
