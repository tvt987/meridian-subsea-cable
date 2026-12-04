import { LANDING_HUBS, SUBSEA_CABLES, getCableById } from "../engine/catalog";
import type { FaultRerouteRequest, FaultRerouteResponse, FaultType } from "../engine/types";
import type { TranslationBundle } from "../i18n/translations";
import RerouteComparisonChart from "./RerouteComparisonChart";

interface Tab03RerouteProps {
  request: FaultRerouteRequest;
  reroute: FaultRerouteResponse;
  onUpdateRequest: (patch: Partial<FaultRerouteRequest>) => void;
  t: TranslationBundle;
}

const FAULT_TYPES: readonly FaultType[] = [
  "ANCHOR_DRAG",
  "SEISMIC_TURBIDITY",
  "TRAWLER_SNAG",
  "SHUNT_FAULT",
];

export default function Tab03Reroute({ request, reroute, onUpdateRequest, t }: Tab03RerouteProps) {
  const faultCable = getCableById(request.faultCableId) ?? SUBSEA_CABLES[4];
  const secondaryCut = request.additionalCutCableIds?.[0] ?? "";

  const statusText =
    reroute.rerouteStatus === "RESTORED_FULL_CAPACITY"
      ? t.reroute.statusRestored
      : reroute.rerouteStatus === "RESTORED_CONGESTED"
        ? t.reroute.statusCongested
        : t.reroute.statusIsolated;

  const statusBadge =
    reroute.rerouteStatus === "RESTORED_FULL_CAPACITY"
      ? "badge-emerald"
      : reroute.rerouteStatus === "RESTORED_CONGESTED"
        ? "badge-gold"
        : "badge-crimson";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{t.reroute.title}</h2>
            <p className="panel-sub">{t.reroute.subtitle}</p>
          </div>
          <span className={`badge ${statusBadge}`}>{statusText}</span>
        </div>

        <div className="controls-grid">
          <div className="field-group">
            <label className="field-label-row" htmlFor="fault-cable-select">
              <span>{t.reroute.faultCable}</span>
            </label>
            <select
              id="fault-cable-select"
              className="select-input"
              value={request.faultCableId}
              onChange={(e) => {
                const next = getCableById(e.target.value);
                if (next) {
                  onUpdateRequest({
                    faultCableId: next.id,
                    faultDistanceKm: Math.round(next.lengthKm * 0.35),
                    additionalCutCableIds: [],
                  });
                }
              }}
            >
              {SUBSEA_CABLES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.fromHubId}-{c.toHubId})
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label className="field-label-row" htmlFor="source-hub-select">
              <span>{t.reroute.sourceHub}</span>
            </label>
            <select
              id="source-hub-select"
              className="select-input"
              value={reroute.sourceHubId}
              onChange={(e) => {
                const nextSource = e.target.value;
                if (nextSource !== reroute.targetHubId) {
                  onUpdateRequest({ sourceHubId: nextSource });
                }
              }}
            >
              {LANDING_HUBS.map((h) => (
                <option key={h.id} value={h.id} disabled={h.id === reroute.targetHubId}>
                  {h.id} — {h.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label className="field-label-row" htmlFor="target-hub-select">
              <span>{t.reroute.targetHub}</span>
            </label>
            <select
              id="target-hub-select"
              className="select-input"
              value={reroute.targetHubId}
              onChange={(e) => {
                const nextTarget = e.target.value;
                if (nextTarget !== reroute.sourceHubId) {
                  onUpdateRequest({ targetHubId: nextTarget });
                }
              }}
            >
              {LANDING_HUBS.map((h) => (
                <option key={h.id} value={h.id} disabled={h.id === reroute.sourceHubId}>
                  {h.id} — {h.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label className="field-label-row" htmlFor="fault-type-select">
              <span>{t.reroute.faultType}</span>
            </label>
            <select
              id="fault-type-select"
              className="select-input"
              value={request.faultType}
              onChange={(e) => onUpdateRequest({ faultType: e.target.value as FaultType })}
            >
              {FAULT_TYPES.map((ft) => (
                <option key={ft} value={ft}>
                  {t.faultTypes[ft]}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <div className="field-label-row">
              <span>{t.reroute.faultDistance}</span>
              <span className="field-value">
                {request.faultDistanceKm.toFixed(0)} / {faultCable.lengthKm.toFixed(0)} km
              </span>
            </div>
            <input
              type="range"
              className="range-input"
              min={50}
              max={Math.max(100, faultCable.lengthKm - 50)}
              step={20}
              value={Math.min(request.faultDistanceKm, faultCable.lengthKm - 50)}
              onChange={(e) => onUpdateRequest({ faultDistanceKm: Number(e.target.value) })}
            />
          </div>

          <div className="field-group">
            <div className="field-label-row">
              <span>{t.reroute.baselineTraffic}</span>
              <span className="field-value">{(request.baselineTrafficTbps ?? 120).toFixed(0)} Tbps</span>
            </div>
            <input
              type="range"
              className="range-input"
              min={20}
              max={600}
              step={10}
              value={request.baselineTrafficTbps ?? 120}
              onChange={(e) => onUpdateRequest({ baselineTrafficTbps: Number(e.target.value) })}
            />
          </div>

          <div className="field-group">
            <label className="field-label-row" htmlFor="secondary-cut-select">
              <span>{t.reroute.secondaryCut}</span>
            </label>
            <select
              id="secondary-cut-select"
              className="select-input"
              value={secondaryCut}
              onChange={(e) =>
                onUpdateRequest({
                  additionalCutCableIds: e.target.value ? [e.target.value] : [],
                })
              }
            >
              <option value="">{t.reroute.noneOption}</option>
              {SUBSEA_CABLES.filter((c) => c.id !== request.faultCableId).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.fromHubId}-{c.toHubId})
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section className="panel">
        <div>
          <h3 className="panel-title">{t.reroute.chartTitle}</h3>
          <p className="panel-sub">{t.reroute.chartSub}</p>
        </div>
        <RerouteComparisonChart reroute={reroute} t={t} />
      </section>

      <section className="panel">
        <div className="panel-header">
          <h3 className="panel-title">{t.reroute.corridorsTitle}</h3>
          <span className="badge badge-cyan">
            {reroute.sourceHubId} -&gt; {reroute.targetHubId}
          </span>
        </div>

        <div className="corridor-cards">
          {/* Primary Baseline */}
          <article className="corridor-card primary-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <strong>{t.reroute.primaryBaseline}</strong>
              <span className="badge badge-cyan">{t.corridors[reroute.primaryBaseline.primaryCorridor]}</span>
            </div>
            <div className="hub-chain">{reroute.primaryBaseline.hubPath.join(" -> ")}</div>
            <div className="route-kv">
              <span>{t.reroute.distance}</span>
              <span>{reroute.primaryBaseline.totalDistanceKm.toLocaleString()} km</span>
            </div>
            <div className="route-kv">
              <span>{t.reroute.rtt}</span>
              <span>{reroute.primaryBaseline.roundTripLatencyMs.toFixed(2)} ms</span>
            </div>
            <div className="route-kv">
              <span>{t.reroute.bottleneck}</span>
              <span>{reroute.primaryBaseline.bottleneckCapacityTbps.toFixed(1)} Tbps</span>
            </div>
            <div className="route-kv">
              <span>{t.reroute.worstGsnr}</span>
              <span>{reroute.primaryBaseline.worstSegmentGsnrDb.toFixed(2)} dB</span>
            </div>
          </article>

          {/* Ranked Bypass Candidates */}
          {reroute.candidateCorridors.slice(0, 2).map((cand, idx) => (
            <article
              key={cand.optionId}
              className={`corridor-card${cand.isActiveReroute ? " active-bypass" : ""}`}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <strong>{idx === 0 ? t.reroute.activeBypass : t.reroute.secondaryAlt}</strong>
                <span className={`badge ${idx === 0 ? "badge-emerald" : "badge-gold"}`}>
                  {t.corridors[cand.primaryCorridor]}
                </span>
              </div>
              <div className="hub-chain">{cand.hubPath.join(" -> ")}</div>
              <div className="route-kv">
                <span>{t.reroute.distance}</span>
                <span>{cand.totalDistanceKm.toLocaleString()} km</span>
              </div>
              <div className="route-kv">
                <span>{t.reroute.rtt}</span>
                <span>{cand.roundTripLatencyMs.toFixed(2)} ms</span>
              </div>
              <div className="route-kv">
                <span>{t.reroute.delta}</span>
                <span style={{ color: "#FCD34D" }}>
                  +{cand.latencyDeltaMs.toFixed(2)} ms (+{cand.latencyDeltaPct.toFixed(1)}%)
                </span>
              </div>
              <div className="route-kv">
                <span>{t.reroute.headroom}</span>
                <span style={{ color: cand.capacityHeadroomTbps >= 0 ? "#34D399" : "#FDA4AF" }}>
                  {cand.capacityHeadroomTbps >= 0 ? "+" : ""}
                  {cand.capacityHeadroomTbps.toFixed(1)} Tbps ({cand.postFailoverUtilizationPct.toFixed(1)}%)
                </span>
              </div>
              <div className="route-kv">
                <span>{t.reroute.worstGsnr}</span>
                <span>{cand.worstSegmentGsnrDb.toFixed(2)} dB</span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
