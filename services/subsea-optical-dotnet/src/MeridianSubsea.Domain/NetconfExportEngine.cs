using System.Globalization;
using System.Security;
using System.Text;
using System.Text.Json;

namespace MeridianSubsea.Domain;

public static class NetconfExportEngine
{
    private static readonly JsonSerializerOptions IndentedJson = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public static ExportNetconfResponse Generate(ExportNetconfRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        var cable = SubseaCatalog.GetCable(request.CableId)
            ?? throw new ArgumentException($"Unknown subsea cable '{request.CableId}'.", nameof(request));

        var budget = OpticalLinkBudgetEngine.Compute(new LinkBudgetRequest(
            CableId: cable.Id,
            CableLengthKm: cable.LengthKm,
            RepeaterSpacingKm: request.RepeaterSpacingKm ?? cable.RepeaterSpacingKm,
            AttenuationDbPerKm: request.AttenuationDbPerKm ?? cable.AttenuationDbPerKm,
            NoiseFigureDb: request.NoiseFigureDb ?? cable.NoiseFigureDb,
            LaunchPowerDbm: request.LaunchPowerDbm ?? cable.DefaultLaunchPowerDbm,
            FiberPairs: request.FiberPairs ?? cable.FiberPairs,
            BandMode: request.BandMode ?? cable.BandMode));

        FaultRerouteResponse? reroute = null;
        if (!string.IsNullOrWhiteSpace(request.FaultCableId))
        {
            var faultCable = SubseaCatalog.GetCable(request.FaultCableId)
                ?? throw new ArgumentException($"Unknown fault cable '{request.FaultCableId}'.", nameof(request));
            var faultKm = request.FaultDistanceKm ?? Math.Round(faultCable.LengthKm * 0.35, 1);
            reroute = FaultRerouteEngine.Analyze(new FaultRerouteRequest(
                FaultCableId: faultCable.Id,
                FaultDistanceKm: faultKm,
                FaultType: request.FaultType,
                SourceHubId: request.SourceHubId,
                TargetHubId: request.TargetHubId));
        }

        var timestampUtc = "2026-12-04T00:00:00Z";
        var activeCorridor = reroute?.ActiveReroute?.CorridorLabel ?? cable.Corridor.ToString();

        return request.Format switch
        {
            ExportFormat.NETCONF_XML => new ExportNetconfResponse(
                Format: ExportFormat.NETCONF_XML,
                MimeType: "application/xml",
                Filename: $"meridian-{cable.Id.ToLowerInvariant()}-openconfig.xml",
                Payload: BuildNetconfXml(cable, budget, reroute),
                RepeaterCount: budget.RepeaterCount,
                ActiveCorridor: activeCorridor,
                GeneratedTimestampUtc: timestampUtc),
            ExportFormat.OPENCONFIG_JSON => new ExportNetconfResponse(
                Format: ExportFormat.OPENCONFIG_JSON,
                MimeType: "application/json",
                Filename: $"meridian-{cable.Id.ToLowerInvariant()}-openconfig.json",
                Payload: BuildOpenConfigJson(cable, budget, reroute),
                RepeaterCount: budget.RepeaterCount,
                ActiveCorridor: activeCorridor,
                GeneratedTimestampUtc: timestampUtc),
            ExportFormat.OTDR_REPORT_JSON => new ExportNetconfResponse(
                Format: ExportFormat.OTDR_REPORT_JSON,
                MimeType: "application/json",
                Filename: $"meridian-{cable.Id.ToLowerInvariant()}-otdr-ticket.json",
                Payload: BuildOtdrReportJson(cable, budget, reroute),
                RepeaterCount: budget.RepeaterCount,
                ActiveCorridor: activeCorridor,
                GeneratedTimestampUtc: timestampUtc),
            ExportFormat.GEOJSON_RFC7946 => new ExportNetconfResponse(
                Format: ExportFormat.GEOJSON_RFC7946,
                MimeType: "application/geo+json",
                Filename: $"meridian-{cable.Id.ToLowerInvariant()}-topology.geojson",
                Payload: BuildGeoJsonRfc7946(cable, reroute),
                RepeaterCount: budget.RepeaterCount,
                ActiveCorridor: activeCorridor,
                GeneratedTimestampUtc: timestampUtc),
            _ => throw new ArgumentOutOfRangeException(nameof(request), "Unsupported export format.")
        };
    }

    private static string BuildNetconfXml(SubseaCable cable, LinkBudgetResponse budget, FaultRerouteResponse? reroute)
    {
        var inv = CultureInfo.InvariantCulture;
        var sb = new StringBuilder();
        sb.AppendLine("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
        sb.AppendLine("<rpc message-id=\"meridian-opt-3001\" xmlns=\"urn:ietf:params:xml:ns:netconf:base:1.0\">");
        sb.AppendLine("  <edit-config>");
        sb.AppendLine("    <target><running/></target>");
        sb.AppendLine("    <config>");
        sb.AppendLine("      <optical-amplifier xmlns=\"http://openconfig.net/yang/optical-amplifier\">");
        sb.AppendLine("        <amplifiers>");
        sb.AppendLine("          <amplifier>");
        sb.AppendLine(string.Create(inv, $"            <name>{EscapeXml(cable.Id)}-EDFA-CHAIN</name>"));
        sb.AppendLine("            <config>");
        sb.AppendLine(string.Create(inv, $"              <name>{EscapeXml(cable.Id)}-EDFA-CHAIN</name>"));
        sb.AppendLine("              <type>EDFA</type>");
        sb.AppendLine(string.Create(inv, $"              <target-gain>{budget.SpanLossDb:F2}</target-gain>"));
        sb.AppendLine("              <target-gain-tilt>0.00</target-gain-tilt>");
        sb.AppendLine("              <gain-range>LOW_GAIN_RANGE</gain-range>");
        sb.AppendLine("              <amp-mode>CONSTANT_POWER</amp-mode>");
        sb.AppendLine(string.Create(inv, $"              <target-output-power>{budget.LaunchPowerDbm:F2}</target-output-power>"));
        sb.AppendLine("              <enabled>true</enabled>");
        sb.AppendLine("            </config>");
        sb.AppendLine("            <state>");
        sb.AppendLine(string.Create(inv, $"              <repeater-count>{budget.RepeaterCount}</repeater-count>"));
        sb.AppendLine(string.Create(inv, $"              <effective-span-km>{budget.EffectiveSpanLengthKm:F2}</effective-span-km>"));
        sb.AppendLine(string.Create(inv, $"              <noise-figure-db>{budget.NoiseFigureDb:F2}</noise-figure-db>"));
        sb.AppendLine(string.Create(inv, $"              <terminal-gsnr-db>{budget.TerminalGsnrDb:F2}</terminal-gsnr-db>"));
        sb.AppendLine(string.Create(inv, $"              <pfe-voltage-kv>{budget.PowerFeedVoltageKv:F2}</pfe-voltage-kv>"));
        sb.AppendLine("            </state>");
        sb.AppendLine("          </amplifier>");
        sb.AppendLine("        </amplifiers>");
        sb.AppendLine("      </optical-amplifier>");
        sb.AppendLine("      <terminal-device xmlns=\"http://openconfig.net/yang/terminal-device\">");
        sb.AppendLine("        <operational-modes>");
        sb.AppendLine("          <mode>");
        sb.AppendLine(string.Create(inv, $"            <mode-id>{EscapeXml(budget.ModulationFormat)}</mode-id>"));
        sb.AppendLine(string.Create(inv, $"            <band-mode>{budget.BandMode}</band-mode>"));
        sb.AppendLine(string.Create(inv, $"            <channels-per-fiber>{budget.ChannelsPerFiber}</channels-per-fiber>"));
        sb.AppendLine(string.Create(inv, $"            <fiber-pairs>{budget.FiberPairs}</fiber-pairs>"));
        sb.AppendLine(string.Create(inv, $"            <total-capacity-tbps>{budget.TotalCableCapacityTbps:F2}</total-capacity-tbps>"));
        sb.AppendLine("          </mode>");
        sb.AppendLine("        </operational-modes>");
        sb.AppendLine("      </terminal-device>");

        if (reroute?.ActiveReroute is not null)
        {
            sb.AppendLine("      <optical-protection-switch xmlns=\"http://meridian-subsea.io/yang/optical-reroute\">");
            sb.AppendLine(string.Create(inv, $"        <fault-cable-id>{EscapeXml(reroute.Otdr.FaultCableId)}</fault-cable-id>"));
            sb.AppendLine(string.Create(inv, $"        <fault-distance-km>{reroute.Otdr.FaultDistanceKm:F1}</fault-distance-km>"));
            sb.AppendLine(string.Create(inv, $"        <active-bypass-corridor>{EscapeXml(reroute.ActiveReroute.CorridorLabel)}</active-bypass-corridor>"));
            sb.AppendLine(string.Create(inv, $"        <bypass-hub-path>{EscapeXml(string.Join(" -> ", reroute.ActiveReroute.HubPath))}</bypass-hub-path>"));
            sb.AppendLine(string.Create(inv, $"        <bypass-rtt-ms>{reroute.ActiveReroute.RoundTripLatencyMs:F2}</bypass-rtt-ms>"));
            sb.AppendLine(string.Create(inv, $"        <latency-delta-ms>{reroute.ActiveReroute.LatencyDeltaMs:F2}</latency-delta-ms>"));
            sb.AppendLine("      </optical-protection-switch>");
        }

        sb.AppendLine("    </config>");
        sb.AppendLine("  </edit-config>");
        sb.AppendLine("</rpc>");
        return sb.ToString();
    }

    private static string BuildOpenConfigJson(SubseaCable cable, LinkBudgetResponse budget, FaultRerouteResponse? reroute)
    {
        var doc = new
        {
            schema = "openconfig-optical-amplifier:2.0.0",
            cableId = cable.Id,
            cableName = cable.Name,
            corridor = cable.Corridor.ToString(),
            opticalAmplifier = new
            {
                type = "EDFA",
                repeaterCount = budget.RepeaterCount,
                effectiveSpanKm = budget.EffectiveSpanLengthKm,
                targetGainDb = budget.SpanLossDb,
                noiseFigureDb = budget.NoiseFigureDb,
                targetLaunchPowerDbm = budget.LaunchPowerDbm,
                optimalLaunchPowerDbm = budget.OptimalLaunchPowerDbm,
                pfeVoltageKv = budget.PowerFeedVoltageKv
            },
            terminalDevice = new
            {
                bandMode = budget.BandMode.ToString(),
                channelsPerFiber = budget.ChannelsPerFiber,
                fiberPairs = budget.FiberPairs,
                modulationFormat = budget.ModulationFormat,
                terminalGsnrDb = budget.TerminalGsnrDb,
                osnrMarginOverQpskDb = budget.OsnrMarginOverQpskDb,
                capacityPerFiberPairTbps = budget.CapacityPerFiberPairTbps,
                totalCableCapacityTbps = budget.TotalCableCapacityTbps,
                roundTripLatencyMs = budget.RoundTripLatencyMs
            },
            protectionReroute = reroute is null
                ? null
                : new
                {
                    rerouteStatus = reroute.RerouteStatus,
                    faultCableId = reroute.Otdr.FaultCableId,
                    faultDistanceKm = reroute.Otdr.FaultDistanceKm,
                    activeCorridor = reroute.ActiveReroute?.CorridorLabel,
                    bypassHubs = reroute.ActiveReroute?.HubPath,
                    bypassCables = reroute.ActiveReroute?.CableIds,
                    bypassRttMs = reroute.ActiveReroute?.RoundTripLatencyMs,
                    latencyDeltaMs = reroute.ActiveReroute?.LatencyDeltaMs,
                    capacityHeadroomTbps = reroute.ActiveReroute?.CapacityHeadroomTbps
                }
        };

        return JsonSerializer.Serialize(doc, IndentedJson);
    }

    private static string BuildOtdrReportJson(SubseaCable cable, LinkBudgetResponse budget, FaultRerouteResponse? reroute)
    {
        var otdr = reroute?.Otdr ?? FaultRerouteEngine.ComputeOtdrLocalization(cable, Math.Round(cable.LengthKm * 0.35, 1), FaultType.ANCHOR_DRAG);
        var report = new
        {
            standard = "Telcordia-SR-4731-COTDR-v3",
            cableId = otdr.FaultCableId,
            cableName = otdr.FaultCableName,
            faultType = otdr.FaultType.ToString(),
            faultDistanceKm = otdr.FaultDistanceKm,
            faultCoordinates = new { lat = otdr.FaultLat, lon = otdr.FaultLon },
            pulseRoundTripMs = otdr.PulseRoundTripMs,
            fresnelReflectionDb = otdr.FresnelReflectionDb,
            estimatedLossDb = otdr.EstimatedLossDb,
            affectedRepeaterIndex = otdr.AffectedRepeaterIndex,
            seabedDepthMeters = otdr.DepthMetersEstimate,
            marineRepairDispatch = new
            {
                vessel = otdr.RepairVessel,
                homePort = otdr.RepairHomePort,
                estimatedMttrDays = otdr.EstimatedMttrDays,
                pfeDeEnergizeRequired = true
            },
            baselineLinkBudget = new
            {
                spanCount = budget.SpanCount,
                terminalGsnrDb = budget.TerminalGsnrDb,
                totalCableCapacityTbps = budget.TotalCableCapacityTbps
            }
        };

        return JsonSerializer.Serialize(report, IndentedJson);
    }

    private static string BuildGeoJsonRfc7946(SubseaCable selectedCable, FaultRerouteResponse? reroute)
    {
        var bypassCableSet = new HashSet<string>(
            reroute?.ActiveReroute?.CableIds ?? Array.Empty<string>(),
            StringComparer.OrdinalIgnoreCase);
        var faultCableId = reroute?.Otdr.FaultCableId;

        var features = new List<object>();

        foreach (var hub in SubseaCatalog.Hubs)
        {
            features.Add(new
            {
                type = "Feature",
                id = hub.Id,
                properties = new
                {
                    kind = "CLS_LANDING_HUB",
                    id = hub.Id,
                    name = hub.Name,
                    clsCode = hub.ClsCode,
                    region = hub.Region,
                    maxPowerFeedKv = hub.MaxPowerFeedKv
                },
                geometry = new
                {
                    type = "Point",
                    coordinates = new[] { hub.Lon, hub.Lat }
                }
            });
        }

        foreach (var c in SubseaCatalog.Cables)
        {
            var b = OpticalLinkBudgetEngine.ComputeForCable(c);
            var state = string.Equals(faultCableId, c.Id, StringComparison.OrdinalIgnoreCase)
                ? "SEVERED"
                : bypassCableSet.Contains(c.Id)
                    ? "BYPASS"
                    : "ACTIVE";

            features.Add(new
            {
                type = "Feature",
                id = c.Id,
                properties = new
                {
                    kind = "SUBSEA_DWDM_TRUNK",
                    id = c.Id,
                    name = c.Name,
                    corridor = c.Corridor.ToString(),
                    fromHubId = c.FromHubId,
                    toHubId = c.ToHubId,
                    lengthKm = c.LengthKm,
                    fiberPairs = c.FiberPairs,
                    repeaterCount = b.RepeaterCount,
                    nominalCapacityTbps = b.TotalCableCapacityTbps,
                    nominalGsnrDb = b.TerminalGsnrDb,
                    powerFeedVoltageKv = b.PowerFeedVoltageKv,
                    state,
                    selected = string.Equals(c.Id, selectedCable.Id, StringComparison.OrdinalIgnoreCase)
                },
                geometry = new
                {
                    type = "LineString",
                    coordinates = c.Waypoints.Select(wp => new[] { wp.Lon, wp.Lat }).ToArray()
                }
            });
        }

        if (reroute?.Otdr is not null)
        {
            var otdr = reroute.Otdr;
            features.Add(new
            {
                type = "Feature",
                id = $"FAULT-{otdr.FaultCableId}",
                properties = new
                {
                    kind = "SUBSEA_FAULT_EVENT",
                    faultCableId = otdr.FaultCableId,
                    faultType = otdr.FaultType.ToString(),
                    faultDistanceKm = otdr.FaultDistanceKm,
                    pulseRoundTripMs = otdr.PulseRoundTripMs,
                    seabedDepthMeters = otdr.DepthMetersEstimate,
                    repairVessel = otdr.RepairVessel,
                    estimatedMttrDays = otdr.EstimatedMttrDays
                },
                geometry = new
                {
                    type = "Point",
                    coordinates = new[] { otdr.FaultLon, otdr.FaultLat }
                }
            });
        }

        var collection = new
        {
            type = "FeatureCollection",
            name = "Meridian Subsea Global DWDM Optical Topology (RFC 7946)",
            features
        };

        return JsonSerializer.Serialize(collection, IndentedJson);
    }

    private static string EscapeXml(string value) => SecurityElement.Escape(value) ?? value;
}
