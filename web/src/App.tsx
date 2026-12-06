import { Suspense, lazy, startTransition, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { detectInitialApiMode } from "./engine/apiClient";
import { getCableById, SUBSEA_CABLES } from "./engine/catalog";
import { analyzeFaultReroute } from "./engine/faultReroute";
import { buildCablesCatalog, computeLinkBudget } from "./engine/opticalBudget";
import { computePfePowerProfile } from "./engine/pfePower";
import { resolveStudioShortcut } from "./engine/wave9Runtime";
import type {
  CameraPreset,
  FaultRerouteRequest,
  LinkBudgetRequest,
  Locale,
  PfeProfileRequest,
  RuntimeApiMode,
} from "./engine/types";
import type { PelagicLightingPreset } from "./graphics/subseaShaders";
import type { PickableHitMetadata } from "./graphics/subseaSceneBuilder";
import type { WorkbenchDrawerTab } from "./components/SubseaWorkbenchDrawer";
import { TRANSLATIONS } from "./i18n/translations";
import { BrandGlobeIcon } from "./components/Icons";

const SubseaMissionStage3D = lazy(() => import("./components/SubseaMissionStage3D"));
const SubseaWorkbenchDrawer = lazy(() => import("./components/SubseaWorkbenchDrawer"));
const ProjectDocsDrawer = lazy(() => import("./components/ProjectDocsDrawer"));

type PresetScenarioId = "NOMINAL" | "RED_SEA" | "ATLANTIC" | "PACIFIC" | "DUAL_CHOKE";

function makeBudgetRequestFromCable(cableId: string): LinkBudgetRequest {
  const cable = getCableById(cableId) ?? SUBSEA_CABLES[4];
  return {
    cableId: cable.id,
    cableLengthKm: cable.lengthKm,
    repeaterSpacingKm: cable.repeaterSpacingKm,
    attenuationDbPerKm: cable.attenuationDbPerKm,
    noiseFigureDb: cable.noiseFigureDb,
    launchPowerDbm: cable.defaultLaunchPowerDbm,
    fiberPairs: cable.fiberPairs,
    bandMode: cable.bandMode,
  };
}

function makePfeRequestFromCable(cableId: string): PfeProfileRequest {
  const cable = getCableById(cableId) ?? SUBSEA_CABLES[4];
  return {
    cableId: cable.id,
    cableLengthKm: cable.lengthKm,
    repeaterSpacingKm: cable.repeaterSpacingKm,
    trunkCurrentAmp: 0.95,
    conductorOhmPerKm: 0.92,
    repeaterVoltageDropV: 38.0,
    shuntFaultDistanceKm: null,
    shuntResistanceOhm: 0,
  };
}

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [apiMode] = useState<RuntimeApiMode>(() => detectInitialApiMode());
  const [leftRailOpen, setLeftRailOpen] = useState<boolean>(true);
  const [drawerTab, setDrawerTab] = useState<WorkbenchDrawerTab | null>(null);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);

  // 3D Stage & Environmental Controls
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("CUTAWAY");
  const [lightingPreset, setLightingPreset] = useState<PelagicLightingPreset>("abyssal-cobalt");
  const [repairProgress, setRepairProgress] = useState<number>(68);
  const [sonarEnabled, setSonarEnabled] = useState<boolean>(true);
  const [pfeOverlayEnabled, setPfeOverlayEnabled] = useState<boolean>(false);
  const [dwdmPulsesEnabled, setDwdmPulsesEnabled] = useState<boolean>(true);
  const [autoOrbit, setAutoOrbit] = useState<boolean>(false);
  const [cameraResetToken, setCameraResetToken] = useState<number>(0);
  const [interactionMode, setInteractionMode] = useState<"inspect" | "inject-cut">("inspect");
  const [lastPickedLabel, setLastPickedLabel] = useState<string>("CABLE-REDSEA-BAB");

  // Coupled Optical, PFE & Maritime Fault State
  const [selectedCableId, setSelectedCableId] = useState<string>("CABLE-REDSEA-BAB");
  const [budgetRequest, setBudgetRequest] = useState<LinkBudgetRequest>(() =>
    makeBudgetRequestFromCable("CABLE-REDSEA-BAB"),
  );
  const [pfeRequest, setPfeRequest] = useState<PfeProfileRequest>(() =>
    makePfeRequestFromCable("CABLE-REDSEA-BAB"),
  );

  const [faultActive, setFaultActive] = useState<boolean>(true);
  const [activeScenario, setActiveScenario] = useState<PresetScenarioId>("RED_SEA");
  const [faultRequest, setFaultRequest] = useState<FaultRerouteRequest>({
    faultCableId: "CABLE-REDSEA-BAB",
    faultDistanceKm: 1620,
    faultType: "ANCHOR_DRAG",
    sourceHubId: "MRS",
    targetHubId: "BOM",
    additionalCutCableIds: [],
    baselineTrafficTbps: 120,
  });

  const t = TRANSLATIONS[locale];
  const deferredBudgetRequest = useDeferredValue(budgetRequest);
  const deferredFaultRequest = useDeferredValue(faultRequest);
  const deferredPfeRequest = useDeferredValue(pfeRequest);
  const deferredRepairProgress = useDeferredValue(repairProgress);

  const catalog = useMemo(() => buildCablesCatalog(), []);
  const selectedBudget = useMemo(
    () => computeLinkBudget(deferredBudgetRequest),
    [deferredBudgetRequest],
  );
  const faultReroute = useMemo(
    () => analyzeFaultReroute(deferredFaultRequest),
    [deferredFaultRequest],
  );
  const pfeProfile = useMemo(
    () => computePfePowerProfile(deferredPfeRequest),
    [deferredPfeRequest],
  );

  const handleSelectCable = useCallback((cableId: string) => {
    const cable = getCableById(cableId);
    if (!cable) return;
    startTransition(() => {
      setSelectedCableId(cable.id);
      setLastPickedLabel(cable.id);
      setBudgetRequest(makeBudgetRequestFromCable(cable.id));
      setPfeRequest(makePfeRequestFromCable(cable.id));
    });
  }, []);

  const handlePick3dCable = useCallback(
    (cableId: string) => {
      const cable = getCableById(cableId);
      if (!cable) return;
      handleSelectCable(cable.id);
      if (interactionMode === "inject-cut") {
        startTransition(() => {
          setFaultActive(true);
          setFaultRequest((prev) => ({
            ...prev,
            faultCableId: cable.id,
            faultDistanceKm: Math.round(cable.lengthKm * 0.36),
            sourceHubId: cable.fromHubId,
            targetHubId: cable.toHubId,
            additionalCutCableIds: [],
          }));
        });
      }
    },
    [handleSelectCable, interactionMode],
  );

  const handlePickAssetInfo = useCallback((meta: PickableHitMetadata) => {
    setLastPickedLabel(meta.label);
  }, []);

  const handleApplyScenario = useCallback(
    (scenario: PresetScenarioId) => {
      startTransition(() => {
        setActiveScenario(scenario);
        switch (scenario) {
          case "NOMINAL":
            setFaultActive(false);
            setPfeRequest((prev) => ({ ...prev, shuntFaultDistanceKm: null }));
            break;
          case "RED_SEA":
            setFaultActive(true);
            handleSelectCable("CABLE-REDSEA-BAB");
            setFaultRequest({
              faultCableId: "CABLE-REDSEA-BAB",
              faultDistanceKm: 1620,
              faultType: "ANCHOR_DRAG",
              sourceHubId: "MRS",
              targetHubId: "BOM",
              additionalCutCableIds: [],
              baselineTrafficTbps: 120,
            });
            break;
          case "ATLANTIC":
            setFaultActive(true);
            handleSelectCable("CABLE-TA-NORTH");
            setFaultRequest({
              faultCableId: "CABLE-TA-NORTH",
              faultDistanceKm: 2240,
              faultType: "TRAWLER_SNAG",
              sourceHubId: "NY",
              targetHubId: "CRW",
              additionalCutCableIds: [],
              baselineTrafficTbps: 140,
            });
            break;
          case "PACIFIC":
            setFaultActive(true);
            handleSelectCable("CABLE-TP-NORTH");
            setFaultRequest({
              faultCableId: "CABLE-TP-NORTH",
              faultDistanceKm: 2350,
              faultType: "SEISMIC_TURBIDITY",
              sourceHubId: "TYO",
              targetHubId: "LAX",
              additionalCutCableIds: [],
              baselineTrafficTbps: 130,
            });
            break;
          case "DUAL_CHOKE":
            setFaultActive(true);
            handleSelectCable("CABLE-REDSEA-BAB");
            setFaultRequest({
              faultCableId: "CABLE-REDSEA-BAB",
              faultDistanceKm: 1620,
              faultType: "ANCHOR_DRAG",
              sourceHubId: "MRS",
              targetHubId: "SGP",
              additionalCutCableIds: ["CABLE-CAPE-BYPASS"],
              baselineTrafficTbps: 110,
            });
            break;
        }
      });
    },
    [handleSelectCable],
  );

  const handleUpdateBudgetRequest = useCallback((patch: Partial<LinkBudgetRequest>) => {
    setBudgetRequest((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateFaultRequest = useCallback((patch: Partial<FaultRerouteRequest>) => {
    setFaultActive(true);
    setFaultRequest((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdatePfeRequest = useCallback((patch: Partial<PfeProfileRequest>) => {
    setPfeRequest((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleDrawer = useCallback((tab: WorkbenchDrawerTab) => {
    startTransition(() => {
      setDrawerTab((prev) => (prev === tab ? null : tab));
    });
  }, []);

  const handleTourCameraPreset = useCallback((preset: CameraPreset) => {
    startTransition(() => {
      setCameraPreset(preset);
    });
  }, []);

  // Keyboard shortcuts (1-4 drawers, Space orbit, R camera reset, L EN/VI, ? help, Esc close)
  useEffect(() => {
    const drawerOrder: readonly WorkbenchDrawerTab[] = ["optical", "otdr", "pfe", "resilience"];
    const onKeyDown = (e: KeyboardEvent) => {
      if (docsOpen) {
        if (e.key === "Escape") {
          setDocsOpen(false);
        }
        return;
      }
      const action = resolveStudioShortcut(e);
      if (!action) return;
      if (action.type === "tab") {
        setDrawerTab(drawerOrder[action.index]);
      } else if (action.type === "togglePause") {
        e.preventDefault();
        setAutoOrbit((prev) => !prev);
      } else if (action.type === "resetCamera") {
        setCameraPreset("CUTAWAY");
        setCameraResetToken((prev) => prev + 1);
      } else if (action.type === "toggleLang") {
        setLocale((prev) => (prev === "en" ? "vi" : "en"));
      } else if (action.type === "toggleHelp") {
        setShortcutsOpen((prev) => !prev);
      } else if (action.type === "closeHelp") {
        setShortcutsOpen(false);
        setDrawerTab(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [docsOpen]);

  const cutSet = useMemo(
    () =>
      new Set<string>(
        faultActive ? [faultReroute.otdr.faultCableId, ...(faultRequest.additionalCutCableIds ?? [])] : [],
      ),
    [faultActive, faultRequest.additionalCutCableIds, faultReroute.otdr.faultCableId],
  );

  const bypassSet = useMemo(
    () => new Set<string>(faultActive ? faultReroute.activeReroute?.cableIds ?? [] : []),
    [faultActive, faultReroute.activeReroute],
  );

  return (
    <div className="noc-shell">
      {/* COMPACT <= 52px SINGLE-ROW MISSION COMMAND MASTHEAD */}
      <header className="noc-masthead">
        <div className="masthead-left">
          <button
            type="button"
            className={`rail-toggle-btn${leftRailOpen ? " active" : ""}`}
            onClick={() => setLeftRailOpen((p) => !p)}
            aria-label={t.stage.leftRailToggle}
            data-testid="toggle-left-rail"
          >
            {t.stage.leftRailToggle}
          </button>

          <div className="brand-lockup">
            <span className="brand-icon-wrap">
              <BrandGlobeIcon width={20} height={20} />
            </span>
            <h1 className="brand-name">{t.brandTitle}</h1>
            <span className="brand-ver">v4.0</span>
          </div>

          <div className={`noc-status-pill ${faultActive ? "fault" : "nominal"}`}>
            <i className="status-dot" />
            <span>{faultActive ? t.headerMetrics.statusCutActive : t.headerMetrics.statusNominal}</span>
          </div>

          <span className="api-twin-badge">
            {apiMode === "LIVE_API" ? t.stage.apiLiveBadge : t.stage.apiTwinBadge}
          </span>
        </div>

        <div className="masthead-right">
          <div className="global-kpis-inline mono">
            <span>11 {t.headerMetrics.trunks}</span>
            <span>78,660 km</span>
            <span className="accent-emerald">
              {(catalog.totalGlobalCapacityTbps / 1000).toFixed(2)} Pbps
            </span>
          </div>

          <nav className="drawer-launch-group" aria-label="Optical physics modules">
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
                className={`masthead-mod-btn${drawerTab === key ? " active" : ""}`}
                data-open-drawer={key}
                onClick={() => handleToggleDrawer(key)}
              >
                {label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            className={`docs-launcher-btn${docsOpen ? " active" : ""}`}
            data-testid="project-docs-launcher"
            onClick={() => {
              setShortcutsOpen(false);
              setDocsOpen((p) => !p);
            }}
            aria-expanded={docsOpen}
            aria-label={locale === "vi" ? "Mở tài liệu & kiến trúc dự án" : "Open project docs & architecture dossier"}
          >
            <span className="docs-launcher-dot" />
            <span className="docs-launcher-full">
              {locale === "vi" ? "Tài Liệu" : "Docs & Tech"}
            </span>
            <span className="docs-launcher-short">Docs</span>
          </button>

          <div className="lang-switch" role="group" aria-label="Language">
            <button
              type="button"
              className={`lang-pill${locale === "en" ? " active" : ""}`}
              onClick={() => setLocale("en")}
            >
              EN
            </button>
            <button
              type="button"
              className={`lang-pill${locale === "vi" ? " active" : ""}`}
              onClick={() => setLocale("vi")}
            >
              VI
            </button>
          </div>

          <button
            type="button"
            className={`keys-btn${shortcutsOpen ? " active" : ""}`}
            onClick={() => setShortcutsOpen((p) => !p)}
            aria-label={t.shortcuts.title}
          >
            ?
          </button>
        </div>
      </header>

      {/* PERSISTENT MISSION COMMAND GIS THEATER */}
      <main className="noc-theater">
        {leftRailOpen && (
          <aside className="left-trunk-rail" aria-label="11-Trunk Registry & Fault Injector">
            <div className="rail-block">
              <div className="rail-head-row">
                <span className="rail-label">{t.globe.scenarioDockTitle}</span>
                <button
                  type="button"
                  className={`pick-mode-btn${interactionMode === "inject-cut" ? " armed" : ""}`}
                  data-testid="toggle-cut-mode"
                  onClick={() =>
                    setInteractionMode((m) => (m === "inspect" ? "inject-cut" : "inspect"))
                  }
                >
                  {interactionMode === "inject-cut" ? t.stage.modeInjectArmed : t.stage.modeInspect}
                </button>
              </div>

              <div className="scenario-btn-stack">
                {(
                  [
                    ["RED_SEA", t.globe.scenarioRedSea, true],
                    ["ATLANTIC", t.globe.scenarioAtlantic, true],
                    ["PACIFIC", t.globe.scenarioPacific, true],
                    ["DUAL_CHOKE", t.globe.scenarioDual, true],
                    ["NOMINAL", t.globe.scenarioNominal, false],
                  ] as const
                ).map(([id, label, isCut]) => (
                  <button
                    key={id}
                    type="button"
                    data-scenario={id}
                    className={`sc-btn${activeScenario === id ? " active" : ""}${isCut ? " cut" : " ok"}`}
                    onClick={() => handleApplyScenario(id)}
                  >
                    <span className="sc-btn-text">{label}</span>
                    <span className="sc-tag mono">{isCut ? "CUT" : "OK"}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rail-block rail-trunks-scroll">
              <div className="rail-head-row">
                <span className="rail-label">{t.globe.directoryTitle}</span>
                <span className="mono rail-count">11</span>
              </div>

              <div className="trunk-list">
                {catalog.cables.map((item) => {
                  const cid = item.cable.id;
                  const state = cutSet.has(cid)
                    ? "SEVERED"
                    : bypassSet.has(cid)
                      ? "BYPASS"
                      : "ACTIVE";
                  const selected = cid === selectedCableId;
                  return (
                    <button
                      key={cid}
                      type="button"
                      className={`trunk-row${selected ? " selected" : ""} state-${state.toLowerCase()}`}
                      data-cable-id={cid}
                      onClick={() => handlePick3dCable(cid)}
                    >
                      <div className="trunk-row-top">
                        <strong className="mono">{cid.replace("CABLE-", "")}</strong>
                        <span className={`trunk-badge ${state.toLowerCase()}`}>
                          {state === "SEVERED"
                            ? t.globe.stateSevered
                            : state === "BYPASS"
                              ? t.globe.stateBypass
                              : t.globe.stateHealthy}
                        </span>
                      </div>
                      <div className="trunk-row-sub">
                        <span>
                          {item.cable.fromHubId} -&gt; {item.cable.toHubId}
                        </span>
                        <span className="mono">
                          {item.nominalGsnrDb.toFixed(1)} dB · {item.nominalCapacityTbps.toFixed(0)} Tbps
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rail-picked-footer mono">
              <span>FOCUS: {lastPickedLabel}</span>
              <span>
                {faultActive && faultReroute.activeReroute
                  ? faultReroute.activeReroute.hubPath.join("-")
                  : `${selectedBudget.cableLengthKm.toLocaleString()} km`}
              </span>
            </div>
          </aside>
        )}

        {/* PERSISTENT 3D BATHYMETRY & ORBITAL CANVAS (NEVER UNMOUNTS!) */}
        <section className="stage-host" aria-label="3D Bathymetry & Subsea Fiber Stage">
          <Suspense
            fallback={<div className="stage-loading mono">Initializing Bathymetry &amp; WebGL2 Shaders...</div>}
          >
            <SubseaMissionStage3D
              selectedCableId={selectedCableId}
              selectedBudget={selectedBudget}
              faultActive={faultActive}
              faultReroute={faultReroute}
              additionalCutCableIds={deferredFaultRequest.additionalCutCableIds ?? []}
              cameraPreset={cameraPreset}
              lightingPreset={lightingPreset}
              repairProgress={deferredRepairProgress}
              sonarEnabled={sonarEnabled}
              pfeOverlayEnabled={pfeOverlayEnabled}
              dwdmPulsesEnabled={dwdmPulsesEnabled}
              autoOrbit={autoOrbit}
              cameraResetToken={cameraResetToken}
              interactionMode={interactionMode}
              docsOpen={docsOpen}
              locale={locale}
              onPickCable={handlePick3dCable}
              onPickAssetInfo={handlePickAssetInfo}
              onCameraPresetChange={handleTourCameraPreset}
              t={t}
            />
          </Suspense>

          {/* COLLAPSIBLE FROSTED RIGHT WORKBENCH DRAWER (OVERLAYS CLEANLY — ZERO CANVAS UNMOUNT!) */}
          {drawerTab && (
            <Suspense fallback={<div className="drawer-loading mono">Loading optical workbench...</div>}>
              <SubseaWorkbenchDrawer
                activeTab={drawerTab}
                onSelectTab={(tab) => startTransition(() => setDrawerTab(tab))}
                onClose={() => setDrawerTab(null)}
                locale={locale}
                budgetRequest={budgetRequest}
                budget={selectedBudget}
                onSelectPresetCable={handleSelectCable}
                onUpdateBudgetRequest={handleUpdateBudgetRequest}
                faultActive={faultActive}
                faultRequest={faultRequest}
                faultReroute={faultReroute}
                onUpdateFaultRequest={handleUpdateFaultRequest}
                pfeRequest={pfeRequest}
                pfeProfile={pfeProfile}
                onUpdatePfeRequest={handleUpdatePfeRequest}
                t={t}
              />
            </Suspense>
          )}
        </section>
      </main>

      {/* SLIM <= 54px BOTTOM SCALE, LIGHTING, CAMERA & REPAIR-SHIP SCRUBBER DOCK */}
      <footer className="noc-bottom-dock">
        <div className="dock-group">
          {(
            [
              ["CUTAWAY", t.stage.camCutaway],
              ["GLOBAL", t.stage.camGlobal],
              ["ROV_MACRO", t.stage.camRov],
              ["SHIP_DECK", t.stage.camShip],
            ] as const
          ).map(([cam, label]) => (
            <button
              key={cam}
              type="button"
              data-cam={cam}
              className={`dock-btn${cameraPreset === cam ? " active" : ""}`}
              onClick={() => {
                startTransition(() => {
                  setCameraPreset(cam);
                  setCameraResetToken((prev) => prev + 1);
                });
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="dock-divider" />

        <div className="dock-group">
          {(
            [
              ["abyssal-cobalt", t.stage.lightCobalt],
              ["golden-surface", t.stage.lightGolden],
              ["night-noc", t.stage.lightNight],
            ] as const
          ).map(([preset, label]) => (
            <button
              key={preset}
              type="button"
              data-light={preset}
              className={`dock-btn light-btn${lightingPreset === preset ? " active" : ""}`}
              onClick={() => startTransition(() => setLightingPreset(preset))}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="dock-divider" />

        <div className="dock-group">
          <button
            type="button"
            className={`dock-chip${sonarEnabled ? " active" : ""}`}
            onClick={() => setSonarEnabled((p) => !p)}
          >
            {t.stage.layerSonar}
          </button>
          <button
            type="button"
            className={`dock-chip${pfeOverlayEnabled ? " active" : ""}`}
            onClick={() => setPfeOverlayEnabled((p) => !p)}
          >
            {t.stage.layerPfe}
          </button>
          <button
            type="button"
            className={`dock-chip${dwdmPulsesEnabled ? " active" : ""}`}
            onClick={() => setDwdmPulsesEnabled((p) => !p)}
          >
            {t.stage.layerPulses}
          </button>
        </div>

        <div className="dock-scrubber">
          <label htmlFor="repair-scrubber" className="scrubber-label">
            {t.stage.repairScrubber}
          </label>
          <input
            id="repair-scrubber"
            data-testid="repair-scrubber"
            type="range"
            min={0}
            max={100}
            step={1}
            value={repairProgress}
            onChange={(e) => setRepairProgress(Number(e.target.value))}
          />
          <span className="mono scrubber-val">{repairProgress}%</span>
        </div>

        <div className="dock-telemetry mono">
          <span className="tele-chip accent-emerald">
            {selectedBudget.terminalGsnrDb.toFixed(1)} dB · {selectedBudget.modulationFormat}
          </span>
          <span className="tele-chip accent-gold">
            PFE +/-{selectedBudget.powerFeedVoltageKv.toFixed(2)} kV
          </span>
          <span className={`tele-chip ${faultActive ? "accent-crimson" : "accent-cyan"}`}>
            {faultActive && faultReroute.activeReroute
              ? `+${faultReroute.activeReroute.latencyDeltaMs.toFixed(1)} ms`
              : `${selectedBudget.roundTripLatencyMs.toFixed(1)} ms`}
          </span>
        </div>
      </footer>

      {shortcutsOpen && (
        <aside className="shortcut-popover" role="dialog" aria-label={t.shortcuts.title}>
          <div className="shortcut-popover-head">
            <span className="shortcut-popover-title">{t.shortcuts.title}</span>
            <button
              type="button"
              className="shortcut-close-btn"
              onClick={() => setShortcutsOpen(false)}
            >
              {t.shortcuts.closeLabel}
            </button>
          </div>
          <div className="shortcut-list">
            <div className="shortcut-row">
              <span>{t.shortcuts.tabsDesc}</span>
              <kbd className="kbd-chip">1-4</kbd>
            </div>
            <div className="shortcut-row">
              <span>{t.shortcuts.spaceDesc}</span>
              <kbd className="kbd-chip">Space</kbd>
            </div>
            <div className="shortcut-row">
              <span>{t.shortcuts.resetDesc}</span>
              <kbd className="kbd-chip">R</kbd>
            </div>
            <div className="shortcut-row">
              <span>{t.shortcuts.langDesc}</span>
              <kbd className="kbd-chip">L</kbd>
            </div>
            <div className="shortcut-row">
              <span>{t.shortcuts.helpDesc}</span>
              <kbd className="kbd-chip">?</kbd>
            </div>
          </div>
        </aside>
      )}
      {docsOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            isOpen={docsOpen}
            onClose={() => setDocsOpen(false)}
            locale={locale}
          />
        </Suspense>
      )}
    </div>
  );
}
