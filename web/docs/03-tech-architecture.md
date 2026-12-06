# 03. Công Nghệ Bên Trong / Tech Stack & Architecture — Meridian Subsea v4.0

> Tài liệu phân tích chi tiết ngăn xếp công nghệ, kiến trúc song sinh `.NET 10` / `TypeScript`, các mô hình toán-vật lý quang học, đường ống đồ họa WebGL2 `0 PointLights`, chiến lược chống giật lag **60 FPS / SwiftShader** và chuẩn bảo mật **OWASP Strict CSP** đang vận hành trực tiếp trong mã nguồn **Meridian Subsea v4.0**.

---

## 1. Ngăn Xếp Công Nghệ Chính Xác / Exact Technology Stack

### Frontend & 3D WebGL2 Engine (`web/package.json`)
| Thành Phần / Component | Phiên Bản / Version | Vai Trò Trong Hệ Thống / Role |
| :--- | :--- | :--- |
| **React & React DOM** | `^19.0.0` | Giao diện Mission Command Shell, `React.lazy` + `Suspense`, pure JSX renderers |
| **Three.js** | `^0.170.0` | Động cơ WebGL2 3D, `InstancedMesh`, custom `ShaderMaterial`, procedural PBR & PMREM |
| **TypeScript** | `^5.7.2` | `strict: true`, `noUnusedLocals`, `noUnusedParameters`, `target: ES2022` |
| **Vite** | `^6.0.6` | Build ES2022, `@vitejs/plugin-react ^4.3.4`, `manualChunks` tách gói tối ưu |
| **Vitest** | `^2.1.8` | Bộ kiểm thử đơn vị & hợp đồng vật lý (`tests/golden_vectors.json`, choreography, docs) |
| **Node.js Runtime** | `22.x` | Môi trường build CI/CD (`node:22-alpine` trong `docker-compose.yml` và GitHub Actions) |

### Backend Optical Physics API (`services/subsea-optical-dotnet/`)
| Thành Phần / Component | Phiên Bản / Config | Vai Trò Trong Hệ Thống / Role |
| :--- | :--- | :--- |
| **.NET & ASP.NET Core** | `net10.0` | Minimal API hiệu năng cao (`MeridianSubsea.Api`) + thư viện miền thuần (`MeridianSubsea.Domain`) |
| **Compiler Hardening** | `Directory.Build.props` | `Nullable=enable`, `TreatWarningsAsErrors=true`, `AnalysisLevel=latest`, `Deterministic=true` |
| **API Specification** | `OpenAPI 3.1.0` | Hợp đồng REST chuẩn hóa tại `openapi/openapi.yaml` |
| **Containerization** | Multi-stage Docker | `mcr.microsoft.com/dotnet/sdk:10.0` -> `aspnet:10.0`, chạy non-root `USER $APP_UID`, tắt diagnostics |
| **Backend Test Suite** | `xUnit` + `WebApplicationFactory` | Kiểm thử miền vật lý, đối soát `golden_vectors.json` và integration test HTTP thật |

---

## 2. Kiến Trúc Mô-đun Toàn Hệ Thống / Modular Monorepo Architecture

```text
meridian-subsea-cable/
├── .github/workflows/ci-and-deploy.yml        # Song song .NET 10 xUnit + Node 22 Vitest + GitHub Pages
├── docker-compose.yml                         # Triển khai full-stack subsea-optical-api (:8080) + web (:5173)
├── openapi/openapi.yaml                       # Đặc tả OpenAPI 3.1.0 cho REST endpoints
├── tests/golden_vectors.json                  # Bộ vector chuẩn vàng đối soát 1:1 giữa .NET 10 & TypeScript
├── docs/                                      # ADR-001, ADR-002 + 4 tài liệu Engineering Dossier (01..04)
├── services/subsea-optical-dotnet/
│   ├── src/MeridianSubsea.Domain/             # Pure C# kernels: OpticalLinkBudget, FaultReroute, PfePower, NetconfExport
│   ├── src/MeridianSubsea.Api/Program.cs      # Minimal API: /health, /api/v1/cables, /link-budget, /fault-reroute, /pfe-profile, /export-netconf
│   └── tests/MeridianSubsea.Tests/            # 5 bộ xUnit tests (Optical, Fault/OTDR, Netconf, GoldenVectors, ApiIntegration)
└── web/
    ├── index.html                             # Strict OWASP CSP meta (0 unsafe-eval, 0 inline scripts)
    ├── vite.config.ts                         # manualChunks: three, react, graphics-aaa, workbench-deep
    ├── docs/                                  # 4 file Markdown nguồn nhúng trực tiếp qua Vite ?raw
    └── src/
        ├── App.tsx                            # Persistent NOC Shell + Lazy Stage, Workbench & Docs Reader
        ├── engine/                            # opticalBudget, faultReroute, pfePower, resilienceEngine, netconfExport, subseaActivityDirector, apiClient
        ├── graphics/                          # studioStageRuntime, subseaSceneBuilder, livingSubseaActors, subseaShaders, proceduralPbrFoundry, proceduralPmrem
        ├── components/                        # SubseaMissionStage3D, SubseaWorkbenchDrawer, ProjectDocsDrawer, 6 SVG charts, OutageSitRepPrintable
        └── i18n/translations.ts               # Từ điển song ngữ EN / VI hoàn chỉnh
```

### Cơ Chế Zero-Error Dual-Mode API Client (`web/src/engine/apiClient.ts`)
- Khi chạy trên môi trường tĩnh (GitHub Pages hoặc static preview), `detectInitialApiMode()` tự động kích hoạt chế độ **`DETERMINISTIC_TWIN`**, tuyệt đối **không** gửi yêu cầu mù `fetch('http://localhost:8080/...')` nhằm đảm bảo `0` lỗi `ERR_CONNECTION_REFUSED` và `0` vi phạm CSP.
- Khi triển khai cùng reverse proxy / Docker Compose với cờ `?api=live`, hệ thống tự động gọi cùng nguồn `/api/v1/*` tới `.NET 10 API` (`GET /api/v1/cables`, `POST /api/v1/link-budget`, `/api/v1/fault-reroute`, `/api/v1/pfe-profile`, `/api/v1/export-netconf`) và dự phòng mượt về Twin nếu mạng gián đoạn.

---

## 3. Các Động Cơ Tính Toán Lõi / Core Physics & Simulation Engines

### 3.1 Động Cơ Ngân Sách Quang EDFA & Mô Hình Nhiễu Gaussian (`opticalBudget.ts` / `OpticalLinkBudgetEngine.cs`)
- **Hằng số vật lý chuẩn:** Hằng số Planck `h = 6.62607015e-34 J*s`, tần số tham chiếu `nu = 193.1 THz`, băng thông nhiễu tham chiếu `B_ref = 12.5 GHz` (`0.1 nm`), chiết suất sợi quang `n_eff = 1.4682`, tốc độ ánh sáng `c = 299,792.458 km/s`, tốc độ ký hiệu `R_s = 35 Gbaud`, dư thừa SD-FEC `15%`, suy hao triển khai `1.8 dB`, giới hạn khuếch đại bão hòa EDFA `G_max = 22.0 dB`.
- **Tích lũy ASE & NLI phi tuyến Kerr:**
  * Nhiễu ASE mỗi chặng: `P_ASE,1 = F_lin * (G_lin - 1) * h * nu * B_ref`.
  * Nhiễu NLI mỗi chặng: `P_NLI,1 = eta_span * P_ch^3` với hệ số `eta_base = 1.9e-5 / mW^2` (`C-Band`) hoặc `3.2e-5 / mW^2` (`C+L Band`) chuẩn hóa theo chiều dài phi tuyến hiệu dụng `L_eff`.
  * Công suất phát tối ưu giải tích: `P_opt = (P_ASE,1 / (2 * eta_span))^(1/3)` — tại đúng điểm cực đại lõm này, tỷ số `ASE / NLI` bằng đúng `2.0` (`3.0103 dB`).
- **Thang điều chế & Dung lượng Shannon-Hartley hai phân cực:** Chuyển đổi GSNR sang dung lượng thực (`PCS-64QAM >= 19.5 dB`, `PCS-16QAM >= 15.0 dB`, `8QAM >= 11.5 dB`, `QPSK >= 8.0 dB`, dưới `8.0 dB` là `BPSK-DEGRADED`).

### 3.2 Động Cơ Định Tuyến Sự Cố & Nội Suy COTDR (`faultReroute.ts` / `FaultRerouteEngine.cs`)
- **Tìm đường không vòng lặp (Loop-Free DFS Pathfinding):** Khi loại bỏ tập cáp đứt (đơn hoặc kép), thuật toán DFS duyệt tất cả đường đi đơn tối đa `6` chặng qua đồ thị 8 CLS / 11 tuyến cáp, sắp xếp top 3 hành lang theo RTT tăng dần: `RTT = (2 * L_km * 1.4682 / c) * 1000 + H * 0.85 ms`.
- **Dấu vết COTDR 73 mẫu & Nội suy kinh tuyến đổi ngày:** Mô phỏng suy hao Rayleigh, khấc sụt nhỏ tại mỗi bộ lặp EDFA, đỉnh phản xạ Fresnel đặc trưng 4 dạng đứt (`-14.2`, `-16.8`, `-22.5`, `-28.0 dB`), sụp xuống nền nhiễu `-62 dB`, đồng thời chuẩn hóa kinh độ `+/-180 deg` giúp cáp xuyên Thái Bình Dương (`CABLE-TP-NORTH`, `CABLE-TP-SOUTH`) định vị chính xác không bị kéo vắt qua kinh tuyến gốc.

### 3.3 Động Cơ Cấp Nguồn DC PFE Hai Đầu (`pfePower.ts` / `PfePowerEngine.cs`)
- Tính tổng điện áp hệ thống `V_total = I_line * (R_ohm_km * L) + N_rep * V_rep` (mặc định `0.95 A`, `0.92 Ohm/km`, `38 V/repeater`).
- Ở trạng thái chuẩn, điện áp chia đối xứng `+0.5 * V_total` và `-0.5 * V_total` với điểm đất ảo ở `L / 2`. Khi kích hoạt chạm đất nước biển tại `x_s`, điểm đất ảo ghim cứng tại `x_s`, buộc trạm bờ xa hơn gánh tỷ trọng điện áp lớn hơn và tự động phát cờ `overvoltageTrip` nếu vượt ngưỡng `maxPowerFeedKv` (`14 - 15 kV`).

### 3.4 Động Cơ Điều Phối Living World (`subseaActivityDirector.ts`)
- Máy trạng thái thuần (pure deterministic state machine) không phụ thuộc Three.js, quản lý 4 pha (`ROV_DIVE`, `CABLE_SPLICE`, `OTDR_PING`, `LINK_LIVE`, mỗi pha `7.5s`), giới hạn bước thời gian `MAX_DIRECTOR_DT = 0.05s` và ghi trực tiếp kết quả vào đối tượng `SubseaChoreographyPose` đã cấp phát trước (zero GC allocation trong vòng lặp `rAF`).

---

## 4. Đường Ống Đồ Họa 3D & Chiến Lược 60 FPS Anti-Lag

### 4.1 Kiến Trúc 0 PointLights & Shader GLSL Tùy Biến
- **Định mức ánh sáng nghiêm ngặt (`subseaSceneBuilder.ts`):** Toàn bộ cảnh chỉ dùng đúng **1 `DirectionalLight`** đổ bóng và **1 `HemisphereLight`**, kết hợp bản đồ môi trường IBL tiền nướng **`ObsidianLabPMREM`** (`0 ms` dựng lại khi chạy) và **0 `PointLight`** (được kiểm chứng tự động bằng unit test trong `subseaActivityDirector.test.ts`).
- **5 Bộ Shader GLSL Chuyên Biệt (`subseaShaders.ts`, `glslShaderLibrary.ts`):**
  1. `BathymetrySonarGLSL` — Quét chùm tia Sonar MBES 128 tia trên nền `DataTexture` `512x512` RGBA nướng sẵn một lần khi khởi tạo (chứa độ cao, độ dốc, độ cong và tán xạ âm).
  2. `PelagicWaterCapGLSL` — Sóng Gerstner mặt biển, phản xạ Fresnel và vệt rẽ nước của tàu `CS Rene Descartes`.
  3. `PelagicWaterColumnGLSL` — Cột nước bán trong suốt 4 mặt vách cắt đại dương.
  4. `VolumetricFieldGLSL` — Dải xung photon DWDM dọc 4 tuyến cáp, chùm đèn pha thể tích của `Triton ROV-07` và sóng xung kích đứt cáp.
  5. `PlanetaryEarthGLSL` + `PlanetaryLimbGLSL` — Bề mặt Trái Đất thủ tục và viền tán xạ khí quyển Rayleigh cho góc máy `GLOBAL`.
- **Gộp lệnh vẽ bằng `InstancedMesh`:** 32 gói tín hiệu quang (1 draw call), 18 cá biển sâu phát quang (1 draw call), 44 xung photon quỹ đạo (1 draw call), vòng trạng thái bộ lặp EDFA, 8 đèn hiệu CLS và tuyết biển (marine snow).

### 4.2 Bộ Điều Phối Đa Tầng GPU / SwiftShader (`studioStageRuntime.ts`)
`StudioStageRuntime` bảo đảm trải nghiệm **60 FPS** mượt mà trên GPU thật và tuyệt đối không treo hàng đợi trên bộ dựng phần mềm (SwiftShader / headless CI):

1. **Nhận diện tự động 2 tầng (`detectRenderTier`):**
   - `high-gpu`: Chạy không khóa FPS (`60 FPS`), shadow map `2048px` (`PCFSoftShadowMap`), DPR thích ứng (`hwDprScale` tự động hạ bậc `1.0 -> 0.85 -> 0.72` nếu EMA frame time vượt `24 ms` trong 6 khung hình liên tiếp).
   - `balanced-swiftshader`: Khóa DPR `<= 0.9`, shadow map `512px`, tắt `shadowMap.autoUpdate` (chỉ nướng bóng lại theo yêu cầu qua `invalidateShadows()`), giãn nhịp khung hình `>= 95 - 110 ms` chống nghẽn command buffer.
2. **Chống tắc nghẽn GPU bằng WebGL2 `fenceSync`:** Mỗi khung hình đặt đồng bộ `gl.fenceSync(SYNC_GPU_COMMANDS_COMPLETE, 0)` và kiểm tra phi chặn (`clientWaitSync(..., 0, 0)`) trước khi đẩy khung tiếp theo.
3. **Nhường tài nguyên thông minh (0% GPU khi không cần thiết):**
   - Tự tạm dừng khi ẩn tab (`visibilitychange`), khi trượt khỏi khung nhìn (`IntersectionObserver` ngưỡng `0.05`), nhường băng thông compositor `220 ms` trong cơn cuộn chuột (`handleScrollBurst`).
   - Lắng nghe sự kiện tùy biến **`window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused } }))`**: ngay khi người dùng mở hộp thoại **Docs & Tech**, nền WebGL dừng lập tức ở `0% GPU` để dành toàn bộ tài nguyên đọc tài liệu, và tự khôi phục khi đóng.
4. **Zero-Allocation `rAF` & Giải phóng tài nguyên triệt để:** Dùng `StageScratchPool` tái sử dụng toàn bộ `Vector3`, `Matrix4`, `Quaternion`, `Raycaster` ngoài vòng lặp `rAF`, chặn `dt <= 0.05s`, và thu hồi 100% geometry/material/texture/PMREM qua `DisposableRegistry`.

### 4.3 Phân Tách Gói Tải Lười (`vite.config.ts`)
- Tách tĩnh thành 4 chunk độc lập: `three`, `react`, `graphics-aaa`, `workbench-deep`.
- Tải lười bằng `React.lazy` + `Suspense` cho cả 3 thành phần nặng: `SubseaMissionStage3D`, `SubseaWorkbenchDrawer` và `ProjectDocsDrawer` (4 file `.md?raw` chỉ tải khi người dùng nhấn mở tài liệu).

---

## 5. Bảo Mật OWASP Strict CSP & Phòng Thủ Zero-XSS

Chính sách Content Security Policy khai báo trực tiếp trong `web/index.html`:

```text
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
font-src 'self' https://fonts.gstatic.com;
img-src 'self' data: blob:;
connect-src 'self';
object-src 'none';
base-uri 'self';
form-action 'self';
```

- **Tuyệt đối không dùng `unsafe-eval`**, không kịch bản nội tuyến (inline script), không `eval()`, không `Function()`.
- **Zero-XSS Rendering:** Cả trình xem tài liệu `ProjectDocsDrawer.tsx` (bộ phân tích Markdown thuần React JSX) lẫn khu vực xuất XML/JSON đều **không sử dụng `dangerouslySetInnerHTML` hay `innerHTML`**. Mọi chuỗi đầu ra NETCONF XML được mã hóa thực thể an toàn qua `escapeXml()` trong `netconfExport.ts`, và mọi đường dẫn trong Markdown chỉ cho phép giao thức `http://` hoặc `https://`.
