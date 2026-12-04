import type { OtdrLocalization } from "../engine/types";
import type { TranslationBundle } from "../i18n/translations";

interface OtdrTraceChartProps {
  otdr: OtdrLocalization;
  t: TranslationBundle;
}

export default function OtdrTraceChart({ otdr, t }: OtdrTraceChartProps) {
  const W = 760;
  const H = 265;
  const padL = 56;
  const padR = 24;
  const padT = 20;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxKm = Math.max(otdr.cableLengthKm, 100);
  const yMin = -68;
  const yMax = 0;

  const xKm = (km: number) => padL + (km / maxKm) * plotW;
  const yDb = (db: number) => padT + ((yMax - Math.max(yMin, Math.min(yMax, db))) / (yMax - yMin)) * plotH;

  const tracePoints = otdr.trace
    .map((pt) => `${xKm(pt.distanceKm).toFixed(1)},${yDb(pt.backscatterDb).toFixed(1)}`)
    .join(" ");

  const faultX = xKm(otdr.faultDistanceKm);
  const faultPeak = otdr.trace.find((pt) => pt.isFaultEvent);
  const faultY = yDb(faultPeak?.backscatterDb ?? -10);
  const floorY = yDb(-62);

  return (
    <div className="chart-frame">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={t.otdr.traceTitle}>
        {[0, -15, -30, -45, -62].map((db) => {
          const y = yDb(db);
          return (
            <g key={`db-${db}`}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke={db === -62 ? "rgba(244,63,94,0.35)" : "rgba(148,210,224,0.12)"}
                strokeDasharray="4 4"
              />
              <text x={padL - 8} y={y + 4} textAnchor="end" fill="#92BAC9" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                {db} dB
              </text>
            </g>
          );
        })}

        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const km = Math.round(maxKm * f);
          const x = padL + f * plotW;
          return (
            <text key={`x-${f}`} x={x} y={H - 12} textAnchor="middle" fill="#92BAC9" fontSize="10" fontFamily="IBM Plex Mono, monospace">
              {km.toLocaleString()} km
            </text>
          );
        })}

        {/* Vertical fault crosshair */}
        <line x1={faultX} y1={padT} x2={faultX} y2={H - padB} stroke="#F43F5E" strokeWidth="1.5" strokeDasharray="4 3" />

        {/* Noise floor label */}
        <text x={W - padR - 6} y={floorY - 5} textAnchor="end" fill="#FDA4AF" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
          COTDR Noise Floor (-62 dB)
        </text>

        {/* Backscatter trace */}
        <polyline points={tracePoints} fill="none" stroke="#06B6D4" strokeWidth="2.1" />

        {/* Repeater ticks */}
        {otdr.trace
          .filter((pt) => pt.isRepeater)
          .slice(0, 24)
          .map((pt) => (
            <circle
              key={`rep-${pt.distanceKm}`}
              cx={xKm(pt.distanceKm)}
              cy={yDb(pt.backscatterDb)}
              r="2.2"
              fill="#F59E0B"
              opacity="0.8"
            />
          ))}

        {/* Fresnel fault beacon */}
        <circle cx={faultX} cy={faultY} r="7.5" fill="rgba(244,63,94,0.28)" stroke="#F43F5E" strokeWidth="1.8" />
        <circle cx={faultX} cy={faultY} r="3.2" fill="#F43F5E" />
        <text
          x={faultX > W * 0.65 ? faultX - 12 : faultX + 12}
          y={Math.max(padT + 14, faultY - 4)}
          textAnchor={faultX > W * 0.65 ? "end" : "start"}
          fill="#FDA4AF"
          fontSize="10.5"
          fontWeight="700"
          fontFamily="IBM Plex Mono, monospace"
        >
          BREAK @ {otdr.faultDistanceKm.toFixed(0)} km ({otdr.fresnelReflectionDb.toFixed(1)} dB)
        </text>
      </svg>
    </div>
  );
}
