using System.Text.Json.Serialization;

namespace MeridianSubsea.Domain;

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum BandMode
{
    C_BAND,
    C_PLUS_L_BAND
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum CorridorId
{
    TRANS_ATLANTIC,
    EURO_MED,
    RED_SEA_BAB_EL_MANDEB,
    CAPE_OF_GOOD_HOPE,
    INDIAN_OCEAN,
    TRANS_PACIFIC,
    AMERICAS_BRIDGE
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum FaultType
{
    ANCHOR_DRAG,
    SEISMIC_TURBIDITY,
    SHUNT_FAULT,
    TRAWLER_SNAG
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum ExportFormat
{
    NETCONF_XML,
    OPENCONFIG_JSON,
    OTDR_REPORT_JSON,
    GEOJSON_RFC7946
}

public sealed record GeoWaypoint(double Lat, double Lon);

public sealed record LandingHub(
    string Id,
    string Name,
    string ClsCode,
    string Region,
    double Lat,
    double Lon,
    int MaxPowerFeedKv);

public sealed record SubseaCable(
    string Id,
    string Name,
    string FromHubId,
    string ToHubId,
    CorridorId Corridor,
    double LengthKm,
    int FiberPairs,
    double RepeaterSpacingKm,
    double AttenuationDbPerKm,
    double NoiseFigureDb,
    double DefaultLaunchPowerDbm,
    BandMode BandMode,
    double MaxDepthMeters,
    string RepairVessel,
    string RepairHomePort,
    IReadOnlyList<GeoWaypoint> Waypoints);

public sealed record LinkBudgetRequest(
    string? CableId = null,
    double CableLengthKm = 6600.0,
    double RepeaterSpacingKm = 70.0,
    double AttenuationDbPerKm = 0.16,
    double NoiseFigureDb = 4.5,
    double LaunchPowerDbm = 0.0,
    int FiberPairs = 16,
    BandMode BandMode = BandMode.C_PLUS_L_BAND,
    double SpliceMarginDb = 0.5,
    double ImplementationPenaltyDb = 1.8);

public sealed record RepeaterSpanPoint(
    int SpanIndex,
    double DistanceStartKm,
    double DistanceEndKm,
    double SpanLengthKm,
    double SpanLossDb,
    double InputPowerDbm,
    double OutputPowerDbm,
    double EdfaGainDb,
    double CumulativeAseOsnrDb,
    double CumulativeGsnrDb,
    bool GainSaturated);

public sealed record LinkBudgetResponse(
    string CableId,
    string CableName,
    double CableLengthKm,
    double EffectiveSpanLengthKm,
    int SpanCount,
    int RepeaterCount,
    double AttenuationDbPerKm,
    double NoiseFigureDb,
    double LaunchPowerDbm,
    double SpanLossDb,
    double TotalFiberLossDb,
    double TerminalAseOsnrDb,
    double TerminalNliSnrDb,
    double TerminalGsnrDb,
    double EffectiveSymbolSnrDb,
    double OsnrMarginOverQpskDb,
    string ModulationFormat,
    double SpectralEfficiencyBitsPerHz,
    int ChannelsPerFiber,
    int FiberPairs,
    BandMode BandMode,
    double CapacityPerChannelGbps,
    double CapacityPerFiberPairTbps,
    double TotalCableCapacityTbps,
    double OneWayLatencyMs,
    double RoundTripLatencyMs,
    double PowerFeedVoltageKv,
    double OptimalLaunchPowerDbm,
    string HealthStatus,
    IReadOnlyList<RepeaterSpanPoint> SawtoothProfile);

public sealed record FaultRerouteRequest(
    string FaultCableId = "CABLE-REDSEA-BAB",
    double FaultDistanceKm = 1580.0,
    FaultType FaultType = FaultType.ANCHOR_DRAG,
    string? SourceHubId = null,
    string? TargetHubId = null,
    IReadOnlyList<string>? AdditionalCutCableIds = null,
    double BaselineTrafficTbps = 120.0);

public sealed record OtdrTracePoint(
    double DistanceKm,
    double BackscatterDb,
    bool IsRepeater,
    bool IsFaultEvent);

public sealed record OtdrLocalization(
    string FaultCableId,
    string FaultCableName,
    FaultType FaultType,
    double FaultDistanceKm,
    double CableLengthKm,
    double FaultFraction,
    double FaultLat,
    double FaultLon,
    double PulseRoundTripMs,
    double FresnelReflectionDb,
    double EstimatedLossDb,
    int AffectedRepeaterIndex,
    double DepthMetersEstimate,
    string RepairVessel,
    string RepairHomePort,
    double EstimatedMttrDays,
    IReadOnlyList<OtdrTracePoint> Trace);

public sealed record CorridorPathOption(
    string OptionId,
    string CorridorLabel,
    CorridorId PrimaryCorridor,
    IReadOnlyList<string> HubPath,
    IReadOnlyList<string> CableIds,
    double TotalDistanceKm,
    double RoundTripLatencyMs,
    double LatencyDeltaMs,
    double LatencyDeltaPct,
    double BottleneckCapacityTbps,
    double CapacityHeadroomTbps,
    double CapacityHeadroomPct,
    double PostFailoverUtilizationPct,
    double WorstSegmentGsnrDb,
    bool IsActiveReroute);

public sealed record FaultRerouteResponse(
    string SourceHubId,
    string TargetHubId,
    double BaselineTrafficTbps,
    CorridorPathOption PrimaryBaseline,
    CorridorPathOption? ActiveReroute,
    IReadOnlyList<CorridorPathOption> CandidateCorridors,
    OtdrLocalization Otdr,
    bool ConnectivityRestored,
    string RerouteStatus);

public sealed record CableSummary(
    SubseaCable Cable,
    double NominalCapacityTbps,
    double NominalGsnrDb,
    double NominalRttMs,
    int RepeaterCount);

public sealed record CablesCatalogResponse(
    IReadOnlyList<LandingHub> Hubs,
    IReadOnlyList<CableSummary> Cables,
    double TotalGlobalCapacityTbps,
    double TotalSubseaLengthKm);

public sealed record ExportNetconfRequest(
    string CableId = "CABLE-REDSEA-BAB",
    ExportFormat Format = ExportFormat.NETCONF_XML,
    string? FaultCableId = null,
    double? FaultDistanceKm = null,
    FaultType FaultType = FaultType.ANCHOR_DRAG,
    string? SourceHubId = null,
    string? TargetHubId = null,
    double? RepeaterSpacingKm = null,
    double? AttenuationDbPerKm = null,
    double? NoiseFigureDb = null,
    double? LaunchPowerDbm = null,
    int? FiberPairs = null,
    BandMode? BandMode = null);

public sealed record ExportNetconfResponse(
    ExportFormat Format,
    string MimeType,
    string Filename,
    string Payload,
    int RepeaterCount,
    string ActiveCorridor,
    string GeneratedTimestampUtc);

public sealed record PfeProfileRequest(
    string? CableId = null,
    double CableLengthKm = 4680.0,
    double RepeaterSpacingKm = 70.0,
    double TrunkCurrentAmp = 0.95,
    double ConductorOhmPerKm = 0.92,
    double RepeaterVoltageDropV = 38.0,
    double? ShuntFaultDistanceKm = null,
    double ShuntResistanceOhm = 0.0,
    double? ShoreAMaxKv = null,
    double? ShoreBMaxKv = null);

public sealed record PfeProfilePoint(
    double DistanceKm,
    double VoltageKv,
    bool IsShuntPoint);

public sealed record PfeProfileResponse(
    string CableId,
    double CableLengthKm,
    int RepeaterCount,
    double TrunkCurrentAmp,
    double ConductorOhmPerKm,
    double RepeaterVoltageDropV,
    double TotalCableResistanceOhm,
    double TotalSystemVoltageKv,
    double ShoreAVoltageKv,
    double ShoreBVoltageKv,
    double VirtualEarthDistanceKm,
    bool ShuntActive,
    double? ShuntFaultDistanceKm,
    double ShoreAMaxKv,
    double ShoreBMaxKv,
    double ShoreAUtilizationPct,
    double ShoreBUtilizationPct,
    bool OvervoltageTrip,
    double TotalPowerKw,
    IReadOnlyList<PfeProfilePoint> Profile);
