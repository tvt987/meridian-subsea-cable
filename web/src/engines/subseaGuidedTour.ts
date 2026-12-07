import type { SubseaActivityPhaseId } from "../engine/subseaActivityDirector";
import type { CameraPreset } from "../engine/types";

export type SubseaTourStopId =
  | "SHIP_DECK_AUV"
  | "TRITON_ROV_SPLICE"
  | "BAB_EL_MANDEB_REPEATER"
  | "GLOBAL_TRUNK_CORRIDOR";

export interface SubseaTourStopMeta {
  readonly id: SubseaTourStopId;
  readonly index: number;
  readonly code: string;
  readonly durationSec: number;
  readonly cameraPreset: CameraPreset;
  readonly recommendedPhase: SubseaActivityPhaseId;
  readonly anchorMode: "world" | "fault";
  readonly lookAt: readonly [number, number, number];
  readonly yawStart: number;
  readonly yawEnd: number;
  readonly pitchStart: number;
  readonly pitchEnd: number;
  readonly radiusStart: number;
  readonly radiusEnd: number;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly captionEn: string;
  readonly captionVi: string;
}

export const MAX_TOUR_DT = 0.05;

export const SUBSEA_TOUR_STOPS: readonly SubseaTourStopMeta[] = [
  {
    id: "SHIP_DECK_AUV",
    index: 0,
    code: "1/4",
    durationSec: 5.5,
    cameraPreset: "SHIP_DECK",
    recommendedPhase: "ROV_DIVE",
    anchorMode: "world",
    lookAt: [0.55, 2.75, -2.0],
    yawStart: 0.44,
    yawEnd: 0.68,
    pitchStart: 0.25,
    pitchEnd: 0.32,
    radiusStart: 13.6,
    radiusEnd: 12.2,
    labelEn: "CS Rene Descartes & AUV Drone",
    labelVi: "Tàu Cáp Descartes & Drone AUV",
    captionEn: "Articulated A-frame umbilical winch & autonomous AUV multibeam trench sweep",
    captionVi: "Cần cẩu chữ A thả cáp rốn & drone AUV tự hành quét sonar đáy biển",
  },
  {
    id: "TRITON_ROV_SPLICE",
    index: 1,
    code: "2/4",
    durationSec: 5.5,
    cameraPreset: "ROV_MACRO",
    recommendedPhase: "CABLE_SPLICE",
    anchorMode: "fault",
    lookAt: [0, 0.95, 0],
    yawStart: 0.6,
    yawEnd: 0.92,
    pitchStart: 0.22,
    pitchEnd: 0.28,
    radiusStart: 7.4,
    radiusEnd: 6.4,
    labelEn: "Triton-07 Deep-Sea ROV Splice",
    labelVi: "Robot Triton-07 Hàn Nối Cáp",
    captionEn: "Dual-arm manipulators clamping 1550 nm optical fusion arc at -2,420 m",
    captionVi: "Hai cánh tay thủy lực giữ ống nối & hàn hồ quang sợi 1550 nm ở độ sâu 2.420 m",
  },
  {
    id: "BAB_EL_MANDEB_REPEATER",
    index: 2,
    code: "3/4",
    durationSec: 5.5,
    cameraPreset: "CUTAWAY",
    recommendedPhase: "OTDR_PING",
    anchorMode: "world",
    lookAt: [0.8, -0.35, 1.0],
    yawStart: 0.5,
    yawEnd: 0.88,
    pitchStart: 0.42,
    pitchEnd: 0.48,
    radiusStart: 21.0,
    radiusEnd: 18.5,
    labelEn: "Bab el-Mandeb Trench Repeater",
    labelVi: "Trạm Khuếch Đại Rãnh Bab el-Mandeb",
    captionEn: "Titanium EDFA repeaters, AUV sonar verification & high-speed COTDR sweep",
    captionVi: "Trạm EDFA titan, AUV kiểm chứng sonar & xung kiểm tra COTDR tốc độ cao",
  },
  {
    id: "GLOBAL_TRUNK_CORRIDOR",
    index: 3,
    code: "4/4",
    durationSec: 5.5,
    cameraPreset: "GLOBAL",
    recommendedPhase: "LINK_LIVE",
    anchorMode: "world",
    lookAt: [0.8, 0.0, 0.0],
    yawStart: 0.66,
    yawEnd: 1.08,
    pitchStart: 0.24,
    pitchEnd: 0.3,
    radiusStart: 24.4,
    radiusEnd: 22.6,
    labelEn: "Global Subsea Trunk Corridor",
    labelVi: "Hành Lang Cáp Quang Toàn Cầu",
    captionEn: "11 trans-oceanic DWDM corridors (78,660 km) & emerald Cape failover",
    captionVi: "11 tuyến cáp DWDM xuyên đại dương (78.660 km) & chuyển hướng Mũi Hảo Vọng",
  },
] as const;

export interface SubseaGuidedTourState {
  readonly active: boolean;
  readonly stopIndex: number;
  readonly stopElapsedSec: number;
  readonly completedLoops: number;
}

export interface SubseaTourCameraTarget {
  stopIndex: number;
  stopId: SubseaTourStopId;
  cameraPreset: CameraPreset;
  recommendedPhase: SubseaActivityPhaseId;
  lookAtX: number;
  lookAtY: number;
  lookAtZ: number;
  yaw: number;
  pitch: number;
  radius: number;
  progress01: number;
}

function clamp01(t: number): number {
  if (!Number.isFinite(t) || t <= 0) return 0;
  return t >= 1 ? 1 : t;
}

function smoothstep01(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function normalizeStopIndex(index: number): number {
  const len = SUBSEA_TOUR_STOPS.length;
  if (!Number.isFinite(index)) return 0;
  return ((Math.trunc(index) % len) + len) % len;
}

export function getGuidedTourStop(index: number): SubseaTourStopMeta {
  return SUBSEA_TOUR_STOPS[normalizeStopIndex(index)];
}

export function createInitialGuidedTourState(active = false): SubseaGuidedTourState {
  return {
    active,
    stopIndex: 0,
    stopElapsedSec: 0,
    completedLoops: 0,
  };
}

export function startGuidedTour(
  state: SubseaGuidedTourState,
  stopIndex = 0,
): SubseaGuidedTourState {
  return {
    active: true,
    stopIndex: normalizeStopIndex(stopIndex),
    stopElapsedSec: 0,
    completedLoops: state.completedLoops,
  };
}

export function stopGuidedTour(state: SubseaGuidedTourState): SubseaGuidedTourState {
  if (!state.active) return state;
  return {
    ...state,
    active: false,
  };
}

export function toggleGuidedTour(state: SubseaGuidedTourState): SubseaGuidedTourState {
  return state.active ? stopGuidedTour(state) : startGuidedTour(state, 0);
}

export function advanceGuidedTourStop(state: SubseaGuidedTourState): SubseaGuidedTourState {
  const nextIndex = (state.stopIndex + 1) % SUBSEA_TOUR_STOPS.length;
  const wrapped = nextIndex === 0;
  return {
    active: true,
    stopIndex: nextIndex,
    stopElapsedSec: 0,
    completedLoops: wrapped ? state.completedLoops + 1 : state.completedLoops,
  };
}

export function stepGuidedTour(
  state: SubseaGuidedTourState,
  rawDtSec: number,
): SubseaGuidedTourState {
  if (!state.active || !Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return state;
  }
  const dt = Math.min(MAX_TOUR_DT, rawDtSec);
  const stop = getGuidedTourStop(state.stopIndex);
  const nextElapsed = state.stopElapsedSec + dt;

  if (nextElapsed >= stop.durationSec) {
    const nextIndex = (state.stopIndex + 1) % SUBSEA_TOUR_STOPS.length;
    const wrapped = nextIndex === 0;
    return {
      active: true,
      stopIndex: nextIndex,
      stopElapsedSec: nextElapsed - stop.durationSec,
      completedLoops: wrapped ? state.completedLoops + 1 : state.completedLoops,
    };
  }

  return {
    active: true,
    stopIndex: state.stopIndex,
    stopElapsedSec: nextElapsed,
    completedLoops: state.completedLoops,
  };
}

export function createEmptyTourCameraTarget(): SubseaTourCameraTarget {
  const first = SUBSEA_TOUR_STOPS[0];
  return {
    stopIndex: 0,
    stopId: first.id,
    cameraPreset: first.cameraPreset,
    recommendedPhase: first.recommendedPhase,
    lookAtX: first.lookAt[0],
    lookAtY: first.lookAt[1],
    lookAtZ: first.lookAt[2],
    yaw: first.yawStart,
    pitch: first.pitchStart,
    radius: first.radiusStart,
    progress01: 0,
  };
}

/**
 * Pure zero-allocation evaluator mapping guided tour state + live fault world anchor
 * into smooth cubic-eased spherical camera targets.
 */
export function evaluateGuidedTourCamera(
  state: SubseaGuidedTourState,
  faultAnchor: readonly [number, number, number],
  out: SubseaTourCameraTarget = createEmptyTourCameraTarget(),
): SubseaTourCameraTarget {
  const stop = getGuidedTourStop(state.stopIndex);
  const rawT = clamp01(state.stopElapsedSec / stop.durationSec);
  const eased = smoothstep01(rawT);

  out.stopIndex = stop.index;
  out.stopId = stop.id;
  out.cameraPreset = stop.cameraPreset;
  out.recommendedPhase = stop.recommendedPhase;
  out.progress01 = rawT;

  if (stop.anchorMode === "fault") {
    out.lookAtX = faultAnchor[0] + stop.lookAt[0];
    out.lookAtY = faultAnchor[1] + stop.lookAt[1];
    out.lookAtZ = faultAnchor[2] + stop.lookAt[2];
  } else {
    out.lookAtX = stop.lookAt[0];
    out.lookAtY = stop.lookAt[1];
    out.lookAtZ = stop.lookAt[2];
  }

  out.yaw = stop.yawStart + (stop.yawEnd - stop.yawStart) * eased;
  out.pitch = stop.pitchStart + (stop.pitchEnd - stop.pitchStart) * eased;
  out.radius = stop.radiusStart + (stop.radiusEnd - stop.radiusStart) * eased;
  return out;
}
