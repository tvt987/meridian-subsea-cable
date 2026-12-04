import * as THREE from 'three';
import type { DisposableRegistry } from './proceduralPbrFoundry';

export type PelagicLightingPreset = 'abyssal-cobalt' | 'golden-surface' | 'night-noc';

export interface PelagicPalette {
  readonly preset: PelagicLightingPreset;
  readonly bgHex: string;
  readonly fogHex: string;
  readonly fogDensity: number;
  readonly sunDir: readonly [number, number, number];
  readonly sunColorHex: string;
  readonly sunIntensity: number;
  readonly hemiSkyHex: string;
  readonly hemiGroundHex: string;
  readonly hemiIntensity: number;
  readonly envIntensity: number;
  readonly exposure: number;
  readonly waterSurfaceHex: string;
  readonly waterDeepHex: string;
  readonly skyHorizonHex: string;
  readonly skyZenithHex: string;
  readonly lightingModeIndex: number;
}

export const PELAGIC_PALETTES: Readonly<Record<PelagicLightingPreset, PelagicPalette>> = {
  'abyssal-cobalt': {
    preset: 'abyssal-cobalt',
    bgHex: '#051120',
    fogHex: '#07172b',
    fogDensity: 0.0115,
    sunDir: [0.58, 0.72, 0.38],
    sunColorHex: '#d7eeff',
    sunIntensity: 2.35,
    hemiSkyHex: '#5ca9d6',
    hemiGroundHex: '#0a1c33',
    hemiIntensity: 1.05,
    envIntensity: 1.08,
    exposure: 1.12,
    waterSurfaceHex: '#1b6d8f',
    waterDeepHex: '#041224',
    skyHorizonHex: '#174263',
    skyZenithHex: '#051122',
    lightingModeIndex: 0.0,
  },
  'golden-surface': {
    preset: 'golden-surface',
    bgHex: '#131826',
    fogHex: '#252638',
    fogDensity: 0.0095,
    sunDir: [-0.74, 0.42, -0.52],
    sunColorHex: '#ffbe78',
    sunIntensity: 2.85,
    hemiSkyHex: '#d9a47e',
    hemiGroundHex: '#152538',
    hemiIntensity: 1.12,
    envIntensity: 1.16,
    exposure: 1.18,
    waterSurfaceHex: '#2d7a94',
    waterDeepHex: '#0a1f36',
    skyHorizonHex: '#e69857',
    skyZenithHex: '#1d2d52',
    lightingModeIndex: 1.0,
  },
  'night-noc': {
    preset: 'night-noc',
    bgHex: '#030914',
    fogHex: '#040c1a',
    fogDensity: 0.0128,
    sunDir: [0.35, 0.68, -0.64],
    sunColorHex: '#7eb3f2',
    sunIntensity: 1.45,
    hemiSkyHex: '#2a588a',
    hemiGroundHex: '#060e1c',
    hemiIntensity: 0.78,
    envIntensity: 0.88,
    exposure: 1.04,
    waterSurfaceHex: '#0d3e5e',
    waterDeepHex: '#020914',
    skyHorizonHex: '#0c233f',
    skyZenithHex: '#020712',
    lightingModeIndex: 2.0,
  },
};

// ---------------------------------------------------------------------------
// Deterministic Seeded Math for Red Sea / Bab el-Mandeb Bathymetry & Earth
// ---------------------------------------------------------------------------

function hash2D(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

function smoothNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x: number, y: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * smoothNoise(x * freq, y * freq, seed + i * 79);
    norm += amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return norm > 0 ? sum / norm : 0;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Analytical Red Sea / Bab el-Mandeb Ocean Basin geomorphology.
 * u in [0, 1]: West (Djibouti/Eritrea shelf) -> Axial Rift -> East (Yemen/Arabia shelf)
 * v in [0, 1]: North (Red Sea axial trough) -> Bab el-Mandeb Sill -> South (Gulf of Aden abyssal trench)
 * Returns normalized elevation in [0, 1] where 0 = -3,650m rift trench, 1 = -120m shelf crest.
 */
export function sampleBathymetryNormalized(u: number, v: number): number {
  // Sinuous axial rift centerline bending through Bab el-Mandeb strait
  const riftCenterU = 0.5 + 0.085 * Math.sin(v * Math.PI * 1.45 - 0.35) - 0.03 * Math.cos(v * Math.PI * 2.8);
  const distFromRift = Math.abs(u - riftCenterU);

  // Continental shelf profile: high terraces on outer flanks, steep fault escarpments into rift
  const innerTrench = smoothstep(0.035, 0.21, distFromRift);
  const outerShelf = smoothstep(0.24, 0.44, distFromRift);
  let elev = 0.09 + innerTrench * 0.42 + outerShelf * 0.39;

  // Step-fault tectonic terraces parallel to the Red Sea rift walls
  const terracePhase = Math.sin(distFromRift * 34.0 + fbm2D(u * 4.2, v * 4.2, 2, 31) * 1.6);
  elev += terracePhase * 0.022 * smoothstep(0.06, 0.36, distFromRift);

  // Central axial neovolcanic ridge running inside the deep trough (mid-ocean spreading axis)
  const axialRidge = Math.exp(-Math.pow((u - riftCenterU) / 0.036, 2)) * 0.135;
  const ridgeMod = 0.65 + 0.35 * fbm2D(u * 9.0, v * 11.0, 3, 73);
  elev += axialRidge * ridgeMod;

  // Bab el-Mandeb narrow sill constriction near v = 0.46 (shallower rock saddle flanked by abyssal basins)
  const sillBell = Math.exp(-Math.pow((v - 0.47) / 0.16, 2)) * Math.exp(-Math.pow((u - riftCenterU) / 0.24, 2));
  elev += sillBell * 0.14;

  // Gulf of Aden deep abyssal trough opening toward v -> 1.0
  const adenDrop = smoothstep(0.62, 0.98, v) * (1 - outerShelf * 0.72);
  elev -= adenDrop * 0.16;

  // Submarine canyons & basalt seamount peak on NE flank
  const seamountDist = Math.hypot((u - 0.77) * 1.15, (v - 0.28) * 1.15);
  const seamount = Math.exp(-seamountDist * seamountDist * 34.0) * 0.28;
  elev += seamount;

  const canyonAngle = (u - 0.24) * 1.4 + (v - 0.68) * 0.8;
  const canyon = Math.exp(-canyonAngle * canyonAngle * 42.0) * smoothstep(0.05, 0.35, 0.45 - u) * 0.12;
  elev -= canyon;

  // Fractured basaltic micro-relief (pre-baked into 512x512 DataTexture!)
  const macro = fbm2D(u * 6.5, v * 6.5, 4, 109);
  const ridgeDetail = 1 - Math.abs(fbm2D(u * 13.0, v * 13.0, 3, 211) * 2 - 1);
  elev += (macro - 0.5) * 0.12 + (ridgeDetail * ridgeDetail - 0.35) * 0.065;

  return clamp01(elev);
}

/**
 * Converts normalized bathymetry [0, 1] into world-space Y coordinate inside the cutaway slab.
 * Slab floor sits around y = -4.2 to y = +1.35; ocean surface floats at y = +4.65.
 */
export const BATHY_SLAB_WIDTH = 28.0;
export const BATHY_SLAB_DEPTH = 22.0;
export const BATHY_MIN_Y = -4.25;
export const BATHY_MAX_Y = 1.45;
export const BATHY_BASE_Y = -5.65;
export const WATER_SURFACE_Y = 4.55;

export function sampleBathymetryWorldY(worldX: number, worldZ: number): number {
  const u = clamp01(worldX / BATHY_SLAB_WIDTH + 0.5);
  const v = clamp01(worldZ / BATHY_SLAB_DEPTH + 0.5);
  const h = sampleBathymetryNormalized(u, v);
  return BATHY_MIN_Y + h * (BATHY_MAX_Y - BATHY_MIN_Y);
}

export function bathymetryWorldYToDepthMeters(worldY: number): number {
  const frac = clamp01((WATER_SURFACE_Y - worldY) / (WATER_SURFACE_Y - BATHY_MIN_Y));
  return Math.round(95 + frac * 3555);
}

export interface BakedBathymetryBundle {
  readonly dataTexture: THREE.DataTexture;
  readonly heightGrid: Float32Array;
  readonly size: number;
}

/**
 * Bakes static Red Sea / Bab el-Mandeb height, slope, curvature, and acoustic backscatter
 * ONCE at init into a 512x512 RGBA DataTexture (enforcing SwiftShader 60 FPS zero-stall law).
 */
export function bakeBathymetryDataTexture(
  size = 512,
  registry?: DisposableRegistry,
): BakedBathymetryBundle {
  const heightGrid = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      heightGrid[y * size + x] = sampleBathymetryNormalized(u, v);
    }
  }

  const rgba = new Uint8Array(new ArrayBuffer(size * size * 4));
  const sampleAt = (ix: number, iy: number): number => {
    const cx = ix < 0 ? 0 : ix >= size ? size - 1 : ix;
    const cy = iy < 0 ? 0 : iy >= size ? size - 1 : iy;
    return heightGrid[cy * size + cx];
  };

  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const h = heightGrid[y * size + x];
      const hL = sampleAt(x - 1, y);
      const hR = sampleAt(x + 1, y);
      const hD = sampleAt(x, y - 1);
      const hU = sampleAt(x, y + 1);

      const gx = (hR - hL) * size * 0.085;
      const gy = (hU - hD) * size * 0.085;
      const slope = clamp01(Math.hypot(gx, gy) * 1.15);

      const laplacian = (hL + hR + hD + hU) * 0.25 - h;
      const curvature = clamp01(0.5 - laplacian * 48.0);

      // Acoustic backscatter: exposed steep basalt & axial ridges return stronger sonar echo
      const microGrain = fbm2D(u * 26.0, v * 26.0, 2, 419);
      const backscatter = clamp01(slope * 0.55 + Math.abs(curvature - 0.5) * 0.65 + microGrain * 0.35);

      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(h * 255);
      rgba[idx + 1] = Math.round(slope * 255);
      rgba[idx + 2] = Math.round(curvature * 255);
      rgba[idx + 3] = Math.round(backscatter * 255);
    }
  }

  const dataTexture = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  dataTexture.colorSpace = THREE.NoColorSpace;
  dataTexture.wrapS = THREE.ClampToEdgeWrapping;
  dataTexture.wrapT = THREE.ClampToEdgeWrapping;
  dataTexture.magFilter = THREE.LinearFilter;
  dataTexture.minFilter = THREE.LinearMipmapLinearFilter;
  dataTexture.generateMipmaps = true;
  dataTexture.needsUpdate = true;

  registry?.track(dataTexture);

  return { dataTexture, heightGrid, size };
}

// ---------------------------------------------------------------------------
// 1. BathymetrySonarGLSL — Abyssal Seafloor Cutaway + MBES Swath + ROV Pool
// ---------------------------------------------------------------------------

export const BATHYMETRY_SONAR_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const BATHYMETRY_SONAR_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uBathymetryMap;
  uniform float uTime;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uAmbientSky;
  uniform vec3 uWaterDeepColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uSonarEnabled;
  uniform float uSonarSweepV;
  uniform vec3 uRovPos;
  uniform vec3 uFaultPos;
  uniform float uFaultActive;
  uniform float uLightingMode;
  uniform float uPfeOverlay;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    // Single-tap pre-baked 512x512 bathymetry DataTexture (zero per-fragment multi-octave FBM!)
    vec4 bathy = texture2D(uBathymetryMap, vUv);
    float elev = bathy.r;        // 0 = -3650m abyssal rift, 1 = -120m shelf crest
    float slope = bathy.g;       // 0 = flat sediment, 1 = fractured basalt escarpment
    float curv = bathy.b;        // >0.5 ridge crest, <0.5 trench floor
    float backscatter = bathy.a; // MBES acoustic hardness

    // Deep Abyssal Cobalt & Warm Copper-Gold hypsometric palette
    vec3 abyssFloor   = vec3(0.025, 0.095, 0.195);
    vec3 trenchSlope  = vec3(0.055, 0.185, 0.305);
    vec3 basaltCliff  = vec3(0.115, 0.155, 0.225);
    vec3 shelfTeal    = vec3(0.145, 0.345, 0.445);
    vec3 shelfSand    = vec3(0.490, 0.415, 0.310);
    vec3 copperMineral = vec3(0.760, 0.490, 0.245);

    vec3 baseCol = mix(abyssFloor, trenchSlope, smoothstep(0.08, 0.44, elev));
    baseCol = mix(baseCol, shelfTeal, smoothstep(0.42, 0.78, elev));
    baseCol = mix(baseCol, shelfSand, smoothstep(0.76, 0.98, elev));

    // Exposed dark basalt on steep fracture escarpments + subtle warm copper-ochre rift seams
    baseCol = mix(baseCol, basaltCliff, slope * 0.62);
    float riftSeam = smoothstep(0.56, 0.85, curv) * (1.0 - smoothstep(0.32, 0.65, elev));
    baseCol = mix(baseCol, copperMineral * 0.58, riftSeam * 0.42);

    // Subtle stratified lighting shift for Golden Surface vs Night NOC presets
    if (uLightingMode > 0.5 && uLightingMode < 1.5) {
      baseCol *= vec3(1.14, 1.05, 0.94);
    } else if (uLightingMode >= 1.5) {
      baseCol *= vec3(0.78, 0.90, 1.12);
    }

    // Crisp anti-aliased bathymetric hypsometric iso-contours (250m minor + 1000m major copper-gold)
    float minorWave = abs(fract(elev * 14.0) - 0.5);
    float minorLine = 1.0 - smoothstep(0.0, 0.055, minorWave);
    float majorWave = abs(fract(elev * 3.5) - 0.5);
    float majorLine = 1.0 - smoothstep(0.0, 0.032, majorWave);
    vec3 minorInk = vec3(0.16, 0.68, 0.84);
    vec3 majorInk = vec3(0.92, 0.68, 0.36);
    baseCol = mix(baseCol, minorInk, minorLine * 0.26);
    baseCol = mix(baseCol, majorInk, majorLine * 0.42);

    // Lambert + Rim + Pelagic Beer-Lambert depth absorption
    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uSunDirection);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float NdotL = max(dot(N, L), 0.0);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 42.0) * (0.18 + backscatter * 0.32);

    float depthMetersNorm = clamp((4.55 - vWorldPos.y) / 9.2, 0.0, 1.0);
    // Beer-Lambert wavelength-selective pelagic extinction (red attenuates fast, blue-cyan penetrates)
    vec3 transmittance = exp(-vec3(1.85, 0.82, 0.44) * depthMetersNorm * (0.72 + 0.18 * (1.0 - uLightingMode * 0.3)));
    vec3 lit = baseCol * (uAmbientSky * 0.52 + uSunColor * NdotL * 1.18 * transmittance);
    lit += uSunColor * spec * transmittance * 0.45;

    // Subtle animated sunlit pelagic caustic shimmer on upper continental shelves
    float shelfCausticMask = smoothstep(0.42, 0.92, elev) * (1.0 - smoothstep(1.4, 2.0, uLightingMode));
    float c1 = sin(vWorldPos.x * 1.35 + uTime * 1.15) * cos(vWorldPos.z * 1.45 - uTime * 0.92);
    float c2 = sin((vWorldPos.x + vWorldPos.z) * 1.95 - uTime * 1.35);
    float caustic = pow(clamp(0.5 + 0.5 * (c1 * 0.6 + c2 * 0.4), 0.0, 1.0), 5.0);
    lit += vec3(0.32, 0.85, 0.98) * caustic * shelfCausticMask * 0.24;

    // Live 128-beam Multibeam Echosounder (MBES) Swath Highlight sweeping along trench
    if (uSonarEnabled > 0.5) {
      float sweepZ = mix(-10.5, 10.5, uSonarSweepV);
      float dz = vWorldPos.z - sweepZ;
      float leadingEdge = exp(-pow(dz / 0.55, 2.0));
      float trail = smoothstep(4.2, 0.0, abs(dz)) * step(dz, 0.25) * 0.45;
      float beamTicks = 0.72 + 0.28 * sin(vWorldPos.x * 8.5);
      float swathBand = (leadingEdge * 1.25 + trail) * beamTicks;
      vec3 sonarCol = mix(vec3(0.05, 0.86, 0.96), vec3(0.96, 0.75, 0.32), backscatter);
      lit += sonarCol * swathBand * (0.38 + backscatter * 0.62);
    }

    // Optional PFE DC voltage thermal-field ground return overlay along trench axis
    if (uPfeOverlay > 0.5) {
      float axisGrad = clamp((vWorldPos.z + 11.0) / 22.0, 0.0, 1.0);
      vec3 pfeTint = mix(vec3(0.06, 0.82, 0.92), vec3(0.96, 0.58, 0.16), axisGrad);
      float riftMask = 1.0 - smoothstep(0.08, 0.46, abs(vUv.x - 0.5));
      lit = mix(lit, lit + pfeTint * 0.34, riftMask * 0.72);
    }

    // Hovering Deep-Sea ROV Dual-LED Floodlight Pool on the seafloor
    vec2 rovDeltaXZ = vWorldPos.xz - uRovPos.xz;
    float rovDist = length(rovDeltaXZ);
    float rovPool = exp(-rovDist * rovDist * 0.18) * smoothstep(7.5, 0.4, abs(uRovPos.y - vWorldPos.y));
    lit += vec3(0.98, 0.90, 0.68) * rovPool * (0.65 + 0.35 * NdotL);

    // Sparking severed optical cable crimson fault pool on seabed
    if (uFaultActive > 0.5) {
      float fDist = length(vWorldPos - uFaultPos);
      float faultPulse = 0.68 + 0.32 * sin(uTime * 6.5);
      float faultGlow = exp(-fDist * fDist * 0.36) * faultPulse;
      float shockRing = exp(-pow(abs(fDist - mod(uTime * 2.4, 4.8)) * 2.2, 2.0)) * smoothstep(4.8, 0.2, fDist);
      lit += vec3(0.98, 0.22, 0.34) * (faultGlow * 0.95 + shockRing * 0.65);
    }

    // Distance pelagic haze
    float camDist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(camDist * uFogDensity, 1.35));
    vec3 finalCol = mix(lit, uFogColor, clamp(fogFactor * 0.72, 0.0, 0.82));

    gl_FragColor = vec4(finalCol, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createBathymetrySonarMaterial(
  bathymetryMap: THREE.DataTexture,
  palette: PelagicPalette,
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: BATHYMETRY_SONAR_VERTEX_SHADER,
    fragmentShader: BATHYMETRY_SONAR_FRAGMENT_SHADER,
    uniforms: {
      uBathymetryMap: { value: bathymetryMap },
      uTime: { value: 0 },
      uSunDirection: { value: new THREE.Vector3(...palette.sunDir).normalize() },
      uSunColor: { value: new THREE.Color(palette.sunColorHex) },
      uAmbientSky: { value: new THREE.Color(palette.hemiSkyHex) },
      uWaterDeepColor: { value: new THREE.Color(palette.waterDeepHex) },
      uFogColor: { value: new THREE.Color(palette.fogHex) },
      uFogDensity: { value: palette.fogDensity },
      uSonarEnabled: { value: 1.0 },
      uSonarSweepV: { value: 0.45 },
      uRovPos: { value: new THREE.Vector3(0.4, -2.1, 0.4) },
      uFaultPos: { value: new THREE.Vector3(0.2, -3.5, 0.2) },
      uFaultActive: { value: 1.0 },
      uLightingMode: { value: palette.lightingModeIndex },
      uPfeOverlay: { value: 0.0 },
    },
  });
  mat.userData.tvtCustomShader = 'BathymetrySonarGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 2. PelagicWaterCapGLSL — Translucent Shimmering Ocean Surface Slab Cap
// ---------------------------------------------------------------------------

export const PELAGIC_WATER_CAP_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    // Smooth distance-friendly ocean swell displacement
    float w1 = sin(wp.x * 0.48 + wp.z * 0.34 + uTime * 1.45) * 0.11;
    float w2 = sin(-wp.x * 0.32 + wp.z * 0.62 - uTime * 1.85) * 0.075;
    float w3 = cos(wp.x * 0.92 - wp.z * 0.55 + uTime * 2.25) * 0.04;
    // Pin outer perimeter slightly so water edge mates seamlessly to cutaway glass rim
    float edgeDamp = smoothstep(0.0, 0.06, uv.x) * smoothstep(1.0, 0.94, uv.x)
                   * smoothstep(0.0, 0.06, uv.y) * smoothstep(1.0, 0.94, uv.y);
    wp.y += (w1 + w2 + w3) * (0.28 + 0.72 * edgeDamp);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const PELAGIC_WATER_CAP_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uZenithColor;
  uniform vec3 uWaterSurfaceColor;
  uniform vec3 uWaterDeepColor;
  uniform vec4 uShipWake; // x, z, headingRad, strength

  varying vec3 vWorldPos;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  // Capped at 2 octaves for 60 FPS SwiftShader parity
  float fbm2(vec2 p) {
    return 0.62 * vnoise(p) + 0.38 * vnoise(p * 2.12 + vec2(1.7, -2.3));
  }

  void main() {
    float t = uTime;
    vec2 p = vWorldPos.xz;

    // Analytic wave gradient + 2-octave micro-ripple normal
    float gx = cos(p.x * 0.48 + p.y * 0.34 + t * 1.45) * 0.14 - cos(-p.x * 0.32 + p.y * 0.62 - t * 1.85) * 0.08;
    float gz = cos(p.x * 0.48 + p.y * 0.34 + t * 1.45) * 0.10 + cos(-p.x * 0.32 + p.y * 0.62 - t * 1.85) * 0.11;
    float ripA = fbm2(p * 0.85 + vec2(t * 0.28, -t * 0.22));
    float ripB = fbm2(p * 1.45 - vec2(t * 0.18, t * 0.31));
    vec3 N = normalize(vec3(-(gx + (ripA - 0.5) * 0.26), 1.0, -(gz + (ripB - 0.5) * 0.26)));

    vec3 V = normalize(cameraPosition - vWorldPos);
    float NdotV = max(abs(dot(N, V)), 0.02);
    float fresnel = 0.04 + 0.96 * pow(1.0 - NdotV, 4.2);

    vec3 R = reflect(-V, N);
    vec3 skyRefl = mix(uHorizonColor, uZenithColor, pow(clamp(abs(R.y), 0.0, 1.0), 0.6));

    // GGX-like sharp sun/moon specular glitter
    vec3 L = normalize(uSunDirection);
    vec3 H = normalize(V + L);
    float NdotH = max(dot(N, H), 0.0);
    float specTight = pow(NdotH, 160.0) * 1.65;
    float specBroad = pow(NdotH, 26.0) * 0.32;
    vec3 glitter = uSunColor * (specTight + specBroad);

    // CS Rene Descartes Kelvin wake & thruster foam ring
    float wakeFoam = 0.0;
    if (uShipWake.w > 0.01) {
      vec2 rel = p - uShipWake.xy;
      float c = cos(uShipWake.z);
      float s = sin(uShipWake.z);
      float along = -(rel.x * c + rel.y * s);
      float across = -rel.x * s + rel.y * c;
      float hullRing = exp(-pow((length(rel * vec2(0.85, 0.55)) - 1.65) * 1.9, 2.0)) * 0.55;
      if (along > 0.4 && along < 12.0) {
        float halfW = 0.7 + along * 0.34;
        float arm = exp(-pow((abs(across) - halfW) * 1.65, 2.0)) * exp(-along * 0.22);
        float stern = exp(-across * across * 1.4) * exp(-along * 0.38);
        wakeFoam = clamp((arm * 0.78 + stern * 0.85) * uShipWake.w, 0.0, 1.0);
      }
      wakeFoam = max(wakeFoam, hullRing * uShipWake.w * (0.65 + 0.35 * ripA));
    }

    // Crisp luminous glass-cutaway edge highlight around slab perimeter
    float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
    float rimGlow = 1.0 - smoothstep(0.0, 0.022, edgeDist);

    vec3 waterCol = mix(uWaterDeepColor, uWaterSurfaceColor, 0.48 + 0.34 * ripA);
    vec3 color = mix(waterCol, skyRefl, clamp(fresnel * 0.95, 0.14, 0.88));
    color += glitter;
    color = mix(color, vec3(0.86, 0.95, 0.99), wakeFoam * 0.78);
    color += vec3(0.28, 0.88, 1.0) * rimGlow * 0.62;

    // Translucent optical window so subsea cables, EDFA repeaters, and ROV shine clearly below
    float alpha = clamp(0.26 + fresnel * 0.54 + wakeFoam * 0.35 + rimGlow * 0.35, 0.24, 0.84);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPelagicWaterCapMaterial(palette: PelagicPalette): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: PELAGIC_WATER_CAP_VERTEX_SHADER,
    fragmentShader: PELAGIC_WATER_CAP_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uSunDirection: { value: new THREE.Vector3(...palette.sunDir).normalize() },
      uSunColor: { value: new THREE.Color(palette.sunColorHex) },
      uHorizonColor: { value: new THREE.Color(palette.skyHorizonHex) },
      uZenithColor: { value: new THREE.Color(palette.skyZenithHex) },
      uWaterSurfaceColor: { value: new THREE.Color(palette.waterSurfaceHex) },
      uWaterDeepColor: { value: new THREE.Color(palette.waterDeepHex) },
      uShipWake: { value: new THREE.Vector4(0, 0, 0, 1.0) },
    },
  });
  mat.userData.tvtCustomShader = 'WaterFresnelGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 3. PelagicWaterColumnGLSL — Translucent 4-Wall Ocean Volume Cutaway Curtain
// ---------------------------------------------------------------------------

export const PELAGIC_WATER_COLUMN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const PELAGIC_WATER_COLUMN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSurfaceTint;
  uniform vec3 uAbyssTint;
  uniform vec3 uSunColor;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    // vUv.y = 1 at water surface (+4.55), 0 at seabed rim
    float depthFrac = clamp(vUv.y, 0.0, 1.0);
    vec3 col = mix(uAbyssTint, uSurfaceTint, pow(depthFrac, 1.45));

    // Subtle descending pelagic god-rays in upper photic zone
    float ray1 = 0.5 + 0.5 * sin(vUv.x * 26.0 + depthFrac * 4.5 - uTime * 0.65);
    float ray2 = 0.5 + 0.5 * sin(vUv.x * 41.0 - depthFrac * 3.0 + uTime * 0.45);
    float rays = pow(ray1 * 0.6 + ray2 * 0.4, 3.0) * smoothstep(0.18, 0.98, depthFrac);
    col += uSunColor * rays * 0.24;

    // Crisp oceanographic depth scale striations (-1000m, -2000m, -3000m) + bright surface meniscus
    float depthTicks = 1.0 - smoothstep(0.0, 0.018, abs(fract(depthFrac * 4.0) - 0.5));
    float topMeniscus = smoothstep(0.955, 1.0, depthFrac);
    col += vec3(0.28, 0.85, 0.98) * (depthTicks * 0.14 + topMeniscus * 0.58);

    // Vertical corner bevel glow
    float edgeX = min(vUv.x, 1.0 - vUv.x);
    float cornerLine = 1.0 - smoothstep(0.0, 0.014, edgeX);
    col += vec3(0.24, 0.78, 0.96) * cornerLine * 0.35;

    float alpha = clamp(0.12 + depthFrac * 0.14 + topMeniscus * 0.34 + cornerLine * 0.24, 0.10, 0.56);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPelagicWaterColumnMaterial(palette: PelagicPalette): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: PELAGIC_WATER_COLUMN_VERTEX_SHADER,
    fragmentShader: PELAGIC_WATER_COLUMN_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uSurfaceTint: { value: new THREE.Color(palette.waterSurfaceHex) },
      uAbyssTint: { value: new THREE.Color(palette.waterDeepHex) },
      uSunColor: { value: new THREE.Color(palette.sunColorHex) },
    },
  });
  mat.userData.tvtCustomShader = 'PelagicWaterColumnGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 4. PlanetaryAtmosphereLimbGLSL — Cam #2 Global DWDM Orbital Earth + Limb
// ---------------------------------------------------------------------------

interface ContinentEllipse {
  readonly lat: number;
  readonly lon: number;
  readonly rLat: number;
  readonly rLon: number;
  readonly rot?: number;
}

const EARTH_CONTINENTS: readonly ContinentEllipse[] = [
  // North America
  { lat: 46, lon: -102, rLat: 20, rLon: 28 },
  { lat: 34, lon: -96, rLat: 13, rLon: 20 },
  { lat: 21, lon: -101, rLat: 8, rLon: 8 },
  // South America
  { lat: -12, lon: -60, rLat: 19, rLon: 16 },
  { lat: -36, lon: -66, rLat: 14, rLon: 8 },
  // Europe & UK
  { lat: 49, lon: 14, rLat: 11, rLon: 20 },
  { lat: 60, lon: 18, rLat: 9, rLon: 14 },
  { lat: 53, lon: -3, rLat: 5, rLon: 5 },
  // Africa & Madagascar
  { lat: 14, lon: 16, rLat: 18, rLon: 26 },
  { lat: -14, lon: 24, rLat: 18, rLon: 13 },
  { lat: -20, lon: 47, rLat: 6, rLon: 3 },
  // Arabia & Middle East
  { lat: 24, lon: 45, rLat: 10, rLon: 11 },
  // Eurasia & India & East Asia
  { lat: 58, lon: 84, rLat: 16, rLon: 54 },
  { lat: 36, lon: 96, rLat: 16, rLon: 26 },
  { lat: 21, lon: 78, rLat: 12, rLon: 9 },
  { lat: 14, lon: 104, rLat: 10, rLon: 8 },
  { lat: 36, lon: 138, rLat: 6, rLon: 5 },
  // Indonesia & Australia
  { lat: -2, lon: 116, rLat: 5, rLon: 14 },
  { lat: -25, lon: 134, rLat: 11, rLon: 18 },
  // Greenland
  { lat: 72, lon: -42, rLat: 9, rLon: 15 },
];

const MAJOR_CITY_LIGHTS: ReadonlyArray<readonly [number, number, number]> = [
  [40.2, -74.0, 1.0],  // NY
  [33.9, -118.4, 0.95], // LAX
  [50.8, -4.5, 0.9],   // CRW / London
  [48.8, 2.3, 0.95],   // Paris
  [43.3, 5.4, 0.92],   // MRS
  [30.0, 32.5, 0.95],  // SUZ / Cairo
  [25.2, 55.3, 0.9],   // Dubai
  [19.1, 72.8, 1.0],   // BOM
  [1.3, 103.6, 1.0],   // SGP
  [35.0, 139.9, 1.0],  // TYO
  [31.2, 121.5, 0.95], // Shanghai
  [-33.9, 18.4, 0.82], // Cape Town
];

export function bakeProceduralEarthDataTexture(
  size = 512,
  registry?: DisposableRegistry,
): THREE.DataTexture {
  const rgba = new Uint8Array(new ArrayBuffer(size * size * 4));

  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    const lat = (v - 0.5) * 180; // Three SphereGeometry UV v=0 south pole, v=1 north pole
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const lon = u * 360 - 180;

      const coastWarp =
        (fbm2D(u * 14.0, v * 7.0, 4, 503) - 0.5) * 9.5 +
        (fbm2D(u * 36.0, v * 18.0, 3, 911) - 0.5) * 3.8;
      let landScore = 0;
      for (const c of EARTH_CONTINENTS) {
        let dLon = lon - c.lon;
        if (dLon > 180) dLon -= 360;
        if (dLon < -180) dLon += 360;
        const dLat = lat - c.lat;
        const nDist = Math.hypot(dLat / c.rLat, dLon / c.rLon);
        const s = 1 - smoothstep(0.66, 1.04, nDist + coastWarp * 0.026);
        if (s > landScore) landScore = s;
      }

      // Carve crisp Red Sea, Persian Gulf & Mediterranean channels so Bab el-Mandeb stands out!
      const redSeaDist = Math.abs(lon - (32.5 + (30 - lat) * 0.62));
      if (lat > 12 && lat < 30 && redSeaDist < 3.8) {
        landScore *= smoothstep(1.3, 3.8, redSeaDist);
      }
      if (lat > 31 && lat < 42 && lon > -5 && lon < 34) {
        landScore *= 0.08;
      }

      const landMask = clamp01(smoothstep(0.38, 0.49, landScore));
      const ridgeNoise = 1 - Math.abs(fbm2D(u * 22.0, v * 11.0, 3, 613) * 2 - 1);
      const shelfBathy = clamp01(
        smoothstep(0.08, 0.44, landScore) * 0.58 + ridgeNoise * ridgeNoise * 0.42,
      );

      // Crisp night city-light constellations around CLS hubs & coastal belts
      let cityGlow = 0;
      for (const [cLat, cLon, weight] of MAJOR_CITY_LIGHTS) {
        let dLon = lon - cLon;
        if (dLon > 180) dLon -= 360;
        if (dLon < -180) dLon += 360;
        const d = Math.hypot(lat - cLat, dLon);
        cityGlow = Math.max(cityGlow, Math.exp(-d * d * 0.085) * weight);
      }
      const coastalCluster =
        landMask *
        (1 - smoothstep(0.49, 0.78, landScore)) *
        smoothstep(0.58, 0.88, smoothNoise(u * 120, v * 60, 811));
      const totalCity = clamp01(cityGlow * 1.15 + coastalCluster * 0.65);

      const mountain = clamp01(landMask * (fbm2D(u * 24.0, v * 12.0, 4, 727) * 0.65 + ridgeNoise * 0.35));

      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(landMask * 255);
      rgba[idx + 1] = Math.round(shelfBathy * 255);
      rgba[idx + 2] = Math.round(totalCity * 255);
      rgba[idx + 3] = Math.round(mountain * 255);
    }
  }

  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  registry?.track(tex);
  return tex;
}

export const PLANETARY_EARTH_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const PLANETARY_EARTH_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uEarthMap;
  uniform float uTime;
  uniform vec3 uSunDirection;
  uniform vec3 uLimbColor;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  // 2-octave clouds (SwiftShader 60 FPS cap)
  float clouds2(vec2 uv, float t) {
    vec2 p = vec2(uv.x * 8.0 + t * 0.015, uv.y * 4.5);
    float c = 0.65 * vnoise(p) + 0.35 * vnoise(p * 2.15 + vec2(-t * 0.02, 1.4));
    return smoothstep(0.56, 0.84, c);
  }

  void main() {
    vec4 data = texture2D(uEarthMap, vUv);
    float land = data.r;
    float bathy = data.g;
    float cityLights = data.b;
    float relief = data.a;

    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDirection);

    float NdotL = dot(N, L);
    float dayMask = smoothstep(-0.18, 0.24, NdotL);
    float twilightBand = exp(-pow((NdotL + 0.02) / 0.16, 2.0));

    // Deep rich abyssal ocean bathymetry vs sharp continental landmass relief
    vec3 oceanDeep = vec3(0.014, 0.058, 0.145);
    vec3 oceanShelf = vec3(0.036, 0.178, 0.315);
    vec3 oceanCol = mix(oceanDeep, oceanShelf, bathy);

    // Subtle lat/lon oceanic graticule lines for precision GIS aesthetic
    float gratLon = 1.0 - smoothstep(0.0, 0.015, abs(fract(vUv.x * 18.0) - 0.5));
    float gratLat = 1.0 - smoothstep(0.0, 0.015, abs(fract(vUv.y * 9.0) - 0.5));
    oceanCol += vec3(0.06, 0.24, 0.36) * max(gratLon, gratLat) * 0.22;

    vec3 landLow = vec3(0.075, 0.155, 0.145);
    vec3 landArid = vec3(0.285, 0.225, 0.165);
    vec3 landHigh = vec3(0.42, 0.36, 0.29);
    vec3 landCol = mix(landLow, landArid, smoothstep(0.26, 0.62, relief));
    landCol = mix(landCol, landHigh, smoothstep(0.62, 0.92, relief));
    float coastEdge = smoothstep(0.15, 0.5, land) * (1.0 - smoothstep(0.5, 0.85, land));

    vec3 surfaceAlbedo = mix(oceanCol, landCol, land) + vec3(0.18, 0.52, 0.64) * coastEdge * 0.22;
    float dayLight = max(NdotL, 0.0) * 1.1 + 0.1;
    vec3 litDay = surfaceAlbedo * dayLight;

    // GGX ocean specular sun glint on sunlit ocean hemisphere
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 86.0) * (1.0 - land) * dayMask;
    litDay += vec3(1.0, 0.86, 0.62) * spec * 0.65;

    // Warm night-side CLS & metropolitan city lights across solar terminator
    vec3 nightBase = surfaceAlbedo * 0.24 + vec3(0.01, 0.025, 0.058);
    vec3 warmCities = vec3(1.0, 0.74, 0.34) * cityLights * (1.0 - dayMask * 0.82) * 1.85;
    vec3 color = mix(nightBase + warmCities, litDay, dayMask);

    // Golden-copper solar terminator scatter
    color += vec3(0.92, 0.48, 0.22) * twilightBand * 0.34;

    // 2-octave crisp tropospheric cloud wisps
    float cl = clouds2(vUv, uTime);
    vec3 cloudShade = mix(vec3(0.08, 0.14, 0.24), vec3(0.84, 0.91, 0.98), dayMask);
    color = mix(color, cloudShade, cl * 0.26);

    // Cobalt-gold Rayleigh Fresnel atmospheric rim glow
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
    vec3 limbTint = mix(uLimbColor, vec3(0.98, 0.74, 0.38), twilightBand * 0.65);
    color += limbTint * fresnel * (0.48 + 0.62 * dayMask);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const PLANETARY_LIMB_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const PLANETARY_LIMB_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDirection;
  uniform vec3 uCobaltColor;
  uniform vec3 uGoldColor;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDirection);
    float rim = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 3.4);
    float sunFactor = smoothstep(-0.35, 0.65, dot(N, L));
    vec3 col = mix(uCobaltColor, uGoldColor, pow(sunFactor, 1.8) * 0.48) * (0.65 + 1.25 * sunFactor);
    float alpha = clamp(rim * (0.35 + 0.55 * sunFactor), 0.0, 0.85);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPlanetaryEarthMaterial(earthMap: THREE.DataTexture): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: PLANETARY_EARTH_VERTEX_SHADER,
    fragmentShader: PLANETARY_EARTH_FRAGMENT_SHADER,
    uniforms: {
      uEarthMap: { value: earthMap },
      uTime: { value: 0 },
      uSunDirection: { value: new THREE.Vector3(0.75, 0.35, 0.55).normalize() },
      uLimbColor: { value: new THREE.Color('#2ca8e8') },
    },
  });
  mat.userData.tvtCustomShader = 'PlanetaryAtmosphereLimbGLSL:surface';
  return mat;
}

export function createPlanetaryLimbMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: PLANETARY_LIMB_VERTEX_SHADER,
    fragmentShader: PLANETARY_LIMB_FRAGMENT_SHADER,
    uniforms: {
      uSunDirection: { value: new THREE.Vector3(0.75, 0.35, 0.55).normalize() },
      uCobaltColor: { value: new THREE.Color('#28a7f0') },
      uGoldColor: { value: new THREE.Color('#f4a653') },
    },
  });
  mat.userData.tvtCustomShader = 'PlanetaryAtmosphereLimbGLSL:halo';
  return mat;
}
