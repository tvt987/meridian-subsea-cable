import * as THREE from 'three';
import type { SubseaChoreographyPose } from '../engine/subseaActivityDirector';
import { createVolumetricFieldMaterial, updateVolumetricFieldUniforms } from './glslShaderLibrary';
import type { DisposableRegistry } from './proceduralPbrFoundry';
import { WATER_SURFACE_Y } from './subseaShaders';
import type { StageScratchPool } from './studioStageRuntime';

export interface LivingSubseaActorsRig {
  readonly rootGroup: THREE.Group;
  readonly controlPodGroup: THREE.Group;
  readonly rovGroup: THREE.Group;
  readonly spliceTargetGroup: THREE.Group;
  readonly controlPodAnchorWorld: THREE.Vector3;
  readonly update: (
    dt: number,
    elapsedSec: number,
    pose: SubseaChoreographyPose,
    faultPos: THREE.Vector3,
    faultTangent: THREE.Vector3,
    shipPos: THREE.Vector3,
    shipHeading: number,
    heroCurve: THREE.CatmullRomCurve3,
    secondaryCurves: readonly THREE.CatmullRomCurve3[],
    scratch: StageScratchPool,
    outRovWorldPos: THREE.Vector3,
  ) => void;
}

export interface LivingSubseaSharedMaterials {
  readonly titaniumMat: THREE.MeshStandardMaterial;
  readonly copperMat: THREE.MeshStandardMaterial;
  readonly obsidianMat: THREE.MeshStandardMaterial;
  readonly marineOrangeMat: THREE.MeshStandardMaterial;
  readonly superWhiteMat: THREE.MeshStandardMaterial;
  readonly rovYellowMat: THREE.MeshStandardMaterial;
}

// ---------------------------------------------------------------------------
// Procedural CanvasTexture for Twin Illuminated ROV Telemetry Holo-Screens
// ---------------------------------------------------------------------------

function createRovConsoleScreenTexture(registry: DisposableRegistry): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Deep oceanic console background
    ctx.fillStyle = '#031222';
    ctx.fillRect(0, 0, 256, 160);

    // Subtle sonar grid
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
    ctx.lineWidth = 1;
    for (let x = 16; x < 256; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 12);
      ctx.lineTo(x, 148);
      ctx.stroke();
    }
    for (let y = 20; y < 150; y += 22) {
      ctx.beginPath();
      ctx.moveTo(10, y);
      ctx.lineTo(246, y);
      ctx.stroke();
    }

    // Header bar
    ctx.fillStyle = 'rgba(14, 116, 144, 0.45)';
    ctx.fillRect(8, 8, 240, 24);
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('TRITON ROV-07 // TELEMETRY', 14, 24);

    // OTDR optical trace waveform
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(14, 62);
    ctx.lineTo(74, 72);
    ctx.lineTo(94, 48);
    ctx.lineTo(118, 78);
    ctx.lineTo(176, 86);
    ctx.lineTo(240, 94);
    ctx.stroke();

    // Bathymetry profile curve
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, 126);
    ctx.quadraticCurveTo(85, 102, 134, 132);
    ctx.quadraticCurveTo(188, 144, 242, 114);
    ctx.stroke();

    // Bottom status metrics
    ctx.fillStyle = '#a7f3d0';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('LOSS 0.18 dB/km   DEPTH 2420m', 14, 150);

    // Border frame
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, 248, 152);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return registry.track(tex);
}

// ---------------------------------------------------------------------------
// Streamlined Sculpted Bioluminescent Abyssal Fish Geometry
// ---------------------------------------------------------------------------

function createAbyssalFishGeometry(): THREE.BufferGeometry {
  // Streamlined diamond-fusiform body + dorsal ridge + forked caudal tail aligned along +Z forward
  const verts = new Float32Array([
    // Nose to mid-body (left/right/top/bottom facets)
    0.0, 0.0, 0.24,  -0.065, 0.0, 0.04,  0.0, 0.085, 0.02,
    0.0, 0.0, 0.24,  0.0, 0.085, 0.02,   0.065, 0.0, 0.04,
    0.0, 0.0, 0.24,  0.0, -0.068, 0.03,  -0.065, 0.0, 0.04,
    0.0, 0.0, 0.24,  0.065, 0.0, 0.04,   0.0, -0.068, 0.03,
    // Mid-body to tail peduncle
    -0.065, 0.0, 0.04,  0.0, 0.0, -0.18,  0.0, 0.085, 0.02,
    0.065, 0.0, 0.04,   0.0, 0.085, 0.02, 0.0, 0.0, -0.18,
    -0.065, 0.0, 0.04,  0.0, -0.068, 0.03, 0.0, 0.0, -0.18,
    0.065, 0.0, 0.04,   0.0, 0.0, -0.18,  0.0, -0.068, 0.03,
    // Dorsal fin
    0.0, 0.075, 0.05,   0.0, 0.145, -0.06, 0.0, 0.03, -0.09,
    // Forked caudal tail (upper & lower lobes)
    0.0, 0.0, -0.16,    0.0, 0.115, -0.30, 0.0, 0.015, -0.24,
    0.0, 0.0, -0.16,    0.0, -0.015, -0.24, 0.0, -0.115, -0.30,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Sculpted 3D ROV Pilot Officer & Open-Cutaway Surface Vessel Control Pod
// ---------------------------------------------------------------------------

interface PilotPodRig {
  readonly group: THREE.Group;
  readonly torsoPivot: THREE.Group;
  readonly headPivot: THREE.Group;
  readonly leftArmPivot: THREE.Group;
  readonly rightArmPivot: THREE.Group;
  readonly leftStickPivot: THREE.Group;
  readonly rightStickPivot: THREE.Group;
  readonly clearanceHaloMat: THREE.MeshBasicMaterial;
  readonly consoleGlowMat: THREE.MeshBasicMaterial;
  readonly beaconMat: THREE.MeshBasicMaterial;
  readonly satcomLocalPos: THREE.Vector3;
}

function buildPilotControlPod(
  shared: LivingSubseaSharedMaterials,
  registry: DisposableRegistry,
): PilotPodRig {
  const pod = new THREE.Group();
  pod.name = 'subsea-rov-control-pod';

  // Dedicated expressive pilot & pod materials (ZERO PointLights!)
  const navyJacketMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#152f59',
      roughness: 0.52,
      metalness: 0.08,
      emissive: new THREE.Color('#0a1933'),
      emissiveIntensity: 0.18,
    }),
  );
  const highVisOrangeMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#f97316',
      roughness: 0.36,
      metalness: 0.12,
      emissive: new THREE.Color('#c2410c'),
      emissiveIntensity: 0.28,
    }),
  );
  const reflectiveStripeMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.22,
      metalness: 0.5,
      emissive: new THREE.Color('#cbd5e1'),
      emissiveIntensity: 0.32,
    }),
  );
  const skinMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#f5c7a1',
      roughness: 0.52,
      metalness: 0.02,
      emissive: new THREE.Color('#4a2410'),
      emissiveIntensity: 0.15,
    }),
  );
  const noseSkinMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#ebb58a',
      roughness: 0.54,
      metalness: 0.02,
      emissive: new THREE.Color('#42200e'),
      emissiveIntensity: 0.14,
    }),
  );
  const cheekMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#ee9f86',
      roughness: 0.6,
      metalness: 0.0,
      emissive: new THREE.Color('#4a1c12'),
      emissiveIntensity: 0.12,
    }),
  );
  const hairMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#1f1714',
      roughness: 0.64,
      metalness: 0.08,
    }),
  );
  const scleraMat = registry.track(new THREE.MeshBasicMaterial({ color: '#f8fafc' }));
  const irisMat = registry.track(new THREE.MeshBasicMaterial({ color: '#1b2b48' }));
  const pupilMat = registry.track(new THREE.MeshBasicMaterial({ color: '#090d16' }));
  const catchlightMat = registry.track(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  const smileMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#c9534c',
      roughness: 0.42,
      metalness: 0.0,
      emissive: new THREE.Color('#7f2222'),
      emissiveIntensity: 0.25,
    }),
  );
  const headsetMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.36,
      metalness: 0.62,
    }),
  );
  const headsetLedMat = registry.track(new THREE.MeshBasicMaterial({ color: '#22d3ee' }));
  const trousersMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#0f1f38',
      roughness: 0.65,
      metalness: 0.05,
    }),
  );
  const consoleGlowMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.92,
    }),
  );
  const clearanceHaloMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    }),
  );
  const beaconMat = registry.track(new THREE.MeshBasicMaterial({ color: '#34d399' }));
  const screenTex = createRovConsoleScreenTexture(registry);
  const screenMat = registry.track(
    new THREE.MeshBasicMaterial({
      map: screenTex,
      transparent: true,
      opacity: 0.94,
    }),
  );
  const canopyTintMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#164e63',
      emissive: new THREE.Color('#0891b2'),
      emissiveIntensity: 0.22,
      roughness: 0.14,
      metalness: 0.35,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  // 1. Twin Marine-Orange Catamaran Pontoons & Brushed Titanium Deck
  const pontoonGeo = registry.track(new THREE.CylinderGeometry(0.28, 0.28, 3.0, 12));
  pontoonGeo.rotateX(Math.PI / 2);
  const bowConeGeo = registry.track(new THREE.ConeGeometry(0.28, 0.62, 12));
  bowConeGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const pMesh = new THREE.Mesh(pontoonGeo, shared.marineOrangeMat);
    pMesh.position.set(side * 1.48, 0.08, 0);
    pMesh.castShadow = true;
    const bow = new THREE.Mesh(bowConeGeo, shared.marineOrangeMat);
    bow.position.set(side * 1.48, 0.08, 1.81);
    pod.add(pMesh, bow);
  }

  const deckGeo = registry.track(new THREE.BoxGeometry(3.45, 0.24, 3.05));
  const deck = new THREE.Mesh(deckGeo, shared.obsidianMat);
  deck.position.set(0, 0.26, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  pod.add(deck);

  // Machined titanium deck trim collar + glowing clearance halo ring around pod base
  const deckHaloGeo = registry.track(new THREE.TorusGeometry(1.92, 0.055, 8, 36));
  deckHaloGeo.rotateX(Math.PI / 2);
  const deckHalo = new THREE.Mesh(deckHaloGeo, clearanceHaloMat);
  deckHalo.position.set(0, 0.41, 0.02);
  pod.add(deckHalo);

  // 2. Open-Cutaway Rear Titanium Bridge Arch + Overhead Canopy Visor (100% OPEN FRONT!)
  const pillarGeo = registry.track(new THREE.CylinderGeometry(0.085, 0.105, 3.15, 10));
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(pillarGeo, shared.titaniumMat);
    pillar.position.set(side * 1.52, 1.92, -1.16);
    pillar.rotation.x = 0.08;
    pillar.castShadow = true;
    pod.add(pillar);

    // Low side guard rail (well below waist/arms)
    const railGeo = registry.track(new THREE.BoxGeometry(0.06, 0.07, 2.5));
    const rail = new THREE.Mesh(railGeo, shared.titaniumMat);
    rail.position.set(side * 1.62, 0.88, 0.05);
    pod.add(rail);
  }

  // Rear curved tinted acrylic bulkhead behind pilot (NEVER in front of pilot!)
  const rearGlassGeo = registry.track(
    new THREE.CylinderGeometry(1.66, 1.66, 2.75, 18, 1, true, Math.PI * 0.72, Math.PI * 0.56),
  );
  const rearGlass = new THREE.Mesh(rearGlassGeo, canopyTintMat);
  rearGlass.position.set(0, 1.82, 0.24);
  pod.add(rearGlass);

  // Sleek roof visor arching HIGH above pilot's head (y = 3.55)
  const roofGeo = registry.track(new THREE.BoxGeometry(3.38, 0.14, 1.78));
  const roof = new THREE.Mesh(roofGeo, shared.superWhiteMat);
  roof.position.set(0, 3.48, -0.58);
  roof.castShadow = true;
  pod.add(roof);

  // Overhead clearance light bar along front edge of roof visor
  const roofHaloGeo = registry.track(new THREE.BoxGeometry(3.16, 0.07, 0.09));
  const roofHalo = new THREE.Mesh(roofHaloGeo, clearanceHaloMat);
  roofHalo.position.set(0, 3.44, 0.34);
  pod.add(roofHalo);

  // Roof SATCOM dome & status mast beacon
  const satDomeGeo = registry.track(new THREE.SphereGeometry(0.26, 14, 10));
  const satDome = new THREE.Mesh(satDomeGeo, shared.superWhiteMat);
  satDome.position.set(-0.92, 3.74, -0.78);
  const mastGeo = registry.track(new THREE.CylinderGeometry(0.035, 0.055, 0.78, 8));
  const mast = new THREE.Mesh(mastGeo, shared.titaniumMat);
  mast.position.set(0.95, 3.92, -0.78);
  const beaconGeo = registry.track(new THREE.SphereGeometry(0.095, 10, 8));
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(0.95, 4.35, -0.78);
  pod.add(satDome, mast, beacon);

  // 3. Captain's Marine Helm Seat (behind pilot)
  const seatBaseGeo = registry.track(new THREE.CylinderGeometry(0.24, 0.34, 0.54, 12));
  const seatBase = new THREE.Mesh(seatBaseGeo, shared.titaniumMat);
  seatBase.position.set(0, 0.64, -0.22);
  const seatCushionGeo = registry.track(new THREE.BoxGeometry(0.92, 0.16, 0.78));
  const seatCushion = new THREE.Mesh(seatCushionGeo, shared.obsidianMat);
  seatCushion.position.set(0, 0.94, -0.18);
  const seatBackGeo = registry.track(new THREE.BoxGeometry(0.86, 1.05, 0.14));
  const seatBack = new THREE.Mesh(seatBackGeo, shared.obsidianMat);
  seatBack.position.set(0, 1.54, -0.58);
  seatBack.rotation.x = -0.08;
  pod.add(seatBase, seatCushion, seatBack);

  // 4. Twin Illuminated ROV Joystick Consoles (waist-high so pilot torso & face are 100% open!)
  const deskPedestalGeo = registry.track(new THREE.BoxGeometry(2.26, 0.78, 0.68));
  const deskPedestal = new THREE.Mesh(deskPedestalGeo, shared.obsidianMat);
  deskPedestal.position.set(0, 0.77, 0.78);
  deskPedestal.castShadow = true;
  pod.add(deskPedestal);

  const deskTopGeo = registry.track(new THREE.BoxGeometry(2.54, 0.1, 0.88));
  const deskTop = new THREE.Mesh(deskTopGeo, shared.titaniumMat);
  deskTop.position.set(0, 1.2, 0.74);
  pod.add(deskTop);

  // Illuminated console status strip across front & top rim
  const stripGeo = registry.track(new THREE.BoxGeometry(2.38, 0.06, 0.06));
  const stripFront = new THREE.Mesh(stripGeo, consoleGlowMat);
  stripFront.position.set(0, 1.22, 1.19);
  const stripCenterGeo = registry.track(new THREE.BoxGeometry(0.76, 0.03, 0.42));
  const stripCenter = new THREE.Mesh(stripCenterGeo, consoleGlowMat);
  stripCenter.position.set(0, 1.26, 0.74);
  pod.add(stripFront, stripCenter);

  // Left & Right Illuminated ROV Joystick Assemblies
  const gimbalGeo = registry.track(new THREE.TorusGeometry(0.15, 0.026, 8, 16));
  gimbalGeo.rotateX(Math.PI / 2);
  const shaftGeo = registry.track(new THREE.CylinderGeometry(0.032, 0.044, 0.34, 10));
  const gripCapGeo = registry.track(new THREE.SphereGeometry(0.062, 10, 8));

  const buildJoystick = (xPos: number): THREE.Group => {
    const gimbal = new THREE.Mesh(gimbalGeo, consoleGlowMat);
    gimbal.position.set(xPos, 1.265, 0.72);
    pod.add(gimbal);

    const stickPivot = new THREE.Group();
    stickPivot.position.set(xPos, 1.26, 0.72);
    const shaft = new THREE.Mesh(shaftGeo, shared.obsidianMat);
    shaft.position.y = 0.17;
    const cap = new THREE.Mesh(gripCapGeo, highVisOrangeMat);
    cap.position.y = 0.35;
    stickPivot.add(shaft, cap);
    pod.add(stickPivot);
    return stickPivot;
  };

  const leftStickPivot = buildJoystick(-0.56);
  const rightStickPivot = buildJoystick(0.56);

  // Twin Angled Flanking Telemetry Holo-Screens (left & right wings — generous clearance around pilot!)
  const holoGeo = registry.track(new THREE.PlaneGeometry(0.96, 0.62));
  const holoBackGeo = registry.track(new THREE.BoxGeometry(1.02, 0.68, 0.04));
  for (const side of [-1, 1]) {
    const screenGroup = new THREE.Group();
    screenGroup.position.set(side * 1.38, 1.66, 0.54);
    screenGroup.rotation.y = -side * 0.44;
    screenGroup.rotation.x = -0.08;
    const backing = new THREE.Mesh(holoBackGeo, shared.obsidianMat);
    backing.position.z = -0.025;
    const face = new THREE.Mesh(holoGeo, screenMat);
    screenGroup.add(backing, face);
    pod.add(screenGroup);
  }

  // 5. SCULPTED 3D ROV PILOT OFFICER (Expressive Open Face, Headset, High-Vis Navy Deck Jacket!)
  const pilotRoot = new THREE.Group();
  pilotRoot.name = 'rov-pilot-officer';
  pilotRoot.position.set(0, 0.0, 0.0);
  pod.add(pilotRoot);

  // Seated legs behind console
  const legGeo = registry.track(new THREE.CylinderGeometry(0.145, 0.13, 0.62, 10));
  legGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(legGeo, trousersMat);
    thigh.position.set(side * 0.22, 1.0, 0.14);
    pilotRoot.add(thigh);
  }

  // Animated Torso Pivot (waist)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.08, -0.14);
  pilotRoot.add(torsoPivot);

  // Tailored Navy Offshore Deck Jacket Torso
  const torsoGeo = registry.track(new THREE.CylinderGeometry(0.45, 0.37, 0.88, 16));
  const torsoMesh = new THREE.Mesh(torsoGeo, navyJacketMat);
  torsoMesh.position.set(0, 0.44, 0);
  torsoMesh.scale.set(1.12, 1.0, 0.7);
  torsoMesh.castShadow = true;
  torsoPivot.add(torsoMesh);

  // Rounded marine collar
  const collarGeo = registry.track(new THREE.CylinderGeometry(0.24, 0.32, 0.15, 14));
  const collarMesh = new THREE.Mesh(collarGeo, navyJacketMat);
  collarMesh.position.set(0, 0.9, -0.01);
  torsoPivot.add(collarMesh);

  // High-Vis Safety-Orange Offshore Stripes & Reflective Chest Piping
  const orangeBandGeo = registry.track(new THREE.CylinderGeometry(0.445, 0.425, 0.12, 16));
  const orangeBandHigh = new THREE.Mesh(orangeBandGeo, highVisOrangeMat);
  orangeBandHigh.position.set(0, 0.64, 0.01);
  orangeBandHigh.scale.set(1.13, 1.0, 0.72);
  const orangeBandLow = new THREE.Mesh(orangeBandGeo, highVisOrangeMat);
  orangeBandLow.position.set(0, 0.36, 0.01);
  orangeBandLow.scale.set(1.06, 0.88, 0.71);
  torsoPivot.add(orangeBandHigh, orangeBandLow);

  const silverBandGeo = registry.track(new THREE.CylinderGeometry(0.448, 0.44, 0.042, 16));
  const silverBand = new THREE.Mesh(silverBandGeo, reflectiveStripeMat);
  silverBand.position.set(0, 0.51, 0.015);
  silverBand.scale.set(1.11, 1.0, 0.72);
  torsoPivot.add(silverBand);

  // Vertical High-Vis Shoulder Harness Straps
  const strapGeo = registry.track(new THREE.BoxGeometry(0.12, 0.66, 0.06));
  const shoulderGeo = registry.track(new THREE.SphereGeometry(0.18, 12, 10));
  for (const side of [-1, 1]) {
    const strap = new THREE.Mesh(strapGeo, highVisOrangeMat);
    strap.position.set(side * 0.24, 0.56, 0.3);
    torsoPivot.add(strap);

    const shoulder = new THREE.Mesh(shoulderGeo, highVisOrangeMat);
    shoulder.position.set(side * 0.51, 0.77, 0.02);
    torsoPivot.add(shoulder);
  }

  // Exact point-to-point articulated Left & Right Arms seamlessly clasping the twin joysticks!
  const elbowGeo = registry.track(new THREE.SphereGeometry(0.11, 8, 8));
  const handGeo = registry.track(new THREE.SphereGeometry(0.095, 10, 8));
  const unitY = new THREE.Vector3(0, 1, 0);

  const addLimbSegment = (
    parent: THREE.Group,
    a: THREE.Vector3,
    b: THREE.Vector3,
    rTop: number,
    rBot: number,
    mat: THREE.Material,
  ): void => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const geo = registry.track(new THREE.CylinderGeometry(rTop, rBot, len, 10));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.addVectors(a, b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(unitY, dir.normalize());
    parent.add(mesh);
  };

  const buildPilotArm = (side: -1 | 1): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.52, 0.76, 0.02);

    const pShoulder = new THREE.Vector3(0, 0, 0);
    const pElbow = new THREE.Vector3(side * 0.14, -0.36, 0.34);
    const pCuffStart = new THREE.Vector3(side * 0.07, -0.27, 0.68);
    const pWrist = new THREE.Vector3(side * 0.05, -0.24, 0.78);
    const pHand = new THREE.Vector3(side * 0.04, -0.23, 0.84);

    addLimbSegment(armPivot, pShoulder, pElbow, 0.115, 0.105, navyJacketMat);
    const elbow = new THREE.Mesh(elbowGeo, navyJacketMat);
    elbow.position.copy(pElbow);
    armPivot.add(elbow);

    addLimbSegment(armPivot, pElbow, pCuffStart, 0.102, 0.092, navyJacketMat);
    addLimbSegment(armPivot, pCuffStart, pWrist, 0.095, 0.092, highVisOrangeMat);

    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.copy(pHand);
    armPivot.add(hand);

    torsoPivot.add(armPivot);
    return armPivot;
  };

  const leftArmPivot = buildPilotArm(-1);
  const rightArmPivot = buildPilotArm(1);

  // Neck
  const neckGeo = registry.track(new THREE.CylinderGeometry(0.14, 0.16, 0.24, 12));
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.position.set(0, 1.04, 0.01);
  torsoPivot.add(neckMesh);

  // SCULPTED EXPRESSIVE 3D HEAD (+Z IS STRICTLY OPEN BRIGHT FRONT FACE!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.4, 0.04);
  torsoPivot.add(headPivot);

  const craniumGeo = registry.track(new THREE.SphereGeometry(0.41, 22, 18));
  const cranium = new THREE.Mesh(craniumGeo, skinMat);
  cranium.scale.set(0.95, 1.06, 0.96);
  cranium.castShadow = true;
  headPivot.add(cranium);

  // Sculpted ears
  const earGeo = registry.track(new THREE.SphereGeometry(0.085, 10, 8));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(side * 0.375, -0.01, -0.02);
    ear.scale.set(0.45, 1.15, 0.85);
    headPivot.add(ear);
  }

  // BACK-TILTED HAIR CAP (thetaLength <= 0.46*PI, rotation.x = -0.60, z = -0.095 -> 100% OPEN FOREHEAD & FACE!)
  const hairCapGeo = registry.track(
    new THREE.SphereGeometry(0.435, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.46),
  );
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.position.set(0, 0.055, -0.095);
  hairCap.rotation.x = -0.6;
  headPivot.add(hairCap);

  const hairBackGeo = registry.track(new THREE.SphereGeometry(0.385, 14, 10));
  const hairBack = new THREE.Mesh(hairBackGeo, hairMat);
  hairBack.position.set(0, 0.02, -0.17);
  hairBack.scale.set(0.95, 0.92, 0.7);
  headPivot.add(hairBack);

  // Tailored side-temple hair trim behind ears (strictly clear of forehead & face)
  const templeGeo = registry.track(new THREE.SphereGeometry(0.11, 8, 8));
  for (const side of [-1, 1]) {
    const temple = new THREE.Mesh(templeGeo, hairMat);
    temple.position.set(side * 0.35, 0.14, -0.04);
    temple.scale.set(0.55, 1.2, 0.85);
    headPivot.add(temple);
  }

  // DISTINCT 3D EYES (Balanced Pixar-Scale White Sclera + Dark Iris + Pupil + Bright White Catchlight!)
  const scleraGeo = registry.track(new THREE.SphereGeometry(0.064, 12, 10));
  const irisGeo = registry.track(new THREE.SphereGeometry(0.042, 10, 8));
  const pupilGeo = registry.track(new THREE.SphereGeometry(0.023, 8, 8));
  const catchGeo = registry.track(new THREE.SphereGeometry(0.015, 6, 6));
  const browGeo = registry.track(new THREE.TorusGeometry(0.084, 0.015, 6, 12, Math.PI * 0.66));
  const cheekGeo = registry.track(new THREE.SphereGeometry(0.058, 8, 8));

  for (const side of [-1, 1]) {
    const ex = side * 0.142;
    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.position.set(ex, 0.048, 0.362);
    sclera.scale.set(1.08, 0.96, 0.54);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(ex, 0.048, 0.388);
    iris.scale.set(1.0, 1.0, 0.52);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(ex, 0.048, 0.402);
    pupil.scale.set(1.0, 1.0, 0.5);

    const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
    catchlight.position.set(ex + 0.017, 0.064, 0.412);

    // Arched expressive eyebrow
    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.position.set(ex, 0.106, 0.368);
    brow.rotation.z = Math.PI * 0.17 + side * -0.06;

    // Warm cheek highlight
    const cheek = new THREE.Mesh(cheekGeo, cheekMat);
    cheek.position.set(side * 0.215, -0.055, 0.334);
    cheek.scale.set(1.15, 0.72, 0.42);

    headPivot.add(sclera, iris, pupil, catchlight, brow, cheek);
  }

  // Sculpted Nose
  const noseGeo = registry.track(new THREE.SphereGeometry(0.048, 10, 8));
  const nose = new THREE.Mesh(noseGeo, noseSkinMat);
  nose.position.set(0, -0.032, 0.408);
  nose.scale.set(0.84, 1.15, 0.92);
  headPivot.add(nose);

  // Expressive Open Upturned Smiling Mouth
  const smileGeo = registry.track(new THREE.TorusGeometry(0.095, 0.02, 8, 16, Math.PI * 0.74));
  const smile = new THREE.Mesh(smileGeo, smileMat);
  smile.position.set(0, -0.105, 0.376);
  smile.rotation.z = Math.PI + Math.PI * 0.13;
  headPivot.add(smile);

  const teethGeo = registry.track(new THREE.TorusGeometry(0.072, 0.011, 6, 12, Math.PI * 0.56));
  const teeth = new THREE.Mesh(teethGeo, scleraMat);
  teeth.position.set(0, -0.115, 0.382);
  teeth.rotation.z = Math.PI + Math.PI * 0.22;
  headPivot.add(teeth);

  // Marine Comms Headset (headband behind forehead, earcups + cyan LED rings + side boom mic)
  const headbandGeo = registry.track(new THREE.TorusGeometry(0.452, 0.03, 8, 22, Math.PI * 1.04));
  const headband = new THREE.Mesh(headbandGeo, headsetMat);
  headband.position.set(0, 0.04, -0.04);
  headband.rotation.x = -0.18;
  headPivot.add(headband);

  const earcupGeo = registry.track(new THREE.CylinderGeometry(0.118, 0.118, 0.088, 14));
  earcupGeo.rotateZ(Math.PI / 2);
  const earLedGeo = registry.track(new THREE.TorusGeometry(0.082, 0.016, 6, 14));
  earLedGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    const cup = new THREE.Mesh(earcupGeo, headsetMat);
    cup.position.set(side * 0.435, 0.0, -0.02);
    const led = new THREE.Mesh(earLedGeo, headsetLedMat);
    led.position.set(side * 0.482, 0.0, -0.02);
    headPivot.add(cup, led);
  }

  // Boom microphone neatly angled along left jaw (never covering mouth or nose)
  const boomCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.43, -0.04, 0.0),
    new THREE.Vector3(-0.41, -0.12, 0.22),
    new THREE.Vector3(-0.22, -0.145, 0.345),
  ]);
  const boomGeo = registry.track(new THREE.TubeGeometry(boomCurve, 12, 0.014, 6, false));
  const boomMesh = new THREE.Mesh(boomGeo, headsetMat);
  const micTipGeo = registry.track(new THREE.SphereGeometry(0.028, 8, 8));
  const micTip = new THREE.Mesh(micTipGeo, headsetLedMat);
  micTip.position.set(-0.215, -0.145, 0.35);
  headPivot.add(boomMesh, micTip);

  return {
    group: pod,
    torsoPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftStickPivot,
    rightStickPivot,
    clearanceHaloMat,
    consoleGlowMat,
    beaconMat,
    satcomLocalPos: new THREE.Vector3(-0.92, 3.85, -0.78),
  };
}

// ---------------------------------------------------------------------------
// Animated Deep-Sea Work-Class ROV ("Triton ROV-07")
// ---------------------------------------------------------------------------

interface TritonRovRig {
  readonly group: THREE.Group;
  readonly thrusterRotors: readonly THREE.Group[];
  readonly spotlightMat: THREE.ShaderMaterial;
  readonly leftShoulder: THREE.Group;
  readonly leftElbow: THREE.Group;
  readonly leftJawUpper: THREE.Mesh;
  readonly leftJawLower: THREE.Mesh;
  readonly rightShoulder: THREE.Group;
  readonly rightElbow: THREE.Group;
  readonly rightJawUpper: THREE.Mesh;
  readonly rightJawLower: THREE.Mesh;
  readonly strobeMat: THREE.MeshBasicMaterial;
}

function buildTritonRov07(
  shared: LivingSubseaSharedMaterials,
  registry: DisposableRegistry,
): TritonRovRig {
  const rov = new THREE.Group();
  rov.name = 'triton-rov-07';

  const ledMat = registry.track(new THREE.MeshBasicMaterial({ color: '#e0f7ff' }));
  const bladeMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: new THREE.Color('#0284c7'),
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.65,
    }),
  );
  const strobeMat = registry.track(new THREE.MeshBasicMaterial({ color: '#fbbf24' }));
  const spotlightMat = registry.track(
    createVolumetricFieldMaterial({
      mode: 'streamline-ribbon',
      primaryColorHex: '#06b6d4',
      accentColorHex: '#38bdf8',
      opacity: 0.34,
      additive: true,
    }),
  );

  // 1. Sleek Bright Safety-Yellow Syntactic-Foam Buoyancy Block
  const foamShape = new THREE.Shape();
  foamShape.moveTo(-0.92, -0.82);
  foamShape.lineTo(0.92, -0.82);
  foamShape.lineTo(1.04, 0.42);
  foamShape.lineTo(0.7, 0.98);
  foamShape.lineTo(-0.7, 0.98);
  foamShape.lineTo(-1.04, 0.42);
  foamShape.closePath();

  const foamGeo = registry.track(
    new THREE.ExtrudeGeometry(foamShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    }),
  );
  foamGeo.rotateX(Math.PI / 2);
  const foam = new THREE.Mesh(foamGeo, shared.rovYellowMat);
  foam.position.y = 0.56;
  foam.castShadow = true;
  rov.add(foam);

  // High-contrast dark side trim strips & marine-orange nose accent
  const sideStripeGeo = registry.track(new THREE.BoxGeometry(0.06, 0.12, 1.32));
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(sideStripeGeo, shared.obsidianMat);
    stripe.position.set(side * 1.06, 0.38, -0.05);
    rov.add(stripe);
  }
  const noseGuardGeo = registry.track(new THREE.BoxGeometry(1.18, 0.1, 0.14));
  const noseGuard = new THREE.Mesh(noseGuardGeo, shared.marineOrangeMat);
  noseGuard.position.set(0, 0.36, 1.02);
  rov.add(noseGuard);

  // Tether-management titanium bail + pulsing acoustic beacon strobe
  const bailGeo = registry.track(new THREE.TorusGeometry(0.22, 0.038, 8, 14, Math.PI));
  const bail = new THREE.Mesh(bailGeo, shared.titaniumMat);
  bail.position.set(0, 0.62, -0.14);
  const strobeGeo = registry.track(new THREE.SphereGeometry(0.09, 10, 8));
  const strobe = new THREE.Mesh(strobeGeo, strobeMat);
  strobe.position.set(0.45, 0.66, -0.45);
  rov.add(bail, strobe);

  // 2. Dark Anodized Open-Frame Titanium Instrument Skid & Lower Tubular Runners
  const skidGeo = registry.track(new THREE.BoxGeometry(1.66, 0.44, 1.62));
  const skid = new THREE.Mesh(skidGeo, shared.obsidianMat);
  skid.position.y = -0.02;
  skid.castShadow = true;
  rov.add(skid);

  const runnerGeo = registry.track(new THREE.CylinderGeometry(0.055, 0.055, 1.92, 8));
  runnerGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const runner = new THREE.Mesh(runnerGeo, shared.titaniumMat);
    runner.position.set(side * 0.78, -0.34, 0.05);
    rov.add(runner);
  }

  // 3. Four Vectored Ducted Thrusters with Actively Spinning 4-Bladed Rotors
  const ductGeo = registry.track(new THREE.TorusGeometry(0.22, 0.052, 8, 16));
  const hubGeo = registry.track(new THREE.CylinderGeometry(0.048, 0.048, 0.09, 8));
  hubGeo.rotateX(Math.PI / 2);
  const bladeGeo = registry.track(new THREE.BoxGeometry(0.32, 0.065, 0.018));

  const thrusterSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
    [-0.56, 0.08, -0.96, 0.0], // Stern port main thruster
    [0.56, 0.08, -0.96, 0.0], // Stern starboard main thruster
    [-1.06, 0.1, 0.42, 0.54], // Forward port vectored thruster
    [1.06, 0.1, 0.42, -0.54], // Forward starboard vectored thruster
  ];

  const thrusterRotors: THREE.Group[] = [];
  for (const [x, y, z, ry] of thrusterSpecs) {
    const tMount = new THREE.Group();
    tMount.position.set(x, y, z);
    tMount.rotation.y = ry;

    const duct = new THREE.Mesh(ductGeo, shared.titaniumMat);
    tMount.add(duct);

    const rotor = new THREE.Group();
    const hub = new THREE.Mesh(hubGeo, shared.marineOrangeMat);
    const bladeA = new THREE.Mesh(bladeGeo, bladeMat);
    const bladeB = new THREE.Mesh(bladeGeo, bladeMat);
    bladeB.rotation.z = Math.PI / 2;
    rotor.add(hub, bladeA, bladeB);
    tMount.add(rotor);

    rov.add(tMount);
    thrusterRotors.push(rotor);
  }

  // 4. Twin Forward LED Floodlamps + Glowing Cyan Volumetric Twin Light Cones
  const lampRingGeo = registry.track(new THREE.CylinderGeometry(0.11, 0.12, 0.12, 12));
  lampRingGeo.rotateX(Math.PI / 2);
  const lampLensGeo = registry.track(new THREE.SphereGeometry(0.095, 10, 8));
  const coneGeo = registry.track(new THREE.ConeGeometry(1.18, 3.55, 16, 1, true));
  // Shift cone apex cleanly to origin so spotlight flares out smoothly from headlamp lens!
  coneGeo.translate(0, -1.775, 0);

  for (const side of [-1, 1]) {
    const housing = new THREE.Mesh(lampRingGeo, shared.titaniumMat);
    housing.position.set(side * 0.52, 0.14, 0.94);
    const lens = new THREE.Mesh(lampLensGeo, ledMat);
    lens.position.set(side * 0.52, 0.14, 0.99);
    const cone = new THREE.Mesh(coneGeo, spotlightMat);
    cone.position.set(side * 0.52, 0.12, 1.0);
    cone.rotation.x = -0.92; // shines forward (+Z) and downward (-Y) onto repeater & seabed!
    cone.rotation.z = -side * 0.1;
    cone.renderOrder = 3;
    rov.add(housing, lens, cone);
  }

  // 5. Dual Articulated Titanium Manipulator Arms & Hydraulic Repair Claws
  const upperArmGeo = registry.track(new THREE.CylinderGeometry(0.052, 0.06, 0.72, 8));
  upperArmGeo.translate(0, -0.36, 0);
  const actuatorGeo = registry.track(new THREE.CylinderGeometry(0.028, 0.028, 0.42, 6));
  actuatorGeo.translate(0, -0.21, 0);
  const jointGeo = registry.track(new THREE.SphereGeometry(0.072, 8, 8));
  const forearmGeo = registry.track(new THREE.CylinderGeometry(0.044, 0.052, 0.68, 8));
  forearmGeo.translate(0, -0.34, 0);
  const jawGeo = registry.track(new THREE.BoxGeometry(0.055, 0.28, 0.085));
  jawGeo.translate(0, -0.14, 0);

  const buildManipulator = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.56, -0.22, 0.74);

    const shoulderJoint = new THREE.Mesh(jointGeo, shared.marineOrangeMat);
    const upperArm = new THREE.Mesh(upperArmGeo, shared.titaniumMat);
    const piston = new THREE.Mesh(actuatorGeo, shared.marineOrangeMat);
    piston.position.set(0, -0.05, 0.065);
    shoulder.add(shoulderJoint, upperArm, piston);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.72, 0);
    const elbowJoint = new THREE.Mesh(jointGeo, shared.marineOrangeMat);
    const forearm = new THREE.Mesh(forearmGeo, shared.titaniumMat);
    elbow.add(elbowJoint, forearm);

    const wrist = new THREE.Group();
    wrist.position.set(0, -0.68, 0);
    const wristCollar = new THREE.Mesh(jointGeo, shared.obsidianMat);
    const jawUpper = new THREE.Mesh(jawGeo, shared.titaniumMat);
    jawUpper.position.set(0, -0.02, 0.045);
    const jawLower = new THREE.Mesh(jawGeo, shared.titaniumMat);
    jawLower.position.set(0, -0.02, -0.045);
    wrist.add(wristCollar, jawUpper, jawLower);
    elbow.add(wrist);

    shoulder.add(elbow);
    rov.add(shoulder);
    return { shoulder, elbow, jawUpper, jawLower };
  };

  const leftArm = buildManipulator(-1);
  const rightArm = buildManipulator(1);

  return {
    group: rov,
    thrusterRotors,
    spotlightMat,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    leftJawUpper: leftArm.jawUpper,
    leftJawLower: leftArm.jawLower,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    rightJawUpper: rightArm.jawUpper,
    rightJawLower: rightArm.jawLower,
    strobeMat,
  };
}

// ---------------------------------------------------------------------------
// Main Modular Living Subsea Actors Builder
// ---------------------------------------------------------------------------

export function buildLivingSubseaActors(
  shared: LivingSubseaSharedMaterials,
  registry: DisposableRegistry,
): LivingSubseaActorsRig {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'meridian-living-subsea-actors';

  // 1. Surface Vessel ROV Control Pod + Sculpted 3D Pilot Officer
  const pilotPod = buildPilotControlPod(shared, registry);
  // Placed cleanly on the right pelagic surface shelf overlooking the Red Sea trench & ROV
  const podBasePos = new THREE.Vector3(9.45, WATER_SURFACE_Y + 0.04, 2.35);
  const podBaseYaw = 0.42;
  pilotPod.group.position.copy(podBasePos);
  pilotPod.group.rotation.y = podBaseYaw;
  rootGroup.add(pilotPod.group);

  // 2. Upgraded Deep-Sea Work-Class ROV ("Triton ROV-07")
  const triton = buildTritonRov07(shared, registry);
  rootGroup.add(triton.group);

  // 3. Target Spliceable Optical Repeater + Cyan-Gold Fusion Splice Arc + Emerald Clearance Halo
  const spliceTargetGroup = new THREE.Group();
  spliceTargetGroup.name = 'active-splice-repeater-node';
  rootGroup.add(spliceTargetGroup);

  const targetBodyGeo = registry.track(new THREE.CylinderGeometry(0.28, 0.28, 1.36, 14));
  targetBodyGeo.rotateX(Math.PI / 2);
  const targetBody = new THREE.Mesh(targetBodyGeo, shared.titaniumMat);
  targetBody.castShadow = true;
  const endConeGeo = registry.track(new THREE.ConeGeometry(0.28, 0.42, 14));
  endConeGeo.rotateX(Math.PI / 2);
  const coneF = new THREE.Mesh(endConeGeo, shared.copperMat);
  coneF.position.z = 0.89;
  const coneB = new THREE.Mesh(endConeGeo, shared.copperMat);
  coneB.rotation.y = Math.PI;
  coneB.position.z = -0.89;
  spliceTargetGroup.add(targetBody, coneF, coneB);

  // Optical Fusion Splice Arc Assembly (ZERO PointLights — blazing unobstructed cyan-gold weld arc!)
  const spliceArcGroup = new THREE.Group();
  spliceArcGroup.position.set(0, 0.56, 0);
  spliceTargetGroup.add(spliceArcGroup);

  const arcCoreGeo = registry.track(new THREE.OctahedronGeometry(0.46, 1));
  const arcCoreMat = registry.track(new THREE.MeshBasicMaterial({ color: '#fef08a' }));
  const arcCore = new THREE.Mesh(arcCoreGeo, arcCoreMat);
  arcCore.renderOrder = 5;

  const arcHaloGeo = registry.track(new THREE.SphereGeometry(0.95, 16, 12));
  const arcHaloMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const arcHalo = new THREE.Mesh(arcHaloGeo, arcHaloMat);
  arcHalo.renderOrder = 5;

  const arcRingOuterGeo = registry.track(new THREE.TorusGeometry(1.32, 0.085, 8, 28));
  const arcRingInnerGeo = registry.track(new THREE.TorusGeometry(0.92, 0.072, 8, 24));
  const arcRingCyanMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    }),
  );
  const arcRingGoldMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
    }),
  );
  const arcRingA = new THREE.Mesh(arcRingOuterGeo, arcRingGoldMat);
  arcRingA.renderOrder = 5;
  const arcRingB = new THREE.Mesh(arcRingInnerGeo, arcRingCyanMat);
  arcRingB.rotation.x = Math.PI / 2;
  arcRingB.renderOrder = 5;

  const sparkGeo = registry.track(new THREE.OctahedronGeometry(0.15, 0));
  const weldSparks: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const sp = new THREE.Mesh(sparkGeo, i % 2 === 0 ? arcRingGoldMat : arcRingCyanMat);
    sp.renderOrder = 5;
    spliceArcGroup.add(sp);
    weldSparks.push(sp);
  }
  spliceArcGroup.add(arcCore, arcHalo, arcRingA, arcRingB);

  // Radiant Emerald Clearance Halo around Repaired Optical Repeater (Phase 3/4)
  const repeaterHaloGroup = new THREE.Group();
  repeaterHaloGroup.position.set(0, 0.22, 0);
  spliceTargetGroup.add(repeaterHaloGroup);

  const repHaloOuterGeo = registry.track(new THREE.RingGeometry(1.05, 1.38, 32));
  repHaloOuterGeo.rotateX(-Math.PI / 2);
  const repHaloInnerGeo = registry.track(new THREE.TorusGeometry(0.88, 0.058, 8, 28));
  repHaloInnerGeo.rotateX(Math.PI / 2);
  const repHaloMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const repHaloOuter = new THREE.Mesh(repHaloOuterGeo, repHaloMat);
  repHaloOuter.renderOrder = 5;
  const repHaloInner = new THREE.Mesh(repHaloInnerGeo, repHaloMat);
  repHaloInner.position.y = 0.28;
  repHaloInner.renderOrder = 5;
  repeaterHaloGroup.add(repHaloOuter, repHaloInner);

  // 4. High-Speed Emerald Optical-Signal Packets Racing Along Armored Subsea Fiber (1 draw call!)
  const packetCount = 32;
  const packetGeo = registry.track(new THREE.CapsuleGeometry(0.11, 0.72, 4, 8));
  const packetMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const packetInstanced = new THREE.InstancedMesh(packetGeo, packetMat, packetCount);
  packetInstanced.renderOrder = 5;
  rootGroup.add(packetInstanced);

  // 5. Bioluminescent Abyssal Fish School Gliding Calmly Past (1 draw call — luminous electric aqua!)
  const fishCount = 18;
  const fishGeo = registry.track(createAbyssalFishGeometry());
  const fishMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.DoubleSide,
    }),
  );
  const fishInstanced = new THREE.InstancedMesh(fishGeo, fishMat, fishCount);
  const fishColA = new THREE.Color('#5eead4');
  const fishColB = new THREE.Color('#38bdf8');
  const fishColC = new THREE.Color('#a7f3d0');
  for (let i = 0; i < fishCount; i++) {
    fishInstanced.setColorAt(i, i % 3 === 0 ? fishColA : i % 3 === 1 ? fishColB : fishColC);
  }
  if (fishInstanced.instanceColor) fishInstanced.instanceColor.needsUpdate = true;
  rootGroup.add(fishInstanced);

  // 6. Telemetry Uplink Arc linking Surface ROV Control Pod <-> CS Rene Descartes
  const uplinkMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  let uplinkMesh: THREE.Mesh | null = null;
  let lastUplinkSig = '';
  registry.track({
    dispose: () => {
      if (uplinkMesh) {
        uplinkMesh.geometry.dispose();
        uplinkMesh = null;
      }
    },
  });

  // Pre-allocated zero-allocation scratch objects for update()
  const upAxis = new THREE.Vector3(0, 1, 0);
  const forwardAxis = new THREE.Vector3(0, 0, 1);
  const tmpColor = new THREE.Color();
  const colorCyan = new THREE.Color('#22d3ee');
  const colorGold = new THREE.Color('#fbbf24');
  const colorEmerald = new THREE.Color('#34d399');
  const colorBrightEmerald = new THREE.Color('#6ee7b7');
  const tmpVec = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpPodSatWorld = new THREE.Vector3();
  const tmpShipMastWorld = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();
  const tmpUplinkPts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const controlPodAnchorWorld = new THREE.Vector3(podBasePos.x, podBasePos.y + 2.2, podBasePos.z);

  const rebuildUplinkIfDirty = (shipPos: THREE.Vector3, shipHeading: number, podY: number): void => {
    const sig = `${shipPos.x.toFixed(1)},${shipPos.z.toFixed(1)},${shipHeading.toFixed(2)}`;
    if (sig === lastUplinkSig && uplinkMesh) return;
    lastUplinkSig = sig;

    const sinP = Math.sin(podBaseYaw);
    const cosP = Math.cos(podBaseYaw);
    tmpPodSatWorld.set(
      podBasePos.x + pilotPod.satcomLocalPos.x * cosP + pilotPod.satcomLocalPos.z * sinP,
      podY + pilotPod.satcomLocalPos.y,
      podBasePos.z - pilotPod.satcomLocalPos.x * sinP + pilotPod.satcomLocalPos.z * cosP,
    );

    const sinS = Math.sin(shipHeading);
    const cosS = Math.cos(shipHeading);
    tmpShipMastWorld.set(
      shipPos.x + 1.05 * sinS,
      WATER_SURFACE_Y + 2.55,
      shipPos.z + 1.05 * cosS,
    );

    tmpMid.lerpVectors(tmpPodSatWorld, tmpShipMastWorld, 0.5);
    tmpMid.y += 1.45;

    tmpUplinkPts[0].copy(tmpPodSatWorld);
    tmpUplinkPts[1].copy(tmpMid);
    tmpUplinkPts[2].copy(tmpShipMastWorld);
    const nextGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tmpUplinkPts), 22, 0.035, 6, false);
    if (uplinkMesh) {
      uplinkMesh.geometry.dispose();
      uplinkMesh.geometry = nextGeo;
    } else {
      uplinkMesh = new THREE.Mesh(nextGeo, uplinkMat);
      rootGroup.add(uplinkMesh);
    }
  };

  // Pre-seed per-fish deterministic orbit offsets (zero allocations in rAF!)
  const fishPhaseOffsets = new Float32Array(fishCount);
  const fishRadialOffsets = new Float32Array(fishCount);
  const fishHeightOffsets = new Float32Array(fishCount);
  const fishScales = new Float32Array(fishCount);
  for (let i = 0; i < fishCount; i++) {
    fishPhaseOffsets[i] = i * 0.14 + ((i * 19) % 7) * 0.03;
    fishRadialOffsets[i] = ((i % 5) - 2) * 0.42;
    fishHeightOffsets[i] = (((i * 3) % 5) - 2) * 0.28;
    fishScales[i] = 1.85 + (i % 4) * 0.26;
  }

  let thrusterAngle = 0;

  const update = (
    dt: number,
    elapsedSec: number,
    pose: SubseaChoreographyPose,
    faultPos: THREE.Vector3,
    faultTangent: THREE.Vector3,
    shipPos: THREE.Vector3,
    shipHeading: number,
    heroCurve: THREE.CatmullRomCurve3,
    secondaryCurves: readonly THREE.CatmullRomCurve3[],
    scratch: StageScratchPool,
    outRovWorldPos: THREE.Vector3,
  ): void => {
    // 1. Animate Surface ROV Control Pod buoyant swell & Pilot Officer!
    const podSwellY = Math.sin(elapsedSec * 1.45 + 0.8) * 0.075;
    pilotPod.group.position.set(podBasePos.x, podBasePos.y + podSwellY, podBasePos.z);
    pilotPod.group.rotation.set(
      Math.cos(elapsedSec * 1.15) * 0.018,
      podBaseYaw,
      Math.sin(elapsedSec * 1.3) * 0.022,
    );
    controlPodAnchorWorld.set(podBasePos.x, podBasePos.y + 2.25 + podSwellY, podBasePos.z);

    // Pilot breathing, lean, head scan & twin-arm joystick choreography
    pilotPod.torsoPivot.position.y = 1.08 + pose.pilotTorsoBreath * 0.026;
    pilotPod.torsoPivot.rotation.x = pose.pilotTorsoLean;
    pilotPod.headPivot.rotation.set(
      pose.pilotHeadPitch,
      pose.pilotHeadYaw,
      Math.sin(elapsedSec * 0.7) * 0.03,
    );

    pilotPod.leftStickPivot.rotation.set(pose.pilotJoystickLeftZ, 0, -pose.pilotJoystickLeftX);
    pilotPod.rightStickPivot.rotation.set(pose.pilotJoystickRightZ, 0, -pose.pilotJoystickRightX);

    pilotPod.leftArmPivot.rotation.set(
      pose.pilotJoystickLeftZ * 0.35,
      pose.pilotJoystickLeftX * 0.28,
      0,
    );
    pilotPod.rightArmPivot.rotation.set(
      pose.pilotJoystickRightZ * 0.35,
      pose.pilotJoystickRightX * 0.28,
      0,
    );

    // Console & Clearance Halo lighting transitions (ZERO PointLights!)
    tmpColor.set(pose.consoleAccentHex);
    pilotPod.consoleGlowMat.color.copy(tmpColor);
    pilotPod.beaconMat.color.copy(tmpColor);
    uplinkMat.color.copy(tmpColor);
    uplinkMat.opacity = 0.42 + pose.otdrPulseIntensity * 0.35;

    if (pose.emeraldClearanceHalo > 0.05) {
      pilotPod.clearanceHaloMat.color.copy(colorEmerald).lerp(colorBrightEmerald, 0.35);
      pilotPod.clearanceHaloMat.opacity = 0.38 + pose.emeraldClearanceHalo * 0.6;
    } else {
      pilotPod.clearanceHaloMat.color.copy(tmpColor);
      pilotPod.clearanceHaloMat.opacity = 0.35 + Math.sin(elapsedSec * 3.0) * 0.1;
    }

    rebuildUplinkIfDirty(shipPos, shipHeading, podBasePos.y);

    // 2. Position Target Optical Repeater Node along hero Bab el-Mandeb cable
    spliceTargetGroup.position.copy(faultPos);
    spliceTargetGroup.position.y += 0.14;
    tmpQuat.setFromUnitVectors(forwardAxis, faultTangent);
    spliceTargetGroup.quaternion.copy(tmpQuat);

    // 3. Position & Animate Deep-Sea Triton ROV-07 along Umbilical Descent Corridor
    // Offset slightly back-left from faultPos so dual claws reach FORWARD into unobstructed view of splice arc!
    const rovTopY = WATER_SURFACE_Y - 1.25;
    const rovSpliceY = faultPos.y + 1.46;
    const depth = pose.rovDepthFraction;
    const workTargetX = faultPos.x - 0.72;
    const workTargetZ = faultPos.z - 0.88;
    const rx = shipPos.x + (workTargetX - shipPos.x) * depth + pose.rovLateralTrim;
    const ry = rovTopY + (rovSpliceY - rovTopY) * depth + Math.sin(elapsedSec * 2.2) * 0.065;
    const rz = shipPos.z + (workTargetZ - shipPos.z) * depth - 0.45 * (1 - depth);

    outRovWorldPos.set(rx, ry, rz);
    triton.group.position.copy(outRovWorldPos);

    // Keep ROV facing cleanly forward toward the faulted optical repeater & splice arc
    const rovYaw = Math.atan2(faultPos.x - rx, faultPos.z - rz);
    triton.group.rotation.set(
      pose.phase === 'CABLE_SPLICE' ? 0.14 : Math.sin(elapsedSec * 1.4) * 0.03,
      rovYaw,
      Math.cos(elapsedSec * 1.2) * 0.03,
    );

    // Spin all 4 ducted thruster propellers smoothly
    thrusterAngle += dt * pose.thrusterRpmRadPerSec;
    for (let i = 0; i < triton.thrusterRotors.length; i++) {
      triton.thrusterRotors[i].rotation.z = thrusterAngle * (i % 2 === 0 ? 1 : -1);
    }

    // Animate volumetric twin cyan spotlights & strobe beacon (soften haze slightly during Cable Splice so golden weld arc pops!)
    updateVolumetricFieldUniforms(triton.spotlightMat, elapsedSec * 1.35);
    const beamAlpha = pose.phase === 'CABLE_SPLICE' ? 0.24 : 0.36;
    triton.spotlightMat.uniforms.uOpacity.value = beamAlpha * pose.spotlightIntensity;
    triton.strobeMat.color.copy(
      pose.phase === 'LINK_LIVE'
        ? colorEmerald
        : Math.sin(elapsedSec * 6.5) > 0
          ? colorGold
          : colorCyan,
    );

    // Articulate dual titanium manipulator arms & hydraulic repair claws
    const reach = pose.armReach;
    const grip = pose.clawGrip;
    const shoulderPitch = -0.32 - reach * 0.52;
    const shoulderInward = 0.12 + reach * 0.24;
    const elbowFlex = 0.24 + reach * 0.42;
    const jawAngle = 0.46 - grip * 0.34;

    triton.leftShoulder.rotation.set(shoulderPitch, 0, shoulderInward);
    triton.leftElbow.rotation.set(elbowFlex, 0, 0.18 * reach);
    triton.leftJawUpper.rotation.x = -jawAngle;
    triton.leftJawLower.rotation.x = jawAngle;

    triton.rightShoulder.rotation.set(shoulderPitch, 0, -shoulderInward);
    triton.rightElbow.rotation.set(elbowFlex, 0, -0.18 * reach);
    triton.rightJawUpper.rotation.x = -jawAngle;
    triton.rightJawLower.rotation.x = jawAngle;

    // 4. Optical Fusion Splice Laser Arc (Phase 2: Cable Splice)
    const arcVis = pose.spliceArcIntensity > 0.02;
    spliceArcGroup.visible = arcVis;
    if (arcVis) {
      const pulse = 0.92 + 0.32 * Math.sin(elapsedSec * 18.0);
      arcCore.scale.setScalar(pulse * pose.spliceArcIntensity);
      arcHalo.scale.setScalar((0.96 + 0.24 * Math.cos(elapsedSec * 12.0)) * pose.spliceArcIntensity);
      arcHaloMat.opacity = 0.64 * pose.spliceArcIntensity;
      arcRingA.rotation.z = elapsedSec * 5.2;
      arcRingA.rotation.x = Math.sin(elapsedSec * 3.1) * 0.55;
      arcRingB.rotation.y = -elapsedSec * 4.6;
      arcRingB.rotation.z = Math.cos(elapsedSec * 2.7) * 0.45;

      for (let i = 0; i < weldSparks.length; i++) {
        const a = elapsedSec * 6.5 + i * ((Math.PI * 2) / weldSparks.length);
        const rad = 0.62 + ((elapsedSec * 2.1 + i * 0.31) % 0.95);
        weldSparks[i].position.set(
          Math.cos(a) * rad,
          Math.sin(a * 1.4) * 0.42 + 0.24,
          Math.sin(a) * rad,
        );
        weldSparks[i].scale.setScalar(0.85 + 0.45 * Math.sin(elapsedSec * 14 + i));
      }
    }

    // 5. Radiant Emerald Clearance Halo on Repaired Optical Repeater (Phase 3/4)
    const haloAlpha = pose.emeraldClearanceHalo;
    repeaterHaloGroup.visible = haloAlpha > 0.03;
    if (repeaterHaloGroup.visible) {
      repHaloMat.opacity = 0.78 * haloAlpha;
      const haloScale = 0.94 + 0.14 * Math.sin(elapsedSec * 3.6);
      repHaloOuter.scale.setScalar(haloScale);
      repHaloInner.position.y = 0.24 + Math.sin(elapsedSec * 2.8) * 0.09;
      repHaloInner.rotation.z = elapsedSec * 1.6;
    }

    // 6. High-Speed Emerald Optical-Signal Packets Racing Along Armored Subsea Fiber!
    packetMat.opacity = 0.35 + pose.otdrPulseIntensity * 0.62;
    const heroPacketCount = 20;
    for (let i = 0; i < packetCount; i++) {
      let curve: THREE.CatmullRomCurve3;
      let u: number;
      if (i < heroPacketCount) {
        curve = heroCurve;
        const rawT = (elapsedSec * pose.otdrPulseSpeed + i / heroPacketCount) % 1.0;
        // During ROV_DIVE (cable still severed), packets bounce back before fault; once spliced, race full length!
        if (pose.phase === 'ROV_DIVE') {
          const leg = (rawT * 2) % 2;
          u = leg < 1 ? leg * 0.33 : (2 - leg) * 0.33;
        } else {
          u = rawT;
        }
      } else {
        const secIdx = (i - heroPacketCount) % Math.max(1, secondaryCurves.length);
        curve = secondaryCurves[secIdx] ?? heroCurve;
        u = (elapsedSec * (pose.otdrPulseSpeed * 0.72) + i * 0.27) % 1.0;
      }

      const clampedU = Math.max(0.01, Math.min(0.99, u));
      curve.getPointAt(clampedU, tmpVec);
      curve.getTangentAt(clampedU, tmpTan).normalize();
      tmpVec.y += 0.06;

      scratch.quatA.setFromUnitVectors(upAxis, tmpTan);
      const lenScale = pose.phase === 'OTDR_PING' ? 1.55 : pose.phase === 'LINK_LIVE' ? 1.25 : 0.9;
      scratch.vec3B.set(1.0, lenScale, 1.0);
      scratch.mat4A.compose(tmpVec, scratch.quatA, scratch.vec3B);
      packetInstanced.setMatrixAt(i, scratch.mat4A);

      if (pose.phase === 'OTDR_PING') {
        packetInstanced.setColorAt(i, i % 3 === 0 ? colorBrightEmerald : colorEmerald);
      } else if (pose.phase === 'LINK_LIVE') {
        packetInstanced.setColorAt(i, i % 2 === 0 ? colorEmerald : colorCyan);
      } else if (pose.phase === 'CABLE_SPLICE') {
        packetInstanced.setColorAt(i, i % 2 === 0 ? colorGold : colorCyan);
      } else {
        packetInstanced.setColorAt(i, colorCyan);
      }
    }
    packetInstanced.instanceMatrix.needsUpdate = true;
    if (packetInstanced.instanceColor) packetInstanced.instanceColor.needsUpdate = true;

    // 7. Bioluminescent Abyssal Fish School Gliding Smoothly Through Deep-Cobalt Mid-Water Basin
    for (let i = 0; i < fishCount; i++) {
      const t = elapsedSec * 0.36 + 0.9 - fishPhaseOffsets[i];
      const rOff = fishRadialOffsets[i];
      const hOff = fishHeightOffsets[i];

      // Graceful curved ribbon schooling across dark-cobalt foreground water column
      const fx = Math.sin(t) * (5.6 + rOff) - 5.2;
      const fz = Math.cos(t * 1.4) * (2.9 + rOff * 0.4) + 4.8;
      const fy = 1.95 + Math.sin(t * 1.5 + i * 0.35) * 0.55 + hOff;

      // Analytical velocity tangent for crisp swimming heading
      const vx = Math.cos(t) * (5.6 + rOff);
      const vz = -Math.sin(t * 1.4) * 1.4 * (2.9 + rOff * 0.4);
      const vy = Math.cos(t * 1.5 + i * 0.35) * 0.55 * 1.5;

      const heading = Math.atan2(vx, vz) + Math.sin(elapsedSec * 5.8 + i * 1.7) * 0.09;
      const pitch = -Math.atan2(vy, Math.hypot(vx, vz) + 0.001) * 0.55;

      scratch.vec3A.set(fx, fy, fz);
      tmpEuler.set(pitch, heading, Math.sin(elapsedSec * 4.2 + i) * 0.08, 'YXZ');
      scratch.quatA.setFromEuler(tmpEuler);
      const s = fishScales[i];
      scratch.vec3B.set(s, s, s);
      scratch.mat4A.compose(scratch.vec3A, scratch.quatA, scratch.vec3B);
      fishInstanced.setMatrixAt(i, scratch.mat4A);
    }
    fishInstanced.instanceMatrix.needsUpdate = true;
  };

  return {
    rootGroup,
    controlPodGroup: pilotPod.group,
    rovGroup: triton.group,
    spliceTargetGroup,
    controlPodAnchorWorld,
    update,
  };
}
