# 02. Hướng Dẫn Sử Dụng / User Guide — Meridian Subsea v4.0

> Tài liệu hướng dẫn từng bước cách vận hành **Meridian Subsea v4.0**: điều khiển sân khấu 3D đáy biển, theo dõi 4 pha tác chiến đồng bộ của robot hai tay máy **`Triton ROV-07`**, drone tự hành **`AUV-Meridian-04`** và tàu cáp **`CS Rene Descartes`**, mô phỏng đứt cáp **Bab el-Mandeb Cut Reroute**, tối ưu công suất **DWDM** và xuất cấu hình mạng quang chuẩn quốc tế.

---

## 1. Bố Cục Giao Diện Trung Tâm Điều Hành / NOC Workspace Overview

Giao diện được thiết kế theo chuẩn phòng điều hành mạng viễn thông (Persistent Mission Command Shell), giữ sân khấu 3D sống liên tục không bao giờ bị tải lại khi chuyển công cụ:

| Khu Vực / Region | Vị Trí / Position | Chức Năng Chính / Core Purpose |
| :--- | :--- | :--- |
| **Thanh Lệnh Trên (`noc-masthead`)** | Đỉnh trang (`50px`) | Ẩn/hiện danh sách cáp, trạng thái sự cố (`FAULT REROUTE ACTIVE` / `CORRIDORS NOMINAL`), KPI toàn cầu (`11` tuyến / `78,660 km` / `Pbps`), 5 nút mở **Optical Workbench**, nút **Docs & Tech**, đổi ngôn ngữ `EN/VI`, và phím tắt `?`. |
| **Cột Quản Lý 11 Tuyến Cáp (`left-trunk-rail`)** | Bên trái (`262px`) | Chọn 5 kịch bản sự cố mẫu, bật/tắt chế độ tiêm lỗi `INJECT CUT`, và danh sách 11 tuyến cáp biển kèm GSNR (`dB`) và dung lượng (`Tbps`). |
| **Sân Khấu 3D Đáy Biển (`stage-host`)** | Trung tâm toàn màn hình | Hiển thị khối cắt Biển Đỏ (`CUTAWAY`) hoặc Địa cầu (`GLOBAL`), thanh pha nhiệm vụ ROV 4 bước, chú thích khi rê chuột và ngăn kéo phân tích phủ bên phải. |
| **Thanh Điều Khiển Dưới (`noc-bottom-dock`)** | Đáy trang (`54px`) | Chuyển 4 góc máy camera, 3 chế độ ánh sáng biển, 3 lớp hiển thị vật lý, thanh kéo tiến độ tàu sửa cáp (`0 - 100%`) và chip thông số trực tiếp (`GSNR`, `PFE kV`, `RTT`). |

---

## 2. Điều Khiển Sân Khấu 3D & 4 Góc Máy / 3D Stage Controls & Camera Presets

### Thao Tác Chuột & Chọn Vật Thể (Pointer & Raycast Picking)
- **Xoay góc nhìn (Orbit):** Giữ chuột trái và kéo trên vùng 3D; camera dùng bộ giảm chấn hàm mũ độc lập FPS giúp chuyển động êm mượt.
- **Thu phóng (Zoom):** Giữ phím `Ctrl`, `Alt` hoặc `Meta` kết hợp cuộn con lăn chuột (tránh xung đột khi cuộn trang).
- **Rê chuột xem thông số (Hover Callout):** Đưa trỏ chuột lên bất kỳ tuyến cáp, bộ lặp EDFA, tàu `CS Rene Descartes` hay `Triton ROV-07` để hiện thẻ thông số chính xác (tần số cập nhật `<= 15 Hz`, giữ màn hình sạch thoáng).
- **Nhấp chọn tuyến cáp (Click Pick):** Ở chế độ `INSPECT`, nhấp vào tuyến cáp để nạp ngân sách quang và hồ sơ PFE của tuyến đó. Ở chế độ `INJECT CUT` (đã kích hoạt ở cột trái), nhấp vào tuyến cáp bất kỳ sẽ lập tức cắt cáp tại vị trí `36%` chiều dài và kích hoạt định tuyến dự phòng.

### 4 Góc Máy Camera Cài Sẵn (Camera Presets)
1. **`CUTAWAY` (Mặc định):** Góc nhìn 3/4 toàn cảnh khối cắt địa hình Biển Đỏ / Eo biển Bab el-Mandeb, thấy rõ tàu `CS Rene Descartes` cùng cần trục chữ A thả cáp rốn, robot **`Triton ROV-07`**, drone tự hành **`AUV-Meridian-04`** quét sonar đa tia, cá đuối manta, sứa phát quang và 4 tuyến cáp bọc đồng dưới đáy biển.
2. **`GLOBAL`:** Chuyển mượt sang Địa cầu quỹ đạo 3D hiển thị toàn bộ 8 trạm cập bờ CLS và 11 cung cáp DWDM liên lục địa cùng 44 xung photon.
3. **`ROV_MACRO`:** Phóng cận cảnh dưới nước ngay bên cạnh **`Triton ROV-07`**, quan sát rõ 4 chân vịt ống kèm xoáy nước, cặp cánh tay máy titan, bộ lặp quang và hồ quang hàn sợi quang `1550 nm`.
4. **`SHIP_DECK` (`Ship & AUV`):** Phóng cận cảnh tàu sửa cáp **`CS Rene Descartes`** với cần trục chữ A và tời thủy lực thả cáp rốn vàng xuống rãnh biển, đồng thời bắt trọn **`AUV-Meridian-04`** lướt dọc tuyến cáp xanh ngọc và quét tia sonar màu cyan xuống đáy biển.

### 3 Bảng Ánh Sáng & 3 Lớp Hiển Thị (Pelagic Lighting & Overlays)
- **Ánh sáng (`Lighting`):** `abyssal-cobalt` (xanh cô-ban biển sâu mặc định), `golden-surface` (nắng hoàng hôn mặt biển) và `night-noc` (chế độ trực đêm tương phản cao).
- **Lớp phủ (`Layers`):** Bật/tắt quét địa hình `SONAR` (128 tia MBES), lớp điện áp cao áp `PFE` (chuyển màu hổ phách-cyan dọc cáp) và dải xung photon `PULSES` (`DWDM`).
- **Thanh kéo tiến độ tàu sửa cáp (`Repair Scrubber 0% - 100%`):** Kéo để điều khiển tàu `CS Rene Descartes` di chuyển tiếp cận tọa độ đứt cáp và tự động cập nhật đường cong cáp rốn (umbilical) thả xuống robot ROV.

---

## 3. Chu Trình Tác Chiến Living World 4 Pha / 4-Phase Subsea Robotics Choreography

Tại góc dưới bên phải sân khấu 3D (khi ở chế độ `CUTAWAY`, `ROV_MACRO` hoặc `SHIP_DECK`), thanh **Subsea Mission Bar** cho phép bạn theo dõi tự động (`AUTO`, mỗi pha `7.5s`) hoặc nhấp trực tiếp vào từng pha để khóa và quan sát chi tiết phối hợp giữa **`Triton ROV-07`**, **`AUV-Meridian-04`** và cần cẩu chữ A của **`CS Rene Descartes`**:

| Bước / Phase | Tên Pha (EN / VI) | Telemetry Hiển Thị | Chuyển Động 3D Đồng Bộ / Live 3D Behavior |
| :--- | :--- | :--- | :--- |
| **`01`** | **ROV Dive** / Lặn Robot ROV | `TRITON-07 DESCENT · AUV SONAR` | `Triton ROV-07` lặn từ tầng nước giữa xuống rãnh biển sâu với tốc độ chân vịt `13.5 rad/s`, xoáy tạo bọt mạnh và 2 đèn pha cyan công suất cao. Cần trục chữ A của `CS Rene Descartes` nghiêng ra ngoài cùng tời thủy lực nhả cáp rốn; **`AUV-Meridian-04`** quét sonar đa tia dọc tuyến cáp. |
| **`02`** | **Cable Splice** / Hàn Nối Cáp Quang | `ARC FUSION WELD · 1550 NM` | `Triton ROV-07` khóa chặt phía trên bộ lặp quang (`depth = 0.985`), vươn tối đa 2 cánh tay titan (`armReach = 1.0`), siết ngàm kẹp thủy lực (`clawGrip >= 0.96`) và phóng hồ quang hàn cyan-vàng rực rỡ kèm 10 tia lửa hàn. `AUV-Meridian-04` tuần tra chậm giám sát hành lang dự phòng trong khi tời cáp giữ lực căng ổn định. |
| **`03`** | **OTDR Ping** / Đo Tín Hiệu OTDR | `COTDR SWEEP · AUV VERIFY` | `Triton ROV-07` lơ lửng kiểm tra quang học; vùng cảnh báo đứt tắt hẳn; 32 gói tín hiệu quang xanh ngọc phóng hết tốc độ (`otdrPulseSpeed = 0.95`) dọc toàn tuyến cáp đồng bộ cùng pha tăng tốc kiểm chứng sonar của `AUV-Meridian-04` và chuỗi sóng âm USBL gửi về tàu mẹ. |
| **`04`** | **Link Live** / Thông Tuyến Toàn Cầu | `CLEARANCE HALO · 64QAM UP` | Vòng hào quang xanh ngọc (`Clearance Halo`) sáng rực quanh bộ lặp đáy biển; cần cẩu chữ A thu góc nghiêng và tời thủy lực cuộn cáp rốn kéo `Triton ROV-07` trồi mượt về tàu mẹ (`14.8 rad/s`) trong khi đàn cá, sứa phát quang và cá đuối manta lượn nhẹ trong cột nước. |

*Mẹo thao tác / Tip:* Nhấn nút `AUTO` bên phải thanh nhiệm vụ để tạm dừng hoặc tiếp tục chu kỳ tự động. Khi bạn chọn thủ công một pha (ví dụ `02 Cable Splice`) rồi chuyển camera sang `ROV_MACRO`, bạn có thể xoay 360 độ quanh mối hàn hồ quang để kiểm tra chi tiết.

---

## 4. Mô Phỏng Đứt Cáp Bab el-Mandeb & Tối Ưu DWDM / Bab el-Mandeb Cut Reroute & DWDM Guide

### Bước 1: Kích Hoạt Kịch Bản Sự Cố (Fault Scenarios)
Trong cột trái **Fault & Corridor Control**, chọn một trong 5 kịch bản dựng sẵn:
1. **`Bab el-Mandeb Anchor (MRS->BOM)` (Mặc định):** Mô phỏng tàu kéo mỏ neo làm đứt tuyến `CABLE-REDSEA-BAB` (`SUZ -> BOM`, `4,680 km`) tại lý trình `1,620 km`. Hệ thống lập tức định tuyến vòng qua hành lang **Mũi Hảo Vọng (`MRS -> CRW -> BOM`)**, hiển thị tuyến đứt màu đỏ thẫm và tuyến dự phòng màu xanh ngọc.
2. **`Atlantic Trawler Cut (NY->CRW)`:** Lưới kéo tàu cá cắt đứt tuyến Bắc Đại Tây Dương `CABLE-TA-NORTH` tại `2,240 km`.
3. **`Japan Trench Seismic (TYO->LAX)`:** Dòng chảy đục địa chấn cắt tuyến `CABLE-TP-NORTH` tại `2,350 km`.
4. **`Dual Red Sea + Cape (MRS->SGP)`:** Sự cố đứt kép đồng thời cả `CABLE-REDSEA-BAB` và `CABLE-CAPE-BYPASS`, buộc toàn bộ lưu lượng Âu-Á (`110 Tbps`) phải chuyển vòng qua Đại Tây Dương và Thái Bình Dương.
5. **`Nominal Global Operation`:** Xóa mọi sự cố, khôi phục 11 tuyến cáp về trạng thái vận hành chuẩn.

### Bước 2: Tinh Chỉnh Ngân Sách Quang DWDM (`Optical` Tab)
Nhấn nút **`Optical`** trên thanh đỉnh (hoặc phím `1`) để mở mô-đun **EDFA ASE + GN-Model Kerr NLI**:
- Kéo thanh trượt **Launch Power (`P_ch`, `-6` đến `+6 dBm`)**:
  * Khi kéo công suất quá thấp (dưới `-2 dBm`), nhiễu tự phát ASE chi phối, sợi cáp 3D mờ đi do thiếu công suất tín hiệu.
  * Khi đẩy công suất vượt điểm tối ưu (ví dụ `+3` đến `+6 dBm`), hiệu ứng phi tuyến Kerr NLI tăng theo lũy thừa bậc 3, làm đường cong GN-Model uốn xuống và màu ánh sáng DWDM trên sân khấu 3D chuyển từ xanh cyan-ngọc sang tím-hổ phách cảnh báo bão hòa phi tuyến.
  * Nhấn **`Snap Optimal`** để khóa chính xác vào điểm tối ưu giải tích `P_opt` (với `CABLE-REDSEA-BAB` là `-0.05 dBm`, đạt đỉnh `GSNR = 22.02 dB`, `963.04 Tbps`, điều chế `PCS-64QAM`).
- Thay đổi **Repeater Spacing (`40 - 120 km`)**, **Attenuation (`0.14 - 0.28 dB/km`)**, **Noise Figure (`3.2 - 8.0 dB`)**, **Fiber Pairs (`4 - 32 FP`)** và chuyển giữa **`C-Band` (96 kênh)** với **`C+L Band` (192 kênh)** để quan sát biểu đồ răng cưa OSNR và cảnh báo bão hòa khuếch đại (`> 22 dB`).

### Bước 3: Phân Tích COTDR, PFE, Resilience & Xuất Cấu Hình
- **Tab `COTDR` (Phím `2`):** Kéo thanh trượt `Fault Distance` dọc tuyến cáp để di chuyển điểm đứt trên cả đồ thị phản xạ Rayleigh 73 điểm lẫn vị trí 3D của mỏ neo, robot ROV và tàu `CS Rene Descartes`. Đổi loại lỗi (`Anchor Drag`, `Trawler Snag`, `Seismic Turbidity`, `Shunt Fault`) để xem sự thay đổi của đỉnh Fresnel (`-14.2` đến `-28.0 dB`) và dự toán MTTR.
- **Tab `PFE` (Phím `3`):** Điều chỉnh dòng điện tuyến (`0.6 - 1.6 A`), điện trở lõi đồng (`0.6 - 1.4 Ohm/km`), sau đó tick chọn **Shunt Fault** và kéo vị trí chạm đất nước biển. Quan sát điểm nối đất ảo (`Virtual Earth`) dịch chuyển và cảnh báo ngắt quá áp khi một trong hai bờ vượt ngưỡng `+/-15 kV` (ví dụ `CABLE-CAPE-BYPASS` chạm đất ở `3,200 km` khiến Shore B lên `-20.55 kV`).
- **Tab `Resilience` (Phím `4`):** Chọn bất kỳ cặp trạm `Source -> Target`, xem bảng ETA tàu sửa cáp (hải lý, thời gian huy động, hàn ROV, tổng ngày) và ma trận so sánh 3 kịch bản cùng rủi ro SLA (`$M`).
- **Tab `Export`:** Chọn định dạng (`NETCONF XML`, `OpenConfig JSON`, `GeoJSON RFC 7946`, `COTDR Ticket JSON`), bật/tắt tùy chọn nhúng khối chuyển mạch bảo vệ `optical-protection-switch`, rồi nhấn **Copy**, **Download** hoặc **Print A4 SitRep**.

---

## 5. Bảng Phím Tắt Nhanh / Keyboard Shortcuts

| Phím / Key | Tác Vụ / Action |
| :--- | :--- |
| `1` / `2` / `3` / `4` | Mở trực tiếp mô-đun `Optical` / `COTDR` / `PFE` / `Resilience` |
| `Space` | Bật/tắt chế độ xoay quỹ đạo tự động (Auto-Orbit) |
| `R` | Đặt lại camera về góc chuẩn `CUTAWAY` |
| `L` | Chuyển nhanh ngôn ngữ giao diện `EN` <-> `VI` |
| `?` | Mở/đóng bảng tra cứu phím tắt |
| `Esc` | Đóng ngăn kéo Workbench, bảng Phím tắt hoặc hộp thoại Tài liệu |
