import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  HoverCalloutManager,
  ObsidianLabPMREM,
  StudioStageRuntime,
  dampValue,
  dampVector3,
  type ProjectedCalloutPin,
} from "../graphics";
import {
  buildMeridianSubseaScene,
  type BuiltSubseaScene,
  type PickableHitMetadata,
  type SubseaStageSyncState,
} from "../graphics/subseaSceneBuilder";
import type { PelagicLightingPreset } from "../graphics/subseaShaders";
import {
  SUBSEA_ACTIVITY_PHASES,
  createEmptyChoreographyPose,
  createInitialSubseaDirectorState,
  evaluateSubseaChoreography,
  getSubseaPhaseMeta,
  selectSubseaPhase,
  stepSubseaDirector,
  toggleSubseaAutoCycle,
  type SubseaActivityPhaseId,
  type SubseaDirectorState,
} from "../engine/subseaActivityDirector";
import {
  createSubseaAudioFoleyEngine,
  type SubseaAudioFoleyEngine,
} from "../engines/subseaAudioFoley";
import {
  advanceGuidedTourStop,
  createEmptyTourCameraTarget,
  createInitialGuidedTourState,
  evaluateGuidedTourCamera,
  getGuidedTourStop,
  stepGuidedTour,
  stopGuidedTour,
  toggleGuidedTour,
  type SubseaGuidedTourState,
} from "../engines/subseaGuidedTour";
import type {
  CameraPreset,
  FaultRerouteResponse,
  LinkBudgetResponse,
  Locale,
} from "../engine/types";
import type { TranslationBundle } from "../i18n/translations";

export interface SubseaMissionStage3DProps {
  selectedCableId: string;
  selectedBudget: LinkBudgetResponse;
  faultActive: boolean;
  faultReroute: FaultRerouteResponse;
  additionalCutCableIds: readonly string[];
  cameraPreset: CameraPreset;
  lightingPreset: PelagicLightingPreset;
  repairProgress: number;
  sonarEnabled: boolean;
  pfeOverlayEnabled: boolean;
  dwdmPulsesEnabled: boolean;
  autoOrbit: boolean;
  cameraResetToken: number;
  interactionMode: "inspect" | "inject-cut";
  docsOpen?: boolean;
  locale?: Locale;
  onPickCable: (cableId: string) => void;
  onPickAssetInfo?: (meta: PickableHitMetadata) => void;
  onCameraPresetChange?: (preset: CameraPreset) => void;
  t: TranslationBundle;
}

function findPickMetadata(obj: THREE.Object3D | null): PickableHitMetadata | null {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (curr.userData?.pickMeta) {
      return curr.userData.pickMeta as PickableHitMetadata;
    }
    curr = curr.parent;
  }
  return null;
}

export default function SubseaMissionStage3D({
  selectedCableId,
  selectedBudget,
  faultActive,
  faultReroute,
  additionalCutCableIds,
  cameraPreset,
  lightingPreset,
  repairProgress,
  sonarEnabled,
  pfeOverlayEnabled,
  dwdmPulsesEnabled,
  autoOrbit,
  cameraResetToken,
  interactionMode,
  docsOpen = false,
  locale = "en",
  onPickCable,
  onPickAssetInfo,
  onCameraPresetChange,
  t,
}: SubseaMissionStage3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglReady, setWebglReady] = useState(true);
  const [hoveredMeta, setHoveredMeta] = useState<PickableHitMetadata | null>(null);
  const [calloutPins, setCalloutPins] = useState<ProjectedCalloutPin[]>([]);
  const [activePhase, setActivePhase] = useState<SubseaActivityPhaseId>("ROV_DIVE");
  const [autoCycle, setAutoCycle] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [soundSupported, setSoundSupported] = useState<boolean>(true);
  const [tourActive, setTourActive] = useState<boolean>(false);
  const [tourStopIndex, setTourStopIndex] = useState<number>(0);

  const directorRef = useRef<SubseaDirectorState>(createInitialSubseaDirectorState("ROV_DIVE", true));
  const poseRef = useRef(createEmptyChoreographyPose());
  const foleyRef = useRef<SubseaAudioFoleyEngine | null>(null);
  const tourRef = useRef<SubseaGuidedTourState>(createInitialGuidedTourState(false));
  const tourTargetRef = useRef(createEmptyTourCameraTarget());
  const tourSyncedPresetRef = useRef<CameraPreset | null>(null);
  const lastResetTokenRef = useRef<number>(cameraResetToken);
  const prevFaultRef = useRef({
    active: faultActive,
    cableId: faultReroute.otdr.faultCableId,
    distKm: faultReroute.otdr.faultDistanceKm,
  });

  const latestStateRef = useRef<SubseaStageSyncState>({
    selectedCableId,
    selectedBudget,
    faultActive,
    faultReroute,
    additionalCutCableIds,
    cameraPreset,
    lightingPreset,
    repairProgress,
    sonarEnabled,
    pfeOverlayEnabled,
    dwdmPulsesEnabled,
    autoOrbit,
    activityPhase: "ROV_DIVE",
  });

  const interactionModeRef = useRef(interactionMode);
  const onPickCableRef = useRef(onPickCable);
  const onPickAssetInfoRef = useRef(onPickAssetInfo);
  const onCameraPresetChangeRef = useRef(onCameraPresetChange);
  const hoveredIdRef = useRef<string | null>(null);

  const builtSceneRef = useRef<BuiltSubseaScene | null>(null);
  const runtimeRef = useRef<StudioStageRuntime | null>(null);

  const triggerPhaseFoleyCue = useCallback((phaseId: SubseaActivityPhaseId) => {
    const foley = foleyRef.current;
    if (!foley || !foley.isEnabled()) return;
    if (phaseId === "OTDR_PING") {
      foley.triggerOtdrPing("sweep");
    } else if (phaseId === "LINK_LIVE") {
      foley.triggerOtdrPing("restored");
    } else if (phaseId === "CABLE_SPLICE") {
      foley.triggerSpliceSpark();
    }
  }, []);

  const syncTourStopToScene = useCallback(
    (stopIndex: number) => {
      const stop = getGuidedTourStop(stopIndex);
      tourSyncedPresetRef.current = stop.cameraPreset;
      onCameraPresetChangeRef.current?.(stop.cameraPreset);

      const nextDir = selectSubseaPhase(directorRef.current, stop.recommendedPhase);
      directorRef.current = nextDir;
      setActivePhase(nextDir.activePhase);
      setAutoCycle(false);

      const nextState: SubseaStageSyncState = {
        ...latestStateRef.current,
        cameraPreset: stop.cameraPreset,
        activityPhase: nextDir.activePhase,
      };
      latestStateRef.current = nextState;

      const built = builtSceneRef.current;
      const runtime = runtimeRef.current;
      if (built && runtime) {
        built.applyState(nextState);
        runtime.invalidateShadows();
      }
      triggerPhaseFoleyCue(stop.recommendedPhase);
    },
    [triggerPhaseFoleyCue],
  );

  const handleSelectMissionPhase = useCallback(
    (phaseId: SubseaActivityPhaseId) => {
      const nextDir = selectSubseaPhase(directorRef.current, phaseId);
      directorRef.current = nextDir;
      setActivePhase(nextDir.activePhase);
      setAutoCycle(nextDir.autoCycle);

      const nextState: SubseaStageSyncState = {
        ...latestStateRef.current,
        activityPhase: nextDir.activePhase,
      };
      latestStateRef.current = nextState;

      const built = builtSceneRef.current;
      const runtime = runtimeRef.current;
      if (built && runtime) {
        built.applyState(nextState);
        runtime.invalidateShadows();
        runtime.renderSingleFrame(0.016);
      }
      triggerPhaseFoleyCue(phaseId);
    },
    [triggerPhaseFoleyCue],
  );

  const handleToggleAutoCycle = useCallback(() => {
    const nextDir = toggleSubseaAutoCycle(directorRef.current);
    directorRef.current = nextDir;
    setAutoCycle(nextDir.autoCycle);
  }, []);

  const handleToggleSound = useCallback(() => {
    const foley = foleyRef.current;
    if (!foley) return;
    const next = foley.toggle();
    setSoundEnabled(next);
  }, []);

  const handleToggleTour = useCallback(() => {
    const next = toggleGuidedTour(tourRef.current);
    tourRef.current = next;
    setTourActive(next.active);
    setTourStopIndex(next.stopIndex);
    if (next.active) {
      syncTourStopToScene(next.stopIndex);
    } else {
      tourSyncedPresetRef.current = null;
    }
  }, [syncTourStopToScene]);

  const handleNextTourStop = useCallback(() => {
    const next = advanceGuidedTourStop(tourRef.current);
    tourRef.current = next;
    setTourActive(true);
    setTourStopIndex(next.stopIndex);
    syncTourStopToScene(next.stopIndex);
  }, [syncTourStopToScene]);

  // Spherical orbit rig state (zero-allocation damped camera controller)
  const orbitStateRef = useRef({
    yaw: 0.72,
    pitch: 0.44,
    radius: 28.0,
    targetYaw: 0.72,
    targetPitch: 0.44,
    targetRadius: 28.0,
    lookAt: new THREE.Vector3(0.2, 0.2, 0.4),
    targetLookAt: new THREE.Vector3(0.2, 0.2, 0.4),
    dragging: false,
    movedPx: 0,
    lastX: 0,
    lastY: 0,
  });

  // Keep latest callbacks synced without re-mounting WebGL context
  useEffect(() => {
    interactionModeRef.current = interactionMode;
    onPickCableRef.current = onPickCable;
    onPickAssetInfoRef.current = onPickAssetInfo;
    onCameraPresetChangeRef.current = onCameraPresetChange;
  }, [interactionMode, onPickCable, onPickAssetInfo, onCameraPresetChange]);

  // Opt-in procedural Web Audio Foley lifecycle (muted by default, auto-silenced on Docs/hidden/unmount)
  useEffect(() => {
    const engine = createSubseaAudioFoleyEngine();
    foleyRef.current = engine;
    setSoundSupported(engine.isSupported());
    return () => {
      engine.dispose();
      foleyRef.current = null;
    };
  }, []);

  useEffect(() => {
    foleyRef.current?.setPaused(docsOpen);
  }, [docsOpen]);

  // Trigger crisp OTDR laser pulse pings on fault localization, distance sweep, & link restoration
  useEffect(() => {
    const prev = prevFaultRef.current;
    const curCable = faultReroute.otdr.faultCableId;
    const curDist = faultReroute.otdr.faultDistanceKm;
    const foley = foleyRef.current;

    if (foley && foley.isEnabled()) {
      if (!prev.active && faultActive) {
        foley.triggerOtdrPing("fault");
      } else if (prev.active && !faultActive) {
        foley.triggerOtdrPing("restored");
      } else if (faultActive && prev.cableId !== curCable) {
        foley.triggerOtdrPing("fault");
      } else if (faultActive && Math.abs(prev.distKm - curDist) >= 1) {
        foley.triggerOtdrPing("sweep");
      }
    }

    prevFaultRef.current = { active: faultActive, cableId: curCable, distKm: curDist };
  }, [faultActive, faultReroute.otdr.faultCableId, faultReroute.otdr.faultDistanceKm]);

  // Apply reactive prop changes into the live mounted 3D scene (dirty-checked outside rAF)
  useEffect(() => {
    const prevState = latestStateRef.current;
    const shadowDirty =
      prevState.cameraPreset !== cameraPreset ||
      prevState.lightingPreset !== lightingPreset ||
      prevState.repairProgress !== repairProgress ||
      prevState.faultActive !== faultActive;

    const nextState: SubseaStageSyncState = {
      selectedCableId,
      selectedBudget,
      faultActive,
      faultReroute,
      additionalCutCableIds,
      cameraPreset,
      lightingPreset,
      repairProgress,
      sonarEnabled,
      pfeOverlayEnabled,
      dwdmPulsesEnabled,
      autoOrbit,
      activityPhase: directorRef.current.activePhase,
    };
    latestStateRef.current = nextState;

    const built = builtSceneRef.current;
    const runtime = runtimeRef.current;
    if (built && runtime) {
      built.applyState(nextState);
      if (shadowDirty) {
        runtime.invalidateShadows();
      }
    }
  }, [
    selectedCableId,
    selectedBudget,
    faultActive,
    faultReroute,
    additionalCutCableIds,
    cameraPreset,
    lightingPreset,
    repairProgress,
    sonarEnabled,
    pfeOverlayEnabled,
    dwdmPulsesEnabled,
    autoOrbit,
  ]);

  // Smoothly animate camera & clear stale hover pins when cameraPreset or resetToken changes
  useEffect(() => {
    hoveredIdRef.current = null;
    setHoveredMeta(null);
    setCalloutPins([]);

    const manualReset = cameraResetToken !== lastResetTokenRef.current;
    lastResetTokenRef.current = cameraResetToken;

    if (tourRef.current.active && !manualReset && tourSyncedPresetRef.current === cameraPreset) {
      return;
    }

    if (tourRef.current.active) {
      tourRef.current = stopGuidedTour(tourRef.current);
      tourSyncedPresetRef.current = null;
      setTourActive(false);
    }

    const built = builtSceneRef.current;
    if (!built) return;
    const desiredLook = new THREE.Vector3();
    const desiredCam = new THREE.Vector3();
    built.getOrbitTarget(cameraPreset, desiredLook);
    built.getCameraTargetPos(cameraPreset, desiredCam);

    const delta = desiredCam.clone().sub(desiredLook);
    const radius = delta.length();
    const pitch = Math.asin(Math.max(-0.92, Math.min(0.92, delta.y / Math.max(radius, 0.01))));
    const yaw = Math.atan2(delta.x, delta.z);

    const orb = orbitStateRef.current;
    orb.targetLookAt.copy(desiredLook);
    orb.targetRadius = radius;
    orb.targetPitch = pitch;
    orb.targetYaw = yaw;
  }, [cameraPreset, cameraResetToken]);

  // Mount persistent WebGL2 Three.js stage ONCE (zero unmount on workbench drawer switches!)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const width = Math.max(300, container.clientWidth || 1000);
    const height = Math.max(300, container.clientHeight || 680);
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 220);

    let runtime: StudioStageRuntime;
    try {
      runtime = new StudioStageRuntime({
        container,
        scene,
        camera,
        hasRaycast: true,
        enablePostBloomOnHighGpu: false,
        swiftshaderMinFrameIntervalMs: 95,
        swiftshaderMaxDpr: 0.8,
      });
    } catch {
      setWebglReady(false);
      return;
    }

    runtimeRef.current = runtime;

    // Baked procedural ObsidianLabPMREM IBL (scene.environment != null, 0ms runtime rebuilds)
    const pmremRig = new ObsidianLabPMREM(runtime.renderer);
    pmremRig.applyToScene(scene, 1.08);
    runtime.registry.track(pmremRig);

    const built = buildMeridianSubseaScene(
      scene,
      runtime.registry,
      runtime.tierProfile.shadowMapSize,
      latestStateRef.current,
    );
    builtSceneRef.current = built;

    // Initialize camera cleanly to default Cam #1 (Red Sea / Bab el-Mandeb Cutaway)
    const initLook = new THREE.Vector3();
    const initPos = new THREE.Vector3();
    built.getOrbitTarget(latestStateRef.current.cameraPreset, initLook);
    built.getCameraTargetPos(latestStateRef.current.cameraPreset, initPos);
    const initDelta = initPos.clone().sub(initLook);
    const initR = initDelta.length();
    const initPitch = Math.asin(Math.max(-0.92, Math.min(0.92, initDelta.y / Math.max(initR, 0.01))));
    const initYaw = Math.atan2(initDelta.x, initDelta.z);

    const orb = orbitStateRef.current;
    orb.lookAt.copy(initLook);
    orb.targetLookAt.copy(initLook);
    orb.radius = orb.targetRadius = initR;
    orb.pitch = orb.targetPitch = initPitch;
    orb.yaw = orb.targetYaw = initYaw;
    camera.position.copy(initPos);
    camera.lookAt(initLook);

    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const calloutManager = new HoverCalloutManager();
    let lastPinUpdateMs = 0;

    // Pointer interaction: orbit drag, wheel zoom, raycast hover & click picking
    const canvas = runtime.renderer.domElement;
    const ndcPointer = new THREE.Vector2();

    const updateNdc = (clientX: number, clientY: number): boolean => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      ndcPointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndcPointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      return true;
    };

    const runRaycast = (): PickableHitMetadata | null => {
      const activeGroup =
        latestStateRef.current.cameraPreset === "GLOBAL"
          ? built.orbitalGroup
          : built.cutawayGroup;
      const activeTargets = built.pickTargets.filter((t) => {
        let cur: THREE.Object3D | null = t;
        while (cur) {
          if (cur === activeGroup) return true;
          cur = cur.parent;
        }
        return false;
      });
      runtime.scratch.raycaster.setFromCamera(ndcPointer, camera);
      const hits = runtime.scratch.raycaster.intersectObjects(activeTargets, true);
      if (hits.length === 0) return null;
      return findPickMetadata(hits[0].object);
    };

    const onPointerDown = (ev: PointerEvent) => {
      orb.dragging = true;
      orb.movedPx = 0;
      orb.lastX = ev.clientX;
      orb.lastY = ev.clientY;
      try {
        canvas.setPointerCapture(ev.pointerId);
      } catch {
        // Ignore capture failure in synthetic pointer tests
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (orb.dragging) {
        const dx = ev.clientX - orb.lastX;
        const dy = ev.clientY - orb.lastY;
        orb.lastX = ev.clientX;
        orb.lastY = ev.clientY;
        orb.movedPx += Math.hypot(dx, dy);
        if (orb.movedPx > 6 && tourRef.current.active) {
          tourRef.current = stopGuidedTour(tourRef.current);
          tourSyncedPresetRef.current = null;
          setTourActive(false);
        }
        orb.targetYaw -= dx * 0.0068;
        orb.targetPitch = Math.max(0.08, Math.min(1.28, orb.targetPitch + dy * 0.0056));
        return;
      }

      if (!updateNdc(ev.clientX, ev.clientY)) return;
      const meta = runRaycast();
      const nextId = meta?.pickId ?? null;
      if (nextId !== hoveredIdRef.current) {
        hoveredIdRef.current = nextId;
        setHoveredMeta(meta);
        canvas.style.cursor = meta ? "pointer" : "grab";
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      const wasClick = orb.dragging && orb.movedPx < 8;
      orb.dragging = false;
      try {
        canvas.releasePointerCapture(ev.pointerId);
      } catch {
        // Ignore release error
      }
      if (!wasClick) return;

      if (!updateNdc(ev.clientX, ev.clientY)) return;
      const meta = runRaycast();
      if (meta) {
        onPickAssetInfoRef.current?.(meta);
        if (meta.pickType === "cable") {
          onPickCableRef.current(meta.pickId);
        } else if (meta.pickType === "auv") {
          onPickCableRef.current("CABLE-IO-TRUNK");
        } else if (meta.pickType === "repeater" || meta.pickType === "rov" || meta.pickType === "ship") {
          onPickCableRef.current("CABLE-REDSEA-BAB");
        }
      }
    };

    const onWheel = (ev: WheelEvent) => {
      if (!(ev.ctrlKey || ev.metaKey || ev.altKey)) return;
      ev.preventDefault();
      const minR = latestStateRef.current.cameraPreset === "GLOBAL" ? 10.5 : 8.5;
      const maxR = latestStateRef.current.cameraPreset === "GLOBAL" ? 32.0 : 44.0;
      orb.targetRadius = Math.max(minR, Math.min(maxR, orb.targetRadius + ev.deltaY * 0.016));
    };

    canvas.style.cursor = "grab";
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    // Pre-allocated zero-allocation scratch for Guided Tour & Web Audio foley telemetry
    const faultAnchorVec = new THREE.Vector3();
    const faultAnchorTuple: [number, number, number] = [0, 0, 0];
    let lastFoleyUpdateMs = 0;

    // Start unified Wave 11 StudioStageRuntime loop (clamped dt <= 0.05s, zero-alloc scratch pool)
    runtime.start((rawDt, elapsedSec, scratch) => {
      const state = latestStateRef.current;
      const dt = reducedMotion ? rawDt * 0.25 : rawDt;

      // Wave 19D: 4-Stop Guided Cinematic Camera Tour (zero-allocation smoothstep glide)
      if (tourRef.current.active && !orb.dragging) {
        const prevStopIdx = tourRef.current.stopIndex;
        const nextTour = stepGuidedTour(tourRef.current, dt);
        tourRef.current = nextTour;

        if (nextTour.stopIndex !== prevStopIdx) {
          setTourStopIndex(nextTour.stopIndex);
          syncTourStopToScene(nextTour.stopIndex);
        }

        built.getFaultWorldPosition(faultAnchorVec);
        faultAnchorTuple[0] = faultAnchorVec.x;
        faultAnchorTuple[1] = faultAnchorVec.y;
        faultAnchorTuple[2] = faultAnchorVec.z;

        const target = evaluateGuidedTourCamera(nextTour, faultAnchorTuple, tourTargetRef.current);
        orb.targetLookAt.set(target.lookAtX, target.lookAtY, target.lookAtZ);
        orb.targetYaw = target.yaw;
        orb.targetPitch = target.pitch;
        orb.targetRadius = target.radius;
      } else if (state.autoOrbit && !orb.dragging && !reducedMotion && state.cameraPreset === "CUTAWAY") {
        // Gentle auto-orbit in cutaway/global when enabled and user is not dragging
        orb.targetYaw += dt * 0.052;
      }

      // Frame-rate independent exponential camera damping (1 - exp(-k * dt))
      const dampRate = tourRef.current.active ? 4.2 : 6.2;
      const lookDampRate = tourRef.current.active ? 4.0 : 5.8;
      orb.yaw = dampValue(orb.yaw, orb.targetYaw, dampRate, dt);
      orb.pitch = dampValue(orb.pitch, orb.targetPitch, dampRate, dt);
      orb.radius = dampValue(orb.radius, orb.targetRadius, dampRate, dt);
      dampVector3(orb.lookAt, orb.targetLookAt, lookDampRate, dt);

      const cosP = Math.cos(orb.pitch);
      camera.position.set(
        orb.lookAt.x + orb.radius * cosP * Math.sin(orb.yaw),
        orb.lookAt.y + orb.radius * Math.sin(orb.pitch),
        orb.lookAt.z + orb.radius * cosP * Math.cos(orb.yaw),
      );
      camera.lookAt(orb.lookAt);

      // Step Living World Activity Director (clamped dt <= 0.05s) & evaluate choreography pose
      const prevPhase = directorRef.current.activePhase;
      const nextDir = stepSubseaDirector(directorRef.current, dt);
      directorRef.current = nextDir;
      if (nextDir.activePhase !== prevPhase) {
        const synced: SubseaStageSyncState = {
          ...latestStateRef.current,
          activityPhase: nextDir.activePhase,
        };
        latestStateRef.current = synced;
        built.applyState(synced);
        setActivePhase(nextDir.activePhase);
        triggerPhaseFoleyCue(nextDir.activePhase);
      }

      const pose = evaluateSubseaChoreography(nextDir, elapsedSec, poseRef.current);
      built.updateFrame(dt, elapsedSec, latestStateRef.current, scratch, pose);

      const now = performance.now();
      const foley = foleyRef.current;
      if (foley && foley.isEnabled() && now - lastFoleyUpdateMs > 100) {
        lastFoleyUpdateMs = now;
        foley.updateTelemetry({
          phase: pose.phase,
          cameraPreset: latestStateRef.current.cameraPreset,
          rovDepthFraction: pose.rovDepthFraction,
          thrusterRpm: pose.thrusterRpmRadPerSec,
          faultActive: latestStateRef.current.faultActive,
        });
      }

      // Update hover-only callout pin projection at <= 15Hz (only when hovering -> zero label soup!)
      if (hoveredIdRef.current && now - lastPinUpdateMs > 66 && state.cameraPreset !== "GLOBAL") {
        lastPinUpdateMs = now;
        const rect = container.getBoundingClientRect();
        const pins = calloutManager.projectVisiblePins(
          built.calloutAnchors,
          { hoveredId: hoveredIdRef.current, selectedId: null },
          camera,
          rect.width || 1000,
          rect.height || 680,
        );
        setCalloutPins(pins);
      } else if (!hoveredIdRef.current && lastPinUpdateMs > 0) {
        lastPinUpdateMs = 0;
        setCalloutPins([]);
      }
    });

    // Guarantee immediate first telemetry frame
    runtime.renderSingleFrame(0.016);

    return () => {
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      builtSceneRef.current = null;
      runtimeRef.current = null;
      runtime.dispose();
    };
  }, []);

  if (!webglReady) {
    return (
      <div className="stage-fallback">
        <h3>{t.globe.fallbackTitle}</h3>
        <p>{t.globe.fallbackNote}</p>
      </div>
    );
  }

  const activePhaseMeta = getSubseaPhaseMeta(activePhase);
  const activeTourStop = getGuidedTourStop(tourStopIndex);

  return (
    <div className="stage-viewport-wrap" ref={containerRef} data-testid="subsea-3d-stage">
      {/* Compact top-left live scene badge + Sound & Guided Tour toolbar (zero backdrop-filter, >= 7:1 contrast) */}
      <div className="stage-hud-topleft" aria-live="polite">
        <span className="hud-mode-pill">
          {cameraPreset === "CUTAWAY" && t.stage.camCutawayBadge}
          {cameraPreset === "GLOBAL" && t.stage.camGlobalBadge}
          {cameraPreset === "ROV_MACRO" && t.stage.camRovBadge}
          {cameraPreset === "SHIP_DECK" && t.stage.camShipBadge}
        </span>
        <span className={`hud-interaction-pill ${interactionMode === "inject-cut" ? "armed" : ""}`}>
          {interactionMode === "inject-cut" ? t.stage.modeInjectArmed : t.stage.modeInspect}
        </span>

        <div className="stage-toolbar-pills" role="group" aria-label="Stage audio and guided tour">
          <button
            type="button"
            data-testid="stage-sound-toggle"
            className={`stage-tool-pill${soundEnabled ? " active sound-on" : ""}`}
            aria-pressed={soundEnabled}
            disabled={!soundSupported}
            onClick={handleToggleSound}
          >
            <i className="stage-tool-dot" />
            <span>
              {!soundSupported
                ? t.stage.soundUnavailable
                : soundEnabled
                  ? t.stage.soundOn
                  : t.stage.soundOff}
            </span>
          </button>

          <button
            type="button"
            data-testid="stage-tour-toggle"
            className={`stage-tool-pill${tourActive ? " active tour-on" : ""}`}
            aria-pressed={tourActive}
            onClick={handleToggleTour}
          >
            <i className="stage-tool-dot" />
            <span>{tourActive ? t.stage.tourStop : t.stage.tourStart}</span>
          </button>

          {tourActive && (
            <button
              type="button"
              data-testid="stage-tour-stop-pill"
              className="stage-tour-stop-pill"
              aria-label={t.stage.tourNextAria}
              onClick={handleNextTourStop}
            >
              <span className="tour-stop-code mono">{activeTourStop.code}</span>
              <span className="tour-stop-label">
                {locale === "vi" ? activeTourStop.labelVi : activeTourStop.labelEn}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Compact bottom-left optical legend */}
      <div className="stage-hud-legend">
        <span className="hud-legend-chip">
          <i className="dot-copper" />
          {t.globe.legendActive}
        </span>
        <span className="hud-legend-chip">
          <i className="dot-fault" />
          {t.globe.legendFault}
        </span>
        <span className="hud-legend-chip">
          <i className="dot-bypass" />
          {t.globe.legendBypass}
        </span>
        <span className="hud-legend-chip">
          <i className="dot-rov" />
          {t.stage.legendRovShip}
        </span>
      </div>

      {/* Wave 18 Interactive Subsea ROV Mission Bar (4 choreography phases + Auto-Cycle toggle) */}
      {cameraPreset !== "GLOBAL" && (
        <div
          className="subsea-mission-bar"
          role="region"
          aria-label={t.stage.missionBarTitle}
          data-testid="subsea-mission-bar"
        >
          <div className="mission-bar-meta">
            <span
              className="mission-live-dot"
              style={{ backgroundColor: activePhaseMeta.accentHex }}
            />
            <span className="mission-telemetry mono">
              {locale === "vi" ? activePhaseMeta.telemetryVi : activePhaseMeta.telemetryEn}
            </span>
          </div>

          <div className="mission-phase-group" role="group" aria-label={t.stage.missionBarTitle}>
            {SUBSEA_ACTIVITY_PHASES.map((phase) => {
              const isActive = phase.id === activePhase;
              return (
                <button
                  key={phase.id}
                  type="button"
                  data-phase={phase.id}
                  className={`mission-phase-btn${isActive ? " active" : ""}`}
                  aria-pressed={isActive}
                  onClick={() => handleSelectMissionPhase(phase.id)}
                >
                  <span className="mission-step-code mono">{phase.code}</span>
                  <span>{locale === "vi" ? phase.labelVi : phase.labelEn}</span>
                </button>
              );
            })}

            <button
              type="button"
              data-testid="mission-auto-toggle"
              className={`mission-auto-btn${autoCycle ? " active" : ""}`}
              aria-pressed={autoCycle}
              onClick={handleToggleAutoCycle}
            >
              <i className="mission-auto-dot" />
              <span>{autoCycle ? t.stage.autoCycleOn : t.stage.autoCycleOff}</span>
            </button>
          </div>
        </div>
      )}

      {/* Hover-Only Precision Callout Pin (Zero label soup!) */}
      {hoveredMeta && (
        <div className="stage-hover-readout" role="status">
          <span className="hover-readout-title">{hoveredMeta.label}</span>
          <span className="hover-readout-sub">{hoveredMeta.subtitle}</span>
        </div>
      )}

      {calloutPins.map((pin) => (
        <div
          key={pin.id}
          className="stage-callout-pin"
          style={{
            transform: `translate(${Math.round(pin.cardX)}px, ${Math.round(pin.cardY)}px)`,
          }}
        >
          <div className="callout-pin-title">{pin.title}</div>
          {pin.subtitle && <div className="callout-pin-sub">{pin.subtitle}</div>}
        </div>
      ))}
    </div>
  );
}
