import type { PfeProfileResponse } from "../engine/types";

interface PfeVoltageChartProps {
  pfe: PfeProfileResponse;
  title: string;
}

export default function PfeVoltageChart({ pfe, title }: PfeVoltageChartProps) {
  const W = 340;
  const H = 190;
  const padL = 42;
  const padR = 14;
  const padT = 18;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxKm = Math.max(pfe.cableLengthKm, 100);
  const vLim = Math.max(16, Math.ceil(Math.max(Math.abs(pfe.shoreAVoltageKv), Math.abs(pfe.shoreBVoltageKv), pfe.shoreAMaxKv) / 4) * 4 + 2);

  const xKm = (km: number) => padL + (km / maxKm) * plotW;
  const yV = (kv: number) => padT + ((vLim - Math.max(-vLim, Math.min(vLim, kv))) / (2 * vLim)) * plotH;

  const pts = pfe.profile
    .map((pt) => `${xKm(pt.distanceKm).toFixed(1)},${yV(pt.voltageKv).toFixed(1)}`)
    .join(" ");

  const zeroY = yV(0);
  const posLimitY = yV(pfe.shoreAMaxKv);
  const negLimitY = yV(-pfe.shoreBMaxKv);
  const earthX = xKm(pfe.virtualEarthDistanceKm);

  return (
    <div className="mini-chart-card">
      <div className="mini-chart-head">
        <span>{title}</span>
        <span className={`mono ${pfe.overvoltageTrip ? "accent-crimson" : "accent-emerald"}`}>
          {pfe.overvoltageTrip ? "OVERVOLTAGE TRIP" : `+/-${pfe.shoreAMaxKv.toFixed(0)} kV OK`}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={title}>
        {/* Danger insulation ceiling zones above +maxKv and below -maxKv */}
        <rect x={padL} y={padT} width={plotW} height={Math.max(0, posLimitY - padT)} fill="rgba(244,63,94,0.14)" />
        <rect x={padL} y={negLimitY} width={plotW} height={Math.max(0, H - padB - negLimitY)} fill="rgba(244,63,94,0.14)" />

        {/* +/-15 kV insulation bounds */}
        <line x1={padL} y1={posLimitY} x2={W - padR} y2={posLimitY} stroke="#f43f5e" strokeWidth="1" strokeDasharray="4 3" />
        <line x1={padL} y1={negLimitY} x2={W - padR} y2={negLimitY} stroke="#f43f5e" strokeWidth="1" strokeDasharray="4 3" />

        {/* 0 V Seawater Earth Reference */}
        <line x1={padL} y1={zeroY} x2={W - padR} y2={zeroY} stroke="rgba(148,210,224,0.34)" strokeWidth="1.1" />

        {[-vLim, -pfe.shoreBMaxKv, 0, pfe.shoreAMaxKv, vLim].map((kv, idx) => (
          <text
            key={`pfe-y-${idx}`}
            x={padL - 5}
            y={yV(kv) + 3.5}
            textAnchor="end"
            fill={Math.abs(kv) === pfe.shoreAMaxKv ? "#fda4af" : "#8bb4c7"}
            fontSize="8.5"
            fontFamily="IBM Plex Mono, monospace"
          >
            {kv > 0 ? `+${kv.toFixed(0)}` : kv.toFixed(0)}
          </text>
        ))}

        {/* Virtual earth / shunt marker */}
        <line
          x1={earthX}
          y1={padT}
          x2={earthX}
          y2={H - padB}
          stroke={pfe.shuntActive ? "#f43f5e" : "#22d3ee"}
          strokeWidth="1.2"
          strokeDasharray="3 2"
        />

        {/* Voltage Profile Line */}
        <polyline
          points={pts}
          fill="none"
          stroke={pfe.overvoltageTrip ? "#fb7185" : "#fbbf24"}
          strokeWidth="2.3"
        />

        {/* Endpoints & Virtual Earth Dots */}
        <circle cx={xKm(0)} cy={yV(pfe.shoreAVoltageKv)} r="3.6" fill="#22d3ee" />
        <circle cx={xKm(maxKm)} cy={yV(pfe.shoreBVoltageKv)} r="3.6" fill="#f59e0b" />
        <circle cx={earthX} cy={zeroY} r="4.2" fill={pfe.shuntActive ? "#f43f5e" : "#34d399"} stroke="#06131a" strokeWidth="1.4" />

        <text x={padL} y={H - 8} fill="#8bb4c7" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">
          Shore A (+{pfe.shoreAVoltageKv.toFixed(2)} kV)
        </text>
        <text x={W - padR} y={H - 8} textAnchor="end" fill="#8bb4c7" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">
          Shore B ({pfe.shoreBVoltageKv.toFixed(2)} kV)
        </text>
      </svg>
    </div>
  );
}
