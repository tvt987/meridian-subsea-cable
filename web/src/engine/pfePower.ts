import { getCableById, getHubById } from "./catalog";
import { roundAwayFromZero } from "./opticalBudget";
import type { PfeProfilePoint, PfeProfileRequest, PfeProfileResponse } from "./types";

export const DEFAULT_TRUNK_CURRENT_AMP = 0.95;
export const DEFAULT_CONDUCTOR_OHM_PER_KM = 0.92;
export const DEFAULT_REPEATER_VOLTAGE_DROP_V = 38.0;
export const DEFAULT_SHORE_MAX_KV = 15.0;

export function validatePfeRequest(req: PfeProfileRequest): void {
  if (req.cableLengthKm < 100 || req.cableLengthKm > 30000) {
    throw new RangeError("CableLengthKm must be between 100 and 30000 km.");
  }
  if (req.repeaterSpacingKm < 30 || req.repeaterSpacingKm > 140) {
    throw new RangeError("RepeaterSpacingKm must be between 30 and 140 km.");
  }
  const current = req.trunkCurrentAmp ?? DEFAULT_TRUNK_CURRENT_AMP;
  if (current < 0.4 || current > 2.2) {
    throw new RangeError("TrunkCurrentAmp must be between 0.4 and 2.2 A.");
  }
  const ohmPerKm = req.conductorOhmPerKm ?? DEFAULT_CONDUCTOR_OHM_PER_KM;
  if (ohmPerKm < 0.4 || ohmPerKm > 2.0) {
    throw new RangeError("ConductorOhmPerKm must be between 0.4 and 2.0 Ohm/km.");
  }
  const repV = req.repeaterVoltageDropV ?? DEFAULT_REPEATER_VOLTAGE_DROP_V;
  if (repV < 15 || repV > 80) {
    throw new RangeError("RepeaterVoltageDropV must be between 15 and 80 V.");
  }
  if (
    req.shuntFaultDistanceKm !== undefined &&
    req.shuntFaultDistanceKm !== null &&
    (req.shuntFaultDistanceKm < 0 || req.shuntFaultDistanceKm > req.cableLengthKm)
  ) {
    throw new RangeError("ShuntFaultDistanceKm must lie within [0, CableLengthKm].");
  }
  const rShunt = req.shuntResistanceOhm ?? 0;
  if (rShunt < 0 || rShunt > 1000) {
    throw new RangeError("ShuntResistanceOhm must be between 0 and 1000 Ohm.");
  }
}

/**
 * Computes Double-Ended DC Power Feed Equipment (PFE +/-15 kV) voltage symmetry
 * and asymmetric seawater shunt-fault redistribution.
 *
 * Nominal (symmetric double-ended):
 *   V_total = I_line * (R_ohm_km * L) + N_rep * V_rep
 *   V_shoreA = +0.5 * V_total, V_shoreB = -0.5 * V_total
 *
 * Shunt fault to seawater at distance x_s (with contact resistance R_shunt):
 *   Virtual earth pins at x_s; Shore A powers [0, x_s] and Shore B powers [x_s, L].
 *   When R_shunt = 0: V_shoreA + |V_shoreB| = V_total identically.
 */
export function computePfePowerProfile(req: PfeProfileRequest): PfeProfileResponse {
  validatePfeRequest(req);

  const cable = req.cableId ? getCableById(req.cableId) : undefined;
  const fromHub = cable ? getHubById(cable.fromHubId) : undefined;
  const toHub = cable ? getHubById(cable.toHubId) : undefined;

  const lengthKm = req.cableLengthKm;
  const spacingKm = req.repeaterSpacingKm;
  const spanCount = Math.max(1, Math.ceil(lengthKm / spacingKm));
  const repeaterCount = Math.max(0, spanCount - 1);

  const currentAmp = req.trunkCurrentAmp ?? DEFAULT_TRUNK_CURRENT_AMP;
  const ohmPerKm = req.conductorOhmPerKm ?? DEFAULT_CONDUCTOR_OHM_PER_KM;
  const repVoltageV = req.repeaterVoltageDropV ?? DEFAULT_REPEATER_VOLTAGE_DROP_V;
  const shuntResistanceOhm = req.shuntResistanceOhm ?? 0;

  const shoreAMaxKv = req.shoreAMaxKv ?? fromHub?.maxPowerFeedKv ?? DEFAULT_SHORE_MAX_KV;
  const shoreBMaxKv = req.shoreBMaxKv ?? toHub?.maxPowerFeedKv ?? DEFAULT_SHORE_MAX_KV;

  const totalCableResistanceOhm = ohmPerKm * lengthKm;
  const totalSystemVoltageV = currentAmp * totalCableResistanceOhm + repeaterCount * repVoltageV;

  const shuntActive =
    req.shuntFaultDistanceKm !== undefined && req.shuntFaultDistanceKm !== null;

  let shoreAVoltageV: number;
  let shoreBVoltageV: number;
  let virtualEarthKm: number;

  if (!shuntActive) {
    shoreAVoltageV = totalSystemVoltageV * 0.5;
    shoreBVoltageV = -totalSystemVoltageV * 0.5;
    virtualEarthKm = lengthKm * 0.5;
  } else {
    const xs = Math.max(0, Math.min(lengthKm, req.shuntFaultDistanceKm!));
    const frac = lengthKm > 0 ? xs / lengthKm : 0.5;
    const repA = Math.round(repeaterCount * frac);
    const repB = repeaterCount - repA;
    const shuntDropHalf = currentAmp * shuntResistanceOhm * 0.5;

    shoreAVoltageV = currentAmp * ohmPerKm * xs + repA * repVoltageV + shuntDropHalf;
    shoreBVoltageV = -(currentAmp * ohmPerKm * (lengthKm - xs) + repB * repVoltageV + shuntDropHalf);
    virtualEarthKm = xs;
  }

  const shoreAVoltageKv = shoreAVoltageV / 1000.0;
  const shoreBVoltageKv = shoreBVoltageV / 1000.0;
  const totalSystemVoltageKv = totalSystemVoltageV / 1000.0;

  const shoreAUtilizationPct = (Math.abs(shoreAVoltageKv) / Math.max(shoreAMaxKv, 1)) * 100.0;
  const shoreBUtilizationPct = (Math.abs(shoreBVoltageKv) / Math.max(shoreBMaxKv, 1)) * 100.0;
  const overvoltageTrip =
    Math.abs(shoreAVoltageKv) > shoreAMaxKv || Math.abs(shoreBVoltageKv) > shoreBMaxKv;

  const totalPowerKw = ((Math.abs(shoreAVoltageV) + Math.abs(shoreBVoltageV)) * currentAmp) / 1000.0;

  // Build 25-point spatial voltage profile along trunk including exact virtual-earth/shunt point
  const samples = 24;
  const distances = new Set<number>();
  for (let i = 0; i <= samples; i++) {
    distances.add(roundAwayFromZero((lengthKm * i) / samples, 1));
  }
  distances.add(roundAwayFromZero(virtualEarthKm, 1));

  const sortedDistances = Array.from(distances).sort((a, b) => a - b);
  const profile: PfeProfilePoint[] = sortedDistances.map((d) => {
    const isShuntPoint = shuntActive && Math.abs(d - virtualEarthKm) < 0.25;
    let vKv: number;
    if (!shuntActive) {
      const t = lengthKm > 0 ? d / lengthKm : 0;
      vKv = shoreAVoltageKv + (shoreBVoltageKv - shoreAVoltageKv) * t;
    } else if (d <= virtualEarthKm) {
      const t = virtualEarthKm > 1e-6 ? d / virtualEarthKm : 1;
      vKv = shoreAVoltageKv * (1 - t);
    } else {
      const rem = Math.max(lengthKm - virtualEarthKm, 1e-6);
      const t = (d - virtualEarthKm) / rem;
      vKv = shoreBVoltageKv * t;
    }
    return {
      distanceKm: d,
      voltageKv: roundAwayFromZero(vKv, 3),
      isShuntPoint,
    };
  });

  return {
    cableId: cable?.id ?? (req.cableId?.trim() || "CUSTOM-SUBSEA"),
    cableLengthKm: roundAwayFromZero(lengthKm, 1),
    repeaterCount,
    trunkCurrentAmp: roundAwayFromZero(currentAmp, 3),
    conductorOhmPerKm: roundAwayFromZero(ohmPerKm, 3),
    repeaterVoltageDropV: roundAwayFromZero(repVoltageV, 2),
    totalCableResistanceOhm: roundAwayFromZero(totalCableResistanceOhm, 2),
    totalSystemVoltageKv: roundAwayFromZero(totalSystemVoltageKv, 3),
    shoreAVoltageKv: roundAwayFromZero(shoreAVoltageKv, 3),
    shoreBVoltageKv: roundAwayFromZero(shoreBVoltageKv, 3),
    virtualEarthDistanceKm: roundAwayFromZero(virtualEarthKm, 1),
    shuntActive,
    shuntFaultDistanceKm: shuntActive ? roundAwayFromZero(virtualEarthKm, 1) : null,
    shoreAMaxKv: roundAwayFromZero(shoreAMaxKv, 1),
    shoreBMaxKv: roundAwayFromZero(shoreBMaxKv, 1),
    shoreAUtilizationPct: roundAwayFromZero(shoreAUtilizationPct, 1),
    shoreBUtilizationPct: roundAwayFromZero(shoreBUtilizationPct, 1),
    overvoltageTrip,
    totalPowerKw: roundAwayFromZero(totalPowerKw, 2),
    profile,
  };
}
