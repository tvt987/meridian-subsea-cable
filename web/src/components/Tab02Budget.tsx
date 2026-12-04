import { SUBSEA_CABLES } from "../engine/catalog";
import type { BandMode, LinkBudgetRequest, LinkBudgetResponse } from "../engine/types";
import type { TranslationBundle } from "../i18n/translations";
import OsnrSawtoothChart from "./OsnrSawtoothChart";

interface Tab02BudgetProps {
  request: LinkBudgetRequest;
  budget: LinkBudgetResponse;
  onSelectPresetCable: (cableId: string) => void;
  onUpdateRequest: (patch: Partial<LinkBudgetRequest>) => void;
  t: TranslationBundle;
}

export default function Tab02Budget({
  request,
  budget,
  onSelectPresetCable,
  onUpdateRequest,
  t,
}: Tab02BudgetProps) {
  const anySaturated = budget.sawtoothProfile.some((pt) => pt.gainSaturated);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{t.budget.title}</h2>
            <p className="panel-sub">{t.budget.subtitle}</p>
          </div>
          <span
            className={`badge ${
              budget.healthStatus === "OPTIMAL"
                ? "badge-emerald"
                : budget.healthStatus === "MARGINAL"
                  ? "badge-gold"
                  : "badge-crimson"
            }`}
          >
            {budget.healthStatus} | {budget.modulationFormat}
          </span>
        </div>

        <div className="split-layout">
          {/* Controls Column */}
          <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
            <div className="field-group">
              <label className="field-label-row" htmlFor="budget-cable-select">
                <span>{t.budget.selectCable}</span>
              </label>
              <select
                id="budget-cable-select"
                className="select-input"
                value={request.cableId ?? "CABLE-REDSEA-BAB"}
                onChange={(e) => onSelectPresetCable(e.target.value)}
              >
                {SUBSEA_CABLES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.lengthKm.toLocaleString()} km)
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <span>{t.budget.cableLength}</span>
                <span className="field-value">{request.cableLengthKm.toLocaleString()} km</span>
              </div>
              <input
                type="range"
                className="range-input"
                min={500}
                max={20000}
                step={100}
                value={request.cableLengthKm}
                onChange={(e) => onUpdateRequest({ cableLengthKm: Number(e.target.value) })}
              />
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <span>{t.budget.repeaterSpacing}</span>
                <span className="field-value">{request.repeaterSpacingKm.toFixed(0)} km</span>
              </div>
              <input
                type="range"
                className="range-input"
                min={50}
                max={120}
                step={2}
                value={request.repeaterSpacingKm}
                onChange={(e) => onUpdateRequest({ repeaterSpacingKm: Number(e.target.value) })}
              />
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <span>{t.budget.attenuation}</span>
                <span className="field-value">{request.attenuationDbPerKm.toFixed(3)} dB/km</span>
              </div>
              <input
                type="range"
                className="range-input"
                min={0.14}
                max={0.25}
                step={0.002}
                value={request.attenuationDbPerKm}
                onChange={(e) => onUpdateRequest({ attenuationDbPerKm: Number(e.target.value) })}
              />
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <span>{t.budget.noiseFigure}</span>
                <span className="field-value">{request.noiseFigureDb.toFixed(1)} dB</span>
              </div>
              <input
                type="range"
                className="range-input"
                min={3.5}
                max={7.5}
                step={0.1}
                value={request.noiseFigureDb}
                onChange={(e) => onUpdateRequest({ noiseFigureDb: Number(e.target.value) })}
              />
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <span>{t.budget.launchPower}</span>
                <span className="field-value">
                  {request.launchPowerDbm >= 0 ? "+" : ""}
                  {request.launchPowerDbm.toFixed(2)} dBm
                </span>
              </div>
              <input
                type="range"
                className="range-input"
                min={-4.0}
                max={5.0}
                step={0.1}
                value={request.launchPowerDbm}
                onChange={(e) => onUpdateRequest({ launchPowerDbm: Number(e.target.value) })}
              />
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <span style={{ fontSize: "0.73rem", color: "#92BAC9" }}>
                  {t.budget.optimalHint}{" "}
                  <strong className="mono" style={{ color: "#34D399" }}>
                    {budget.optimalLaunchPowerDbm >= 0 ? "+" : ""}
                    {budget.optimalLaunchPowerDbm.toFixed(2)} dBm
                  </strong>
                </span>
                <button
                  type="button"
                  className="action-btn emerald"
                  style={{ padding: "4px 10px", fontSize: "0.72rem" }}
                  onClick={() => onUpdateRequest({ launchPowerDbm: budget.optimalLaunchPowerDbm })}
                >
                  {t.budget.snapOptimal}
                </button>
              </div>
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <span>{t.budget.fiberPairs}</span>
                <span className="field-value">{request.fiberPairs} FP</span>
              </div>
              <input
                type="range"
                className="range-input"
                min={4}
                max={24}
                step={2}
                value={request.fiberPairs}
                onChange={(e) => onUpdateRequest({ fiberPairs: Number(e.target.value) })}
              />
            </div>

            <div className="field-group">
              <span className="field-label-row">{t.budget.bandMode}</span>
              <div className="segmented-control">
                {(["C_BAND", "C_PLUS_L_BAND"] as BandMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={`seg-btn${request.bandMode === mode ? " active" : ""}`}
                    onClick={() => onUpdateRequest({ bandMode: mode })}
                  >
                    {mode === "C_BAND" ? t.budget.cBandLabel : t.budget.clBandLabel}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Chart & Telemetry Column */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
            <div>
              <h3 className="panel-title" style={{ fontSize: "0.94rem" }}>
                {t.budget.chartTitle}
              </h3>
              <p className="panel-sub">{t.budget.chartSub}</p>
            </div>

            {anySaturated && <div className="warn-banner">{t.budget.gainSaturatedWarn}</div>}

            <OsnrSawtoothChart budget={budget} t={t} />

            <div className="metrics-mini-grid">
              <div className="metric-tile">
                <span className="metric-tile-label">{t.budget.metricAse}</span>
                <span className="metric-tile-val">{budget.terminalAseOsnrDb.toFixed(2)} dB</span>
              </div>
              <div className="metric-tile">
                <span className="metric-tile-label">{t.budget.metricNli}</span>
                <span className="metric-tile-val">{budget.terminalNliSnrDb.toFixed(2)} dB</span>
              </div>
              <div className="metric-tile">
                <span className="metric-tile-label">{t.budget.metricGsnr}</span>
                <span className="metric-tile-val" style={{ color: "#34D399" }}>
                  {budget.terminalGsnrDb.toFixed(2)} dB
                </span>
              </div>
              <div className="metric-tile">
                <span className="metric-tile-label">{t.budget.metricModulation}</span>
                <span className="metric-tile-val" style={{ color: "#22D3EE" }}>
                  {budget.modulationFormat}
                </span>
              </div>
              <div className="metric-tile">
                <span className="metric-tile-label">{t.budget.metricSpectralEff}</span>
                <span className="metric-tile-val">{budget.spectralEfficiencyBitsPerHz.toFixed(2)} b/s/Hz</span>
              </div>
              <div className="metric-tile">
                <span className="metric-tile-label">{t.budget.metricPerChannel}</span>
                <span className="metric-tile-val">{budget.capacityPerChannelGbps.toFixed(1)} Gbps</span>
              </div>
              <div className="metric-tile">
                <span className="metric-tile-label">{t.budget.metricPerPair}</span>
                <span className="metric-tile-val">{budget.capacityPerFiberPairTbps.toFixed(2)} Tbps</span>
              </div>
              <div className="metric-tile">
                <span className="metric-tile-label">{t.budget.metricTotalCap}</span>
                <span className="metric-tile-val" style={{ color: "#34D399" }}>
                  {budget.totalCableCapacityTbps.toFixed(1)} Tbps
                </span>
              </div>
              <div className="metric-tile">
                <span className="metric-tile-label">{t.budget.metricSpanLoss}</span>
                <span className="metric-tile-val">
                  {budget.spanLossDb.toFixed(2)} dB ({budget.repeaterCount}x)
                </span>
              </div>
              <div className="metric-tile">
                <span className="metric-tile-label">{t.budget.metricOneWay}</span>
                <span className="metric-tile-val">
                  {budget.oneWayLatencyMs.toFixed(1)} / {budget.roundTripLatencyMs.toFixed(1)} ms
                </span>
              </div>
              <div className="metric-tile">
                <span className="metric-tile-label">{t.budget.metricPfe}</span>
                <span className="metric-tile-val" style={{ color: "#FCD34D" }}>
                  {budget.powerFeedVoltageKv.toFixed(2)} kV
                </span>
              </div>
              <div className="metric-tile">
                <span className="metric-tile-label">{t.budget.metricHealth}</span>
                <span className="metric-tile-val">+{budget.osnrMarginOverQpskDb.toFixed(2)} dB</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
