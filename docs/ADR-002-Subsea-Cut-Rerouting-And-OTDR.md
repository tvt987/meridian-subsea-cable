# ADR-002: Multi-Corridor Subsea Cable-Cut Rerouting & COTDR Fault Localization

- **Status:** Accepted
- **Date:** 2026-12-04
- **Owners:** Meridian Subsea Network Resilience Engineering

## Context

Roughly 70% of submarine cable outages originate from commercial maritime activity (ship anchor drags on shallow continental shelves and fishing trawler snags), while deep-ocean cuts are predominantly triggered by seismic turbidity currents in subduction trenches (e.g., Luzon Strait, Japan Trench) or high-voltage PFE shunt faults. Strategic chokepoints such as the Red Sea / Bab el-Mandeb corridor carry a critical share of Europe-Asia traffic; a single or multi-cable sever requires deterministic optical restoration across diverse maritime corridors alongside accurate Coherent OTDR (COTDR) fault localization for cable repair ship dispatch.

## Decision

We implement a deterministic bi-connected subsea topology graph (`8` Cable Landing Stations, `11` submarine cables) spanning four macro corridors:

- **Trans-Atlantic** (`NY <-> Cornwall`, `NY <-> Marseille`, `Cornwall <-> Marseille`)
- **Red Sea / Bab el-Mandeb** (`Marseille <-> Suez <-> Mumbai`)
- **Cape of Good Hope Diversity Bypass** (`Cornwall <-> Mumbai` via southern ocean waypoints)
- **Trans-Pacific & Indian Ocean** (`Mumbai <-> Singapore <-> Tokyo <-> LA`, plus `Singapore <-> LA` Equatorial Guam bypass and `LA <-> NY` Americas bridge)

### 1. Ranked Shortest-RTT Multi-Corridor Pathfinding

When one or more cables are severed, `FaultRerouteEngine`:

1. Computes the healthy **Primary Baseline** path between `SourceHubId` and `TargetHubId` using fiber propagation RTT:
   $$\text{RTT} = \frac{2 \cdot L_{\text{km}} \cdot n_{\text{eff}}}{c} + H \cdot 0.85\ \text{ms}, \quad n_{\text{eff}} = 1.4682$$
2. Removes all severed cable IDs and evaluates simple loop-free bypass paths (up to 6 hops), ranking the top 3 corridors by ascending RTT.
3. Computes exact **RTT Latency Delta (`+ms` / `+%`)**, **Bottleneck Segment Capacity (`Tbps`)**, **Capacity Headroom (`Tbps` / `+%`)**, **Post-Failover Utilization (`%`)**, and **Worst-Segment GSNR (`dB`)**.
4. Flags `RESTORED_FULL_CAPACITY`, `RESTORED_CONGESTED` (headroom `< 0 Tbps`), or `ISOLATED_NO_BYPASS`.

### 2. COTDR Backscatter Trace & Geodesic Antimeridian Localization

- Generates a 73-sample submarine COTDR trace modeling Rayleigh attenuation decay, periodic EDFA micro-splice dips, a fault-class-specific Fresnel reflection peak (`-14.2 dB` anchor drag vs `-22.5 dB` seismic vs `-28.0 dB` shunt fault), and post-break noise-floor collapse (`-62 dB`).
- Interpolates exact `(FaultLat, FaultLon)` along the cable's maritime waypoint polyline using antimeridian-safe longitude wrapping (`+/-180 deg`) so Trans-Pacific faults never warp across the Prime Meridian.
- Estimates seabed depth and marine repair dispatch vessel / MTTR days (`CS Rene Descartes`, `CS Sovereign`, `CS Responder`, `CS Leon Thevenin`, etc.).

### 3. OpenConfig / NETCONF Protection Switch Export

`NetconfExportEngine` materializes active EDFA target gains, operational modulation modes, and `<optical-protection-switch>` bypass telemetry into RFC 6241 NETCONF XML, OpenConfig JSON, and Telcordia SR-4731-inspired COTDR repair tickets.

## Consequences

- Operators and automated controllers can evaluate single-cut and dual-cut chokepoint scenarios (e.g., simultaneous Red Sea + Cape outages forcing Trans-Pacific circumnavigation) with sub-millisecond computation latency.
- The 3D WebGL Globe synchronizes directly with `OtdrLocalization.FaultLat/FaultLon` to flash the exact fault beacon and illuminate the emerald reroute bypass corridor.
