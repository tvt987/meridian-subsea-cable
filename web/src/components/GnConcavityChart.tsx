import type { LaunchPowerSweepPoint, LinkBudgetResponse } from "../engine/types";

interface GnConcavityChartProps {
  sweep: readonly LaunchPowerSweepPoint[];
  budget: LinkBudgetResponse;
  title: string;
}

export default function GnConcavityChart({ sweep, budget, title }: GnConcavityChartProps) {
  const W = 340;
  const H = 182;
  const padL = 38;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const pMin = -6;
  const pMax = 6;
  const gMin = 0;
  const gMax = Math.max(28, Math.ceil((Math.max(...sweep.map((s) => s.terminalGsnrDb)) + 3) / 4) * 4);

  const xP = (p: number) => padL + ((Math.max(pMin, Math.min(pMax, p)) - pMin) / (pMax - pMin)) * plotW;
  const yG = (g: number) => padT + ((gMax - Math.max(gMin, Math.min(gMax, g))) / (gMax - gMin)) * plotH;

  const gsnrLine = sweep.map((pt) => `${xP(pt.launchPowerDbm).toFixed(1)},${yG(pt.terminalGsnrDb).toFixed(1)}`).join(" ");
  const aseLine = sweep.map((pt) => `${xP(pt.launchPowerDbm).toFixed(1)},${yG(pt.terminalAseOsnrDb).toFixed(1)}`).join(" ");
  const nliLine = sweep.map((pt) => `${xP(pt.launchPowerDbm).toFixed(1)},${yG(pt.terminalNliSnrDb).toFixed(1)}`).join(" ");

  const optX = xP(budget.optimalLaunchPowerDbm);
  const curX = xP(budget.launchPowerDbm);
  const curY = yG(budget.terminalGsnrDb);
  const qpskY = yG(8.0);

  return (
    <div className="mini-chart-card">
      <div className="mini-chart-head">
        <span>{title}</span>
        <span className="mono accent-gold">P_opt {budget.optimalLaunchPowerDbm.toFixed(2)} dBm</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={title}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = padT + f * plotH;
          const val = (gMax - f * (gMax - gMin)).toFixed(0);
          return (
            <g key={`gn-y-${f}`}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(148,210,224,0.12)" strokeDasharray="3 3" />
              <text x={padL - 5} y={y + 3.5} textAnchor="end" fill="#8bb4c7" fontSize="9" fontFamily="IBM Plex Mono, monospace">
                {val}
              </text>
            </g>
          );
        })}

        {[-6, -3, 0, 3, 6].map((p) => (
          <text
            key={`gn-x-${p}`}
            x={xP(p)}
            y={H - 8}
            textAnchor="middle"
            fill="#8bb4c7"
            fontSize="9"
            fontFamily="IBM Plex Mono, monospace"
          >
            {p > 0 ? `+${p}` : p}
          </text>
        ))}

        {/* QPSK floor */}
        <line x1={padL} y1={qpskY} x2={W - padR} y2={qpskY} stroke="#f59e0b" strokeWidth="1" strokeDasharray="4 3" opacity="0.7" />

        {/* Analytical P_opt vertical axis (ASE = 2 x NLI) */}
        <line x1={optX} y1={padT} x2={optX} y2={H - padB} stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="3 2" />
        <text
          x={Math.min(W - padR - 4, optX + 4)}
          y={padT + 10}
          fill="#fbbf24"
          fontSize="8.5"
          fontFamily="IBM Plex Mono, monospace"
        >
          ASE = 2x NLI
        </text>

        {/* ASE-only & Kerr NLI asymptotes */}
        <polyline points={aseLine} fill="none" stroke="#38bdf8" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.65" />
        <polyline points={nliLine} fill="none" stroke="#d946ef" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.65" />

        {/* Strictly Concave GN-Model GSNR curve */}
        <polyline points={gsnrLine} fill="none" stroke="#10b981" strokeWidth="2.2" />

        {/* Active Launch Power Marker */}
        <circle cx={curX} cy={curY} r="5.5" fill="rgba(16,185,129,0.28)" stroke="#34d399" strokeWidth="1.6" />
        <circle cx={curX} cy={curY} r="2.4" fill="#34d399" />
      </svg>
      <div className="mini-legend-row">
        <span><i className="sw-emerald" />GSNR</span>
        <span><i className="sw-cyan" />ASE OSNR</span>
        <span><i className="sw-magenta" />Kerr NLI</span>
        <span><i className="sw-gold" />P_opt Peak</span>
      </div>
    </div>
  );
}
