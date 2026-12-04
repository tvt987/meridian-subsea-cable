import { describe, expect, it } from "vitest";
import { getCableById } from "../catalog";
import {
  analyzeFaultReroute,
  computeOtdrLocalization,
  interpolateGeoPosition,
} from "../faultReroute";

describe("FaultRerouteEngine & COTDR Localization", () => {
  it("reroutes Marseille-Mumbai via Cape of Good Hope on Bab el-Mandeb cut", () => {
    const res = analyzeFaultReroute({
      faultCableId: "CABLE-REDSEA-BAB",
      faultDistanceKm: 1620,
      faultType: "ANCHOR_DRAG",
      sourceHubId: "MRS",
      targetHubId: "BOM",
      baselineTrafficTbps: 120,
    });

    expect(res.connectivityRestored).toBe(true);
    expect(res.rerouteStatus).toBe("RESTORED_FULL_CAPACITY");
    expect(res.primaryBaseline.cableIds).toContain("CABLE-REDSEA-BAB");
    expect(res.activeReroute).not.toBeNull();
    expect(res.activeReroute?.primaryCorridor).toBe("CAPE_OF_GOOD_HOPE");
    expect(res.activeReroute?.cableIds).not.toContain("CABLE-REDSEA-BAB");
    expect(res.activeReroute!.latencyDeltaMs).toBeGreaterThan(100);
    expect(res.candidateCorridors.length).toBeGreaterThanOrEqual(2);
  });

  it("reroutes North Atlantic cut via Atlantic-Med South Express", () => {
    const res = analyzeFaultReroute({
      faultCableId: "CABLE-TA-NORTH",
      faultDistanceKm: 2100,
      faultType: "TRAWLER_SNAG",
      sourceHubId: "NY",
      targetHubId: "CRW",
      baselineTrafficTbps: 140,
    });

    expect(res.connectivityRestored).toBe(true);
    expect(res.activeReroute?.cableIds).toContain("CABLE-TA-SOUTH");
    expect(res.activeReroute?.primaryCorridor).toBe("TRANS_ATLANTIC");
    expect(res.activeReroute!.latencyDeltaMs).toBeGreaterThan(10);
    expect(res.activeReroute!.latencyDeltaMs).toBeLessThan(60);
  });

  it("reroutes North Pacific seismic cut via Equatorial Pacific-Guam Bypass", () => {
    const res = analyzeFaultReroute({
      faultCableId: "CABLE-TP-NORTH",
      faultDistanceKm: 2350,
      faultType: "SEISMIC_TURBIDITY",
      sourceHubId: "TYO",
      targetHubId: "LAX",
      baselineTrafficTbps: 120,
    });

    expect(res.connectivityRestored).toBe(true);
    expect(res.activeReroute?.cableIds).toContain("CABLE-TP-SOUTH");
    expect(res.activeReroute?.primaryCorridor).toBe("TRANS_PACIFIC");
  });

  it("forces Trans-Pacific circumnavigation on dual Red Sea + Cape outage", () => {
    const res = analyzeFaultReroute({
      faultCableId: "CABLE-REDSEA-BAB",
      faultDistanceKm: 1620,
      faultType: "ANCHOR_DRAG",
      sourceHubId: "MRS",
      targetHubId: "SGP",
      additionalCutCableIds: ["CABLE-CAPE-BYPASS"],
      baselineTrafficTbps: 100,
    });

    expect(res.connectivityRestored).toBe(true);
    expect(res.activeReroute?.cableIds).not.toContain("CABLE-REDSEA-BAB");
    expect(res.activeReroute?.cableIds).not.toContain("CABLE-CAPE-BYPASS");
    expect(res.activeReroute?.primaryCorridor).toBe("TRANS_PACIFIC");
    expect(res.activeReroute!.roundTripLatencyMs).toBeGreaterThan(240);
  });

  it("reports ISOLATED_NO_BYPASS when all hub exit cables are severed", () => {
    const res = analyzeFaultReroute({
      faultCableId: "CABLE-REDSEA-BAB",
      faultDistanceKm: 500,
      faultType: "ANCHOR_DRAG",
      sourceHubId: "SUZ",
      targetHubId: "BOM",
      additionalCutCableIds: ["CABLE-MED-SUEZ"],
    });

    expect(res.connectivityRestored).toBe(false);
    expect(res.activeReroute).toBeNull();
    expect(res.rerouteStatus).toBe("ISOLATED_NO_BYPASS");
    expect(res.candidateCorridors).toHaveLength(0);
  });

  it("flags RESTORED_CONGESTED when traffic exceeds bypass bottleneck capacity", () => {
    const res = analyzeFaultReroute({
      faultCableId: "CABLE-REDSEA-BAB",
      faultDistanceKm: 1400,
      faultType: "ANCHOR_DRAG",
      sourceHubId: "MRS",
      targetHubId: "BOM",
      baselineTrafficTbps: 900,
    });

    expect(res.connectivityRestored).toBe(true);
    expect(res.rerouteStatus).toBe("RESTORED_CONGESTED");
    expect(res.activeReroute!.capacityHeadroomTbps).toBeLessThan(0);
    expect(res.activeReroute!.postFailoverUtilizationPct).toBeGreaterThan(100);
  });

  it("ranks candidate bypass corridors in strictly non-decreasing RTT order", () => {
    const res = analyzeFaultReroute({
      faultCableId: "CABLE-REDSEA-BAB",
      faultDistanceKm: 1500,
      faultType: "ANCHOR_DRAG",
      sourceHubId: "MRS",
      targetHubId: "BOM",
    });

    expect(res.candidateCorridors.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < res.candidateCorridors.length; i++) {
      expect(res.candidateCorridors[i].roundTripLatencyMs).toBeGreaterThanOrEqual(
        res.candidateCorridors[i - 1].roundTripLatencyMs,
      );
    }
    expect(res.candidateCorridors[0].isActiveReroute).toBe(true);
    expect(res.candidateCorridors[1].isActiveReroute).toBe(false);
  });

  it("defaults source and target hubs to the severed cable endpoints", () => {
    const res = analyzeFaultReroute({
      faultCableId: "CABLE-IO-TRUNK",
      faultDistanceKm: 1800,
      faultType: "ANCHOR_DRAG",
    });

    expect(res.sourceHubId).toBe("BOM");
    expect(res.targetHubId).toBe("SGP");
    expect(res.connectivityRestored).toBe(true);
  });

  it("generates Fresnel reflection spike and noise-floor collapse on anchor break", () => {
    const cable = getCableById("CABLE-REDSEA-BAB")!;
    const otdr = computeOtdrLocalization(cable, 1650, "ANCHOR_DRAG");

    expect(otdr.trace.some((pt) => pt.isFaultEvent)).toBe(true);
    const postBreak = otdr.trace.filter((pt) => pt.distanceKm > 2200);
    expect(postBreak.length).toBeGreaterThan(0);
    expect(postBreak.every((pt) => pt.backscatterDb < -58)).toBe(true);
    expect(otdr.fresnelReflectionDb).toBe(-14.2);
  });

  it("retains degraded backscatter above noise floor for shunt faults", () => {
    const cable = getCableById("CABLE-TA-NORTH")!;
    const otdr = computeOtdrLocalization(cable, 2000, "SHUNT_FAULT");

    const postFault = otdr.trace.filter((pt) => pt.distanceKm > 2500 && pt.distanceKm < 3400);
    expect(postFault.length).toBeGreaterThan(0);
    expect(postFault.every((pt) => pt.backscatterDb > -58)).toBe(true);
    expect(otdr.estimatedLossDb).toBe(14.5);
  });

  it("scales OTDR pulse round-trip time linearly with fault distance", () => {
    const cable = getCableById("CABLE-TA-NORTH")!;
    const near = computeOtdrLocalization(cable, 1000, "ANCHOR_DRAG");
    const far = computeOtdrLocalization(cable, 3000, "ANCHOR_DRAG");

    expect(far.pulseRoundTripMs / near.pulseRoundTripMs).toBeCloseTo(3.0, 2);
    expect(near.pulseRoundTripMs).toBeCloseTo(9.795, 2);
  });

  it("estimates deeper seabed and longer MTTR for seismic trench faults vs anchor drag", () => {
    const cable = getCableById("CABLE-TP-NORTH")!;
    const anchor = computeOtdrLocalization(cable, 4500, "ANCHOR_DRAG");
    const seismic = computeOtdrLocalization(cable, 4500, "SEISMIC_TURBIDITY");

    expect(seismic.depthMetersEstimate).toBeGreaterThan(anchor.depthMetersEstimate);
    expect(seismic.estimatedMttrDays).toBeGreaterThan(anchor.estimatedMttrDays);
  });

  it("handles antimeridian crossing cleanly on Trans-Pacific cables", () => {
    const cable = getCableById("CABLE-TP-NORTH")!;
    const mid = interpolateGeoPosition(cable.waypoints, 0.5);
    expect(mid.lat).toBeGreaterThan(38);
    expect(mid.lat).toBeLessThan(48);
    expect(Math.abs(mid.lon)).toBeGreaterThan(150);
  });

  it("interpolates exact start and end landing station coordinates", () => {
    const cable = getCableById("CABLE-CAPE-BYPASS")!;
    const start = interpolateGeoPosition(cable.waypoints, 0);
    const end = interpolateGeoPosition(cable.waypoints, 1);
    expect(start.lat).toBeCloseTo(50.83, 2);
    expect(start.lon).toBeCloseTo(-4.54, 2);
    expect(end.lat).toBeCloseTo(19.08, 2);
    expect(end.lon).toBeCloseTo(72.82, 2);
  });

  it("throws on invalid cable, out-of-range distance, or identical endpoints", () => {
    expect(() =>
      analyzeFaultReroute({ faultCableId: "UNKNOWN", faultDistanceKm: 100, faultType: "ANCHOR_DRAG" }),
    ).toThrow();
    expect(() =>
      analyzeFaultReroute({ faultCableId: "CABLE-REDSEA-BAB", faultDistanceKm: 9999, faultType: "ANCHOR_DRAG" }),
    ).toThrow(RangeError);
    expect(() =>
      analyzeFaultReroute({
        faultCableId: "CABLE-REDSEA-BAB",
        faultDistanceKm: 1000,
        faultType: "ANCHOR_DRAG",
        sourceHubId: "MRS",
        targetHubId: "MRS",
      }),
    ).toThrow();
  });
});
