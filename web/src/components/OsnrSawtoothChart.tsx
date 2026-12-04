import type { LinkBudgetResponse } from "../engine/types";
import type { TranslationBundle } from "../i18n/translations";

interface OsnrSawtoothChartProps {
  budget: LinkBudgetResponse;
  t: TranslationBundle;
}

export default function OsnrSawtoothChart({ budget, t }: OsnrSawtoothChartProps) {
  const W = 760;
  const H = 310;
  const padL = 56;
  const padR = 54;
  const padT = 22;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxKm = Math.max(budget.cableLengthKm, 100);
  const pMin = -18;
  const pMax = 6;
  const osnrMin = 0;
  const osnrMax = 38;

  const xKm = (km: number) => padL + (km / maxKm) * plotW;
  const yPow = (dbm: number) => padT + ((pMax - Math.max(pMin, Math.min(pMax, dbm))) / (pMax - pMin)) * plotH;
  const yOsnr = (db: number) => padT + ((osnrMax - Math.max(osnrMin, Math.min(osnrMax, db))) / (osnrMax - osnrMin)) * plotH;

  // Downsample sawtooth nicely if cable has > 44 spans so every tooth remains crisp
  const profile = budget.sawtoothProfile;
  const stride = Math.max(1, Math.ceil(profile.length / 44));
  const sawPoints: string[] = [];
  if (profile.length > 0) {
    sawPoints.push(`${xKm(0).toFixed(1)},${yPow(budget.launchPowerDbm).toFixed(1)}`);
    for (let i = 0; i < profile.length; i += stride) {
      const pt = profile[i];
      sawPoints.push(`${xKm(pt.distanceEndKm).toFixed(1)},${yPow(pt.inputPowerDbm).toFixed(1)}`);
      sawPoints.push(`${xKm(pt.distanceEndKm).toFixed(1)},${yPow(pt.outputPowerDbm).toFixed(1)}`);
    }
    const last = profile[profile.length - 1];
    sawPoints.push(`${xKm(last.distanceEndKm).toFixed(1)},${yPow(last.outputPowerDbm).toFixed(1)}`);
  }

  const gsnrPoints = profile
    .filter((_, idx) => idx % stride === 0 || idx === profile.length - 1)
    .map((pt) => `${xKm(pt.distanceEndKm).toFixed(1)},${yOsnr(pt.cumulativeGsnrDb).toFixed(1)}`)
    .join(" ");

  const asePoints = profile
    .filter((_, idx) => idx % stride === 0 || idx === profile.length - 1)
    .map((pt) => `${xKm(pt.distanceEndKm).toFixed(1)},${yOsnr(pt.cumulativeAseOsnrDb).toFixed(1)}`)
    .join(" ");

  const qpskY = yOsnr(8.0);
  const lastPt = profile[profile.length - 1];

  return (
    <div className="chart-frame">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={t.budget.chartTitle}>
        <defs>
          <linearGradient id="gsnrFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = padT + f * plotH;
          const pLabel = (pMax - f * (pMax - pMin)).toFixed(0);
          const oLabel = (osnrMax - f * (osnrMax - osnrMin)).toFixed(0);
          return (
            <g key={`grid-${f}`}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(148,210,224,0.12)" strokeDasharray="3 3" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fill="#06B6D4" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                {pLabel}
              </text>
              <text x={W - padR + 8} y={y + 4} textAnchor="start" fill="#10B981" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                {oLabel}
              </text>
            </g>
          );
        })}

        {/* X ticks */}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const km = Math.round(maxKm * f);
          const x = padL + f * plotW;
          return (
            <g key={`x-${f}`}>
              <line x1={x} y1={padT} x2={x} y2={H - padB} stroke="rgba(148,210,224,0.08)" />
              <text x={x} y={H - padB + 18} textAnchor="middle" fill="#92BAC9" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                {km.toLocaleString()} km
              </text>
            </g>
          );
        })}

        {/* Axes titles */}
        <text x={14} y={H / 2} transform={`rotate(-90 14 ${H / 2})`} textAnchor="middle" fill="#06B6D4" fontSize="10" fontFamily="IBM Plex Mono, monospace">
          Optical Power (dBm)
        </text>
        <text x={W - 12} y={H / 2} transform={`rotate(90 ${W - 12} ${H / 2})`} textAnchor="middle" fill="#10B981" fontSize="10" fontFamily="IBM Plex Mono, monospace">
          OSNR / GSNR (dB)
        </text>

        {/* QPSK FEC threshold */}
        <line x1={padL} y1={qpskY} x2={W - padR} y2={qpskY} stroke="#F59E0B" strokeWidth="1.4" strokeDasharray="5 4" />
        <text x={padL + 6} y={qpskY - 5} fill="#F59E0B" fontSize="10" fontFamily="IBM Plex Mono, monospace">
          QPSK FEC 8.0 dB
        </text>

        {/* Optical Power Sawtooth */}
        <polyline
          points={sawPoints.join(" ")}
          fill="none"
          stroke="#06B6D4"
          strokeWidth="1.65"
          opacity="0.88"
        />

        {/* ASE-Only OSNR Dashed Curve */}
        <polyline
          points={asePoints}
          fill="none"
          stroke="#38BDF8"
          strokeWidth="1.4"
          strokeDasharray="4 4"
          opacity="0.72"
        />

        {/* Cumulative GSNR Area + Curve */}
        {profile.length > 0 && (
          <polygon
            points={`${xKm(profile[0].distanceEndKm).toFixed(1)},${(H - padB).toFixed(1)} ${gsnrPoints} ${xKm(lastPt.distanceEndKm).toFixed(1)},${(H - padB).toFixed(1)}`}
            fill="url(#gsnrFill)"
          />
        )}
        <polyline points={gsnrPoints} fill="none" stroke="#10B981" strokeWidth="2.4" />

        {/* Terminal GSNR marker */}
        {lastPt && (() => {
          const lx = xKm(lastPt.distanceEndKm);
          const ly = yOsnr(lastPt.cumulativeGsnrDb);
          const pillW = 166;
          const pillH = 22;
          const pillX = lx - pillW - 10;
          const pillY = Math.max(padT + 4, ly - 28);
          return (
            <g>
              <circle cx={lx} cy={ly} r="4.8" fill="#10B981" stroke="#06131A" strokeWidth="1.6" />
              <rect
                x={pillX}
                y={pillY}
                width={pillW}
                height={pillH}
                rx="6"
                fill="#06131A"
                fillOpacity="0.92"
                stroke="#10B981"
                strokeWidth="1.2"
              />
              <text
                x={pillX + pillW / 2}
                y={pillY + 14.5}
                textAnchor="middle"
                fill="#34D399"
                fontSize="10.5"
                fontWeight="700"
                fontFamily="IBM Plex Mono, monospace"
              >
                {budget.terminalGsnrDb.toFixed(2)} dB ({budget.modulationFormat})
              </text>
            </g>
          );
        })()}
      </svg>

      <div className="chart-legend-row">
        <span className="legend-item">
          <span className="legend-swatch" style={{ background: "#06B6D4" }} />
          {t.budget.legendPower}
        </span>
        <span className="legend-item">
          <span className="legend-swatch" style={{ background: "#10B981" }} />
          {t.budget.legendGsnr}
        </span>
        <span className="legend-item">
          <span className="legend-swatch" style={{ background: "#38BDF8" }} />
          {t.budget.legendAse}
        </span>
        <span className="legend-item">
          <span className="legend-swatch" style={{ background: "#F59E0B" }} />
          {t.budget.legendQpsk}
        </span>
      </div>
    </div>
  );
}
