import * as THREE from 'three';
import type { SubseaChoreographyPose } from '../engine/subseaActivityDirector';
import { createVolumetricFieldMaterial, updateVolumetricFieldUniforms } from './glslShaderLibrary';
import type { DisposableRegistry } from './proceduralPbrFoundry';
import { sampleBathymetryWorldY, WATER_SURFACE_Y } from './subseaShaders';
import type { StageScratchPool } from './studioStageRuntime';

export interface LivingSubseaActorsRig {
  readonly rootGroup: THREE.Group;
  readonly rovGroup: THREE.Group;
  readonly auvGroup: THREE.Group;
  readonly mantaGroup: THREE.Group;
  readonly spliceTargetGroup: THREE.Group;
  readonly auvAnchorWorld: THREE.Vector3;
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
// Primary Non-Human Actor #1: Upgraded Dual-Arm Work-Class ROV ("Triton ROV-07")
// ---------------------------------------------------------------------------

interface TritonRovRig {
  readonly group: THREE.Group;
  readonly thrusterRotors: readonly THREE.Group[];
  readonly thrusterOrigins: ReadonlyArray<readonly [number, number, number, number]>;
  readonly cavitationInstanced: THREE.InstancedMesh;
  readonly cavitationMat: THREE.MeshBasicMaterial;
  readonly spotlightMat: THREE.ShaderMaterial;
  readonly leftShoulder: THREE.Group;
  readonly leftElbow: THREE.Group;
  readonly leftWrist: THREE.Group;
  readonly leftJawUpper: THREE.Mesh;
  readonly leftJawLower: THREE.Mesh;
  readonly rightShoulder: THREE.Group;
  readonly rightElbow: THREE.Group;
  readonly rightWrist: THREE.Group;
  readonly rightJawUpper: THREE.Mesh;
  readonly rightJawLower: THREE.Mesh;
  readonly laserEmitterMat: THREE.MeshBasicMaterial;
  readonly strobeMat: THREE.MeshBasicMaterial;
}

const ROV_VORTEX_PER_THRUSTER = 6;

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
      emissiveIntensity: 0.48,
      roughness: 0.25,
      metalness: 0.68,
    }),
  );
  const strobeMat = registry.track(new THREE.MeshBasicMaterial({ color: '#fbbf24' }));
  const laserEmitterMat = registry.track(new THREE.MeshBasicMaterial({ color: '#22d3ee' }));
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

  // Tether-management titanium bail + forward stereo camera bar + pulsing acoustic strobe
  const bailGeo = registry.track(new THREE.TorusGeometry(0.22, 0.038, 8, 14, Math.PI));
  const bail = new THREE.Mesh(bailGeo, shared.titaniumMat);
  bail.position.set(0, 0.62, -0.14);
  const strobeGeo = registry.track(new THREE.SphereGeometry(0.09, 10, 8));
  const strobe = new THREE.Mesh(strobeGeo, strobeMat);
  strobe.position.set(0.45, 0.66, -0.45);
  const camPodGeo = registry.track(new THREE.CylinderGeometry(0.09, 0.09, 0.34, 10));
  camPodGeo.rotateZ(Math.PI / 2);
  const camPod = new THREE.Mesh(camPodGeo, shared.obsidianMat);
  camPod.position.set(0, 0.14, 0.92);
  const camLensGeo = registry.track(new THREE.SphereGeometry(0.062, 8, 8));
  const camLens = new THREE.Mesh(camLensGeo, laserEmitterMat);
  camLens.position.set(0, 0.14, 0.99);
  rov.add(bail, strobe, camPod, camLens);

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

  const thrusterOrigins: ReadonlyArray<readonly [number, number, number, number]> = [
    [-0.56, 0.08, -0.96, 0.0], // Stern port main thruster
    [0.56, 0.08, -0.96, 0.0], // Stern starboard main thruster
    [-1.06, 0.1, 0.42, 0.54], // Forward port vectored thruster
    [1.06, 0.1, 0.42, -0.54], // Forward starboard vectored thruster
  ];

  const thrusterRotors: THREE.Group[] = [];
  for (const [x, y, z, ry] of thrusterOrigins) {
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

  // Animated Thruster Cavitation Vortex Rings (1 InstancedMesh = 1 draw call, zero-alloc in rAF!)
  const cavitationGeo = registry.track(new THREE.TorusGeometry(0.16, 0.022, 6, 14));
  const cavitationMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const cavitationInstanced = new THREE.InstancedMesh(
    cavitationGeo,
    cavitationMat,
    thrusterOrigins.length * ROV_VORTEX_PER_THRUSTER,
  );
  cavitationInstanced.renderOrder = 4;
  rov.add(cavitationInstanced);

  // 4. Twin Forward LED Floodlamps + Glowing Cyan Volumetric Twin Light Cones
  const lampRingGeo = registry.track(new THREE.CylinderGeometry(0.11, 0.12, 0.12, 12));
  lampRingGeo.rotateX(Math.PI / 2);
  const lampLensGeo = registry.track(new THREE.SphereGeometry(0.095, 10, 8));
  const coneGeo = registry.track(new THREE.ConeGeometry(1.18, 3.55, 16, 1, true));
  coneGeo.translate(0, -1.775, 0);

  for (const side of [-1, 1]) {
    const housing = new THREE.Mesh(lampRingGeo, shared.titaniumMat);
    housing.position.set(side * 0.52, 0.14, 0.94);
    const lens = new THREE.Mesh(lampLensGeo, ledMat);
    lens.position.set(side * 0.52, 0.14, 0.99);
    const cone = new THREE.Mesh(coneGeo, spotlightMat);
    cone.position.set(side * 0.52, 0.12, 1.0);
    cone.rotation.x = -0.92;
    cone.rotation.z = -side * 0.1;
    cone.renderOrder = 3;
    rov.add(housing, lens, cone);
  }

  // 5. Upgraded Dual Articulated Titanium Manipulator Arms + Hydraulic Pistons + Splice Emitters
  const upperArmGeo = registry.track(new THREE.CylinderGeometry(0.056, 0.064, 0.76, 8));
  upperArmGeo.translate(0, -0.38, 0);
  const actuatorGeo = registry.track(new THREE.CylinderGeometry(0.032, 0.032, 0.46, 6));
  actuatorGeo.translate(0, -0.23, 0);
  const jointGeo = registry.track(new THREE.SphereGeometry(0.078, 8, 8));
  const forearmGeo = registry.track(new THREE.CylinderGeometry(0.048, 0.056, 0.72, 8));
  forearmGeo.translate(0, -0.36, 0);
  const jawGeo = registry.track(new THREE.BoxGeometry(0.058, 0.3, 0.088));
  jawGeo.translate(0, -0.15, 0);
  const emitterTipGeo = registry.track(new THREE.SphereGeometry(0.042, 8, 8));

  const buildManipulator = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.58, -0.22, 0.76);

    const shoulderJoint = new THREE.Mesh(jointGeo, shared.marineOrangeMat);
    const upperArm = new THREE.Mesh(upperArmGeo, shared.titaniumMat);
    const piston = new THREE.Mesh(actuatorGeo, shared.marineOrangeMat);
    piston.position.set(0, -0.05, 0.072);
    shoulder.add(shoulderJoint, upperArm, piston);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.76, 0);
    const elbowJoint = new THREE.Mesh(jointGeo, shared.marineOrangeMat);
    const forearm = new THREE.Mesh(forearmGeo, shared.titaniumMat);
    const forePiston = new THREE.Mesh(actuatorGeo, shared.copperMat);
    forePiston.position.set(side * 0.04, -0.06, -0.058);
    forePiston.scale.set(0.82, 0.78, 0.82);
    elbow.add(elbowJoint, forearm, forePiston);

    const wrist = new THREE.Group();
    wrist.position.set(0, -0.72, 0);
    const wristCollar = new THREE.Mesh(jointGeo, shared.obsidianMat);
    const jawUpper = new THREE.Mesh(jawGeo, shared.titaniumMat);
    jawUpper.position.set(0, -0.02, 0.048);
    const jawLower = new THREE.Mesh(jawGeo, shared.titaniumMat);
    jawLower.position.set(0, -0.02, -0.048);
    const emitterTip = new THREE.Mesh(emitterTipGeo, laserEmitterMat);
    emitterTip.position.set(0, -0.22, 0);
    wrist.add(wristCollar, jawUpper, jawLower, emitterTip);
    elbow.add(wrist);

    shoulder.add(elbow);
    rov.add(shoulder);
    return { shoulder, elbow, wrist, jawUpper, jawLower };
  };

  const leftArm = buildManipulator(-1);
  const rightArm = buildManipulator(1);

  return {
    group: rov,
    thrusterRotors,
    thrusterOrigins,
    cavitationInstanced,
    cavitationMat,
    spotlightMat,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    leftWrist: leftArm.wrist,
    leftJawUpper: leftArm.jawUpper,
    leftJawLower: leftArm.jawLower,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    rightWrist: rightArm.wrist,
    rightJawUpper: rightArm.jawUpper,
    rightJawLower: rightArm.jawLower,
    laserEmitterMat,
    strobeMat,
  };
}

// ---------------------------------------------------------------------------
// Primary Non-Human Actor #2: Autonomous Cable-Inspection AUV Torpedo
// ("AUV-Meridian-04" — Yellow-and-Titanium Hydro-Torpedo + Multibeam Sonar)
// ---------------------------------------------------------------------------

interface InspectionAuvRig {
  readonly group: THREE.Group;
  readonly propRotor: THREE.Group;
  readonly sonarFanMesh: THREE.Mesh;
  readonly sonarFanMat: THREE.ShaderMaterial;
  readonly sonarEdgeMat: THREE.MeshBasicMaterial;
  readonly strobeMat: THREE.MeshBasicMaterial;
  readonly sasStripMat: THREE.MeshBasicMaterial;
  readonly tailVortexInstanced: THREE.InstancedMesh;
  readonly tailVortexMat: THREE.MeshBasicMaterial;
  readonly seabedScanGroup: THREE.Group;
  readonly scanLineBars: readonly THREE.Mesh[];
  readonly scanLineMat: THREE.MeshBasicMaterial;
  readonly acousticRings: readonly THREE.Mesh[];
  readonly acousticRingMats: readonly THREE.MeshBasicMaterial[];
}

const AUV_TAIL_VORTEX_COUNT = 6;
const AUV_ACOUSTIC_RING_COUNT = 3;

function createMultibeamSonarFanGeometry(): THREE.BufferGeometry {
  // Translucent downward-sweeping multibeam wedge projected from AUV belly transducer
  // Spans +/-2.15 units wide across-track (X) down to -3.15 units depth (Y) with crisp along-track thickness
  const topHalfX = 0.14;
  const botHalfX = 2.25;
  const topHalfZ = 0.24;
  const botHalfZ = 0.56;
  const depthY = -3.15;

  const positions = new Float32Array([
    // Forward fan plane
    -topHalfX, 0, topHalfZ,   topHalfX, 0, topHalfZ,   botHalfX, depthY, botHalfZ,
    -topHalfX, 0, topHalfZ,   botHalfX, depthY, botHalfZ,  -botHalfX, depthY, botHalfZ,
    // Aft fan plane
    -topHalfX, 0, -topHalfZ,  botHalfX, depthY, -botHalfZ, topHalfX, 0, -topHalfZ,
    -topHalfX, 0, -topHalfZ, -botHalfX, depthY, -botHalfZ, botHalfX, depthY, -botHalfZ,
    // Center bright acoustic curtain slice (z = 0)
    -topHalfX * 0.7, 0, 0,    topHalfX * 0.7, 0, 0,    botHalfX * 0.96, depthY, 0,
    -topHalfX * 0.7, 0, 0,    botHalfX * 0.96, depthY, 0, -botHalfX * 0.96, depthY, 0,
  ]);
  const uvs = new Float32Array([
    0, 1,  1, 1,  1, 0,
    0, 1,  1, 0,  0, 0,
    0, 1,  1, 0,  1, 1,
    0, 1,  0, 0,  1, 0,
    0, 1,  1, 1,  1, 0,
    0, 1,  1, 0,  0, 0,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function buildInspectionAuv(
  shared: LivingSubseaSharedMaterials,
  registry: DisposableRegistry,
): InspectionAuvRig {
  const auv = new THREE.Group();
  auv.name = 'auv-meridian-04';

  const sasStripMat = registry.track(new THREE.MeshBasicMaterial({ color: '#22d3ee' }));
  const strobeMat = registry.track(new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
  const sonarEdgeMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#67e8f9',
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const sonarFanMat = registry.track(
    createVolumetricFieldMaterial({
      mode: 'streamline-ribbon',
      primaryColorHex: '#06b6d4',
      accentColorHex: '#67e8f9',
      opacity: 0.36,
      additive: true,
    }),
  );
  sonarFanMat.side = THREE.DoubleSide;

  // 1. Sleek Hydrodynamic Multi-Section Torpedo Hull (aligned along +Z forward, ~3.4 units long)
  // Forward safety-yellow syntactic buoyancy hull (ordered strictly bottom -> top for outward normals!)
  const fwdHullProfile = [
    new THREE.Vector2(0.36, 0.24),
    new THREE.Vector2(0.35, 0.98),
    new THREE.Vector2(0.28, 1.32),
    new THREE.Vector2(0.14, 1.56),
    new THREE.Vector2(0.01, 1.66),
  ];
  const fwdHullGeo = registry.track(new THREE.LatheGeometry(fwdHullProfile, 18));
  fwdHullGeo.rotateX(Math.PI / 2);
  const fwdHull = new THREE.Mesh(fwdHullGeo, shared.rovYellowMat);
  fwdHull.castShadow = true;
  auv.add(fwdHull);

  // Titanium forward acoustic nosecap + glowing cyan lidar eye
  const noseCapGeo = registry.track(new THREE.SphereGeometry(0.18, 14, 10));
  const noseCap = new THREE.Mesh(noseCapGeo, shared.titaniumMat);
  noseCap.position.set(0, 0, 1.54);
  noseCap.scale.set(1.0, 1.0, 0.72);
  const lidarEyeGeo = registry.track(new THREE.SphereGeometry(0.088, 10, 8));
  const lidarEye = new THREE.Mesh(lidarEyeGeo, sasStripMat);
  lidarEye.position.set(0, 0, 1.66);
  auv.add(noseCap, lidarEye);

  // High-visibility marine-orange nose identification band
  const noseBandGeo = registry.track(new THREE.CylinderGeometry(0.335, 0.352, 0.16, 18));
  noseBandGeo.rotateX(Math.PI / 2);
  const noseBand = new THREE.Mesh(noseBandGeo, shared.marineOrangeMat);
  noseBand.position.set(0, 0, 1.06);
  auv.add(noseBand);

  // Mid brushed-titanium instrumentation & synthetic-aperture sonar (SAS) bay
  const midBayGeo = registry.track(new THREE.CylinderGeometry(0.362, 0.362, 0.92, 18));
  midBayGeo.rotateX(Math.PI / 2);
  const midBay = new THREE.Mesh(midBayGeo, shared.titaniumMat);
  midBay.position.set(0, 0, -0.22);
  midBay.castShadow = true;
  auv.add(midBay);

  // Dark anodized bulkhead coupling rings framing the titanium bay
  const ringCollarGeo = registry.track(new THREE.TorusGeometry(0.365, 0.032, 8, 22));
  for (const zPos of [0.24, -0.68]) {
    const collar = new THREE.Mesh(ringCollarGeo, shared.obsidianMat);
    collar.position.set(0, 0, zPos);
    auv.add(collar);
  }

  // Twin lateral Synthetic-Aperture Sonar (SAS) luminous cyan transducer bars
  const sasBarGeo = registry.track(new THREE.BoxGeometry(0.055, 0.085, 0.78));
  for (const side of [-1, 1]) {
    const sasHousing = new THREE.Mesh(sasBarGeo, shared.obsidianMat);
    sasHousing.position.set(side * 0.36, -0.08, -0.2);
    const sasStrip = new THREE.Mesh(
      registry.track(new THREE.BoxGeometry(0.03, 0.045, 0.72)),
      sasStripMat,
    );
    sasStrip.position.set(side * 0.388, -0.08, -0.2);
    auv.add(sasHousing, sasStrip);
  }

  // Tapered safety-yellow aft tailcone (ordered strictly bottom -> top for outward normals!)
  const aftProfile = [
    new THREE.Vector2(0.02, -1.72),
    new THREE.Vector2(0.09, -1.62),
    new THREE.Vector2(0.21, -1.36),
    new THREE.Vector2(0.31, -1.04),
    new THREE.Vector2(0.36, -0.68),
  ];
  const aftGeo = registry.track(new THREE.LatheGeometry(aftProfile, 16));
  aftGeo.rotateX(Math.PI / 2);
  const aftHull = new THREE.Mesh(aftGeo, shared.rovYellowMat);
  aftHull.castShadow = true;
  auv.add(aftHull);

  // 2. Cruciform Titanium Tail Stabilizer Hydroplanes + Shrouded Rear Duct & Spinning Propeller
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(0.42, -0.08);
  finShape.lineTo(0.38, -0.34);
  finShape.lineTo(0, -0.26);
  finShape.closePath();
  const finGeo = registry.track(
    new THREE.ExtrudeGeometry(finShape, {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 1,
    }),
  );
  finGeo.rotateY(Math.PI / 2);

  for (let i = 0; i < 4; i++) {
    const finWrap = new THREE.Group();
    finWrap.position.set(0, 0, -1.26);
    finWrap.rotation.z = (i * Math.PI) / 2;
    const fin = new THREE.Mesh(finGeo, i % 2 === 0 ? shared.titaniumMat : shared.marineOrangeMat);
    fin.position.set(-0.015, 0.16, 0.14);
    finWrap.add(fin);
    auv.add(finWrap);
  }

  // Shrouded Kort nozzle & spinning 4-blade propeller
  const shroudGeo = registry.track(new THREE.TorusGeometry(0.23, 0.036, 8, 18));
  const shroud = new THREE.Mesh(shroudGeo, shared.obsidianMat);
  shroud.position.set(0, 0, -1.64);
  auv.add(shroud);

  const propRotor = new THREE.Group();
  propRotor.position.set(0, 0, -1.65);
  const propHub = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.05, 0.03, 0.14, 8)),
    shared.marineOrangeMat,
  );
  propHub.rotation.x = Math.PI / 2;
  const propBladeGeo = registry.track(new THREE.BoxGeometry(0.36, 0.055, 0.016));
  const propBladeMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      emissive: new THREE.Color('#0891b2'),
      emissiveIntensity: 0.55,
      metalness: 0.72,
      roughness: 0.24,
    }),
  );
  const pb1 = new THREE.Mesh(propBladeGeo, propBladeMat);
  const pb2 = new THREE.Mesh(propBladeGeo, propBladeMat);
  pb2.rotation.z = Math.PI / 2;
  propRotor.add(propHub, pb1, pb2);
  auv.add(propRotor);

  // Dorsal USBL acoustic transponder pylon + pulsing beacon strobe
  const mastGeo = registry.track(new THREE.BoxGeometry(0.06, 0.34, 0.22));
  const mast = new THREE.Mesh(mastGeo, shared.obsidianMat);
  mast.position.set(0, 0.46, 0.04);
  const strobeGeo = registry.track(new THREE.SphereGeometry(0.078, 10, 8));
  const strobe = new THREE.Mesh(strobeGeo, strobeMat);
  strobe.position.set(0, 0.65, 0.04);
  auv.add(mast, strobe);

  // Belly multibeam sonar transducer pod + volumetric cyan sonar fan + crisp outer rays
  const bellyPod = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(0.26, 0.1, 0.52)),
    shared.obsidianMat,
  );
  bellyPod.position.set(0, -0.35, 0.05);
  auv.add(bellyPod);

  const sonarFanGeo = registry.track(createMultibeamSonarFanGeometry());
  const sonarFanMesh = new THREE.Mesh(sonarFanGeo, sonarFanMat);
  sonarFanMesh.position.set(0, -0.38, 0.05);
  sonarFanMesh.renderOrder = 4;
  auv.add(sonarFanMesh);

  // Crisp glowing cyan edge rays defining the 72-deg multibeam acoustic swath cone
  const rayLen = 3.75;
  const edgeRayGeo = registry.track(new THREE.CylinderGeometry(0.016, 0.026, rayLen, 6));
  edgeRayGeo.translate(0, -rayLen * 0.5, 0);
  for (const side of [-1, 1]) {
    const ray = new THREE.Mesh(edgeRayGeo, sonarEdgeMat);
    ray.position.set(side * 0.1, -0.38, 0.05);
    ray.rotation.z = side * 0.58;
    ray.renderOrder = 4;
    auv.add(ray);
  }

  // Aft propeller cavitation vortex rings (InstancedMesh = 1 draw call!)
  const tailVortexGeo = registry.track(new THREE.TorusGeometry(0.14, 0.018, 6, 12));
  const tailVortexMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#a5f3fc',
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const tailVortexInstanced = new THREE.InstancedMesh(
    tailVortexGeo,
    tailVortexMat,
    AUV_TAIL_VORTEX_COUNT,
  );
  tailVortexInstanced.renderOrder = 4;
  auv.add(tailVortexInstanced);

  // 3. Seabed Multibeam Scan Lines (contoured dynamically onto seabed trench beneath AUV)
  const seabedScanGroup = new THREE.Group();
  seabedScanGroup.name = 'auv-seabed-sonar-lines';
  const scanLineMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const scanLineBars: THREE.Mesh[] = [];
  const barWidths = [4.4, 3.6, 2.8];
  for (let i = 0; i < barWidths.length; i++) {
    const barGeo = registry.track(new THREE.BoxGeometry(barWidths[i], 0.055, 0.075));
    const bar = new THREE.Mesh(barGeo, scanLineMat);
    bar.renderOrder = 5;
    seabedScanGroup.add(bar);
    scanLineBars.push(bar);
  }

  // 4. Rising USBL Acoustic Telemetry Pulse Rings (AUV dorsal transponder -> CS Rene Descartes)
  const acousticRingGeo = registry.track(new THREE.TorusGeometry(0.32, 0.022, 6, 20));
  acousticRingGeo.rotateX(Math.PI / 2);
  const acousticRings: THREE.Mesh[] = [];
  const acousticRingMats: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < AUV_ACOUSTIC_RING_COUNT; i++) {
    const mat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const ring = new THREE.Mesh(acousticRingGeo, mat);
    ring.renderOrder = 4;
    acousticRings.push(ring);
    acousticRingMats.push(mat);
  }

  return {
    group: auv,
    propRotor,
    sonarFanMesh,
    sonarFanMat,
    sonarEdgeMat,
    strobeMat,
    sasStripMat,
    tailVortexInstanced,
    tailVortexMat,
    seabedScanGroup,
    scanLineBars,
    scanLineMat,
    acousticRings,
    acousticRingMats,
  };
}

// ---------------------------------------------------------------------------
// Secondary Living Environment Actor #1: Deep-Sea Pelagic Manta Ray
// ---------------------------------------------------------------------------

interface PelagicMantaRig {
  readonly group: THREE.Group;
  readonly leftInnerWing: THREE.Group;
  readonly leftOuterWing: THREE.Group;
  readonly rightInnerWing: THREE.Group;
  readonly rightOuterWing: THREE.Group;
  readonly tailPivot: THREE.Group;
}

function buildPelagicMantaRay(registry: DisposableRegistry): PelagicMantaRig {
  const manta = new THREE.Group();
  manta.name = 'pelagic-manta-ray';

  const dorsalMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#103456',
      emissive: new THREE.Color('#0c4a6e'),
      emissiveIntensity: 0.42,
      roughness: 0.34,
      metalness: 0.18,
    }),
  );
  const ventralMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#93d5eb',
      emissive: new THREE.Color('#0e7490'),
      emissiveIntensity: 0.22,
      roughness: 0.48,
      metalness: 0.08,
    }),
  );
  const bioRimMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#5eead4',
      transparent: true,
      opacity: 0.78,
    }),
  );

  // Sleek flattened central body aligned along +Z forward
  const bodyGeo = registry.track(new THREE.SphereGeometry(0.56, 16, 12));
  const dorsalBody = new THREE.Mesh(bodyGeo, dorsalMat);
  dorsalBody.scale.set(1.05, 0.24, 1.52);
  dorsalBody.position.set(0, 0.02, 0.08);
  const ventralBody = new THREE.Mesh(bodyGeo, ventralMat);
  ventralBody.scale.set(0.96, 0.16, 1.42);
  ventralBody.position.set(0, -0.05, 0.06);
  manta.add(dorsalBody, ventralBody);

  // Twin forward cephalic horn lobes
  const hornGeo = registry.track(new THREE.ConeGeometry(0.085, 0.56, 8));
  hornGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(hornGeo, dorsalMat);
    horn.position.set(side * 0.28, -0.02, 0.96);
    horn.rotation.y = -side * 0.18;
    manta.add(horn);
  }

  // Luminous bioluminescent dorsal chevron markings
  const markGeo = registry.track(new THREE.BoxGeometry(0.14, 0.02, 0.62));
  for (const side of [-1, 1]) {
    const mark = new THREE.Mesh(markGeo, bioRimMat);
    mark.position.set(side * 0.24, 0.13, 0.22);
    mark.rotation.y = side * 0.34;
    manta.add(mark);
  }

  // Articulated 2-segment swept delta pectoral wings (phase-delayed undulation wave!)
  const makeWingSegment = (isOuter: boolean): THREE.BufferGeometry => {
    const sh = new THREE.Shape();
    if (!isOuter) {
      sh.moveTo(0, 0.62);
      sh.lineTo(0.86, 0.26);
      sh.lineTo(0.86, -0.34);
      sh.lineTo(0, -0.56);
    } else {
      sh.moveTo(0, 0.26);
      sh.lineTo(0.92, -0.22);
      sh.lineTo(0.76, -0.44);
      sh.lineTo(0, -0.34);
    }
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: isOuter ? 0.045 : 0.085,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 1,
    });
    g.rotateX(-Math.PI / 2);
    return registry.track(g);
  };

  const innerWingGeo = makeWingSegment(false);
  const outerWingGeo = makeWingSegment(true);
  const wingRimGeo = registry.track(new THREE.BoxGeometry(0.88, 0.024, 0.055));

  const buildWing = (side: -1 | 1) => {
    const innerPivot = new THREE.Group();
    innerPivot.position.set(side * 0.42, 0.0, 0.05);

    const innerMesh = new THREE.Mesh(innerWingGeo, dorsalMat);
    if (side === -1) innerMesh.scale.x = -1;
    innerPivot.add(innerMesh);

    const innerRim = new THREE.Mesh(wingRimGeo, bioRimMat);
    innerRim.position.set(side * 0.42, 0.065, 0.44);
    innerRim.rotation.y = side * 0.4;
    innerPivot.add(innerRim);

    const outerPivot = new THREE.Group();
    outerPivot.position.set(side * 0.84, 0.0, -0.02);
    const outerMesh = new THREE.Mesh(outerWingGeo, dorsalMat);
    if (side === -1) outerMesh.scale.x = -1;
    outerPivot.add(outerMesh);

    innerPivot.add(outerPivot);
    manta.add(innerPivot);
    return { innerPivot, outerPivot };
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);

  // Slender whip tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.0, -0.74);
  const tailGeo = registry.track(new THREE.ConeGeometry(0.055, 1.55, 7));
  tailGeo.rotateX(-Math.PI / 2);
  tailGeo.translate(0, 0, -0.775);
  const tailMesh = new THREE.Mesh(tailGeo, dorsalMat);
  tailPivot.add(tailMesh);
  manta.add(tailPivot);

  manta.scale.setScalar(0.92);

  return {
    group: manta,
    leftInnerWing: leftWing.innerPivot,
    leftOuterWing: leftWing.outerPivot,
    rightInnerWing: rightWing.innerPivot,
    rightOuterWing: rightWing.outerPivot,
    tailPivot,
  };
}

// ---------------------------------------------------------------------------
// Secondary Living Environment Actor #2: Bioluminescent Pelagic Jellyfish Bloom
// ---------------------------------------------------------------------------

interface JellyfishActor {
  readonly group: THREE.Group;
  readonly bellGroup: THREE.Group;
  readonly tentaclePivot: THREE.Group;
  readonly baseX: number;
  readonly baseY: number;
  readonly baseZ: number;
  readonly phase: number;
  readonly pulseSpeed: number;
  readonly scale: number;
}

function createJellyfishBellGeometry(): THREE.BufferGeometry {
  // Translucent scalloped pelagic medusa umbrella bell (bottom -> top for crisp outward normals!)
  const profile = [
    new THREE.Vector2(0.45, -0.04),
    new THREE.Vector2(0.51, 0.0),
    new THREE.Vector2(0.47, 0.16),
    new THREE.Vector2(0.36, 0.34),
    new THREE.Vector2(0.18, 0.44),
    new THREE.Vector2(0.01, 0.46),
  ];
  const geo = new THREE.LatheGeometry(profile, 16);
  geo.computeVertexNormals();
  return geo;
}

function buildPelagicJellyfishBloom(registry: DisposableRegistry): {
  readonly group: THREE.Group;
  readonly actors: readonly JellyfishActor[];
} {
  const bloomGroup = new THREE.Group();
  bloomGroup.name = 'pelagic-jellyfish-bloom';

  const bellGeo = registry.track(createJellyfishBellGeometry());
  const coreGeo = registry.track(new THREE.SphereGeometry(0.18, 10, 8));
  const rimGeo = registry.track(new THREE.TorusGeometry(0.48, 0.028, 6, 20));
  rimGeo.rotateX(Math.PI / 2);

  // Shared graceful sinuous tentacle geometry (3 outer + 3 inner trailing arms)
  const tentacleGeos: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    const angle = (k / 6) * Math.PI * 2;
    const r = k % 2 === 0 ? 0.28 : 0.14;
    const len = k % 2 === 0 ? 1.18 : 0.92;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(angle) * r, 0.02, Math.sin(angle) * r),
      new THREE.Vector3(Math.cos(angle + 0.35) * (r * 0.85), -len * 0.38, Math.sin(angle + 0.35) * (r * 0.85)),
      new THREE.Vector3(Math.cos(angle - 0.25) * (r * 0.6), -len * 0.72, Math.sin(angle - 0.25) * (r * 0.6)),
      new THREE.Vector3(Math.cos(angle + 0.15) * (r * 0.35), -len, Math.sin(angle + 0.15) * (r * 0.35)),
    ]);
    tentacleGeos.push(registry.track(new THREE.TubeGeometry(curve, 10, k % 2 === 0 ? 0.017 : 0.024, 5, false)));
  }

  const specs: ReadonlyArray<{
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly bellHex: string;
    readonly glowHex: string;
    readonly phase: number;
    readonly speed: number;
    readonly scale: number;
  }> = [
    { x: 8.4, y: 1.85, z: -3.1, bellHex: '#22d3ee', glowHex: '#67e8f9', phase: 0.4, speed: 1.85, scale: 1.05 },
    { x: 9.6, y: 2.35, z: 3.4, bellHex: '#818cf8', glowHex: '#a5f3fc', phase: 2.1, speed: 1.62, scale: 0.92 },
    { x: -8.6, y: 2.05, z: -2.0, bellHex: '#2dd4bf', glowHex: '#5eead4', phase: 3.7, speed: 1.95, scale: 1.0 },
    { x: -7.6, y: 2.55, z: 5.1, bellHex: '#38bdf8', glowHex: '#bae6fd', phase: 5.0, speed: 1.72, scale: 0.86 },
    { x: 2.8, y: 1.45, z: 6.4, bellHex: '#34d399', glowHex: '#6ee7b7', phase: 1.3, speed: 2.05, scale: 0.88 },
  ];

  const actors: JellyfishActor[] = [];
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const bellMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: sp.bellHex,
        emissive: new THREE.Color(sp.bellHex),
        emissiveIntensity: 0.72,
        roughness: 0.18,
        metalness: 0.08,
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const glowMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: sp.glowHex,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const tentacleMat = registry.track(
      new THREE.MeshBasicMaterial({
        color: sp.glowHex,
        transparent: true,
        opacity: 0.54,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );

    const g = new THREE.Group();
    const safeY = Math.min(
      WATER_SURFACE_Y - 0.95,
      Math.max(sampleBathymetryWorldY(sp.x, sp.z) + 1.35, sp.y),
    );
    g.position.set(sp.x, safeY, sp.z);
    g.scale.setScalar(sp.scale);

    const bellGroup = new THREE.Group();
    const bellMesh = new THREE.Mesh(bellGeo, bellMat);
    bellMesh.renderOrder = 4;
    const coreMesh = new THREE.Mesh(coreGeo, glowMat);
    coreMesh.position.y = 0.2;
    coreMesh.scale.set(1.0, 0.78, 1.0);
    coreMesh.renderOrder = 4;
    const rimMesh = new THREE.Mesh(rimGeo, glowMat);
    rimMesh.position.y = 0.01;
    rimMesh.renderOrder = 4;
    bellGroup.add(bellMesh, coreMesh, rimMesh);

    const tentaclePivot = new THREE.Group();
    for (let k = 0; k < tentacleGeos.length; k++) {
      const tMesh = new THREE.Mesh(tentacleGeos[k], tentacleMat);
      tMesh.renderOrder = 4;
      tentaclePivot.add(tMesh);
    }

    g.add(bellGroup, tentaclePivot);
    bloomGroup.add(g);

    actors.push({
      group: g,
      bellGroup,
      tentaclePivot,
      baseX: sp.x,
      baseY: safeY,
      baseZ: sp.z,
      phase: sp.phase,
      pulseSpeed: sp.speed,
      scale: sp.scale,
    });
  }

  return { group: bloomGroup, actors };
}

// ---------------------------------------------------------------------------
// Main Modular Living Subsea Actors Builder (100% Domain-Authentic Non-Human)
// ---------------------------------------------------------------------------

export function buildLivingSubseaActors(
  shared: LivingSubseaSharedMaterials,
  registry: DisposableRegistry,
): LivingSubseaActorsRig {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'meridian-living-subsea-actors';

  // 1. Upgraded Deep-Sea Work-Class ROV ("Triton ROV-07")
  const triton = buildTritonRov07(shared, registry);
  rootGroup.add(triton.group);

  // 2. Autonomous Cable-Inspection AUV Torpedo ("AUV-Meridian-04") + Multibeam Sonar & USBL Rings
  const auv = buildInspectionAuv(shared, registry);
  rootGroup.add(auv.group, auv.seabedScanGroup);
  for (let i = 0; i < auv.acousticRings.length; i++) {
    rootGroup.add(auv.acousticRings[i]);
  }

  // Smooth closed AUV inspection spline gliding in 3/4 profile across the starboard emerald DWDM corridor
  const auvWaypointsXZ: ReadonlyArray<readonly [number, number]> = [
    [1.6, -2.9],
    [4.4, -2.0],
    [7.2, -0.4],
    [8.2, 2.4],
    [5.8, 3.8],
    [3.1, 1.4],
    [1.8, -0.8],
  ];
  const auvCurvePts: THREE.Vector3[] = auvWaypointsXZ.map(([x, z]) => {
    const y = Math.min(WATER_SURFACE_Y - 1.35, Math.max(sampleBathymetryWorldY(x, z) + 2.25, 1.5));
    return new THREE.Vector3(x, y, z);
  });
  const auvPatrolCurve = new THREE.CatmullRomCurve3(auvCurvePts, true, 'catmullrom', 0.5);

  // 3. Secondary Living Environment Actors: Deep-Sea Pelagic Manta Ray & Bioluminescent Jellyfish
  const manta = buildPelagicMantaRay(registry);
  rootGroup.add(manta.group);

  const jellyfishBloom = buildPelagicJellyfishBloom(registry);
  rootGroup.add(jellyfishBloom.group);

  // 4. Target Spliceable Optical Repeater + Cyan-Gold Fusion Splice Arc + Emerald Clearance Halo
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

  // Optical Fusion Splice Arc Assembly (ZERO PointLights — blazing cyan-gold 1550 nm weld arc!)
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

  // 5. High-Speed Emerald Optical-Signal Packets Racing Along Armored Subsea Fiber (1 draw call!)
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

  // 6. Bioluminescent Abyssal Fish School Gliding Calmly Past Left Cobalt Flank (1 draw call!)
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

  // Pre-allocated zero-allocation scratch objects for update()
  const upAxis = new THREE.Vector3(0, 1, 0);
  const forwardAxis = new THREE.Vector3(0, 0, 1);
  const colorCyan = new THREE.Color('#22d3ee');
  const colorGold = new THREE.Color('#fbbf24');
  const colorEmerald = new THREE.Color('#34d399');
  const colorBrightEmerald = new THREE.Color('#6ee7b7');
  const colorAqua = new THREE.Color('#67e8f9');
  const tmpColor = new THREE.Color();
  const tmpVec = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpAuvPos = new THREE.Vector3();
  const tmpAuvTan = new THREE.Vector3();
  const tmpShipHydro = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();
  const auvAnchorWorld = new THREE.Vector3(3.6, 1.75, -1.6);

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
  let auvProgressU = 0.06; // Starts gliding in crisp 3/4 side-profile across starboard emerald corridor beside ship!
  let auvPropAngle = 0;
  let auvAcousticPhase = 0;
  let mantaPhase = 1.65;

  const update = (
    dt: number,
    elapsedSec: number,
    pose: SubseaChoreographyPose,
    faultPos: THREE.Vector3,
    faultTangent: THREE.Vector3,
    shipPos: THREE.Vector3,
    _shipHeading: number,
    heroCurve: THREE.CatmullRomCurve3,
    secondaryCurves: readonly THREE.CatmullRomCurve3[],
    scratch: StageScratchPool,
    outRovWorldPos: THREE.Vector3,
  ): void => {
    // 1. Position Target Optical Repeater Node along hero Bab el-Mandeb cable
    spliceTargetGroup.position.copy(faultPos);
    spliceTargetGroup.position.y += 0.14;
    tmpQuat.setFromUnitVectors(forwardAxis, faultTangent);
    spliceTargetGroup.quaternion.copy(tmpQuat);

    // 2. Position & Animate Upgraded Dual-Arm Triton ROV-07 along Umbilical Descent Corridor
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

    const rovYaw = Math.atan2(faultPos.x - rx, faultPos.z - rz);
    triton.group.rotation.set(
      pose.phase === 'CABLE_SPLICE' ? 0.14 : Math.sin(elapsedSec * 1.4) * 0.03,
      rovYaw,
      Math.cos(elapsedSec * 1.2) * 0.03,
    );

    // Spin all 4 ducted thruster propellers + animate cavitation vortex plumes (zero alloc!)
    thrusterAngle += dt * pose.thrusterRpmRadPerSec;
    for (let i = 0; i < triton.thrusterRotors.length; i++) {
      triton.thrusterRotors[i].rotation.z = thrusterAngle * (i % 2 === 0 ? 1 : -1);
    }

    triton.cavitationMat.opacity = 0.48 * pose.cavitationIntensity;
    let cavIdx = 0;
    for (let t = 0; t < triton.thrusterOrigins.length; t++) {
      const [ox, oy, oz, ryThr] = triton.thrusterOrigins[t];
      const exhaustDirX = -Math.sin(ryThr);
      const exhaustDirZ = -Math.cos(ryThr);
      for (let k = 0; k < ROV_VORTEX_PER_THRUSTER; k++) {
        const u = (elapsedSec * (0.95 + pose.thrusterRpmRadPerSec * 0.08) + k / ROV_VORTEX_PER_THRUSTER + t * 0.17) % 1.0;
        const dist = 0.22 + u * 1.35;
        const swirl = elapsedSec * 5.2 + k * 1.3 + t;
        const spread = u * 0.12;
        scratch.vec3A.set(
          ox + exhaustDirX * dist + Math.cos(swirl) * spread,
          oy + Math.sin(swirl) * spread + u * 0.16,
          oz + exhaustDirZ * dist,
        );
        tmpEuler.set(0, ryThr, swirl * (t % 2 === 0 ? 1 : -1), 'YXZ');
        scratch.quatA.setFromEuler(tmpEuler);
        const ringScale = (0.45 + u * 1.15) * (1 - u * 0.45) * Math.max(0.35, pose.cavitationIntensity);
        scratch.vec3B.set(ringScale, ringScale, ringScale);
        scratch.mat4A.compose(scratch.vec3A, scratch.quatA, scratch.vec3B);
        triton.cavitationInstanced.setMatrixAt(cavIdx, scratch.mat4A);
        cavIdx += 1;
      }
    }
    triton.cavitationInstanced.instanceMatrix.needsUpdate = true;

    // Animate volumetric twin cyan spotlights, laser emitter diodes & strobe beacon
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
    triton.laserEmitterMat.color.copy(
      pose.phase === 'CABLE_SPLICE'
        ? colorGold
        : pose.phase === 'OTDR_PING' || pose.phase === 'LINK_LIVE'
          ? colorBrightEmerald
          : colorCyan,
    );

    // Articulate dual titanium manipulator arms, wrists & hydraulic repair claws
    const reach = pose.armReach;
    const grip = pose.clawGrip;
    const shoulderPitch = -0.32 - reach * 0.52;
    const shoulderInward = 0.12 + reach * 0.24;
    const elbowFlex = 0.24 + reach * 0.42;
    const wristRoll = Math.sin(elapsedSec * 2.4) * (pose.phase === 'CABLE_SPLICE' ? 0.22 : 0.08);
    const jawAngle = 0.46 - grip * 0.34;

    triton.leftShoulder.rotation.set(shoulderPitch, 0, shoulderInward);
    triton.leftElbow.rotation.set(elbowFlex, 0, 0.18 * reach);
    triton.leftWrist.rotation.set(0.15 * reach, wristRoll, 0);
    triton.leftJawUpper.rotation.x = -jawAngle;
    triton.leftJawLower.rotation.x = jawAngle;

    triton.rightShoulder.rotation.set(shoulderPitch, 0, -shoulderInward);
    triton.rightElbow.rotation.set(elbowFlex, 0, -0.18 * reach);
    triton.rightWrist.rotation.set(0.15 * reach, -wristRoll, 0);
    triton.rightJawUpper.rotation.x = -jawAngle;
    triton.rightJawLower.rotation.x = jawAngle;

    // 3. Autonomous Cable-Inspection AUV Torpedo ("AUV-Meridian-04") + Multibeam Sonar Sweep
    auvProgressU = (auvProgressU + dt * pose.auvSweepSpeed * 0.16) % 1.0;
    auvPatrolCurve.getPointAt(auvProgressU, tmpAuvPos);
    auvPatrolCurve.getTangentAt(auvProgressU, tmpAuvTan).normalize();

    const seabedUnderAuvY = sampleBathymetryWorldY(tmpAuvPos.x, tmpAuvPos.z);
    const cruiseBob = Math.sin(elapsedSec * 1.65) * 0.12;
    const phaseLift = pose.phase === 'LINK_LIVE' ? 0.32 : 0.0;
    const auvY = Math.min(
      WATER_SURFACE_Y - 1.15,
      Math.max(seabedUnderAuvY + 2.05, tmpAuvPos.y + cruiseBob + phaseLift),
    );
    tmpAuvPos.y = auvY;
    auvAnchorWorld.copy(tmpAuvPos);

    auv.group.position.copy(tmpAuvPos);
    const auvYaw = Math.atan2(tmpAuvTan.x, tmpAuvTan.z);
    const auvPitch = -Math.asin(Math.max(-0.4, Math.min(0.4, tmpAuvTan.y))) * 0.55;
    const auvRoll = Math.sin(elapsedSec * 1.1) * 0.07;
    auv.group.rotation.set(auvPitch, auvYaw, auvRoll, 'YXZ');

    // Spin shrouded AUV stern propeller & animate trailing cavitation rings
    auvPropAngle += dt * (12.0 + pose.auvSweepSpeed * 28.0);
    auv.propRotor.rotation.z = auvPropAngle;

    auv.tailVortexMat.opacity = 0.44 * Math.min(1, 0.55 + pose.auvSweepSpeed * 1.6);
    for (let k = 0; k < AUV_TAIL_VORTEX_COUNT; k++) {
      const u = (elapsedSec * (1.2 + pose.auvSweepSpeed * 2.2) + k / AUV_TAIL_VORTEX_COUNT) % 1.0;
      scratch.vec3A.set(
        Math.cos(elapsedSec * 6.0 + k) * u * 0.08,
        Math.sin(elapsedSec * 6.0 + k) * u * 0.08 + u * 0.06,
        -1.78 - u * 1.65,
      );
      tmpEuler.set(0, 0, elapsedSec * 4.5 + k, 'YXZ');
      scratch.quatA.setFromEuler(tmpEuler);
      const s = (0.42 + u * 0.95) * (1 - u * 0.45);
      scratch.vec3B.set(s, s, s);
      scratch.mat4A.compose(scratch.vec3A, scratch.quatA, scratch.vec3B);
      auv.tailVortexInstanced.setMatrixAt(k, scratch.mat4A);
    }
    auv.tailVortexInstanced.instanceMatrix.needsUpdate = true;

    // Update AUV multibeam sonar fan shader, seabed scan-line bars & USBL acoustic telemetry rings
    const sonarDepthSpan = Math.max(1.2, Math.min(3.5, auvY - seabedUnderAuvY - 0.15));
    auv.sonarFanMesh.scale.set(1.0, sonarDepthSpan / 3.15, 1.0);
    updateVolumetricFieldUniforms(auv.sonarFanMat, elapsedSec * (1.6 + pose.auvSweepSpeed * 2.2));
    auv.sonarFanMat.uniforms.uOpacity.value = 0.34 * pose.auvSonarIntensity;
    auv.sonarEdgeMat.opacity = 0.52 * pose.auvSonarIntensity;

    const isEmeraldPhase = pose.phase === 'OTDR_PING' || pose.phase === 'LINK_LIVE';
    tmpColor.copy(isEmeraldPhase ? colorBrightEmerald : colorAqua);
    auv.sasStripMat.color.copy(tmpColor);
    auv.scanLineMat.color.copy(isEmeraldPhase ? colorEmerald : colorCyan);
    auv.scanLineMat.opacity = (0.58 + 0.25 * Math.sin(elapsedSec * 5.2)) * pose.auvSonarIntensity;
    auv.strobeMat.color.copy(
      pose.phase === 'LINK_LIVE'
        ? colorEmerald
        : pose.phase === 'CABLE_SPLICE'
          ? colorGold
          : Math.sin(elapsedSec * 7.2) > 0
            ? colorAqua
            : colorCyan,
    );

    // Position 3 glowing cyan-emerald multibeam scan bars sweeping directly over the seabed trench
    auv.seabedScanGroup.position.set(tmpAuvPos.x, seabedUnderAuvY + 0.22, tmpAuvPos.z);
    auv.seabedScanGroup.rotation.set(0, auvYaw, 0);
    for (let i = 0; i < auv.scanLineBars.length; i++) {
      const barSweep = ((elapsedSec * (0.9 + pose.auvSweepSpeed * 1.4) + i * 0.33) % 1.0) * 2.0 - 1.0;
      const zOff = barSweep * 1.15;
      auv.scanLineBars[i].position.set(0, 0.04 + Math.abs(barSweep) * 0.05, zOff);
      auv.scanLineBars[i].scale.set(1.0 - Math.abs(barSweep) * 0.22, 1.0, 1.0);
    }

    // Rising USBL acoustic telemetry pulse rings traveling from AUV transponder up to CS Rene Descartes
    auvAcousticPhase = (auvAcousticPhase + dt * pose.auvAcousticPulseRate * 0.55) % 1.0;
    tmpShipHydro.set(shipPos.x, WATER_SURFACE_Y - 0.25, shipPos.z);
    for (let i = 0; i < AUV_ACOUSTIC_RING_COUNT; i++) {
      const u = (auvAcousticPhase + i / AUV_ACOUSTIC_RING_COUNT) % 1.0;
      tmpVec.lerpVectors(tmpAuvPos, tmpShipHydro, u);
      tmpVec.y += 0.55 * (1 - u);
      auv.acousticRings[i].position.copy(tmpVec);
      const ringScale = 0.55 + u * 2.35;
      auv.acousticRings[i].scale.setScalar(ringScale);
      auv.acousticRingMats[i].color.copy(isEmeraldPhase ? colorEmerald : colorCyan);
      auv.acousticRingMats[i].opacity = Math.sin(u * Math.PI) * 0.44 * pose.auvSonarIntensity;
    }

    // 4. Deep-Sea Pelagic Manta Ray Gliding Majestically Through Foreground Cobalt Water Column
    mantaPhase += dt * 0.22 * pose.pelagicGlideRate;
    const mx = 6.2 + Math.cos(mantaPhase) * 2.9;
    const mz = 6.1 + Math.sin(mantaPhase * 1.35) * 2.0;
    const mvx = -Math.sin(mantaPhase) * 2.9;
    const mvz = Math.cos(mantaPhase * 1.35) * 1.35 * 2.0;
    const mSeabedY = sampleBathymetryWorldY(mx, mz);
    const my = Math.min(
      WATER_SURFACE_Y - 0.95,
      Math.max(mSeabedY + 1.45, 2.55 + Math.sin(mantaPhase * 2.0) * 0.42),
    );
    const mYaw = Math.atan2(mvx, mvz);
    const mBank = -Math.sin(mantaPhase) * 0.16;
    const mPitch = -Math.cos(mantaPhase * 2.0) * 0.08;

    manta.group.position.set(mx, my, mz);
    manta.group.rotation.set(mPitch, mYaw, mBank, 'YXZ');

    // Fluid phase-lagged sinusoidal pectoral wing undulation + graceful whip tail sway
    const wingBeat = elapsedSec * 2.05 * pose.pelagicGlideRate;
    const innerWave = Math.sin(wingBeat) * 0.26;
    const outerWave = Math.sin(wingBeat - 0.88) * 0.34;
    manta.leftInnerWing.rotation.z = -innerWave;
    manta.leftOuterWing.rotation.z = -outerWave;
    manta.rightInnerWing.rotation.z = innerWave;
    manta.rightOuterWing.rotation.z = outerWave;
    manta.tailPivot.rotation.y = Math.sin(wingBeat * 0.95) * 0.18;
    manta.tailPivot.rotation.x = Math.cos(wingBeat * 0.8) * 0.08;

    // 5. Bioluminescent Pelagic Jellyfish Bloom Pulsing Serenely at Mid-Depth
    for (let i = 0; i < jellyfishBloom.actors.length; i++) {
      const jf = jellyfishBloom.actors[i];
      const pulse = Math.sin(elapsedSec * jf.pulseSpeed + jf.phase);
      const radialExpand = 1.0 + pulse * 0.14;
      const verticalCompress = 1.0 - pulse * 0.12;
      jf.bellGroup.scale.set(radialExpand, verticalCompress, radialExpand);

      const swimBob = Math.sin(elapsedSec * jf.pulseSpeed + jf.phase - 0.7) * 0.24;
      const driftX = Math.sin(elapsedSec * 0.32 + jf.phase) * 0.38;
      const driftZ = Math.cos(elapsedSec * 0.28 + jf.phase) * 0.34;
      jf.group.position.set(
        jf.baseX + driftX,
        Math.min(WATER_SURFACE_Y - 0.9, jf.baseY + swimBob),
        jf.baseZ + driftZ,
      );
      jf.group.rotation.set(
        Math.sin(elapsedSec * 0.45 + jf.phase) * 0.12,
        elapsedSec * 0.14 + jf.phase,
        Math.cos(elapsedSec * 0.4 + jf.phase) * 0.12,
      );
      jf.tentaclePivot.rotation.set(
        Math.sin(elapsedSec * 1.4 + jf.phase) * 0.16,
        0,
        Math.cos(elapsedSec * 1.2 + jf.phase) * 0.16,
      );
    }

    // 6. Optical Fusion Splice Laser Arc (Phase 2: Cable Splice)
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

    // 7. Radiant Emerald Clearance Halo on Repaired Optical Repeater (Phase 3/4)
    const haloAlpha = pose.emeraldClearanceHalo;
    repeaterHaloGroup.visible = haloAlpha > 0.03;
    if (repeaterHaloGroup.visible) {
      repHaloMat.opacity = 0.78 * haloAlpha;
      const haloScale = 0.94 + 0.14 * Math.sin(elapsedSec * 3.6);
      repHaloOuter.scale.setScalar(haloScale);
      repHaloInner.position.y = 0.24 + Math.sin(elapsedSec * 2.8) * 0.09;
      repHaloInner.rotation.z = elapsedSec * 1.6;
    }

    // 8. High-Speed Emerald Optical-Signal Packets Racing Along Armored Subsea Fiber!
    packetMat.opacity = 0.35 + pose.otdrPulseIntensity * 0.62;
    const heroPacketCount = 20;
    for (let i = 0; i < packetCount; i++) {
      let curve: THREE.CatmullRomCurve3;
      let u: number;
      if (i < heroPacketCount) {
        curve = heroCurve;
        const rawT = (elapsedSec * pose.otdrPulseSpeed + i / heroPacketCount) % 1.0;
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

    // 9. Bioluminescent Abyssal Fish School Gliding Smoothly Through Deep-Cobalt Left Basin
    for (let i = 0; i < fishCount; i++) {
      const t = elapsedSec * 0.36 + 0.9 - fishPhaseOffsets[i];
      const rOff = fishRadialOffsets[i];
      const hOff = fishHeightOffsets[i];

      const fx = Math.sin(t) * (5.6 + rOff) - 5.2;
      const fz = Math.cos(t * 1.4) * (2.9 + rOff * 0.4) + 4.8;
      const fy = 1.95 + Math.sin(t * 1.5 + i * 0.35) * 0.55 + hOff;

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
    rovGroup: triton.group,
    auvGroup: auv.group,
    mantaGroup: manta.group,
    spliceTargetGroup,
    auvAnchorWorld,
    update,
  };
}
