import { Suspense, lazy } from "react";
import type {
  CablesCatalogResponse,
  CameraPreset,
  FaultRerouteResponse,
  LinkBudgetResponse,
} from "../engine/types";
import type { TranslationBundle } from "../i18n/translations";

const SubseaGlobe3D = lazy(() => import("./SubseaGlobe3D"));

export type PresetScenarioId = "NOMINAL" | "RED_SEA" | "ATLANTIC" | "PACIFIC" | "DUAL_CHOKE";

interface Tab01GlobeProps {
  catalog: CablesCatalogResponse;
  selectedCableId: string;
  selectedBudget: LinkBudgetResponse;
  faultActive: boolean;
  activeScenario: PresetScenarioId;
  faultReroute: FaultRerouteResponse;
  additionalCutCableIds: readonly string[];
  cameraPreset: CameraPreset;
  autoSpin: boolean;
  cameraResetToken: number;
  onToggleAutoSpin: () => void;
  onCameraPresetChange: (preset: CameraPreset) => void;
  onApplyScenario: (scenario: PresetScenarioId) => void;
  onSelectCable: (cableId: string) => void;
  t: TranslationBundle;
}

export default function Tab01Globe({
  catalog,
  selectedCableId,
  selectedBudget,
  faultActive,
  activeScenario,
  faultReroute,
  additionalCutCableIds,
  cameraPreset,
  autoSpin,
  cameraResetToken,
  onToggleAutoSpin,
  onCameraPresetChange,
  onApplyScenario,
  onSelectCable,
  t,
}: Tab01GlobeProps) {
  const severedSet = new Set<string>(
    faultActive ? [faultReroute.otdr.faultCableId, ...additionalCutCableIds] : [],
  );
  const bypassSet = new Set<string>(
    faultActive && faultReroute.activeReroute ? faultReroute.activeReroute.cableIds : [],
  );

  const scenarios: Array<{ id: PresetScenarioId; label: string; isFault: boolean }> = [
    { id: "RED_SEA", label: t.globe.scenarioRedSea, isFault: true },
    { id: "ATLANTIC", label: t.globe.scenarioAtlantic, isFault: true },
    { id: "PACIFIC", label: t.globe.scenarioPacific, isFault: true },
    { id: "DUAL_CHOKE", label: t.globe.scenarioDual, isFault: true },
    { id: "NOMINAL", label: t.globe.scenarioNominal, isFault: false },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="globe-deck">
        <Suspense fallback={<div className="lazy-fallback">Initializing 3D Subsea Optical Globe...</div>}>
          <SubseaGlobe3D
            selectedCableId={selectedCableId}
            faultActive={faultActive}
            faultReroute={faultActive ? faultReroute : null}
            additionalCutCableIds={additionalCutCableIds}
            cameraPreset={cameraPreset}
            autoSpin={autoSpin}
            cameraResetToken={cameraResetToken}
            onToggleAutoSpin={onToggleAutoSpin}
            onCameraPresetChange={onCameraPresetChange}
            onSelectCable={onSelectCable}
            t={t}
          />
        </Suspense>

        <aside className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">{t.globe.scenarioDockTitle}</h2>
              <p className="panel-sub">{t.globe.scenarioDockSub}</p>
            </div>
          </div>

          <div className="scenario-list">
            {scenarios.map((sc) => (
              <button
                key={sc.id}
                type="button"
                className={`scenario-btn${activeScenario === sc.id ? " active" : ""}${sc.isFault ? " fault-scenario" : ""}`}
                onClick={() => onApplyScenario(sc.id)}
              >
                <span>{sc.label}</span>
                <span className={`badge ${sc.isFault ? "badge-crimson" : "badge-emerald"}`}>
                  {sc.isFault ? "CUT" : "OK"}
                </span>
              </button>
            ))}
          </div>

          <div className="route-summary-box">
            <div style={{ fontSize: "0.74rem", textTransform: "uppercase", letterSpacing: "0.06em", color: "#22D3EE", fontWeight: 600 }}>
              {t.globe.activeTrunkTitle}
            </div>
            <div className="route-kv">
              <span>{t.globe.colCable}</span>
              <span>{selectedBudget.cableName}</span>
            </div>
            <div className="route-kv">
              <span>{t.reroute.hubPath}</span>
              <span>
                {faultActive && faultReroute.activeReroute
                  ? faultReroute.activeReroute.hubPath.join(" -> ")
                  : faultReroute.primaryBaseline.hubPath.join(" -> ")}
              </span>
            </div>
            <div className="route-kv">
              <span>{t.reroute.rtt}</span>
              <span>
                {faultActive && faultReroute.activeReroute
                  ? `${faultReroute.activeReroute.roundTripLatencyMs.toFixed(1)} ms (+${faultReroute.activeReroute.latencyDeltaMs.toFixed(1)} ms)`
                  : `${selectedBudget.roundTripLatencyMs.toFixed(1)} ms`}
              </span>
            </div>
            <div className="route-kv">
              <span>{t.otdr.repairVessel}</span>
              <span>{faultReroute.otdr.repairVessel}</span>
            </div>
            <div className="route-kv">
              <span>{t.otdr.faultCoords}</span>
              <span>
                {faultActive
                  ? `${faultReroute.otdr.faultLat.toFixed(2)} deg, ${faultReroute.otdr.faultLon.toFixed(2)} deg`
                  : "NONE"}
              </span>
            </div>
          </div>
        </aside>
      </div>

      {/* 4-Column Hydrographic KPI Ribbon */}
      <section className="kpi-grid" aria-label="Optical telemetry summary">
        <div className="kpi-card">
          <span className="kpi-label">{t.kpi.selectedCapacity}</span>
          <span className="kpi-value">{selectedBudget.totalCableCapacityTbps.toFixed(1)} Tbps</span>
          <span className="kpi-meta">
            {selectedBudget.fiberPairs} FP x {selectedBudget.capacityPerFiberPairTbps.toFixed(1)} Tbps ({selectedBudget.bandMode === "C_PLUS_L_BAND" ? "C+L" : "C"})
          </span>
        </div>

        <div className="kpi-card emerald">
          <span className="kpi-label">{t.kpi.terminalGsnr}</span>
          <span className="kpi-value">{selectedBudget.terminalGsnrDb.toFixed(2)} dB</span>
          <span className="kpi-meta">
            {selectedBudget.modulationFormat} | +{selectedBudget.osnrMarginOverQpskDb.toFixed(1)} dB {t.kpi.qpskMargin}
          </span>
        </div>

        <div className={`kpi-card ${faultActive ? "crimson" : "emerald"}`}>
          <span className="kpi-label">{t.kpi.rerouteDelta}</span>
          <span className="kpi-value">
            {faultActive && faultReroute.activeReroute
              ? `+${faultReroute.activeReroute.latencyDeltaMs.toFixed(1)} ms`
              : "0.0 ms"}
          </span>
          <span className="kpi-meta">
            {faultActive && faultReroute.activeReroute
              ? `${t.corridors[faultReroute.activeReroute.primaryCorridor]} (+${faultReroute.activeReroute.latencyDeltaPct.toFixed(0)}%)`
              : t.kpi.nominalZero}
          </span>
        </div>

        <div className="kpi-card gold">
          <span className="kpi-label">{t.kpi.pfeVoltage}</span>
          <span className="kpi-value">{selectedBudget.powerFeedVoltageKv.toFixed(2)} kV</span>
          <span className="kpi-meta">
            {selectedBudget.repeaterCount} {t.kpi.repeatersUnit} | {t.kpi.perEnd}
          </span>
        </div>
      </section>

      {/* Global Subsea Trunk Directory */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{t.globe.directoryTitle}</h2>
            <p className="panel-sub">{t.globe.directorySub}</p>
          </div>
          <span className="badge badge-cyan">
            {catalog.cables.length} TRUNKS / {catalog.hubs.length} CLS HUBS
          </span>
        </div>

        <div className="table-scroll">
          <table className="subsea-table">
            <thead>
              <tr>
                <th>{t.globe.colCable}</th>
                <th>{t.globe.colRoute}</th>
                <th>{t.globe.colCorridor}</th>
                <th>{t.globe.colLength}</th>
                <th>{t.globe.colRepeaters}</th>
                <th>{t.globe.colGsnr}</th>
                <th>{t.globe.colCapacity}</th>
                <th>{t.globe.colRtt}</th>
                <th>{t.globe.colState}</th>
              </tr>
            </thead>
            <tbody>
              {catalog.cables.map((item) => {
                const isCut = severedSet.has(item.cable.id);
                const isBypass = bypassSet.has(item.cable.id);
                const isSel = item.cable.id === selectedCableId;
                return (
                  <tr
                    key={item.cable.id}
                    className={isSel ? "selected-row" : undefined}
                    onClick={() => onSelectCable(item.cable.id)}
                  >
                    <td style={{ color: "#E7F6FA", fontWeight: 600 }}>{item.cable.name}</td>
                    <td className="mono">
                      {item.cable.fromHubId} &lt;-&gt; {item.cable.toHubId}
                    </td>
                    <td>{t.corridors[item.cable.corridor]}</td>
                    <td className="mono">{item.cable.lengthKm.toLocaleString()} km</td>
                    <td className="mono">{item.repeaterCount}</td>
                    <td className="mono">{item.nominalGsnrDb.toFixed(2)} dB</td>
                    <td className="mono">{item.nominalCapacityTbps.toFixed(1)} Tbps</td>
                    <td className="mono">{item.nominalRttMs.toFixed(1)} ms</td>
                    <td>
                      <span
                        className={`badge ${
                          isCut ? "badge-crimson" : isBypass ? "badge-emerald" : "badge-cyan"
                        }`}
                      >
                        {isCut
                          ? t.globe.stateSevered
                          : isBypass
                            ? t.globe.stateBypass
                            : t.globe.stateHealthy}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
