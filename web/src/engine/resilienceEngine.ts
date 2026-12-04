import { getCableById } from "./catalog";
import { analyzeFaultReroute } from "./faultReroute";
import { computeBudgetForCable, roundAwayFromZero } from "./opticalBudget";
import type {
  FaultRerouteRequest,
  FaultRerouteResponse,
  OutageScenarioComparison,
  ShipDispatchEta,
} from "./types";

const REPAIR_PORT_COORDS: Readonly<Record<string, readonly [number, number]>> = {
  "Portland, UK": [50.56, -2.44],
  "Baltimore, US": [39.26, -76.58],
  "Brest, FR": [48.38, -4.49],
  "La Seyne, FR": [43.10, 5.88],
  "Djibouti / Salalah": [11.59, 43.15],
  "Cape Town, ZA": [-33.91, 18.43],
  "Singapore, SG": [1.26, 103.82],
  "Yokohama, JP": [35.44, 139.65],
  "Subic / Yokohama": [14.82, 120.28],
  "Honolulu, US": [21.31, -157.87],
  "Jacksonville, US": [30.33, -81.65],
};

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat * 0.5) * Math.sin(dLat * 0.5) +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon * 0.5) * Math.sin(dLon * 0.5);
  return 2 * 6371.0 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function computeCableShipDispatchEta(reroute: FaultRerouteResponse): ShipDispatchEta {
  const otdr = reroute.otdr;
  const port = REPAIR_PORT_COORDS[otdr.repairHomePort] ?? [11.59, 43.15];
  // Maritime sea-lane detour multiplier (1.18x great-circle)
  const distKm = haversineKm(port[0], port[1], otdr.faultLat, otdr.faultLon) * 1.18;
  const transitDistanceNm = Math.max(45, distKm / 1.852);
  const transitSpeedKnots = 13.5;
  const mobilizationHours = 24.0;
  const transitHours = transitDistanceNm / transitSpeedKnots;
  // Deep-water ROV grapnel, deck recovery, fusion splice & bight lowering scales with depth
  const rovGrapnelSpliceHours = 42.0 + (otdr.depthMetersEstimate / 1000.0) * 18.5;
  const totalEtaDays = (mobilizationHours + transitHours + rovGrapnelSpliceHours) / 24.0;

  return {
    vessel: otdr.repairVessel,
    homePort: otdr.repairHomePort,
    transitDistanceNm: roundAwayFromZero(transitDistanceNm, 0),
    transitSpeedKnots,
    mobilizationHours,
    transitHours: roundAwayFromZero(transitHours, 1),
    rovGrapnelSpliceHours: roundAwayFromZero(rovGrapnelSpliceHours, 1),
    totalEtaDays: roundAwayFromZero(totalEtaDays, 1),
  };
}

/**
 * Evaluates 3 live submarine outage resilience scenarios side-by-side:
 * 1) Nominal Baseline (MRS -> BOM / active pair)
 * 2) Active Single Cut (or current user-injected fault)
 * 3) Compound Dual Chokepoint Cut (Red Sea + Cape of Good Hope)
 */
export function buildThreeScenarioResilienceComparator(
  activeRequest: FaultRerouteRequest,
  activeReroute: FaultRerouteResponse,
): readonly OutageScenarioComparison[] {
  const traffic = activeRequest.baselineTrafficTbps ?? 120;
  const primaryCable = getCableById(activeRequest.faultCableId);
  const primaryBudget = primaryCable ? computeBudgetForCable(primaryCable) : null;

  const nominal: OutageScenarioComparison = {
    id: "NOMINAL",
    labelEn: "Nominal Baseline",
    labelVi: "Vận Hành Chuẩn",
    status: "NOMINAL",
    activePathLabel: activeReroute.primaryBaseline.hubPath.join(" -> "),
    rttMs: activeReroute.primaryBaseline.roundTripLatencyMs,
    rttDeltaMs: 0,
    survivingHeadroomTbps: activeReroute.primaryBaseline.capacityHeadroomTbps,
    worstGsnrDb: activeReroute.primaryBaseline.worstSegmentGsnrDb,
    modulationFormat: primaryBudget?.modulationFormat ?? "PCS-64QAM",
    estimatedMttrDays: 0,
    slaExposureUsdMillion: 0,
  };

  const activeBypass = activeReroute.activeReroute;
  const activeMod =
    (activeBypass?.worstSegmentGsnrDb ?? 0) >= 19.5
      ? "PCS-64QAM"
      : (activeBypass?.worstSegmentGsnrDb ?? 0) >= 15.0
        ? "PCS-16QAM"
        : (activeBypass?.worstSegmentGsnrDb ?? 0) >= 11.5
          ? "8QAM"
          : "QPSK";
  const activeSlaUsd =
    !activeBypass
      ? roundAwayFromZero(traffic * 0.12 * activeReroute.otdr.estimatedMttrDays, 2)
      : roundAwayFromZero(
          (activeBypass.latencyDeltaMs * 0.0085 + Math.max(0, -activeBypass.capacityHeadroomTbps) * 0.04) *
            activeReroute.otdr.estimatedMttrDays,
          2,
        );

  const singleCut: OutageScenarioComparison = {
    id: "ACTIVE_FAULT",
    labelEn: `Active Cut (${activeReroute.otdr.faultCableId.replace("CABLE-", "")})`,
    labelVi: `Đứt Hiện Tại (${activeReroute.otdr.faultCableId.replace("CABLE-", "")})`,
    status: activeReroute.rerouteStatus,
    activePathLabel: activeBypass ? activeBypass.hubPath.join(" -> ") : "ISOLATED",
    rttMs: activeBypass?.roundTripLatencyMs ?? 0,
    rttDeltaMs: activeBypass?.latencyDeltaMs ?? 0,
    survivingHeadroomTbps: activeBypass?.capacityHeadroomTbps ?? -traffic,
    worstGsnrDb: activeBypass?.worstSegmentGsnrDb ?? 0,
    modulationFormat: activeBypass ? activeMod : "OFFLINE",
    estimatedMttrDays: activeReroute.otdr.estimatedMttrDays,
    slaExposureUsdMillion: activeSlaUsd,
  };

  const dualReroute = analyzeFaultReroute({
    faultCableId: "CABLE-REDSEA-BAB",
    faultDistanceKm: 1620,
    faultType: "ANCHOR_DRAG",
    sourceHubId: "MRS",
    targetHubId: "SGP",
    additionalCutCableIds: ["CABLE-CAPE-BYPASS"],
    baselineTrafficTbps: traffic,
  });
  const dualBypass = dualReroute.activeReroute;
  const dualMod =
    (dualBypass?.worstSegmentGsnrDb ?? 0) >= 19.5
      ? "PCS-64QAM"
      : (dualBypass?.worstSegmentGsnrDb ?? 0) >= 15.0
        ? "PCS-16QAM"
        : (dualBypass?.worstSegmentGsnrDb ?? 0) >= 11.5
          ? "8QAM"
          : "QPSK";
  const dualMttr = roundAwayFromZero(dualReroute.otdr.estimatedMttrDays + 6.4, 1);
  const dualSlaUsd = dualBypass
    ? roundAwayFromZero(
        (dualBypass.latencyDeltaMs * 0.011 + Math.max(0, -dualBypass.capacityHeadroomTbps) * 0.05) *
          dualMttr,
        2,
      )
    : roundAwayFromZero(traffic * 0.14 * dualMttr, 2);

  const dualCut: OutageScenarioComparison = {
    id: "DUAL_REDSEA_CAPE",
    labelEn: "Dual Red Sea + Cape Cut",
    labelVi: "Đứt Kép Biển Đỏ + Mũi HV",
    status: dualReroute.rerouteStatus,
    activePathLabel: dualBypass ? dualBypass.hubPath.join(" -> ") : "ISOLATED",
    rttMs: dualBypass?.roundTripLatencyMs ?? 0,
    rttDeltaMs: dualBypass?.latencyDeltaMs ?? 0,
    survivingHeadroomTbps: dualBypass?.capacityHeadroomTbps ?? -traffic,
    worstGsnrDb: dualBypass?.worstSegmentGsnrDb ?? 0,
    modulationFormat: dualBypass ? dualMod : "OFFLINE",
    estimatedMttrDays: dualMttr,
    slaExposureUsdMillion: dualSlaUsd,
  };

  return [nominal, singleCut, dualCut];
}
