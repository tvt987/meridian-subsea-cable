import type { CorridorPathOption, FaultRerouteResponse } from "../engine/types";
import type { TranslationBundle } from "../i18n/translations";

interface RerouteComparisonChartProps {
  reroute: FaultRerouteResponse;
  t: TranslationBundle;
}

export default function RerouteComparisonChart({ reroute, t }: RerouteComparisonChartProps) {
  const rows: Array<{ label: string; option: CorridorPathOption; color: string }> = [
    { label: t.reroute.primaryBaseline, option: reroute.primaryBaseline, color: "#06B6D4" },
  ];

  reroute.candidateCorridors.slice(0, 2).forEach((cand, idx) => {
    rows.push({
      label: idx === 0 ? t.reroute.activeBypass : t.reroute.secondaryAlt,
      option: cand,
      color: idx === 0 ? "#10B981" : "#F59E0B",
    });
  });

  const maxRtt = Math.max(50, ...rows.map((r) => r.option.roundTripLatencyMs)) * 1.18;
  const maxCap = Math.max(200, reroute.baselineTrafficTbps * 1.2, ...rows.map((r) => r.option.bottleneckCapacityTbps)) * 1.15;

  const W = 780;
  const H = 225;
  const midX = 395;

  return (
    <div className="chart-frame">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={t.reroute.chartTitle}>
        {/* Left Panel Title */}
        <text x="16" y="20" fill="#E7F6FA" fontSize="11.5" fontWeight="600">
          {t.reroute.rttChartLabel}
        </text>
        {/* Right Panel Title */}
        <text x={midX + 16} y="20" fill="#E7F6FA" fontSize="11.5" fontWeight="600">
          {t.reroute.headroomChartLabel}
        </text>
        <line x1={midX} y1="10" x2={midX} y2={H - 12} stroke="rgba(148,210,224,0.16)" />

        {rows.map((row, idx) => {
          const yBase = 48 + idx * 56;
          const rttBarW = Math.max(8, (row.option.roundTripLatencyMs / maxRtt) * 235);
          const capBarW = Math.max(8, (row.option.bottleneckCapacityTbps / maxCap) * 235);
          const demandX = midX + 16 + (reroute.baselineTrafficTbps / maxCap) * 235;
          const isCongested = row.option.capacityHeadroomTbps < 0;

          return (
            <g key={row.option.optionId}>
              {/* Left: RTT Bar */}
              <text x="16" y={yBase - 6} fill="#92BAC9" fontSize="10.5">
                {row.label} ({row.option.hubPath.join("-")})
              </text>
              <rect x="16" y={yBase} width="235" height="20" rx="5" fill="#06131A" stroke="rgba(148,210,224,0.12)" />
              <rect x="16" y={yBase} width={rttBarW} height="20" rx="5" fill={row.color} opacity="0.88" />
              <text x="260" y={yBase + 14} fill="#E7F6FA" fontSize="10.5" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
                {row.option.roundTripLatencyMs.toFixed(1)} ms
                {row.option.latencyDeltaMs > 0 ? ` (+${row.option.latencyDeltaMs.toFixed(1)})` : ""}
              </text>

              {/* Right: Capacity Headroom Bar */}
              <text x={midX + 16} y={yBase - 6} fill="#92BAC9" fontSize="10.5">
                {t.corridors[row.option.primaryCorridor]}
              </text>
              <rect x={midX + 16} y={yBase} width="235" height="20" rx="5" fill="#06131A" stroke="rgba(148,210,224,0.12)" />
              <rect
                x={midX + 16}
                y={yBase}
                width={capBarW}
                height="20"
                rx="5"
                fill={isCongested ? "#F43F5E" : row.color}
                opacity="0.85"
              />
              {/* Demand marker line */}
              <line x1={demandX} y1={yBase - 3} x2={demandX} y2={yBase + 23} stroke="#F59E0B" strokeWidth="1.8" strokeDasharray="3 2" />
              <text
                x={midX + 260}
                y={yBase + 14}
                fill={isCongested ? "#FDA4AF" : "#34D399"}
                fontSize="10.5"
                fontFamily="IBM Plex Mono, monospace"
                fontWeight="600"
              >
                {row.option.capacityHeadroomTbps >= 0 ? "+" : ""}
                {row.option.capacityHeadroomTbps.toFixed(0)} Tbps
              </text>
            </g>
          );
        })}

        {/* Demand legend */}
        <text x={midX + 16} y={H - 8} fill="#F59E0B" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
          | {t.reroute.baselineTraffic}: {reroute.baselineTrafficTbps.toFixed(0)} Tbps
        </text>
      </svg>
    </div>
  );
}
