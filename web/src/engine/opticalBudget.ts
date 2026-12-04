import { LANDING_HUBS, SUBSEA_CABLES, getCableById } from "./catalog";
import type {
  CablesCatalogResponse,
  CableSummary,
  LaunchPowerSweepPoint,
  LinkBudgetRequest,
  LinkBudgetResponse,
  RepeaterSpanPoint,
  SubseaCable,
} from "./types";

export const PLANCK_CONSTANT_J_SEC = 6.62607015e-34;
export const REFERENCE_FREQUENCY_HZ = 193.1e12;
export const REFERENCE_BANDWIDTH_HZ = 12.5e9;
export const SPEED_OF_LIGHT_KM_PER_SEC = 299792.458;
export const FIBER_REFRACTIVE_INDEX = 1.4682;
export const SYMBOL_RATE_GHZ = 35.0;
export const FEC_OVERHEAD = 0.15;
export const MAX_EDFA_GAIN_DB = 22.0;
export const QPSK_THRESHOLD_GSNR_DB = 8.0;
export const ROADM_HOP_LATENCY_MS = 0.85;
export const NLI_ETA_C_BAND_PER_MW2 = 1.9e-5;
export const NLI_ETA_C_PLUS_L_PER_MW2 = 3.2e-5;

export const QUANTUM_NOISE_REF_MW =
  PLANCK_CONSTANT_J_SEC * REFERENCE_FREQUENCY_HZ * REFERENCE_BANDWIDTH_HZ * 1000.0;

export function roundAwayFromZero(value: number, digits = 3): number {
  const factor = Math.pow(10, digits);
  const scaled = value * factor;
  const rounded = scaled >= 0 ? Math.floor(scaled + 0.5 + 1e-12) : Math.ceil(scaled - 0.5 - 1e-12);
  const out = rounded / factor;
  return Object.is(out, -0) ? 0 : out;
}

export function dbmToMw(dbm: number): number {
  return Math.pow(10.0, dbm / 10.0);
}

export function mwToDbm(mw: number): number {
  return 10.0 * Math.log10(Math.max(mw, 1e-18));
}

export function dbToLinear(db: number): number {
  return Math.pow(10.0, db / 10.0);
}

export function linearToDb(linear: number): number {
  return 10.0 * Math.log10(Math.max(linear, 1e-18));
}

export function computeOneWayPropagationMs(lengthKm: number): number {
  return ((lengthKm * FIBER_REFRACTIVE_INDEX) / SPEED_OF_LIGHT_KM_PER_SEC) * 1000.0;
}

export function computeRoundTripMs(lengthKm: number, hopCount = 1): number {
  return 2.0 * computeOneWayPropagationMs(lengthKm) + hopCount * ROADM_HOP_LATENCY_MS;
}

export function selectModulationFormat(gsnrDb: number): string {
  if (gsnrDb >= 19.5) return "PCS-64QAM";
  if (gsnrDb >= 15.0) return "PCS-16QAM";
  if (gsnrDb >= 11.5) return "8QAM";
  if (gsnrDb >= 8.0) return "QPSK";
  return "BPSK-DEGRADED";
}

export function validateLinkBudgetRequest(req: LinkBudgetRequest): void {
  if (req.cableLengthKm < 100 || req.cableLengthKm > 30000) {
    throw new RangeError("CableLengthKm must be between 100 and 30000 km.");
  }
  if (req.repeaterSpacingKm < 30 || req.repeaterSpacingKm > 140) {
    throw new RangeError("RepeaterSpacingKm must be between 30 and 140 km.");
  }
  if (req.attenuationDbPerKm < 0.12 || req.attenuationDbPerKm > 0.35) {
    throw new RangeError("AttenuationDbPerKm must be between 0.12 and 0.35 dB/km.");
  }
  if (req.noiseFigureDb < 2.5 || req.noiseFigureDb > 10.0) {
    throw new RangeError("NoiseFigureDb must be between 2.5 and 10.0 dB.");
  }
  if (req.launchPowerDbm < -8.0 || req.launchPowerDbm > 8.0) {
    throw new RangeError("LaunchPowerDbm must be between -8.0 and +8.0 dBm.");
  }
  if (req.fiberPairs < 1 || req.fiberPairs > 48) {
    throw new RangeError("FiberPairs must be between 1 and 48.");
  }
  const splice = req.spliceMarginDb ?? 0.5;
  if (splice < 0 || splice > 4.0) {
    throw new RangeError("SpliceMarginDb must be between 0.0 and 4.0 dB.");
  }
  const penalty = req.implementationPenaltyDb ?? 1.8;
  if (penalty < 0 || penalty > 6.0) {
    throw new RangeError("ImplementationPenaltyDb must be between 0.0 and 6.0 dB.");
  }
}

export function computeLinkBudget(request: LinkBudgetRequest): LinkBudgetResponse {
  validateLinkBudgetRequest(request);

  const cable = request.cableId ? getCableById(request.cableId) : undefined;
  const cableId = cable?.id ?? (request.cableId?.trim() || "CUSTOM-SUBSEA");
  const cableName = cable?.name ?? "Custom DWDM Subsea Trunk";

  const lengthKm = request.cableLengthKm;
  const spacingKm = request.repeaterSpacingKm;
  const attenuation = request.attenuationDbPerKm;
  const noiseFigureDb = request.noiseFigureDb;
  const launchPowerDbm = request.launchPowerDbm;
  const fiberPairs = request.fiberPairs;
  const bandMode = request.bandMode;
  const spliceMarginDb = request.spliceMarginDb ?? 0.5;
  const implPenaltyDb = request.implementationPenaltyDb ?? 1.8;

  const spanCount = Math.max(1, Math.ceil(lengthKm / spacingKm));
  const repeaterCount = Math.max(0, spanCount - 1);
  const effectiveSpanLengthKm = lengthKm / spanCount;
  const spanLossDb = attenuation * effectiveSpanLengthKm + spliceMarginDb;
  const totalFiberLossDb = attenuation * lengthKm + spanCount * spliceMarginDb;

  const edfaGainDb = Math.min(spanLossDb, MAX_EDFA_GAIN_DB);
  const gainSaturated = spanLossDb > MAX_EDFA_GAIN_DB;
  const netSpanDeficitDb = Math.max(0.0, spanLossDb - MAX_EDFA_GAIN_DB);

  const nfLinear = dbToLinear(noiseFigureDb);
  const gainLinear = dbToLinear(edfaGainDb);

  const asePerSpanMw = nfLinear * Math.max(gainLinear - 1.0, 0.05) * QUANTUM_NOISE_REF_MW;

  const alphaNpPerKm = attenuation / 4.342944819;
  const effectiveNonlinearLengthKm = (1.0 - Math.exp(-alphaNpPerKm * effectiveSpanLengthKm)) / alphaNpPerKm;
  const referenceLeffKm = (1.0 - Math.exp(-(0.16 / 4.342944819) * 70.0)) / (0.16 / 4.342944819);
  const etaBase = bandMode === "C_PLUS_L_BAND" ? NLI_ETA_C_PLUS_L_PER_MW2 : NLI_ETA_C_BAND_PER_MW2;
  const etaSpan = etaBase * (effectiveNonlinearLengthKm / referenceLeffKm);

  const optimalPowerMw = Math.cbrt(asePerSpanMw / (2.0 * etaSpan));
  const optimalLaunchPowerDbm = mwToDbm(optimalPowerMw);

  const sawtoothProfile: RepeaterSpanPoint[] = [];
  let cumulativeAseMw = 0.0;
  let cumulativeNliMw = 0.0;
  let currentLaunchDbm = launchPowerDbm;

  for (let i = 1; i <= spanCount; i++) {
    const distStart = (i - 1) * effectiveSpanLengthKm;
    const distEnd = i * effectiveSpanLengthKm;
    const inputDbm = currentLaunchDbm - spanLossDb;
    const outputDbm = inputDbm + edfaGainDb;
    const spanSignalMw = dbmToMw(currentLaunchDbm);

    const spanNliMw = etaSpan * spanSignalMw * spanSignalMw * spanSignalMw;
    cumulativeAseMw += asePerSpanMw;
    cumulativeNliMw += spanNliMw;

    const receivedSignalMw = dbmToMw(outputDbm);
    const cumAseOsnrDb = linearToDb(receivedSignalMw / cumulativeAseMw);
    const cumGsnrDb = linearToDb(receivedSignalMw / (cumulativeAseMw + cumulativeNliMw));

    sawtoothProfile.push({
      spanIndex: i,
      distanceStartKm: roundAwayFromZero(distStart, 1),
      distanceEndKm: roundAwayFromZero(distEnd, 1),
      spanLengthKm: roundAwayFromZero(effectiveSpanLengthKm, 2),
      spanLossDb: roundAwayFromZero(spanLossDb, 3),
      inputPowerDbm: roundAwayFromZero(inputDbm, 3),
      outputPowerDbm: roundAwayFromZero(outputDbm, 3),
      edfaGainDb: roundAwayFromZero(edfaGainDb, 3),
      cumulativeAseOsnrDb: roundAwayFromZero(cumAseOsnrDb, 3),
      cumulativeGsnrDb: roundAwayFromZero(cumGsnrDb, 3),
      gainSaturated,
    });

    currentLaunchDbm -= netSpanDeficitDb;
  }

  const lastPoint = sawtoothProfile[sawtoothProfile.length - 1];
  const terminalSignalMw = dbmToMw(lastPoint.outputPowerDbm);
  const terminalAseOsnrDb = linearToDb(terminalSignalMw / cumulativeAseMw);
  const terminalNliSnrDb = linearToDb(terminalSignalMw / cumulativeNliMw);
  const terminalGsnrDb = linearToDb(terminalSignalMw / (cumulativeAseMw + cumulativeNliMw));
  const osnrMarginOverQpskDb = terminalGsnrDb - QPSK_THRESHOLD_GSNR_DB;

  const gsnrLinear = terminalSignalMw / (cumulativeAseMw + cumulativeNliMw);
  const penaltyLinear = dbToLinear(implPenaltyDb);
  const effectiveSymbolSnrLinear =
    (gsnrLinear * (REFERENCE_BANDWIDTH_HZ / 1e9 / SYMBOL_RATE_GHZ)) / penaltyLinear;
  const effectiveSymbolSnrDb = linearToDb(effectiveSymbolSnrLinear);

  const spectralEfficiency = 2.0 * Math.log2(1.0 + effectiveSymbolSnrLinear) * (1.0 - FEC_OVERHEAD);
  const channelsPerFiber = bandMode === "C_PLUS_L_BAND" ? 192 : 96;
  const capacityPerChannelGbps = spectralEfficiency * SYMBOL_RATE_GHZ;
  const capacityPerFiberPairTbps = (capacityPerChannelGbps * channelsPerFiber) / 1000.0;
  const totalCableCapacityTbps = capacityPerFiberPairTbps * fiberPairs;

  const modulationFormat = selectModulationFormat(terminalGsnrDb);
  const healthStatus =
    terminalGsnrDb >= 14.0 ? "OPTIMAL" : terminalGsnrDb >= 9.5 ? "MARGINAL" : "CRITICAL";

  const trunkCurrentAmp = 0.95;
  const conductorOhmPerKm = 0.92;
  const repeaterVoltageDropV = 38.0;
  const totalSystemVoltageV =
    trunkCurrentAmp * conductorOhmPerKm * lengthKm + repeaterCount * repeaterVoltageDropV;
  const powerFeedVoltageKv = (totalSystemVoltageV * 0.5) / 1000.0;

  const oneWayLatencyMs = computeOneWayPropagationMs(lengthKm);
  const roundTripLatencyMs = computeRoundTripMs(lengthKm, 1);

  return {
    cableId,
    cableName,
    cableLengthKm: roundAwayFromZero(lengthKm, 1),
    effectiveSpanLengthKm: roundAwayFromZero(effectiveSpanLengthKm, 2),
    spanCount,
    repeaterCount,
    attenuationDbPerKm: roundAwayFromZero(attenuation, 4),
    noiseFigureDb: roundAwayFromZero(noiseFigureDb, 2),
    launchPowerDbm: roundAwayFromZero(launchPowerDbm, 2),
    spanLossDb: roundAwayFromZero(spanLossDb, 3),
    totalFiberLossDb: roundAwayFromZero(totalFiberLossDb, 2),
    terminalAseOsnrDb: roundAwayFromZero(terminalAseOsnrDb, 3),
    terminalNliSnrDb: roundAwayFromZero(terminalNliSnrDb, 3),
    terminalGsnrDb: roundAwayFromZero(terminalGsnrDb, 3),
    effectiveSymbolSnrDb: roundAwayFromZero(effectiveSymbolSnrDb, 3),
    osnrMarginOverQpskDb: roundAwayFromZero(osnrMarginOverQpskDb, 3),
    modulationFormat,
    spectralEfficiencyBitsPerHz: roundAwayFromZero(spectralEfficiency, 3),
    channelsPerFiber,
    fiberPairs,
    bandMode,
    capacityPerChannelGbps: roundAwayFromZero(capacityPerChannelGbps, 2),
    capacityPerFiberPairTbps: roundAwayFromZero(capacityPerFiberPairTbps, 3),
    totalCableCapacityTbps: roundAwayFromZero(totalCableCapacityTbps, 2),
    oneWayLatencyMs: roundAwayFromZero(oneWayLatencyMs, 3),
    roundTripLatencyMs: roundAwayFromZero(roundTripLatencyMs, 3),
    powerFeedVoltageKv: roundAwayFromZero(powerFeedVoltageKv, 2),
    optimalLaunchPowerDbm: roundAwayFromZero(optimalLaunchPowerDbm, 2),
    healthStatus,
    sawtoothProfile,
  };
}

export function computeBudgetForCable(cable: SubseaCable): LinkBudgetResponse {
  return computeLinkBudget({
    cableId: cable.id,
    cableLengthKm: cable.lengthKm,
    repeaterSpacingKm: cable.repeaterSpacingKm,
    attenuationDbPerKm: cable.attenuationDbPerKm,
    noiseFigureDb: cable.noiseFigureDb,
    launchPowerDbm: cable.defaultLaunchPowerDbm,
    fiberPairs: cable.fiberPairs,
    bandMode: cable.bandMode,
  });
}

export function buildCablesCatalog(): CablesCatalogResponse {
  const cables: CableSummary[] = [];
  let totalCapacity = 0;
  let totalLength = 0;

  for (const cable of SUBSEA_CABLES) {
    const b = computeBudgetForCable(cable);
    cables.push({
      cable,
      nominalCapacityTbps: b.totalCableCapacityTbps,
      nominalGsnrDb: b.terminalGsnrDb,
      nominalRttMs: b.roundTripLatencyMs,
      repeaterCount: b.repeaterCount,
    });
    totalCapacity += b.totalCableCapacityTbps;
    totalLength += cable.lengthKm;
  }

  return {
    hubs: LANDING_HUBS,
    cables,
    totalGlobalCapacityTbps: roundAwayFromZero(totalCapacity, 2),
    totalSubseaLengthKm: roundAwayFromZero(totalLength, 1),
  };
}

/**
 * Evaluates the strictly concave GN-Model GSNR(P_ch) launch-power curve from -6 dBm to +6 dBm
 * plus the exact analytical P_opt = (P_ASE,1 / (2 * eta_span))^(1/3) peak where ASE = 2 x NLI.
 */
export function computeLaunchPowerSweep(
  baseRequest: LinkBudgetRequest,
): readonly LaunchPowerSweepPoint[] {
  const baseBudget = computeLinkBudget(baseRequest);
  const pOpt = Math.max(-8.0, Math.min(8.0, baseBudget.optimalLaunchPowerDbm));
  const powerSet = new Set<number>();
  for (let p = -6.0; p <= 6.001; p += 0.5) {
    powerSet.add(roundAwayFromZero(p, 2));
  }
  powerSet.add(roundAwayFromZero(pOpt, 2));

  const sortedPowers = Array.from(powerSet).sort((a, b) => a - b);
  return sortedPowers.map((pDbm) => {
    const res = computeLinkBudget({ ...baseRequest, launchPowerDbm: pDbm });
    return {
      launchPowerDbm: pDbm,
      terminalGsnrDb: res.terminalGsnrDb,
      terminalAseOsnrDb: res.terminalAseOsnrDb,
      terminalNliSnrDb: res.terminalNliSnrDb,
      totalCapacityTbps: res.totalCableCapacityTbps,
      modulationFormat: res.modulationFormat,
      isOptimalPoint: Math.abs(pDbm - pOpt) < 0.015,
    };
  });
}
