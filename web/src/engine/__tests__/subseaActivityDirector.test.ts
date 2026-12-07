import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  MAX_DIRECTOR_DT,
  SUBSEA_ACTIVITY_PHASES,
  createEmptyChoreographyPose,
  createInitialSubseaDirectorState,
  evaluateSubseaChoreography,
  getNextSubseaPhase,
  getSubseaPhaseMeta,
  selectSubseaPhase,
  stepSubseaDirector,
  toggleSubseaAutoCycle,
} from "../subseaActivityDirector";

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const SRC_ROOT = path.resolve(__dirname, "../..");

describe("SubseaActivityDirector — Wave 18 Living World Choreography Engine", () => {
  it("defines 4 ordered bilingual mission phases with zero UI emojis", () => {
    expect(SUBSEA_ACTIVITY_PHASES.map((p) => p.id)).toEqual([
      "ROV_DIVE",
      "CABLE_SPLICE",
      "OTDR_PING",
      "LINK_LIVE",
    ]);

    for (const phase of SUBSEA_ACTIVITY_PHASES) {
      expect(phase.labelEn.length).toBeGreaterThan(2);
      expect(phase.labelVi.length).toBeGreaterThan(2);
      expect(phase.labelVi).not.toBe(phase.labelEn);
      expect(EMOJI_REGEX.test(phase.labelEn)).toBe(false);
      expect(EMOJI_REGEX.test(phase.labelVi)).toBe(false);
      expect(EMOJI_REGEX.test(phase.telemetryEn)).toBe(false);
      expect(EMOJI_REGEX.test(phase.telemetryVi)).toBe(false);
    }

    expect(getNextSubseaPhase("ROV_DIVE")).toBe("CABLE_SPLICE");
    expect(getNextSubseaPhase("CABLE_SPLICE")).toBe("OTDR_PING");
    expect(getNextSubseaPhase("OTDR_PING")).toBe("LINK_LIVE");
    expect(getNextSubseaPhase("LINK_LIVE")).toBe("ROV_DIVE");
  });

  it("clamps large frame deltas to MAX_DIRECTOR_DT (0.05s) and ignores non-positive or NaN dt", () => {
    const init = createInitialSubseaDirectorState("ROV_DIVE", true);
    expect(stepSubseaDirector(init, 0)).toBe(init);
    expect(stepSubseaDirector(init, -0.2)).toBe(init);
    expect(stepSubseaDirector(init, Number.NaN)).toBe(init);

    const stepped = stepSubseaDirector(init, 2.5);
    expect(stepped.phaseElapsedSec).toBeCloseTo(MAX_DIRECTOR_DT, 6);
    expect(stepped.activePhase).toBe("ROV_DIVE");
  });

  it("auto-cycles smoothly through all 4 phases and increments cycleCount on wrap", () => {
    let state = createInitialSubseaDirectorState("ROV_DIVE", true);
    const visited: string[] = [state.activePhase];
    const totalDuration = SUBSEA_ACTIVITY_PHASES.reduce((acc, p) => acc + p.durationSec, 0);
    const steps = Math.ceil((totalDuration + 0.5) / MAX_DIRECTOR_DT);

    for (let i = 0; i < steps; i++) {
      const next = stepSubseaDirector(state, MAX_DIRECTOR_DT);
      if (next.activePhase !== state.activePhase) {
        visited.push(next.activePhase);
      }
      state = next;
    }

    expect(visited).toEqual(["ROV_DIVE", "CABLE_SPLICE", "OTDR_PING", "LINK_LIVE", "ROV_DIVE"]);
    expect(state.cycleCount).toBe(1);
  });

  it("supports manual phase selection (disabling autoCycle) and auto-cycle toggle", () => {
    const initial = createInitialSubseaDirectorState("ROV_DIVE", true);
    const spliced = selectSubseaPhase(initial, "CABLE_SPLICE");

    expect(spliced.activePhase).toBe("CABLE_SPLICE");
    expect(spliced.phaseElapsedSec).toBe(0);
    expect(spliced.autoCycle).toBe(false);

    // Stepping past duration does NOT auto-advance while autoCycle is false
    let held = spliced;
    const phaseDur = getSubseaPhaseMeta("CABLE_SPLICE").durationSec;
    for (let i = 0; i < Math.ceil((phaseDur + 2) / MAX_DIRECTOR_DT); i++) {
      held = stepSubseaDirector(held, MAX_DIRECTOR_DT);
    }
    expect(held.activePhase).toBe("CABLE_SPLICE");

    const resumed = toggleSubseaAutoCycle(held);
    expect(resumed.autoCycle).toBe(true);
    const advanced = stepSubseaDirector(resumed, MAX_DIRECTOR_DT);
    expect(advanced.activePhase).toBe("OTDR_PING");
  });

  it("produces distinct physical choreography poses across ROV Dive, Cable Splice, OTDR Ping, and Link Live", () => {
    const divePose = evaluateSubseaChoreography(
      createInitialSubseaDirectorState("ROV_DIVE", false),
      1.2,
    );
    const splicePose = evaluateSubseaChoreography(
      createInitialSubseaDirectorState("CABLE_SPLICE", false),
      1.2,
    );
    const otdrPose = evaluateSubseaChoreography(
      createInitialSubseaDirectorState("OTDR_PING", false),
      1.2,
    );
    const livePose = evaluateSubseaChoreography(
      { ...createInitialSubseaDirectorState("LINK_LIVE", false), phaseElapsedSec: 4.5 },
      1.2,
    );

    // Phase 1: ROV diving with spotlights, thruster cavitation & AUV high-intensity sonar sweep, winch paying out
    expect(divePose.spotlightIntensity).toBeGreaterThan(0.85);
    expect(divePose.spliceArcIntensity).toBe(0);
    expect(divePose.faultHazardWeight).toBe(1);
    expect(divePose.auvSonarIntensity).toBeGreaterThan(0.9);
    expect(divePose.cavitationIntensity).toBeGreaterThan(0.85);
    expect(divePose.winchSpinRate).toBeGreaterThan(1.5);
    expect(divePose.aFrameOutboardTilt).toBeGreaterThan(0.25);

    // Phase 2: ROV locked onto repeater, full arm reach & claw grip, blazing splice arc, winch holding tension
    expect(splicePose.rovDepthFraction).toBeGreaterThan(0.95);
    expect(splicePose.armReach).toBe(1);
    expect(splicePose.clawGrip).toBeGreaterThan(0.9);
    expect(splicePose.spliceArcIntensity).toBeGreaterThan(0.7);
    expect(splicePose.auvSweepSpeed).toBeLessThan(divePose.auvSweepSpeed);

    // Phase 3: High-speed emerald OTDR burst racing full cable, AUV rapid corridor verification, fault cleared
    expect(otdrPose.otdrPulseIntensity).toBe(1);
    expect(otdrPose.otdrPulseSpeed).toBeGreaterThan(divePose.otdrPulseSpeed * 3);
    expect(otdrPose.faultHazardWeight).toBe(0);
    expect(otdrPose.auvSweepSpeed).toBeGreaterThan(divePose.auvSweepSpeed);
    expect(otdrPose.auvAcousticPulseRate).toBeGreaterThan(divePose.auvAcousticPulseRate);

    // Phase 4: Radiant emerald clearance halo + ROV ascending while hydraulic winch reels in & A-frame pivots inboard
    expect(livePose.emeraldClearanceHalo).toBeGreaterThan(0.75);
    expect(livePose.rovDepthFraction).toBeLessThan(splicePose.rovDepthFraction - 0.5);
    expect(livePose.faultHazardWeight).toBe(0);
    expect(livePose.winchSpinRate).toBeLessThan(-2.0);
    expect(livePose.aFrameOutboardTilt).toBeLessThan(splicePose.aFrameOutboardTilt - 0.2);
  });

  it("mutates pre-allocated pose object in place for zero-allocation rAF updates", () => {
    const scratchPose = createEmptyChoreographyPose();
    const returned = evaluateSubseaChoreography(
      createInitialSubseaDirectorState("OTDR_PING", false),
      2.5,
      scratchPose,
    );
    expect(returned).toBe(scratchPose);
    expect(scratchPose.phase).toBe("OTDR_PING");
  });

  it("enforces zero PointLights, zero UI emojis, and Wave 21A non-human subsea actors (zero pilot pod)", () => {
    const livingSrc = fs.readFileSync(path.join(SRC_ROOT, "graphics/livingSubseaActors.ts"), "utf8");
    const builderSrc = fs.readFileSync(path.join(SRC_ROOT, "graphics/subseaSceneBuilder.ts"), "utf8");
    const stageSrc = fs.readFileSync(path.join(SRC_ROOT, "components/SubseaMissionStage3D.tsx"), "utf8");

    expect(livingSrc).not.toContain("new THREE.PointLight");
    expect(builderSrc).not.toContain("new THREE.PointLight");
    expect(EMOJI_REGEX.test(livingSrc)).toBe(false);
    expect(EMOJI_REGEX.test(stageSrc)).toBe(false);

    // Wave 21A regression guard: zero underwater human pilot figures or bubble pods remain
    expect(livingSrc).not.toContain("buildPilotControlPod");
    expect(livingSrc).not.toContain("rov-pilot-officer");
    expect(livingSrc).not.toContain("subsea-rov-control-pod");
    expect(builderSrc).not.toContain("ROV-PILOT-POD");

    // Authentic domain actors present: AUV Torpedo, Pelagic Manta Ray, Jellyfish Bloom, A-Frame Winch
    expect(livingSrc).toContain("auv-meridian-04");
    expect(livingSrc).toContain("pelagic-manta-ray");
    expect(livingSrc).toContain("pelagic-jellyfish-bloom");
    expect(builderSrc).toContain("aFramePivot");
    expect(builderSrc).toContain("winchDrum");
  });
});
