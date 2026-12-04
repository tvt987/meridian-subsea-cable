namespace MeridianSubsea.Domain;

public static class FaultRerouteEngine
{
    public static FaultRerouteResponse Analyze(FaultRerouteRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        var faultCable = SubseaCatalog.GetCable(request.FaultCableId)
            ?? throw new ArgumentException($"Unknown subsea cable '{request.FaultCableId}'.", nameof(request));

        if (request.FaultDistanceKm < 0.0 || request.FaultDistanceKm > faultCable.LengthKm)
        {
            throw new ArgumentOutOfRangeException(
                nameof(request),
                $"FaultDistanceKm must be between 0 and {faultCable.LengthKm} km for cable {faultCable.Id}.");
        }

        if (request.BaselineTrafficTbps is <= 0.0 or > 2000.0)
        {
            throw new ArgumentOutOfRangeException(nameof(request), "BaselineTrafficTbps must be between 0.1 and 2000 Tbps.");
        }

        var sourceHubId = string.IsNullOrWhiteSpace(request.SourceHubId)
            ? faultCable.FromHubId
            : request.SourceHubId.ToUpperInvariant();
        var targetHubId = string.IsNullOrWhiteSpace(request.TargetHubId)
            ? faultCable.ToHubId
            : request.TargetHubId.ToUpperInvariant();

        if (SubseaCatalog.GetHub(sourceHubId) is null)
        {
            throw new ArgumentException($"Unknown source hub '{sourceHubId}'.", nameof(request));
        }

        if (SubseaCatalog.GetHub(targetHubId) is null)
        {
            throw new ArgumentException($"Unknown target hub '{targetHubId}'.", nameof(request));
        }

        if (string.Equals(sourceHubId, targetHubId, StringComparison.OrdinalIgnoreCase))
        {
            throw new ArgumentException("SourceHubId and TargetHubId must be distinct hubs.", nameof(request));
        }

        var cutSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { faultCable.Id };
        if (request.AdditionalCutCableIds is not null)
        {
            foreach (var extra in request.AdditionalCutCableIds)
            {
                if (!string.IsNullOrWhiteSpace(extra))
                {
                    if (SubseaCatalog.GetCable(extra) is null)
                    {
                        throw new ArgumentException($"Unknown additional cut cable '{extra}'.", nameof(request));
                    }

                    cutSet.Add(extra);
                }
            }
        }

        var nominalBudgets = SubseaCatalog.Cables.ToDictionary(
            c => c.Id,
            OpticalLinkBudgetEngine.ComputeForCable,
            StringComparer.OrdinalIgnoreCase);

        var baselinePaths = FindRankedPaths(sourceHubId, targetHubId, excludedCables: [], nominalBudgets, maxPaths: 1);
        var primaryBaselineRaw = baselinePaths[0];
        var primaryBaseline = ToCorridorOption(
            optionId: "PRIMARY-BASELINE",
            path: primaryBaselineRaw,
            baselineRttMs: primaryBaselineRaw.TotalRttMs,
            baselineTrafficTbps: request.BaselineTrafficTbps,
            isActiveReroute: false);

        var rerouteRawPaths = FindRankedPaths(sourceHubId, targetHubId, excludedCables: cutSet, nominalBudgets, maxPaths: 3);

        var candidateOptions = new List<CorridorPathOption>(rerouteRawPaths.Count);
        for (var i = 0; i < rerouteRawPaths.Count; i++)
        {
            var optionId = i == 0 ? "REROUTE-PRIMARY" : $"REROUTE-ALT-{i}";
            candidateOptions.Add(ToCorridorOption(
                optionId: optionId,
                path: rerouteRawPaths[i],
                baselineRttMs: primaryBaseline.RoundTripLatencyMs,
                baselineTrafficTbps: request.BaselineTrafficTbps,
                isActiveReroute: i == 0));
        }

        var activeReroute = candidateOptions.Count > 0 ? candidateOptions[0] : null;
        var otdr = ComputeOtdrLocalization(faultCable, request.FaultDistanceKm, request.FaultType);

        var connectivityRestored = activeReroute is not null;
        var rerouteStatus = !connectivityRestored
            ? "ISOLATED_NO_BYPASS"
            : activeReroute!.CapacityHeadroomTbps >= 0
                ? "RESTORED_FULL_CAPACITY"
                : "RESTORED_CONGESTED";

        return new FaultRerouteResponse(
            SourceHubId: sourceHubId,
            TargetHubId: targetHubId,
            BaselineTrafficTbps: OpticalLinkBudgetEngine.Round(request.BaselineTrafficTbps, 2),
            PrimaryBaseline: primaryBaseline,
            ActiveReroute: activeReroute,
            CandidateCorridors: candidateOptions,
            Otdr: otdr,
            ConnectivityRestored: connectivityRestored,
            RerouteStatus: rerouteStatus);
    }

    public static OtdrLocalization ComputeOtdrLocalization(SubseaCable cable, double faultDistanceKm, FaultType faultType)
    {
        ArgumentNullException.ThrowIfNull(cable);

        var clampedKm = Math.Clamp(faultDistanceKm, 0.0, cable.LengthKm);
        var fraction = cable.LengthKm > 0 ? clampedKm / cable.LengthKm : 0.0;
        var (faultLat, faultLon) = InterpolateGeoPosition(cable.Waypoints, fraction);

        var pulseRoundTripMs = (2.0 * clampedKm * OpticalLinkBudgetEngine.FiberRefractiveIndex / OpticalLinkBudgetEngine.SpeedOfLightKmPerSec) * 1000.0;
        var affectedRepeaterIndex = Math.Max(1, (int)Math.Ceiling(clampedKm / cable.RepeaterSpacingKm));

        var (fresnelDb, lossDb, depthScale, mttrBaseDays) = faultType switch
        {
            FaultType.ANCHOR_DRAG => (-14.2, 42.0, 0.22, 11.5),
            FaultType.TRAWLER_SNAG => (-16.8, 38.5, 0.34, 13.0),
            FaultType.SEISMIC_TURBIDITY => (-22.5, 45.0, 0.88, 21.0),
            FaultType.SHUNT_FAULT => (-28.0, 14.5, 0.62, 16.5),
            _ => (-15.0, 40.0, 0.40, 14.0)
        };

        // Estimate seabed depth along cable profile (shallower near shore ends, deepest mid-ocean)
        var midOceanFactor = Math.Sin(Math.PI * Math.Clamp(fraction, 0.04, 0.96));
        var depthEstimateM = Math.Max(85.0, cable.MaxDepthMeters * midOceanFactor * depthScale + 120.0);
        var mttrDays = mttrBaseDays + (depthEstimateM / 1200.0);

        const int tracePoints = 72;
        var trace = new List<OtdrTracePoint>(tracePoints + 2);
        var stepKm = cable.LengthKm / tracePoints;
        const double noiseFloorDb = -62.0;
        var cotdrSlopeDbPerKm = Math.Min(0.0042, 20.0 / Math.Max(cable.LengthKm, 500.0)) * (cable.AttenuationDbPerKm / 0.16);

        for (var i = 0; i <= tracePoints; i++)
        {
            var d = Math.Min(cable.LengthKm, i * stepKm);
            var isNearFault = Math.Abs(d - clampedKm) <= stepKm * 0.55;
            var distToRepeater = d % cable.RepeaterSpacingKm;
            var isRepeater = d > 10.0 && (distToRepeater < stepKm * 0.45 || (cable.RepeaterSpacingKm - distToRepeater) < stepKm * 0.45);
            var baseDecay = -6.0 - (cotdrSlopeDbPerKm * d);

            double levelDb;
            if (isNearFault)
            {
                // Fresnel reflection spike on top of COTDR backscatter envelope
                var spikeHeight = faultType == FaultType.SHUNT_FAULT ? 4.2 : 13.0 + ((fresnelDb + 24.0) * 0.45);
                levelDb = Math.Min(-1.2, baseDecay + spikeHeight);
            }
            else if (d < clampedKm)
            {
                var repeaterDip = isRepeater ? -0.85 : 0.0;
                var deterministicRipple = Math.Sin(d * 0.017) * 0.25;
                levelDb = Math.Max(noiseFloorDb + 4.0, baseDecay + repeaterDip + deterministicRipple);
            }
            else
            {
                // Post-fault floor: complete break drops to noise floor; shunt retains degraded trace
                if (faultType == FaultType.SHUNT_FAULT)
                {
                    var postShunt = baseDecay - 14.5;
                    levelDb = Math.Max(noiseFloorDb + 4.0, postShunt + (Math.Cos(d * 0.023) * 0.35));
                }
                else
                {
                    levelDb = noiseFloorDb + (Math.Sin(d * 0.041) * 0.9);
                }
            }

            trace.Add(new OtdrTracePoint(
                DistanceKm: OpticalLinkBudgetEngine.Round(d, 1),
                BackscatterDb: OpticalLinkBudgetEngine.Round(levelDb, 2),
                IsRepeater: isRepeater && d < clampedKm,
                IsFaultEvent: isNearFault));
        }

        return new OtdrLocalization(
            FaultCableId: cable.Id,
            FaultCableName: cable.Name,
            FaultType: faultType,
            FaultDistanceKm: OpticalLinkBudgetEngine.Round(clampedKm, 1),
            CableLengthKm: OpticalLinkBudgetEngine.Round(cable.LengthKm, 1),
            FaultFraction: OpticalLinkBudgetEngine.Round(fraction, 4),
            FaultLat: OpticalLinkBudgetEngine.Round(faultLat, 3),
            FaultLon: OpticalLinkBudgetEngine.Round(faultLon, 3),
            PulseRoundTripMs: OpticalLinkBudgetEngine.Round(pulseRoundTripMs, 4),
            FresnelReflectionDb: OpticalLinkBudgetEngine.Round(fresnelDb, 2),
            EstimatedLossDb: OpticalLinkBudgetEngine.Round(lossDb, 2),
            AffectedRepeaterIndex: affectedRepeaterIndex,
            DepthMetersEstimate: OpticalLinkBudgetEngine.Round(depthEstimateM, 1),
            RepairVessel: cable.RepairVessel,
            RepairHomePort: cable.RepairHomePort,
            EstimatedMttrDays: OpticalLinkBudgetEngine.Round(mttrDays, 1),
            Trace: trace);
    }

    public static (double Lat, double Lon) InterpolateGeoPosition(IReadOnlyList<GeoWaypoint> waypoints, double fraction)
    {
        ArgumentNullException.ThrowIfNull(waypoints);
        if (waypoints.Count == 0)
        {
            return (0.0, 0.0);
        }

        if (waypoints.Count == 1 || fraction <= 0.0)
        {
            return (waypoints[0].Lat, waypoints[0].Lon);
        }

        if (fraction >= 1.0)
        {
            return (waypoints[^1].Lat, waypoints[^1].Lon);
        }

        var segmentLengths = new double[waypoints.Count - 1];
        var total = 0.0;
        for (var i = 0; i < waypoints.Count - 1; i++)
        {
            var dLat = waypoints[i + 1].Lat - waypoints[i].Lat;
            var dLon = NormalizeDeltaLon(waypoints[i].Lon, waypoints[i + 1].Lon);
            var seg = Math.Sqrt((dLat * dLat) + (dLon * dLon));
            segmentLengths[i] = seg;
            total += seg;
        }

        if (total <= 1e-9)
        {
            return (waypoints[0].Lat, waypoints[0].Lon);
        }

        var target = fraction * total;
        var acc = 0.0;
        for (var i = 0; i < segmentLengths.Length; i++)
        {
            var nextAcc = acc + segmentLengths[i];
            if (target <= nextAcc || i == segmentLengths.Length - 1)
            {
                var localT = segmentLengths[i] > 1e-9 ? (target - acc) / segmentLengths[i] : 0.0;
                var lat = waypoints[i].Lat + ((waypoints[i + 1].Lat - waypoints[i].Lat) * localT);
                var dLon = NormalizeDeltaLon(waypoints[i].Lon, waypoints[i + 1].Lon);
                var lon = WrapLongitude(waypoints[i].Lon + (dLon * localT));
                return (lat, lon);
            }

            acc = nextAcc;
        }

        return (waypoints[^1].Lat, waypoints[^1].Lon);
    }

    private static double NormalizeDeltaLon(double fromLon, double toLon)
    {
        var delta = toLon - fromLon;
        if (delta > 180.0)
        {
            delta -= 360.0;
        }
        else if (delta < -180.0)
        {
            delta += 360.0;
        }

        return delta;
    }

    private static double WrapLongitude(double lon)
    {
        while (lon > 180.0)
        {
            lon -= 360.0;
        }

        while (lon < -180.0)
        {
            lon += 360.0;
        }

        return lon;
    }

    private sealed record RawPath(
        IReadOnlyList<string> HubPath,
        IReadOnlyList<SubseaCable> Cables,
        double TotalDistanceKm,
        double TotalRttMs,
        double BottleneckCapacityTbps,
        double WorstGsnrDb);

    private static List<RawPath> FindRankedPaths(
        string sourceHubId,
        string targetHubId,
        HashSet<string> excludedCables,
        Dictionary<string, LinkBudgetResponse> budgets,
        int maxPaths)
    {
        var results = new List<RawPath>();
        var visitedHubs = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { sourceHubId };
        var currentHubs = new List<string> { sourceHubId };
        var currentCables = new List<SubseaCable>();

        void Dfs(string currentHub, double distAcc, double rttAcc, double minCap, double minGsnr)
        {
            if (currentCables.Count > 6)
            {
                return;
            }

            if (string.Equals(currentHub, targetHubId, StringComparison.OrdinalIgnoreCase))
            {
                results.Add(new RawPath(
                    HubPath: currentHubs.ToArray(),
                    Cables: currentCables.ToArray(),
                    TotalDistanceKm: distAcc,
                    TotalRttMs: rttAcc,
                    BottleneckCapacityTbps: minCap,
                    WorstGsnrDb: minGsnr));
                return;
            }

            foreach (var cable in SubseaCatalog.Cables)
            {
                if (excludedCables.Contains(cable.Id))
                {
                    continue;
                }

                string? nextHub = null;
                if (string.Equals(cable.FromHubId, currentHub, StringComparison.OrdinalIgnoreCase))
                {
                    nextHub = cable.ToHubId;
                }
                else if (string.Equals(cable.ToHubId, currentHub, StringComparison.OrdinalIgnoreCase))
                {
                    nextHub = cable.FromHubId;
                }

                if (nextHub is null || visitedHubs.Contains(nextHub))
                {
                    continue;
                }

                var b = budgets[cable.Id];
                visitedHubs.Add(nextHub);
                currentHubs.Add(nextHub);
                currentCables.Add(cable);

                Dfs(
                    nextHub,
                    distAcc + cable.LengthKm,
                    rttAcc + b.RoundTripLatencyMs,
                    Math.Min(minCap, b.TotalCableCapacityTbps),
                    Math.Min(minGsnr, b.TerminalGsnrDb));

                currentCables.RemoveAt(currentCables.Count - 1);
                currentHubs.RemoveAt(currentHubs.Count - 1);
                visitedHubs.Remove(nextHub);
            }
        }

        Dfs(sourceHubId, 0.0, 0.0, double.MaxValue, double.MaxValue);

        return results
            .OrderBy(p => p.TotalRttMs)
            .ThenBy(p => p.TotalDistanceKm)
            .Take(maxPaths)
            .ToList();
    }

    private static CorridorPathOption ToCorridorOption(
        string optionId,
        RawPath path,
        double baselineRttMs,
        double baselineTrafficTbps,
        bool isActiveReroute)
    {
        var dominantCable = path.Cables.OrderByDescending(c => c.LengthKm).First();
        var primaryCorridor = ClassifyCorridor(path.Cables, dominantCable.Corridor);
        var label = FormatCorridorLabel(primaryCorridor);

        var latencyDeltaMs = path.TotalRttMs - baselineRttMs;
        var latencyDeltaPct = baselineRttMs > 0 ? (latencyDeltaMs / baselineRttMs) * 100.0 : 0.0;
        var headroomTbps = path.BottleneckCapacityTbps - baselineTrafficTbps;
        var headroomPct = path.BottleneckCapacityTbps > 0 ? (headroomTbps / path.BottleneckCapacityTbps) * 100.0 : 0.0;
        var utilizationPct = path.BottleneckCapacityTbps > 0 ? (baselineTrafficTbps / path.BottleneckCapacityTbps) * 100.0 : 100.0;

        return new CorridorPathOption(
            OptionId: optionId,
            CorridorLabel: label,
            PrimaryCorridor: primaryCorridor,
            HubPath: path.HubPath,
            CableIds: path.Cables.Select(c => c.Id).ToArray(),
            TotalDistanceKm: OpticalLinkBudgetEngine.Round(path.TotalDistanceKm, 1),
            RoundTripLatencyMs: OpticalLinkBudgetEngine.Round(path.TotalRttMs, 2),
            LatencyDeltaMs: OpticalLinkBudgetEngine.Round(latencyDeltaMs, 2),
            LatencyDeltaPct: OpticalLinkBudgetEngine.Round(latencyDeltaPct, 1),
            BottleneckCapacityTbps: OpticalLinkBudgetEngine.Round(path.BottleneckCapacityTbps, 2),
            CapacityHeadroomTbps: OpticalLinkBudgetEngine.Round(headroomTbps, 2),
            CapacityHeadroomPct: OpticalLinkBudgetEngine.Round(headroomPct, 1),
            PostFailoverUtilizationPct: OpticalLinkBudgetEngine.Round(utilizationPct, 1),
            WorstSegmentGsnrDb: OpticalLinkBudgetEngine.Round(path.WorstGsnrDb, 2),
            IsActiveReroute: isActiveReroute);
    }

    private static CorridorId ClassifyCorridor(IReadOnlyList<SubseaCable> cables, CorridorId fallback)
    {
        if (cables.Any(c => c.Corridor == CorridorId.CAPE_OF_GOOD_HOPE))
        {
            return CorridorId.CAPE_OF_GOOD_HOPE;
        }

        if (cables.Any(c => c.Corridor == CorridorId.TRANS_PACIFIC))
        {
            return CorridorId.TRANS_PACIFIC;
        }

        if (cables.Any(c => c.Corridor == CorridorId.RED_SEA_BAB_EL_MANDEB))
        {
            return CorridorId.RED_SEA_BAB_EL_MANDEB;
        }

        if (cables.Any(c => c.Corridor == CorridorId.TRANS_ATLANTIC))
        {
            return CorridorId.TRANS_ATLANTIC;
        }

        return fallback;
    }

    private static string FormatCorridorLabel(CorridorId corridor) => corridor switch
    {
        CorridorId.TRANS_ATLANTIC => "Trans-Atlantic Corridor",
        CorridorId.EURO_MED => "Euro-Mediterranean Trunk",
        CorridorId.RED_SEA_BAB_EL_MANDEB => "Red Sea / Bab el-Mandeb Corridor",
        CorridorId.CAPE_OF_GOOD_HOPE => "Cape of Good Hope Diversity Bypass",
        CorridorId.INDIAN_OCEAN => "Indian Ocean / Malacca Trunk",
        CorridorId.TRANS_PACIFIC => "Trans-Pacific Corridor",
        CorridorId.AMERICAS_BRIDGE => "Americas Bi-Coastal Bridge",
        _ => "Global Subsea Optical Path"
    };
}
