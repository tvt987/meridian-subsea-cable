# 04. Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix — Meridian Subsea v4.0

> Hồ sơ tổng hợp các năng lực **Solution Architect** và **Senior / Master Full-Stack & Graphics Engineer** được hiện thực hóa trực tiếp trong mã nguồn **Meridian Subsea v4.0**, kèm dẫn chứng tệp mã nguồn thực tế có thể kiểm chứng ngay trong repository.

---

## 1. Kiến Trúc Giải Pháp & Hệ Thống Phân Tán / Solution Architecture & Backend Engineering

### Tiếng Việt
- **Thiết kế Bản Sao Số Đối Xứng Đa Ngôn Ngữ (1:1 Deterministic Twin Pattern):** Xây dựng cùng một nhân vật lý viễn thông bằng hai ngôn ngữ **C# (.NET 10)** và **TypeScript (ES2022)**, khóa chặt độ lệch dấu phẩy động bằng bộ hợp đồng chung `tests/golden_vectors.json` (dùng quy tắc làm tròn `roundAwayFromZero` đồng nhất trên cả hai nền tảng).
- **Kiến trúc Backend Sạch & Contract-First API:** Tách biệt hoàn toàn miền nghiệp vụ thuần (`MeridianSubsea.Domain`, không phụ thuộc framework HTTP) khỏi lớp giao tiếp Minimal API (`MeridianSubsea.Api`), định nghĩa đầy đủ schema bằng **OpenAPI 3.1.0** (`openapi/openapi.yaml`) với kiểm tra đầu vào biên nghiêm ngặt trả mã `400 BadRequest` rõ ràng.
- **Tích Hợp Tiêu Chuẩn Ngành Viễn Thông (Telco Standards):** Tự động xuất cấu hình theo **RFC 6241 NETCONF XML**, **OpenConfig Optical Amplifier & Terminal Device YANG**, **RFC 7946 GeoJSON** cho GIS hàng hải và phiếu sửa cáp **Telcordia SR-4731 COTDR**.
- **Đóng Gói Container An Toàn & Triển Khai Không Lỗi:** Dockerfile `.NET 10` đa giai đoạn chạy dưới quyền `USER $APP_UID` (non-root), tích hợp `HEALTHCHECK`, kết hợp cơ chế phát hiện môi trường tự động (`?api=live` vs `DETERMINISTIC_TWIN`) đảm bảo ứng dụng chạy hoàn hảo cả trong Docker Compose lẫn GitHub Pages tĩnh.

### English
- **Cross-Language Deterministic Digital Twin Architecture:** Dual-implementation of optical physics, electrical PFE, and graph routing engines across `.NET 10` and `TypeScript`, continuously verified for bit-exact parity via shared `tests/golden_vectors.json`.
- **Clean Domain Separation & Contract-First REST:** Pure framework-agnostic domain library (`MeridianSubsea.Domain`), ASP.NET Core `.NET 10` Minimal API endpoints, OpenAPI 3.1.0 contract, and multi-stage non-root Docker delivery.
- **Telecom & GIS Interoperability:** Native generators for RFC 6241 NETCONF XML, OpenConfig JSON, RFC 7946 GeoJSON topology, and COTDR marine dispatch tickets with strict XML escaping.

---

## 2. Toán Học Ứng Dụng, Vật Lý Quang Học & Thuật Toán / Applied Math, Physics & Algorithms

- **Truyền Dẫn Quang Phi Tuyến (Optical Physics & Calculus):**
  * Mô hình hóa nhiễu lượng tử ASE của chuỗi bộ khuếch đại EDFA (`h * nu * B_ref`), cơ chế bão hòa khuếch đại `22.0 dB` làm suy giảm dần công suất dọc tuyến.
  * Ứng dụng giải tích tìm cực trị của mô hình Gaussian Noise (GN-Model) cho hiệu ứng Kerr phi tuyến (`P_opt = (P_ASE,1 / (2 * eta_span))^(1/3)`), xác minh tỷ số vật lý `ASE = 2 * NLI` (`3.0103 dB`).
  * Quy đổi GSNR sang hiệu suất phổ Shannon-Hartley hai phân cực (`35 Gbaud`, `15%` SD-FEC) và bậc điều chế thích ứng (`PCS-64QAM` tới `BPSK-DEGRADED`).
- **Kỹ Thuật Điện Cao Áp Biển Sâu (High-Voltage DC PFE):** Mô phỏng phân bố điện thế tuyến tính hai bờ `+/-15 kV` và bài toán giá trị biên khi xảy ra rò điện chạm đất nước biển bất đối xứng (dịch chuyển điểm nối đất ảo và kiểm tra trip quá áp).
- **Thuật Toán Đồ Thị & Trắc Địa Hàng Hải (Graph & Geodesic Algorithms):**
  * Tìm đường ngắn nhất theo độ trễ truyền ánh sáng (RTT) không lặp vòng (DFS tối đa 6 chặng) trong kịch bản đứt đơn và đứt kép đa hành lang.
  * Nội suy tọa độ địa lý an toàn qua kinh tuyến đổi ngày `+/-180 deg` (`normalizeDeltaLon`, `wrapLongitude`) và tính hải trình tàu sửa cáp theo công thức Haversine có hệ số vòng tránh luồng biển `1.18x`.

---

## 3. Đồ Họa 3D Thời Gian Thực, GLSL Shaders & Tối Ưu Hiệu Năng / 3D Graphics & Performance Engineering

- **Lập Trình Shader WebGL2 GLSL Thủ Công:** Tự viết 5 hệ shader chuyên sâu (quét Sonar 128 tia trên `DataTexture` tiền nướng `512x512`, mặt nước Fresnel sóng Gerstner kèm vệt rẽ nước tàu, cột nước đại dương, chùm đèn/dòng photon thể tích và bầu khí quyển tán xạ Rayleigh).
- **Dựng Hình Thủ Tục & Vật Liệu PBR (Procedural Geometry & PBR Foundry):** Xây dựng toàn bộ mô hình 3D bằng toán học (không phụ thuộc file `.glb` nặng): tàu `CS Rene Descartes` có cần trục chữ A và tời thủy lực (`ExtrudeGeometry`), bộ lặp EDFA & drone ngư lôi **`AUV-Meridian-04`** (`LatheGeometry`), cáp ôm đáy biển (`TubeGeometry` trên `CatmullRomCurve3`), robot hai tay máy **`Triton ROV-07`** kèm dòng xoáy tạo bọt, cá đuối manta đại dương và sứa phát quang sinh học, cùng bộ PBR kim loại/đá bazan sinh thủ tục và IBL `ObsidianLabPMREM`.
- **Kỹ Thuật Hiệu Năng 60 FPS & Anti-Lag Chuyên Sâu:**
  * Định mức **`0 PointLights`** triệt tiêu chi phí chiếu sáng đa nguồn trên fragment shader.
  * Gộp draw calls bằng `THREE.InstancedMesh` cho gói quang, đàn cá phát quang, xung quỹ đạo và tuyết biển.
  * Vòng lặp `rAF` **zero-allocation** (`StageScratchPool`), chặn bước thời gian `dt <= 0.05s`, giảm chấn độc lập tần số quét (`1 - exp(-k * dt)`), đồng bộ `WebGL2 fenceSync` phi chặn, hạ bậc DPR thích ứng, giãn nhịp SwiftShader và giao thức tạm dừng nền **`tvt:pause-bg-webgl`**.

---

## 4. Kiến Trúc Frontend React 19, UI/UX & Bảo Mật / Frontend Architecture, UI/UX & Security

- **Thiết Kế Giao Diện Hệ Thống Phức Hợp (Complex Mission UI/UX):** Bố cục Persistent NOC Shell giữ nguyên ngữ cảnh WebGL2 khi mở/đóng 5 mô-đun phân tích và trình xem tài liệu, độ tương phản HUD cao (`>= 7:1`), tương thích tuyệt đối `0px` tràn ngang trên cả Desktop (`1440x900`) và Mobile (`390x844`).
- **Trực Quan Hóa Dữ Liệu Kỹ Thuật (Custom SVG Engineering Charts):** Tự xây dựng 6 biểu đồ kỹ thuật nhẹ không phụ thuộc thư viện nặng: `GnConcavityChart`, `OsnrSawtoothChart`, `OtdrTraceChart`, `PfeVoltageChart`, `RerouteComparisonChart` và `OutageSitRepPrintable` (CSS `@media print` chuẩn A4).
- **Quốc Tế Hóa & Khả Năng Tiếp Cận (Bilingual i18n & A11y):** Song ngữ Anh/Việt (`EN`/`VI`) đồng bộ từ UI, thanh nhiệm vụ Living World tới bộ tài liệu; hệ thống phím tắt có bộ lọc `isEditableEventTarget` tránh xung đột nhập liệu; `prefers-reduced-motion` tôn trọng cài đặt người dùng.
- **An Toàn Web Chuẩn OWASP:** Áp dụng CSP nghiêm ngặt không `unsafe-eval`, trình phân tích và kết xuất Markdown 100% React JSX không `dangerouslySetInnerHTML` và phân tách bundle tối ưu bằng `React.lazy` + Vite `manualChunks`.

---

## 5. Kiểm Thử Tự Động, Kỷ Luật Chất Lượng & CI/CD / Testing & Quality Engineering

- **Độ Phủ Kiểm Thử Đa Tầng:**
  * **Backend `.NET 10` (xUnit):** 5 tệp kiểm thử (`OpticalLinkBudgetTests`, `FaultRerouteAndOtdrTests`, `NetconfExportTests`, `GoldenVectorsParityTests`, `SubseaApiIntegrationTests`) chạy ở cấu hình `Release` dưới cờ `TreatWarningsAsErrors=true`.
  * **Frontend `TypeScript` (Vitest):** 8 tệp kiểm thử (`opticalBudget`, `faultReroute`, `netconfExport`, `goldenVectors`, `catalogAndI18n`, `wave9Smoothness`, `subseaActivityDirector`, `projectDocs`) kiểm chứng vật lý, đối soát vector chuẩn, 0 PointLights, 0 UI emojis, an toàn tài liệu và giải phóng bộ nhớ Three.js.
  * **Kiểm Thử Thị Giác & Trình Duyệt Thật (Playwright):** Kiểm tra tự động trên Chromium + SwiftShader ở độ phân giải `1440x900` và `390x844`, ép tiêu chí `0` lỗi console/pageerror và `0px` tràn ngang.
- **CI/CD Tự Động Hóa (`.github/workflows/ci-and-deploy.yml`):** Pipeline GitHub Actions hai luồng song song (`backend-dotnet` + `frontend-web`) chặn triển khai nếu có bất kỳ lỗi biên dịch hoặc kiểm thử nào, chỉ phát hành lên GitHub Pages khi cả hai nhánh đạt 100% xanh.

---

## 6. Ma Trận Dẫn Chứng Kỹ Năng / Competency Evidence Matrix

| Nhóm Kỹ Năng / Domain | Kỹ Thuật & Công Cụ / Techniques & Tools | Dẫn Chứng Trực Tiếp Trong Mã Nguồn / Codebase Evidence |
| :--- | :--- | :--- |
| **Backend & API** | `.NET 10`, Minimal API, OpenAPI 3.1, Docker non-root | `services/subsea-optical-dotnet/src/MeridianSubsea.Api/Program.cs`, `Dockerfile`, `openapi/openapi.yaml` |
| **Optical & PFE Physics** | Cascaded EDFA ASE, Kerr GN-Model `P_opt`, Shannon, `+/-15 kV` PFE | `web/src/engine/opticalBudget.ts`, `pfePower.ts`, `services/.../OpticalLinkBudgetEngine.cs`, `PfePowerEngine.cs` |
| **Graph & Marine Logistics** | Loop-free DFS RTT Reroute, 73-pt COTDR, Antimeridian Geo, Haversine ETA | `web/src/engine/faultReroute.ts`, `resilienceEngine.ts`, `services/.../FaultRerouteEngine.cs` |
| **Telco Export & Security** | RFC 6241 NETCONF XML, OpenConfig, GeoJSON, Strict CSP, Zero-XSS JSX | `web/src/engine/netconfExport.ts`, `web/index.html`, `web/src/components/ProjectDocsDrawer.tsx` |
| **3D Graphics & Shaders** | Three.js `0.170`, 5 custom GLSL shaders, Procedural PBR/PMREM, Instancing | `web/src/graphics/subseaShaders.ts`, `subseaSceneBuilder.ts`, `livingSubseaActors.ts`, `proceduralPbrFoundry.ts` |
| **60 FPS & State Machines** | Dual-tier GPU/SwiftShader, WebGL2 `fenceSync`, Zero-alloc `rAF`, 4-Phase Director | `web/src/graphics/studioStageRuntime.ts`, `web/src/engine/subseaActivityDirector.ts`, `wave9Runtime.ts` |
| **Quality & DevOps** | xUnit + Vitest + Golden Vectors + Playwright + GitHub Actions | `tests/golden_vectors.json`, `web/src/engine/__tests__/*`, `.github/workflows/ci-and-deploy.yml` |
