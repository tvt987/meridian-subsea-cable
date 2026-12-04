export type BandMode = "C_BAND" | "C_PLUS_L_BAND";

export type CorridorId =
  | "TRANS_ATLANTIC"
  | "EURO_MED"
  | "RED_SEA_BAB_EL_MANDEB"
  | "CAPE_OF_GOOD_HOPE"
  | "INDIAN_OCEAN"
  | "TRANS_PACIFIC"
  | "AMERICAS_BRIDGE";

export type FaultType =
  | "ANCHOR_DRAG"
  | "SEISMIC_TURBIDITY"
  | "SHUNT_FAULT"
  | "TRAWLER_SNAG";

export type ExportFormat =
  | "NETCONF_XML"
  | "OPENCONFIG_JSON"
  | "OTDR_REPORT_JSON";

export type CameraPreset = "GLOBAL" | "RED_SEA" | "PACIFIC";

export type Locale = "en" | "vi";

export interface GeoWaypoint {
  readonly lat: number;
  readonly lon: number;
}

export interface LandingHub {
  readonly id: string;
  readonly name: string;
  readonly clsCode: string;
  readonly region: string;
  readonly lat: number;
  readonly lon: number;
  readonly maxPowerFeedKv: number;
}

export interface SubseaCable {
  readonly id: string;
  readonly name: string;
  readonly fromHubId: string;
  readonly toHubId: string;
  readonly corridor: CorridorId;
  readonly lengthKm: number;
  readonly fiberPairs: number;
  readonly repeaterSpacingKm: number;
  readonly attenuationDbPerKm: number;
  readonly noiseFigureDb: number;
  readonly defaultLaunchPowerDbm: number;
  readonly bandMode: BandMode;
  readonly maxDepthMeters: number;
  readonly repairVessel: string;
  readonly repairHomePort: string;
  readonly waypoints: readonly GeoWaypoint[];
}

export interface LinkBudgetRequest {
  cableId?: string | null;
  cableLengthKm: number;
  repeaterSpacingKm: number;
  attenuationDbPerKm: number;
  noiseFigureDb: number;
  launchPowerDbm: number;
  fiberPairs: number;
  bandMode: BandMode;
  spliceMarginDb?: number;
  implementationPenaltyDb?: number;
}

export interface RepeaterSpanPoint {
  readonly spanIndex: number;
  readonly distanceStartKm: number;
  readonly distanceEndKm: number;
  readonly spanLengthKm: number;
  readonly spanLossDb: number;
  readonly inputPowerDbm: number;
  readonly outputPowerDbm: number;
  readonly edfaGainDb: number;
  readonly cumulativeAseOsnrDb: number;
  readonly cumulativeGsnrDb: number;
  readonly gainSaturated: boolean;
}

export interface LinkBudgetResponse {
  readonly cableId: string;
  readonly cableName: string;
  readonly cableLengthKm: number;
  readonly effectiveSpanLengthKm: number;
  readonly spanCount: number;
  readonly repeaterCount: number;
  readonly attenuationDbPerKm: number;
  readonly noiseFigureDb: number;
  readonly launchPowerDbm: number;
  readonly spanLossDb: number;
  readonly totalFiberLossDb: number;
  readonly terminalAseOsnrDb: number;
  readonly terminalNliSnrDb: number;
  readonly terminalGsnrDb: number;
  readonly effectiveSymbolSnrDb: number;
  readonly osnrMarginOverQpskDb: number;
  readonly modulationFormat: string;
  readonly spectralEfficiencyBitsPerHz: number;
  readonly channelsPerFiber: number;
  readonly fiberPairs: number;
  readonly bandMode: BandMode;
  readonly capacityPerChannelGbps: number;
  readonly capacityPerFiberPairTbps: number;
  readonly totalCableCapacityTbps: number;
  readonly oneWayLatencyMs: number;
  readonly roundTripLatencyMs: number;
  readonly powerFeedVoltageKv: number;
  readonly optimalLaunchPowerDbm: number;
  readonly healthStatus: "OPTIMAL" | "MARGINAL" | "CRITICAL";
  readonly sawtoothProfile: readonly RepeaterSpanPoint[];
}

export interface FaultRerouteRequest {
  faultCableId: string;
  faultDistanceKm: number;
  faultType: FaultType;
  sourceHubId?: string | null;
  targetHubId?: string | null;
  additionalCutCableIds?: readonly string[] | null;
  baselineTrafficTbps?: number;
}

export interface OtdrTracePoint {
  readonly distanceKm: number;
  readonly backscatterDb: number;
  readonly isRepeater: boolean;
  readonly isFaultEvent: boolean;
}

export interface OtdrLocalization {
  readonly faultCableId: string;
  readonly faultCableName: string;
  readonly faultType: FaultType;
  readonly faultDistanceKm: number;
  readonly cableLengthKm: number;
  readonly faultFraction: number;
  readonly faultLat: number;
  readonly faultLon: number;
  readonly pulseRoundTripMs: number;
  readonly fresnelReflectionDb: number;
  readonly estimatedLossDb: number;
  readonly affectedRepeaterIndex: number;
  readonly depthMetersEstimate: number;
  readonly repairVessel: string;
  readonly repairHomePort: string;
  readonly estimatedMttrDays: number;
  readonly trace: readonly OtdrTracePoint[];
}

export interface CorridorPathOption {
  readonly optionId: string;
  readonly corridorLabel: string;
  readonly primaryCorridor: CorridorId;
  readonly hubPath: readonly string[];
  readonly cableIds: readonly string[];
  readonly totalDistanceKm: number;
  readonly roundTripLatencyMs: number;
  readonly latencyDeltaMs: number;
  readonly latencyDeltaPct: number;
  readonly bottleneckCapacityTbps: number;
  readonly capacityHeadroomTbps: number;
  readonly capacityHeadroomPct: number;
  readonly postFailoverUtilizationPct: number;
  readonly worstSegmentGsnrDb: number;
  readonly isActiveReroute: boolean;
}

export interface FaultRerouteResponse {
  readonly sourceHubId: string;
  readonly targetHubId: string;
  readonly baselineTrafficTbps: number;
  readonly primaryBaseline: CorridorPathOption;
  readonly activeReroute: CorridorPathOption | null;
  readonly candidateCorridors: readonly CorridorPathOption[];
  readonly otdr: OtdrLocalization;
  readonly connectivityRestored: boolean;
  readonly rerouteStatus: "RESTORED_FULL_CAPACITY" | "RESTORED_CONGESTED" | "ISOLATED_NO_BYPASS";
}

export interface CableSummary {
  readonly cable: SubseaCable;
  readonly nominalCapacityTbps: number;
  readonly nominalGsnrDb: number;
  readonly nominalRttMs: number;
  readonly repeaterCount: number;
}

export interface CablesCatalogResponse {
  readonly hubs: readonly LandingHub[];
  readonly cables: readonly CableSummary[];
  readonly totalGlobalCapacityTbps: number;
  readonly totalSubseaLengthKm: number;
}

export interface ExportNetconfRequest {
  cableId: string;
  format: ExportFormat;
  faultCableId?: string | null;
  faultDistanceKm?: number | null;
  faultType?: FaultType;
  sourceHubId?: string | null;
  targetHubId?: string | null;
  repeaterSpacingKm?: number | null;
  attenuationDbPerKm?: number | null;
  noiseFigureDb?: number | null;
  launchPowerDbm?: number | null;
  fiberPairs?: number | null;
  bandMode?: BandMode | null;
}

export interface ExportNetconfResponse {
  readonly format: ExportFormat;
  readonly mimeType: string;
  readonly filename: string;
  readonly payload: string;
  readonly repeaterCount: number;
  readonly activeCorridor: string;
  readonly generatedTimestampUtc: string;
}
