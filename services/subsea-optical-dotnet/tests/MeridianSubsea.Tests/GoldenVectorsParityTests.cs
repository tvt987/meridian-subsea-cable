using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using MeridianSubsea.Domain;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace MeridianSubsea.Tests;

public sealed class GoldenVectorsParityTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() }
    };

    public GoldenVectorsParityTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    private static JsonDocument LoadGoldenVectors()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var candidate = Path.Combine(dir.FullName, "tests", "golden_vectors.json");
            if (File.Exists(candidate))
            {
                return JsonDocument.Parse(File.ReadAllText(candidate));
            }
            dir = dir.Parent;
        }
        throw new FileNotFoundException("Could not locate shared tests/golden_vectors.json from test runtime directory.");
    }

    [Fact]
    public void SharedGoldenVectors_GnModelConcavityAndOptimalAseToNliRatio_MatchExactly()
    {
        using var doc = LoadGoldenVectors();
        var root = doc.RootElement;
        var aseToNliOptDb = root.GetProperty("constants").GetProperty("aseToNliOptimalRatioDb").GetDouble();

        foreach (var vec in root.GetProperty("gnModelConcavityVectors").EnumerateArray())
        {
            var reqEl = vec.GetProperty("request");
            var expEl = vec.GetProperty("expected");

            var req = new LinkBudgetRequest(
                CableId: reqEl.GetProperty("cableId").GetString(),
                CableLengthKm: reqEl.GetProperty("cableLengthKm").GetDouble(),
                RepeaterSpacingKm: reqEl.GetProperty("repeaterSpacingKm").GetDouble(),
                AttenuationDbPerKm: reqEl.GetProperty("attenuationDbPerKm").GetDouble(),
                NoiseFigureDb: reqEl.GetProperty("noiseFigureDb").GetDouble(),
                LaunchPowerDbm: reqEl.GetProperty("launchPowerDbm").GetDouble(),
                FiberPairs: reqEl.GetProperty("fiberPairs").GetInt32(),
                BandMode: Enum.Parse<BandMode>(reqEl.GetProperty("bandMode").GetString()!));

            var nominal = OpticalLinkBudgetEngine.Compute(req);
            Assert.Equal(expEl.GetProperty("spanCount").GetInt32(), nominal.SpanCount);
            Assert.Equal(expEl.GetProperty("repeaterCount").GetInt32(), nominal.RepeaterCount);
            Assert.InRange(Math.Abs(nominal.OptimalLaunchPowerDbm - expEl.GetProperty("optimalLaunchPowerDbm").GetDouble()), 0, 0.02);
            Assert.InRange(Math.Abs(nominal.TotalCableCapacityTbps - expEl.GetProperty("nominalCapacityTbps").GetDouble()), 0, 0.15);
            Assert.Equal(expEl.GetProperty("nominalModulation").GetString(), nominal.ModulationFormat);
            Assert.InRange(Math.Abs(nominal.PowerFeedVoltageKv - expEl.GetProperty("pfeShoreKv").GetDouble()), 0, 0.02);

            var atOpt = OpticalLinkBudgetEngine.Compute(req with { LaunchPowerDbm = nominal.OptimalLaunchPowerDbm });
            Assert.InRange(Math.Abs(atOpt.TerminalGsnrDb - expEl.GetProperty("peakGsnrDb").GetDouble()), 0, 0.02);
            Assert.InRange(Math.Abs(atOpt.TerminalAseOsnrDb - expEl.GetProperty("peakAseOsnrDb").GetDouble()), 0, 0.02);
            Assert.InRange(Math.Abs(atOpt.TerminalNliSnrDb - expEl.GetProperty("peakNliSnrDb").GetDouble()), 0, 0.02);

            // ASE = 2 * NLI => NLI_SNR_dB - ASE_OSNR_dB = 3.0103 dB
            var ratioDiff = atOpt.TerminalNliSnrDb - atOpt.TerminalAseOsnrDb;
            Assert.True(Math.Abs(ratioDiff - aseToNliOptDb) < expEl.GetProperty("aseNliRatioToleranceDb").GetDouble());

            // Strict concavity around P_opt
            foreach (var offsetEl in vec.GetProperty("concavityOffsetsDbm").EnumerateArray())
            {
                var perturbed = OpticalLinkBudgetEngine.Compute(req with
                {
                    LaunchPowerDbm = nominal.OptimalLaunchPowerDbm + offsetEl.GetDouble()
                });
                Assert.True(perturbed.TerminalGsnrDb < atOpt.TerminalGsnrDb);
            }
        }
    }

    [Fact]
    public void SharedGoldenVectors_ShannonModulationLadder_StepsDownMonotonically()
    {
        using var doc = LoadGoldenVectors();
        var prevRank = int.MaxValue;
        foreach (var step in doc.RootElement.GetProperty("shannonModulationLadder").EnumerateArray())
        {
            var gsnr = step.GetProperty("gsnrDb").GetDouble();
            var expected = step.GetProperty("expectedFormat").GetString();
            var rank = step.GetProperty("rank").GetInt32();

            Assert.Equal(expected, OpticalLinkBudgetEngine.SelectModulationFormat(gsnr));
            Assert.True(rank < prevRank);
            prevRank = rank;
        }
    }

    [Fact]
    public void SharedGoldenVectors_PfeSymmetryAndShuntConservation_MatchExactly()
    {
        using var doc = LoadGoldenVectors();
        foreach (var vec in doc.RootElement.GetProperty("pfeSymmetryAndShuntVectors").EnumerateArray())
        {
            var reqEl = vec.GetProperty("request");
            var expEl = vec.GetProperty("expected");
            double? shuntKm = reqEl.GetProperty("shuntFaultDistanceKm").ValueKind == JsonValueKind.Null
                ? null
                : reqEl.GetProperty("shuntFaultDistanceKm").GetDouble();

            var req = new PfeProfileRequest(
                CableId: reqEl.GetProperty("cableId").GetString(),
                CableLengthKm: reqEl.GetProperty("cableLengthKm").GetDouble(),
                RepeaterSpacingKm: reqEl.GetProperty("repeaterSpacingKm").GetDouble(),
                TrunkCurrentAmp: reqEl.GetProperty("trunkCurrentAmp").GetDouble(),
                ConductorOhmPerKm: reqEl.GetProperty("conductorOhmPerKm").GetDouble(),
                RepeaterVoltageDropV: reqEl.GetProperty("repeaterVoltageDropV").GetDouble(),
                ShuntFaultDistanceKm: shuntKm,
                ShuntResistanceOhm: reqEl.GetProperty("shuntResistanceOhm").GetDouble());

            var res = PfePowerEngine.Compute(req);
            Assert.Equal(expEl.GetProperty("repeaterCount").GetInt32(), res.RepeaterCount);
            Assert.InRange(Math.Abs(res.TotalSystemVoltageKv - expEl.GetProperty("totalSystemVoltageKv").GetDouble()), 0, 0.01);
            Assert.InRange(Math.Abs(res.ShoreAVoltageKv - expEl.GetProperty("shoreAVoltageKv").GetDouble()), 0, 0.01);
            Assert.InRange(Math.Abs(res.ShoreBVoltageKv - expEl.GetProperty("shoreBVoltageKv").GetDouble()), 0, 0.01);
            Assert.InRange(Math.Abs(res.VirtualEarthDistanceKm - expEl.GetProperty("virtualEarthDistanceKm").GetDouble()), 0, 0.1);
            Assert.Equal(expEl.GetProperty("overvoltageTrip").GetBoolean(), res.OvervoltageTrip);

            // Conservation law: V_A + |V_B| == V_total
            Assert.InRange(Math.Abs((res.ShoreAVoltageKv + Math.Abs(res.ShoreBVoltageKv)) - res.TotalSystemVoltageKv), 0, 0.01);
        }
    }

    [Fact]
    public void SharedGoldenVectors_OtdrFaultDistanceInversion_WithinPointZeroOneKm()
    {
        using var doc = LoadGoldenVectors();
        foreach (var vec in doc.RootElement.GetProperty("otdrDistanceVectors").EnumerateArray())
        {
            var cableId = vec.GetProperty("cableId").GetString()!;
            var distKm = vec.GetProperty("faultDistanceKm").GetDouble();
            var faultType = Enum.Parse<FaultType>(vec.GetProperty("faultType").GetString()!);
            var expectedRttMs = vec.GetProperty("expectedPulseRoundTripMs").GetDouble();
            var maxErrKm = vec.GetProperty("maxInversionErrorKm").GetDouble();

            var cable = SubseaCatalog.GetCable(cableId)!;
            var otdr = FaultRerouteEngine.ComputeOtdrLocalization(cable, distKm, faultType);
            Assert.InRange(Math.Abs(otdr.PulseRoundTripMs - expectedRttMs), 0, 0.01);

            var invertedKm = (OpticalLinkBudgetEngine.SpeedOfLightKmPerSec * (otdr.PulseRoundTripMs / 1000.0))
                / (2.0 * OpticalLinkBudgetEngine.FiberRefractiveIndex);
            Assert.True(Math.Abs(invertedKm - distKm) < maxErrKm);
        }
    }

    [Fact]
    public void NetconfExportEngine_GeneratesValidGeoJsonRfc7946Topology()
    {
        var res = NetconfExportEngine.Generate(new ExportNetconfRequest(
            CableId: "CABLE-REDSEA-BAB",
            Format: ExportFormat.GEOJSON_RFC7946,
            FaultCableId: "CABLE-REDSEA-BAB",
            FaultDistanceKm: 1620.0,
            FaultType: FaultType.ANCHOR_DRAG,
            SourceHubId: "MRS",
            TargetHubId: "BOM"));

        Assert.Equal("application/geo+json", res.MimeType);
        Assert.EndsWith(".geojson", res.Filename, StringComparison.Ordinal);

        using var geo = JsonDocument.Parse(res.Payload);
        Assert.Equal("FeatureCollection", geo.RootElement.GetProperty("type").GetString());
        Assert.Equal(20, geo.RootElement.GetProperty("features").GetArrayLength());
    }

    [Fact]
    public async Task PostPfeProfileEndpoint_ReturnsSymmetricAndShuntTelemetry()
    {
        using var client = _factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/v1/pfe-profile", new PfeProfileRequest(
            CableId: "CABLE-CAPE-BYPASS",
            CableLengthKm: 18450.0,
            RepeaterSpacingKm: 80.0,
            ShuntFaultDistanceKm: 3200.0));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<PfeProfileResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.True(body!.OvervoltageTrip);
        Assert.True(body.ShuntActive);
        Assert.InRange(Math.Abs(body.ShoreBVoltageKv - (-20.548)), 0, 0.02);
    }

    [Fact]
    public async Task PostPfeProfileEndpoint_RejectsOutOfRangeShuntDistance()
    {
        using var client = _factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/v1/pfe-profile", new PfeProfileRequest(
            CableId: "CABLE-REDSEA-BAB",
            CableLengthKm: 4680.0,
            RepeaterSpacingKm: 70.0,
            ShuntFaultDistanceKm: 9999.0));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
