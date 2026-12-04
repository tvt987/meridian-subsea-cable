import { SUBSEA_CABLES, getCableById, getHubById } from "./catalog";
import {
  FIBER_REFRACTIVE_INDEX,
  SPEED_OF_LIGHT_KM_PER_SEC,
  computeBudgetForCable,
  roundAwayFromZero,
} from "./opticalBudget";
import type {
  CorridorId,
  CorridorPathOption,
  FaultRerouteRequest,
  FaultRerouteResponse,
  FaultType,
  GeoWaypoint,
  LinkBudgetResponse,
  OtdrLocalization,
  OtdrTracePoint,
  SubseaCable,
} from "./types";

interface RawPath {
  hubPath: string[];
  cables: SubseaCable[];
  totalDistanceKm: number;
  totalRttMs: number;
  bottleneckCapacityTbps: number;
  worstGsnrDb: number;
}

function normalizeDeltaLon(fromLon: number, toLon: number): number {
  let delta = toLon - fromLon;
  if (delta > 180.0) delta -= 360.0;
  else if (delta < -180.0) delta += 360.0;
  return delta;
}

function wrapLongitude(lon: number): number {
  let out = lon;
  while (out > 180.0) out -= 360.0;
  while (out < -180.0) out += 360.0;
  return out;
}

export function interpolateGeoPosition(
  waypoints: readonly GeoWaypoint[],
  fraction: number,
): { lat: number; lon: number } {
  if (waypoints.length === 0) return { lat: 0, lon: 0 };
  if (waypoints.length === 1 || fraction <= 0) {
    return { lat: waypoints[0].lat, lon: waypoints[0].lon };
  }
  if (fraction >= 1) {
    const last = waypoints[waypoints.length - 1];
    return { lat: last.lat, lon: last.lon };
  }

  const segmentLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const dLat = waypoints[i + 1].lat - waypoints[i].lat;
    const dLon = normalizeDeltaLon(waypoints[i].lon, waypoints[i + 1].lon);
    const seg = Math.sqrt(dLat * dLat + dLon * dLon);
    segmentLengths.push(seg);
    total += seg;
  }

  if (total <= 1e-9) return { lat: waypoints[0].lat, lon: waypoints[0].lon };

  const target = fraction * total;
  let acc = 0;
  for (let i = 0; i < segmentLengths.length; i++) {
    const nextAcc = acc + segmentLengths[i];
    if (target <= nextAcc || i === segmentLengths.length - 1) {
      const localT = segmentLengths[i] > 1e-9 ? (target - acc) / segmentLengths[i] : 0;
      const lat = waypoints[i].lat + (waypoints[i + 1].lat - waypoints[i].lat) * localT;
      const dLon = normalizeDeltaLon(waypoints[i].lon, waypoints[i + 1].lon);
      const lon = wrapLongitude(waypoints[i].lon + dLon * localT);
      return { lat, lon };
    }
    acc = nextAcc;
  }

  const last = waypoints[waypoints.length - 1];
  return { lat: last.lat, lon: last.lon };
}

export function computeOtdrLocalization(
  cable: SubseaCable,
  faultDistanceKm: number,
  faultType: FaultType,
): OtdrLocalization {
  const clampedKm = Math.max(0, Math.min(cable.lengthKm, faultDistanceKm));
  const fraction = cable.lengthKm > 0 ? clampedKm / cable.lengthKm : 0;
  const { lat: faultLat, lon: faultLon } = interpolateGeoPosition(cable.waypoints, fraction);

  const pulseRoundTripMs =
    ((2.0 * clampedKm * FIBER_REFRACTIVE_INDEX) / SPEED_OF_LIGHT_KM_PER_SEC) * 1000.0;
  const affectedRepeaterIndex = Math.max(1, Math.ceil(clampedKm / cable.repeaterSpacingKm));

  const params: Record<FaultType, [number, number, number, number]> = {
    ANCHOR_DRAG: [-14.2, 42.0, 0.22, 11.5],
    TRAWLER_SNAG: [-16.8, 38.5, 0.34, 13.0],
    SEISMIC_TURBIDITY: [-22.5, 45.0, 0.88, 21.0],
    SHUNT_FAULT: [-28.0, 14.5, 0.62, 16.5],
  };
  const [fresnelDb, lossDb, depthScale, mttrBaseDays] = params[faultType];

  const clampedFrac = Math.max(0.04, Math.min(0.96, fraction));
  const midOceanFactor = Math.sin(Math.PI * clampedFrac);
  const depthEstimateM = Math.max(85.0, cable.maxDepthMeters * midOceanFactor * depthScale + 120.0);
  const mttrDays = mttrBaseDays + depthEstimateM / 1200.0;

  const tracePoints = 72;
  const trace: OtdrTracePoint[] = [];
  const stepKm = cable.lengthKm / tracePoints;
  const noiseFloorDb = -62.0;
  const cotdrSlopeDbPerKm =
    Math.min(0.0042, 20.0 / Math.max(cable.lengthKm, 500.0)) * (cable.attenuationDbPerKm / 0.16);

  for (let i = 0; i <= tracePoints; i++) {
    const d = Math.min(cable.lengthKm, i * stepKm);
    const isNearFault = Math.abs(d - clampedKm) <= stepKm * 0.55;
    const distToRepeater = d % cable.repeaterSpacingKm;
    const isRepeater =
      d > 10.0 &&
      (distToRepeater < stepKm * 0.45 || cable.repeaterSpacingKm - distToRepeater < stepKm * 0.45);
    const baseDecay = -6.0 - cotdrSlopeDbPerKm * d;

    let levelDb: number;
    if (isNearFault) {
      const spikeHeight = faultType === "SHUNT_FAULT" ? 4.2 : 13.0 + (fresnelDb + 24.0) * 0.45;
      levelDb = Math.min(-1.2, baseDecay + spikeHeight);
    } else if (d < clampedKm) {
      const repeaterDip = isRepeater ? -0.85 : 0.0;
      const deterministicRipple = Math.sin(d * 0.017) * 0.25;
      levelDb = Math.max(noiseFloorDb + 4.0, baseDecay + repeaterDip + deterministicRipple);
    } else if (faultType === "SHUNT_FAULT") {
      const postShunt = baseDecay - 14.5;
      levelDb = Math.max(noiseFloorDb + 4.0, postShunt + Math.cos(d * 0.023) * 0.35);
    } else {
      levelDb = noiseFloorDb + Math.sin(d * 0.041) * 0.9;
    }

    trace.push({
      distanceKm: roundAwayFromZero(d, 1),
      backscatterDb: roundAwayFromZero(levelDb, 2),
      isRepeater: isRepeater && d < clampedKm,
      isFaultEvent: isNearFault,
    });
  }

  return {
    faultCableId: cable.id,
    faultCableName: cable.name,
    faultType,
    faultDistanceKm: roundAwayFromZero(clampedKm, 1),
    cableLengthKm: roundAwayFromZero(cable.lengthKm, 1),
    faultFraction: roundAwayFromZero(fraction, 4),
    faultLat: roundAwayFromZero(faultLat, 3),
    faultLon: roundAwayFromZero(faultLon, 3),
    pulseRoundTripMs: roundAwayFromZero(pulseRoundTripMs, 4),
    fresnelReflectionDb: roundAwayFromZero(fresnelDb, 2),
    estimatedLossDb: roundAwayFromZero(lossDb, 2),
    affectedRepeaterIndex,
    depthMetersEstimate: roundAwayFromZero(depthEstimateM, 1),
    repairVessel: cable.repairVessel,
    repairHomePort: cable.repairHomePort,
    estimatedMttrDays: roundAwayFromZero(mttrDays, 1),
    trace,
  };
}

function classifyCorridor(cables: readonly SubseaCable[], fallback: CorridorId): CorridorId {
  if (cables.some((c) => c.corridor === "CAPE_OF_GOOD_HOPE")) return "CAPE_OF_GOOD_HOPE";
  if (cables.some((c) => c.corridor === "TRANS_PACIFIC")) return "TRANS_PACIFIC";
  if (cables.some((c) => c.corridor === "RED_SEA_BAB_EL_MANDEB")) return "RED_SEA_BAB_EL_MANDEB";
  if (cables.some((c) => c.corridor === "TRANS_ATLANTIC")) return "TRANS_ATLANTIC";
  return fallback;
}

function formatCorridorLabel(corridor: CorridorId): string {
  switch (corridor) {
    case "TRANS_ATLANTIC":
      return "Trans-Atlantic Corridor";
    case "EURO_MED":
      return "Euro-Mediterranean Trunk";
    case "RED_SEA_BAB_EL_MANDEB":
      return "Red Sea / Bab el-Mandeb Corridor";
    case "CAPE_OF_GOOD_HOPE":
      return "Cape of Good Hope Diversity Bypass";
    case "INDIAN_OCEAN":
      return "Indian Ocean / Malacca Trunk";
    case "TRANS_PACIFIC":
      return "Trans-Pacific Corridor";
    case "AMERICAS_BRIDGE":
      return "Americas Bi-Coastal Bridge";
  }
}

function findRankedPaths(
  sourceHubId: string,
  targetHubId: string,
  excludedCables: ReadonlySet<string>,
  budgets: ReadonlyMap<string, LinkBudgetResponse>,
  maxPaths: number,
): RawPath[] {
  const results: RawPath[] = [];
  const visitedHubs = new Set<string>([sourceHubId]);
  const currentHubs: string[] = [sourceHubId];
  const currentCables: SubseaCable[] = [];

  function dfs(
    currentHub: string,
    distAcc: number,
    rttAcc: number,
    minCap: number,
    minGsnr: number,
  ): void {
    if (currentCables.length > 6) return;

    if (currentHub === targetHubId) {
      results.push({
        hubPath: [...currentHubs],
        cables: [...currentCables],
        totalDistanceKm: distAcc,
        totalRttMs: rttAcc,
        bottleneckCapacityTbps: minCap,
        worstGsnrDb: minGsnr,
      });
      return;
    }

    for (const cable of SUBSEA_CABLES) {
      if (excludedCables.has(cable.id)) continue;

      let nextHub: string | null = null;
      if (cable.fromHubId === currentHub) nextHub = cable.toHubId;
      else if (cable.toHubId === currentHub) nextHub = cable.fromHubId;

      if (!nextHub || visitedHubs.has(nextHub)) continue;

      const b = budgets.get(cable.id)!;
      visitedHubs.add(nextHub);
      currentHubs.push(nextHub);
      currentCables.push(cable);

      dfs(
        nextHub,
        distAcc + cable.lengthKm,
        rttAcc + b.roundTripLatencyMs,
        Math.min(minCap, b.totalCableCapacityTbps),
        Math.min(minGsnr, b.terminalGsnrDb),
      );

      currentCables.pop();
      currentHubs.pop();
      visitedHubs.delete(nextHub);
    }
  }

  dfs(sourceHubId, 0, 0, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY);

  return results
    .sort((a, b) => a.totalRttMs - b.totalRttMs || a.totalDistanceKm - b.totalDistanceKm)
    .slice(0, maxPaths);
}

function toCorridorOption(
  optionId: string,
  path: RawPath,
  baselineRttMs: number,
  baselineTrafficTbps: number,
  isActiveReroute: boolean,
): CorridorPathOption {
  const dominantCable = [...path.cables].sort((a, b) => b.lengthKm - a.lengthKm)[0];
  const primaryCorridor = classifyCorridor(path.cables, dominantCable.corridor);
  const corridorLabel = formatCorridorLabel(primaryCorridor);

  const latencyDeltaMs = path.totalRttMs - baselineRttMs;
  const latencyDeltaPct = baselineRttMs > 0 ? (latencyDeltaMs / baselineRttMs) * 100.0 : 0.0;
  const headroomTbps = path.bottleneckCapacityTbps - baselineTrafficTbps;
  const headroomPct =
    path.bottleneckCapacityTbps > 0 ? (headroomTbps / path.bottleneckCapacityTbps) * 100.0 : 0.0;
  const utilizationPct =
    path.bottleneckCapacityTbps > 0
      ? (baselineTrafficTbps / path.bottleneckCapacityTbps) * 100.0
      : 100.0;

  return {
    optionId,
    corridorLabel,
    primaryCorridor,
    hubPath: path.hubPath,
    cableIds: path.cables.map((c) => c.id),
    totalDistanceKm: roundAwayFromZero(path.totalDistanceKm, 1),
    roundTripLatencyMs: roundAwayFromZero(path.totalRttMs, 2),
    latencyDeltaMs: roundAwayFromZero(latencyDeltaMs, 2),
    latencyDeltaPct: roundAwayFromZero(latencyDeltaPct, 1),
    bottleneckCapacityTbps: roundAwayFromZero(path.bottleneckCapacityTbps, 2),
    capacityHeadroomTbps: roundAwayFromZero(headroomTbps, 2),
    capacityHeadroomPct: roundAwayFromZero(headroomPct, 1),
    postFailoverUtilizationPct: roundAwayFromZero(utilizationPct, 1),
    worstSegmentGsnrDb: roundAwayFromZero(path.worstGsnrDb, 2),
    isActiveReroute,
  };
}

export function analyzeFaultReroute(request: FaultRerouteRequest): FaultRerouteResponse {
  const faultCable = getCableById(request.faultCableId);
  if (!faultCable) {
    throw new Error(`Unknown subsea cable '${request.faultCableId}'.`);
  }

  if (request.faultDistanceKm < 0 || request.faultDistanceKm > faultCable.lengthKm) {
    throw new RangeError(
      `FaultDistanceKm must be between 0 and ${faultCable.lengthKm} km for cable ${faultCable.id}.`,
    );
  }

  const baselineTrafficTbps = request.baselineTrafficTbps ?? 120.0;
  if (baselineTrafficTbps <= 0 || baselineTrafficTbps > 2000) {
    throw new RangeError("BaselineTrafficTbps must be between 0.1 and 2000 Tbps.");
  }

  const sourceHubId = (request.sourceHubId?.trim() || faultCable.fromHubId).toUpperCase();
  const targetHubId = (request.targetHubId?.trim() || faultCable.toHubId).toUpperCase();

  if (!getHubById(sourceHubId)) {
    throw new Error(`Unknown source hub '${sourceHubId}'.`);
  }
  if (!getHubById(targetHubId)) {
    throw new Error(`Unknown target hub '${targetHubId}'.`);
  }
  if (sourceHubId === targetHubId) {
    throw new Error("SourceHubId and TargetHubId must be distinct hubs.");
  }

  const cutSet = new Set<string>([faultCable.id]);
  if (request.additionalCutCableIds) {
    for (const extra of request.additionalCutCableIds) {
      if (extra && extra.trim().length > 0) {
        const found = getCableById(extra);
        if (!found) {
          throw new Error(`Unknown additional cut cable '${extra}'.`);
        }
        cutSet.add(found.id);
      }
    }
  }

  const budgets = new Map<string, LinkBudgetResponse>();
  for (const cable of SUBSEA_CABLES) {
    budgets.set(cable.id, computeBudgetForCable(cable));
  }

  const baselinePaths = findRankedPaths(sourceHubId, targetHubId, new Set(), budgets, 1);
  const primaryRaw = baselinePaths[0];
  const primaryBaseline = toCorridorOption(
    "PRIMARY-BASELINE",
    primaryRaw,
    primaryRaw.totalRttMs,
    baselineTrafficTbps,
    false,
  );

  const rerouteRaw = findRankedPaths(sourceHubId, targetHubId, cutSet, budgets, 3);
  const candidateCorridors = rerouteRaw.map((p, idx) =>
    toCorridorOption(
      idx === 0 ? "REROUTE-PRIMARY" : `REROUTE-ALT-${idx}`,
      p,
      primaryBaseline.roundTripLatencyMs,
      baselineTrafficTbps,
      idx === 0,
    ),
  );

  const activeReroute = candidateCorridors.length > 0 ? candidateCorridors[0] : null;
  const otdr = computeOtdrLocalization(faultCable, request.faultDistanceKm, request.faultType);
  const connectivityRestored = activeReroute !== null;
  const rerouteStatus = !connectivityRestored
    ? "ISOLATED_NO_BYPASS"
    : activeReroute.capacityHeadroomTbps >= 0
      ? "RESTORED_FULL_CAPACITY"
      : "RESTORED_CONGESTED";

  return {
    sourceHubId,
    targetHubId,
    baselineTrafficTbps: roundAwayFromZero(baselineTrafficTbps, 2),
    primaryBaseline,
    activeReroute,
    candidateCorridors,
    otdr,
    connectivityRestored,
    rerouteStatus,
  };
}
