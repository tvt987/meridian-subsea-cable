# 01. Tổng Quan Dự Án / Project Overview — Meridian Subsea v4.0

> **Meridian Subsea v4.0** là bản sao số (Digital Twin) đa tầng cho mạng lưới cáp quang biển xuyên đại dương (Trans-Oceanic Subsea DWDM Optical Fiber), kết hợp sân khấu 3D địa hình đáy biển Biển Đỏ / Eo biển Bab el-Mandeb thời gian thực, mô phỏng vật lý bộ khuếch đại EDFA theo mô hình nhiễu Gaussian (GN-Model), hệ thống cấp nguồn một chiều hai đầu PFE (`+/-15 kV`) và cơ chế định tuyến chuyển mạch sự cố đứt cáp COTDR.

---

## 1. Bài Toán Thực Tế / Real-World Domain Problem

### Tiếng Việt
Hơn 95% lưu lượng dữ liệu liên lục địa, giao dịch tài chính và hạ tầng đám mây toàn cầu truyền qua các tuyến cáp quang biển dài từ `4,500 km` đến hơn `18,450 km` dưới độ sâu `1,200 m - 6,200 m`. Trong vận hành thực tế tại các Trung tâm Điều hành Mạng Cáp Biển (Subsea NOC), kỹ sư đối mặt cùng lúc bốn thách thức sống còn:

1. **Rủi ro đứt cáp tại các điểm nghẽn hàng hải chiến lược:** Khoảng 70% sự cố đứt cáp quang biển xuất phát từ mỏ neo tàu thương mại tại các thềm lục địa nông (điển hình là Eo biển Bab el-Mandeb / Biển Đỏ) và lưới kéo tàu cá (Bắc Đại Tây Dương); phần còn lại đến từ dòng chảy đục địa chấn ở rãnh hút chìm (Rãnh Nhật Bản) hoặc rò điện chạm đất nước biển (Seawater Shunt Fault).
2. **Đánh đổi phi tuyến trong thiết kế đường truyền DWDM:** Tăng công suất phát quang (`P_ch`) để cải thiện tỷ số tín hiệu trên nhiễu tự phát ASE lại kích hoạt nhiễu phi tuyến Kerr (NLI) tỷ lệ theo lập phương công suất (`P_ch^3`), làm sụp đổ GSNR đầu cuối và tụt bậc điều chế (từ `PCS-64QAM` xuống `PCS-16QAM` hoặc `QPSK`).
3. **Giới hạn điện áp cấp nguồn một chiều PFE (`+/-15 kV`):** Chuỗi hàng trăm bộ lặp EDFA dưới đáy biển cần dòng điện không đổi (`0.95 A`) xuyên qua lõi đồng kháng suất `0.92 Ohm/km`. Khi xảy ra chạm đất nước biển không đối xứng, điểm nối đất ảo (Virtual Earth) dịch chuyển đột ngột, dễ gây ngắt bảo vệ quá áp tại trạm cập bờ (CLS).
4. **Độ trễ khắc phục biển (MTTR) kéo dài nhiều tuần:** Việc điều động tàu sửa cáp chuyên dụng (`CS Rene Descartes`, `CS Sovereign`, `CS Leon Thevenin`...), huy động robot lặn sâu ROV định vị sợi cáp, hàn nối hồ quang `1550 nm` và đo kiểm COTDR đòi hỏi kế hoạch chuyển tải lưu lượng chính xác để tránh thiệt hại SLA hàng triệu USD.

### English
Over 95% of intercontinental internet traffic travels across trans-oceanic Space-Division Multiplexed (SDM) submarine fiber systems spanning `2,380 km` to `18,450 km`. Subsea Network Operations Centers (NOCs) must continuously solve four tightly coupled physical and operational problems:

1. **Maritime Chokepoint Vulnerability:** Roughly 70% of submarine outages stem from ship anchor drags (such as the Red Sea / Bab el-Mandeb sill) and trawler snags, alongside deep-trench seismic turbidity currents and high-voltage DC shunt faults.
2. **Nonlinear Optical Link Trade-offs:** Cascaded Erbium-Doped Fiber Amplifiers (EDFAs) inject Amplified Spontaneous Emission (ASE) noise every `68 - 82 km`, while overdriving launch power triggers cubic Kerr Nonlinear Interference (NLI), forcing an exact concave optimal launch point (`P_opt`).
3. **Double-Ended High-Voltage PFE Safety:** Powering `66 - 230` deep-sea repeaters at `0.95 A` requires balanced shore feed voltages up to `+/-15 kV`; an asymmetric seawater shunt fault shifts virtual earth and can trigger shore overvoltage trips.
4. **Multi-Week Marine Repair Logistics:** Computing exact optical backscatter localization (COTDR), rerouting `100+ Tbps` around single or compound dual-chokepoint cuts, estimating cable-ship dispatch ETAs, and pushing RFC 6241 NETCONF / OpenConfig protection switches without downtime.

---

## 2. Quy Mô Mạng Lưới & Mục Tiêu Hệ Thống / Global Scope & System Goals

| Chỉ Số / Metric | Giá Trị Thực Tế Trong Hệ Thống / Verified System Value |
| :--- | :--- |
| Trạm Cập Bờ (Cable Landing Stations) | **8 CLS toàn cầu**: `NY`, `CRW`, `MRS`, `SUZ`, `BOM`, `SGP`, `TYO`, `LAX` |
| Tuyến Cáp Biển DWDM (Subsea Trunks) | **11 tuyến cáp** qua 7 hành lang đại dương (`TRANS_ATLANTIC`, `EURO_MED`, `RED_SEA_BAB_EL_MANDEB`, `CAPE_OF_GOOD_HOPE`, `INDIAN_OCEAN`, `TRANS_PACIFIC`, `AMERICAS_BRIDGE`) |
| Tổng Chiều Dài Cáp Quang Biển | **78,660 km** sợi quang biển lit fiber (`12 - 24` fiber pairs/tuyến) |
| Chuẩn Băng Tần & Ghép Kênh | `C-Band` (`96 x 50 GHz`) và `C+L Band` (`192 x 50 GHz`, `35 Gbaud`, `15%` SD-FEC) |
| Độ Chính Xác Song Song Frontend/Backend | **1:1 Bit-Exact Parity** giữa `.NET 10` (`MeridianSubsea.Domain`) và TypeScript Twin xác thực qua `tests/golden_vectors.json` |
| Thời Gian Phản Hồi & Độ Mượt Đồ Họa | Tính toán vật lý `< 1 ms`, kiến trúc WebGL2 `0 PointLights`, tự động thích ứng GPU phần cứng (`60 FPS`) và SwiftShader |

---

## 3. Tính Năng Chủ Lực / Flagship Capabilities

1. **Sân Khấu 3D Đôi Không Tải Lại (Persistent Dual-Mode 3D WebGL2 Theater):**
   - **Chế độ Cắt Lớp Địa Hình Đáy Biển (`CUTAWAY`):** Khối cắt địa chất Biển Đỏ / Eo biển Bab el-Mandeb kích thước `28 x 22` đơn vị mô phỏng từ thềm lục địa `-120 m` xuống rãnh tách giãn `-3,650 m`, tích hợp quét Sonar đa tia MBES 128 chùm, mặt nước Fresnel sống động và 4 tuyến cáp bọc đồng ôm sát địa hình đáy biển.
   - **Chế độ Địa Cầu Quỹ Đạo (`GLOBAL`):** Toàn cảnh 8 trạm CLS và 11 cung cáp đại vòng (great-circle) có 44 xung photon DWDM di chuyển liên tục, chớp báo đứt màu đỏ thẫm và hành lang định tuyến dự phòng màu xanh ngọc.
2. **Phòng Lab Vật Lý Quang Học 5 Mô-đun (5-Tab Optical Physics Workbench):**
   - `Optical` — Đường cong lõm GN-Model (`-6` tới `+6 dBm`), biểu đồ răng cưa OSNR / GSNR qua từng chặng EDFA và nút tự khóa điểm tối ưu `P_opt`.
   - `COTDR` — Phổ tán xạ ngược Rayleigh 73 điểm mẫu và đỉnh phản xạ Fresnel đặc trưng từng loại lỗi (`-14.2 dB` mỏ neo, `-16.8 dB` lưới kéo, `-22.5 dB` địa chấn, `-28.0 dB` rò điện).
   - `PFE` — Hồ sơ điện áp dọc tuyến `+/-15 kV`, mô phỏng chạm đất nước biển bất đối xứng và cảnh báo quá áp trạm cập bờ.
   - `Resilience` — Dự toán ETA tàu sửa cáp (huy động `24h` + hải trình `13.5 knots` + giờ trục vớt hàn ROV theo độ sâu) và ma trận so sánh 3 kịch bản (Chuẩn / Đứt đơn / Đứt kép Biển Đỏ + Mũi Hảo Vọng) kèm mức rủi ro SLA (`$M`).
   - `Export` — Xuất trực tiếp cấu hình **RFC 6241 NETCONF XML**, **OpenConfig JSON**, **RFC 7946 GeoJSON**, **COTDR Repair Ticket JSON** và mẫu báo cáo **A4 Outage SitRep** sẵn sàng in.

---

## 4. Thế Giới Sống 3D & Các Tác Nhân Tương Tác / Living World 3D Actors

Sân khấu 3D không phải mô hình tĩnh mà được điều phối liên tục bởi động cơ `SubseaActivityDirector` với các tác nhân cơ khí và sinh học hoạt động đồng bộ:

- **Robot Lặn Sâu Hai Tay Máy `Triton ROV-07`:** Phao nổi bọt tổng hợp màu vàng an toàn, 4 động cơ đẩy ống hướng xoay ngược chiều kèm dòng xoáy tạo bọt (cavitation vortex plumes), 2 chùm đèn pha thể tích màu cyan (shader `VolumetricFieldGLSL`), và 2 cánh tay máy titan có khớp vai/khuỷu/cổ tay cùng đầu phát laser hàn nối cáp quang.
- **Drone Ngầm Tự Hành `AUV-Meridian-04` (Autonomous Inspection Torpedo):** Thiết bị tự hành dạng ngư lôi sơn vàng-titan lướt dọc hành lang cáp DWDM xanh ngọc, trang bị chân vịt bao ống xoay liên tục, cảm biến sonar tổng hợp hai bên hông, chùm quét sonar đa tia màu cyan chiếu trực tiếp xuống rãnh đáy biển và sóng âm liên lạc USBL nối lên tàu mẹ.
- **Tàu Sửa Cáp `CS Rene Descartes` & Cần Trục Chữ A Có Tời Thủy Lực:** Thân tàu vát mũi có sân đỗ trực thăng, radar X-Band quay liên tục, 2 tang cáp bọc đồng giữa boong, tang tời thủy lực phía lái và cần trục cổng chữ A nghiêng linh hoạt thả cáp rốn (umbilical) đường cong cubic-Bezier màu vàng nối thẳng xuống `Triton ROV-07`.
- **Bộ Lặp Quang Có Thể Hàn Nối & Hệ Sinh Thái Biển Sâu Chân Thực:** Hiệu ứng hồ quang hàn sợi quang cyan-vàng `1550 nm` kèm 10 tia lửa hàn, vòng hào quang xanh ngọc báo thông tuyến (`Clearance Halo`), 32 gói tín hiệu quang tốc độ cao, cá đuối manta đại dương vỗ cánh lượn sóng mềm mại, 5 sứa biển sâu phát quang sinh học nhịp nhàng và đàn 18 cá biển sâu.

---

## 5. Giá Trị Kỹ Thuật & Kinh Doanh / Engineering & Business ROI

- **Giảm Thời Gian Ra Quyết Định Sự Cố (MTTR Decision Time):** Cho phép kỹ sư NOC đánh giá tức thời độ trễ tăng thêm (`+ms`), dung lượng dư (`Tbps`) và bậc điều chế còn lại (`PCS-64QAM` / `PCS-16QAM`) khi đứt 1 hoặc 2 hành lang đại dương cùng lúc.
- **Chuẩn Hóa Tự Động Hóa Mạng Quang:** Sinh sẵn payload `RFC 6241 NETCONF XML` và `OpenConfig JSON` khớp chính xác tham số mục tiêu EDFA và khối chuyển mạch bảo vệ `optical-protection-switch`, rút ngắn khâu cấu hình thủ công dễ sai sót.
- **Kiến Trúc Triển Khai Linh Hoạt 0 Chi Phí Hạ Tầng:** Chế độ `DETERMINISTIC_TWIN` chạy 100% trong trình duyệt với kết quả trùng khớp tuyệt đối `.NET 10 API`, đồng thời sẵn sàng chuyển sang `?api=live` qua Docker Compose trong môi trường doanh nghiệp.
