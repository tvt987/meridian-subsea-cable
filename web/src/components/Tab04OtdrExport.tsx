import { useMemo, useState } from "react";
import { generateNetconfExport } from "../engine/netconfExport";
import type {
  ExportFormat,
  FaultRerouteRequest,
  FaultRerouteResponse,
  LinkBudgetRequest,
} from "../engine/types";
import type { TranslationBundle } from "../i18n/translations";
import OtdrTraceChart from "./OtdrTraceChart";

interface Tab04OtdrExportProps {
  budgetRequest: LinkBudgetRequest;
  faultRequest: FaultRerouteRequest;
  faultReroute: FaultRerouteResponse;
  t: TranslationBundle;
}

export default function Tab04OtdrExport({
  budgetRequest,
  faultRequest,
  faultReroute,
  t,
}: Tab04OtdrExportProps) {
  const [format, setFormat] = useState<ExportFormat>("NETCONF_XML");
  const [embedSwitch, setEmbedSwitch] = useState(true);
  const [copied, setCopied] = useState(false);

  const exportResult = useMemo(
    () =>
      generateNetconfExport({
        cableId: budgetRequest.cableId ?? faultRequest.faultCableId,
        format,
        faultCableId: embedSwitch ? faultRequest.faultCableId : null,
        faultDistanceKm: embedSwitch ? faultRequest.faultDistanceKm : null,
        faultType: faultRequest.faultType,
        sourceHubId: faultReroute.sourceHubId,
        targetHubId: faultReroute.targetHubId,
        repeaterSpacingKm: budgetRequest.repeaterSpacingKm,
        attenuationDbPerKm: budgetRequest.attenuationDbPerKm,
        noiseFigureDb: budgetRequest.noiseFigureDb,
        launchPowerDbm: budgetRequest.launchPowerDbm,
        fiberPairs: budgetRequest.fiberPairs,
        bandMode: budgetRequest.bandMode,
      }),
    [budgetRequest, faultRequest, faultReroute.sourceHubId, faultReroute.targetHubId, format, embedSwitch],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportResult.payload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([exportResult.payload], { type: exportResult.mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = exportResult.filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const otdr = faultReroute.otdr;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{t.otdr.traceTitle}</h2>
            <p className="panel-sub">{t.otdr.traceSub}</p>
          </div>
          <span className="badge badge-crimson">
            {otdr.faultCableId} | {t.faultTypes[otdr.faultType]}
          </span>
        </div>

        <OtdrTraceChart otdr={otdr} t={t} />

        <div className="metrics-mini-grid">
          <div className="metric-tile">
            <span className="metric-tile-label">{t.otdr.faultCoords}</span>
            <span className="metric-tile-val">
              {otdr.faultLat.toFixed(2)}, {otdr.faultLon.toFixed(2)}
            </span>
          </div>
          <div className="metric-tile">
            <span className="metric-tile-label">{t.otdr.pulseRtt}</span>
            <span className="metric-tile-val">{otdr.pulseRoundTripMs.toFixed(2)} ms</span>
          </div>
          <div className="metric-tile">
            <span className="metric-tile-label">{t.otdr.fresnelPeak}</span>
            <span className="metric-tile-val" style={{ color: "#FDA4AF" }}>
              {otdr.fresnelReflectionDb.toFixed(1)} dB
            </span>
          </div>
          <div className="metric-tile">
            <span className="metric-tile-label">{t.otdr.affectedRepeater}</span>
            <span className="metric-tile-val">EDFA #{otdr.affectedRepeaterIndex}</span>
          </div>
          <div className="metric-tile">
            <span className="metric-tile-label">{t.otdr.seabedDepth}</span>
            <span className="metric-tile-val">{otdr.depthMetersEstimate.toFixed(0)} m</span>
          </div>
          <div className="metric-tile">
            <span className="metric-tile-label">{t.otdr.repairVessel}</span>
            <span className="metric-tile-val" style={{ color: "#22D3EE" }}>
              {otdr.repairVessel}
            </span>
          </div>
          <div className="metric-tile">
            <span className="metric-tile-label">{t.otdr.homePort}</span>
            <span className="metric-tile-val">{otdr.repairHomePort}</span>
          </div>
          <div className="metric-tile">
            <span className="metric-tile-label">{t.otdr.estMttr}</span>
            <span className="metric-tile-val" style={{ color: "#FCD34D" }}>
              {otdr.estimatedMttrDays.toFixed(1)} {t.otdr.daysUnit}
            </span>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{t.otdr.exportTitle}</h2>
            <p className="panel-sub">{t.otdr.exportSub}</p>
          </div>
          <div className="format-tabs">
            {(["NETCONF_XML", "OPENCONFIG_JSON", "OTDR_REPORT_JSON"] as ExportFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                className={`preset-btn${format === fmt ? " active" : ""}`}
                style={{ border: "1px solid rgba(6,182,212,0.28)" }}
                onClick={() => setFormat(fmt)}
              >
                {fmt === "NETCONF_XML"
                  ? t.otdr.formatNetconf
                  : fmt === "OPENCONFIG_JSON"
                    ? t.otdr.formatOpenConfig
                    : t.otdr.formatOtdrTicket}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={embedSwitch}
              onChange={(e) => setEmbedSwitch(e.target.checked)}
            />
            <span>{t.otdr.includeFaultSwitch}</span>
          </label>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="action-btn" onClick={handleCopy}>
              {copied ? t.otdr.copiedBtn : t.otdr.copyBtn}
            </button>
            <button type="button" className="action-btn emerald" onClick={handleDownload}>
              {t.otdr.downloadBtn} ({exportResult.filename})
            </button>
          </div>
        </div>

        <pre className="code-viewer" aria-label="Exported OpenConfig payload">
          <code>{exportResult.payload}</code>
        </pre>
      </section>
    </div>
  );
}
