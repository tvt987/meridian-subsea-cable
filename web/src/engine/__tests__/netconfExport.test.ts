import { describe, expect, it } from "vitest";
import { generateNetconfExport } from "../netconfExport";

describe("NetconfExportEngine", () => {
  it("generates RFC 6241 NETCONF XML without protection switch when no fault is attached", () => {
    const res = generateNetconfExport({
      cableId: "CABLE-TA-NORTH",
      format: "NETCONF_XML",
    });

    expect(res.format).toBe("NETCONF_XML");
    expect(res.mimeType).toBe("application/xml");
    expect(res.filename).toBe("meridian-cable-ta-north-openconfig.xml");
    expect(res.payload).toContain('xmlns="urn:ietf:params:xml:ns:netconf:base:1.0"');
    expect(res.payload).toContain("CABLE-TA-NORTH-EDFA-CHAIN");
    expect(res.payload).not.toContain("optical-protection-switch");
  });

  it("embeds optical-protection-switch XML when Red Sea cut reroute is active", () => {
    const res = generateNetconfExport({
      cableId: "CABLE-REDSEA-BAB",
      format: "NETCONF_XML",
      faultCableId: "CABLE-REDSEA-BAB",
      faultDistanceKm: 1580,
      faultType: "ANCHOR_DRAG",
      sourceHubId: "MRS",
      targetHubId: "BOM",
    });

    expect(res.payload).toContain("optical-protection-switch");
    expect(res.payload).toContain("Cape of Good Hope");
    expect(res.payload).toContain("<fault-distance-km>1580.0</fault-distance-km>");
    expect(res.activeCorridor).toContain("Cape of Good Hope");
  });

  it("generates parseable OpenConfig JSON with parameter overrides", () => {
    const res = generateNetconfExport({
      cableId: "CABLE-TP-NORTH",
      format: "OPENCONFIG_JSON",
      repeaterSpacingKm: 65,
      noiseFigureDb: 4.2,
      fiberPairs: 20,
      bandMode: "C_BAND",
    });

    expect(res.mimeType).toBe("application/json");
    const parsed = JSON.parse(res.payload);
    expect(parsed.cableId).toBe("CABLE-TP-NORTH");
    expect(parsed.opticalAmplifier.noiseFigureDb).toBe(4.2);
    expect(parsed.terminalDevice.fiberPairs).toBe(20);
    expect(parsed.terminalDevice.bandMode).toBe("C_BAND");
  });

  it("includes protectionReroute block in OpenConfig JSON when fault is provided", () => {
    const res = generateNetconfExport({
      cableId: "CABLE-REDSEA-BAB",
      format: "OPENCONFIG_JSON",
      faultCableId: "CABLE-REDSEA-BAB",
      faultDistanceKm: 1450,
      sourceHubId: "MRS",
      targetHubId: "BOM",
    });

    const parsed = JSON.parse(res.payload);
    expect(parsed.protectionReroute.rerouteStatus).toBe("RESTORED_FULL_CAPACITY");
    expect(parsed.protectionReroute.faultCableId).toBe("CABLE-REDSEA-BAB");
  });

  it("generates valid Telcordia-inspired COTDR marine repair ticket JSON", () => {
    const res = generateNetconfExport({
      cableId: "CABLE-TP-NORTH",
      format: "OTDR_REPORT_JSON",
      faultCableId: "CABLE-TP-NORTH",
      faultDistanceKm: 2400,
      faultType: "SEISMIC_TURBIDITY",
    });

    expect(res.filename).toBe("meridian-cable-tp-north-otdr-ticket.json");
    const parsed = JSON.parse(res.payload);
    expect(parsed.standard).toBe("Telcordia-SR-4731-COTDR-v3");
    expect(parsed.faultType).toBe("SEISMIC_TURBIDITY");
    expect(parsed.faultDistanceKm).toBe(2400);
    expect(parsed.marineRepairDispatch.pfeDeEnergizeRequired).toBe(true);
  });

  it("generates default COTDR report even without explicit faultCableId", () => {
    const res = generateNetconfExport({
      cableId: "CABLE-TA-NORTH",
      format: "OTDR_REPORT_JSON",
    });

    const parsed = JSON.parse(res.payload);
    expect(parsed.cableId).toBe("CABLE-TA-NORTH");
    expect(parsed.faultDistanceKm).toBeGreaterThan(1000);
  });

  it("throws when cableId or faultCableId is unknown", () => {
    expect(() =>
      generateNetconfExport({ cableId: "BAD-CABLE", format: "NETCONF_XML" }),
    ).toThrow();
    expect(() =>
      generateNetconfExport({
        cableId: "CABLE-TA-NORTH",
        format: "NETCONF_XML",
        faultCableId: "BAD-FAULT",
      }),
    ).toThrow();
  });
});
