# ADR-001: EDFA Cascaded OSNR, Kerr Nonlinearity (GN-Model) & Shannon Link Budget

- **Status:** Accepted
- **Date:** 2026-12-04
- **Owners:** Meridian Subsea Optical Architecture

## Context

Modern trans-oceanic submarine fiber systems span 4,500 km to 18,500+ km across abyssal ocean basins using Space-Division Multiplexed (SDM) pure-silica-core ultra-low-loss fiber (`0.156–0.165 dB/km`) and cascaded Erbium-Doped Fiber Amplifier (EDFA) repeaters spaced every `60–85 km`. An accurate digital twin cannot rely solely on linear fiber attenuation; it must capture:

1. **Amplified Spontaneous Emission (ASE) accumulation** across `N` cascaded EDFA repeaters with realistic noise figure (`NF = 4.4–4.5 dB`).
2. **Fiber Kerr Nonlinear Interference (NLI)** so overdriving launch power degrades Generalized OSNR (GSNR) past the Gaussian Noise (GN) optimal launch power point.
3. **Band occupancy & SDM capacity scaling** across `C-Band` (`4.8 THz`, `96 x 50 GHz`) vs `C+L Band` (`9.6 THz`, `192 x 50 GHz`) and `12–24` fiber pairs.
4. **Double-ended DC Power Feed Equipment (PFE)** trunk voltage constraints across deep-sea copper conductors.

## Decision

Both `MeridianSubsea.Domain.OpticalLinkBudgetEngine` (`.NET 10`) and `web/src/engine/opticalBudget.ts` (`TypeScript`) implement an identical deterministic link-budget kernel:

### 1. Span Loss & EDFA Restoration Sawtooth

Given total cable length $L$ and nominal repeater spacing $L_{\text{nom}}$:

$$N_{\text{spans}} = \lceil L / L_{\text{nom}} \rceil, \quad L_{\text{eff}} = \frac{L}{N_{\text{spans}}}, \quad L_{\text{span,dB}} = \alpha \cdot L_{\text{eff}} + L_{\text{margin}}$$

Each EDFA restores $G_k = \min(L_{\text{span,dB}}, G_{\max})$ where $G_{\max} = 22.0\ \text{dB}$. When $L_{\text{span,dB}} > G_{\max}$, `gainSaturated = true` and the optical launch power walks down progressively across subsequent spans.

### 2. Cascaded ASE + GN-Model NLI Generalized OSNR

Using Planck's constant $h = 6.62607015 \times 10^{-34}\ \text{J}\cdot\text{s}$, $\nu = 193.1\ \text{THz}$, and reference noise bandwidth $B_{\text{ref}} = 12.5\ \text{GHz}$ ($0.1\ \text{nm}$):

$$P_{\text{ASE},1} = F_{\text{lin}} (G_{\text{lin}} - 1) h \nu B_{\text{ref}}$$

$$P_{\text{NLI},1} = \eta_{\text{span}} P_{\text{ch}}^3, \quad \text{GSNR}(k) = 10 \log_{10}\left(\frac{P_{\text{rx},k}}{k \cdot P_{\text{ASE},1} + \sum_{j=1}^k P_{\text{NLI},j}}\right)$$

By calculus on the GN model, the analytical optimal channel launch power is:

$$P_{\text{opt}} = \left(\frac{P_{\text{ASE},1}}{2 \eta_{\text{span}}}\right)^{1/3}$$

### 3. Dual-Polarization Shannon-Hartley Capacity

Converting GSNR into effective symbol-bandwidth SNR with transponder implementation penalty ($1.8\ \text{dB}$), symbol rate $R_s = 35\ \text{Gbaud}$, and SD-FEC overhead $15\%$:

$$\text{SE} = 2 \log_2(1 + \text{SNR}_{\text{eff}})(1 - 0.15), \quad C_{\text{total}} = \text{SE} \cdot R_s \cdot N_{\text{ch}} \cdot N_{\text{fp}}$$

## Consequences

- **1:1 Frontend/Backend Parity:** All numerical calculations execute offline in the browser with identical floating-point precision to the `.NET 10` REST API (`/api/v1/link-budget`).
- **Physical Fidelity:** Pushing channel launch power above optimal (`~0 dBm`) visibly degrades terminal GSNR due to Kerr NLI while widening repeater spacing reduces repeater PFE voltage at the expense of terminal OSNR.
