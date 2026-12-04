import type {
  FaultRerouteResponse,
  LinkBudgetResponse,
  OutageScenarioComparison,
  PfeProfileResponse,
  ShipDispatchEta,
} from "../engine/types";

interface OutageSitRepPrintableProps {
  budget: LinkBudgetResponse;
  reroute: FaultRerouteResponse;
  pfe: PfeProfileResponse;
  shipEta: ShipDispatchEta;
  scenarios: readonly OutageScenarioComparison[];
  faultActive: boolean;
}

/**
 * Clean declarative A4 Outage SitRep Print/PDF Dossier (activated via @media print
 * and window.print() — zero innerHTML or document.write SAST vectors!).
 */
export default function OutageSitRepPrintable({
  budget,
  reroute,
  pfe,
  shipEta,
  scenarios,
  faultActive,
}: OutageSitRepPrintableProps) {
  return (
    <section className="print-sitrep-dossier" aria-hidden="true">
      <div className="print-header">
        <div>
          <h2>MERIDIAN SUBSEA NOC — OUTAGE SITREP &amp; OPTICAL PROTECTION BRIEF</h2>
          <p>
            Trans-Oceanic DWDM Bathymetry, GN-Model OSNR, COTDR Localization &amp; PFE Power Audit
          </p>
        </div>
        <div className="print-meta">
          <div>Status: {faultActive ? reroute.rerouteStatus : "NOMINAL GLOBAL"}</div>
          <div>Trunk: {budget.cableId} ({budget.cableLengthKm.toLocaleString()} km)</div>
          <div>Classification: SUBSEA NOC OPERATIONS</div>
        </div>
      </div>

      <div className="print-grid">
        <div className="print-box">
          <h3>1. DWDM Optical Link Budget (GN-Model)</h3>
          <p>Spans / EDFA Repeaters: {budget.spanCount} spans / {budget.repeaterCount} EDFAs ({budget.effectiveSpanLengthKm} km avg)</p>
          <p>Launch Power / Analytical P_opt: {budget.launchPowerDbm.toFixed(2)} dBm / {budget.optimalLaunchPowerDbm.toFixed(2)} dBm</p>
          <p>Terminal GSNR / ASE / Kerr NLI: {budget.terminalGsnrDb.toFixed(2)} dB / {budget.terminalAseOsnrDb.toFixed(2)} dB / {budget.terminalNliSnrDb.toFixed(2)} dB</p>
          <p>Modulation / Capacity: {budget.modulationFormat} | {budget.totalCableCapacityTbps.toFixed(2)} Tbps ({budget.fiberPairs} FP {budget.bandMode})</p>
        </div>

        <div className="print-box">
          <h3>2. Double-Ended PFE DC Power Feed</h3>
          <p>Total Trunk Voltage: {pfe.totalSystemVoltageKv.toFixed(2)} kV ({pfe.trunkCurrentAmp.toFixed(2)} A DC)</p>
          <p>Shore A / Shore B Feed: +{pfe.shoreAVoltageKv.toFixed(2)} kV / {pfe.shoreBVoltageKv.toFixed(2)} kV</p>
          <p>Virtual Earth Distance: {pfe.virtualEarthDistanceKm.toFixed(1)} km ({pfe.shuntActive ? "SHUNT ACTIVE" : "SYMMETRIC"})</p>
          <p>Insulation Compliance: {pfe.overvoltageTrip ? "TRIP EXCEEDED" : "WITHIN +/-15 kV LIMIT"}</p>
        </div>

        <div className="print-box">
          <h3>3. COTDR Localization &amp; Cable-Ship Dispatch</h3>
          <p>Fault Event: {reroute.otdr.faultCableId} @ {reroute.otdr.faultDistanceKm.toFixed(1)} km ({reroute.otdr.faultType})</p>
          <p>Coordinates &amp; Depth: {reroute.otdr.faultLat.toFixed(3)} deg, {reroute.otdr.faultLon.toFixed(3)} deg | -{reroute.otdr.depthMetersEstimate.toFixed(0)} m</p>
          <p>Pulse RTT / Fresnel Peak: {reroute.otdr.pulseRoundTripMs.toFixed(4)} ms | {reroute.otdr.fresnelReflectionDb.toFixed(1)} dB</p>
          <p>Assigned Vessel: {shipEta.vessel} ({shipEta.homePort}) | {shipEta.transitDistanceNm} NM | ETA {shipEta.totalEtaDays} d</p>
        </div>
      </div>

      <div className="print-table-wrap">
        <h3>4. Multi-Scenario Optical Outage Resilience Matrix</h3>
        <table>
          <thead>
            <tr>
              <th>Scenario</th>
              <th>Active Path</th>
              <th>RTT (ms)</th>
              <th>Delta (ms)</th>
              <th>Headroom (Tbps)</th>
              <th>Worst GSNR</th>
              <th>Modulation</th>
              <th>MTTR (d)</th>
            </tr>
          </thead>
          <tbody>
            {scenarios.map((s) => (
              <tr key={s.id}>
                <td>{s.labelEn}</td>
                <td>{s.activePathLabel}</td>
                <td>{s.rttMs.toFixed(1)}</td>
                <td>+{s.rttDeltaMs.toFixed(1)}</td>
                <td>{s.survivingHeadroomTbps.toFixed(0)}</td>
                <td>{s.worstGsnrDb.toFixed(2)} dB</td>
                <td>{s.modulationFormat}</td>
                <td>{s.estimatedMttrDays.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
