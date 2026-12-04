import { LANDING_HUBS, SUBSEA_CABLES, getCableById } from "./catalog";
import { analyzeFaultReroute, computeOtdrLocalization } from "./faultReroute";
import { computeBudgetForCable, computeLinkBudget, roundAwayFromZero } from "./opticalBudget";
import type {
  ExportNetconfRequest,
  ExportNetconfResponse,
  FaultRerouteResponse,
  LinkBudgetResponse,
  SubseaCable,
} from "./types";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function buildNetconfXml(
  cable: SubseaCable,
  budget: LinkBudgetResponse,
  reroute: FaultRerouteResponse | null,
): string {
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rpc message-id="meridian-opt-3001" xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">',
    "  <edit-config>",
    "    <target><running/></target>",
    "    <config>",
    '      <optical-amplifier xmlns="http://openconfig.net/yang/optical-amplifier">',
    "        <amplifiers>",
    "          <amplifier>",
    `            <name>${escapeXml(cable.id)}-EDFA-CHAIN</name>`,
    "            <config>",
    `              <name>${escapeXml(cable.id)}-EDFA-CHAIN</name>`,
    "              <type>EDFA</type>",
    `              <target-gain>${budget.spanLossDb.toFixed(2)}</target-gain>`,
    "              <target-gain-tilt>0.00</target-gain-tilt>",
    "              <gain-range>LOW_GAIN_RANGE</gain-range>",
    "              <amp-mode>CONSTANT_POWER</amp-mode>",
    `              <target-output-power>${budget.launchPowerDbm.toFixed(2)}</target-output-power>`,
    "              <enabled>true</enabled>",
    "            </config>",
    "            <state>",
    `              <repeater-count>${budget.repeaterCount}</repeater-count>`,
    `              <effective-span-km>${budget.effectiveSpanLengthKm.toFixed(2)}</effective-span-km>`,
    `              <noise-figure-db>${budget.noiseFigureDb.toFixed(2)}</noise-figure-db>`,
    `              <terminal-gsnr-db>${budget.terminalGsnrDb.toFixed(2)}</terminal-gsnr-db>`,
    `              <pfe-voltage-kv>${budget.powerFeedVoltageKv.toFixed(2)}</pfe-voltage-kv>`,
    "            </state>",
    "          </amplifier>",
    "        </amplifiers>",
    "      </optical-amplifier>",
    '      <terminal-device xmlns="http://openconfig.net/yang/terminal-device">',
    "        <operational-modes>",
    "          <mode>",
    `            <mode-id>${escapeXml(budget.modulationFormat)}</mode-id>`,
    `            <band-mode>${budget.bandMode}</band-mode>`,
    `            <channels-per-fiber>${budget.channelsPerFiber}</channels-per-fiber>`,
    `            <fiber-pairs>${budget.fiberPairs}</fiber-pairs>`,
    `            <total-capacity-tbps>${budget.totalCableCapacityTbps.toFixed(2)}</total-capacity-tbps>`,
    "          </mode>",
    "        </operational-modes>",
    "      </terminal-device>",
  ];

  if (reroute?.activeReroute) {
    lines.push(
      '      <optical-protection-switch xmlns="http://meridian-subsea.io/yang/optical-reroute">',
      `        <fault-cable-id>${escapeXml(reroute.otdr.faultCableId)}</fault-cable-id>`,
      `        <fault-distance-km>${reroute.otdr.faultDistanceKm.toFixed(1)}</fault-distance-km>`,
      `        <active-bypass-corridor>${escapeXml(reroute.activeReroute.corridorLabel)}</active-bypass-corridor>`,
      `        <bypass-hub-path>${escapeXml(reroute.activeReroute.hubPath.join(" -> "))}</bypass-hub-path>`,
      `        <bypass-rtt-ms>${reroute.activeReroute.roundTripLatencyMs.toFixed(2)}</bypass-rtt-ms>`,
      `        <latency-delta-ms>${reroute.activeReroute.latencyDeltaMs.toFixed(2)}</latency-delta-ms>`,
      "      </optical-protection-switch>",
    );
  }

  lines.push("    </config>", "  </edit-config>", "</rpc>");
  return lines.join("\n");
}

function buildOpenConfigJson(
  cable: SubseaCable,
  budget: LinkBudgetResponse,
  reroute: FaultRerouteResponse | null,
): string {
  const doc = {
    schema: "openconfig-optical-amplifier:2.0.0",
    cableId: cable.id,
    cableName: cable.name,
    corridor: cable.corridor,
    opticalAmplifier: {
      type: "EDFA",
      repeaterCount: budget.repeaterCount,
      effectiveSpanKm: budget.effectiveSpanLengthKm,
      targetGainDb: budget.spanLossDb,
      noiseFigureDb: budget.noiseFigureDb,
      targetLaunchPowerDbm: budget.launchPowerDbm,
      optimalLaunchPowerDbm: budget.optimalLaunchPowerDbm,
      pfeVoltageKv: budget.powerFeedVoltageKv,
    },
    terminalDevice: {
      bandMode: budget.bandMode,
      channelsPerFiber: budget.channelsPerFiber,
      fiberPairs: budget.fiberPairs,
      modulationFormat: budget.modulationFormat,
      terminalGsnrDb: budget.terminalGsnrDb,
      osnrMarginOverQpskDb: budget.osnrMarginOverQpskDb,
      capacityPerFiberPairTbps: budget.capacityPerFiberPairTbps,
      totalCableCapacityTbps: budget.totalCableCapacityTbps,
      roundTripLatencyMs: budget.roundTripLatencyMs,
    },
    protectionReroute: reroute
      ? {
          rerouteStatus: reroute.rerouteStatus,
          faultCableId: reroute.otdr.faultCableId,
          faultDistanceKm: reroute.otdr.faultDistanceKm,
          activeCorridor: reroute.activeReroute?.corridorLabel ?? null,
          bypassHubs: reroute.activeReroute?.hubPath ?? null,
          bypassCables: reroute.activeReroute?.cableIds ?? null,
          bypassRttMs: reroute.activeReroute?.roundTripLatencyMs ?? null,
          latencyDeltaMs: reroute.activeReroute?.latencyDeltaMs ?? null,
          capacityHeadroomTbps: reroute.activeReroute?.capacityHeadroomTbps ?? null,
        }
      : null,
  };
  return JSON.stringify(doc, null, 2);
}

function buildOtdrReportJson(
  cable: SubseaCable,
  budget: LinkBudgetResponse,
  reroute: FaultRerouteResponse | null,
): string {
  const otdr =
    reroute?.otdr ??
    computeOtdrLocalization(cable, roundAwayFromZero(cable.lengthKm * 0.35, 1), "ANCHOR_DRAG");

  const report = {
    standard: "Telcordia-SR-4731-COTDR-v3",
    cableId: otdr.faultCableId,
    cableName: otdr.faultCableName,
    faultType: otdr.faultType,
    faultDistanceKm: otdr.faultDistanceKm,
    faultCoordinates: { lat: otdr.faultLat, lon: otdr.faultLon },
    pulseRoundTripMs: otdr.pulseRoundTripMs,
    fresnelReflectionDb: otdr.fresnelReflectionDb,
    estimatedLossDb: otdr.estimatedLossDb,
    affectedRepeaterIndex: otdr.affectedRepeaterIndex,
    seabedDepthMeters: otdr.depthMetersEstimate,
    marineRepairDispatch: {
      vessel: otdr.repairVessel,
      homePort: otdr.repairHomePort,
      estimatedMttrDays: otdr.estimatedMttrDays,
      pfeDeEnergizeRequired: true,
    },
    baselineLinkBudget: {
      spanCount: budget.spanCount,
      terminalGsnrDb: budget.terminalGsnrDb,
      totalCableCapacityTbps: budget.totalCableCapacityTbps,
    },
  };
  return JSON.stringify(report, null, 2);
}

export function generateNetconfExport(request: ExportNetconfRequest): ExportNetconfResponse {
  const cable = getCableById(request.cableId);
  if (!cable) {
    throw new Error(`Unknown subsea cable '${request.cableId}'.`);
  }

  const budget = computeLinkBudget({
    cableId: cable.id,
    cableLengthKm: cable.lengthKm,
    repeaterSpacingKm: request.repeaterSpacingKm ?? cable.repeaterSpacingKm,
    attenuationDbPerKm: request.attenuationDbPerKm ?? cable.attenuationDbPerKm,
    noiseFigureDb: request.noiseFigureDb ?? cable.noiseFigureDb,
    launchPowerDbm: request.launchPowerDbm ?? cable.defaultLaunchPowerDbm,
    fiberPairs: request.fiberPairs ?? cable.fiberPairs,
    bandMode: request.bandMode ?? cable.bandMode,
  });

  let reroute: FaultRerouteResponse | null = null;
  if (request.faultCableId) {
    const faultCable = getCableById(request.faultCableId);
    if (!faultCable) {
      throw new Error(`Unknown fault cable '${request.faultCableId}'.`);
    }
    const faultKm = request.faultDistanceKm ?? roundAwayFromZero(faultCable.lengthKm * 0.35, 1);
    reroute = analyzeFaultReroute({
      faultCableId: faultCable.id,
      faultDistanceKm: faultKm,
      faultType: request.faultType ?? "ANCHOR_DRAG",
      sourceHubId: request.sourceHubId,
      targetHubId: request.targetHubId,
    });
  }

  const generatedTimestampUtc = "2026-12-04T00:00:00Z";
  const activeCorridor = reroute?.activeReroute?.corridorLabel ?? cable.corridor;

  switch (request.format) {
    case "NETCONF_XML":
      return {
        format: "NETCONF_XML",
        mimeType: "application/xml",
        filename: `meridian-${cable.id.toLowerCase()}-openconfig.xml`,
        payload: buildNetconfXml(cable, budget, reroute),
        repeaterCount: budget.repeaterCount,
        activeCorridor,
        generatedTimestampUtc,
      };
    case "OPENCONFIG_JSON":
      return {
        format: "OPENCONFIG_JSON",
        mimeType: "application/json",
        filename: `meridian-${cable.id.toLowerCase()}-openconfig.json`,
        payload: buildOpenConfigJson(cable, budget, reroute),
        repeaterCount: budget.repeaterCount,
        activeCorridor,
        generatedTimestampUtc,
      };
    case "OTDR_REPORT_JSON":
      return {
        format: "OTDR_REPORT_JSON",
        mimeType: "application/json",
        filename: `meridian-${cable.id.toLowerCase()}-otdr-ticket.json`,
        payload: buildOtdrReportJson(cable, budget, reroute),
        repeaterCount: budget.repeaterCount,
        activeCorridor,
        generatedTimestampUtc,
      };
    case "GEOJSON_RFC7946":
      return {
        format: "GEOJSON_RFC7946",
        mimeType: "application/geo+json",
        filename: `meridian-${cable.id.toLowerCase()}-topology.geojson`,
        payload: buildGeoJsonRfc7946(cable, reroute),
        repeaterCount: budget.repeaterCount,
        activeCorridor,
        generatedTimestampUtc,
      };
  }
}

function buildGeoJsonRfc7946(
  selectedCable: SubseaCable,
  reroute: FaultRerouteResponse | null,
): string {
  const bypassCableSet = new Set(reroute?.activeReroute?.cableIds ?? []);
  const faultCableId = reroute?.otdr.faultCableId ?? null;

  const features: Array<Record<string, unknown>> = [];

  for (const hub of LANDING_HUBS) {
    features.push({
      type: "Feature",
      id: hub.id,
      properties: {
        kind: "CLS_LANDING_HUB",
        id: hub.id,
        name: hub.name,
        clsCode: hub.clsCode,
        region: hub.region,
        maxPowerFeedKv: hub.maxPowerFeedKv,
      },
      geometry: {
        type: "Point",
        coordinates: [hub.lon, hub.lat],
      },
    });
  }

  for (const c of SUBSEA_CABLES) {
    const b = computeBudgetForCable(c);
    const state =
      faultCableId === c.id ? "SEVERED" : bypassCableSet.has(c.id) ? "BYPASS" : "ACTIVE";
    features.push({
      type: "Feature",
      id: c.id,
      properties: {
        kind: "SUBSEA_DWDM_TRUNK",
        id: c.id,
        name: c.name,
        corridor: c.corridor,
        fromHubId: c.fromHubId,
        toHubId: c.toHubId,
        lengthKm: c.lengthKm,
        fiberPairs: c.fiberPairs,
        repeaterCount: b.repeaterCount,
        nominalCapacityTbps: b.totalCableCapacityTbps,
        nominalGsnrDb: b.terminalGsnrDb,
        powerFeedVoltageKv: b.powerFeedVoltageKv,
        state,
        selected: c.id === selectedCable.id,
      },
      geometry: {
        type: "LineString",
        coordinates: c.waypoints.map((wp) => [wp.lon, wp.lat]),
      },
    });
  }

  if (reroute?.otdr) {
    const otdr = reroute.otdr;
    features.push({
      type: "Feature",
      id: `FAULT-${otdr.faultCableId}`,
      properties: {
        kind: "SUBSEA_FAULT_EVENT",
        faultCableId: otdr.faultCableId,
        faultType: otdr.faultType,
        faultDistanceKm: otdr.faultDistanceKm,
        pulseRoundTripMs: otdr.pulseRoundTripMs,
        seabedDepthMeters: otdr.depthMetersEstimate,
        repairVessel: otdr.repairVessel,
        estimatedMttrDays: otdr.estimatedMttrDays,
      },
      geometry: {
        type: "Point",
        coordinates: [otdr.faultLon, otdr.faultLat],
      },
    });
  }

  return JSON.stringify(
    {
      type: "FeatureCollection",
      name: "Meridian Subsea Global DWDM Optical Topology (RFC 7946)",
      features,
    },
    null,
    2,
  );
}
