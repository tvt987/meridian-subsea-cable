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
    telemetryEn: "TRITON-07 DESCENT · AUV SONAR",
    telemetryVi: "TRITON-07 LẶN · AUV QUÉT SONAR",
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
    telemetryEn: "COTDR SWEEP · AUV VERIFY",
    telemetryVi: "ĐO COTDR · AUV KIỂM CHỨNG",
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
  /** ROV thruster vortex cavitation plume visibility [0..1] */
  cavitationIntensity: number;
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
  /** Radiant emerald clearance halo on repeater & AUV transponder [0..1] */
  emeraldClearanceHalo: number;
  /** Crimson fault shockwave / anchor hazard visibility [0..1] */
  faultHazardWeight: number;
  /** Autonomous AUV torpedo patrol cruise speed multiplier along emerald DWDM trunk */
  auvSweepSpeed: number;
  /** Autonomous AUV multibeam sonar swath & seabed scan-line intensity [0..1] */
  auvSonarIntensity: number;
  /** Autonomous AUV dorsal USBL acoustic pulse cadence toward CS Rene Descartes */
  auvAcousticPulseRate: number;
  /** CS Rene Descartes stern A-frame gantry crane outboard tilt angle (radians) */
  aFrameOutboardTilt: number;
  /** Stern hydraulic umbilical winch angular velocity (rad/s; +payout, -reel-in) */
  winchSpinRate: number;
  /** Pelagic manta ray & marine life current glide modulation */
  pelagicGlideRate: number;
  /** Active subsea robotics beacon & telemetry accent color */
  telemetryAccentHex: string;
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
    cavitationIntensity: 0.72,
    spotlightIntensity: 0.9,
    armReach: 0.3,
    clawGrip: 0.15,
    spliceArcIntensity: 0,
    otdrPulseIntensity: 0.25,
    otdrPulseSpeed: 0.25,
    emeraldClearanceHalo: 0,
    faultHazardWeight: 1,
    auvSweepSpeed: 0.18,
    auvSonarIntensity: 0.92,
    auvAcousticPulseRate: 1.15,
    aFrameOutboardTilt: 0.28,
    winchSpinRate: 2.2,
    pelagicGlideRate: 1.0,
    telemetryAccentHex: "#22d3ee",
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
 * Pure deterministic choreographer mapping director state + clock into smooth non-human actor poses:
 * Triton-07 work-class ROV, AUV-Meridian-04 multibeam drone, CS Rene Descartes A-frame winch,
 * and deep-sea pelagic wildlife. Mutates optional pre-allocated `out` object (zero GC in rAF).
 */
export function evaluateSubseaChoreography(
  state: SubseaDirectorState,
  elapsedSec: number,
  out: SubseaChoreographyPose = createEmptyChoreographyPose(),
): SubseaChoreographyPose {
  const meta = getSubseaPhaseMeta(state.activePhase);
  const localT = clamp01(state.phaseElapsedSec / meta.durationSec);

  out.phase = state.activePhase;
  out.telemetryAccentHex = meta.accentHex;
  out.pelagicGlideRate = 1.0;

  switch (state.activePhase) {
    case "ROV_DIVE": {
      // Triton-07 dives from mid-water toward faulted repeater while A-frame pays out umbilical & AUV sweeps trench
      const diveCurve = smoothstep01(0.32 + localT * 0.62);
      out.rovDepthFraction = 0.44 + diveCurve * 0.46;
      out.rovLateralTrim = Math.sin(elapsedSec * 1.15) * 0.22;
      out.thrusterRpmRadPerSec = 13.5;
      out.cavitationIntensity = 0.92;
      out.spotlightIntensity = 0.94 + Math.sin(elapsedSec * 2.6) * 0.06;
      out.armReach = 0.28 + diveCurve * 0.24;
      out.clawGrip = 0.14;
      out.spliceArcIntensity = 0.0;
      out.otdrPulseIntensity = 0.26;
      out.otdrPulseSpeed = 0.22;
      out.emeraldClearanceHalo = 0.0;
      out.faultHazardWeight = 1.0;
      // AUV active high-resolution multibeam trench scouting + A-frame winch paying out
      out.auvSweepSpeed = 0.22;
      out.auvSonarIntensity = 0.96 + Math.sin(elapsedSec * 3.2) * 0.04;
      out.auvAcousticPulseRate = 1.35;
      out.aFrameOutboardTilt = 0.34 + Math.sin(elapsedSec * 0.9) * 0.025;
      out.winchSpinRate = 2.6;
      break;
    }

    case "CABLE_SPLICE": {
      // Triton-07 clamps repeater housing with twin articulated manipulators & strikes 1550 nm arc-fusion weld
      out.rovDepthFraction = 0.985;
      out.rovLateralTrim = Math.sin(elapsedSec * 2.4) * 0.03;
      out.thrusterRpmRadPerSec = 8.4;
      out.cavitationIntensity = 0.56;
      out.spotlightIntensity = 1.0;
      out.armReach = 1.0;
      out.clawGrip = 0.96 + Math.sin(elapsedSec * 5.0) * 0.04;
      out.spliceArcIntensity = 0.78 + 0.22 * Math.abs(Math.sin(elapsedSec * 11.5));
      out.otdrPulseIntensity = 0.42;
      out.otdrPulseSpeed = 0.34;
      out.emeraldClearanceHalo = 0.08;
      out.faultHazardWeight = 0.35;
      // AUV holds slow inspection loiter monitoring emerald bypass corridor; winch holds tension
      out.auvSweepSpeed = 0.14;
      out.auvSonarIntensity = 0.78;
      out.auvAcousticPulseRate = 0.95;
      out.aFrameOutboardTilt = 0.38;
      out.winchSpinRate = 0.15;
      break;
    }

    case "OTDR_PING": {
      // Triton-07 hovers for optical verification while AUV sweeps emerald DWDM trunk synchronized with COTDR bursts
      out.rovDepthFraction = 0.76 + Math.sin(elapsedSec * 1.4) * 0.03;
      out.rovLateralTrim = Math.sin(elapsedSec * 0.9) * 0.32;
      out.thrusterRpmRadPerSec = 9.5;
      out.cavitationIntensity = 0.68;
      out.spotlightIntensity = 0.84;
      out.armReach = 0.48;
      out.clawGrip = 0.22;
      out.spliceArcIntensity = 0.0;
      out.otdrPulseIntensity = 1.0;
      out.otdrPulseSpeed = 0.95;
      out.emeraldClearanceHalo = 0.44 + 0.16 * Math.sin(elapsedSec * 4.2);
      out.faultHazardWeight = 0.0;
      // AUV fast corridor verification pass + rapid acoustic USBL uplink pings
      out.auvSweepSpeed = 0.31;
      out.auvSonarIntensity = 1.0;
      out.auvAcousticPulseRate = 1.85;
      out.aFrameOutboardTilt = 0.26;
      out.winchSpinRate = -0.65;
      break;
    }

    case "LINK_LIVE": {
      // Emerald clearance halo illuminates repaired repeater as A-frame winch reels Triton-07 smoothly upward
      const ascentCurve = smoothstep01(localT);
      out.rovDepthFraction = 0.56 - ascentCurve * 0.34;
      out.rovLateralTrim = Math.sin(elapsedSec * 0.8) * 0.18;
      out.thrusterRpmRadPerSec = 14.8;
      out.cavitationIntensity = 1.0;
      out.spotlightIntensity = 0.72;
      out.armReach = 0.22;
      out.clawGrip = 0.1;
      out.spliceArcIntensity = 0.0;
      out.otdrPulseIntensity = 0.88;
      out.otdrPulseSpeed = 0.58;
      out.emeraldClearanceHalo = 0.88 + 0.12 * Math.sin(elapsedSec * 3.0);
      out.faultHazardWeight = 0.0;
      // A-frame pivots inboard while hydraulic winch reels in umbilical; AUV cruises emerald verification sweep
      out.auvSweepSpeed = 0.24;
      out.auvSonarIntensity = 0.82;
      out.auvAcousticPulseRate = 1.25;
      out.aFrameOutboardTilt = 0.14 - ascentCurve * 0.06;
      out.winchSpinRate = -3.1;
      out.pelagicGlideRate = 1.15;
      break;
    }
  }

  return out;
}
