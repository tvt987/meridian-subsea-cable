import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { detectRenderTier } from "../../graphics/studioStageRuntime";
import {
  createSubseaAudioFoleyEngine,
  isWebAudioSupported,
  resolveFoleyMixParams,
} from "../subseaAudioFoley";
import {
  MAX_TOUR_DT,
  SUBSEA_TOUR_STOPS,
  advanceGuidedTourStop,
  createEmptyTourCameraTarget,
  createInitialGuidedTourState,
  evaluateGuidedTourCamera,
  stepGuidedTour,
  stopGuidedTour,
  toggleGuidedTour,
} from "../subseaGuidedTour";

const WEB_ROOT = path.resolve(__dirname, "../../..");
const SRC_ROOT = path.resolve(__dirname, "../..");
const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function createMockAudioContextClass() {
  const createdContexts: Array<{
    state: AudioContextState;
    resume: ReturnType<typeof vi.fn>;
    suspend: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
    oscCount: number;
    gainCount: number;
    filterCount: number;
    bufferSourceCount: number;
  }> = [];

  class MockAudioContext {
    public state: AudioContextState = "running";
    public currentTime = 0;
    public sampleRate = 44100;
    public destination = {};
    public resume = vi.fn(async () => {
      this.state = "running";
    });
    public suspend = vi.fn(async () => {
      this.state = "suspended";
    });
    public close = vi.fn(async () => {
      this.state = "closed";
    });
    public oscCount = 0;
    public gainCount = 0;
    public filterCount = 0;
    public bufferSourceCount = 0;

    constructor() {
      createdContexts.push(this);
    }

    private makeParam() {
      return {
        setValueAtTime: vi.fn(),
        setTargetAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      };
    }

    public createGain() {
      this.gainCount += 1;
      return {
        gain: this.makeParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    }

    public createBiquadFilter() {
      this.filterCount += 1;
      return {
        type: "lowpass",
        frequency: this.makeParam(),
        Q: this.makeParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    }

    public createOscillator() {
      this.oscCount += 1;
      return {
        type: "sine",
        frequency: this.makeParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null as null | (() => void),
      };
    }

    public createBuffer(_channels: number, length: number) {
      const data = new Float32Array(length);
      return {
        getChannelData: () => data,
      };
    }

    public createBufferSource() {
      this.bufferSourceCount += 1;
      return {
        buffer: null as unknown,
        loop: false,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
    }
  }

  return { MockAudioContext, createdContexts };
}

function createFakeGl(renderer: string, vendor = "TestVendor"): WebGLRenderingContext {
  const ext = { UNMASKED_RENDERER_WEBGL: 0x9246, UNMASKED_VENDOR_WEBGL: 0x9245 };
  return {
    RENDERER: 0x1f01,
    VENDOR: 0x1f00,
    getExtension: (name: string) => (name === "WEBGL_debug_renderer_info" ? ext : null),
    getParameter: (param: number) => {
      if (param === ext.UNMASKED_RENDERER_WEBGL || param === 0x1f01) return renderer;
      if (param === ext.UNMASKED_VENDOR_WEBGL || param === 0x1f00) return vendor;
      return "";
    },
  } as unknown as WebGLRenderingContext;
}

describe("Wave 19A+D Bundle/Preload Hygiene & Zero-Lag Hardening", () => {
  it("excludes ProjectDocsDrawer, workbench-deep, and postprocessing from modulePreload.resolveDependencies", () => {
    const viteCfg = fs.readFileSync(path.join(WEB_ROOT, "vite.config.ts"), "utf8");
    expect(viteCfg).toContain("modulePreload");
    expect(viteCfg).toContain("resolveDependencies");
    expect(viteCfg).toContain("ProjectDocsDrawer");
    expect(viteCfg).toContain("workbench-deep");
    expect(viteCfg).toContain("postprocessing");
  });

  it("lazy-imports EffectComposer/UnrealBloomPass, removes 2048 shadows, and uses BasicShadowMap on SwiftShader", () => {
    const runtimeSrc = fs.readFileSync(path.join(SRC_ROOT, "graphics/studioStageRuntime.ts"), "utf8");
    const builderSrc = fs.readFileSync(path.join(SRC_ROOT, "graphics/subseaSceneBuilder.ts"), "utf8");

    // Zero static top-level imports of postprocessing passes
    expect(runtimeSrc).not.toMatch(/^import\s+.*EffectComposer/m);
    expect(runtimeSrc).not.toMatch(/^import\s+.*UnrealBloomPass/m);
    expect(runtimeSrc).toContain("import('three/examples/jsm/postprocessing/EffectComposer.js')");
    expect(runtimeSrc).toContain("import('three/examples/jsm/postprocessing/UnrealBloomPass.js')");
    expect(runtimeSrc).toContain("THREE.BasicShadowMap");
    expect(runtimeSrc).not.toContain("shadowMapSize: 2048");
    expect(builderSrc).toContain("Math.min(1024");

    // Verify render tier downscaling across SwiftShader, Integrated GPU, and Discrete GPU
    const swTier = detectRenderTier(createFakeGl("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))"));
    expect(swTier.tier).toBe("balanced-swiftshader");
    expect(swTier.shadowMapSize).toBe(512);
    expect(swTier.enableBloom).toBe(false);

    const igpuTier = detectRenderTier(createFakeGl("ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)"));
    expect(igpuTier.tier).toBe("high-gpu");
    expect(igpuTier.shadowMapSize).toBe(512);
    expect(igpuTier.enableBloom).toBe(false);

    const dgpuTier = detectRenderTier(createFakeGl("ANGLE (NVIDIA, NVIDIA GeForce RTX 4070)"));
    expect(dgpuTier.tier).toBe("high-gpu");
    expect(dgpuTier.shadowMapSize).toBe(1024);
    expect(dgpuTier.enableBloom).toBe(true);
  });

  it("wraps non-urgent physics & slider derivations in startTransition/useDeferredValue and keeps CSS backdrop-filter at zero", () => {
    const appSrc = fs.readFileSync(path.join(SRC_ROOT, "App.tsx"), "utf8");
    const drawerSrc = fs.readFileSync(path.join(SRC_ROOT, "components/SubseaWorkbenchDrawer.tsx"), "utf8");
    const cssSrc = fs.readFileSync(path.join(SRC_ROOT, "index.css"), "utf8");
    const foleySrc = fs.readFileSync(path.join(SRC_ROOT, "engines/subseaAudioFoley.ts"), "utf8");
    const tourSrc = fs.readFileSync(path.join(SRC_ROOT, "engines/subseaGuidedTour.ts"), "utf8");

    expect(appSrc).toContain("useDeferredValue");
    expect(appSrc).toContain("startTransition");
    expect(drawerSrc).toContain("useDeferredValue");
    expect(drawerSrc).toContain("startTransition");
    expect(cssSrc).not.toContain("backdrop-filter");
    expect(EMOJI_REGEX.test(foleySrc)).toBe(false);
    expect(EMOJI_REGEX.test(tourSrc)).toBe(false);
  });
});

describe("Wave 19D 4-Stop Guided Cinematic Camera Tour Kinematics", () => {
  it("defines 4 ordered bilingual subsea landmarks with distinct presets, zero emojis, and zero pilot pod copy", () => {
    expect(SUBSEA_TOUR_STOPS.map((s) => s.id)).toEqual([
      "SHIP_DECK_AUV",
      "TRITON_ROV_SPLICE",
      "BAB_EL_MANDEB_REPEATER",
      "GLOBAL_TRUNK_CORRIDOR",
    ]);
    expect(SUBSEA_TOUR_STOPS.map((s) => s.cameraPreset)).toEqual([
      "SHIP_DECK",
      "ROV_MACRO",
      "CUTAWAY",
      "GLOBAL",
    ]);

    for (const stop of SUBSEA_TOUR_STOPS) {
      expect(stop.labelEn.length).toBeGreaterThan(5);
      expect(stop.labelVi.length).toBeGreaterThan(5);
      expect(stop.labelVi).not.toBe(stop.labelEn);
      expect(EMOJI_REGEX.test(stop.labelEn)).toBe(false);
      expect(EMOJI_REGEX.test(stop.labelVi)).toBe(false);
      expect(stop.labelEn.toLowerCase()).not.toContain("pilot");
      expect(stop.captionEn.toLowerCase()).not.toContain("pilot");
      expect(stop.labelVi.toLowerCase()).not.toContain("phi công");
    }

    expect(SUBSEA_TOUR_STOPS[0].labelEn).toContain("CS Rene Descartes");
    expect(SUBSEA_TOUR_STOPS[0].labelEn).toContain("AUV");
  });

  it("clamps large frame dt, steps smoothly across all 4 stops, and increments completedLoops on wrap", () => {
    let state = toggleGuidedTour(createInitialGuidedTourState(false));
    expect(state.active).toBe(true);
    expect(state.stopIndex).toBe(0);

    // Ignores non-positive or NaN dt and clamps spikes to MAX_TOUR_DT
    expect(stepGuidedTour(state, 0)).toBe(state);
    expect(stepGuidedTour(state, -0.5)).toBe(state);
    expect(stepGuidedTour(state, Number.NaN)).toBe(state);
    const clamped = stepGuidedTour(state, 3.0);
    expect(clamped.stopElapsedSec).toBeCloseTo(MAX_TOUR_DT, 6);

    const visited: number[] = [state.stopIndex];
    const totalDuration = SUBSEA_TOUR_STOPS.reduce((sum, s) => sum + s.durationSec, 0);
    const steps = Math.ceil((totalDuration + 0.5) / MAX_TOUR_DT);
    for (let i = 0; i < steps; i++) {
      const next = stepGuidedTour(state, MAX_TOUR_DT);
      if (next.stopIndex !== state.stopIndex) {
        visited.push(next.stopIndex);
      }
      state = next;
    }

    expect(visited).toEqual([0, 1, 2, 3, 0]);
    expect(state.completedLoops).toBe(1);

    const jumped = advanceGuidedTourStop(state);
    expect(jumped.stopIndex).toBe(1);
    const stopped = stopGuidedTour(jumped);
    expect(stopped.active).toBe(false);
    expect(stepGuidedTour(stopped, 0.05)).toBe(stopped);
  });

  it("evaluates smooth zero-allocation camera targets and anchors ROV splice stop onto live faultPos", () => {
    const out = createEmptyTourCameraTarget();
    const faultAnchor: [number, number, number] = [2.5, -1.8, 3.1];

    const s0Start = evaluateGuidedTourCamera(
      { active: true, stopIndex: 0, stopElapsedSec: 0, completedLoops: 0 },
      faultAnchor,
      out,
    );
    expect(s0Start).toBe(out);
    expect(s0Start.yaw).toBeCloseTo(SUBSEA_TOUR_STOPS[0].yawStart, 5);

    const s0End = evaluateGuidedTourCamera(
      { active: true, stopIndex: 0, stopElapsedSec: SUBSEA_TOUR_STOPS[0].durationSec, completedLoops: 0 },
      faultAnchor,
      out,
    );
    expect(s0End.yaw).toBeCloseTo(SUBSEA_TOUR_STOPS[0].yawEnd, 5);

    // Stop 2 (index 1) dynamically tracks live fault anchor coordinates
    const s1 = evaluateGuidedTourCamera(
      { active: true, stopIndex: 1, stopElapsedSec: 2.0, completedLoops: 0 },
      faultAnchor,
      out,
    );
    expect(s1.stopId).toBe("TRITON_ROV_SPLICE");
    expect(s1.lookAtX).toBeCloseTo(2.5, 5);
    expect(s1.lookAtY).toBeCloseTo(-1.8 + 0.95, 5);
    expect(s1.lookAtZ).toBeCloseTo(3.1, 5);
  });
});

describe("Wave 19D Opt-In Procedural Web Audio Subsea Foley & Safe Fallback", () => {
  it("falls back cleanly with zero thrown errors when AudioContext is unavailable", () => {
    expect(isWebAudioSupported({})).toBe(false);
    const engine = createSubseaAudioFoleyEngine({
      globalScope: {},
      attachLifecycleListeners: false,
    });

    expect(engine.isSupported()).toBe(false);
    expect(engine.isEnabled()).toBe(false);
    expect(engine.setEnabled(true)).toBe(false);
    expect(engine.toggle()).toBe(false);
    expect(engine.getSnapshot()).toEqual({
      supported: false,
      enabled: false,
      paused: false,
      audible: false,
    });

    expect(() => {
      engine.setPaused(true);
      engine.updateTelemetry({
        phase: "OTDR_PING",
        cameraPreset: "CUTAWAY",
        rovDepthFraction: 0.8,
        thrusterRpm: 12,
        faultActive: true,
      });
      engine.triggerOtdrPing("fault");
      engine.triggerOtdrPing("restored");
      engine.triggerSpliceSpark();
      engine.dispose();
    }).not.toThrow();
  });

  it("stays strictly muted until opt-in, synthesizes hydrophone/thruster/OTDR pings, and auto-silences on pause", () => {
    const { MockAudioContext, createdContexts } = createMockAudioContextClass();
    const fakeScope = { AudioContext: MockAudioContext };

    expect(isWebAudioSupported(fakeScope)).toBe(true);
    const engine = createSubseaAudioFoleyEngine({
      globalScope: fakeScope,
      attachLifecycleListeners: false,
    });

    // Strict muted-by-default invariant: zero AudioContext allocated until user opts in!
    expect(engine.isSupported()).toBe(true);
    expect(engine.isEnabled()).toBe(false);
    expect(createdContexts.length).toBe(0);

    // Explicit opt-in initializes procedural hydrophone + thruster graph
    expect(engine.toggle()).toBe(true);
    expect(createdContexts.length).toBe(1);
    const ctx = createdContexts[0];
    expect(ctx.bufferSourceCount).toBe(1);
    expect(ctx.filterCount).toBe(2);
    expect(ctx.oscCount).toBeGreaterThanOrEqual(3);
    expect(engine.getSnapshot().audible).toBe(true);

    // Auto-silence when Docs open / background WebGL paused
    engine.setPaused(true);
    expect(engine.getSnapshot().paused).toBe(true);
    expect(engine.getSnapshot().audible).toBe(false);

    engine.setPaused(false);
    expect(engine.getSnapshot().audible).toBe(true);

    // Trigger OTDR fault/restored pings & splice spark cleanly
    const oscBefore = ctx.oscCount;
    engine.triggerOtdrPing("fault");
    expect(ctx.oscCount).toBeGreaterThan(oscBefore);

    engine.triggerSpliceSpark();
    expect(ctx.oscCount).toBeGreaterThan(oscBefore + 2);

    // Dispose cleanly closes AudioContext & blocks further opt-in
    engine.dispose();
    expect(ctx.close).toHaveBeenCalledTimes(1);
    expect(engine.setEnabled(true)).toBe(false);
  });

  it("computes bounded hydrophone & ROV thruster acoustic mix params across subsea views", () => {
    const rovMix = resolveFoleyMixParams({
      phase: "ROV_DIVE",
      cameraPreset: "ROV_MACRO",
      rovDepthFraction: 0.9,
      thrusterRpm: 14,
      faultActive: true,
    });
    const globalMix = resolveFoleyMixParams({
      phase: "LINK_LIVE",
      cameraPreset: "GLOBAL",
      rovDepthFraction: 0.3,
      thrusterRpm: 10,
      faultActive: false,
    });

    expect(rovMix.thrusterGain).toBeGreaterThan(globalMix.thrusterGain * 4);
    expect(rovMix.hydrophoneGain).toBeGreaterThan(globalMix.hydrophoneGain);
    expect(rovMix.thrusterFreqHz).toBeGreaterThan(globalMix.thrusterFreqHz);
  });
});
