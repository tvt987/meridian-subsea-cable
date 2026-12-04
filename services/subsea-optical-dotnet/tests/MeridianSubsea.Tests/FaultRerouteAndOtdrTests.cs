using MeridianSubsea.Domain;
using Xunit;

namespace MeridianSubsea.Tests;

public sealed class FaultRerouteAndOtdrTests
{
    [Fact]
    public void RedSeaBabElMandebCutReroutesEuropeAsiaViaCapeOfGoodHope()
    {
        var res = FaultRerouteEngine.Analyze(new FaultRerouteRequest(
            FaultCableId: "CABLE-REDSEA-BAB",
            FaultDistanceKm: 1620.0,
            FaultType: FaultType.ANCHOR_DRAG,
            SourceHubId: "MRS",
            TargetHubId: "BOM",
            BaselineTrafficTbps: 120.0));

        Assert.True(res.ConnectivityRestored);
        Assert.Equal("RESTORED_FULL_CAPACITY", res.RerouteStatus);
        Assert.Contains("CABLE-REDSEA-BAB", res.PrimaryBaseline.CableIds);
        Assert.NotNull(res.ActiveReroute);
        Assert.DoesNotContain("CABLE-REDSEA-BAB", res.ActiveReroute.CableIds);
        Assert.Equal(CorridorId.CAPE_OF_GOOD_HOPE, res.ActiveReroute.PrimaryCorridor);
        Assert.True(res.ActiveReroute.LatencyDeltaMs > 100.0);
        Assert.True(res.CandidateCorridors.Count >= 2);
    }

    [Fact]
    public void TransAtlanticNorthCutReroutesViaSouthExpressWithLowDelta()
    {
        var res = FaultRerouteEngine.Analyze(new FaultRerouteRequest(
            FaultCableId: "CABLE-TA-NORTH",
            FaultDistanceKm: 2100.0,
            FaultType: FaultType.TRAWLER_SNAG,
            SourceHubId: "NY",
            TargetHubId: "CRW",
            BaselineTrafficTbps: 140.0));

        Assert.True(res.ConnectivityRestored);
        Assert.NotNull(res.ActiveReroute);
        Assert.Contains("CABLE-TA-SOUTH", res.ActiveReroute.CableIds);
        Assert.Equal(CorridorId.TRANS_ATLANTIC, res.ActiveReroute.PrimaryCorridor);
        Assert.True(res.ActiveReroute.LatencyDeltaMs > 10.0);
        Assert.True(res.ActiveReroute.LatencyDeltaMs < 60.0);
    }

    [Fact]
    public void TransPacificNorthSeismicCutReroutesViaEquatorialGuamBypass()
    {
        var res = FaultRerouteEngine.Analyze(new FaultRerouteRequest(
            FaultCableId: "CABLE-TP-NORTH",
            FaultDistanceKm: 1950.0,
            FaultType: FaultType.SEISMIC_TURBIDITY,
            SourceHubId: "TYO",
            TargetHubId: "LAX",
            BaselineTrafficTbps: 110.0));

        Assert.True(res.ConnectivityRestored);
        Assert.NotNull(res.ActiveReroute);
        Assert.Contains("CABLE-TP-SOUTH", res.ActiveReroute.CableIds);
        Assert.Equal(CorridorId.TRANS_PACIFIC, res.ActiveReroute.PrimaryCorridor);
        Assert.True(res.ActiveReroute.RoundTripLatencyMs > res.PrimaryBaseline.RoundTripLatencyMs);
    }

    [Fact]
    public void DualOutageRedSeaAndCapeForcesTransPacificCircumnavigation()
    {
        var res = FaultRerouteEngine.Analyze(new FaultRerouteRequest(
            FaultCableId: "CABLE-REDSEA-BAB",
            FaultDistanceKm: 1620.0,
            FaultType: FaultType.ANCHOR_DRAG,
            SourceHubId: "MRS",
            TargetHubId: "SGP",
            AdditionalCutCableIds: ["CABLE-CAPE-BYPASS"],
            BaselineTrafficTbps: 100.0));

        Assert.True(res.ConnectivityRestored);
        Assert.NotNull(res.ActiveReroute);
        Assert.DoesNotContain("CABLE-REDSEA-BAB", res.ActiveReroute.CableIds);
        Assert.DoesNotContain("CABLE-CAPE-BYPASS", res.ActiveReroute.CableIds);
        Assert.Equal(CorridorId.TRANS_PACIFIC, res.ActiveReroute.PrimaryCorridor);
        Assert.True(res.ActiveReroute.RoundTripLatencyMs > 240.0);
    }

    [Fact]
    public void SeveringAllIncidentCablesReportsIsolatedNoBypass()
    {
        var res = FaultRerouteEngine.Analyze(new FaultRerouteRequest(
            FaultCableId: "CABLE-REDSEA-BAB",
            FaultDistanceKm: 500.0,
            FaultType: FaultType.ANCHOR_DRAG,
            SourceHubId: "SUZ",
            TargetHubId: "BOM",
            AdditionalCutCableIds: ["CABLE-MED-SUEZ"]));

        Assert.False(res.ConnectivityRestored);
        Assert.Null(res.ActiveReroute);
        Assert.Equal("ISOLATED_NO_BYPASS", res.RerouteStatus);
        Assert.Empty(res.CandidateCorridors);
    }

    [Fact]
    public void ExcessiveBaselineTrafficFlagsRestoredCongestedStatus()
    {
        var res = FaultRerouteEngine.Analyze(new FaultRerouteRequest(
            FaultCableId: "CABLE-REDSEA-BAB",
            FaultDistanceKm: 1400.0,
            SourceHubId: "MRS",
            TargetHubId: "BOM",
            BaselineTrafficTbps: 900.0));

        Assert.True(res.ConnectivityRestored);
        Assert.Equal("RESTORED_CONGESTED", res.RerouteStatus);
        Assert.NotNull(res.ActiveReroute);
        Assert.True(res.ActiveReroute.CapacityHeadroomTbps < 0.0);
        Assert.True(res.ActiveReroute.PostFailoverUtilizationPct > 100.0);
    }

    [Fact]
    public void DefaultsSourceAndTargetHubsFromFaultCableWhenOmitted()
    {
        var res = FaultRerouteEngine.Analyze(new FaultRerouteRequest(
            FaultCableId: "CABLE-IO-TRUNK",
            FaultDistanceKm: 1800.0));

        Assert.Equal("BOM", res.SourceHubId);
        Assert.Equal("SGP", res.TargetHubId);
        Assert.True(res.ConnectivityRestored);
    }

    [Fact]
    public void CandidateCorridorsAreSortedByAscendingRtt()
    {
        var res = FaultRerouteEngine.Analyze(new FaultRerouteRequest(
            FaultCableId: "CABLE-REDSEA-BAB",
            FaultDistanceKm: 1500.0,
            SourceHubId: "MRS",
            TargetHubId: "BOM"));

        Assert.True(res.CandidateCorridors.Count >= 2);
        for (var i = 1; i < res.CandidateCorridors.Count; i++)
        {
            Assert.True(res.CandidateCorridors[i].RoundTripLatencyMs >= res.CandidateCorridors[i - 1].RoundTripLatencyMs);
        }

        Assert.True(res.CandidateCorridors[0].IsActiveReroute);
        Assert.False(res.CandidateCorridors[1].IsActiveReroute);
    }

    [Fact]
    public void OtdrTraceContainsFresnelSpikeAndNoiseFloorDropOnAnchorDrag()
    {
        var cable = SubseaCatalog.GetCable("CABLE-REDSEA-BAB")!;
        var otdr = FaultRerouteEngine.ComputeOtdrLocalization(cable, 1650.0, FaultType.ANCHOR_DRAG);

        Assert.Contains(otdr.Trace, pt => pt.IsFaultEvent);
        var postBreakPoints = otdr.Trace.Where(pt => pt.DistanceKm > 2200.0).ToList();
        Assert.NotEmpty(postBreakPoints);
        Assert.All(postBreakPoints, pt => Assert.True(pt.BackscatterDb < -58.0));
        Assert.Equal(-14.2, otdr.FresnelReflectionDb);
    }

    [Fact]
    public void ShuntFaultPreservesDegradedPostFaultBackscatterAboveNoiseFloor()
    {
        var cable = SubseaCatalog.GetCable("CABLE-TA-NORTH")!;
        var otdr = FaultRerouteEngine.ComputeOtdrLocalization(cable, 2000.0, FaultType.SHUNT_FAULT);

        var postFault = otdr.Trace.Where(pt => pt.DistanceKm > 2500.0 && pt.DistanceKm < 3200.0).ToList();
        Assert.NotEmpty(postFault);
        Assert.All(postFault, pt => Assert.True(pt.BackscatterDb > -58.0));
        Assert.Equal(14.5, otdr.EstimatedLossDb);
    }

    [Fact]
    public void OtdrPulseRoundTripTimeScalesLinearlyWithDistance()
    {
        var cable = SubseaCatalog.GetCable("CABLE-TA-NORTH")!;
        var near = FaultRerouteEngine.ComputeOtdrLocalization(cable, 1000.0, FaultType.ANCHOR_DRAG);
        var far = FaultRerouteEngine.ComputeOtdrLocalization(cable, 3000.0, FaultType.ANCHOR_DRAG);

        Assert.InRange(far.PulseRoundTripMs / near.PulseRoundTripMs, 2.99, 3.01);
        Assert.InRange(near.PulseRoundTripMs, 9.75, 9.85);
    }

    [Fact]
    public void SeismicTurbidityEstimatesDeeperSeabedAndLongerMttrThanAnchorDrag()
    {
        var cable = SubseaCatalog.GetCable("CABLE-TP-NORTH")!;
        var anchor = FaultRerouteEngine.ComputeOtdrLocalization(cable, 4500.0, FaultType.ANCHOR_DRAG);
        var seismic = FaultRerouteEngine.ComputeOtdrLocalization(cable, 4500.0, FaultType.SEISMIC_TURBIDITY);

        Assert.True(seismic.DepthMetersEstimate > anchor.DepthMetersEstimate);
        Assert.True(seismic.EstimatedMttrDays > anchor.EstimatedMttrDays);
    }

    [Fact]
    public void AntimeridianInterpolationOnTransPacificStaysInPacificBasin()
    {
        var cable = SubseaCatalog.GetCable("CABLE-TP-NORTH")!;
        var (lat, lon) = FaultRerouteEngine.InterpolateGeoPosition(cable.Waypoints, 0.5);

        Assert.InRange(lat, 38.0, 48.0);
        // Must cross dateline near +/-180, NOT zero longitude over Europe
        Assert.True(Math.Abs(lon) > 150.0);
    }

    [Fact]
    public void GeoInterpolationEndpointsMatchLandingHubs()
    {
        var cable = SubseaCatalog.GetCable("CABLE-CAPE-BYPASS")!;
        var start = FaultRerouteEngine.InterpolateGeoPosition(cable.Waypoints, 0.0);
        var end = FaultRerouteEngine.InterpolateGeoPosition(cable.Waypoints, 1.0);

        Assert.Equal(50.83, start.Lat, 2);
        Assert.Equal(-4.54, start.Lon, 2);
        Assert.Equal(19.08, end.Lat, 2);
        Assert.Equal(72.82, end.Lon, 2);
    }

    [Fact]
    public void UnknownFaultCableThrowsArgumentException()
    {
        Assert.Throws<ArgumentException>(() => FaultRerouteEngine.Analyze(new FaultRerouteRequest(
            FaultCableId: "CABLE-NONEXISTENT",
            FaultDistanceKm: 100.0)));
    }

    [Fact]
    public void OutOfBoundsFaultDistanceThrowsArgumentOutOfRangeException()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => FaultRerouteEngine.Analyze(new FaultRerouteRequest(
            FaultCableId: "CABLE-REDSEA-BAB",
            FaultDistanceKm: 9999.0)));
    }

    [Fact]
    public void IdenticalSourceAndTargetHubsThrowsArgumentException()
    {
        Assert.Throws<ArgumentException>(() => FaultRerouteEngine.Analyze(new FaultRerouteRequest(
            FaultCableId: "CABLE-REDSEA-BAB",
            FaultDistanceKm: 1200.0,
            SourceHubId: "MRS",
            TargetHubId: "MRS")));
    }

    [Fact]
    public void UnknownAdditionalCutCableThrowsArgumentException()
    {
        Assert.Throws<ArgumentException>(() => FaultRerouteEngine.Analyze(new FaultRerouteRequest(
            FaultCableId: "CABLE-REDSEA-BAB",
            FaultDistanceKm: 1200.0,
            AdditionalCutCableIds: ["CABLE-FAKE"])));
    }

    [Fact]
    public void InvalidBaselineTrafficThrowsArgumentOutOfRangeException()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => FaultRerouteEngine.Analyze(new FaultRerouteRequest(
            FaultCableId: "CABLE-REDSEA-BAB",
            FaultDistanceKm: 1200.0,
            BaselineTrafficTbps: -10.0)));
    }

    [Fact]
    public void UnknownSourceHubThrowsArgumentException()
    {
        Assert.Throws<ArgumentException>(() => FaultRerouteEngine.Analyze(new FaultRerouteRequest(
            FaultCableId: "CABLE-REDSEA-BAB",
            FaultDistanceKm: 1200.0,
            SourceHubId: "XYZ",
            TargetHubId: "BOM")));
    }
}
