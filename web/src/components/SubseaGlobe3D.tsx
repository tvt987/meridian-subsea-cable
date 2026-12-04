import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { LANDING_HUBS, SUBSEA_CABLES } from "../engine/catalog";
import type { CameraPreset, FaultRerouteResponse, GeoWaypoint, SubseaCable } from "../engine/types";
import { formatFpsTelemetry } from "../engine/wave9Runtime";
import type { TranslationBundle } from "../i18n/translations";

interface SubseaGlobe3DProps {
  selectedCableId: string;
  faultActive: boolean;
  faultReroute: FaultRerouteResponse | null;
  additionalCutCableIds: readonly string[];
  cameraPreset: CameraPreset;
  autoSpin: boolean;
  cameraResetToken: number;
  onToggleAutoSpin: () => void;
  onCameraPresetChange: (preset: CameraPreset) => void;
  onSelectCable: (cableId: string) => void;
  t: TranslationBundle;
}

const GLOBE_RADIUS = 1.0;

function latLonToVec3(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

function cameraPosForPreset(preset: CameraPreset): THREE.Vector3 {
  switch (preset) {
    case "RED_SEA":
      return latLonToVec3(20, 44, 2.38);
    case "PACIFIC":
      return latLonToVec3(22, 174, 2.75);
    case "GLOBAL":
    default:
      return latLonToVec3(20, 22, 3.28);
  }
}

function buildCableCurve(waypoints: readonly GeoWaypoint[], altitudeBoost: number): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const subSteps = 4;

  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    let dLon = b.lon - a.lon;
    if (dLon > 180) dLon -= 360;
    if (dLon < -180) dLon += 360;

    for (let s = 0; s < subSteps; s++) {
      const frac = (i + s / subSteps) / (waypoints.length - 1);
      const localT = s / subSteps;
      const lat = a.lat + (b.lat - a.lat) * localT;
      let lon = a.lon + dLon * localT;
      if (lon > 180) lon -= 360;
      if (lon < -180) lon += 360;
      const arch = Math.sin(Math.PI * frac) * altitudeBoost;
      pts.push(latLonToVec3(lat, lon, GLOBE_RADIUS + 0.008 + arch));
    }
  }

  const last = waypoints[waypoints.length - 1];
  pts.push(latLonToVec3(last.lat, last.lon, GLOBE_RADIUS + 0.008));
  return new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.35);
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  coords: readonly [number, number][],
  w: number,
  h: number,
): void {
  if (coords.length === 0) return;
  ctx.beginPath();
  for (let i = 0; i < coords.length; i++) {
    const [lon, lat] = coords[i];
    const x = ((lon + 180) / 360) * w;
    const y = ((90 - lat) / 180) * h;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function createBathymetricTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Abyssal bathymetric ocean gradient
    const oceanGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    oceanGrad.addColorStop(0, "#07202d");
    oceanGrad.addColorStop(0.28, "#051924");
    oceanGrad.addColorStop(0.5, "#04141d");
    oceanGrad.addColorStop(0.75, "#051a26");
    oceanGrad.addColorStop(1, "#072230");
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle abyssal ridge glow bands
    ctx.fillStyle = "rgba(6, 182, 212, 0.05)";
    for (let i = 0; i < 14; i++) {
      const y = (i / 14) * canvas.height;
      ctx.fillRect(0, y, canvas.width, 6);
    }

    // Hydrographic graticule lines (every 15 deg)
    ctx.strokeStyle = "rgba(34, 211, 238, 0.14)";
    ctx.lineWidth = 0.8;
    for (let lon = -180; lon <= 180; lon += 15) {
      const x = ((lon + 180) / 360) * canvas.width;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let lat = -75; lat <= 75; lat += 15) {
      const y = ((90 - lat) / 180) * canvas.height;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Equator accent
    ctx.strokeStyle = "rgba(6, 182, 212, 0.28)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, canvas.height / 2);
    ctx.lineTo(canvas.width, canvas.height / 2);
    ctx.stroke();

    // Stylized continental landmasses in muted deep coastal teal
    ctx.fillStyle = "#103342";
    ctx.strokeStyle = "#23738c";
    ctx.lineWidth = 1.6;

    const continents: readonly (readonly [number, number][])[] = [
      // North America
      [
        [-165, 65], [-140, 70], [-95, 70], [-60, 52], [-68, 43], [-75, 35], [-81, 25],
        [-90, 29], [-97, 25], [-88, 16], [-79, 9], [-85, 11], [-105, 20], [-117, 32],
        [-124, 48], [-142, 60], [-162, 58],
      ],
      // Greenland
      [[-52, 60], [-20, 70], [-22, 82], [-58, 80], [-60, 68]],
      // South America
      [
        [-78, 9], [-62, 10], [-48, 0], [-35, -8], [-40, -23], [-55, -36],
        [-68, -54], [-74, -46], [-71, -18], [-81, -5],
      ],
      // Europe
      [
        [-9, 37], [3, 43], [15, 45], [28, 41], [40, 48], [56, 62], [32, 70],
        [10, 63], [5, 52], [-5, 48], [-9, 43],
      ],
      // UK & Ireland
      [[-6, 50], [1, 51], [-1, 58], [-6, 57]],
      // Africa
      [
        [-17, 15], [-6, 36], [10, 37], [32, 31], [43, 12], [51, 11],
        [40, -10], [33, -26], [19, -35], [14, -22], [9, 3], [-8, 5],
      ],
      // Madagascar
      [[44, -25], [50, -13], [48, -25]],
      // Arabian Peninsula + Asia
      [
        [34, 31], [38, 22], [44, 13], [59, 22], [52, 28], [67, 25], [77, 8],
        [88, 22], [100, 14], [104, 2], [109, 12], [122, 31], [129, 38], [141, 46],
        [162, 60], [175, 67], [120, 73], [68, 70], [42, 52], [35, 37],
      ],
      // Japan
      [[130, 31], [140, 35], [145, 44], [140, 42], [135, 35]],
      // Indonesia / Maritime SE Asia
      [[95, 5], [105, -6], [118, -8], [128, -5], [116, 4], [103, 1]],
      // Australia
      [[114, -22], [130, -12], [142, -11], [153, -28], [146, -38], [130, -32], [115, -34]],
      // New Zealand
      [[167, -46], [178, -37], [174, -35], [166, -44]],
      // Antarctica band
      [[-180, -72], [-90, -74], [0, -70], [90, -68], [180, -72], [180, -89], [-180, -89]],
    ];

    for (const poly of continents) {
      drawPolygon(ctx, poly, canvas.width, canvas.height);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createHubLabelSprite(text: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 56;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "rgba(6, 19, 26, 0.86)";
    ctx.strokeStyle = "rgba(34, 211, 238, 0.72)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(6, 8, 148, 40, 10);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 22px "IBM Plex Mono", monospace';
    ctx.fillStyle = "#E7F6FA";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 80, 29);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.22, 0.078, 1);
  return sprite;
}

function SubseaMapSvgFallback({
  selectedCableId,
  faultActive,
  faultReroute,
  additionalCutCableIds,
  onSelectCable,
  t,
}: {
  selectedCableId: string;
  faultActive: boolean;
  faultReroute: FaultRerouteResponse | null;
  additionalCutCableIds: readonly string[];
  onSelectCable: (id: string) => void;
  t: TranslationBundle;
}) {
  const proj = (lat: number, lon: number) => ({
    x: ((lon + 180) / 360) * 900,
    y: ((90 - lat) / 180) * 440,
  });

  const severedSet = new Set<string>(
    faultActive && faultReroute
      ? [faultReroute.otdr.faultCableId, ...additionalCutCableIds]
      : [],
  );
  const bypassSet = new Set<string>(
    faultActive && faultReroute?.activeReroute ? faultReroute.activeReroute.cableIds : [],
  );

  return (
    <div style={{ padding: 14, width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center" }}>
      <div style={{ fontSize: "0.78rem", color: "#92BAC9", marginBottom: 8 }}>
        <strong style={{ color: "#22D3EE" }}>{t.globe.fallbackTitle}:</strong> {t.globe.fallbackNote}
      </div>
      <svg viewBox="0 0 900 440" className="chart-svg" role="img" aria-label={t.globe.fallbackTitle}>
        <rect x="0" y="0" width="900" height="440" fill="#051620" rx="10" />
        {[1, 2, 3, 4, 5].map((i) => (
          <line key={`h-${i}`} x1="0" y1={i * 73.3} x2="900" y2={i * 73.3} stroke="rgba(6,182,212,0.12)" />
        ))}
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <line key={`v-${i}`} x1={i * 100} y1="0" x2={i * 100} y2="440" stroke="rgba(6,182,212,0.12)" />
        ))}
        {SUBSEA_CABLES.map((cable) => {
          const isCut = severedSet.has(cable.id);
          const isBypass = bypassSet.has(cable.id);
          const isSel = cable.id === selectedCableId;
          const stroke = isCut ? "#F43F5E" : isBypass ? "#10B981" : isSel ? "#38BDF8" : "#06B6D4";
          const segments: string[] = [];
          for (let i = 0; i < cable.waypoints.length - 1; i++) {
            const a = cable.waypoints[i];
            const b = cable.waypoints[i + 1];
            if (Math.abs(b.lon - a.lon) > 180) continue;
            const pa = proj(a.lat, a.lon);
            const pb = proj(b.lat, b.lon);
            segments.push(`M ${pa.x.toFixed(1)} ${pa.y.toFixed(1)} L ${pb.x.toFixed(1)} ${pb.y.toFixed(1)}`);
          }
          return (
            <path
              key={cable.id}
              d={segments.join(" ")}
              fill="none"
              stroke={stroke}
              strokeWidth={isBypass || isCut || isSel ? 3.2 : 1.9}
              strokeDasharray={isCut ? "6 4" : undefined}
              opacity={isCut || isBypass || isSel ? 1 : 0.72}
              style={{ cursor: "pointer" }}
              onClick={() => onSelectCable(cable.id)}
            />
          );
        })}
        {LANDING_HUBS.map((hub) => {
          const p = proj(hub.lat, hub.lon);
          return (
            <g key={hub.id}>
              <circle cx={p.x} cy={p.y} r="5.5" fill="#22D3EE" stroke="#06131A" strokeWidth="1.5" />
              <text x={p.x + 8} y={p.y + 3} fill="#E7F6FA" fontSize="11" fontFamily="IBM Plex Mono, monospace">
                {hub.id}
              </text>
            </g>
          );
        })}
        {faultActive && faultReroute && (() => {
          const fp = proj(faultReroute.otdr.faultLat, faultReroute.otdr.faultLon);
          return (
            <g>
              <circle cx={fp.x} cy={fp.y} r="10" fill="rgba(244,63,94,0.28)" stroke="#F43F5E" strokeWidth="2" />
              <circle cx={fp.x} cy={fp.y} r="4" fill="#F43F5E" />
            </g>
          );
        })()}
      </svg>
    </div>
  );
}

interface PacketTrack {
  mesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  offset: number;
  speed: number;
}

export default function SubseaGlobe3D({
  selectedCableId,
  faultActive,
  faultReroute,
  additionalCutCableIds,
  cameraPreset,
  autoSpin,
  cameraResetToken,
  onToggleAutoSpin,
  onCameraPresetChange,
  onSelectCable,
  t,
}: SubseaGlobe3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const autoSpinRef = useRef(autoSpin);
  autoSpinRef.current = autoSpin;

  const targetCamRef = useRef<THREE.Vector3 | null>(null);

  useEffect(() => {
    targetCamRef.current = cameraPosForPreset(cameraPreset);
  }, [cameraPreset, cameraResetToken]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || webglFailed) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 760;
    const height = container.clientHeight || 510;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const initialPos = cameraPosForPreset(cameraPreset);
    camera.position.copy(initialPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 1.55;
    controls.maxDistance = 4.5;

    // Lighting — Abyssal hydrographic studio rim lighting
    scene.add(new THREE.AmbientLight(0x8be4f5, 1.05));
    const keyLight = new THREE.DirectionalLight(0xd8f8ff, 1.35);
    keyLight.position.set(4.5, 3.2, 4.0);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x10b981, 0.55);
    rimLight.position.set(-4.0, -2.0, -3.5);
    scene.add(rimLight);

    const disposables: Array<{ dispose: () => void }> = [];

    // Subtle deep-space telemetry backdrop particles
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(360 * 3);
    for (let i = 0; i < 360; i++) {
      const r = 8.5 + (i % 7) * 0.65;
      const theta = i * 2.3999632;
      const y = 1 - (i / 359) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      starPos[i * 3] = Math.cos(theta) * rad * r;
      starPos[i * 3 + 1] = y * r;
      starPos[i * 3 + 2] = Math.sin(theta) * rad * r;
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.032, transparent: true, opacity: 0.45 });
    scene.add(new THREE.Points(starGeo, starMat));
    disposables.push(starGeo, starMat);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // Bathymetric Earth Sphere
    const earthTex = createBathymetricTexture();
    const earthGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 64, 48);
    const earthMat = new THREE.MeshPhongMaterial({
      map: earthTex,
      specular: new THREE.Color(0x0c4a6e),
      shininess: 20,
      emissive: new THREE.Color(0x031119),
      emissiveIntensity: 0.55,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    worldGroup.add(earthMesh);
    disposables.push(earthTex, earthGeo, earthMat);

    // Atmospheric Teal Halo Shell
    const atmoGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.055, 48, 36);
    const atmoMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.09,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
    });
    worldGroup.add(new THREE.Mesh(atmoGeo, atmoMat));
    disposables.push(atmoGeo, atmoMat);

    const severedSet = new Set<string>(
      faultActive && faultReroute
        ? [faultReroute.otdr.faultCableId, ...additionalCutCableIds]
        : [],
    );
    const bypassSet = new Set<string>(
      faultActive && faultReroute?.activeReroute ? faultReroute.activeReroute.cableIds : [],
    );

    const packetTracks: PacketTrack[] = [];
    const photonGeo = new THREE.SphereGeometry(0.014, 10, 10);
    const cyanPhotonMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    const emeraldPhotonMat = new THREE.MeshBasicMaterial({ color: 0x6ee7b7 });
    disposables.push(photonGeo, cyanPhotonMat, emeraldPhotonMat);

    // Build all 11 DWDM Subsea Cable Arcs
    SUBSEA_CABLES.forEach((cable: SubseaCable, idx: number) => {
      const isCut = severedSet.has(cable.id);
      const isBypass = bypassSet.has(cable.id);
      const isSelected = cable.id === selectedCableId;

      const altitude = isBypass ? 0.038 : isSelected ? 0.032 : 0.024;
      const curve = buildCableCurve(cable.waypoints, altitude);
      const tubeRadius = isBypass ? 0.0085 : isCut ? 0.0075 : isSelected ? 0.007 : 0.0046;
      const tubeGeo = new THREE.TubeGeometry(curve, 72, tubeRadius, 8, false);

      const colorHex = isCut
        ? 0xf43f5e
        : isBypass
          ? 0x10b981
          : isSelected
            ? 0x38bdf8
            : 0x06b6d4;

      const tubeMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: isCut ? 0.85 : isBypass ? 0.98 : isSelected ? 0.96 : 0.72,
      });
      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      worldGroup.add(tubeMesh);
      disposables.push(tubeGeo, tubeMat);

      if (!isCut) {
        const packetCount = isBypass ? 4 : 2;
        for (let p = 0; p < packetCount; p++) {
          const mesh = new THREE.Mesh(photonGeo, isBypass ? emeraldPhotonMat : cyanPhotonMat);
          mesh.scale.setScalar(isBypass ? 1.25 : 0.9);
          worldGroup.add(mesh);
          packetTracks.push({
            mesh,
            curve,
            offset: (p / packetCount + idx * 0.13) % 1,
            speed: isBypass ? 0.24 : 0.13,
          });
        }
      }
    });

    // 8 Major Landing Hubs
    const hubGeo = new THREE.SphereGeometry(0.019, 14, 14);
    const hubMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const hubGoldMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const ringGeo = new THREE.RingGeometry(0.025, 0.036, 20);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.68,
    });
    disposables.push(hubGeo, hubMat, hubGoldMat, ringGeo, ringMat);

    const activeEndpoints = new Set<string>();
    if (faultActive && faultReroute) {
      activeEndpoints.add(faultReroute.sourceHubId);
      activeEndpoints.add(faultReroute.targetHubId);
    }

    LANDING_HUBS.forEach((hub) => {
      const pos = latLonToVec3(hub.lat, hub.lon, GLOBE_RADIUS + 0.012);
      const isPriority = activeEndpoints.has(hub.id);
      const node = new THREE.Mesh(hubGeo, isPriority ? hubGoldMat : hubMat);
      node.position.copy(pos);
      worldGroup.add(node);

      const halo = new THREE.Mesh(ringGeo, ringMat);
      halo.position.copy(pos);
      halo.lookAt(pos.clone().multiplyScalar(2));
      worldGroup.add(halo);

      const labelPos = latLonToVec3(hub.lat, hub.lon, GLOBE_RADIUS + 0.075);
      const sprite = createHubLabelSprite(hub.id);
      sprite.position.copy(labelPos);
      worldGroup.add(sprite);
      if (sprite.material.map) disposables.push(sprite.material.map);
      disposables.push(sprite.material);
    });

    // Crimson Anchor-Cut Fault Flash & Shockwave Rings
    let faultShockwaveA: THREE.Mesh | null = null;
    let faultShockwaveB: THREE.Mesh | null = null;
    let faultCore: THREE.Mesh | null = null;

    if (faultActive && faultReroute) {
      const fPos = latLonToVec3(faultReroute.otdr.faultLat, faultReroute.otdr.faultLon, GLOBE_RADIUS + 0.028);
      const coreGeo = new THREE.SphereGeometry(0.026, 16, 16);
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
      faultCore = new THREE.Mesh(coreGeo, coreMat);
      faultCore.position.copy(fPos);
      worldGroup.add(faultCore);

      const shockGeo = new THREE.RingGeometry(0.032, 0.048, 32);
      const shockMatA = new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      });
      const shockMatB = new THREE.MeshBasicMaterial({
        color: 0xfda4af,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.7,
      });

      faultShockwaveA = new THREE.Mesh(shockGeo, shockMatA);
      faultShockwaveA.position.copy(fPos);
      faultShockwaveA.lookAt(fPos.clone().multiplyScalar(2));
      worldGroup.add(faultShockwaveA);

      faultShockwaveB = new THREE.Mesh(shockGeo, shockMatB);
      faultShockwaveB.position.copy(fPos);
      faultShockwaveB.lookAt(fPos.clone().multiplyScalar(2));
      worldGroup.add(faultShockwaveB);

      disposables.push(coreGeo, coreMat, shockGeo, shockMatA, shockMatB);
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 760;
      const h = container.clientHeight || 510;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    const stopPresetOnDrag = () => {
      targetCamRef.current = null;
    };
    controls.addEventListener("start", stopPresetOnDrag);

    const reducedMotionQuery =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let prefersReducedMotion = reducedMotionQuery?.matches ?? false;
    const onReducedMotionChange = (ev: MediaQueryListEvent) => {
      prefersReducedMotion = ev.matches;
    };
    reducedMotionQuery?.addEventListener("change", onReducedMotionChange);

    let isPageHidden = typeof document !== "undefined" ? document.hidden : false;
    let isInViewport = true;
    let lastFrameTime = performance.now();
    let simElapsed = 0;
    let fpsWindowStart = lastFrameTime;
    let fpsFrames = 0;
    let fpsFrameMsSum = 0;
    let frameId = 0;

    const shouldRunLoop = () => !isPageHidden && isInViewport;

    const stopLoop = () => {
      if (frameId !== 0) {
        window.cancelAnimationFrame(frameId);
        frameId = 0;
      }
    };

    const animate = (now: number) => {
      if (!shouldRunLoop()) {
        frameId = 0;
        return;
      }
      frameId = window.requestAnimationFrame(animate);
      const rawMs = Math.max(0, now - lastFrameTime);
      const dt = Math.min(Math.max(0, (now - lastFrameTime) / 1000), 0.05);
      lastFrameTime = now;

      if (autoSpinRef.current && !prefersReducedMotion) {
        simElapsed += dt;
      }
      const elapsed = simElapsed;

      if (targetCamRef.current) {
        const camAlpha = prefersReducedMotion ? 1 : 1 - Math.exp(-5.0 * dt);
        camera.position.lerp(targetCamRef.current, camAlpha);
        worldGroup.rotation.y = THREE.MathUtils.lerp(worldGroup.rotation.y, 0, camAlpha);
        if (camera.position.distanceTo(targetCamRef.current) < 0.02 && Math.abs(worldGroup.rotation.y) < 0.01) {
          targetCamRef.current = null;
          worldGroup.rotation.y = 0;
        }
      } else if (autoSpinRef.current && !prefersReducedMotion) {
        worldGroup.rotation.y = (worldGroup.rotation.y + dt * 0.055) % (Math.PI * 2);
      }

      for (const track of packetTracks) {
        const u = (((track.offset + elapsed * track.speed) % 1) + 1) % 1;
        track.curve.getPointAt(u, track.mesh.position);
      }

      if (faultCore && faultShockwaveA && faultShockwaveB) {
        if (prefersReducedMotion) {
          faultCore.scale.setScalar(1.08);
          faultShockwaveA.scale.setScalar(1.9);
          (faultShockwaveA.material as THREE.MeshBasicMaterial).opacity = 0.65;
          faultShockwaveB.scale.setScalar(2.8);
          (faultShockwaveB.material as THREE.MeshBasicMaterial).opacity = 0.35;
        } else {
          const pulse = 1 + Math.sin(elapsed * 7.0) * 0.25;
          faultCore.scale.setScalar(pulse);

          const waveA = (elapsed * 1.1) % 1;
          faultShockwaveA.scale.setScalar(1 + waveA * 3.4);
          (faultShockwaveA.material as THREE.MeshBasicMaterial).opacity = (1 - waveA) * 0.92;

          const waveB = (elapsed * 1.1 + 0.5) % 1;
          faultShockwaveB.scale.setScalar(1 + waveB * 3.4);
          (faultShockwaveB.material as THREE.MeshBasicMaterial).opacity = (1 - waveB) * 0.85;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // Throttled 500ms Live FPS / Frame-Time telemetry pill (zero 60Hz React re-renders)
      fpsFrames += 1;
      fpsFrameMsSum += rawMs;
      const elapsedWindow = now - fpsWindowStart;
      if (elapsedWindow >= 500 && fpsPillRef.current) {
        const fps = (fpsFrames * 1000) / Math.max(elapsedWindow, 1);
        const avgMs = fpsFrameMsSum / Math.max(fpsFrames, 1);
        const mode = prefersReducedMotion ? "reduced" : !autoSpinRef.current ? "paused" : "live";
        fpsPillRef.current.textContent = formatFpsTelemetry(fps, avgMs, mode);
        fpsWindowStart = now;
        fpsFrames = 0;
        fpsFrameMsSum = 0;
      }
    };

    const startLoop = () => {
      if (frameId !== 0 || !shouldRunLoop()) return;
      lastFrameTime = performance.now();
      fpsWindowStart = lastFrameTime;
      fpsFrames = 0;
      fpsFrameMsSum = 0;
      frameId = window.requestAnimationFrame(animate);
    };

    const handleVisibilityChange = () => {
      isPageHidden = document.hidden;
      if (isPageHidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const intersectionObserver =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              isInViewport = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.05);
              if (isInViewport) {
                startLoop();
              } else {
                stopLoop();
              }
            },
            { threshold: 0.05 },
          )
        : null;
    intersectionObserver?.observe(container);

    startLoop();

    return () => {
      stopLoop();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      intersectionObserver?.disconnect();
      reducedMotionQuery?.removeEventListener("change", onReducedMotionChange);
      window.removeEventListener("resize", handleResize);
      controls.removeEventListener("start", stopPresetOnDrag);
      controls.dispose();

      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      const disposedTexs = new Set<THREE.Texture>();
      scene.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.Line ||
          obj instanceof THREE.Points ||
          obj instanceof THREE.Sprite
        ) {
          if ("geometry" in obj && obj.geometry && !disposedGeos.has(obj.geometry)) {
            disposedGeos.add(obj.geometry);
            obj.geometry.dispose();
          }
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (!mat || disposedMats.has(mat)) continue;
            disposedMats.add(mat);
            for (const val of Object.values(mat)) {
              if (val instanceof THREE.Texture && !disposedTexs.has(val)) {
                disposedTexs.add(val);
                val.dispose();
              }
            }
            mat.dispose();
          }
        }
      });
      for (const item of disposables) {
        if (
          !(item instanceof THREE.BufferGeometry && disposedGeos.has(item)) &&
          !(item instanceof THREE.Material && disposedMats.has(item)) &&
          !(item instanceof THREE.Texture && disposedTexs.has(item))
        ) {
          item.dispose();
        }
      }
      renderer.renderLists?.dispose();
      renderer.dispose();
      container.replaceChildren();
    };
  }, [selectedCableId, faultActive, faultReroute, additionalCutCableIds, webglFailed]);

  return (
    <div className="globe-stage-card">
      <div className="globe-overlay-top">
        <div className="globe-preset-bar" role="group" aria-label="Camera presets">
          {(["GLOBAL", "RED_SEA", "PACIFIC"] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              className={`preset-btn${cameraPreset === preset ? " active" : ""}`}
              onClick={() => onCameraPresetChange(preset)}
            >
              {preset === "GLOBAL"
                ? t.globe.presetGlobal
                : preset === "RED_SEA"
                  ? t.globe.presetRedSea
                  : t.globe.presetPacific}
            </button>
          ))}
          <button
            type="button"
            className="preset-btn"
            onClick={onToggleAutoSpin}
            title="Space"
          >
            {autoSpin ? t.globe.autoSpinOn : t.globe.autoSpinOff}
          </button>
        </div>

        <div className="globe-status-group">
          {!webglFailed && (
            <span ref={fpsPillRef} className="fps-telemetry-pill" aria-label="Live Frame Rate">
              60 FPS | 16.7ms
            </span>
          )}
          <div className={`status-beacon ${faultActive ? "fault" : "nominal"}`}>
            <span className="beacon-dot" />
            <span>
              {faultActive && faultReroute?.activeReroute
                ? `${faultReroute.otdr.faultCableId} -> ${faultReroute.activeReroute.hubPath.join("-")}`
                : t.headerMetrics.statusNominal}
            </span>
          </div>
        </div>
      </div>

      {webglFailed ? (
        <div className="globe-canvas-mount">
          <SubseaMapSvgFallback
            selectedCableId={selectedCableId}
            faultActive={faultActive}
            faultReroute={faultReroute}
            additionalCutCableIds={additionalCutCableIds}
            onSelectCable={onSelectCable}
            t={t}
          />
        </div>
      ) : (
        <div ref={mountRef} className="globe-canvas-mount" aria-label={t.globe.sectionTitle} />
      )}

      <div className="globe-overlay-bottom">
        <div className="globe-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: "#06B6D4" }} />
            {t.globe.legendActive}
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: "#F43F5E" }} />
            {t.globe.legendFault}
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: "#10B981" }} />
            {t.globe.legendBypass}
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: "#F59E0B" }} />
            {t.globe.legendHub}
          </span>
        </div>
      </div>
    </div>
  );
}
