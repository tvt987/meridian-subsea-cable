using MeridianSubsea.Domain;
using Xunit;

namespace MeridianSubsea.Tests;

public sealed class OpticalLinkBudgetTests
{
    [Fact]
    public void QuantumNoiseReferenceMatchesPhysicsConstant()
    {
        var dbm = OpticalLinkBudgetEngine.MwToDbm(OpticalLinkBudgetEngine.QuantumNoiseRefMw);
        Assert.InRange(dbm, -58.05, -57.90);
    }

    [Fact]
    public void DefaultLinkBudgetProducesExpectedRepeaterCountAndSpanLoss()
    {
        var res = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableId: "CABLE-TA-NORTH",
            CableLengthKm: 5580.0,
            RepeaterSpacingKm: 72.0,
            AttenuationDbPerKm: 0.158,
            NoiseFigureDb: 4.5,
            LaunchPowerDbm: 0.0,
            FiberPairs: 16,
            BandMode: BandMode.C_PLUS_L_BAND));

        Assert.Equal(78, res.SpanCount);
        Assert.Equal(77, res.RepeaterCount);
        Assert.Equal(78, res.SawtoothProfile.Count);
        Assert.InRange(res.EffectiveSpanLengthKm, 71.5, 71.6);
        Assert.InRange(res.SpanLossDb, 11.7, 11.9);
        Assert.Equal("OPTIMAL", res.HealthStatus);
    }

    [Fact]
    public void HigherAttenuationReducesTerminalGsnrAndCapacity()
    {
        var lowLoss = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableLengthKm: 6600, RepeaterSpacingKm: 70, AttenuationDbPerKm: 0.15));
        var highLoss = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableLengthKm: 6600, RepeaterSpacingKm: 70, AttenuationDbPerKm: 0.22));

        Assert.True(lowLoss.TerminalGsnrDb > highLoss.TerminalGsnrDb);
        Assert.True(lowLoss.TotalCableCapacityTbps > highLoss.TotalCableCapacityTbps);
        Assert.True(highLoss.SpanLossDb > lowLoss.SpanLossDb);
    }

    [Fact]
    public void HigherNoiseFigureReducesAseOsnrLinearlyInDb()
    {
        var nf4 = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableLengthKm: 6000, RepeaterSpacingKm: 75, NoiseFigureDb: 4.0));
        var nf6 = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableLengthKm: 6000, RepeaterSpacingKm: 75, NoiseFigureDb: 6.0));

        Assert.InRange(nf4.TerminalAseOsnrDb - nf6.TerminalAseOsnrDb, 1.95, 2.05);
        Assert.True(nf4.TerminalGsnrDb > nf6.TerminalGsnrDb);
    }

    [Fact]
    public void ExcessiveLaunchPowerTriggersKerrNonlinearityPenalty()
    {
        var nominal = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableLengthKm: 6600, RepeaterSpacingKm: 70, LaunchPowerDbm: 0.0));
        var overdriven = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableLengthKm: 6600, RepeaterSpacingKm: 70, LaunchPowerDbm: 5.0));

        Assert.True(overdriven.TerminalAseOsnrDb > nominal.TerminalAseOsnrDb);
        Assert.True(overdriven.TerminalNliSnrDb < nominal.TerminalNliSnrDb);
        Assert.True(overdriven.TerminalGsnrDb < nominal.TerminalGsnrDb);
    }

    [Fact]
    public void OptimalLaunchPowerMaximizesGeneralizedOsnr()
    {
        var probe = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableLengthKm: 8000, RepeaterSpacingKm: 75, AttenuationDbPerKm: 0.16, NoiseFigureDb: 4.5, LaunchPowerDbm: 0.0));
        var atOpt = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableLengthKm: 8000, RepeaterSpacingKm: 75, AttenuationDbPerKm: 0.16, NoiseFigureDb: 4.5, LaunchPowerDbm: probe.OptimalLaunchPowerDbm));
        var lower = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableLengthKm: 8000, RepeaterSpacingKm: 75, AttenuationDbPerKm: 0.16, NoiseFigureDb: 4.5, LaunchPowerDbm: probe.OptimalLaunchPowerDbm - 2.5));
        var higher = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableLengthKm: 8000, RepeaterSpacingKm: 75, AttenuationDbPerKm: 0.16, NoiseFigureDb: 4.5, LaunchPowerDbm: probe.OptimalLaunchPowerDbm + 2.5));

        Assert.True(atOpt.TerminalGsnrDb > lower.TerminalGsnrDb);
        Assert.True(atOpt.TerminalGsnrDb > higher.TerminalGsnrDb);
    }

    [Fact]
    public void CPlusLBandProvidesHigherTotalCapacityThanCBand()
    {
        var cBand = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableLengthKm: 6600, BandMode: BandMode.C_BAND));
        var clBand = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableLengthKm: 6600, BandMode: BandMode.C_PLUS_L_BAND));

        Assert.Equal(96, cBand.ChannelsPerFiber);
        Assert.Equal(192, clBand.ChannelsPerFiber);
        Assert.True(clBand.TotalCableCapacityTbps > cBand.TotalCableCapacityTbps * 1.7);
    }

    [Fact]
    public void TotalCapacityScalesProportionallyWithFiberPairs()
    {
        var fp8 = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(FiberPairs: 8));
        var fp24 = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(FiberPairs: 24));

        Assert.InRange(fp24.TotalCableCapacityTbps / fp8.TotalCableCapacityTbps, 2.99, 3.01);
        Assert.Equal(fp8.CapacityPerFiberPairTbps, fp24.CapacityPerFiberPairTbps);
    }

    [Fact]
    public void SawtoothProfileGsnrMonotonicallyDecreasesAcrossSpans()
    {
        var res = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(CableLengthKm: 9000, RepeaterSpacingKm: 75));
        for (var i = 1; i < res.SawtoothProfile.Count; i++)
        {
            Assert.True(res.SawtoothProfile[i].CumulativeGsnrDb < res.SawtoothProfile[i - 1].CumulativeGsnrDb);
            Assert.True(res.SawtoothProfile[i].CumulativeAseOsnrDb < res.SawtoothProfile[i - 1].CumulativeAseOsnrDb);
            Assert.Equal(res.SawtoothProfile[i - 1].DistanceEndKm, res.SawtoothProfile[i].DistanceStartKm, 1);
        }
    }

    [Fact]
    public void ExtremeSpanLossTriggersEdfaGainSaturation()
    {
        var res = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableLengthKm: 3000, RepeaterSpacingKm: 130, AttenuationDbPerKm: 0.25, SpliceMarginDb: 1.0));

        Assert.True(res.SpanLossDb > OpticalLinkBudgetEngine.MaxEdfaGainDb);
        Assert.All(res.SawtoothProfile, pt => Assert.True(pt.GainSaturated));
        Assert.True(res.SawtoothProfile[^1].OutputPowerDbm < res.SawtoothProfile[0].OutputPowerDbm);
    }

    [Fact]
    public void UltraLongCapeBypassHasLowerGsnrAndHigherPfeVoltageThanTransAtlantic()
    {
        var ta = OpticalLinkBudgetEngine.ComputeForCable(SubseaCatalog.GetCable("CABLE-TA-NORTH")!);
        var cape = OpticalLinkBudgetEngine.ComputeForCable(SubseaCatalog.GetCable("CABLE-CAPE-BYPASS")!);

        Assert.True(cape.TerminalGsnrDb < ta.TerminalGsnrDb);
        Assert.True(cape.PowerFeedVoltageKv > ta.PowerFeedVoltageKv);
        Assert.True(cape.RoundTripLatencyMs > ta.RoundTripLatencyMs * 3.0);
    }

    [Fact]
    public void PropagationLatencyMatchesRefractiveIndexPhysics()
    {
        var oneWay = OpticalLinkBudgetEngine.ComputeOneWayPropagationMs(10000.0);
        // 10,000 km * 1.4682 / 299792.458 * 1000 ~= 48.9739 ms
        Assert.InRange(oneWay, 48.95, 49.00);
        var rtt = OpticalLinkBudgetEngine.ComputeRoundTripMs(10000.0, 1);
        Assert.InRange(rtt, 98.75, 98.85);
    }

    [Theory]
    [InlineData(21.0, "PCS-64QAM")]
    [InlineData(16.5, "PCS-16QAM")]
    [InlineData(12.2, "8QAM")]
    [InlineData(9.0, "QPSK")]
    [InlineData(6.5, "BPSK-DEGRADED")]
    public void ModulationFormatSelectionMatchesGsnrThresholds(double gsnrDb, string expected)
    {
        Assert.Equal(expected, OpticalLinkBudgetEngine.SelectModulationFormat(gsnrDb));
    }

    [Fact]
    public void CatalogSummaryIncludesAllEightHubsAndElevenCables()
    {
        var catalog = OpticalLinkBudgetEngine.BuildCatalog();
        Assert.Equal(8, catalog.Hubs.Count);
        Assert.Equal(11, catalog.Cables.Count);
        Assert.True(catalog.TotalGlobalCapacityTbps > 3000.0);
        Assert.True(catalog.TotalSubseaLengthKm > 70000.0);
        Assert.All(catalog.Cables, c =>
        {
            Assert.True(c.NominalCapacityTbps > 50.0);
            Assert.True(c.NominalGsnrDb > 10.0);
            Assert.True(c.NominalRttMs > 10.0);
        });
    }

    [Theory]
    [InlineData(50.0, 70.0, 0.16, 4.5, 0.0, 16)]
    [InlineData(35000.0, 70.0, 0.16, 4.5, 0.0, 16)]
    [InlineData(6000.0, 20.0, 0.16, 4.5, 0.0, 16)]
    [InlineData(6000.0, 160.0, 0.16, 4.5, 0.0, 16)]
    [InlineData(6000.0, 70.0, 0.05, 4.5, 0.0, 16)]
    [InlineData(6000.0, 70.0, 0.16, 1.5, 0.0, 16)]
    [InlineData(6000.0, 70.0, 0.16, 4.5, 12.0, 16)]
    [InlineData(6000.0, 70.0, 0.16, 4.5, 0.0, 0)]
    public void InvalidParametersThrowArgumentOutOfRangeException(
        double lengthKm,
        double spacingKm,
        double atten,
        double nf,
        double launchDbm,
        int fp)
    {
        var req = new LinkBudgetRequest(
            CableLengthKm: lengthKm,
            RepeaterSpacingKm: spacingKm,
            AttenuationDbPerKm: atten,
            NoiseFigureDb: nf,
            LaunchPowerDbm: launchDbm,
            FiberPairs: fp);

        Assert.Throws<ArgumentOutOfRangeException>(() => OpticalLinkBudgetEngine.Compute(req));
    }

    [Fact]
    public void WiderRepeaterSpacingReducesRepeaterCountAndLowersGsnr()
    {
        var dense = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableLengthKm: 6600, RepeaterSpacingKm: 60));
        var sparse = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableLengthKm: 6600, RepeaterSpacingKm: 85));

        Assert.True(dense.RepeaterCount > sparse.RepeaterCount);
        Assert.True(dense.TerminalGsnrDb > sparse.TerminalGsnrDb);
    }

    [Fact]
    public void CustomCableIdIsPreservedInResponse()
    {
        var res = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(CableId: "LAB-TEST-TRUNK"));
        Assert.Equal("LAB-TEST-TRUNK", res.CableId);
        Assert.Equal("Custom DWDM Subsea Trunk", res.CableName);
    }
}
