import type { SubseaActivityPhaseId } from "../engine/subseaActivityDirector";
import type { CameraPreset } from "../engine/types";

export type OtdrPingKind = "fault" | "sweep" | "restored";

export interface SubseaFoleyTelemetry {
  readonly phase: SubseaActivityPhaseId;
  readonly cameraPreset: CameraPreset;
  readonly rovDepthFraction: number;
  readonly thrusterRpm: number;
  readonly faultActive: boolean;
}

export interface SubseaFoleyMixParams {
  readonly masterGain: number;
  readonly hydrophoneGain: number;
  readonly hydrophoneCutoffHz: number;
  readonly thrusterGain: number;
  readonly thrusterFreqHz: number;
  readonly thrusterFilterHz: number;
}

export interface SubseaAudioFoleySnapshot {
  readonly supported: boolean;
  readonly enabled: boolean;
  readonly paused: boolean;
  readonly audible: boolean;
}

export interface SubseaAudioFoleyEngine {
  readonly isSupported: () => boolean;
  readonly isEnabled: () => boolean;
  readonly getSnapshot: () => SubseaAudioFoleySnapshot;
  readonly setEnabled: (enabled: boolean) => boolean;
  readonly toggle: () => boolean;
  readonly setPaused: (paused: boolean) => void;
  readonly updateTelemetry: (telemetry: SubseaFoleyTelemetry) => void;
  readonly triggerOtdrPing: (kind: OtdrPingKind) => void;
  readonly triggerSpliceSpark: () => void;
  readonly dispose: () => void;
}

export interface SubseaAudioFoleyOptions {
  readonly globalScope?: unknown;
  readonly attachLifecycleListeners?: boolean;
}

interface AudioContextConstructorLike {
  new (): AudioContext;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value < min ? min : value > max ? max : value;
}

/**
 * Resolves Web Audio AudioContext constructor safely across standard and webkit runtimes
 * without ever throwing in SSR, Node/Vitest, or locked sandboxes.
 */
export function resolveAudioContextConstructor(
  globalScope: unknown = typeof window !== "undefined" ? window : undefined,
): AudioContextConstructorLike | null {
  if (!globalScope || typeof globalScope !== "object") {
    return null;
  }
  const rec = globalScope as Record<string, unknown>;
  const standard = rec.AudioContext;
  if (typeof standard === "function") {
    return standard as AudioContextConstructorLike;
  }
  const prefixed = rec.webkitAudioContext;
  if (typeof prefixed === "function") {
    return prefixed as AudioContextConstructorLike;
  }
  return null;
}

export function isWebAudioSupported(
  globalScope: unknown = typeof window !== "undefined" ? window : undefined,
): boolean {
  return resolveAudioContextConstructor(globalScope) !== null;
}

/**
 * Pure deterministic acoustic mixer mapping live 3D subsea telemetry into bounded
 * hydrophone + ROV thruster synthesis parameters (testable offline in Vitest).
 */
export function resolveFoleyMixParams(telemetry: SubseaFoleyTelemetry): SubseaFoleyMixParams {
  const depth = clamp(telemetry.rovDepthFraction, 0, 1);
  const rpmNorm = clamp((telemetry.thrusterRpm - 6) / 10, 0, 1);
  const isGlobal = telemetry.cameraPreset === "GLOBAL";
  const isRovMacro = telemetry.cameraPreset === "ROV_MACRO";
  const isShipDeck = telemetry.cameraPreset === "SHIP_DECK";

  if (isGlobal) {
    return {
      masterGain: 0.14,
      hydrophoneGain: 0.12,
      hydrophoneCutoffHz: 145,
      thrusterGain: 0.015,
      thrusterFreqHz: 54,
      thrusterFilterHz: 130,
    };
  }

  let phaseThrusterBoost = 0.0;
  let phaseHydroCutoffBoost = 0.0;
  switch (telemetry.phase) {
    case "ROV_DIVE":
      phaseThrusterBoost = 0.045;
      phaseHydroCutoffBoost = 25;
      break;
    case "CABLE_SPLICE":
      phaseThrusterBoost = 0.02;
      phaseHydroCutoffBoost = -18;
      break;
    case "OTDR_PING":
      phaseThrusterBoost = 0.012;
      phaseHydroCutoffBoost = 12;
      break;
    case "LINK_LIVE":
      phaseThrusterBoost = 0.038;
      phaseHydroCutoffBoost = 32;
      break;
  }

  const distancePresence = isRovMacro ? 1.25 : isShipDeck ? 0.65 : 1.0;
  const hydrophoneGain = clamp(0.24 + depth * 0.14, 0.12, 0.42);
  const hydrophoneCutoffHz = clamp(
    220 - depth * 72 + phaseHydroCutoffBoost + (isShipDeck ? 40 : 0),
    115,
    310,
  );
  const thrusterGain = clamp(
    (0.055 + rpmNorm * 0.055 + phaseThrusterBoost) * distancePresence,
    0.02,
    0.18,
  );
  const thrusterFreqHz = clamp(56 + rpmNorm * 28 + depth * 6, 48, 96);
  const thrusterFilterHz = clamp(150 + rpmNorm * 75 + (isRovMacro ? 35 : 0), 120, 290);

  return {
    masterGain: 0.19,
    hydrophoneGain,
    hydrophoneCutoffHz,
    thrusterGain,
    thrusterFreqHz,
    thrusterFilterHz,
  };
}

function createPelagicBrownNoiseBuffer(ctx: AudioContext, durationSec = 3.0): AudioBuffer {
  const sampleRate = Math.max(8000, ctx.sampleRate || 44100);
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const channel = buffer.getChannelData(0);

  // Deterministic PRNG + leaky integrator brown noise with smooth cross-faded loop edges
  let seed = 0x51a7c3d9;
  let lastOut = 0;
  for (let i = 0; i < length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const white = (seed / 0xffffffff) * 2 - 1;
    lastOut = (lastOut + 0.028 * white) / 1.028;
    channel[i] = clamp(lastOut * 2.8, -0.92, 0.92);
  }

  // Crossfade last 2048 samples into start so looped ocean bed has zero seam clicks
  const fadeSamples = Math.min(2048, Math.floor(length * 0.1));
  for (let i = 0; i < fadeSamples; i++) {
    const t = i / fadeSamples;
    const endIdx = length - fadeSamples + i;
    channel[endIdx] = channel[endIdx] * (1 - t) + channel[i] * t;
  }

  return buffer;
}

const DEFAULT_TELEMETRY: SubseaFoleyTelemetry = {
  phase: "ROV_DIVE",
  cameraPreset: "CUTAWAY",
  rovDepthFraction: 0.65,
  thrusterRpm: 11.5,
  faultActive: true,
};

/**
 * Opt-in Procedural Web Audio Foley Engine for Meridian Subsea:
 * - Strictly muted by default (AudioContext created lazily only on explicit user opt-in)
 * - Deep-ocean hydrophone current bed + dual-oscillator ROV thruster hum + crisp OTDR pings
 * - Auto-silenced on tvt:pause-bg-webgl, document.hidden, Docs open, or dispose()
 */
export function createSubseaAudioFoleyEngine(
  options: SubseaAudioFoleyOptions = {},
): SubseaAudioFoleyEngine {
  const globalScope = options.globalScope ?? (typeof window !== "undefined" ? window : undefined);
  const AudioCtxCtor = resolveAudioContextConstructor(globalScope);
  const supported = AudioCtxCtor !== null;

  let enabled = false;
  let externalPaused = false;
  let modalPaused = false;
  let documentHidden = typeof document !== "undefined" ? Boolean(document.hidden) : false;
  let disposed = false;
  let latestTelemetry: SubseaFoleyTelemetry = DEFAULT_TELEMETRY;
  let lastPingAtMs = 0;

  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let hydroGain: GainNode | null = null;
  let hydroFilter: BiquadFilterNode | null = null;
  let hydroSource: AudioBufferSourceNode | null = null;
  let hydroLfo: OscillatorNode | null = null;
  let hydroLfoGain: GainNode | null = null;
  let thrusterGain: GainNode | null = null;
  let thrusterFilter: BiquadFilterNode | null = null;
  let thrusterMainOsc: OscillatorNode | null = null;
  let thrusterSubOsc: OscillatorNode | null = null;

  const isEffectivePaused = (): boolean => externalPaused || modalPaused || documentHidden;
  const isAudible = (): boolean => supported && enabled && !isEffectivePaused() && !disposed;

  const applyMixToGraph = (immediate = false): void => {
    if (!ctx || !masterGain || !hydroGain || !hydroFilter || !thrusterGain || !thrusterFilter || !thrusterMainOsc || !thrusterSubOsc) {
      return;
    }
    const now = ctx.currentTime;
    const tau = immediate ? 0.015 : 0.085;
    const mix = resolveFoleyMixParams(latestTelemetry);
    const targetMaster = isAudible() ? mix.masterGain : 0.0001;

    masterGain.gain.setTargetAtTime(targetMaster, now, tau);
    hydroGain.gain.setTargetAtTime(mix.hydrophoneGain, now, 0.14);
    hydroFilter.frequency.setTargetAtTime(mix.hydrophoneCutoffHz, now, 0.16);
    thrusterGain.gain.setTargetAtTime(mix.thrusterGain, now, 0.12);
    thrusterMainOsc.frequency.setTargetAtTime(mix.thrusterFreqHz, now, 0.12);
    thrusterSubOsc.frequency.setTargetAtTime(mix.thrusterFreqHz * 0.5, now, 0.12);
    thrusterFilter.frequency.setTargetAtTime(mix.thrusterFilterHz, now, 0.14);
  };

  const syncContextPowerState = (): void => {
    if (!ctx || disposed) return;
    applyMixToGraph(false);
    try {
      if (isAudible()) {
        if (ctx.state === "suspended" && typeof ctx.resume === "function") {
          void ctx.resume().catch(() => undefined);
        }
      } else if (ctx.state === "running" && typeof ctx.suspend === "function") {
        // Brief fade-out before suspending audio hardware thread so zero clicks occur
        const activeCtx = ctx;
        setTimeout(() => {
          if (!disposed && activeCtx === ctx && !isAudible() && activeCtx.state === "running") {
            void activeCtx.suspend().catch(() => undefined);
          }
        }, 90);
      }
    } catch {
      // Defensive guard against restricted browser autoplay policies
    }
  };

  const ensureGraphInitialized = (): boolean => {
    if (disposed || !supported || !AudioCtxCtor) return false;
    if (ctx) return true;

    try {
      const audioCtx = new AudioCtxCtor();
      const now = audioCtx.currentTime;

      const master = audioCtx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.connect(audioCtx.destination);

      // Layer 1: Deep-ocean hydrophone current bed
      const noiseBuf = createPelagicBrownNoiseBuffer(audioCtx, 3.0);
      const noiseSrc = audioCtx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const hFilter = audioCtx.createBiquadFilter();
      hFilter.type = "lowpass";
      hFilter.frequency.setValueAtTime(185, now);
      hFilter.Q.setValueAtTime(1.5, now);

      const lfo = audioCtx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(0.11, now);
      const lfoGain = audioCtx.createGain();
      lfoGain.gain.setValueAtTime(34, now);
      lfo.connect(lfoGain);
      lfoGain.connect(hFilter.frequency);

      const hGain = audioCtx.createGain();
      hGain.gain.setValueAtTime(0.28, now);

      noiseSrc.connect(hFilter);
      hFilter.connect(hGain);
      hGain.connect(master);

      // Layer 2: Soft ROV ducted thruster hum (warm triangle + sub-harmonic sine)
      const tMain = audioCtx.createOscillator();
      tMain.type = "triangle";
      tMain.frequency.setValueAtTime(66, now);

      const tSub = audioCtx.createOscillator();
      tSub.type = "sine";
      tSub.frequency.setValueAtTime(33, now);

      const tFilter = audioCtx.createBiquadFilter();
      tFilter.type = "lowpass";
      tFilter.frequency.setValueAtTime(175, now);
      tFilter.Q.setValueAtTime(1.2, now);

      const tGain = audioCtx.createGain();
      tGain.gain.setValueAtTime(0.075, now);

      tMain.connect(tFilter);
      tSub.connect(tFilter);
      tFilter.connect(tGain);
      tGain.connect(master);

      noiseSrc.start(now);
      lfo.start(now);
      tMain.start(now);
      tSub.start(now);

      ctx = audioCtx;
      masterGain = master;
      hydroGain = hGain;
      hydroFilter = hFilter;
      hydroSource = noiseSrc;
      hydroLfo = lfo;
      hydroLfoGain = lfoGain;
      thrusterGain = tGain;
      thrusterFilter = tFilter;
      thrusterMainOsc = tMain;
      thrusterSubOsc = tSub;

      applyMixToGraph(true);
      return true;
    } catch {
      return false;
    }
  };

  const scheduleTonePing = (
    startOffsetSec: number,
    startFreqHz: number,
    endFreqHz: number,
    peakGain: number,
    decaySec: number,
    waveform: OscillatorType = "sine",
  ): void => {
    if (!ctx || !masterGain || !isAudible()) return;
    const t0 = ctx.currentTime + startOffsetSec;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = waveform;
    osc.frequency.setValueAtTime(startFreqHz, t0);
    if (Math.abs(endFreqHz - startFreqHz) > 0.5) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreqHz), t0 + decaySec * 0.65);
    }

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peakGain, t0 + 0.009);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);

    osc.connect(env);
    env.connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + decaySec + 0.02);
    osc.onended = () => {
      try {
        osc.disconnect();
        env.disconnect();
      } catch {
        // Ignore already disconnected node
      }
    };
  };

  const handleVisibilityChange = (): void => {
    if (typeof document === "undefined") return;
    documentHidden = Boolean(document.hidden);
    syncContextPowerState();
  };

  const handleModalPause = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (paused === modalPaused) return;
    modalPaused = paused;
    syncContextPowerState();
  };

  const shouldAttachListeners = options.attachLifecycleListeners ?? true;
  if (shouldAttachListeners) {
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("tvt:pause-bg-webgl", handleModalPause);
    }
  }

  return {
    isSupported: () => supported,
    isEnabled: () => enabled,
    getSnapshot: () => ({
      supported,
      enabled,
      paused: isEffectivePaused(),
      audible: isAudible(),
    }),
    setEnabled: (nextEnabled: boolean): boolean => {
      if (disposed || !supported) {
        enabled = false;
        return false;
      }
      if (!nextEnabled) {
        enabled = false;
        syncContextPowerState();
        return false;
      }
      const ready = ensureGraphInitialized();
      if (!ready) {
        enabled = false;
        return false;
      }
      enabled = true;
      syncContextPowerState();
      // Subtle confirmation OTDR pulse so user immediately hears the procedural foley engage
      if (isAudible()) {
        scheduleTonePing(0.02, 1180, 1480, 0.22, 0.16, "sine");
      }
      return true;
    },
    toggle(): boolean {
      return this.setEnabled(!enabled);
    },
    setPaused: (paused: boolean): void => {
      if (paused === externalPaused) return;
      externalPaused = paused;
      syncContextPowerState();
    },
    updateTelemetry: (telemetry: SubseaFoleyTelemetry): void => {
      latestTelemetry = telemetry;
      if (ctx && enabled) {
        applyMixToGraph(false);
      }
    },
    triggerOtdrPing: (kind: OtdrPingKind): void => {
      if (!isAudible() || !ctx) return;
      const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (nowMs - lastPingAtMs < 210) return;
      lastPingAtMs = nowMs;

      if (kind === "sweep") {
        // Crisp 1550 nm COTDR optical laser reflectometer pulse + harmonic glint
        scheduleTonePing(0.0, 1320, 1760, 0.28, 0.19, "sine");
        scheduleTonePing(0.015, 2640, 2640, 0.08, 0.12, "sine");
      } else if (kind === "fault") {
        // Distinct submarine fault localization double-pulse (740 Hz -> 554 Hz)
        scheduleTonePing(0.0, 740, 698, 0.3, 0.17, "triangle");
        scheduleTonePing(0.11, 554, 520, 0.26, 0.22, "sine");
      } else {
        // Luminous ascending 64QAM link restoration harmonic triad
        scheduleTonePing(0.0, 523.25, 523.25, 0.22, 0.26, "sine");
        scheduleTonePing(0.065, 659.25, 659.25, 0.22, 0.28, "sine");
        scheduleTonePing(0.13, 783.99, 783.99, 0.22, 0.3, "sine");
        scheduleTonePing(0.2, 1046.5, 1046.5, 0.24, 0.38, "sine");
      }
    },
    triggerSpliceSpark: (): void => {
      if (!isAudible() || !ctx) return;
      scheduleTonePing(0.0, 1980, 1420, 0.18, 0.11, "triangle");
      scheduleTonePing(0.06, 2320, 1880, 0.12, 0.13, "sine");
    },
    dispose: (): void => {
      if (disposed) return;
      disposed = true;
      enabled = false;

      if (shouldAttachListeners) {
        if (typeof document !== "undefined") {
          document.removeEventListener("visibilitychange", handleVisibilityChange);
        }
        if (typeof window !== "undefined") {
          window.removeEventListener("tvt:pause-bg-webgl", handleModalPause);
        }
      }

      try {
        hydroSource?.stop();
        hydroLfo?.stop();
        thrusterMainOsc?.stop();
        thrusterSubOsc?.stop();
      } catch {
        // Ignore nodes already stopped
      }

      try {
        hydroSource?.disconnect();
        hydroLfo?.disconnect();
        hydroLfoGain?.disconnect();
        hydroFilter?.disconnect();
        hydroGain?.disconnect();
        thrusterMainOsc?.disconnect();
        thrusterSubOsc?.disconnect();
        thrusterFilter?.disconnect();
        thrusterGain?.disconnect();
        masterGain?.disconnect();
      } catch {
        // Ignore disconnect errors
      }

      if (ctx && typeof ctx.close === "function") {
        void ctx.close().catch(() => undefined);
      }

      ctx = null;
      masterGain = null;
      hydroGain = null;
      hydroFilter = null;
      hydroSource = null;
      hydroLfo = null;
      hydroLfoGain = null;
      thrusterGain = null;
      thrusterFilter = null;
      thrusterMainOsc = null;
      thrusterSubOsc = null;
    },
  };
}
