import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getCableById } from "../catalog";
import { detectInitialApiMode, fetchLinkBudgetTwin, fetchPfeProfileTwin } from "../apiClient";
import { analyzeFaultReroute, computeOtdrLocalization } from "../faultReroute";
import { generateNetconfExport } from "../netconfExport";
import {
  FIBER_REFRACTIVE_INDEX,
  SPEED_OF_LIGHT_KM_PER_SEC,
  computeLaunchPowerSweep,
  computeLinkBudget,
  selectModulationFormat,
} from "../opticalBudget";
import { computePfePowerProfile } from "../pfePower";
import {
  buildThreeScenarioResilienceComparator,
  computeCableShipDispatchEta,
} from "../resilienceEngine";
import {
  bathymetryWorldYToDepthMeters,
  sampleBathymetryNormalized,
  sampleBathymetryWorldY,
} from "../../graphics/subseaShaders";
import type { BandMode, FaultType } from "../types";

interface GoldenVectorsSchema {
  constants: {
    speedOfLightKmPerSec: number;
    fiberRefractiveIndex: number;
    aseToNliOptimalRatioDb: number;
    defaultTrunkCurrentAmp: number;
    defaultConductorOhmPerKm: number;
    defaultRepeaterVoltageDropV: number;
  };
  gnModelConcavityVectors: Array<{
    id: string;
    request: {
      cableId: string;
      cableLengthKm: number;
      repeaterSpacingKm: number;
      attenuationDbPerKm: number;
      noiseFigureDb: number;
      launchPowerDbm: number;
      fiberPairs: number;
      bandMode: BandMode;
    };
    expected: {
      spanCount: number;
      repeaterCount: number;
      optimalLaunchPowerDbm: number;
      peakGsnrDb: number;
      peakAseOsnrDb: number;
      peakNliSnrDb: number;
      nominalCapacityTbps: number;
      nominalModulation: string;
      pfeShoreKv: number;
      aseNliRatioToleranceDb: number;
    };
    concavityOffsetsDbm: number[];
  }>;
  shannonModulationLadder: Array<{
    gsnrDb: number;
    expectedFormat: string;
    rank: number;
  }>;
  pfeSymmetryAndShuntVectors: Array<{
    id: string;
    request: {
      cableId: string;
      cableLengthKm: number;
      repeaterSpacingKm: number;
      trunkCurrentAmp: number;
      conductorOhmPerKm: number;
      repeaterVoltageDropV: number;
      shuntFaultDistanceKm: number | null;
      shuntResistanceOhm: number;
    };
    expected: {
      repeaterCount: number;
      totalSystemVoltageKv: number;
      shoreAVoltageKv: number;
      shoreBVoltageKv: number;
      virtualEarthDistanceKm: number;
      overvoltageTrip: boolean;
    };
  }>;
  otdrDistanceVectors: Array<{
    id: string;
    cableId: string;
    faultDistanceKm: number;
    faultType: FaultType;
    expectedPulseRoundTripMs: number;
    maxInversionErrorKm: number;
  }>;
}

const GOLDEN_PATH = path.resolve(__dirname, "../../../../tests/golden_vectors.json");
const GOLDEN = JSON.parse(fs.readFileSync(GOLDEN_PATH, "utf8")) as GoldenVectorsSchema;

describe("Shared Cross-Language Golden Vectors (FE Vitest <-> .NET 10 Parity)", () => {
  it.each(GOLDEN.gnModelConcavityVectors)(
    "verifies strictly concave GN-Model GSNR peaking at analytical P_opt (ASE = 2 x NLI) for $id",
    (vec) => {
      const nominal = computeLinkBudget(vec.request);
      expect(nominal.spanCount).toBe(vec.expected.spanCount);
      expect(nominal.repeaterCount).toBe(vec.expected.repeaterCount);
      expect(nominal.optimalLaunchPowerDbm).toBeCloseTo(vec.expected.optimalLaunchPowerDbm, 2);
      expect(nominal.totalCableCapacityTbps).toBeCloseTo(vec.expected.nominalCapacityTbps, 1);
      expect(nominal.modulationFormat).toBe(vec.expected.nominalModulation);
      expect(nominal.powerFeedVoltageKv).toBeCloseTo(vec.expected.pfeShoreKv, 2);

      // Evaluate right at analytical P_opt
      const atOpt = computeLinkBudget({
        ...vec.request,
        launchPowerDbm: nominal.optimalLaunchPowerDbm,
      });
      expect(atOpt.terminalGsnrDb).toBeCloseTo(vec.expected.peakGsnrDb, 2);
      expect(atOpt.terminalAseOsnrDb).toBeCloseTo(vec.expected.peakAseOsnrDb, 2);
      expect(atOpt.terminalNliSnrDb).toBeCloseTo(vec.expected.peakNliSnrDb, 2);

      // Fundamental GN-Model optimality condition: P_ASE = 2 * P_NLI => NLI_SNR_dB - ASE_OSNR_dB = 10*log10(2) = 3.0103 dB
      const aseNliDiffDb = atOpt.terminalNliSnrDb - atOpt.terminalAseOsnrDb;
      expect(Math.abs(aseNliDiffDb - GOLDEN.constants.aseToNliOptimalRatioDb)).toBeLessThan(
        vec.expected.aseNliRatioToleranceDb,
      );

      // Strict concavity: every launch power offset away from P_opt yields strictly lower GSNR
      for (const offset of vec.concavityOffsetsDbm) {
        const perturbed = computeLinkBudget({
          ...vec.request,
          launchPowerDbm: nominal.optimalLaunchPowerDbm + offset,
        });
        expect(perturbed.terminalGsnrDb).toBeLessThan(atOpt.terminalGsnrDb);
      }

      // Sweep curve contains the exact optimal peak marker
      const sweep = computeLaunchPowerSweep(vec.request);
      expect(sweep.some((pt) => pt.isOptimalPoint)).toBe(true);
      const maxSweepGsnr = Math.max(...sweep.map((pt) => pt.terminalGsnrDb));
      expect(atOpt.terminalGsnrDb).toBeGreaterThanOrEqual(maxSweepGsnr - 0.02);
    },
  );

  it("enforces monotonic Dual-Polarization Shannon-Hartley modulation step-down ladder", () => {
    const ladder = GOLDEN.shannonModulationLadder;
    let prevRank = Number.POSITIVE_INFINITY;
    for (const step of ladder) {
      expect(selectModulationFormat(step.gsnrDb)).toBe(step.expectedFormat);
      expect(step.rank).toBeLessThan(prevRank);
      prevRank = step.rank;
    }

    // Also verify capacity degrades monotonically as attenuation degrades GSNR down the ladder
    const attenuations = [0.15, 0.19, 0.24, 0.29, 0.34];
    const gsnrs = attenuations.map(
      (att) =>
        computeLinkBudget({
          cableLengthKm: 9050,
          repeaterSpacingKm: 80,
          attenuationDbPerKm: att,
          noiseFigureDb: 5.5,
          launchPowerDbm: 0.0,
          fiberPairs: 16,
          bandMode: "C_PLUS_L_BAND",
        }).terminalGsnrDb,
    );
    for (let i = 1; i < gsnrs.length; i++) {
      expect(gsnrs[i]).toBeLessThan(gsnrs[i - 1]);
    }
  });

  it.each(GOLDEN.pfeSymmetryAndShuntVectors)(
    "verifies double-ended PFE DC trunk voltage symmetry and shunt conservation for $id",
    (vec) => {
      const res = computePfePowerProfile(vec.request);
      expect(res.repeaterCount).toBe(vec.expected.repeaterCount);
      expect(res.totalSystemVoltageKv).toBeCloseTo(vec.expected.totalSystemVoltageKv, 2);
      expect(res.shoreAVoltageKv).toBeCloseTo(vec.expected.shoreAVoltageKv, 2);
      expect(res.shoreBVoltageKv).toBeCloseTo(vec.expected.shoreBVoltageKv, 2);
      expect(res.virtualEarthDistanceKm).toBeCloseTo(vec.expected.virtualEarthDistanceKm, 1);
      expect(res.overvoltageTrip).toBe(vec.expected.overvoltageTrip);

      // Strict voltage conservation: V_shoreA + |V_shoreB| = V_total (when R_shunt == 0)
      expect(res.shoreAVoltageKv + Math.abs(res.shoreBVoltageKv)).toBeCloseTo(
        res.totalSystemVoltageKv,
        2,
      );

      // Symmetric check when no shunt fault
      if (vec.request.shuntFaultDistanceKm === null) {
        expect(Math.abs(res.shoreAVoltageKv + res.shoreBVoltageKv)).toBeLessThan(0.002);
      } else {
        expect(res.profile.some((pt) => pt.isShuntPoint && Math.abs(pt.voltageKv) < 0.05)).toBe(true);
      }
    },
  );

  it.each(GOLDEN.otdrDistanceVectors)(
    "inverts OTDR pulse round-trip time to exact fault distance (< 0.01 km tolerance) for $id",
    (vec) => {
      const cable = getCableById(vec.cableId)!;
      const otdr = computeOtdrLocalization(cable, vec.faultDistanceKm, vec.faultType);
      expect(otdr.pulseRoundTripMs).toBeCloseTo(vec.expectedPulseRoundTripMs, 2);

      // Closed-form inversion d = c * delta_t / (2 * n_eff)
      const invertedKm =
        (SPEED_OF_LIGHT_KM_PER_SEC * (otdr.pulseRoundTripMs / 1000.0)) /
        (2.0 * FIBER_REFRACTIVE_INDEX);
      expect(Math.abs(invertedKm - vec.faultDistanceKm)).toBeLessThan(vec.maxInversionErrorKm);
    },
  );
});

describe("Wave 11 Subsea Extensions: GeoJSON RFC 7946, Resilience Comparator, ApiClient & Bathymetry", () => {
  it("exports valid RFC 7946 GeoJSON with 8 CLS hubs, 11 submarine trunks, and active fault point", () => {
    const res = generateNetconfExport({
      cableId: "CABLE-REDSEA-BAB",
      format: "GEOJSON_RFC7946",
      faultCableId: "CABLE-REDSEA-BAB",
      faultDistanceKm: 1620,
      faultType: "ANCHOR_DRAG",
      sourceHubId: "MRS",
      targetHubId: "BOM",
    });

    expect(res.mimeType).toBe("application/geo+json");
    expect(res.filename).toMatch(/\.geojson$/);
    const parsed = JSON.parse(res.payload);
    expect(parsed.type).toBe("FeatureCollection");
    expect(parsed.features.length).toBe(8 + 11 + 1);
    const redSea = parsed.features.find((f: { id: string }) => f.id === "CABLE-REDSEA-BAB");
    expect(redSea.properties.state).toBe("SEVERED");
    const cape = parsed.features.find((f: { id: string }) => f.id === "CABLE-CAPE-BYPASS");
    expect(cape.properties.state).toBe("BYPASS");
  });

  it("computes realistic cable-ship ETA and 3-scenario outage resilience matrix", () => {
    const req = {
      faultCableId: "CABLE-REDSEA-BAB",
      faultDistanceKm: 1620,
      faultType: "ANCHOR_DRAG" as const,
      sourceHubId: "MRS",
      targetHubId: "BOM",
      baselineTrafficTbps: 120,
    };
    const reroute = analyzeFaultReroute(req);
    const eta = computeCableShipDispatchEta(reroute);
    expect(eta.vessel).toBe("CS Rene Descartes");
    expect(eta.transitDistanceNm).toBeGreaterThan(40);
    expect(eta.totalEtaDays).toBeGreaterThan(2.5);

    const scenarios = buildThreeScenarioResilienceComparator(req, reroute);
    expect(scenarios).toHaveLength(3);
    expect(scenarios[0].id).toBe("NOMINAL");
    expect(scenarios[0].rttDeltaMs).toBe(0);
    expect(scenarios[1].rttDeltaMs).toBeGreaterThan(100);
    expect(scenarios[2].id).toBe("DUAL_REDSEA_CAPE");
    expect(scenarios[2].rttMs).toBeGreaterThan(scenarios[1].rttMs);
  });

  it("defaults apiClient cleanly to DETERMINISTIC_TWIN with zero localhost fetches", async () => {
    expect(detectInitialApiMode()).toBe("DETERMINISTIC_TWIN");
    const budget = await fetchLinkBudgetTwin(
      {
        cableId: "CABLE-REDSEA-BAB",
        cableLengthKm: 4680,
        repeaterSpacingKm: 70,
        attenuationDbPerKm: 0.16,
        noiseFigureDb: 4.5,
        launchPowerDbm: 0,
        fiberPairs: 16,
        bandMode: "C_PLUS_L_BAND",
      },
      "DETERMINISTIC_TWIN",
    );
    expect(budget.source).toBe("DETERMINISTIC_TWIN");
    expect(budget.data.spanCount).toBe(67);

    const pfe = await fetchPfeProfileTwin(
      {
        cableId: "CABLE-REDSEA-BAB",
        cableLengthKm: 4680,
        repeaterSpacingKm: 70,
      },
      "DETERMINISTIC_TWIN",
    );
    expect(pfe.source).toBe("DETERMINISTIC_TWIN");
    expect(pfe.data.shoreAVoltageKv).toBeCloseTo(3.299, 2);
  });

  it("models deep Bab el-Mandeb axial rift lower than flanking continental shelves", () => {
    const westShelf = sampleBathymetryNormalized(0.08, 0.72);
    const eastShelf = sampleBathymetryNormalized(0.92, 0.72);
    const riftFloor = sampleBathymetryNormalized(0.46, 0.78);
    expect(westShelf).toBeGreaterThan(riftFloor + 0.35);
    expect(eastShelf).toBeGreaterThan(riftFloor + 0.35);

    const shelfDepthM = bathymetryWorldYToDepthMeters(sampleBathymetryWorldY(-12, 5));
    const riftDepthM = bathymetryWorldYToDepthMeters(sampleBathymetryWorldY(0, 6));
    expect(riftDepthM).toBeGreaterThan(shelfDepthM + 1000);
  });
});
