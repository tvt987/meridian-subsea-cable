export type SubseaActivityPhaseId = "ROV_DIVE" | "CABLE_SPLICE" | "OTDR_PING" | "LINK_LIVE";

export interface SubseaActivityPhaseMeta {
  readonly id: SubseaActivityPhaseId;
  readonly index: number;
  readonly code: string;
  readonly durationSec: number;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly telemetryEn: string;
  readonly telemetryVi: string;
  readonly accentHex: string;
  readonly recommendedRepairProgress: number;
}

export const SUBSEA_ACTIVITY_PHASES: readonly SubseaActivityPhaseMeta[] = [
  {
    id: "ROV_DIVE",
    index: 0,
    code: "01",
    durationSec: 7.5,
    labelEn: "ROV Dive",
    labelVi: "Lặn Robot ROV",
    telemetryEn: "TRITON-07 DESCENT · 2,420 M",
    telemetryVi: "TRITON-07 ĐANG LẶN · 2,420 M",
    accentHex: "#22d3ee",
    recommendedRepairProgress: 64,
  },
  {
    id: "CABLE_SPLICE",
    index: 1,
    code: "02",
    durationSec: 7.5,
    labelEn: "Cable Splice",
    labelVi: "Hàn Nối Cáp Quang",
    telemetryEn: "ARC FUSION WELD · 1550 NM",
    telemetryVi: "HÀN HỒ QUANG · 1550 NM",
    accentHex: "#fbbf24",
    recommendedRepairProgress: 96,
  },
  {
    id: "OTDR_PING",
    index: 2,
    code: "03",
    durationSec: 7.5,
    labelEn: "OTDR Ping",
    labelVi: "Đo Tín Hiệu OTDR",
    telemetryEn: "COTDR SWEEP · 0.18 dB/km",
    telemetryVi: "ĐO COTDR · 0.18 dB/km",
    accentHex: "#34d399",
    recommendedRepairProgress: 84,
  },
  {
    id: "LINK_LIVE",
    index: 3,
    code: "04",
    durationSec: 7.5,
    labelEn: "Link Live",
    labelVi: "Thông Tuyến Toàn Cầu",
    telemetryEn: "CLEARANCE HALO · 64QAM UP",
    telemetryVi: "THÔNG TUYẾN · 64QAM ỔN ĐỊNH",
    accentHex: "#10b981",
    recommendedRepairProgress: 38,
  },
] as const;

export const MAX_DIRECTOR_DT = 0.05;

export interface SubseaDirectorState {
  readonly activePhase: SubseaActivityPhaseId;
  readonly phaseElapsedSec: number;
  readonly autoCycle: boolean;
  readonly cycleCount: number;
}

export interface SubseaChoreographyPose {
  phase: SubseaActivityPhaseId;
  /** 0 = near surface ship recovery, 1 = seated directly above faulted optical repeater */
  rovDepthFraction: number;
  /** Horizontal lateral drift trim during hover/inspection */
  rovLateralTrim: number;
  /** Thruster rotor angular velocity (rad/s) */
  thrusterRpmRadPerSec: number;
  /** Twin cyan volumetric spotlight beam opacity multiplier [0..1] */
  spotlightIntensity: number;
  /** Manipulator arm forward/downward reach [0..1] */
  armReach: number;
  /** Manipulator jaw closure gripping repeater [0..1] */
  clawGrip: number;
  /** Cyan-gold optical fusion splice arc glow [0..1] */
  spliceArcIntensity: number;
  /** Emerald OTDR optical signal pulse visibility/intensity [0..1] */
  otdrPulseIntensity: number;
  /** Emerald optical packet propagation speed along armored fiber */
  otdrPulseSpeed: number;
  /** Radiant emerald clearance halo on pilot console + repeater [0..1] */
  emeraldClearanceHalo: number;
  /** Crimson fault shockwave / anchor hazard visibility [0..1] */
  faultHazardWeight: number;
  /** Pilot joystick tilts in radians */
  pilotJoystickLeftX: number;
  pilotJoystickLeftZ: number;
  pilotJoystickRightX: number;
  pilotJoystickRightZ: number;
  /** Pilot head & upper body natural animation */
  pilotHeadYaw: number;
  pilotHeadPitch: number;
  pilotTorsoBreath: number;
  pilotTorsoLean: number;
  /** Active console accent color */
  consoleAccentHex: string;
}

export function createInitialSubseaDirectorState(
  initialPhase: SubseaActivityPhaseId = "ROV_DIVE",
  autoCycle = true,
): SubseaDirectorState {
  return {
    activePhase: initialPhase,
    phaseElapsedSec: 0,
    autoCycle,
    cycleCount: 0,
  };
}

export function getSubseaPhaseMeta(phaseId: SubseaActivityPhaseId): SubseaActivityPhaseMeta {
  const found = SUBSEA_ACTIVITY_PHASES.find((p) => p.id === phaseId);
  return found ?? SUBSEA_ACTIVITY_PHASES[0];
}

export function getNextSubseaPhase(phaseId: SubseaActivityPhaseId): SubseaActivityPhaseId {
  const current = getSubseaPhaseMeta(phaseId);
  const nextIndex = (current.index + 1) % SUBSEA_ACTIVITY_PHASES.length;
  return SUBSEA_ACTIVITY_PHASES[nextIndex].id;
}

export function selectSubseaPhase(
  state: SubseaDirectorState,
  phaseId: SubseaActivityPhaseId,
): SubseaDirectorState {
  return {
    activePhase: phaseId,
    phaseElapsedSec: 0,
    autoCycle: false,
    cycleCount: state.cycleCount,
  };
}

export function toggleSubseaAutoCycle(state: SubseaDirectorState): SubseaDirectorState {
  return {
    ...state,
    autoCycle: !state.autoCycle,
  };
}

export function stepSubseaDirector(
  state: SubseaDirectorState,
  rawDtSec: number,
): SubseaDirectorState {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return state;
  }
  const dt = Math.min(MAX_DIRECTOR_DT, rawDtSec);
  const nextElapsed = state.phaseElapsedSec + dt;
  const meta = getSubseaPhaseMeta(state.activePhase);

  if (state.autoCycle && nextElapsed >= meta.durationSec) {
    const nextPhase = getNextSubseaPhase(state.activePhase);
    const wrapped = nextPhase === SUBSEA_ACTIVITY_PHASES[0].id;
    return {
      activePhase: nextPhase,
      phaseElapsedSec: nextElapsed - meta.durationSec,
      autoCycle: true,
      cycleCount: wrapped ? state.cycleCount + 1 : state.cycleCount,
    };
  }

  return {
    activePhase: state.activePhase,
    phaseElapsedSec: nextElapsed,
    autoCycle: state.autoCycle,
    cycleCount: state.cycleCount,
  };
}

export function createEmptyChoreographyPose(): SubseaChoreographyPose {
  return {
    phase: "ROV_DIVE",
    rovDepthFraction: 0.65,
    rovLateralTrim: 0,
    thrusterRpmRadPerSec: 9.0,
    spotlightIntensity: 0.9,
    armReach: 0.3,
    clawGrip: 0.15,
    spliceArcIntensity: 0,
    otdrPulseIntensity: 0.25,
    otdrPulseSpeed: 0.25,
    emeraldClearanceHalo: 0,
    faultHazardWeight: 1,
    pilotJoystickLeftX: 0,
    pilotJoystickLeftZ: 0,
    pilotJoystickRightX: 0,
    pilotJoystickRightZ: 0,
    pilotHeadYaw: 0,
    pilotHeadPitch: 0,
    pilotTorsoBreath: 0,
    pilotTorsoLean: 0,
    consoleAccentHex: "#22d3ee",
  };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep01(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/**
 * Pure deterministic choreographer mapping director state + clock into smooth actor poses.
 * Accepts an optional pre-allocated `out` object for zero-allocation 60 FPS rAF updates.
 */
export function evaluateSubseaChoreography(
  state: SubseaDirectorState,
  elapsedSec: number,
  out: SubseaChoreographyPose = createEmptyChoreographyPose(),
): SubseaChoreographyPose {
  const meta = getSubseaPhaseMeta(state.activePhase);
  const localT = clamp01(state.phaseElapsedSec / meta.durationSec);
  const breath = Math.sin(elapsedSec * 2.15) * 0.5 + 0.5;

  out.phase = state.activePhase;
  out.consoleAccentHex = meta.accentHex;
  out.pilotTorsoBreath = breath;

  switch (state.activePhase) {
    case "ROV_DIVE": {
      // Smooth continuous dive from mid-water down toward the faulted repeater
      const diveCurve = smoothstep01(0.32 + localT * 0.62);
      out.rovDepthFraction = 0.44 + diveCurve * 0.46;
      out.rovLateralTrim = Math.sin(elapsedSec * 1.15) * 0.22;
      out.thrusterRpmRadPerSec = 13.5;
      out.spotlightIntensity = 0.94 + Math.sin(elapsedSec * 2.6) * 0.06;
      out.armReach = 0.28 + diveCurve * 0.24;
      out.clawGrip = 0.14;
      out.spliceArcIntensity = 0.0;
      out.otdrPulseIntensity = 0.26;
      out.otdrPulseSpeed = 0.22;
      out.emeraldClearanceHalo = 0.0;
      out.faultHazardWeight = 1.0;
      // Pilot actively steering descent thrusters
      out.pilotJoystickLeftX = Math.sin(elapsedSec * 1.9) * 0.24;
      out.pilotJoystickLeftZ = 0.16 + Math.cos(elapsedSec * 1.4) * 0.12;
      out.pilotJoystickRightX = Math.cos(elapsedSec * 1.7) * 0.18;
      out.pilotJoystickRightZ = -0.14 + Math.sin(elapsedSec * 2.1) * 0.11;
      out.pilotHeadYaw = -0.14 + Math.sin(elapsedSec * 0.95) * 0.16;
      out.pilotHeadPitch = 0.09 + Math.sin(elapsedSec * 1.2) * 0.04;
      out.pilotTorsoLean = 0.05;
      break;
    }

    case "CABLE_SPLICE": {
      // ROV locks snugly over faulted repeater housing; claws clamp & bright cyan-gold arc welds fiber
      out.rovDepthFraction = 0.985;
      out.rovLateralTrim = Math.sin(elapsedSec * 2.4) * 0.03;
      out.thrusterRpmRadPerSec = 8.4;
      out.spotlightIntensity = 1.0;
      out.armReach = 1.0;
      out.clawGrip = 0.96 + Math.sin(elapsedSec * 5.0) * 0.04;
      out.spliceArcIntensity = 0.78 + 0.22 * Math.abs(Math.sin(elapsedSec * 11.5));
      out.otdrPulseIntensity = 0.42;
      out.otdrPulseSpeed = 0.34;
      out.emeraldClearanceHalo = 0.08;
      out.faultHazardWeight = 0.35;
      // Pilot micro-precision dual-arm manipulator control
      out.pilotJoystickLeftX = Math.sin(elapsedSec * 3.1) * 0.12;
      out.pilotJoystickLeftZ = 0.24 + Math.sin(elapsedSec * 2.4) * 0.07;
      out.pilotJoystickRightX = -Math.sin(elapsedSec * 2.8) * 0.12;
      out.pilotJoystickRightZ = 0.22 + Math.cos(elapsedSec * 2.9) * 0.07;
      out.pilotHeadYaw = -0.18 + Math.sin(elapsedSec * 1.1) * 0.07;
      out.pilotHeadPitch = 0.14 + Math.sin(elapsedSec * 1.8) * 0.03;
      out.pilotTorsoLean = 0.11;
      break;
    }

    case "OTDR_PING": {
      // ROV hovers slightly higher for optical inspection while high-speed emerald OTDR pulses race across seabed
      out.rovDepthFraction = 0.76 + Math.sin(elapsedSec * 1.4) * 0.03;
      out.rovLateralTrim = Math.sin(elapsedSec * 0.9) * 0.32;
      out.thrusterRpmRadPerSec = 9.5;
      out.spotlightIntensity = 0.84;
      out.armReach = 0.48;
      out.clawGrip = 0.22;
      out.spliceArcIntensity = 0.0;
      out.otdrPulseIntensity = 1.0;
      out.otdrPulseSpeed = 0.95;
      out.emeraldClearanceHalo = 0.44 + 0.16 * Math.sin(elapsedSec * 4.2);
      out.faultHazardWeight = 0.0;
      // Pilot checks left & right OTDR holo displays with confident scanning
      out.pilotJoystickLeftX = Math.sin(elapsedSec * 1.2) * 0.09;
      out.pilotJoystickLeftZ = 0.04;
      out.pilotJoystickRightX = Math.cos(elapsedSec * 1.3) * 0.11;
      out.pilotJoystickRightZ = 0.06;
      out.pilotHeadYaw = Math.sin(elapsedSec * 1.35) * 0.24;
      out.pilotHeadPitch = 0.06 + Math.sin(elapsedSec * 2.4) * 0.05;
      out.pilotTorsoLean = 0.04;
      break;
    }

    case "LINK_LIVE": {
      // Emerald clearance halo lights pilot console & repeater as Triton ROV-07 ascends smoothly
      const ascentCurve = smoothstep01(localT);
      out.rovDepthFraction = 0.56 - ascentCurve * 0.34;
      out.rovLateralTrim = Math.sin(elapsedSec * 0.8) * 0.18;
      out.thrusterRpmRadPerSec = 14.8;
      out.spotlightIntensity = 0.72;
      out.armReach = 0.22;
      out.clawGrip = 0.1;
      out.spliceArcIntensity = 0.0;
      out.otdrPulseIntensity = 0.88;
      out.otdrPulseSpeed = 0.58;
      out.emeraldClearanceHalo = 0.88 + 0.12 * Math.sin(elapsedSec * 3.0);
      out.faultHazardWeight = 0.0;
      // Pilot smoothly retracts joysticks & gives confident approving nod
      out.pilotJoystickLeftX = Math.sin(elapsedSec * 1.0) * 0.08;
      out.pilotJoystickLeftZ = -0.18;
      out.pilotJoystickRightX = Math.cos(elapsedSec * 1.0) * 0.08;
      out.pilotJoystickRightZ = -0.16;
      out.pilotHeadYaw = 0.04 + Math.sin(elapsedSec * 0.85) * 0.14;
      out.pilotHeadPitch = -0.02 + Math.sin(elapsedSec * 2.8) * 0.065;
      out.pilotTorsoLean = 0.0;
      break;
    }
  }

  return out;
}
