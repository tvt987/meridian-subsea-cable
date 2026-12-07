import type { CorridorId, FaultType, Locale } from "../engine/types";

export interface TranslationBundle {
  brandTitle: string;
  brandSubtitle: string;
  versionBadge: string;
  navTabs: {
    globe: string;
    budget: string;
    reroute: string;
    otdr: string;
  };
  headerMetrics: {
    trunks: string;
    subseaKm: string;
    globalCap: string;
    statusNominal: string;
    statusCutActive: string;
  };
  globe: {
    sectionTitle: string;
    sectionSub: string;
    presetGlobal: string;
    presetRedSea: string;
    presetPacific: string;
    autoSpinOn: string;
    autoSpinOff: string;
    legendActive: string;
    legendFault: string;
    legendBypass: string;
    legendHub: string;
    fallbackTitle: string;
    fallbackNote: string;
    scenarioDockTitle: string;
    scenarioDockSub: string;
    scenarioNominal: string;
    scenarioRedSea: string;
    scenarioAtlantic: string;
    scenarioPacific: string;
    scenarioDual: string;
    injectCutBtn: string;
    restoreAllBtn: string;
    activeTrunkTitle: string;
    directoryTitle: string;
    directorySub: string;
    colCable: string;
    colRoute: string;
    colCorridor: string;
    colLength: string;
    colRepeaters: string;
    colGsnr: string;
    colCapacity: string;
    colRtt: string;
    colState: string;
    stateHealthy: string;
    stateSevered: string;
    stateBypass: string;
  };
  kpi: {
    selectedCapacity: string;
    terminalGsnr: string;
    rerouteDelta: string;
    pfeVoltage: string;
    nominalZero: string;
    qpskMargin: string;
    repeatersUnit: string;
    perEnd: string;
  };
  budget: {
    title: string;
    subtitle: string;
    selectCable: string;
    cableLength: string;
    repeaterSpacing: string;
    attenuation: string;
    noiseFigure: string;
    launchPower: string;
    fiberPairs: string;
    bandMode: string;
    cBandLabel: string;
    clBandLabel: string;
    snapOptimal: string;
    optimalHint: string;
    chartTitle: string;
    chartSub: string;
    legendPower: string;
    legendGsnr: string;
    legendAse: string;
    legendQpsk: string;
    metricAse: string;
    metricNli: string;
    metricGsnr: string;
    metricModulation: string;
    metricSpectralEff: string;
    metricPerChannel: string;
    metricPerPair: string;
    metricTotalCap: string;
    metricSpanLoss: string;
    metricOneWay: string;
    metricPfe: string;
    metricHealth: string;
    gainSaturatedWarn: string;
  };
  reroute: {
    title: string;
    subtitle: string;
    faultCable: string;
    sourceHub: string;
    targetHub: string;
    faultType: string;
    faultDistance: string;
    baselineTraffic: string;
    secondaryCut: string;
    noneOption: string;
    chartTitle: string;
    chartSub: string;
    rttChartLabel: string;
    headroomChartLabel: string;
    primaryBaseline: string;
    activeBypass: string;
    secondaryAlt: string;
    corridorsTitle: string;
    hubPath: string;
    distance: string;
    rtt: string;
    delta: string;
    bottleneck: string;
    headroom: string;
    utilization: string;
    worstGsnr: string;
    statusRestored: string;
    statusCongested: string;
    statusIsolated: string;
  };
  otdr: {
    title: string;
    subtitle: string;
    traceTitle: string;
    traceSub: string;
    faultCoords: string;
    pulseRtt: string;
    fresnelPeak: string;
    estimatedLoss: string;
    affectedRepeater: string;
    seabedDepth: string;
    repairVessel: string;
    homePort: string;
    estMttr: string;
    daysUnit: string;
    exportTitle: string;
    exportSub: string;
    formatNetconf: string;
    formatOpenConfig: string;
    formatOtdrTicket: string;
    copyBtn: string;
    copiedBtn: string;
    downloadBtn: string;
    includeFaultSwitch: string;
  };
  corridors: Record<CorridorId, string>;
  faultTypes: Record<FaultType, string>;
  footer: {
    engineLabel: string;
    parityNote: string;
  };
  shortcuts: {
    triggerLabel: string;
    title: string;
    closeLabel: string;
    tabsDesc: string;
    spaceDesc: string;
    resetDesc: string;
    langDesc: string;
    helpDesc: string;
  };
  stage: {
    camCutaway: string;
    camGlobal: string;
    camRov: string;
    camShip: string;
    camCutawayBadge: string;
    camGlobalBadge: string;
    camRovBadge: string;
    camShipBadge: string;
    lightCobalt: string;
    lightGolden: string;
    lightNight: string;
    layerSonar: string;
    layerPfe: string;
    layerPulses: string;
    modeInspect: string;
    modeInjectArmed: string;
    legendRovShip: string;
    repairScrubber: string;
    leftRailToggle: string;
    apiTwinBadge: string;
    apiLiveBadge: string;
    missionBarTitle: string;
    autoCycleOn: string;
    autoCycleOff: string;
    soundOff: string;
    soundOn: string;
    soundUnavailable: string;
    tourStart: string;
    tourStop: string;
    tourNextAria: string;
  };
  drawer: {
    opticalTab: string;
    otdrTab: string;
    pfeTab: string;
    resilienceTab: string;
    exportTab: string;
    closeDrawer: string;
    gnCurveTitle: string;
    pfeTitle: string;
    pfeSub: string;
    pfeCurrent: string;
    pfeResistance: string;
    pfeShuntEnable: string;
    pfeShuntDist: string;
    pfeChartTitle: string;
    pfeShoreA: string;
    pfeShoreB: string;
    pfeTotalKv: string;
    pfeVirtualEarth: string;
    pfeTripWarn: string;
    resilienceTitle: string;
    resilienceSub: string;
    shipEtaTitle: string;
    transitDist: string;
    mobilization: string;
    rovSplice: string;
    totalEta: string;
    scenarioMatrixTitle: string;
    slaExposure: string;
    formatGeoJson: string;
    printSitRepBtn: string;
  };
}

export const TRANSLATIONS: Record<Locale, TranslationBundle> = {
  en: {
    brandTitle: "MERIDIAN SUBSEA",
    brandSubtitle: "Trans-Oceanic DWDM Optical Globe, EDFA OSNR & Cable-Cut Reroute Twin",
    versionBadge: "v3.0 PRO",
    navTabs: {
      globe: "01 3D Subsea Globe",
      budget: "02 EDFA OSNR Budget",
      reroute: "03 Cable-Cut Reroute",
      otdr: "04 OTDR & Export",
    },
    headerMetrics: {
      trunks: "Subsea Trunks",
      subseaKm: "Lit Marine Fiber",
      globalCap: "Global Capacity",
      statusNominal: "CORRIDORS NOMINAL",
      statusCutActive: "FAULT REROUTE ACTIVE",
    },
    globe: {
      sectionTitle: "Bathymetric 3D Subsea Optical Topology",
      sectionSub: "Drag to orbit, scroll to zoom. Glowing cyan DWDM arcs carry live photon streams across 8 global landing stations.",
      presetGlobal: "GLOBAL",
      presetRedSea: "RED SEA",
      presetPacific: "PACIFIC",
      autoSpinOn: "ORBIT: ON",
      autoSpinOff: "ORBIT: PAUSED",
      legendActive: "DWDM Trunk",
      legendFault: "Severed Cable",
      legendBypass: "Emerald Bypass",
      legendHub: "Landing Station",
      fallbackTitle: "2D Hydrographic Projection Fallback",
      fallbackNote: "WebGL hardware context unavailable — interactive SVG bathymetric map active.",
      scenarioDockTitle: "Fault & Corridor Control",
      scenarioDockSub: "Trigger maritime cuts to watch instant crimson fault flashes and emerald global rerouting.",
      scenarioNominal: "Nominal Global Operation",
      scenarioRedSea: "Bab el-Mandeb Anchor (MRS->BOM)",
      scenarioAtlantic: "Atlantic Trawler Cut (NY->CRW)",
      scenarioPacific: "Japan Trench Seismic (TYO->LAX)",
      scenarioDual: "Dual Red Sea + Cape (MRS->SGP)",
      injectCutBtn: "Inject Active Cut",
      restoreAllBtn: "Clear Cuts (Nominal)",
      activeTrunkTitle: "Active Optical Route Telemetry",
      directoryTitle: "Subsea Trunk Registry",
      directorySub: "Click any subsea trunk to load its EDFA link budget and focus telemetry.",
      colCable: "Cable System",
      colRoute: "CLS Endpoints",
      colCorridor: "Corridor",
      colLength: "Length",
      colRepeaters: "EDFAs",
      colGsnr: "GSNR",
      colCapacity: "Capacity",
      colRtt: "RTT",
      colState: "State",
      stateHealthy: "ACTIVE",
      stateSevered: "SEVERED",
      stateBypass: "BYPASS",
    },
    kpi: {
      selectedCapacity: "Selected Trunk Capacity",
      terminalGsnr: "Terminal Generalized OSNR",
      rerouteDelta: "Reroute RTT Penalty",
      pfeVoltage: "Double-Ended PFE Feed",
      nominalZero: "Nominal baseline path",
      qpskMargin: "margin over QPSK FEC",
      repeatersUnit: "EDFA repeaters",
      perEnd: "kV DC per shore end",
    },
    budget: {
      title: "DWDM Subsea Optical Link Budget & EDFA Repeater Engine",
      subtitle: "Ultra-low-loss pure-silica fiber attenuation, cascaded ASE noise figure, Kerr NLI GN-model, and dual-polarization Shannon capacity.",
      selectCable: "Subsea Trunk Preset",
      cableLength: "Cable Length (km)",
      repeaterSpacing: "EDFA Repeater Spacing (km)",
      attenuation: "Fiber Attenuation (dB/km)",
      noiseFigure: "EDFA Noise Figure (dB)",
      launchPower: "Channel Launch Power (dBm)",
      fiberPairs: "SDM Fiber Pairs",
      bandMode: "Optical Amplification Band",
      cBandLabel: "C-Band (4.8 THz / 96 ch)",
      clBandLabel: "C+L Band (9.6 THz / 192 ch)",
      snapOptimal: "Snap to GN Optimal",
      optimalHint: "GN Optimal Launch:",
      chartTitle: "Optical Power Sawtooth & Cumulative GSNR Across EDFA Repeaters",
      chartSub: "Cyan sawtooth shows per-span attenuation & EDFA gain restoration; emerald & gold curves track cumulative GSNR and QPSK threshold.",
      legendPower: "Optical Power (dBm)",
      legendGsnr: "Cumulative GSNR (dB)",
      legendAse: "ASE-Only OSNR (dB)",
      legendQpsk: "QPSK FEC Floor (8.0 dB)",
      metricAse: "Terminal ASE OSNR",
      metricNli: "Kerr NLI SNR",
      metricGsnr: "Terminal GSNR",
      metricModulation: "Modulation Mode",
      metricSpectralEff: "Spectral Efficiency",
      metricPerChannel: "Per-Channel Rate",
      metricPerPair: "Per-Fiber-Pair Cap",
      metricTotalCap: "Total Cable Capacity",
      metricSpanLoss: "Span Loss / EDFA Gain",
      metricOneWay: "One-Way / RTT Latency",
      metricPfe: "PFE Trunk Voltage",
      metricHealth: "Optical Margin State",
      gainSaturatedWarn: "EDFA Gain Saturation (> 22 dB span loss) — optical power decays across spans.",
    },
    reroute: {
      title: "Multi-Corridor Subsea Cut Rerouting & Failover Matrix",
      subtitle: "Evaluate global optical restoration across Trans-Atlantic, Red Sea / Bab el-Mandeb, Cape of Good Hope, and Trans-Pacific corridors.",
      faultCable: "Severed Primary Cable",
      sourceHub: "Origin Landing Hub",
      targetHub: "Destination Landing Hub",
      faultType: "Maritime Fault Cause",
      faultDistance: "Fault Distance from Shore A (km)",
      baselineTraffic: "Protected Demand Load (Tbps)",
      secondaryCut: "Compound Secondary Cut (Optional)",
      noneOption: "None (Single-Cable Cut)",
      chartTitle: "Reroute RTT Latency & Capacity Headroom Comparison",
      chartSub: "Compares primary healthy path against ranked bypass corridors for propagation RTT penalty and surviving Tbps headroom.",
      rttChartLabel: "Propagation RTT (ms)",
      headroomChartLabel: "Capacity Headroom vs Demand (Tbps)",
      primaryBaseline: "Primary Healthy",
      activeBypass: "Active Bypass",
      secondaryAlt: "Secondary Backup",
      corridorsTitle: "Ranked Optical Restoration Corridors",
      hubPath: "CLS Hub Sequence",
      distance: "Total Marine Distance",
      rtt: "Round-Trip Latency",
      delta: "RTT Penalty",
      bottleneck: "Bottleneck Cap",
      headroom: "Tbps Headroom",
      utilization: "Post-Failover Load",
      worstGsnr: "Worst Segment GSNR",
      statusRestored: "RESTORED — FULL CAPACITY",
      statusCongested: "RESTORED — CONGESTED",
      statusIsolated: "ISOLATED — NO BYPASS",
    },
    otdr: {
      title: "Coherent Submarine OTDR Localization & OpenConfig / NETCONF Exporter",
      subtitle: "Pinpoint anchor-drag and seismic breaks to the kilometer, dispatch cable ships, and export RFC 6241 NETCONF / OpenConfig optical configs.",
      traceTitle: "Submarine COTDR Backscatter & Fresnel Fault Reflection Trace",
      traceSub: "Normalized repeatered Rayleigh slope with periodic EDFA signatures, Fresnel spike at fault location, and post-break noise floor.",
      faultCoords: "Fault Coordinates",
      pulseRtt: "OTDR Pulse RTT",
      fresnelPeak: "Fresnel Reflection",
      estimatedLoss: "Event Loss",
      affectedRepeater: "Affected Repeater",
      seabedDepth: "Est. Seabed Depth",
      repairVessel: "Assigned Cable Ship",
      homePort: "Mobilization Port",
      estMttr: "Estimated MTTR",
      daysUnit: "days",
      exportTitle: "OpenConfig / NETCONF Optical Path Configuration",
      exportSub: "Live-generated from active EDFA link budget and optical protection switch reroute state.",
      formatNetconf: "NETCONF XML",
      formatOpenConfig: "OpenConfig JSON",
      formatOtdrTicket: "COTDR Repair Ticket",
      copyBtn: "Copy Payload",
      copiedBtn: "Copied!",
      downloadBtn: "Download Artifact",
      includeFaultSwitch: "Embed Active Reroute Protection Switch",
    },
    corridors: {
      TRANS_ATLANTIC: "Trans-Atlantic",
      EURO_MED: "Euro-Mediterranean",
      RED_SEA_BAB_EL_MANDEB: "Red Sea / Bab el-Mandeb",
      CAPE_OF_GOOD_HOPE: "Cape of Good Hope",
      INDIAN_OCEAN: "Indian Ocean",
      TRANS_PACIFIC: "Trans-Pacific",
      AMERICAS_BRIDGE: "Americas Bridge",
    },
    faultTypes: {
      ANCHOR_DRAG: "Ship Anchor Drag",
      SEISMIC_TURBIDITY: "Seismic Turbidity Current",
      TRAWLER_SNAG: "Deep-Sea Trawler Snag",
      SHUNT_FAULT: "PFE Insulation Shunt Fault",
    },
    footer: {
      engineLabel: "Meridian Subsea v3.0 — .NET 10 + TypeScript 1:1 Optical Physics Twin",
      parityNote: "Strict OWASP CSP • Deterministic GN-Model OSNR • Zero External API Dependencies",
    },
    shortcuts: {
      triggerLabel: "KEYS ?",
      title: "SUBSEA STUDIO KEYBOARD SHORTCUTS",
      closeLabel: "ESC",
      tabsDesc: "Open optical drawers (1-4)",
      spaceDesc: "Play / Pause 3D camera orbit",
      resetDesc: "Reset active 3D camera",
      langDesc: "Toggle EN / VI language",
      helpDesc: "Toggle shortcut legend",
    },
    stage: {
      camCutaway: "Cutaway",
      camGlobal: "Global Orbit",
      camRov: "ROV Macro",
      camShip: "Ship & AUV",
      camCutawayBadge: "BAB EL-MANDEB BATHYMETRY CUTAWAY",
      camGlobalBadge: "GLOBAL DWDM ORBIT (11 TRUNKS)",
      camRovBadge: "TRITON ROV-07 TRENCH MACRO",
      camShipBadge: "CS RENE DESCARTES & AUV SONAR DRONE",
      lightCobalt: "Cobalt",
      lightGolden: "Golden",
      lightNight: "Night",
      layerSonar: "MBES",
      layerPfe: "PFE kV",
      layerPulses: "DWDM",
      modeInspect: "PICK: INSPECT",
      modeInjectArmed: "PICK: INJECT CUT",
      legendRovShip: "ROV / AUV / Ship",
      repairScrubber: "ROV Dispatch",
      leftRailToggle: "Trunks",
      apiTwinBadge: "DETERMINISTIC TWIN",
      apiLiveBadge: "LIVE API",
      missionBarTitle: "ROV MISSION",
      autoCycleOn: "AUTO: ON",
      autoCycleOff: "AUTO: OFF",
      soundOff: "Sound: OFF",
      soundOn: "Sound: ON",
      soundUnavailable: "Sound: N/A",
      tourStart: "Tour",
      tourStop: "Stop Tour",
      tourNextAria: "Advance to next guided tour stop",
    },
    drawer: {
      opticalTab: "Optical",
      otdrTab: "OTDR",
      pfeTab: "PFE kV",
      resilienceTab: "Resilience",
      exportTab: "Export",
      closeDrawer: "Close",
      gnCurveTitle: "GN-Model Concave GSNR(P_ch)",
      pfeTitle: "Double-Ended PFE (+/-15 kV) & Shunt Lab",
      pfeSub: "Symmetric shore DC feeding and asymmetric seawater shunt-fault voltage redistribution.",
      pfeCurrent: "Trunk DC Current (A)",
      pfeResistance: "Conductor Resistance (Ohm/km)",
      pfeShuntEnable: "Inject Seawater Shunt Fault",
      pfeShuntDist: "Shunt Distance from Shore A (km)",
      pfeChartTitle: "DC Trunk Voltage Profile V(x)",
      pfeShoreA: "Shore A Feed",
      pfeShoreB: "Shore B Feed",
      pfeTotalKv: "Total Trunk Voltage",
      pfeVirtualEarth: "Virtual Earth",
      pfeTripWarn: "INSULATION TRIP: Shore voltage exceeds +/-15 kV CLS PFE rating.",
      resilienceTitle: "Cable-Ship ETA & 3-Scenario Resilience",
      resilienceSub: "Compare Nominal, Active Cut, and Compound Dual Red Sea + Cape outages.",
      shipEtaTitle: "Marine Cable-Ship Mobilization ETA",
      transitDist: "Sea Transit",
      mobilization: "Mobilization",
      rovSplice: "ROV + Splice",
      totalEta: "Total ETA",
      scenarioMatrixTitle: "3-Scenario Outage Resilience Comparator",
      slaExposure: "SLA Risk",
      formatGeoJson: "GeoJSON RFC 7946",
      printSitRepBtn: "Print A4 SitRep PDF",
    },
  },
  vi: {
    brandTitle: "MERIDIAN SUBSEA",
    brandSubtitle: "Bản Sao Số 3D Cáp Quang Biển Xuyên Đại Dương, Quỹ OSNR EDFA & Chuyển Hướng Đứt Cáp",
    versionBadge: "v3.0 PRO",
    navTabs: {
      globe: "01 Địa Cầu 3D Cáp Biển",
      budget: "02 Quỹ OSNR & EDFA",
      reroute: "03 Chuyển Hướng Đứt Cáp",
      otdr: "04 OTDR & Xuất Cấu Hình",
    },
    headerMetrics: {
      trunks: "Tuyến Cáp Biển",
      subseaKm: "Chiều Dài Quang Biển",
      globalCap: "Tổng Dung Lượng",
      statusNominal: "HÀNH LANG ỔN ĐỊNH",
      statusCutActive: "ĐANG CHUYỂN HƯỚNG SỰ CỐ",
    },
    globe: {
      sectionTitle: "Cấu Trúc Quang Học Cáp Biển 3D Thủy Văn",
      sectionSub: "Kéo để xoay địa cầu, cuộn để thu phóng. Các vòng cung DWDM màu lục lam truyền xung photon qua 8 trạm cập bờ toàn cầu.",
      presetGlobal: "TOÀN CẦU",
      presetRedSea: "BIỂN ĐỎ",
      presetPacific: "THÁI BÌNH DƯƠNG",
      autoSpinOn: "TỰ XOAY: BẬT",
      autoSpinOff: "TỰ XOAY: DỪNG",
      legendActive: "Tuyến DWDM",
      legendFault: "Cáp Bị Đứt",
      legendBypass: "Tuyến Vòng Dự Phòng",
      legendHub: "Trạm Cập Bờ CLS",
      fallbackTitle: "Bản Đồ Thủy Văn 2D Dự Phòng",
      fallbackNote: "Trình duyệt không hỗ trợ WebGL phần cứng — đã bật bản đồ SVG tương tác.",
      scenarioDockTitle: "Tiêm Sự Cố Đứt Cáp & Điều Khiển Hành Lang",
      scenarioDockSub: "Kích hoạt sự cố hàng hải để quan sát tia báo động đỏ và chuyển hướng xanh lục tức thì.",
      scenarioNominal: "Vận Hành Bình Thường Toàn Cầu",
      scenarioRedSea: "Mỏ Neo Cào Biển Đỏ / Bab el-Mandeb (MRS -> BOM)",
      scenarioAtlantic: "Lưới Kéo Bắc Đại Tây Dương (NY -> CRW)",
      scenarioPacific: "Động Đất Rãnh Nhật Bản (TYO -> LAX)",
      scenarioDual: "Đứt Kép Biển Đỏ + Mũi Hảo Vọng (MRS -> SGP)",
      injectCutBtn: "Kích Hoạt Đứt Cáp",
      restoreAllBtn: "Khôi Phục Bình Thường",
      activeTrunkTitle: "Thông Số Tuyến Quang Hiện Tại",
      directoryTitle: "Danh Mục Tuyến Cáp Quang Biển Toàn Cầu",
      directorySub: "Chọn bất kỳ tuyến cáp biển nào để nạp quỹ công suất EDFA và thông số chi tiết.",
      colCable: "Hệ Thống Cáp",
      colRoute: "Trạm Cập Bờ",
      colCorridor: "Hành Lang",
      colLength: "Chiều Dài",
      colRepeaters: "Trạm EDFA",
      colGsnr: "GSNR",
      colCapacity: "Dung Lượng",
      colRtt: "Độ Trễ RTT",
      colState: "Trạng Thái",
      stateHealthy: "HOẠT ĐỘNG",
      stateSevered: "BỊ ĐỨT",
      stateBypass: "VÒNG TRÁNH",
    },
    kpi: {
      selectedCapacity: "Dung Lượng Tuyến Đang Chọn",
      terminalGsnr: "OSNR Tổng Quát Đầu Cuối",
      rerouteDelta: "Độ Trễ RTT Tăng Thêm",
      pfeVoltage: "Điện Áp Cấp Nguồn PFE",
      nominalZero: "Đang chạy tuyến gốc tối ưu",
      qpskMargin: "dự phòng trên ngưỡng QPSK FEC",
      repeatersUnit: "bộ khuếch đại EDFA",
      perEnd: "kV DC mỗi đầu trạm bờ",
    },
    budget: {
      title: "Mô Hình Quỹ Công Suất Quang DWDM & Bộ Khuếch Đại EDFA",
      subtitle: "Suy hao sợi lõi silica siêu thấp, nhiễu ASE nối tầng, phi tuyến Kerr mô hình GN và dung lượng Shannon hai phân cực.",
      selectCable: "Chọn Tuyến Cáp Biển Mẫu",
      cableLength: "Chiều Dài Cáp (km)",
      repeaterSpacing: "Khoảng Cách Trạm EDFA (km)",
      attenuation: "Suy Hao Sợi Quang (dB/km)",
      noiseFigure: "Hệ Số Nhiễu EDFA (dB)",
      launchPower: "Công Suất Phát Kênh (dBm)",
      fiberPairs: "Số Cặp Sợi SDM",
      bandMode: "Băng Tần Khuếch Đại Quang",
      cBandLabel: "Băng C (4.8 THz / 96 kênh)",
      clBandLabel: "Băng C+L (9.6 THz / 192 kênh)",
      snapOptimal: "Đặt Mức Tối Ưu GN",
      optimalHint: "Công Suất Phát Tối Ưu GN:",
      chartTitle: "Răng Cưa Công Suất Quang & Đường Cong GSNR Tích Lũy Qua Trạm EDFA",
      chartSub: "Đường răng cưa lục lam thể hiện suy hao từng chặng và bù khuếch đại EDFA; đường xanh lục & vàng biểu diễn GSNR và ngưỡng QPSK.",
      legendPower: "Công Suất Quang (dBm)",
      legendGsnr: "GSNR Tích Lũy (dB)",
      legendAse: "OSNR Chỉ Tính ASE (dB)",
      legendQpsk: "Ngưỡng QPSK FEC (8.0 dB)",
      metricAse: "OSNR ASE Đầu Cuối",
      metricNli: "SNR Phi Tuyến Kerr",
      metricGsnr: "GSNR Đầu Cuối",
      metricModulation: "Chế Độ Điều Chế",
      metricSpectralEff: "Hiệu Suất Phổ",
      metricPerChannel: "Tốc Độ Mỗi Kênh",
      metricPerPair: "Dung Lượng / Cặp Sợi",
      metricTotalCap: "Tổng Dung Lượng Cáp",
      metricSpanLoss: "Suy Hao Chặng / Độ Lợi EDFA",
      metricOneWay: "Trễ Một Chiều / RTT",
      metricPfe: "Điện Áp Cấp Nguồn PFE",
      metricHealth: "Trạng Thái Biên Quang",
      gainSaturatedWarn: "Bão hòa độ lợi EDFA (suy hao chặng > 22 dB) — công suất quang giảm dần theo chặng.",
    },
    reroute: {
      title: "Chuyển Hướng Đa Hành Lang & Ma Trận Phục Hồi Sự Cố Đứt Cáp",
      subtitle: "Đánh giá phương án phục hồi quang toàn cầu qua Đại Tây Dương, Biển Đỏ / Bab el-Mandeb, Mũi Hảo Vọng và Thái Bình Dương.",
      faultCable: "Tuyến Cáp Chính Bị Đứt",
      sourceHub: "Trạm Nguồn (CLS A)",
      targetHub: "Trạm Đích (CLS B)",
      faultType: "Nguyên Nhân Sự Cố Hàng Hải",
      faultDistance: "Vị Trí Đứt Tính Từ Bờ A (km)",
      baselineTraffic: "Lưu Lượng Cần Bảo Vệ (Tbps)",
      secondaryCut: "Sự Cố Kép Tuyến Thứ Hai (Tùy Chọn)",
      noneOption: "Không (Đứt Đơn Một Tuyến)",
      chartTitle: "So Sánh Độ Trễ RTT & Dung Lượng Dự Phòng Giữa Các Hành Lang",
      chartSub: "Đối chiếu tuyến gốc với các hành lang chuyển hướng dự phòng về mức tăng độ trễ RTT và biên dung lượng Tbps còn lại.",
      rttChartLabel: "Độ Trễ Lan Truyền RTT (ms)",
      headroomChartLabel: "Dung Lượng Dự Phòng So Với Tải (Tbps)",
      primaryBaseline: "Tuyến Gốc",
      activeBypass: "Vòng Tránh Chính",
      secondaryAlt: "Dự Phòng Phụ",
      corridorsTitle: "Xếp Hạng Hành Lang Chuyển Hướng Quang Học",
      hubPath: "Chuỗi Trạm Cập Bờ",
      distance: "Tổng Cự Ly Biển",
      rtt: "Độ Trễ Khứ Hồi RTT",
      delta: "Chênh Lệch RTT",
      bottleneck: "Dung Lượng Nghẽn Cổ Chai",
      headroom: "Biên Dự Phòng Tbps",
      utilization: "Tải Sau Chuyển Hướng",
      worstGsnr: "GSNR Chặng Yếu Nhất",
      statusRestored: "ĐÃ PHỤC HỒI — ĐỦ DUNG LƯỢNG",
      statusCongested: "ĐÃ PHỤC HỒI — QUÁ TẢI CỤC BỘ",
      statusIsolated: "CÔ LẬP — KHÔNG CÓ TUYẾN VÒNG",
    },
    otdr: {
      title: "Định Vị Đứt Cáp COTDR Dưới Biển & Xuất Cấu Hình OpenConfig / NETCONF",
      subtitle: "Xác định vị trí mỏ neo cào hoặc trượt địa chấn chính xác từng kilômét, điều tàu sửa cáp và xuất cấu hình NETCONF RFC 6241.",
      traceTitle: "Biểu Đồ Tán Xạ Ngược COTDR & Đỉnh Phản Xạ Fresnel Tại Điểm Đứt",
      traceSub: "Độ dốc Rayleigh qua các trạm EDFA kèm đỉnh phản xạ Fresnel màu đỏ tại điểm đứt và mức nhiễu nền phía sau sự cố.",
      faultCoords: "Tọa Độ Điểm Đứt",
      pulseRtt: "Thời Gian Xung OTDR",
      fresnelPeak: "Phản Xạ Fresnel",
      estimatedLoss: "Suy Hao Sự Cố",
      affectedRepeater: "Trạm EDFA Ảnh Hưởng",
      seabedDepth: "Độ Sâu Đáy Biển Ước Tính",
      repairVessel: "Tàu Sửa Cáp Điều Động",
      homePort: "Cảng Xuất Phát",
      estMttr: "Thời Gian Sửa Ước Tính",
      daysUnit: "ngày",
      exportTitle: "Xuất Cấu Hình Tuyến Quang OpenConfig / NETCONF",
      exportSub: "Sinh trực tiếp từ quỹ công suất EDFA và cấu hình chuyển mạch bảo vệ quang học hiện hành.",
      formatNetconf: "NETCONF XML",
      formatOpenConfig: "OpenConfig JSON",
      formatOtdrTicket: "Phiếu Sửa Cáp COTDR",
      copyBtn: "Sao Chép Mã",
      copiedBtn: "Đã Sao Chép!",
      downloadBtn: "Tải Tệp Cấu Hình",
      includeFaultSwitch: "Nhúng Cấu Hình Chuyển Mạch Bảo Vệ Sự Cố",
    },
    corridors: {
      TRANS_ATLANTIC: "Xuyên Đại Tây Dương",
      EURO_MED: "Âu - Địa Trung Hải",
      RED_SEA_BAB_EL_MANDEB: "Biển Đỏ / Bab el-Mandeb",
      CAPE_OF_GOOD_HOPE: "Mũi Hảo Vọng",
      INDIAN_OCEAN: "Ấn Độ Dương",
      TRANS_PACIFIC: "Xuyên Thái Bình Dương",
      AMERICAS_BRIDGE: "Cầu Nối Châu Mỹ",
    },
    faultTypes: {
      ANCHOR_DRAG: "Mỏ Neo Tàu Cào Đứt Cáp",
      SEISMIC_TURBIDITY: "Dòng Đục Địa Chấn / Động Đất",
      TRAWLER_SNAG: "Lưới Kéo Đáy Biển Sâu",
      SHUNT_FAULT: "Chạm Đất Cách Điện Nguồn PFE",
    },
    footer: {
      engineLabel: "Meridian Subsea v3.0 — Bản Sao Vật Lý Quang Học 1:1 (.NET 10 + TypeScript)",
      parityNote: "OWASP CSP Nghiêm Ngặt • Mô Hình OSNR GN Xác Định • Không Phụ Thuộc API Ngoài",
    },
    shortcuts: {
      triggerLabel: "PHÍM ?",
      title: "PHÍM TẮT ĐIỀU KHIỂN STUDIO",
      closeLabel: "ESC",
      tabsDesc: "Mở bảng phân tích (1-4)",
      spaceDesc: "Chạy / Tạm dừng xoay 3D",
      resetDesc: "Đặt lại góc nhìn 3D mượt",
      langDesc: "Đổi ngôn ngữ EN / VI",
      helpDesc: "Bật / Tắt bảng phím tắt",
    },
    stage: {
      camCutaway: "Mặt Cắt",
      camGlobal: "Địa Cầu",
      camRov: "Cận ROV",
      camShip: "Tàu & AUV",
      camCutawayBadge: "MẶT CẮT ĐỊA HÌNH BIỂN ĐỎ",
      camGlobalBadge: "QUỸ ĐẠO DWDM TOÀN CẦU",
      camRovBadge: "CẬN CẢNH TRITON ROV-07",
      camShipBadge: "TÀU CÁP DESCARTES & DRONE AUV",
      lightCobalt: "Biển Sâu",
      lightGolden: "Hoàng Hôn",
      lightNight: "Đêm NOC",
      layerSonar: "MBES",
      layerPfe: "Nguồn PFE",
      layerPulses: "Xung DWDM",
      modeInspect: "CHỌN: SOI",
      modeInjectArmed: "CHỌN: CẮT CÁP",
      legendRovShip: "ROV / AUV / Tàu",
      repairScrubber: "Tiến Độ ROV",
      leftRailToggle: "Tuyến Cáp",
      apiTwinBadge: "BẢN SAO SỐ 1:1",
      apiLiveBadge: "API TRỰC TIẾP",
      missionBarTitle: "NHIỆM VỤ ROV",
      autoCycleOn: "TỰ ĐỘNG: BẬT",
      autoCycleOff: "TỰ ĐỘNG: TẮT",
      soundOff: "Âm Thanh: TẮT",
      soundOn: "Âm Thanh: BẬT",
      soundUnavailable: "Âm Thanh: N/A",
      tourStart: "Tham Quan",
      tourStop: "Dừng Tour",
      tourNextAria: "Chuyển điểm tham quan tiếp theo",
    },
    drawer: {
      opticalTab: "Quang Học",
      otdrTab: "OTDR",
      pfeTab: "Nguồn PFE",
      resilienceTab: "Phục Hồi",
      exportTab: "Xuất Tệp",
      closeDrawer: "Đóng",
      gnCurveTitle: "Đường Cong Lõm GN GSNR(P_ch)",
      pfeTitle: "Nguồn DC Hai Đầu PFE (+/-15 kV)",
      pfeSub: "Cấp nguồn DC đối xứng hai bờ và phân bố lại điện áp khi chạm đất nước biển.",
      pfeCurrent: "Dòng DC Tuyến (A)",
      pfeResistance: "Điện Trở Lõi Đồng (Ohm/km)",
      pfeShuntEnable: "Tiêm Sự Cố Chạm Đất Nước Biển",
      pfeShuntDist: "Vị Trí Chạm Đất Từ Bờ A (km)",
      pfeChartTitle: "Phân Bố Điện Áp Tuyến V(x)",
      pfeShoreA: "Nguồn Bờ A",
      pfeShoreB: "Nguồn Bờ B",
      pfeTotalKv: "Tổng Điện Áp Tuyến",
      pfeVirtualEarth: "Điểm Đất Ảo",
      pfeTripWarn: "QUÁ ÁP CÁCH ĐIỆN: Điện áp bờ vượt giới hạn +/-15 kV của trạm CLS.",
      resilienceTitle: "ETA Tàu Sửa Cáp & So Sánh 3 Kịch Bản",
      resilienceSub: "Đối chiếu Bình Thường, Đứt Đơn và Đứt Kép Biển Đỏ + Mũi Hảo Vọng.",
      shipEtaTitle: "Tiến Độ Điều Động Tàu Sửa Cáp",
      transitDist: "Hải Trình",
      mobilization: "Chuẩn Bị",
      rovSplice: "ROV + Hàn",
      totalEta: "Tổng ETA",
      scenarioMatrixTitle: "Ma Trận Phục Hồi 3 Kịch Bản",
      slaExposure: "Rủi Ro SLA",
      formatGeoJson: "GeoJSON RFC 7946",
      printSitRepBtn: "In Báo Cáo A4 PDF",
    },
  },
};
