import * as THREE from 'three';
import { LANDING_HUBS, SUBSEA_CABLES } from '../engine/catalog';
import type { CameraPreset, FaultRerouteResponse, LinkBudgetResponse, SubseaCable } from '../engine/types';
import {
  createEmptyChoreographyPose,
  type SubseaActivityPhaseId,
  type SubseaChoreographyPose,
} from '../engine/subseaActivityDirector';
import { buildLivingSubseaActors } from './livingSubseaActors';
import {
  createVolumetricFieldMaterial,
  updateVolumetricFieldUniforms,
} from './glslShaderLibrary';
import {
  createArchitecturalConcretePbr,
  createBrushedMetalPbr,
  type DisposableRegistry,
} from './proceduralPbrFoundry';
import {
  BATHY_BASE_Y,
  BATHY_SLAB_DEPTH,
  BATHY_SLAB_WIDTH,
  PELAGIC_PALETTES,
  WATER_SURFACE_Y,
  bakeBathymetryDataTexture,
  bakeProceduralEarthDataTexture,
  createBathymetrySonarMaterial,
  createPelagicWaterCapMaterial,
  createPelagicWaterColumnMaterial,
  createPlanetaryEarthMaterial,
  createPlanetaryLimbMaterial,
  sampleBathymetryWorldY,
  type PelagicLightingPreset,
} from './subseaShaders';
import type { CalloutAnchor } from './spatialToolsOverlay';
import type { StageScratchPool } from './studioStageRuntime';

export interface SubseaStageSyncState {
  readonly selectedCableId: string;
  readonly selectedBudget: LinkBudgetResponse;
  readonly faultActive: boolean;
  readonly faultReroute: FaultRerouteResponse;
  readonly additionalCutCableIds: readonly string[];
  readonly cameraPreset: CameraPreset;
  readonly lightingPreset: PelagicLightingPreset;
  readonly repairProgress: number; // 0..100% ship approach + ROV descent
  readonly sonarEnabled: boolean;
  readonly pfeOverlayEnabled: boolean;
  readonly dwdmPulsesEnabled: boolean;
  readonly autoOrbit: boolean;
  readonly activityPhase?: SubseaActivityPhaseId;
}

export interface PickableHitMetadata {
  readonly pickType: 'cable' | 'repeater' | 'hub' | 'ship' | 'rov' | 'auv';
  readonly pickId: string;
  readonly label: string;
  readonly subtitle: string;
  readonly worldPos: readonly [number, number, number];
}

export interface BuiltSubseaScene {
  readonly cutawayGroup: THREE.Group;
  readonly orbitalGroup: THREE.Group;
  readonly pickTargets: THREE.Object3D[];
  readonly calloutAnchors: CalloutAnchor[];
  readonly sunLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly applyState: (state: SubseaStageSyncState) => void;
  readonly updateFrame: (
    dt: number,
    elapsedSec: number,
    state: SubseaStageSyncState,
    scratch: StageScratchPool,
    pose?: SubseaChoreographyPose,
  ) => void;
  readonly getOrbitTarget: (preset: CameraPreset, out: THREE.Vector3) => void;
  readonly getCameraTargetPos: (preset: CameraPreset, out: THREE.Vector3) => void;
  readonly getFaultWorldPosition: (out: THREE.Vector3) => void;
}

// ---------------------------------------------------------------------------
// Geographic Projection Helpers for Orbital Cam #2
// ---------------------------------------------------------------------------

const GLOBE_RADIUS = 6.2;

function latLonToVec3(latDeg: number, lonDeg: number, radius: number, out = new THREE.Vector3()): THREE.Vector3 {
  const phi = ((90 - latDeg) * Math.PI) / 180;
  const theta = ((lonDeg + 180) * Math.PI) / 180;
  const sinPhi = Math.sin(phi);
  out.set(-radius * sinPhi * Math.cos(theta), radius * Math.cos(phi), radius * sinPhi * Math.sin(theta));
  return out;
}

function buildGreatCirclePoints(cable: SubseaCable, baseRadius: number, lift: number): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  const wps = cable.waypoints;
  for (let i = 0; i < wps.length - 1; i++) {
    const a = latLonToVec3(wps[i].lat, wps[i].lon, 1.0);
    const b = latLonToVec3(wps[i + 1].lat, wps[i + 1].lon, 1.0);
    const segSteps = 8;
    for (let s = 0; s < segSteps; s++) {
      const t = s / segSteps;
      const v = a.clone().lerp(b, t).normalize();
      const globalT = (i + t) / (wps.length - 1);
      const arch = Math.sin(Math.PI * globalT) * lift;
      pts.push(v.multiplyScalar(baseRadius + 0.09 + arch));
    }
  }
  const last = wps[wps.length - 1];
  pts.push(latLonToVec3(last.lat, last.lon, baseRadius + 0.09));
  return pts;
}

// ---------------------------------------------------------------------------
// Bathymetry Basin Cutaway Geometry Helpers
// ---------------------------------------------------------------------------

function buildSeabedTerrainGeometry(): THREE.BufferGeometry {
  // 96x96 grid (<= 112x112 #245 cap = 18,432 tris) keeping total scene strictly in 30k-44k tris (~41k)
  const segs = 96;
  const geo = new THREE.PlaneGeometry(BATHY_SLAB_WIDTH, BATHY_SLAB_DEPTH, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, sampleBathymetryWorldY(x, z));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds solid geological cutaway skirt walls descending from the displaced
 * bathymetry rim down to BATHY_BASE_Y so the ocean basin reads as a heavy
 * solid museum-grade crustal block (ZERO hollow paper cutouts!).
 */
function buildCrustalSkirtGeometry(): THREE.BufferGeometry {
  const segs = 96;
  const halfW = BATHY_SLAB_WIDTH * 0.5;
  const halfD = BATHY_SLAB_DEPTH * 0.5;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const addWall = (
    samplePoint: (t: number) => readonly [number, number],
    flipWinding: boolean,
  ): void => {
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const [x, z] = samplePoint(t);
      const topY = sampleBathymetryWorldY(x, z);
      positions.push(x, topY, z);
      uvs.push(t * 2.5, (topY - BATHY_BASE_Y) / 7.5);
      positions.push(x, BATHY_BASE_Y, z);
      uvs.push(t * 2.5, 0);
    }
    for (let i = 0; i < segs; i++) {
      const a = vertOffset + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (!flipWinding) {
        indices.push(a, b, c, c, b, d);
      } else {
        indices.push(a, c, b, c, d, b);
      }
    }
    vertOffset += (segs + 1) * 2;
  };

  // Front (+Z), Back (-Z), Right (+X), Left (-X)
  addWall((t) => [-halfW + t * BATHY_SLAB_WIDTH, halfD], false);
  addWall((t) => [halfW - t * BATHY_SLAB_WIDTH, -halfD], false);
  addWall((t) => [halfW, halfD - t * BATHY_SLAB_DEPTH], false);
  addWall((t) => [-halfW, -halfD + t * BATHY_SLAB_DEPTH], false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds 4 translucent pelagic water-column glass walls rising from the seabed
 * perimeter rim up to WATER_SURFACE_Y (+4.55).
 */
function buildWaterColumnCurtainGeometry(): THREE.BufferGeometry {
  const segs = 64;
  const halfW = BATHY_SLAB_WIDTH * 0.5;
  const halfD = BATHY_SLAB_DEPTH * 0.5;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const addCurtain = (samplePoint: (t: number) => readonly [number, number]): void => {
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const [x, z] = samplePoint(t);
      const botY = sampleBathymetryWorldY(x, z);
      positions.push(x, WATER_SURFACE_Y, z);
      uvs.push(t, 1);
      positions.push(x, botY, z);
      uvs.push(t, 0);
    }
    for (let i = 0; i < segs; i++) {
      const a = vertOffset + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, c, b, d);
    }
    vertOffset += (segs + 1) * 2;
  };

  addCurtain((t) => [-halfW + t * BATHY_SLAB_WIDTH, halfD]);
  addCurtain((t) => [halfW - t * BATHY_SLAB_WIDTH, -halfD]);
  addCurtain((t) => [halfW, halfD - t * BATHY_SLAB_DEPTH]);
  addCurtain((t) => [-halfW, -halfD + t * BATHY_SLAB_DEPTH]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildDrapedCurve(xzPoints: ReadonlyArray<readonly [number, number]>, heightOffset = 0.16): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < xzPoints.length - 1; i++) {
    const [x0, z0] = xzPoints[i];
    const [x1, z1] = xzPoints[i + 1];
    const steps = 10;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      pts.push(new THREE.Vector3(x, sampleBathymetryWorldY(x, z) + heightOffset, z));
    }
  }
  const [lx, lz] = xzPoints[xzPoints.length - 1];
  pts.push(new THREE.Vector3(lx, sampleBathymetryWorldY(lx, lz) + heightOffset, lz));
  return new THREE.CatmullRomCurve3(pts);
}

// ---------------------------------------------------------------------------
// Sculpted Hero Assets: Titanium EDFA Repeater, CS Rene Descartes, ROV, Anchor
// ---------------------------------------------------------------------------

function createEdfaRepeaterGeometry(): THREE.BufferGeometry {
  // LatheGeometry pressure-rated titanium torpedo housing with tapered bend restrictors
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.02, -0.78),
    new THREE.Vector2(0.09, -0.62),
    new THREE.Vector2(0.18, -0.40),
    new THREE.Vector2(0.21, -0.15),
    new THREE.Vector2(0.245, -0.10), // ribbed heat-dissipation collar
    new THREE.Vector2(0.245, 0.10),
    new THREE.Vector2(0.21, 0.15),
    new THREE.Vector2(0.18, 0.40),
    new THREE.Vector2(0.09, 0.62),
    new THREE.Vector2(0.02, 0.78),
  ];
  const geo = new THREE.LatheGeometry(profile, 12);
  geo.computeVertexNormals();
  return geo;
}

interface CableRepairShipRig {
  readonly group: THREE.Group;
  readonly aFramePivot: THREE.Group;
  readonly sheaveMesh: THREE.Mesh;
  readonly winchDrum: THREE.Group;
  readonly radarScanner: THREE.Mesh;
  readonly deckLampMat: THREE.MeshBasicMaterial;
}

function buildCableRepairShip(
  hullMat: THREE.MeshStandardMaterial,
  orangeStripeMat: THREE.MeshStandardMaterial,
  superMat: THREE.MeshStandardMaterial,
  copperMat: THREE.MeshStandardMaterial,
  titaniumMat: THREE.MeshStandardMaterial,
  glassMat: THREE.MeshStandardMaterial,
  beaconMat: THREE.MeshBasicMaterial,
  registry: DisposableRegistry,
): CableRepairShipRig {
  const ship = new THREE.Group();
  ship.name = 'cs-rene-descartes';

  // 1. Sculpted maritime hull via ExtrudeGeometry (flared bow + stern working cutout)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 2.95); // sharp flared bow apex
  hullShape.bezierCurveTo(0.55, 2.25, 0.86, 1.25, 0.86, 0.2);
  hullShape.lineTo(0.84, -2.55);
  hullShape.lineTo(0.68, -2.85);
  hullShape.lineTo(-0.68, -2.85);
  hullShape.lineTo(-0.84, -2.55);
  hullShape.lineTo(-0.86, 0.2);
  hullShape.bezierCurveTo(-0.86, 1.25, -0.55, 2.25, 0, 2.95);

  const hullGeo = registry.track(
    new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.78,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.08,
      bevelSegments: 2,
    }),
  );
  hullGeo.rotateX(Math.PI / 2);
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.position.y = 0.52;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  ship.add(hullMesh);

  // High-visibility marine-orange upper freeboard coaming
  const freeboardGeo = registry.track(
    new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 1,
    }),
  );
  freeboardGeo.rotateX(Math.PI / 2);
  const freeboard = new THREE.Mesh(freeboardGeo, orangeStripeMat);
  freeboard.position.y = 0.68;
  freeboard.scale.set(0.96, 1, 0.96);
  ship.add(freeboard);

  // 2. Stepped Forward Superstructure & Navigation Bridge
  const deck1Geo = registry.track(new THREE.BoxGeometry(1.36, 0.42, 1.52));
  const deck1 = new THREE.Mesh(deck1Geo, superMat);
  deck1.position.set(0, 0.84, 0.85);
  deck1.castShadow = true;
  ship.add(deck1);

  const deck2Geo = registry.track(new THREE.BoxGeometry(1.18, 0.36, 1.05));
  const deck2 = new THREE.Mesh(deck2Geo, superMat);
  deck2.position.set(0, 1.22, 0.95);
  deck2.castShadow = true;
  ship.add(deck2);

  // Winged panoramic navigation bridge
  const bridgeGeo = registry.track(new THREE.BoxGeometry(1.66, 0.26, 0.58));
  const bridge = new THREE.Mesh(bridgeGeo, superMat);
  bridge.position.set(0, 1.52, 1.08);
  bridge.castShadow = true;
  ship.add(bridge);

  const bridgeGlassGeo = registry.track(new THREE.BoxGeometry(1.52, 0.14, 0.62));
  const bridgeGlass = new THREE.Mesh(bridgeGlassGeo, glassMat);
  bridgeGlass.position.set(0, 1.53, 1.1);
  ship.add(bridgeGlass);

  // Bow Helideck Pad + luminous safety ring
  const heliGeo = registry.track(new THREE.CylinderGeometry(0.62, 0.58, 0.08, 18));
  const heli = new THREE.Mesh(heliGeo, titaniumMat);
  heli.position.set(0, 1.02, 2.08);
  ship.add(heli);

  const heliRingGeo = registry.track(new THREE.RingGeometry(0.42, 0.51, 20));
  heliRingGeo.rotateX(-Math.PI / 2);
  const heliRing = new THREE.Mesh(heliRingGeo, beaconMat);
  heliRing.position.set(0, 1.07, 2.08);
  ship.add(heliRing);

  // Radar Mast & Twin SATCOM Radomes
  const mastGeo = registry.track(new THREE.CylinderGeometry(0.04, 0.08, 0.95, 8));
  const mast = new THREE.Mesh(mastGeo, titaniumMat);
  mast.position.set(0, 2.1, 1.05);
  ship.add(mast);

  const crossBarGeo = registry.track(new THREE.BoxGeometry(0.62, 0.05, 0.06));
  const crossBar = new THREE.Mesh(crossBarGeo, titaniumMat);
  crossBar.position.set(0, 2.32, 1.05);
  ship.add(crossBar);

  const radomeGeo = registry.track(new THREE.SphereGeometry(0.15, 12, 10));
  const domeL = new THREE.Mesh(radomeGeo, superMat);
  domeL.position.set(-0.28, 1.76, 0.9);
  const domeR = new THREE.Mesh(radomeGeo, superMat);
  domeR.position.set(0.28, 1.76, 0.9);
  ship.add(domeL, domeR);

  // 3. Twin Midship Armored Subsea Cable Tanks & Active Stern Hydraulic Umbilical Winch
  const drumGeo = registry.track(new THREE.CylinderGeometry(0.46, 0.46, 0.48, 18));
  const drumFwd = new THREE.Mesh(drumGeo, copperMat);
  drumFwd.position.set(0, 0.72, -0.35);
  drumFwd.castShadow = true;
  const drumAft = new THREE.Mesh(drumGeo, copperMat);
  drumAft.position.set(0, 0.72, -1.28);
  drumAft.castShadow = true;
  ship.add(drumFwd, drumAft);

  // Active Stern Hydraulic Umbilical Winch Drum (spins smoothly as umbilical pays out / reels in)
  const winchBaseGeo = registry.track(new THREE.BoxGeometry(1.16, 0.22, 0.56));
  const winchBase = new THREE.Mesh(winchBaseGeo, hullMat);
  winchBase.position.set(0, 0.68, -2.02);
  ship.add(winchBase);

  const winchDrum = new THREE.Group();
  winchDrum.position.set(0, 0.92, -2.02);
  const winchBarrelGeo = registry.track(new THREE.CylinderGeometry(0.24, 0.24, 0.76, 16));
  winchBarrelGeo.rotateZ(Math.PI / 2);
  const winchBarrel = new THREE.Mesh(winchBarrelGeo, copperMat);
  const winchFlangeGeo = registry.track(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 16));
  winchFlangeGeo.rotateZ(Math.PI / 2);
  const flangeL = new THREE.Mesh(winchFlangeGeo, titaniumMat);
  flangeL.position.x = -0.39;
  const flangeR = new THREE.Mesh(winchFlangeGeo, titaniumMat);
  flangeR.position.x = 0.39;
  const winchRibGeo = registry.track(new THREE.BoxGeometry(0.74, 0.06, 0.52));
  const winchRib = new THREE.Mesh(winchRibGeo, orangeStripeMat);
  winchDrum.add(winchBarrel, flangeL, flangeR, winchRib);
  ship.add(winchDrum);

  // 4. Articulated Aft A-Frame Gantry Crane + Hydraulic Rams + Hanging Umbilical Sheave Block
  const aFramePivot = new THREE.Group();
  aFramePivot.position.set(0, 0.66, -2.48);

  const legGeo = registry.track(new THREE.CylinderGeometry(0.068, 0.092, 1.88, 10));
  const legL = new THREE.Mesh(legGeo, orangeStripeMat);
  legL.position.set(-0.56, 0.92, 0);
  legL.rotation.z = -0.16;
  const legR = new THREE.Mesh(legGeo, orangeStripeMat);
  legR.position.set(0.56, 0.92, 0);
  legR.rotation.z = 0.16;

  // Hydraulic luffing rams bracing the A-frame legs
  const ramGeo = registry.track(new THREE.CylinderGeometry(0.04, 0.048, 0.95, 8));
  const ramL = new THREE.Mesh(ramGeo, titaniumMat);
  ramL.position.set(-0.62, 0.44, 0.32);
  ramL.rotation.x = 0.58;
  const ramR = new THREE.Mesh(ramGeo, titaniumMat);
  ramR.position.set(0.62, 0.44, 0.32);
  ramR.rotation.x = 0.58;

  const beamGeo = registry.track(new THREE.BoxGeometry(1.16, 0.14, 0.18));
  const topBeam = new THREE.Mesh(beamGeo, orangeStripeMat);
  topBeam.position.set(0, 1.84, 0);

  // Luminous stern gantry work-lamp strip (emissive MeshBasicMaterial, ZERO PointLights!)
  const deckLampMat = registry.track(new THREE.MeshBasicMaterial({ color: '#22d3ee' }));
  const deckLampGeo = registry.track(new THREE.BoxGeometry(0.82, 0.055, 0.06));
  const deckLamp = new THREE.Mesh(deckLampGeo, deckLampMat);
  deckLamp.position.set(0, 1.76, -0.1);

  // Hanging umbilical payout sheave pulley block (exact anchor of golden cubic-Bezier umbilical!)
  const sheaveGeo = registry.track(new THREE.TorusGeometry(0.14, 0.042, 8, 14));
  sheaveGeo.rotateY(Math.PI / 2);
  const sheaveMesh = new THREE.Mesh(sheaveGeo, titaniumMat);
  sheaveMesh.position.set(0, 1.62, -0.02);

  aFramePivot.add(legL, legR, ramL, ramR, topBeam, deckLamp, sheaveMesh);
  aFramePivot.rotation.x = -0.28;
  ship.add(aFramePivot);

  // Spinning Masthead X-Band Radar Scanner & Nav Beacon
  const radarGeo = registry.track(new THREE.BoxGeometry(0.68, 0.055, 0.085));
  const radarScanner = new THREE.Mesh(radarGeo, superMat);
  radarScanner.position.set(0, 2.46, 1.05);
  ship.add(radarScanner);

  const navLightGeo = registry.track(new THREE.SphereGeometry(0.07, 8, 8));
  const navLight = new THREE.Mesh(navLightGeo, beaconMat);
  navLight.position.set(0, 2.62, 1.05);
  ship.add(navLight);

  ship.scale.setScalar(1.18);

  return { group: ship, aFramePivot, sheaveMesh, winchDrum, radarScanner, deckLampMat };
}

function buildDraggedShipAnchor(ironMat: THREE.MeshStandardMaterial, registry: DisposableRegistry): THREE.Group {
  const anchor = new THREE.Group();
  const shankGeo = registry.track(new THREE.CylinderGeometry(0.06, 0.09, 1.18, 8));
  const shank = new THREE.Mesh(shankGeo, ironMat);
  anchor.add(shank);

  const crownGeo = registry.track(new THREE.BoxGeometry(0.82, 0.14, 0.22));
  const crown = new THREE.Mesh(crownGeo, ironMat);
  crown.position.y = -0.52;
  anchor.add(crown);

  const flukeGeo = registry.track(new THREE.ConeGeometry(0.16, 0.56, 6));
  const flukeL = new THREE.Mesh(flukeGeo, ironMat);
  flukeL.position.set(-0.38, -0.28, 0);
  flukeL.rotation.z = 0.38;
  const flukeR = new THREE.Mesh(flukeGeo, ironMat);
  flukeR.position.set(0.38, -0.28, 0);
  flukeR.rotation.z = -0.38;
  anchor.add(flukeL, flukeR);

  const shackleGeo = registry.track(new THREE.TorusGeometry(0.14, 0.035, 8, 12));
  const shackle = new THREE.Mesh(shackleGeo, ironMat);
  shackle.position.y = 0.64;
  anchor.add(shackle);

  anchor.rotation.set(1.12, 0.55, 0.45);
  return anchor;
}

// ---------------------------------------------------------------------------
// Main Scene Builder
// ---------------------------------------------------------------------------

export function buildMeridianSubseaScene(
  scene: THREE.Scene,
  registry: DisposableRegistry,
  shadowMapSize: number,
  initialState: SubseaStageSyncState,
): BuiltSubseaScene {
  const palette = PELAGIC_PALETTES[initialState.lightingPreset];
  scene.background = new THREE.Color(palette.bgHex);
  scene.fog = new THREE.FogExp2(palette.fogHex, palette.fogDensity);

  // Strict #245 Lighting Rig: 1 shadow-casting DirectionalLight + 1 HemisphereLight (0 extra PointLights!)
  const sunLight = new THREE.DirectionalLight(palette.sunColorHex, palette.sunIntensity);
  sunLight.position.set(palette.sunDir[0] * 26, palette.sunDir[1] * 26, palette.sunDir[2] * 26);
  sunLight.castShadow = true;
  const clampedShadowMap = Math.min(1024, Math.max(256, shadowMapSize));
  sunLight.shadow.mapSize.set(clampedShadowMap, clampedShadowMap);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 68;
  sunLight.shadow.camera.left = -18;
  sunLight.shadow.camera.right = 18;
  sunLight.shadow.camera.top = 18;
  sunLight.shadow.camera.bottom = -18;
  sunLight.shadow.bias = -0.0006;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(
    palette.hemiSkyHex,
    palette.hemiGroundHex,
    palette.hemiIntensity,
  );
  scene.add(hemiLight);

  // Shared Procedural PBR Texture Foundry Stacks (>= 12 live PBR textures!)
  const titaniumPbr = createBrushedMetalPbr({
    preset: 'brushed-titanium',
    size: 512,
    repeatX: 2,
    repeatY: 2,
    registry,
  });
  const copperPbr = createBrushedMetalPbr({
    preset: 'fluted-bronze',
    size: 512,
    repeatX: 6,
    repeatY: 1,
    registry,
  });
  const obsidianPbr = createBrushedMetalPbr({
    preset: 'anodized-obsidian',
    size: 512,
    repeatX: 2,
    repeatY: 2,
    registry,
  });
  const basaltStrataPbr = createArchitecturalConcretePbr({
    size: 512,
    repeatX: 3,
    repeatY: 1,
    registry,
  });

  const titaniumMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#cfdbe6',
      map: titaniumPbr.map,
      normalMap: titaniumPbr.normalMap,
      roughnessMap: titaniumPbr.roughnessMap,
      metalnessMap: titaniumPbr.metalnessMap,
      metalness: 0.9,
      roughness: 0.28,
    }),
  );

  const copperArmorMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#e6a564',
      map: copperPbr.map,
      normalMap: copperPbr.normalMap,
      roughnessMap: copperPbr.roughnessMap,
      metalnessMap: copperPbr.metalnessMap,
      metalness: 0.88,
      roughness: 0.3,
      emissive: new THREE.Color('#134e6f'),
      emissiveIntensity: 0.32,
    }),
  );

  const obsidianFrameMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#1b2838',
      map: obsidianPbr.map,
      normalMap: obsidianPbr.normalMap,
      roughnessMap: obsidianPbr.roughnessMap,
      metalnessMap: obsidianPbr.metalnessMap,
      metalness: 0.84,
      roughness: 0.36,
    }),
  );

  const crustalWallMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#253447',
      map: basaltStrataPbr.map,
      normalMap: basaltStrataPbr.normalMap,
      roughnessMap: basaltStrataPbr.roughnessMap,
      metalness: 0.15,
      roughness: 0.84,
    }),
  );

  const basaltRockMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#1f2e3f',
      map: basaltStrataPbr.map,
      normalMap: basaltStrataPbr.normalMap,
      roughnessMap: basaltStrataPbr.roughnessMap,
      metalness: 0.12,
      roughness: 0.88,
    }),
  );

  const marineOrangeMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#ea580c',
      roughness: 0.38,
      metalness: 0.25,
    }),
  );

  const superWhiteMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#e2edf5',
      map: titaniumPbr.map,
      roughness: 0.34,
      metalness: 0.22,
    }),
  );

  const bridgeGlassMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#0e2d45',
      emissive: new THREE.Color('#22d3ee'),
      emissiveIntensity: 0.45,
      roughness: 0.14,
      metalness: 0.75,
    }),
  );

  const rovYellowMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.32,
      metalness: 0.18,
      emissive: new THREE.Color('#a16207'),
      emissiveIntensity: 0.22,
    }),
  );

  const beaconGoldMat = registry.track(new THREE.MeshBasicMaterial({ color: '#fbbf24' }));

  const pickTargets: THREE.Object3D[] = [];
  const calloutAnchors: CalloutAnchor[] = [];

  // =========================================================================
  // GROUP 1: TILTING RED SEA / BAB EL-MANDEB BATHYMETRY CUTAWAY SLAB (HERO!)
  // =========================================================================
  const cutawayGroup = new THREE.Group();
  cutawayGroup.name = 'meridian-bathymetry-cutaway';
  scene.add(cutawayGroup);

  // 1.1 Pre-baked 512x512 Bathymetry DataTexture + 112x112 Displaced Seafloor
  const bakedBathy = bakeBathymetryDataTexture(512, registry);
  const seabedGeo = registry.track(buildSeabedTerrainGeometry());
  const bathyMat = registry.track(createBathymetrySonarMaterial(bakedBathy.dataTexture, palette));
  const seabedMesh = new THREE.Mesh(seabedGeo, bathyMat);
  seabedMesh.receiveShadow = true;
  seabedMesh.name = 'red-sea-bathymetry-floor';
  cutawayGroup.add(seabedMesh);

  // 1.2 Solid Stratified Oceanic Crust Skirt Walls + Machined Titanium Museum Base Plinth
  const skirtGeo = registry.track(buildCrustalSkirtGeometry());
  const skirtMesh = new THREE.Mesh(skirtGeo, crustalWallMat);
  skirtMesh.receiveShadow = true;
  cutawayGroup.add(skirtMesh);

  const plinthGeo = registry.track(
    new THREE.BoxGeometry(BATHY_SLAB_WIDTH + 0.64, 0.46, BATHY_SLAB_DEPTH + 0.64),
  );
  const plinthMesh = new THREE.Mesh(plinthGeo, obsidianFrameMat);
  plinthMesh.position.y = BATHY_BASE_Y - 0.22;
  plinthMesh.receiveShadow = true;
  cutawayGroup.add(plinthMesh);

  // Copper-gold machined datum border trim around the museum slab plinth
  const trimFrontGeo = registry.track(new THREE.BoxGeometry(BATHY_SLAB_WIDTH + 0.72, 0.1, 0.1));
  const trimSideGeo = registry.track(new THREE.BoxGeometry(0.1, 0.1, BATHY_SLAB_DEPTH + 0.72));
  const trimF = new THREE.Mesh(trimFrontGeo, copperArmorMat);
  trimF.position.set(0, BATHY_BASE_Y + 0.02, BATHY_SLAB_DEPTH * 0.5 + 0.32);
  const trimB = new THREE.Mesh(trimFrontGeo, copperArmorMat);
  trimB.position.set(0, BATHY_BASE_Y + 0.02, -BATHY_SLAB_DEPTH * 0.5 - 0.32);
  const trimR = new THREE.Mesh(trimSideGeo, copperArmorMat);
  trimR.position.set(BATHY_SLAB_WIDTH * 0.5 + 0.32, BATHY_BASE_Y + 0.02, 0);
  const trimL = new THREE.Mesh(trimSideGeo, copperArmorMat);
  trimL.position.set(-BATHY_SLAB_WIDTH * 0.5 - 0.32, BATHY_BASE_Y + 0.02, 0);
  cutawayGroup.add(trimF, trimB, trimR, trimL);

  // 1.3 Translucent Ocean Surface Slab Cap (WaterFresnelGLSL) + 4-Wall Pelagic Water Column
  const waterCapGeo = registry.track(
    new THREE.PlaneGeometry(BATHY_SLAB_WIDTH, BATHY_SLAB_DEPTH, 36, 36),
  );
  waterCapGeo.rotateX(-Math.PI / 2);
  const waterCapMat = registry.track(createPelagicWaterCapMaterial(palette));
  const waterCapMesh = new THREE.Mesh(waterCapGeo, waterCapMat);
  waterCapMesh.position.y = WATER_SURFACE_Y;
  waterCapMesh.renderOrder = 4;
  cutawayGroup.add(waterCapMesh);

  const waterColumnGeo = registry.track(buildWaterColumnCurtainGeometry());
  const waterColumnMat = registry.track(createPelagicWaterColumnMaterial(palette));
  const waterColumnMesh = new THREE.Mesh(waterColumnGeo, waterColumnMat);
  waterColumnMesh.renderOrder = 3;
  cutawayGroup.add(waterColumnMesh);

  // 1.4 Four Draped Armored DWDM Subsea Trunks Hugging Real Seabed Contours
  const basinTrunks: ReadonlyArray<{
    readonly cableId: string;
    readonly label: string;
    readonly subtitle: string;
    readonly isHero: boolean;
    readonly pathXZ: ReadonlyArray<readonly [number, number]>;
  }> = [
    {
      cableId: 'CABLE-REDSEA-BAB',
      label: 'CABLE-REDSEA-BAB',
      subtitle: 'SUZ -> BOM · 4,680 km · 16 FP C+L',
      isHero: true,
      pathXZ: [
        [-11.8, -9.2],
        [-6.6, -6.4],
        [-2.2, -3.5],
        [0.4, -0.4],
        [1.9, 2.8],
        [4.8, 6.2],
        [11.2, 9.4],
      ],
    },
    {
      cableId: 'CABLE-MED-SUEZ',
      label: 'CABLE-MED-SUEZ',
      subtitle: 'MRS -> SUZ · 2,920 km · 16 FP C+L',
      isHero: false,
      pathXZ: [
        [-13.0, -5.8],
        [-9.2, -4.4],
        [-5.2, -2.8],
        [-1.8, -0.5],
        [-0.4, 2.4],
        [2.2, 5.8],
        [5.8, 9.8],
      ],
    },
    {
      cableId: 'CABLE-IO-TRUNK',
      label: 'CABLE-IO-TRUNK',
      subtitle: 'BOM -> SGP · 4,120 km · 16 FP C+L',
      isHero: false,
      pathXZ: [
        [-2.2, -9.8],
        [1.2, -6.5],
        [3.4, -3.2],
        [4.9, 0.2],
        [6.8, 3.8],
        [9.8, 6.6],
        [12.8, 7.6],
      ],
    },
    {
      cableId: 'CABLE-CAPE-BYPASS',
      label: 'CABLE-CAPE-BYPASS',
      subtitle: 'CRW -> BOM · 18,450 km Diversity',
      isHero: false,
      pathXZ: [
        [-12.8, 3.6],
        [-8.8, 4.4],
        [-5.2, 5.8],
        [-1.8, 7.2],
        [2.6, 8.6],
        [7.4, 9.6],
        [12.6, 10.1],
      ],
    },
  ];

  const heroCurve = buildDrapedCurve(basinTrunks[0].pathXZ, 0.16);
  const pulseMaterials: THREE.ShaderMaterial[] = [];
  const trunkArmorMeshes = new Map<string, { armor: THREE.Mesh; pulse: THREE.Mesh; mat: THREE.MeshStandardMaterial; pulseMat: THREE.ShaderMaterial; curve: THREE.CatmullRomCurve3 }>();

  for (const trunk of basinTrunks) {
    const curve = trunk.isHero ? heroCurve : buildDrapedCurve(trunk.pathXZ, 0.14);
    const armorGeo = registry.track(new THREE.TubeGeometry(curve, 56, trunk.isHero ? 0.13 : 0.088, 7, false));
    const armorMat = registry.track(copperArmorMat.clone());
    const armorMesh = new THREE.Mesh(armorGeo, armorMat);
    armorMesh.castShadow = true;
    armorMesh.receiveShadow = true;
    cutawayGroup.add(armorMesh);

    // Concentric DWDM optical photon stream ribbon (VolumetricFieldGLSL:streamline-ribbon)
    const pulseGeo = registry.track(new THREE.TubeGeometry(curve, 48, trunk.isHero ? 0.195 : 0.135, 6, false));
    const pulseMat = registry.track(
      createVolumetricFieldMaterial({
        mode: 'streamline-ribbon',
        primaryColorHex: trunk.isHero ? '#06b6d4' : '#22d3ee',
        accentColorHex: trunk.isHero ? '#fbbf24' : '#34d399',
        opacity: trunk.isHero ? 0.92 : 0.72,
        additive: true,
      }),
    );
    const pulseMesh = new THREE.Mesh(pulseGeo, pulseMat);
    pulseMesh.renderOrder = 2;
    cutawayGroup.add(pulseMesh);
    pulseMaterials.push(pulseMat);

    // Invisible padded raycast collider for effortless clicking
    const hitGeo = registry.track(new THREE.TubeGeometry(curve, 32, 0.52, 6, false));
    const hitMat = registry.track(
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
    );
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    const midPt = curve.getPointAt(0.5);
    hitMesh.userData.pickMeta = {
      pickType: 'cable',
      pickId: trunk.cableId,
      label: trunk.label,
      subtitle: trunk.subtitle,
      worldPos: [midPt.x, midPt.y + 0.5, midPt.z],
    } satisfies PickableHitMetadata;
    cutawayGroup.add(hitMesh);
    pickTargets.push(hitMesh);

    calloutAnchors.push({
      id: trunk.cableId,
      worldPos: [midPt.x, midPt.y + 0.65, midPt.z],
      title: trunk.label,
      subtitle: trunk.subtitle,
    });

    trunkArmorMeshes.set(trunk.cableId, {
      armor: armorMesh,
      pulse: pulseMesh,
      mat: armorMat,
      pulseMat,
      curve,
    });
  }

  // 1.5 Instanced Machined Titanium EDFA Repeater Canisters (18 instances -> 1 draw call!)
  const repeaterGeo = registry.track(createEdfaRepeaterGeometry());
  const repeaterSlots: Array<{ pos: THREE.Vector3; quat: THREE.Quaternion; cableId: string; idx: number }> = [];
  const upAxis = new THREE.Vector3(0, 1, 0);
  const dummyObj = new THREE.Object3D();

  const heroRepFractions = [0.1, 0.2, 0.3, 0.4, 0.52, 0.64, 0.76, 0.88];
  heroRepFractions.forEach((f, idx) => {
    const pos = heroCurve.getPointAt(f);
    const tangent = heroCurve.getTangentAt(f).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(upAxis, tangent);
    repeaterSlots.push({ pos, quat, cableId: 'CABLE-REDSEA-BAB', idx: idx + 1 });
  });

  // Add repeaters on secondary trunks (10 more = 18 total)
  const secondaryTrunks = ['CABLE-MED-SUEZ', 'CABLE-IO-TRUNK', 'CABLE-CAPE-BYPASS'];
  secondaryTrunks.forEach((cid) => {
    const entry = trunkArmorMeshes.get(cid);
    if (!entry) return;
    [0.24, 0.52, 0.8].forEach((f, idx) => {
      const pos = entry.curve.getPointAt(f);
      const tangent = entry.curve.getTangentAt(f).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(upAxis, tangent);
      repeaterSlots.push({ pos, quat, cableId: cid, idx: idx + 1 });
    });
  });

  const repeaterInstanced = new THREE.InstancedMesh(repeaterGeo, titaniumMat, repeaterSlots.length);
  repeaterInstanced.castShadow = true;
  repeaterInstanced.receiveShadow = true;

  // Companion glowing LED status collars around every EDFA canister (1 draw call!)
  const collarGeo = registry.track(new THREE.CylinderGeometry(0.245, 0.245, 0.09, 14));
  const collarMat = registry.track(
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  );
  const collarInstanced = new THREE.InstancedMesh(collarGeo, collarMat, repeaterSlots.length);
  const colorHealthy = new THREE.Color('#22d3ee');
  const colorBypass = new THREE.Color('#34d399');
  const colorFault = new THREE.Color('#f43f5e');

  repeaterSlots.forEach((slot, i) => {
    dummyObj.position.copy(slot.pos);
    dummyObj.quaternion.copy(slot.quat);
    dummyObj.scale.setScalar(slot.cableId === 'CABLE-REDSEA-BAB' ? 1.05 : 0.82);
    dummyObj.updateMatrix();
    repeaterInstanced.setMatrixAt(i, dummyObj.matrix);
    collarInstanced.setMatrixAt(i, dummyObj.matrix);
    collarInstanced.setColorAt(i, colorHealthy);
  });
  repeaterInstanced.instanceMatrix.needsUpdate = true;
  collarInstanced.instanceMatrix.needsUpdate = true;
  if (collarInstanced.instanceColor) collarInstanced.instanceColor.needsUpdate = true;

  repeaterInstanced.userData.pickMeta = {
    pickType: 'repeater',
    pickId: 'EDFA-CHAIN',
    label: 'Titanium EDFA Repeater',
    subtitle: 'NF 4.5 dB · 70 km Span · +/-15 kV PFE',
    worldPos: [repeaterSlots[3].pos.x, repeaterSlots[3].pos.y + 0.5, repeaterSlots[3].pos.z],
  } satisfies PickableHitMetadata;
  pickTargets.push(repeaterInstanced);
  cutawayGroup.add(repeaterInstanced, collarInstanced);

  // 1.6 Instanced Fractured Basalt Outcrops (42 instances -> 1 draw call!)
  const boulderGeo = registry.track(new THREE.IcosahedronGeometry(0.55, 1));
  const bPos = boulderGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    const z = bPos.getZ(i);
    const jitter = 0.72 + 0.42 * Math.abs(Math.sin(x * 7.3 + y * 5.1 + z * 9.7));
    bPos.setXYZ(i, x * jitter, y * jitter * 0.62, z * jitter);
  }
  boulderGeo.computeVertexNormals();

  const boulderCount = 26;
  const boulderInstanced = new THREE.InstancedMesh(boulderGeo, basaltRockMat, boulderCount);
  boulderInstanced.castShadow = true;
  boulderInstanced.receiveShadow = true;
  for (let i = 0; i < boulderCount; i++) {
    const t1 = Math.sin(i * 12.9898) * 43758.5453;
    const t2 = Math.sin(i * 78.233 + 1.3) * 29713.214;
    const rx = (t1 - Math.floor(t1)) * 2 - 1;
    const rz = (t2 - Math.floor(t2)) * 2 - 1;
    const wx = rx * (BATHY_SLAB_WIDTH * 0.44);
    const wz = rz * (BATHY_SLAB_DEPTH * 0.44);
    const wy = sampleBathymetryWorldY(wx, wz);
    const sc = 0.45 + ((i * 37) % 100) / 95;
    dummyObj.position.set(wx, wy + 0.08 * sc, wz);
    dummyObj.rotation.set((i % 5) * 0.3, (i % 7) * 0.85, (i % 3) * 0.25);
    dummyObj.scale.set(sc * 1.3, sc * 0.75, sc);
    dummyObj.updateMatrix();
    boulderInstanced.setMatrixAt(i, dummyObj.matrix);
  }
  boulderInstanced.instanceMatrix.needsUpdate = true;
  cutawayGroup.add(boulderInstanced);

  // 1.7 Instanced Pelagic Marine Snow (140 instances -> 1 draw call!)
  const snowCount = 140;
  const snowGeo = registry.track(new THREE.OctahedronGeometry(0.045, 0));
  const snowMat = registry.track(
    new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.48 }),
  );
  const snowInstanced = new THREE.InstancedMesh(snowGeo, snowMat, snowCount);
  const snowSeeds = new Float32Array(snowCount * 4);
  for (let i = 0; i < snowCount; i++) {
    const sx = ((((i * 73 + 19) % 1000) / 1000) - 0.5) * (BATHY_SLAB_WIDTH - 1.2);
    const sz = ((((i * 197 + 43) % 1000) / 1000) - 0.5) * (BATHY_SLAB_DEPTH - 1.2);
    const sy = -3.2 + (((i * 313) % 1000) / 1000) * 7.2;
    const sp = 0.2 + (((i * 59) % 100) / 100) * 0.45;
    snowSeeds[i * 4] = sx;
    snowSeeds[i * 4 + 1] = sy;
    snowSeeds[i * 4 + 2] = sz;
    snowSeeds[i * 4 + 3] = sp;
    dummyObj.position.set(sx, sy, sz);
    dummyObj.scale.setScalar(0.6 + (i % 4) * 0.25);
    dummyObj.updateMatrix();
    snowInstanced.setMatrixAt(i, dummyObj.matrix);
  }
  snowInstanced.instanceMatrix.needsUpdate = true;
  cutawayGroup.add(snowInstanced);

  // 1.8 Shelf CLS Cable-Landing Station Conduits (NW Suez / SE Aden Approaches)
  const clsHouseGeo = registry.track(new THREE.BoxGeometry(1.15, 0.52, 0.82));
  const clsRoofGeo = registry.track(new THREE.CylinderGeometry(0.18, 0.22, 0.35, 10));
  const clsLandings: ReadonlyArray<{ id: string; label: string; pos: readonly [number, number] }> = [
    { id: 'SUZ', label: 'Suez CLS Conduit', pos: [-11.8, -9.2] },
    { id: 'BOM', label: 'Aden -> Mumbai Conduit', pos: [11.2, 9.4] },
  ];
  for (const cls of clsLandings) {
    const wy = sampleBathymetryWorldY(cls.pos[0], cls.pos[1]);
    const g = new THREE.Group();
    const box = new THREE.Mesh(clsHouseGeo, titaniumMat);
    box.position.y = 0.22;
    box.castShadow = true;
    const mast = new THREE.Mesh(clsRoofGeo, copperArmorMat);
    mast.position.set(0.28, 0.56, 0);
    g.add(box, mast);
    g.position.set(cls.pos[0], wy, cls.pos[1]);
    g.userData.pickMeta = {
      pickType: 'hub',
      pickId: cls.id,
      label: cls.label,
      subtitle: 'CLS Power Feed Station (+/-15 kV)',
      worldPos: [cls.pos[0], wy + 0.9, cls.pos[1]],
    } satisfies PickableHitMetadata;
    cutawayGroup.add(g);
    pickTargets.push(g);
    calloutAnchors.push({
      id: `CLS-${cls.id}`,
      worldPos: [cls.pos[0], wy + 1.0, cls.pos[1]],
      title: cls.label,
      subtitle: 'PFE +/-15 kV Shore End',
    });
  }

  // 1.9 Sculpted Cable-Repair Vessel CS Rene Descartes + Articulated A-Frame Winch + Deep-Sea Robotics
  const shipRig = buildCableRepairShip(
    obsidianFrameMat,
    marineOrangeMat,
    superWhiteMat,
    copperArmorMat,
    titaniumMat,
    bridgeGlassMat,
    beaconGoldMat,
    registry,
  );
  const shipGroup = shipRig.group;
  shipGroup.userData.pickMeta = {
    pickType: 'ship',
    pickId: 'CS-RENE-DESCARTES',
    label: 'CS Rene Descartes',
    subtitle: 'Orange Marine Cable-Lay & A-Frame Winch Vessel',
    worldPos: [0, WATER_SURFACE_Y + 1.6, 0],
  } satisfies PickableHitMetadata;
  pickTargets.push(shipGroup);
  cutawayGroup.add(shipGroup);

  // 1.10 Wave 21A Non-Human Living Subsea Actors: Triton ROV-07, AUV-Meridian-04, Pelagic Manta, Jellyfish & Fish
  const livingActors = buildLivingSubseaActors(
    {
      titaniumMat,
      copperMat: copperArmorMat,
      obsidianMat: obsidianFrameMat,
      marineOrangeMat,
      superWhiteMat,
      rovYellowMat,
    },
    registry,
  );
  livingActors.rovGroup.userData.pickMeta = {
    pickType: 'rov',
    pickId: 'ROV-TRITON-07',
    label: 'Triton ROV-07',
    subtitle: 'Dual-Arm Work-Class Optical Splice ROV',
    worldPos: [0, -1.8, 0],
  } satisfies PickableHitMetadata;
  livingActors.auvGroup.userData.pickMeta = {
    pickType: 'auv',
    pickId: 'AUV-MERIDIAN-04',
    label: 'AUV-Meridian-04',
    subtitle: 'Autonomous Multibeam Sonar & DWDM Inspection Drone',
    worldPos: [3.6, 1.85, -1.6],
  } satisfies PickableHitMetadata;
  pickTargets.push(livingActors.rovGroup, livingActors.auvGroup);
  calloutAnchors.push({
    id: 'AUV-MERIDIAN-04',
    worldPos: [3.6, 2.6, -1.6],
    title: 'AUV-Meridian-04',
    subtitle: 'Autonomous Multibeam Sonar Inspection Torpedo',
  });
  cutawayGroup.add(livingActors.rootGroup);

  const secondaryCurves: THREE.CatmullRomCurve3[] = [];
  for (const [cid, entry] of trunkArmorMeshes.entries()) {
    if (cid !== 'CABLE-REDSEA-BAB') {
      secondaryCurves.push(entry.curve);
    }
  }

  // Sparking severed optical cable shockwave dome (crisp translucent crimson, zero white blowout!) + dragged anchor
  const faultGroup = new THREE.Group();
  const shockGeo = registry.track(new THREE.SphereGeometry(1.12, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52));
  const shockMat = registry.track(
    createVolumetricFieldMaterial({
      mode: 'fresnel-barrier',
      primaryColorHex: '#e11d48',
      accentColorHex: '#f97316',
      opacity: 0.42,
      additive: false,
    }),
  );
  const shockDome = new THREE.Mesh(shockGeo, shockMat);
  shockDome.renderOrder = 3;
  faultGroup.add(shockDome);

  // Crisp glowing seabed crimson hazard beacon ring around severed cable break
  const hazardRingGeo = registry.track(new THREE.RingGeometry(0.65, 0.86, 28));
  hazardRingGeo.rotateX(-Math.PI / 2);
  const hazardRingMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#f43f5e',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    }),
  );
  const hazardRing = new THREE.Mesh(hazardRingGeo, hazardRingMat);
  hazardRing.position.y = 0.08;
  faultGroup.add(hazardRing);

  const sparkCoreGeo = registry.track(new THREE.OctahedronGeometry(0.22, 1));
  const sparkCoreMat = registry.track(new THREE.MeshBasicMaterial({ color: '#fb7185' }));
  const sparkCore = new THREE.Mesh(sparkCoreGeo, sparkCoreMat);
  sparkCore.position.y = 0.26;
  faultGroup.add(sparkCore);

  const draggedAnchor = buildDraggedShipAnchor(obsidianFrameMat, registry);
  draggedAnchor.position.set(1.18, 0.34, 0.62);
  faultGroup.add(draggedAnchor);
  cutawayGroup.add(faultGroup);

  // Zero-allocation pre-allocated cubic-Bezier tubular umbilical (Ship Aft A-Frame -> Triton ROV-07)
  const umbilicalMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.36,
      metalness: 0.42,
      emissive: new THREE.Color('#b45309'),
      emissiveIntensity: 0.52,
    }),
  );
  const UMB_SEGS = 22;
  const UMB_RADIAL = 6;
  const UMB_RADIUS = 0.064;
  const umbVertCount = (UMB_SEGS + 1) * (UMB_RADIAL + 1);
  const umbPositions = new Float32Array(umbVertCount * 3);
  const umbNormals = new Float32Array(umbVertCount * 3);
  const umbIndices: number[] = [];
  for (let i = 0; i < UMB_SEGS; i++) {
    for (let j = 0; j < UMB_RADIAL; j++) {
      const a = i * (UMB_RADIAL + 1) + j;
      const b = (i + 1) * (UMB_RADIAL + 1) + j;
      const c = (i + 1) * (UMB_RADIAL + 1) + (j + 1);
      const d = i * (UMB_RADIAL + 1) + (j + 1);
      umbIndices.push(a, b, d, b, c, d);
    }
  }
  const umbPosAttr = new THREE.BufferAttribute(umbPositions, 3);
  const umbNormAttr = new THREE.BufferAttribute(umbNormals, 3);
  const umbilicalGeo = registry.track(new THREE.BufferGeometry());
  umbilicalGeo.setAttribute('position', umbPosAttr);
  umbilicalGeo.setAttribute('normal', umbNormAttr);
  umbilicalGeo.setIndex(umbIndices);
  const umbilicalMesh = new THREE.Mesh(umbilicalGeo, umbilicalMat);
  umbilicalMesh.frustumCulled = false;
  cutawayGroup.add(umbilicalMesh);

  let lastUmbilicalSig = '';
  const umbilicalPts = [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ];
  const umbCenter = new THREE.Vector3();
  const umbTan = new THREE.Vector3();
  const umbNorm = new THREE.Vector3();
  const umbBinorm = new THREE.Vector3();
  const umbRefUp = new THREE.Vector3(0, 1, 0);
  const umbAltUp = new THREE.Vector3(1, 0, 0);
  const umbRingCos = new Float32Array(UMB_RADIAL + 1);
  const umbRingSin = new Float32Array(UMB_RADIAL + 1);
  for (let j = 0; j <= UMB_RADIAL; j++) {
    const theta = (j / UMB_RADIAL) * Math.PI * 2;
    umbRingCos[j] = Math.cos(theta);
    umbRingSin[j] = Math.sin(theta);
  }

  const umbSheaveWorld = new THREE.Vector3();

  const rebuildUmbilicalIfDirty = (rovPos: THREE.Vector3): void => {
    shipGroup.updateMatrixWorld(true);
    shipRig.sheaveMesh.getWorldPosition(umbSheaveWorld);

    const ax = umbSheaveWorld.x;
    const ay = umbSheaveWorld.y;
    const az = umbSheaveWorld.z;
    const sig = `${Math.round(ax * 6)},${Math.round(ay * 6)},${Math.round(az * 6)},${Math.round(rovPos.x * 5)},${Math.round(rovPos.y * 5)},${Math.round(rovPos.z * 5)}`;
    if (sig === lastUmbilicalSig) return;
    lastUmbilicalSig = sig;

    const p0 = umbilicalPts[0].set(ax, ay, az);
    const p1 = umbilicalPts[1].set(
      ax * 0.65 + rovPos.x * 0.35,
      ay * 0.42 + rovPos.y * 0.58,
      az * 0.65 + rovPos.z * 0.35 - 0.65,
    );
    const p2 = umbilicalPts[2].set(rovPos.x, rovPos.y + 1.25, rovPos.z - 0.42);
    const p3 = umbilicalPts[3].set(rovPos.x, rovPos.y + 0.62, rovPos.z - 0.14);

    let vOffset = 0;
    for (let i = 0; i <= UMB_SEGS; i++) {
      const t = i / UMB_SEGS;
      const omt = 1 - t;
      const omt2 = omt * omt;
      const t2 = t * t;

      // Cubic Bezier position
      const b0 = omt2 * omt;
      const b1 = 3 * omt2 * t;
      const b2 = 3 * omt * t2;
      const b3 = t2 * t;
      umbCenter.set(
        b0 * p0.x + b1 * p1.x + b2 * p2.x + b3 * p3.x,
        b0 * p0.y + b1 * p1.y + b2 * p2.y + b3 * p3.y,
        b0 * p0.z + b1 * p1.z + b2 * p2.z + b3 * p3.z,
      );

      // Cubic Bezier derivative tangent
      const d0 = 3 * omt2;
      const d1 = 6 * omt * t;
      const d2 = 3 * t2;
      umbTan
        .set(
          d0 * (p1.x - p0.x) + d1 * (p2.x - p1.x) + d2 * (p3.x - p2.x),
          d0 * (p1.y - p0.y) + d1 * (p2.y - p1.y) + d2 * (p3.y - p2.y),
          d0 * (p1.z - p0.z) + d1 * (p2.z - p1.z) + d2 * (p3.z - p2.z),
        )
        .normalize();

      const refAxis = Math.abs(umbTan.y) > 0.94 ? umbAltUp : umbRefUp;
      umbNorm.crossVectors(umbTan, refAxis).normalize();
      umbBinorm.crossVectors(umbTan, umbNorm).normalize();

      for (let j = 0; j <= UMB_RADIAL; j++) {
        const c = umbRingCos[j];
        const s = umbRingSin[j];
        const nx = umbNorm.x * c + umbBinorm.x * s;
        const ny = umbNorm.y * c + umbBinorm.y * s;
        const nz = umbNorm.z * c + umbBinorm.z * s;

        umbNormals[vOffset] = nx;
        umbNormals[vOffset + 1] = ny;
        umbNormals[vOffset + 2] = nz;
        umbPositions[vOffset] = umbCenter.x + nx * UMB_RADIUS;
        umbPositions[vOffset + 1] = umbCenter.y + ny * UMB_RADIUS;
        umbPositions[vOffset + 2] = umbCenter.z + nz * UMB_RADIUS;
        vOffset += 3;
      }
    }

    umbPosAttr.needsUpdate = true;
    umbNormAttr.needsUpdate = true;
  };

  // =========================================================================
  // GROUP 2: CAM #2 GLOBAL DWDM ORBITAL EARTH (PlanetaryAtmosphereLimbGLSL)
  // =========================================================================
  const orbitalGroup = new THREE.Group();
  orbitalGroup.name = 'meridian-global-dwdm-orbit';
  orbitalGroup.visible = initialState.cameraPreset === 'GLOBAL';
  scene.add(orbitalGroup);

  const earthDataTex = bakeProceduralEarthDataTexture(512, registry);
  const earthGeo = registry.track(new THREE.SphereGeometry(GLOBE_RADIUS, 72, 48));
  const earthMat = registry.track(createPlanetaryEarthMaterial(earthDataTex));
  const earthMesh = new THREE.Mesh(earthGeo, earthMat);
  orbitalGroup.add(earthMesh);

  const limbGeo = registry.track(new THREE.SphereGeometry(GLOBE_RADIUS * 1.072, 56, 36));
  const limbMat = registry.track(createPlanetaryLimbMaterial());
  const limbMesh = new THREE.Mesh(limbGeo, limbMat);
  limbMesh.renderOrder = 2;
  orbitalGroup.add(limbMesh);

  // Jittered pinpoint deep-space stars (Points, 1 draw call!)
  const starCount = 420;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const u = ((i * 97 + 13) % 1000) / 1000;
    const v = ((i * 233 + 57) % 1000) / 1000;
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = 34 + (i % 9) * 2.1;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = registry.track(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = registry.track(
    new THREE.PointsMaterial({ color: '#dbeafe', size: 0.14, transparent: true, opacity: 0.72 }),
  );
  orbitalGroup.add(new THREE.Points(starGeo, starMat));

  // All 11 Trans-Oceanic DWDM Optical Trunks (78,660 km) on Orbital Earth
  const orbitalArcs = new Map<
    string,
    { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; curve: THREE.CatmullRomCurve3 }
  >();
  const orbitalCurves: Array<{ cableId: string; curve: THREE.CatmullRomCurve3 }> = [];

  for (const cable of SUBSEA_CABLES) {
    const pts = buildGreatCirclePoints(cable, GLOBE_RADIUS, cable.lengthKm > 10000 ? 0.42 : 0.24);
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = registry.track(new THREE.TubeGeometry(curve, 64, 0.055, 7, false));
    const tubeMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: '#22d3ee',
        emissive: new THREE.Color('#0891b2'),
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.55,
      }),
    );
    const mesh = new THREE.Mesh(tubeGeo, tubeMat);
    const mid = curve.getPointAt(0.5);
    mesh.userData.pickMeta = {
      pickType: 'cable',
      pickId: cable.id,
      label: cable.name,
      subtitle: `${cable.fromHubId} -> ${cable.toHubId} · ${cable.lengthKm.toLocaleString()} km`,
      worldPos: [mid.x, mid.y, mid.z],
    } satisfies PickableHitMetadata;
    orbitalGroup.add(mesh);
    pickTargets.push(mesh);
    orbitalArcs.set(cable.id, { mesh, mat: tubeMat, curve });
    orbitalCurves.push({ cableId: cable.id, curve });
  }

  // Instanced Orbital Photon Pulses (44 glowing pulses across all 11 trunks -> 1 draw call!)
  const orbPulseCount = SUBSEA_CABLES.length * 4;
  const orbPulseGeo = registry.track(new THREE.SphereGeometry(0.088, 8, 8));
  const orbPulseMat = registry.track(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  const orbPulseInstanced = new THREE.InstancedMesh(orbPulseGeo, orbPulseMat, orbPulseCount);
  orbitalGroup.add(orbPulseInstanced);

  // Instanced 8 CLS Hub Beacons on Orbital Earth (1 draw call + clickable spheres)
  const hubGeo = registry.track(new THREE.CylinderGeometry(0.06, 0.14, 0.52, 10));
  const hubMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: new THREE.Color('#d97706'),
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.8,
    }),
  );
  const hubInstanced = new THREE.InstancedMesh(hubGeo, hubMat, LANDING_HUBS.length);
  const tmpUp = new THREE.Vector3(0, 1, 0);
  LANDING_HUBS.forEach((hub, idx) => {
    const surf = latLonToVec3(hub.lat, hub.lon, GLOBE_RADIUS + 0.16);
    const norm = surf.clone().normalize();
    dummyObj.position.copy(surf);
    dummyObj.quaternion.setFromUnitVectors(tmpUp, norm);
    dummyObj.scale.setScalar(1);
    dummyObj.updateMatrix();
    hubInstanced.setMatrixAt(idx, dummyObj.matrix);
  });
  hubInstanced.instanceMatrix.needsUpdate = true;
  orbitalGroup.add(hubInstanced);

  // Orbital Fault Shockwave Beacon
  const orbFaultGeo = registry.track(new THREE.RingGeometry(0.18, 0.46, 24));
  const orbFaultMat = registry.track(
    new THREE.MeshBasicMaterial({ color: '#f43f5e', side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
  );
  const orbFaultRing = new THREE.Mesh(orbFaultGeo, orbFaultMat);
  orbitalGroup.add(orbFaultRing);

  // =========================================================================
  // DYNAMIC STATE SYNCHRONIZATION (Dirty-Checked Outside rAF!)
  // =========================================================================
  const shipPos = new THREE.Vector3();
  const rovPos = new THREE.Vector3();
  const faultPos = new THREE.Vector3();
  const faultTangent = new THREE.Vector3(1, 0, 0);
  const fallbackPose = createEmptyChoreographyPose();
  let shipHeading = 0.65;

  const applyState = (state: SubseaStageSyncState): void => {
    const pal = PELAGIC_PALETTES[state.lightingPreset];
    const isGlobal = state.cameraPreset === 'GLOBAL';
    cutawayGroup.visible = !isGlobal;
    orbitalGroup.visible = isGlobal;

    // Update lighting & atmospheric palette
    (scene.background as THREE.Color).set(isGlobal ? '#020814' : pal.bgHex);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.set(isGlobal ? '#020814' : pal.fogHex);
      scene.fog.density = isGlobal ? 0.002 : pal.fogDensity;
    }
    sunLight.color.set(pal.sunColorHex);
    sunLight.intensity = pal.sunIntensity;
    sunLight.position.set(pal.sunDir[0] * 26, pal.sunDir[1] * 26, pal.sunDir[2] * 26);
    hemiLight.color.set(pal.hemiSkyHex);
    hemiLight.groundColor.set(pal.hemiGroundHex);
    hemiLight.intensity = pal.hemiIntensity;
    scene.environmentIntensity = pal.envIntensity;

    // Sync BathymetrySonarGLSL & WaterFresnelGLSL uniforms
    (bathyMat.uniforms.uSunDirection.value as THREE.Vector3).set(...pal.sunDir).normalize();
    (bathyMat.uniforms.uSunColor.value as THREE.Color).set(pal.sunColorHex);
    (bathyMat.uniforms.uAmbientSky.value as THREE.Color).set(pal.hemiSkyHex);
    (bathyMat.uniforms.uWaterDeepColor.value as THREE.Color).set(pal.waterDeepHex);
    (bathyMat.uniforms.uFogColor.value as THREE.Color).set(pal.fogHex);
    bathyMat.uniforms.uFogDensity.value = pal.fogDensity;
    bathyMat.uniforms.uSonarEnabled.value = state.sonarEnabled ? 1.0 : 0.0;
    const phaseCleared = state.activityPhase === 'OTDR_PING' || state.activityPhase === 'LINK_LIVE';
    bathyMat.uniforms.uFaultActive.value = state.faultActive && !phaseCleared ? 1.0 : 0.0;
    bathyMat.uniforms.uLightingMode.value = pal.lightingModeIndex;
    bathyMat.uniforms.uPfeOverlay.value = state.pfeOverlayEnabled ? 1.0 : 0.0;

    (waterCapMat.uniforms.uSunDirection.value as THREE.Vector3).set(...pal.sunDir).normalize();
    (waterCapMat.uniforms.uSunColor.value as THREE.Color).set(pal.sunColorHex);
    (waterCapMat.uniforms.uHorizonColor.value as THREE.Color).set(pal.skyHorizonHex);
    (waterCapMat.uniforms.uZenithColor.value as THREE.Color).set(pal.skyZenithHex);
    (waterCapMat.uniforms.uWaterSurfaceColor.value as THREE.Color).set(pal.waterSurfaceHex);
    (waterCapMat.uniforms.uWaterDeepColor.value as THREE.Color).set(pal.waterDeepHex);

    (waterColumnMat.uniforms.uSurfaceTint.value as THREE.Color).set(pal.waterSurfaceHex);
    (waterColumnMat.uniforms.uAbyssTint.value as THREE.Color).set(pal.waterDeepHex);
    (waterColumnMat.uniforms.uSunColor.value as THREE.Color).set(pal.sunColorHex);

    // Compute exact fault position & cable tangent along hero Bab el-Mandeb cable from OTDR fraction
    const faultFrac = Math.max(0.14, Math.min(0.86, state.faultReroute.otdr.faultFraction));
    heroCurve.getPointAt(faultFrac, faultPos);
    heroCurve.getTangentAt(faultFrac, faultTangent).normalize();
    faultGroup.position.copy(faultPos);
    faultGroup.visible = state.faultActive && !phaseCleared;
    (bathyMat.uniforms.uFaultPos.value as THREE.Vector3).copy(faultPos);

    // Repair Ship approach driven smoothly by repairProgress (0..100)
    const prog = Math.max(0, Math.min(1, state.repairProgress / 100));
    const shipStartX = faultPos.x - 5.2;
    const shipStartZ = faultPos.z - 4.0;
    const shipTargetX = faultPos.x - 0.85;
    const shipTargetZ = faultPos.z - 0.95;
    const approachT = Math.min(1, prog / 0.55);
    const smoothApp = approachT * approachT * (3 - 2 * approachT);
    shipPos.set(
      shipStartX + (shipTargetX - shipStartX) * smoothApp,
      WATER_SURFACE_Y,
      shipStartZ + (shipTargetZ - shipStartZ) * smoothApp,
    );
    shipHeading = Math.atan2(faultPos.x - shipStartX, faultPos.z - shipStartZ);
    shipGroup.position.copy(shipPos);
    shipGroup.rotation.y = shipHeading;

    // Seed initial ROV position cleanly before first updateFrame tick
    const diveT = prog < 0.2 ? 0.15 : Math.min(1, (prog - 0.15) / 0.75);
    const smoothDive = diveT * diveT * (3 - 2 * diveT);
    const rovTopY = WATER_SURFACE_Y - 1.25;
    const rovWorkY = faultPos.y + 1.56;
    rovPos.set(
      shipPos.x + (faultPos.x - shipPos.x) * smoothDive,
      rovTopY + (rovWorkY - rovTopY) * smoothDive,
      shipPos.z + (faultPos.z - shipPos.z) * smoothDive - 0.5 * (1 - smoothDive),
    );
    livingActors.rovGroup.position.copy(rovPos);
    (bathyMat.uniforms.uRovPos.value as THREE.Vector3).copy(rovPos);

    rebuildUmbilicalIfDirty(rovPos);

    // Couple DWDM optical fiber glow & Kerr NLI saturation directly to launchPowerDbm vs P_opt!
    const deltaOpt = state.selectedBudget.launchPowerDbm - state.selectedBudget.optimalLaunchPowerDbm;
    const nliOverdrive = Math.max(0, Math.min(1, (deltaOpt - 0.5) / 4.5));
    const aseStarved = Math.max(0, Math.min(1, (-deltaOpt - 1.0) / 5.0));

    const cutSet = new Set<string>(
      state.faultActive ? [state.faultReroute.otdr.faultCableId, ...state.additionalCutCableIds] : [],
    );
    const bypassSet = new Set<string>(
      state.faultActive && state.faultReroute.activeReroute
        ? state.faultReroute.activeReroute.cableIds
        : [],
    );

    // Update Cutaway Trunk colors & optical pulse shaders
    for (const [cid, entry] of trunkArmorMeshes.entries()) {
      const isHero = cid === 'CABLE-REDSEA-BAB';
      const isSevered = cutSet.has(cid) && !(isHero && phaseCleared);
      const isRestoredEmerald = isHero && phaseCleared;
      const isBypass = bypassSet.has(cid);
      const isSelected = cid === state.selectedCableId;
      entry.pulse.visible = state.dwdmPulsesEnabled;

      if (isRestoredEmerald) {
        entry.mat.emissive.set('#059669');
        entry.mat.emissiveIntensity = 0.85;
        (entry.pulseMat.uniforms.uPrimaryColor.value as THREE.Color).set('#34d399');
        (entry.pulseMat.uniforms.uAccentColor.value as THREE.Color).set('#a7f3d0');
        entry.pulseMat.uniforms.uOpacity.value = 0.98;
      } else if (isSevered) {
        entry.mat.emissive.set('#9f1239');
        entry.mat.emissiveIntensity = 0.72;
        (entry.pulseMat.uniforms.uPrimaryColor.value as THREE.Color).set('#f43f5e');
        (entry.pulseMat.uniforms.uAccentColor.value as THREE.Color).set('#fbbf24');
        entry.pulseMat.uniforms.uOpacity.value = 0.95;
      } else if (isBypass) {
        entry.mat.emissive.set('#059669');
        entry.mat.emissiveIntensity = 0.65;
        (entry.pulseMat.uniforms.uPrimaryColor.value as THREE.Color).set('#10b981');
        (entry.pulseMat.uniforms.uAccentColor.value as THREE.Color).set('#a7f3d0');
        entry.pulseMat.uniforms.uOpacity.value = 0.96;
      } else if (state.pfeOverlayEnabled) {
        entry.mat.emissive.set('#d97706');
        entry.mat.emissiveIntensity = 0.58;
        (entry.pulseMat.uniforms.uPrimaryColor.value as THREE.Color).set('#f59e0b');
        (entry.pulseMat.uniforms.uAccentColor.value as THREE.Color).set('#38bdf8');
        entry.pulseMat.uniforms.uOpacity.value = 0.88;
      } else {
        // Kerr NLI overdrive shifts optical fiber glow from cool cyan-emerald to hot violet-amber!
        const primary = new THREE.Color('#06b6d4').lerp(new THREE.Color('#d946ef'), nliOverdrive);
        const accent = new THREE.Color('#34d399').lerp(new THREE.Color('#f97316'), nliOverdrive);
        entry.mat.emissive.copy(primary).multiplyScalar(isSelected ? 0.55 : 0.28);
        entry.mat.emissiveIntensity = (isSelected ? 0.75 : 0.35) * (1 - aseStarved * 0.45);
        (entry.pulseMat.uniforms.uPrimaryColor.value as THREE.Color).copy(primary);
        (entry.pulseMat.uniforms.uAccentColor.value as THREE.Color).copy(accent);
        entry.pulseMat.uniforms.uOpacity.value = (isSelected ? 0.95 : 0.68) * (1 - aseStarved * 0.42);
      }
    }

    // Update Instanced EDFA Repeater Status Collars
    repeaterSlots.forEach((slot, i) => {
      if (slot.cableId === 'CABLE-REDSEA-BAB' && phaseCleared) {
        collarInstanced.setColorAt(i, colorBypass);
      } else if (cutSet.has(slot.cableId)) {
        collarInstanced.setColorAt(i, colorFault);
      } else if (bypassSet.has(slot.cableId)) {
        collarInstanced.setColorAt(i, colorBypass);
      } else {
        collarInstanced.setColorAt(i, colorHealthy);
      }
    });
    if (collarInstanced.instanceColor) collarInstanced.instanceColor.needsUpdate = true;

    // Update Orbital Earth 11 Trunks & Fault Beacon
    for (const [cid, arc] of orbitalArcs.entries()) {
      const isSevered = cutSet.has(cid);
      const isBypass = bypassSet.has(cid);
      const isSelected = cid === state.selectedCableId;
      if (isSevered) {
        arc.mat.color.set('#fb7185');
        arc.mat.emissive.set('#e11d48');
        arc.mat.emissiveIntensity = 1.35;
      } else if (isBypass) {
        arc.mat.color.set('#34d399');
        arc.mat.emissive.set('#10b981');
        arc.mat.emissiveIntensity = 1.45;
      } else if (isSelected) {
        arc.mat.color.set('#fbbf24');
        arc.mat.emissive.set('#f59e0b');
        arc.mat.emissiveIntensity = 1.15;
      } else {
        arc.mat.color.set('#38bdf8');
        arc.mat.emissive.set('#0284c7');
        arc.mat.emissiveIntensity = 0.72;
      }
    }

    orbFaultRing.visible = state.faultActive;
    if (state.faultActive) {
      const fp = latLonToVec3(
        state.faultReroute.otdr.faultLat,
        state.faultReroute.otdr.faultLon,
        GLOBE_RADIUS + 0.24,
      );
      orbFaultRing.position.copy(fp);
      orbFaultRing.lookAt(fp.clone().multiplyScalar(2));
    }
  };

  // =========================================================================
  // ZERO-ALLOCATION rAF ANIMATION TICK
  // =========================================================================
  const updateFrame = (
    dt: number,
    elapsedSec: number,
    state: SubseaStageSyncState,
    scratch: StageScratchPool,
    pose?: SubseaChoreographyPose,
  ): void => {
    const isGlobal = state.cameraPreset === 'GLOBAL';
    const activePose = pose ?? fallbackPose;

    if (!isGlobal) {
      // Animate BathymetrySonarGLSL MBES 128-beam sweep
      bathyMat.uniforms.uTime.value = elapsedSec;
      bathyMat.uniforms.uSonarSweepV.value = (elapsedSec * 0.14) % 1.0;

      // Animate PelagicWaterCapGLSL & WaterColumnGLSL
      waterCapMat.uniforms.uTime.value = elapsedSec;
      (waterCapMat.uniforms.uShipWake.value as THREE.Vector4).set(
        shipPos.x,
        shipPos.z,
        shipHeading,
        0.95,
      );
      waterColumnMat.uniforms.uTime.value = elapsedSec;

      // Gentle buoyant heave/roll on CS Rene Descartes + articulated A-frame winch & radar sweep
      const swellY =
        Math.sin(shipPos.x * 0.48 + shipPos.z * 0.34 + elapsedSec * 1.45) * 0.1 +
        Math.sin(-shipPos.x * 0.32 + shipPos.z * 0.62 - elapsedSec * 1.85) * 0.06;
      shipGroup.position.y = WATER_SURFACE_Y + swellY;
      shipGroup.rotation.z = Math.sin(elapsedSec * 1.35) * 0.042;
      shipGroup.rotation.x = Math.cos(elapsedSec * 1.1) * 0.025;
      shipRig.aFramePivot.rotation.x = -activePose.aFrameOutboardTilt;
      shipRig.winchDrum.rotation.x += dt * activePose.winchSpinRate;
      shipRig.radarScanner.rotation.y += dt * 2.25;
      shipRig.deckLampMat.color.set(activePose.telemetryAccentHex);

      // Wave 21A Non-Human Living Subsea Actors: Triton ROV-07, AUV-Meridian-04, Pelagic Manta, Jellyfish & Fish
      livingActors.update(
        dt,
        elapsedSec,
        activePose,
        faultPos,
        faultTangent,
        shipPos,
        shipHeading,
        heroCurve,
        secondaryCurves,
        scratch,
        rovPos,
      );
      (bathyMat.uniforms.uRovPos.value as THREE.Vector3).copy(rovPos);
      rebuildUmbilicalIfDirty(rovPos);

      // Animate DWDM photon pulses & anchor-cut crimson shockwave
      const pulseSpeed = activePose.phase === 'OTDR_PING' ? 2.4 : activePose.phase === 'LINK_LIVE' ? 1.65 : 1.25;
      for (let i = 0; i < pulseMaterials.length; i++) {
        updateVolumetricFieldUniforms(pulseMaterials[i], elapsedSec * pulseSpeed);
      }

      const showHazard = state.faultActive && activePose.faultHazardWeight > 0.05;
      faultGroup.visible = showHazard;
      if (showHazard) {
        updateVolumetricFieldUniforms(shockMat, elapsedSec, {
          pulseRadius: (elapsedSec * 1.6) % 2.4,
          pulseOrigin: [faultPos.x, faultPos.y, faultPos.z],
        });
        shockMat.uniforms.uOpacity.value = 0.42 * activePose.faultHazardWeight;
        hazardRingMat.opacity = 0.78 * activePose.faultHazardWeight;
        const sc = (0.85 + 0.35 * Math.sin(elapsedSec * 5.2)) * activePose.faultHazardWeight;
        sparkCore.scale.setScalar(sc);
      }

      // Gently drift pelagic marine snow (zero allocation!)
      for (let i = 0; i < snowCount; i++) {
        const baseIdx = i * 4;
        const sx = snowSeeds[baseIdx] + Math.sin(elapsedSec * 0.4 + i) * 0.22;
        const rawY = snowSeeds[baseIdx + 1] - elapsedSec * snowSeeds[baseIdx + 3] * 0.32;
        const sy = -3.4 + (((rawY + 3.4) % 7.5) + 7.5) % 7.5;
        const sz = snowSeeds[baseIdx + 2] + Math.cos(elapsedSec * 0.35 + i * 0.7) * 0.22;
        scratch.vec3A.set(sx, sy, sz);
        scratch.quatA.identity();
        const scale = 0.55 + (i % 4) * 0.22;
        scratch.vec3B.set(scale, scale, scale);
        scratch.mat4A.compose(scratch.vec3A, scratch.quatA, scratch.vec3B);
        snowInstanced.setMatrixAt(i, scratch.mat4A);
      }
      snowInstanced.instanceMatrix.needsUpdate = true;
    } else {
      // Animate PlanetaryAtmosphereLimbGLSL & Orbital Photon Pulses
      earthMat.uniforms.uTime.value = elapsedSec;
      if (state.autoOrbit) {
        orbitalGroup.rotation.y += dt * 0.085;
      }

      // Animate 44 glowing DWDM photon orbs racing across all 11 global trunks (zero allocation!)
      let idx = 0;
      for (let c = 0; c < orbitalCurves.length; c++) {
        const entry = orbitalCurves[c];
        for (let k = 0; k < 4; k++) {
          const t = (elapsedSec * 0.16 + k * 0.25 + c * 0.07) % 1.0;
          entry.curve.getPointAt(t, scratch.vec3A);
          scratch.quatA.identity();
          scratch.vec3B.set(1, 1, 1);
          scratch.mat4A.compose(scratch.vec3A, scratch.quatA, scratch.vec3B);
          orbPulseInstanced.setMatrixAt(idx, scratch.mat4A);
          idx += 1;
        }
      }
      orbPulseInstanced.instanceMatrix.needsUpdate = true;

      if (state.faultActive) {
        const ringPulse = 1.0 + 0.45 * Math.sin(elapsedSec * 4.5);
        orbFaultRing.scale.setScalar(ringPulse);
      }
    }
  };

  // Camera Presets
  const getOrbitTarget = (preset: CameraPreset, out: THREE.Vector3): void => {
    switch (preset) {
      case 'CUTAWAY':
        out.set(0.5, 0.3, 0.2);
        break;
      case 'GLOBAL':
        // Offset target slightly right so Earth frames dead-center in left viewport when right drawer opens!
        out.set(1.6, 0.0, 0.0);
        break;
      case 'ROV_MACRO':
        out.set(faultPos.x, faultPos.y + 0.95, faultPos.z);
        break;
      case 'SHIP_DECK':
        // Frame CS Rene Descartes A-frame winch, golden umbilical & autonomous AUV-Meridian-04 sonar drone!
        out.set(0.55, 2.75, -2.0);
        break;
    }
  };

  const getCameraTargetPos = (preset: CameraPreset, out: THREE.Vector3): void => {
    switch (preset) {
      case 'CUTAWAY':
        // Tilted Hero 3/4 Bathymetric Ocean-Basin Cutaway framing slab, CS Rene Descartes, Triton ROV-07, AUV & pelagic life
        out.set(18.6, 13.6, 21.4);
        break;
      case 'GLOBAL':
        // Full Orbital Earth framing Red Sea / Africa Cape Bypass / Europe / Indian Ocean with crisp Rayleigh limb
        out.set(16.8, 6.2, 16.4);
        break;
      case 'ROV_MACRO':
        // Dramatic close-up underwater macro beside glowing yellow Triton ROV-07, dual arms, optical splice arc & repeater
        out.set(faultPos.x + 4.4, faultPos.y + 2.4, faultPos.z + 5.2);
        break;
      case 'SHIP_DECK':
        // Hero close-up on CS Rene Descartes A-frame winch & starboard AUV-Meridian-04 multibeam drone
        out.set(6.4, 6.15, 9.6);
        break;
    }
  };

  const getFaultWorldPosition = (out: THREE.Vector3): void => {
    out.copy(faultPos);
  };

  applyState(initialState);

  return {
    cutawayGroup,
    orbitalGroup,
    pickTargets,
    calloutAnchors,
    sunLight,
    hemiLight,
    applyState,
    updateFrame,
    getOrbitTarget,
    getCameraTargetPos,
    getFaultWorldPosition,
  };
}
