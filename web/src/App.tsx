import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { getCableById, SUBSEA_CABLES } from "./engine/catalog";
import { analyzeFaultReroute } from "./engine/faultReroute";
import { buildCablesCatalog, computeLinkBudget } from "./engine/opticalBudget";
import { resolveStudioShortcut } from "./engine/wave9Runtime";
import type {
  CameraPreset,
  FaultRerouteRequest,
  LinkBudgetRequest,
  Locale,
} from "./engine/types";
import { TRANSLATIONS } from "./i18n/translations";
import {
  BrandGlobeIcon,
  GlobeTabIcon,
  PulseExportIcon,
  RerouteTabIcon,
  WaveTabIcon,
} from "./components/Icons";
import type { PresetScenarioId } from "./components/Tab01Globe";

const Tab01Globe = lazy(() => import("./components/Tab01Globe"));
const Tab02Budget = lazy(() => import("./components/Tab02Budget"));
const Tab03Reroute = lazy(() => import("./components/Tab03Reroute"));
const Tab04OtdrExport = lazy(() => import("./components/Tab04OtdrExport"));

type ActiveTab = "globe" | "budget" | "reroute" | "otdr";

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

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [activeTab, setActiveTab] = useState<ActiveTab>("globe");
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("GLOBAL");
  const [autoSpin, setAutoSpin] = useState<boolean>(true);
  const [cameraResetToken, setCameraResetToken] = useState<number>(0);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);

  useEffect(() => {
    const tabList: readonly ActiveTab[] = ["globe", "budget", "reroute", "otdr"];
    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveStudioShortcut(e);
      if (!action) return;
      if (action.type === "tab") {
        setActiveTab(tabList[action.index]);
      } else if (action.type === "togglePause") {
        e.preventDefault();
        setAutoSpin((prev) => !prev);
      } else if (action.type === "resetCamera") {
        setCameraPreset("GLOBAL");
        setCameraResetToken((prev) => prev + 1);
      } else if (action.type === "toggleLang") {
        setLocale((prev) => (prev === "en" ? "vi" : "en"));
      } else if (action.type === "toggleHelp") {
        setShortcutsOpen((prev) => !prev);
      } else if (action.type === "closeHelp") {
        setShortcutsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const [selectedCableId, setSelectedCableId] = useState<string>("CABLE-REDSEA-BAB");
  const [budgetRequest, setBudgetRequest] = useState<LinkBudgetRequest>(() =>
    makeBudgetRequestFromCable("CABLE-REDSEA-BAB"),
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
  const catalog = useMemo(() => buildCablesCatalog(), []);
  const selectedBudget = useMemo(() => computeLinkBudget(budgetRequest), [budgetRequest]);
  const faultReroute = useMemo(() => analyzeFaultReroute(faultRequest), [faultRequest]);

  const handleSelectCable = (cableId: string) => {
    setSelectedCableId(cableId);
    setBudgetRequest(makeBudgetRequestFromCable(cableId));
  };

  const handleApplyScenario = (scenario: PresetScenarioId) => {
    setActiveScenario(scenario);
    switch (scenario) {
      case "NOMINAL":
        setFaultActive(false);
        setCameraPreset("GLOBAL");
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
        setCameraPreset("RED_SEA");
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
        setCameraPreset("GLOBAL");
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
        setCameraPreset("PACIFIC");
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
        setCameraPreset("GLOBAL");
        break;
    }
  };

  const handleUpdateFaultRequest = (patch: Partial<FaultRerouteRequest>) => {
    setFaultActive(true);
    setFaultRequest((prev) => ({ ...prev, ...patch }));
  };

  return (
    <div className="app-shell">
      <header className="bridge-header">
        <div className="brand-cluster">
          <div className="brand-emblem">
            <BrandGlobeIcon />
          </div>
          <div className="brand-titles">
            <div className="brand-title-row">
              <h1>{t.brandTitle}</h1>
              <span className="version-pill">{t.versionBadge}</span>
            </div>
            <p className="brand-subtitle">{t.brandSubtitle}</p>
          </div>
        </div>

        <div className="header-right">
          <div className="header-stat-strip">
            <div className="header-stat">
              <span className="header-stat-label">{t.headerMetrics.trunks}</span>
              <span className="header-stat-value">{catalog.cables.length}</span>
            </div>
            <div className="header-stat">
              <span className="header-stat-label">{t.headerMetrics.subseaKm}</span>
              <span className="header-stat-value">{catalog.totalSubseaLengthKm.toLocaleString()} km</span>
            </div>
            <div className="header-stat">
              <span className="header-stat-label">{t.headerMetrics.globalCap}</span>
              <span className="header-stat-value" style={{ color: "#34D399" }}>
                {(catalog.totalGlobalCapacityTbps / 1000).toFixed(2)} Pbps
              </span>
            </div>
          </div>

          <div className={`status-beacon ${faultActive ? "fault" : "nominal"}`}>
            <span className="beacon-dot" />
            <span>{faultActive ? t.headerMetrics.statusCutActive : t.headerMetrics.statusNominal}</span>
          </div>

          <button
            type="button"
            className={`shortcut-trigger${shortcutsOpen ? " active" : ""}`}
            onClick={() => setShortcutsOpen((prev) => !prev)}
            aria-expanded={shortcutsOpen}
            aria-label={t.shortcuts.title}
            title="?"
          >
            {t.shortcuts.triggerLabel}
          </button>

          <div className="lang-toggle" role="group" aria-label="Language toggle">
            <button
              type="button"
              className={`lang-btn${locale === "en" ? " active" : ""}`}
              onClick={() => setLocale("en")}
            >
              EN
            </button>
            <button
              type="button"
              className={`lang-btn${locale === "vi" ? " active" : ""}`}
              onClick={() => setLocale("vi")}
            >
              VI
            </button>
          </div>
        </div>
      </header>

      <nav className="tab-rail" aria-label="Meridian Subsea workbenches">
        <button
          type="button"
          className={`tab-btn${activeTab === "globe" ? " active" : ""}`}
          onClick={() => setActiveTab("globe")}
        >
          <GlobeTabIcon />
          <span>{t.navTabs.globe}</span>
        </button>
        <button
          type="button"
          className={`tab-btn${activeTab === "budget" ? " active" : ""}`}
          onClick={() => setActiveTab("budget")}
        >
          <WaveTabIcon />
          <span>{t.navTabs.budget}</span>
        </button>
        <button
          type="button"
          className={`tab-btn${activeTab === "reroute" ? " active" : ""}`}
          onClick={() => setActiveTab("reroute")}
        >
          <RerouteTabIcon />
          <span>{t.navTabs.reroute}</span>
        </button>
        <button
          type="button"
          className={`tab-btn${activeTab === "otdr" ? " active" : ""}`}
          onClick={() => setActiveTab("otdr")}
        >
          <PulseExportIcon />
          <span>{t.navTabs.otdr}</span>
        </button>
      </nav>

      <main>
        <Suspense fallback={<div className="lazy-fallback">Loading optical telemetry module...</div>}>
          {activeTab === "globe" && (
            <Tab01Globe
              catalog={catalog}
              selectedCableId={selectedCableId}
              selectedBudget={selectedBudget}
              faultActive={faultActive}
              activeScenario={activeScenario}
              faultReroute={faultReroute}
              additionalCutCableIds={faultRequest.additionalCutCableIds ?? []}
              cameraPreset={cameraPreset}
              autoSpin={autoSpin}
              cameraResetToken={cameraResetToken}
              onToggleAutoSpin={() => setAutoSpin((prev) => !prev)}
              onCameraPresetChange={setCameraPreset}
              onApplyScenario={handleApplyScenario}
              onSelectCable={handleSelectCable}
              t={t}
            />
          )}

          {activeTab === "budget" && (
            <Tab02Budget
              request={budgetRequest}
              budget={selectedBudget}
              onSelectPresetCable={handleSelectCable}
              onUpdateRequest={(patch) => setBudgetRequest((prev) => ({ ...prev, ...patch }))}
              t={t}
            />
          )}

          {activeTab === "reroute" && (
            <Tab03Reroute
              request={faultRequest}
              reroute={faultReroute}
              onUpdateRequest={handleUpdateFaultRequest}
              t={t}
            />
          )}

          {activeTab === "otdr" && (
            <Tab04OtdrExport
              budgetRequest={budgetRequest}
              faultRequest={faultRequest}
              faultReroute={faultReroute}
              t={t}
            />
          )}
        </Suspense>
      </main>

      <footer className="app-footer">
        <span>{t.footer.engineLabel}</span>
        <span className="mono">{t.footer.parityNote}</span>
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
    </div>
  );
}
