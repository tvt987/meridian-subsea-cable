import { startTransition, useDeferredValue, useMemo, useState } from "react";
import { LANDING_HUBS, SUBSEA_CABLES, getCableById } from "../engine/catalog";
import { generateNetconfExport } from "../engine/netconfExport";
import { computeLaunchPowerSweep } from "../engine/opticalBudget";
import {
  buildThreeScenarioResilienceComparator,
  computeCableShipDispatchEta,
} from "../engine/resilienceEngine";
import type {
  BandMode,
  ExportFormat,
  FaultRerouteRequest,
  FaultRerouteResponse,
  FaultType,
  LinkBudgetRequest,
  LinkBudgetResponse,
  Locale,
  PfeProfileRequest,
  PfeProfileResponse,
} from "../engine/types";
import type { TranslationBundle } from "../i18n/translations";
import GnConcavityChart from "./GnConcavityChart";
import OsnrSawtoothChart from "./OsnrSawtoothChart";
import OtdrTraceChart from "./OtdrTraceChart";
import OutageSitRepPrintable from "./OutageSitRepPrintable";
import PfeVoltageChart from "./PfeVoltageChart";
import RerouteComparisonChart from "./RerouteComparisonChart";

export type WorkbenchDrawerTab = "optical" | "otdr" | "pfe" | "resilience" | "export";

export interface SubseaWorkbenchDrawerProps {
  activeTab: WorkbenchDrawerTab;
  onSelectTab: (tab: WorkbenchDrawerTab) => void;
  onClose: () => void;
  locale: Locale;
  budgetRequest: LinkBudgetRequest;
  budget: LinkBudgetResponse;
  onSelectPresetCable: (cableId: string) => void;
  onUpdateBudgetRequest: (patch: Partial<LinkBudgetRequest>) => void;
  faultActive: boolean;
  faultRequest: FaultRerouteRequest;
  faultReroute: FaultRerouteResponse;
  onUpdateFaultRequest: (patch: Partial<FaultRerouteRequest>) => void;
  pfeRequest: PfeProfileRequest;
  pfeProfile: PfeProfileResponse;
  onUpdatePfeRequest: (patch: Partial<PfeProfileRequest>) => void;
  t: TranslationBundle;
}

const FAULT_TYPES: readonly FaultType[] = [
  "ANCHOR_DRAG",
  "TRAWLER_SNAG",
  "SEISMIC_TURBIDITY",
  "SHUNT_FAULT",
];

export default function SubseaWorkbenchDrawer({
  activeTab,
  onSelectTab,
  onClose,
  locale,
  budgetRequest,
  budget,
  onSelectPresetCable,
  onUpdateBudgetRequest,
  faultActive,
  faultRequest,
  faultReroute,
  onUpdateFaultRequest,
  pfeRequest,
  pfeProfile,
  onUpdatePfeRequest,
  t,
}: SubseaWorkbenchDrawerProps) {
  const [exportFormat, setExportFormat] = useState<ExportFormat>("NETCONF_XML");
  const [embedFaultSwitch, setEmbedFaultSwitch] = useState(true);
  const [copied, setCopied] = useState(false);

  const deferredBudgetRequest = useDeferredValue(budgetRequest);
  const deferredFaultRequest = useDeferredValue(faultRequest);
  const deferredFaultReroute = useDeferredValue(faultReroute);
  const deferredExportFormat = useDeferredValue(exportFormat);

  const sweep = useMemo(
    () => computeLaunchPowerSweep(deferredBudgetRequest),
    [deferredBudgetRequest],
  );
  const shipEta = useMemo(
    () => computeCableShipDispatchEta(deferredFaultReroute),
    [deferredFaultReroute],
  );
  const scenarios = useMemo(
    () => buildThreeScenarioResilienceComparator(deferredFaultRequest, deferredFaultReroute),
    [deferredFaultRequest, deferredFaultReroute],
  );

  const faultCable = getCableById(faultRequest.faultCableId) ?? SUBSEA_CABLES[4];

  const artifact = useMemo(
    () =>
      generateNetconfExport({
        cableId: deferredBudgetRequest.cableId ?? "CABLE-REDSEA-BAB",
        format: deferredExportFormat,
        faultCableId: embedFaultSwitch ? deferredFaultRequest.faultCableId : null,
        faultDistanceKm: deferredFaultRequest.faultDistanceKm,
        faultType: deferredFaultRequest.faultType,
        sourceHubId: deferredFaultRequest.sourceHubId,
        targetHubId: deferredFaultRequest.targetHubId,
        repeaterSpacingKm: deferredBudgetRequest.repeaterSpacingKm,
        attenuationDbPerKm: deferredBudgetRequest.attenuationDbPerKm,
        noiseFigureDb: deferredBudgetRequest.noiseFigureDb,
        launchPowerDbm: deferredBudgetRequest.launchPowerDbm,
        fiberPairs: deferredBudgetRequest.fiberPairs,
        bandMode: deferredBudgetRequest.bandMode,
      }),
    [deferredBudgetRequest, embedFaultSwitch, deferredExportFormat, deferredFaultRequest],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.payload);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([artifact.payload], { type: artifact.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = artifact.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintSitRep = () => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  };

  const isSaturated = budget.sawtoothProfile.some((p) => p.gainSaturated);
  const shuntEnabled = pfeRequest.shuntFaultDistanceKm !== null && pfeRequest.shuntFaultDistanceKm !== undefined;

  return (
    <>
      <aside
        className="workbench-drawer"
        aria-label="Subsea Optical Physics Workbench"
        data-testid="subsea-workbench-drawer"
      >
        <div className="drawer-header">
          <div className="drawer-tabs" role="tablist">
            {(
              [
                ["optical", t.drawer.opticalTab],
                ["otdr", t.drawer.otdrTab],
                ["pfe", t.drawer.pfeTab],
                ["resilience", t.drawer.resilienceTab],
                ["export", t.drawer.exportTab],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                className={`drawer-tab-btn${activeTab === key ? " active" : ""}`}
                data-drawer-tab={key}
                onClick={() => onSelectTab(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="drawer-close-btn"
            onClick={onClose}
            aria-label={t.drawer.closeDrawer}
          >
            x
          </button>
        </div>

        <div className="drawer-body">
          {/* MODULE 1: CASCADED EDFA ASE + GN-MODEL KERR NLI LAB */}
          {activeTab === "optical" && (
            <div className="drawer-section">
              <div className="drawer-section-head">
                <h3>{t.budget.title}</h3>
                <p>{t.budget.subtitle}</p>
              </div>

              <div className="drawer-field">
                <label htmlFor="wb-cable-select">{t.budget.selectCable}</label>
                <select
                  id="wb-cable-select"
                  className="wb-select"
                  value={budgetRequest.cableId ?? "CABLE-REDSEA-BAB"}
                  onChange={(e) => onSelectPresetCable(e.target.value)}
                >
                  {SUBSEA_CABLES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id} ({c.fromHubId}-{c.toHubId}, {c.lengthKm.toLocaleString()} km)
                    </option>
                  ))}
                </select>
              </div>

              {/* P_ch Launch Power Slider (live coupled to 3D optical glow & Kerr NLI!) */}
              <div className="drawer-slider-card">
                <div className="slider-head">
                  <label htmlFor="wb-launch-power">{t.budget.launchPower}</label>
                  <strong className="mono accent-cyan">
                    {budgetRequest.launchPowerDbm >= 0 ? "+" : ""}
                    {budgetRequest.launchPowerDbm.toFixed(2)} dBm
                  </strong>
                </div>
                <input
                  id="wb-launch-power"
                  data-testid="launch-power-slider"
                  type="range"
                  min={-6}
                  max={6}
                  step={0.1}
                  value={budgetRequest.launchPowerDbm}
                  onChange={(e) => onUpdateBudgetRequest({ launchPowerDbm: Number(e.target.value) })}
                />
                <div className="optimal-row">
                  <span className="mono">
                    {t.budget.optimalHint} {budget.optimalLaunchPowerDbm.toFixed(2)} dBm
                  </span>
                  <button
                    type="button"
                    className="pill-action-btn"
                    onClick={() => onUpdateBudgetRequest({ launchPowerDbm: budget.optimalLaunchPowerDbm })}
                  >
                    {t.budget.snapOptimal}
                  </button>
                </div>
              </div>

              <GnConcavityChart sweep={sweep} budget={budget} title={t.drawer.gnCurveTitle} />

              <div className="drawer-grid-2">
                <div className="drawer-slider-mini">
                  <div className="slider-head">
                    <span>{t.budget.repeaterSpacing}</span>
                    <strong className="mono">{budgetRequest.repeaterSpacingKm} km</strong>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={120}
                    step={2}
                    value={budgetRequest.repeaterSpacingKm}
                    onChange={(e) => onUpdateBudgetRequest({ repeaterSpacingKm: Number(e.target.value) })}
                  />
                </div>
                <div className="drawer-slider-mini">
                  <div className="slider-head">
                    <span>{t.budget.attenuation}</span>
                    <strong className="mono">{budgetRequest.attenuationDbPerKm.toFixed(3)}</strong>
                  </div>
                  <input
                    type="range"
                    min={0.14}
                    max={0.28}
                    step={0.002}
                    value={budgetRequest.attenuationDbPerKm}
                    onChange={(e) => onUpdateBudgetRequest({ attenuationDbPerKm: Number(e.target.value) })}
                  />
                </div>
                <div className="drawer-slider-mini">
                  <div className="slider-head">
                    <span>{t.budget.noiseFigure}</span>
                    <strong className="mono">{budgetRequest.noiseFigureDb.toFixed(1)} dB</strong>
                  </div>
                  <input
                    type="range"
                    min={3.2}
                    max={8.0}
                    step={0.1}
                    value={budgetRequest.noiseFigureDb}
                    onChange={(e) => onUpdateBudgetRequest({ noiseFigureDb: Number(e.target.value) })}
                  />
                </div>
                <div className="drawer-slider-mini">
                  <div className="slider-head">
                    <span>{t.budget.fiberPairs}</span>
                    <strong className="mono">{budgetRequest.fiberPairs} FP</strong>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={32}
                    step={2}
                    value={budgetRequest.fiberPairs}
                    onChange={(e) => onUpdateBudgetRequest({ fiberPairs: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="band-switch-row">
                {(["C_BAND", "C_PLUS_L_BAND"] as const).map((bm: BandMode) => (
                  <button
                    key={bm}
                    type="button"
                    className={`band-pill${budgetRequest.bandMode === bm ? " active" : ""}`}
                    onClick={() => onUpdateBudgetRequest({ bandMode: bm })}
                  >
                    {bm === "C_BAND" ? t.budget.cBandLabel : t.budget.clBandLabel}
                  </button>
                ))}
              </div>

              {isSaturated && <div className="warn-banner">{t.budget.gainSaturatedWarn}</div>}

              <div className="metric-grid-compact">
                <div className="m-tile">
                  <span>{t.budget.metricGsnr}</span>
                  <strong className="mono accent-emerald">{budget.terminalGsnrDb.toFixed(2)} dB</strong>
                </div>
                <div className="m-tile">
                  <span>{t.budget.metricModulation}</span>
                  <strong className="mono accent-gold">{budget.modulationFormat}</strong>
                </div>
                <div className="m-tile">
                  <span>{t.budget.metricTotalCap}</span>
                  <strong className="mono accent-cyan">{budget.totalCableCapacityTbps.toFixed(1)} Tbps</strong>
                </div>
                <div className="m-tile">
                  <span>{t.budget.metricAse} / NLI</span>
                  <strong className="mono">
                    {budget.terminalAseOsnrDb.toFixed(1)} / {budget.terminalNliSnrDb.toFixed(1)} dB
                  </strong>
                </div>
              </div>

              <OsnrSawtoothChart budget={budget} t={t} />
            </div>
          )}

          {/* MODULE 2: LIVE COTDR RAYLEIGH BACKSCATTER & FRESNEL FAULT SCOPE */}
          {activeTab === "otdr" && (
            <div className="drawer-section">
              <div className="drawer-section-head">
                <h3>{t.otdr.traceTitle}</h3>
                <p>{t.otdr.traceSub}</p>
              </div>

              <div className="drawer-grid-2">
                <div className="drawer-field">
                  <label htmlFor="otdr-cable">{t.reroute.faultCable}</label>
                  <select
                    id="otdr-cable"
                    className="wb-select"
                    value={faultRequest.faultCableId}
                    onChange={(e) => {
                      const next = getCableById(e.target.value);
                      if (!next) return;
                      onUpdateFaultRequest({
                        faultCableId: next.id,
                        faultDistanceKm: Math.round(next.lengthKm * 0.35),
                        sourceHubId: next.fromHubId,
                        targetHubId: next.toHubId,
                      });
                    }}
                  >
                    {SUBSEA_CABLES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.id}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="drawer-field">
                  <label htmlFor="otdr-type">{t.reroute.faultType}</label>
                  <select
                    id="otdr-type"
                    className="wb-select"
                    value={faultRequest.faultType}
                    onChange={(e) => onUpdateFaultRequest({ faultType: e.target.value as FaultType })}
                  >
                    {FAULT_TYPES.map((ft) => (
                      <option key={ft} value={ft}>
                        {t.faultTypes[ft]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="drawer-slider-card">
                <div className="slider-head">
                  <label htmlFor="otdr-dist-slider">{t.reroute.faultDistance}</label>
                  <strong className="mono accent-crimson">
                    {faultRequest.faultDistanceKm.toFixed(0)} / {faultCable.lengthKm.toFixed(0)} km
                  </strong>
                </div>
                <input
                  id="otdr-dist-slider"
                  data-testid="otdr-distance-slider"
                  type="range"
                  min={80}
                  max={Math.max(200, Math.round(faultCable.lengthKm - 80))}
                  step={20}
                  value={Math.min(faultCable.lengthKm - 80, faultRequest.faultDistanceKm)}
                  onChange={(e) => onUpdateFaultRequest({ faultDistanceKm: Number(e.target.value) })}
                />
              </div>

              <OtdrTraceChart otdr={faultReroute.otdr} t={t} />

              <div className="metric-grid-compact">
                <div className="m-tile">
                  <span>{t.otdr.pulseRtt}</span>
                  <strong className="mono accent-cyan">
                    {faultReroute.otdr.pulseRoundTripMs.toFixed(4)} ms
                  </strong>
                </div>
                <div className="m-tile">
                  <span>{t.otdr.fresnelPeak}</span>
                  <strong className="mono accent-crimson">
                    {faultReroute.otdr.fresnelReflectionDb.toFixed(1)} dB
                  </strong>
                </div>
                <div className="m-tile">
                  <span>{t.otdr.affectedRepeater}</span>
                  <strong className="mono">EDFA #{faultReroute.otdr.affectedRepeaterIndex}</strong>
                </div>
                <div className="m-tile">
                  <span>{t.otdr.seabedDepth}</span>
                  <strong className="mono accent-gold">
                    -{faultReroute.otdr.depthMetersEstimate.toFixed(0)} m
                  </strong>
                </div>
                <div className="m-tile">
                  <span>{t.otdr.faultCoords}</span>
                  <strong className="mono">
                    {faultReroute.otdr.faultLat.toFixed(2)}, {faultReroute.otdr.faultLon.toFixed(2)}
                  </strong>
                </div>
                <div className="m-tile">
                  <span>{t.otdr.repairVessel}</span>
                  <strong className="mono">{faultReroute.otdr.repairVessel}</strong>
                </div>
              </div>
            </div>
          )}

          {/* MODULE 3: DOUBLE-ENDED PFE (+/-15 kV) SYMMETRY & SHUNT-FAULT SIMULATOR */}
          {activeTab === "pfe" && (
            <div className="drawer-section">
              <div className="drawer-section-head">
                <h3>{t.drawer.pfeTitle}</h3>
                <p>{t.drawer.pfeSub}</p>
              </div>

              <PfeVoltageChart pfe={pfeProfile} title={t.drawer.pfeChartTitle} />

              {pfeProfile.overvoltageTrip && <div className="warn-banner">{t.drawer.pfeTripWarn}</div>}

              <div className="drawer-grid-2">
                <div className="drawer-slider-mini">
                  <div className="slider-head">
                    <span>{t.drawer.pfeCurrent}</span>
                    <strong className="mono">{(pfeRequest.trunkCurrentAmp ?? 0.95).toFixed(2)} A</strong>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.6}
                    step={0.05}
                    value={pfeRequest.trunkCurrentAmp ?? 0.95}
                    onChange={(e) => onUpdatePfeRequest({ trunkCurrentAmp: Number(e.target.value) })}
                  />
                </div>
                <div className="drawer-slider-mini">
                  <div className="slider-head">
                    <span>{t.drawer.pfeResistance}</span>
                    <strong className="mono">{(pfeRequest.conductorOhmPerKm ?? 0.92).toFixed(2)}</strong>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.4}
                    step={0.02}
                    value={pfeRequest.conductorOhmPerKm ?? 0.92}
                    onChange={(e) => onUpdatePfeRequest({ conductorOhmPerKm: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="drawer-slider-card">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={shuntEnabled}
                    onChange={(e) =>
                      onUpdatePfeRequest({
                        shuntFaultDistanceKm: e.target.checked
                          ? Math.round(pfeProfile.cableLengthKm * 0.28)
                          : null,
                      })
                    }
                  />
                  <span>{t.drawer.pfeShuntEnable}</span>
                </label>

                {shuntEnabled && (
                  <>
                    <div className="slider-head" style={{ marginTop: 8 }}>
                      <span>{t.drawer.pfeShuntDist}</span>
                      <strong className="mono accent-crimson">
                        {(pfeRequest.shuntFaultDistanceKm ?? 0).toFixed(0)} km
                      </strong>
                    </div>
                    <input
                      type="range"
                      min={120}
                      max={Math.max(200, Math.round(pfeProfile.cableLengthKm - 120))}
                      step={40}
                      value={pfeRequest.shuntFaultDistanceKm ?? Math.round(pfeProfile.cableLengthKm * 0.28)}
                      onChange={(e) =>
                        onUpdatePfeRequest({ shuntFaultDistanceKm: Number(e.target.value) })
                      }
                    />
                  </>
                )}
              </div>

              <div className="metric-grid-compact">
                <div className="m-tile">
                  <span>{t.drawer.pfeShoreA}</span>
                  <strong className="mono accent-cyan">
                    +{pfeProfile.shoreAVoltageKv.toFixed(2)} kV ({pfeProfile.shoreAUtilizationPct.toFixed(0)}%)
                  </strong>
                </div>
                <div className="m-tile">
                  <span>{t.drawer.pfeShoreB}</span>
                  <strong className={`mono ${pfeProfile.overvoltageTrip ? "accent-crimson" : "accent-gold"}`}>
                    {pfeProfile.shoreBVoltageKv.toFixed(2)} kV ({pfeProfile.shoreBUtilizationPct.toFixed(0)}%)
                  </strong>
                </div>
                <div className="m-tile">
                  <span>{t.drawer.pfeTotalKv}</span>
                  <strong className="mono">{pfeProfile.totalSystemVoltageKv.toFixed(2)} kV</strong>
                </div>
                <div className="m-tile">
                  <span>{t.drawer.pfeVirtualEarth}</span>
                  <strong className="mono">{pfeProfile.virtualEarthDistanceKm.toFixed(0)} km</strong>
                </div>
              </div>
            </div>
          )}

          {/* MODULE 4: CABLE-SHIP DISPATCH ETA & 3-SCENARIO OUTAGE RESILIENCE COMPARATOR */}
          {activeTab === "resilience" && (
            <div className="drawer-section">
              <div className="drawer-section-head">
                <h3>{t.drawer.resilienceTitle}</h3>
                <p>{t.drawer.resilienceSub}</p>
              </div>

              <div className="drawer-grid-2">
                <div className="drawer-field">
                  <label htmlFor="res-src">{t.reroute.sourceHub}</label>
                  <select
                    id="res-src"
                    className="wb-select"
                    value={faultRequest.sourceHubId ?? faultReroute.sourceHubId}
                    onChange={(e) => {
                      if (e.target.value !== (faultRequest.targetHubId ?? faultReroute.targetHubId)) {
                        onUpdateFaultRequest({ sourceHubId: e.target.value });
                      }
                    }}
                  >
                    {LANDING_HUBS.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.id} — {h.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="drawer-field">
                  <label htmlFor="res-dst">{t.reroute.targetHub}</label>
                  <select
                    id="res-dst"
                    className="wb-select"
                    value={faultRequest.targetHubId ?? faultReroute.targetHubId}
                    onChange={(e) => {
                      if (e.target.value !== (faultRequest.sourceHubId ?? faultReroute.sourceHubId)) {
                        onUpdateFaultRequest({ targetHubId: e.target.value });
                      }
                    }}
                  >
                    {LANDING_HUBS.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.id} — {h.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Cable-Ship Dispatch ETA Telemetry */}
              <div className="ship-eta-card">
                <div className="ship-eta-head">
                  <strong>{shipEta.vessel}</strong>
                  <span className="mono accent-gold">{shipEta.homePort}</span>
                </div>
                <div className="ship-eta-grid">
                  <div>
                    <span>{t.drawer.transitDist}</span>
                    <strong className="mono">{shipEta.transitDistanceNm} NM</strong>
                  </div>
                  <div>
                    <span>{t.drawer.mobilization}</span>
                    <strong className="mono">{shipEta.mobilizationHours}h</strong>
                  </div>
                  <div>
                    <span>{t.drawer.rovSplice}</span>
                    <strong className="mono">{shipEta.rovGrapnelSpliceHours}h</strong>
                  </div>
                  <div>
                    <span>{t.drawer.totalEta}</span>
                    <strong className="mono accent-emerald">{shipEta.totalEtaDays}d</strong>
                  </div>
                </div>
              </div>

              <RerouteComparisonChart reroute={faultReroute} t={t} />

              {/* 3-Scenario Side-by-Side Outage Resilience Comparator */}
              <div className="scenario-comp-list">
                <h4>{t.drawer.scenarioMatrixTitle}</h4>
                {scenarios.map((sc) => (
                  <div key={sc.id} className={`scenario-comp-row status-${sc.status.toLowerCase()}`}>
                    <div className="sc-row-top">
                      <strong>{locale === "vi" ? sc.labelVi : sc.labelEn}</strong>
                      <span className="mono sc-path">{sc.activePathLabel}</span>
                    </div>
                    <div className="sc-row-metrics mono">
                      <span>RTT {sc.rttMs.toFixed(0)}ms (+{sc.rttDeltaMs.toFixed(0)})</span>
                      <span>{sc.modulationFormat}</span>
                      <span>+{sc.survivingHeadroomTbps.toFixed(0)} Tbps</span>
                      <span>{t.drawer.slaExposure} ${sc.slaExposureUsdMillion.toFixed(2)}M</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* MODULE 5: OPENCONFIG / NETCONF XML + RFC 7946 GEOJSON + A4 SITREP PDF */}
          {activeTab === "export" && (
            <div className="drawer-section">
              <div className="drawer-section-head">
                <h3>{t.otdr.exportTitle}</h3>
                <p>{t.otdr.exportSub}</p>
              </div>

              <div className="export-format-grid">
                {(
                  [
                    ["NETCONF_XML", t.otdr.formatNetconf],
                    ["OPENCONFIG_JSON", t.otdr.formatOpenConfig],
                    ["GEOJSON_RFC7946", t.drawer.formatGeoJson],
                    ["OTDR_REPORT_JSON", t.otdr.formatOtdrTicket],
                  ] as const
                ).map(([fmt, label]) => (
                  <button
                    key={fmt}
                    type="button"
                    className={`format-pill${exportFormat === fmt ? " active" : ""}`}
                    onClick={() => startTransition(() => setExportFormat(fmt))}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={embedFaultSwitch}
                  onChange={(e) => setEmbedFaultSwitch(e.target.checked)}
                />
                <span>{t.otdr.includeFaultSwitch}</span>
              </label>

              <div className="export-actions-row">
                <button type="button" className="btn-primary-sm" onClick={handleCopy}>
                  {copied ? t.otdr.copiedBtn : t.otdr.copyBtn}
                </button>
                <button type="button" className="btn-outline-sm" onClick={handleDownload}>
                  {t.otdr.downloadBtn}
                </button>
                <button type="button" className="btn-gold-sm" onClick={handlePrintSitRep}>
                  {t.drawer.printSitRepBtn}
                </button>
              </div>

              <div className="payload-meta mono">
                <span>{artifact.filename}</span>
                <span>{artifact.mimeType}</span>
              </div>

              <pre className="code-preview-box mono">{artifact.payload}</pre>
            </div>
          )}
        </div>
      </aside>

      <OutageSitRepPrintable
        budget={budget}
        reroute={faultReroute}
        pfe={pfeProfile}
        shipEta={shipEta}
        scenarios={scenarios}
        faultActive={faultActive}
      />
    </>
  );
}
