# Meridian Subsea v3.0 — Trans-Oceanic Subsea Fiber 3D Globe, EDFA OSNR & Cable-Cut Reroute Twin

[![Live Interactive Twin](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-06B6D4?style=flat-square)](https://tvt987.github.io/meridian-subsea-cable/)
[![.NET 10 Backend](https://img.shields.io/badge/.NET%2010-70%20xUnit%20Tests-10B981?style=flat-square)](services/subsea-optical-dotnet/MeridianSubsea.sln)
[![React 19 + Three.js](https://img.shields.io/badge/React%2019%20%2B%20Three.js-55%20Vitest%20Tests-22D3EE?style=flat-square)](web/package.json)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1.0-F59E0B?style=flat-square)](openapi/openapi.yaml)

**Meridian Subsea v3.0** is a full-stack submarine optical networking digital twin combining a **.NET 10 Minimal API** (`MeridianSubsea.Domain` + `MeridianSubsea.Api`) with an exact 1:1 **React 19 + TypeScript + Three.js** interactive workbench in a bespoke **Maritime Deep Teal** hydrographic design system with full **EN / VI** bilingual localization.

---

## Live Interactive Workbench

- **Live URL:** [https://tvt987.github.io/meridian-subsea-cable/](https://tvt987.github.io/meridian-subsea-cable/)
- **4 Analytical Modules:**
  1. **01 3D Subsea Globe:** Interactive bathymetric Three.js Earth globe (`OrbitControls`, `GLOBAL / RED SEA / PACIFIC` camera presets, SVG fallback) with glowing cyan DWDM `TubeGeometry` subsea cable arcs connecting 8 global Cable Landing Stations (`NY`, `Cornwall`, `Marseille`, `Suez`, `Mumbai`, `Singapore`, `Tokyo`, `LA`), live photon packets, pulsing crimson anchor-cut fault flash, and radiant emerald bypass corridors.
  2. **02 EDFA OSNR Budget:** Real ultra-low-loss fiber attenuation (`0.14–0.25 dB/km`), EDFA repeater spacing (`50–120 km`), ASE noise figure (`NF = 3.5–7.5 dB`), Kerr NLI Gaussian Noise (GN) optimal launch power, C-band vs C+L band dual-polarization Shannon capacity (`Tbps`), double-ended DC PFE trunk voltage (`kV`), and a dual-axis SVG Optical Power & Cumulative GSNR Sawtooth chart.
  3. **03 Cable-Cut Reroute:** Single-cut and compound dual-cut chokepoint simulation across **Trans-Atlantic**, **Red Sea / Bab el-Mandeb**, **Cape of Good Hope**, and **Trans-Pacific** corridors with ranked shortest-RTT failover paths, RTT latency delta (`+ms / +%`), bottleneck capacity headroom (`Tbps`), and post-failover utilization charts.
  4. **04 OTDR & Export:** Coherent Submarine OTDR (COTDR) backscatter & Fresnel reflection trace (`-14.2 dB` anchor drag vs `-22.5 dB` seismic vs `-28.0 dB` shunt fault), cable repair ship dispatch telemetry, and live **RFC 6241 NETCONF XML**, **OpenConfig JSON**, and **COTDR Repair Ticket JSON** exporters.

---

## Architecture Overview

```text
meridian-subsea-cable/
├── .github/workflows/ci-and-deploy.yml        # .NET 10 xUnit + Vitest + Vite 6 + GitHub Pages
├── docs/
│   ├── ADR-001-EDFA-OSNR-And-Shannon-Link-Budget.md
│   └── ADR-002-Subsea-Cut-Rerouting-And-OTDR.md
├── openapi/
│   └── openapi.yaml                           # OpenAPI 3.1.0 specification (5 REST endpoints)
├── services/subsea-optical-dotnet/
│   ├── Directory.Build.props                  # .NET 10, Nullable, TreatWarningsAsErrors=true
│   ├── Dockerfile                             # Multi-stage SDK 10.0 -> ASP.NET 10.0 non-root
│   ├── MeridianSubsea.sln                     # Classic Visual Studio solution
│   ├── src/MeridianSubsea.Domain/             # Pure optical physics, OTDR, rerouting & NETCONF
│   ├── src/MeridianSubsea.Api/                # Minimal API (5 REST endpoints + /health)
│   └── tests/MeridianSubsea.Tests/            # 70 xUnit unit + WebApplicationFactory tests
├── web/                                       # Vite 6 + React 19 + TypeScript + Three.js
│   ├── index.html                             # Strict OWASP CSP meta (zero unsafe-eval)
│   ├── vite.config.ts                         # manualChunks (three, react) + React.lazy
│   └── src/
│       ├── engine/                            # Exact 1:1 TypeScript optical twin + 55 Vitest tests
│       ├── components/                        # SubseaGlobe3D, SVG Charts, 4 Lazy Tabs
│       └── i18n/translations.ts               # Full EN / VI bilingual dictionary
└── docker-compose.yml
```

---

## REST API Endpoints (`.NET 10`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Service heartbeat, runtime metadata, hub & cable counts |
| `GET` | `/api/v1/cables` | All 8 Cable Landing Stations & 11 subsea trunks with baseline GSNR/Tbps/RTT |
| `POST` | `/api/v1/link-budget` | Compute DWDM EDFA repeater sawtooth, ASE/NLI GSNR, Shannon capacity & PFE kV |
| `POST` | `/api/v1/fault-reroute` | Localize subsea cable cut via COTDR & rank multi-corridor bypass paths |
| `POST` | `/api/v1/export-netconf` | Export RFC 6241 NETCONF XML, OpenConfig JSON, or COTDR marine repair ticket |

---

## Quick Start

### 1. Run `.NET 10` Backend & 70 xUnit Tests

```bash
cd services/subsea-optical-dotnet
dotnet test MeridianSubsea.sln -c Release
dotnet run --project src/MeridianSubsea.Api
```

### 2. Run Frontend Workbench & 55 Vitest Tests

```bash
cd web
npm ci
npm test
npm run dev
```

### 3. Containerized Full Stack

```bash
docker compose up --build
```

---

## Verification & Quality Gates

- **Total Automated CI Tests:** **125** (`70` .NET 10 xUnit + `55` TypeScript Vitest), `0` compiler warnings under `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`.
- **Security & Performance:** Strict OWASP Content Security Policy (`0` `unsafe-eval`, `0` `innerHTML`/`eval` sinks), `React.lazy` + `Suspense` + `manualChunks` code splitting.
- **Documentation:** See [ADR-001](docs/ADR-001-EDFA-OSNR-And-Shannon-Link-Budget.md) and [ADR-002](docs/ADR-002-Subsea-Cut-Rerouting-And-OTDR.md) for physical models and mathematical derivations.
