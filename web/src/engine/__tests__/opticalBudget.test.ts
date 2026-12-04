import { describe, expect, it } from "vitest";
import { getCableById } from "../catalog";
import {
  MAX_EDFA_GAIN_DB,
  QUANTUM_NOISE_REF_MW,
  buildCablesCatalog,
  computeBudgetForCable,
  computeLinkBudget,
  computeOneWayPropagationMs,
  computeRoundTripMs,
  mwToDbm,
  selectModulationFormat,
} from "../opticalBudget";

describe("OpticalLinkBudgetEngine (1:1 .NET 10 Parity)", () => {
  it("matches Planck quantum noise reference (~ -57.96 dBm in 12.5 GHz)", () => {
    const dbm = mwToDbm(QUANTUM_NOISE_REF_MW);
    expect(dbm).toBeGreaterThan(-58.05);
    expect(dbm).toBeLessThan(-57.9);
  });

  it("computes Trans-Atlantic North span count, repeater count, and span loss", () => {
    const res = computeLinkBudget({
      cableId: "CABLE-TA-NORTH",
      cableLengthKm: 5580.0,
      repeaterSpacingKm: 72.0,
      attenuationDbPerKm: 0.158,
      noiseFigureDb: 4.5,
      launchPowerDbm: 0.0,
      fiberPairs: 16,
      bandMode: "C_PLUS_L_BAND",
    });

    expect(res.spanCount).toBe(78);
    expect(res.repeaterCount).toBe(77);
    expect(res.sawtoothProfile).toHaveLength(78);
    expect(res.effectiveSpanLengthKm).toBeCloseTo(71.54, 2);
    expect(res.spanLossDb).toBeCloseTo(11.803, 2);
    expect(res.healthStatus).toBe("OPTIMAL");
  });

  it("computes Red Sea / Bab el-Mandeb default budget matching .NET 10 API", () => {
    const res = computeLinkBudget({
      cableId: "CABLE-REDSEA-BAB",
      cableLengthKm: 4680.0,
      repeaterSpacingKm: 70.0,
      attenuationDbPerKm: 0.16,
      noiseFigureDb: 4.5,
      launchPowerDbm: 0.0,
      fiberPairs: 16,
      bandMode: "C_PLUS_L_BAND",
    });

    expect(res.spanCount).toBe(67);
    expect(res.repeaterCount).toBe(66);
    expect(res.terminalGsnrDb).toBeGreaterThan(20.0);
    expect(res.totalCableCapacityTbps).toBeGreaterThan(600.0);
    expect(res.modulationFormat).toBe("PCS-64QAM");
  });

  it("reduces GSNR and capacity when fiber attenuation increases", () => {
    const low = computeLinkBudget({
      cableLengthKm: 6600,
      repeaterSpacingKm: 70,
      attenuationDbPerKm: 0.15,
      noiseFigureDb: 4.5,
      launchPowerDbm: 0,
      fiberPairs: 16,
      bandMode: "C_PLUS_L_BAND",
    });
    const high = computeLinkBudget({
      cableLengthKm: 6600,
      repeaterSpacingKm: 70,
      attenuationDbPerKm: 0.22,
      noiseFigureDb: 4.5,
      launchPowerDbm: 0,
      fiberPairs: 16,
      bandMode: "C_PLUS_L_BAND",
    });

    expect(low.terminalGsnrDb).toBeGreaterThan(high.terminalGsnrDb);
    expect(low.totalCableCapacityTbps).toBeGreaterThan(high.totalCableCapacityTbps);
    expect(high.spanLossDb).toBeGreaterThan(low.spanLossDb);
  });

  it("scales ASE OSNR linearly with EDFA noise figure in dB", () => {
    const nf4 = computeLinkBudget({
      cableLengthKm: 6000,
      repeaterSpacingKm: 75,
      attenuationDbPerKm: 0.16,
      noiseFigureDb: 4.0,
      launchPowerDbm: 0,
      fiberPairs: 16,
      bandMode: "C_PLUS_L_BAND",
    });
    const nf6 = computeLinkBudget({
      cableLengthKm: 6000,
      repeaterSpacingKm: 75,
      attenuationDbPerKm: 0.16,
      noiseFigureDb: 6.0,
      launchPowerDbm: 0,
      fiberPairs: 16,
      bandMode: "C_PLUS_L_BAND",
    });

    expect(nf4.terminalAseOsnrDb - nf6.terminalAseOsnrDb).toBeCloseTo(2.0, 1);
    expect(nf4.terminalGsnrDb).toBeGreaterThan(nf6.terminalGsnrDb);
  });

  it("applies Kerr NLI penalty when overdriving launch power", () => {
    const nom = computeLinkBudget({
      cableLengthKm: 6600,
      repeaterSpacingKm: 70,
      attenuationDbPerKm: 0.16,
      noiseFigureDb: 4.5,
      launchPowerDbm: 0.0,
      fiberPairs: 16,
      bandMode: "C_PLUS_L_BAND",
    });
    const hot = computeLinkBudget({
      cableLengthKm: 6600,
      repeaterSpacingKm: 70,
      attenuationDbPerKm: 0.16,
      noiseFigureDb: 4.5,
      launchPowerDbm: 5.0,
      fiberPairs: 16,
      bandMode: "C_PLUS_L_BAND",
    });

    expect(hot.terminalAseOsnrDb).toBeGreaterThan(nom.terminalAseOsnrDb);
    expect(hot.terminalNliSnrDb).toBeLessThan(nom.terminalNliSnrDb);
    expect(hot.terminalGsnrDb).toBeLessThan(nom.terminalGsnrDb);
  });

  it("maximizes GSNR at analytical GN optimal launch power", () => {
    const probe = computeLinkBudget({
      cableLengthKm: 8000,
      repeaterSpacingKm: 75,
      attenuationDbPerKm: 0.16,
      noiseFigureDb: 4.5,
      launchPowerDbm: 0.0,
      fiberPairs: 16,
      bandMode: "C_PLUS_L_BAND",
    });
    const atOpt = computeLinkBudget({
      cableLengthKm: 8000,
      repeaterSpacingKm: 75,
      attenuationDbPerKm: 0.16,
      noiseFigureDb: 4.5,
      launchPowerDbm: probe.optimalLaunchPowerDbm,
      fiberPairs: 16,
      bandMode: "C_PLUS_L_BAND",
    });
    const low = computeLinkBudget({
      cableLengthKm: 8000,
      repeaterSpacingKm: 75,
      attenuationDbPerKm: 0.16,
      noiseFigureDb: 4.5,
      launchPowerDbm: probe.optimalLaunchPowerDbm - 2.5,
      fiberPairs: 16,
      bandMode: "C_PLUS_L_BAND",
    });
    const high = computeLinkBudget({
      cableLengthKm: 8000,
      repeaterSpacingKm: 75,
      attenuationDbPerKm: 0.16,
      noiseFigureDb: 4.5,
      launchPowerDbm: probe.optimalLaunchPowerDbm + 2.5,
      fiberPairs: 16,
      bandMode: "C_PLUS_L_BAND",
    });

    expect(atOpt.terminalGsnrDb).toBeGreaterThan(low.terminalGsnrDb);
    expect(atOpt.terminalGsnrDb).toBeGreaterThan(high.terminalGsnrDb);
  });

  it("doubles channel grid from C-band (96) to C+L band (192)", () => {
    const c = computeLinkBudget({
      cableLengthKm: 6600,
      repeaterSpacingKm: 70,
      attenuationDbPerKm: 0.16,
      noiseFigureDb: 4.5,
      launchPowerDbm: 0,
      fiberPairs: 16,
      bandMode: "C_BAND",
    });
    const cl = computeLinkBudget({
      cableLengthKm: 6600,
      repeaterSpacingKm: 70,
      attenuationDbPerKm: 0.16,
      noiseFigureDb: 4.5,
      launchPowerDbm: 0,
      fiberPairs: 16,
      bandMode: "C_PLUS_L_BAND",
    });

    expect(c.channelsPerFiber).toBe(96);
    expect(cl.channelsPerFiber).toBe(192);
    expect(cl.totalCableCapacityTbps).toBeGreaterThan(c.totalCableCapacityTbps * 1.7);
  });

  it("scales total cable capacity linearly with SDM fiber pairs", () => {
    const fp8 = computeLinkBudget({
      cableLengthKm: 6600,
      repeaterSpacingKm: 70,
      attenuationDbPerKm: 0.16,
      noiseFigureDb: 4.5,
      launchPowerDbm: 0,
      fiberPairs: 8,
      bandMode: "C_PLUS_L_BAND",
    });
    const fp24 = computeLinkBudget({
      cableLengthKm: 6600,
      repeaterSpacingKm: 70,
      attenuationDbPerKm: 0.16,
      noiseFigureDb: 4.5,
      launchPowerDbm: 0,
      fiberPairs: 24,
      bandMode: "C_PLUS_L_BAND",
    });

    expect(fp24.totalCableCapacityTbps / fp8.totalCableCapacityTbps).toBeCloseTo(3.0, 2);
    expect(fp8.capacityPerFiberPairTbps).toBe(fp24.capacityPerFiberPairTbps);
  });

  it("decays sawtooth cumulative GSNR monotonically across spans", () => {
    const res = computeLinkBudget({
      cableLengthKm: 9000,
      repeaterSpacingKm: 75,
      attenuationDbPerKm: 0.16,
      noiseFigureDb: 4.5,
      launchPowerDbm: 0,
      fiberPairs: 16,
      bandMode: "C_PLUS_L_BAND",
    });

    for (let i = 1; i < res.sawtoothProfile.length; i++) {
      expect(res.sawtoothProfile[i].cumulativeGsnrDb).toBeLessThan(
        res.sawtoothProfile[i - 1].cumulativeGsnrDb,
      );
      expect(res.sawtoothProfile[i].distanceStartKm).toBeCloseTo(
        res.sawtoothProfile[i - 1].distanceEndKm,
        1,
      );
    }
  });

  it("detects EDFA gain saturation when span loss exceeds 22 dB", () => {
    const res = computeLinkBudget({
      cableLengthKm: 3000,
      repeaterSpacingKm: 130,
      attenuationDbPerKm: 0.25,
      noiseFigureDb: 4.5,
      launchPowerDbm: 0,
      fiberPairs: 12,
      bandMode: "C_BAND",
      spliceMarginDb: 1.0,
    });

    expect(res.spanLossDb).toBeGreaterThan(MAX_EDFA_GAIN_DB);
    expect(res.sawtoothProfile.every((p) => p.gainSaturated)).toBe(true);
    expect(res.sawtoothProfile[res.sawtoothProfile.length - 1].outputPowerDbm).toBeLessThan(
      res.sawtoothProfile[0].outputPowerDbm,
    );
  });

  it("computes realistic propagation latency from refractive index n=1.4682", () => {
    expect(computeOneWayPropagationMs(10000)).toBeCloseTo(48.974, 2);
    expect(computeRoundTripMs(10000, 1)).toBeCloseTo(98.798, 2);
  });

  it.each([
    [21.0, "PCS-64QAM"],
    [16.2, "PCS-16QAM"],
    [12.5, "8QAM"],
    [8.8, "QPSK"],
    [6.1, "BPSK-DEGRADED"],
  ])("selects modulation tier for GSNR %s dB -> %s", (gsnr, expected) => {
    expect(selectModulationFormat(gsnr)).toBe(expected);
  });

  it("computes higher PFE voltage and lower GSNR on 18,450 km Cape cable vs Atlantic", () => {
    const ta = computeBudgetForCable(getCableById("CABLE-TA-NORTH")!);
    const cape = computeBudgetForCable(getCableById("CABLE-CAPE-BYPASS")!);
    expect(cape.powerFeedVoltageKv).toBeGreaterThan(ta.powerFeedVoltageKv);
    expect(cape.terminalGsnrDb).toBeLessThan(ta.terminalGsnrDb);
    expect(cape.roundTripLatencyMs).toBeGreaterThan(ta.roundTripLatencyMs * 3);
  });

  it("builds full catalog summary with 8 hubs and 11 cables", () => {
    const cat = buildCablesCatalog();
    expect(cat.hubs).toHaveLength(8);
    expect(cat.cables).toHaveLength(11);
    expect(cat.totalGlobalCapacityTbps).toBeGreaterThan(3000);
    expect(cat.totalSubseaLengthKm).toBeGreaterThan(70000);
  });

  it.each([
    { cableLengthKm: 50 },
    { cableLengthKm: 35000 },
    { repeaterSpacingKm: 15 },
    { repeaterSpacingKm: 180 },
    { attenuationDbPerKm: 0.05 },
    { noiseFigureDb: 1.5 },
    { launchPowerDbm: 12 },
    { fiberPairs: 0 },
  ])("rejects out-of-range optical parameter %o", (override) => {
    expect(() =>
      computeLinkBudget({
        cableLengthKm: 6000,
        repeaterSpacingKm: 70,
        attenuationDbPerKm: 0.16,
        noiseFigureDb: 4.5,
        launchPowerDbm: 0,
        fiberPairs: 16,
        bandMode: "C_PLUS_L_BAND",
        ...override,
      }),
    ).toThrow(RangeError);
  });
});
