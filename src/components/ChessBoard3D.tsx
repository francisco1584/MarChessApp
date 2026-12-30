import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { indexToSquare, parseFen, squareToIndex } from '../chess/rules';
import type { BoardArrow, Color, LegalMove, PieceType, Square } from '../chess/types';

export interface ChessBoard3DProps {
  readonly fen: string;
  readonly orientation: Color;
  readonly legalMoves: readonly LegalMove[];
  readonly selectedSquare: Square | null;
  readonly lastMove: { readonly from: Square; readonly to: Square; readonly isCapture?: boolean } | null;
  readonly inCheckSquare: Square | null;
  readonly highlightSquares: readonly Square[];
  readonly arrows: readonly BoardArrow[];
  readonly interactive: boolean;
  readonly usePbrTextures: boolean;
  readonly textureResolution: 512 | 1024;
  readonly particlePreset: 'none' | 'subtle' | 'standard';
  readonly maxParticlesPerCapture: number;
  readonly reducedMotion: boolean;
  readonly highContrast: boolean;
  readonly simulateLossToken: number;
  readonly onSelectSquare: (sq: Square) => void;
  readonly onAttemptMove: (from: Square, to: Square) => void;
  readonly onContextLost: () => void;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _colorTmp = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Generates procedural Carrara Ivory or Dark Veined Slate Marble PBR textures
 * with layered organic veining and mineral mottling.
 */
function createProceduralMarbleTexture(
  baseHex: string,
  cloudHex: string,
  veinPrimaryHex: string,
  veinAccentHex: string,
  seed: number,
  resolution: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = resolution;
  canvas.height = resolution;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Base marble stone fill
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, resolution, resolution);

    // Deterministic seeded PRNG for consistent organic stone pattern
    let s = seed >>> 0;
    const rand = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    // Soft mineral clouding patches
    for (let i = 0; i < 28; i++) {
      const cx = rand() * resolution;
      const cy = rand() * resolution;
      const r = resolution * (0.14 + rand() * 0.24);
      const grad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
      grad.addColorStop(0, cloudHex);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.24;
      ctx.fillStyle = grad;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    // Diagonal organic marble veins (multi-pass soft + crisp hairline)
    const drawVeins = (count: number, color: string, alpha: number, maxWidth: number) => {
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      for (let v = 0; v < count; v++) {
        ctx.globalAlpha = alpha * (0.5 + rand() * 0.6);
        ctx.lineWidth = 0.6 + rand() * maxWidth;
        let x = rand() * resolution * 1.2 - resolution * 0.2;
        let y = 0;
        const drift = (rand() - 0.35) * 0.75;
        ctx.beginPath();
        ctx.moveTo(x, y);
        const steps = 16;
        for (let step = 1; step <= steps; step++) {
          y = (step / steps) * resolution;
          x += drift * (resolution / steps) + (rand() - 0.5) * (resolution * 0.09);
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    };

    drawVeins(9, veinPrimaryHex, 0.28, 3.2);
    drawVeins(12, veinPrimaryHex, 0.35, 1.3);
    drawVeins(5, veinAccentHex, 0.22, 1.1);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates crisp engraved coordinate rail texture for the marble outer frame.
 */
function createCoordRailTexture(
  labels: readonly string[],
  horizontal: boolean,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = horizontal ? 1024 : 96;
  const h = horizontal ? 96 : 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1E232B';
    ctx.fillRect(0, 0, w, h);

    // Subtle dark marble veining on frame rail
    ctx.strokeStyle = '#333D4B';
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(0, (i / 6) * h);
      ctx.lineTo(w, ((i + 1.5) / 6) * h);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#DEC184';
    ctx.font = '600 34px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Total rail spans 8.8 units, inner 8 squares span 8.0 units -> margin = 0.4 / 8.8
    const marginRatio = 0.4 / 8.8;
    const innerSpan = 1 - marginRatio * 2;
    for (let i = 0; i < labels.length; i++) {
      const t = marginRatio + ((i + 0.5) / labels.length) * innerSpan;
      if (horizontal) {
        ctx.fillText(labels[i], t * w, h / 2);
      } else {
        ctx.fillText(labels[i], w / 2, t * h);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.12,
      size / 2,
      size / 2,
      size * 0.5,
    );
    grad.addColorStop(0, 'rgba(0,0,0,0.62)');
    grad.addColorStop(0.68, 'rgba(0,0,0,0.25)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function squareToWorld(sq: Square): { x: number; z: number } {
  const idx = squareToIndex(sq);
  const rank = Math.floor(idx / 8); // 0 = rank 8 (-z), 7 = rank 1 (+z)
  const file = idx % 8; // 0 = file a (-x), 7 = file h (+x)
  return {
    x: file - 3.5,
    z: rank - 3.5,
  };
}

/**
 * Composite 3–6 part Staunton procedural 3D chess piece pivoted flush at y = 0.
 * High-contrast dark felt base ring grounds White pieces on Ivory squares, while
 * metallic champagne collars and sculpted silhouettes separate Black pieces on Dark Marble.
 */
function buildCompositePieceMesh(
  type: PieceType,
  bodyMat: THREE.Material,
  feltMat: THREE.Material,
  trimMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();

  // Part 1: Grounded felt pedestal base (sits flush at y = 0, dark rim for instant contrast)
  const feltGeo = new THREE.CylinderGeometry(0.36, 0.39, 0.05, 24);
  const feltMesh = new THREE.Mesh(feltGeo, feltMat);
  feltMesh.position.y = 0.025;
  feltMesh.receiveShadow = true;
  group.add(feltMesh);

  // Subtle metallic base trim ring right above the felt
  const baseTrim = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.016, 8, 24), trimMat);
  baseTrim.rotation.x = Math.PI / 2;
  baseTrim.position.y = 0.055;
  group.add(baseTrim);

  // Part 2: Turned Staunton Lathe profile
  const makeLathe = (points: [number, number][]) => {
    const pts = points.map(([r, y]) => new THREE.Vector2(r, y));
    const geo = new THREE.LatheGeometry(pts, 28);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, bodyMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  if (type === 'p') {
    group.add(
      makeLathe([
        [0.34, 0.05],
        [0.34, 0.13],
        [0.26, 0.19],
        [0.16, 0.38],
        [0.125, 0.58],
        [0.195, 0.64],
        [0.115, 0.68],
      ]),
    );
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.024, 10, 24), trimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.64;
    group.add(collar);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 22, 18), bodyMat);
    head.position.y = 0.8;
    head.castShadow = true;
    group.add(head);
  } else if (type === 'r') {
    group.add(
      makeLathe([
        [0.36, 0.05],
        [0.36, 0.15],
        [0.27, 0.23],
        [0.22, 0.78],
        [0.29, 0.86],
        [0.29, 0.98],
        [0.18, 0.98],
        [0.18, 0.88],
      ]),
    );
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.026, 10, 24), trimMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.84;
    group.add(band);
    const merlonGeo = new THREE.BoxGeometry(0.115, 0.115, 0.095);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const m = new THREE.Mesh(merlonGeo, bodyMat);
      m.position.set(Math.cos(ang) * 0.24, 1.03, Math.sin(ang) * 0.24);
      m.rotation.y = -ang;
      m.castShadow = true;
      group.add(m);
    }
  } else if (type === 'n') {
    group.add(
      makeLathe([
        [0.36, 0.05],
        [0.36, 0.15],
        [0.28, 0.25],
        [0.24, 0.35],
        [0.18, 0.37],
      ]),
    );
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.025, 10, 24), trimMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.33;
    group.add(ring);

    const shape = new THREE.Shape();
    shape.moveTo(-0.16, 0);
    shape.lineTo(0.18, 0);
    shape.quadraticCurveTo(0.24, 0.29, 0.16, 0.58);
    shape.lineTo(0.08, 0.74);
    shape.lineTo(-0.02, 0.64);
    shape.lineTo(-0.25, 0.45);
    shape.lineTo(-0.22, 0.35);
    shape.lineTo(-0.05, 0.37);
    shape.quadraticCurveTo(-0.14, 0.2, -0.16, 0);

    const headGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.035,
      bevelSegments: 3,
    });
    headGeo.center();
    const headMesh = new THREE.Mesh(headGeo, bodyMat);
    headMesh.position.set(0, 0.71, 0);
    headMesh.rotation.y = Math.PI / 2;
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    group.add(headMesh);
  } else if (type === 'b') {
    group.add(
      makeLathe([
        [0.36, 0.05],
        [0.36, 0.15],
        [0.27, 0.23],
        [0.17, 0.6],
        [0.24, 0.7],
        [0.15, 0.76],
        [0.225, 0.94],
        [0.14, 1.11],
        [0.03, 1.17],
      ]),
    );
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.025, 10, 24), trimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.72;
    group.add(collar);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 14), trimMat);
    finial.position.y = 1.21;
    finial.castShadow = true;
    group.add(finial);
  } else if (type === 'q') {
    group.add(
      makeLathe([
        [0.38, 0.05],
        [0.38, 0.16],
        [0.29, 0.25],
        [0.18, 0.68],
        [0.26, 0.78],
        [0.17, 0.86],
        [0.285, 1.16],
        [0.2, 1.2],
        [0.08, 1.26],
      ]),
    );
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.027, 10, 24), trimMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.8;
    group.add(ring);
    const pearlGeo = new THREE.SphereGeometry(0.046, 12, 10);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const p = new THREE.Mesh(pearlGeo, trimMat);
      p.position.set(Math.cos(a) * 0.23, 1.23, Math.sin(a) * 0.23);
      group.add(p);
    }
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.082, 16, 14), trimMat);
    orb.position.y = 1.34;
    orb.castShadow = true;
    group.add(orb);
  } else if (type === 'k') {
    group.add(
      makeLathe([
        [0.39, 0.05],
        [0.39, 0.17],
        [0.3, 0.27],
        [0.19, 0.74],
        [0.28, 0.86],
        [0.19, 0.94],
        [0.295, 1.24],
        [0.14, 1.3],
        [0.08, 1.34],
      ]),
    );
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.029, 10, 24), trimMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.88;
    group.add(ring);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.27, 0.078), trimMat);
    crossV.position.y = 1.46;
    crossV.castShadow = true;
    group.add(crossV);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.072, 0.078), trimMat);
    crossH.position.y = 1.49;
    crossH.castShadow = true;
    group.add(crossH);
  }

  return group;
}

interface CaptureParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export function ChessBoard3D(props: ChessBoard3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef<ChessBoard3DProps>(props);
  propsRef.current = props;

  const sceneApiRef = useRef<{
    syncBoard: () => void;
    triggerContextLoss: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      propsRef.current.onContextLost();
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    renderer.setSize(width, height);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgHex = 0x13161d;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.018);

    // Mandatory studio environment reflection map
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    const initialOrientation = propsRef.current.orientation;
    camera.position.set(0, 9.6, initialOrientation === 'w' ? 7.8 : -7.8);
    camera.lookAt(0, -0.1, 0);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, -0.1, 0);
    controls.enablePan = false;
    controls.minDistance = 6.5;
    controls.maxDistance = 17.5;
    controls.minPolarAngle = 0.15;
    controls.maxPolarAngle = Math.PI / 2.25;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;

    // Balanced 3-point warm/cool studio lighting rig for crystal-clear marble & piece separation
    const hemiLight = new THREE.HemisphereLight(0xdbe8ff, 0x2a2723, 0.92);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e4, 2.05);
    keyLight.position.set(5.5, 13, 6.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 30;
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    // Cool rim backlight so black obsidian pieces gleam along their silhouette on dark marble
    const rimLight = new THREE.DirectionalLight(0xb6d4fa, 1.15);
    rimLight.position.set(-7, 8, -8);
    scene.add(rimLight);

    // Soft contact shadow plane directly beneath the marble board plinth
    const shadowTex = createContactShadowTexture();
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      }),
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = -0.36;
    scene.add(contactPlane);

    // Procedural Carrara Ivory & Dark Slate Marble PBR textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const texRes = propsRef.current.textureResolution;

    const ivoryMarbleTex = createProceduralMarbleTexture(
      '#F1EAE0',
      '#DFD6C7',
      '#B8AFA2',
      '#D6C29F',
      104729,
      texRes,
      maxAniso,
    );
    const darkMarbleTex = createProceduralMarbleTexture(
      '#3B4957',
      '#2B3642',
      '#687B8F',
      '#B8A582',
      224737,
      texRes,
      maxAniso,
    );
    const obsidianFrameTex = createProceduralMarbleTexture(
      '#1C212A',
      '#12161C',
      '#394352',
      '#8D7750',
      350377,
      texRes,
      maxAniso,
    );

    const fileRailTex = createCoordRailTexture(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], true, maxAniso);
    const rankRailTex = createCoordRailTexture(['8', '7', '6', '5', '4', '3', '2', '1'], false, maxAniso);

    const boardGroup = new THREE.Group();
    scene.add(boardGroup);

    // 1) Substrate Plinth strictly BELOW the 64 tiles (top at y = -0.10, tiles sit at y = -0.10 .. 0.00)
    const substrateMat = new THREE.MeshStandardMaterial({
      map: obsidianFrameTex,
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.1,
    });
    const substrate = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.24, 8.8), substrateMat);
    substrate.position.y = -0.22;
    substrate.receiveShadow = true;
    boardGroup.add(substrate);

    // 2) Four Separate Outer Marble Border Rails around the perimeter (NEVER overlapping the 8x8 interior!)
    const railSideMat = new THREE.MeshStandardMaterial({
      map: obsidianFrameTex,
      color: 0xffffff,
      roughness: 0.32,
      metalness: 0.12,
    });
    const fileTopMat = new THREE.MeshStandardMaterial({
      map: fileRailTex,
      roughness: 0.34,
      metalness: 0.1,
    });
    const rankTopMat = new THREE.MeshStandardMaterial({
      map: rankRailTex,
      roughness: 0.34,
      metalness: 0.1,
    });

    const railHeight = 0.12;
    const railY = -0.04; // top at +0.02 (slight recessed luxury bezel around the tiles)

    const northSouthGeo = new THREE.BoxGeometry(8.8, railHeight, 0.36);
    const northRail = new THREE.Mesh(northSouthGeo, [
      railSideMat,
      railSideMat,
      fileTopMat,
      railSideMat,
      railSideMat,
      railSideMat,
    ]);
    northRail.position.set(0, railY, -4.22);
    northRail.receiveShadow = true;
    boardGroup.add(northRail);

    const southRail = new THREE.Mesh(northSouthGeo, [
      railSideMat,
      railSideMat,
      fileTopMat,
      railSideMat,
      railSideMat,
      railSideMat,
    ]);
    southRail.position.set(0, railY, 4.22);
    southRail.receiveShadow = true;
    boardGroup.add(southRail);

    const eastWestGeo = new THREE.BoxGeometry(0.36, railHeight, 8.08);
    const westRail = new THREE.Mesh(eastWestGeo, [
      railSideMat,
      railSideMat,
      rankTopMat,
      railSideMat,
      railSideMat,
      railSideMat,
    ]);
    westRail.position.set(-4.22, railY, 0);
    westRail.receiveShadow = true;
    boardGroup.add(westRail);

    const eastRail = new THREE.Mesh(eastWestGeo, [
      railSideMat,
      railSideMat,
      rankTopMat,
      railSideMat,
      railSideMat,
      railSideMat,
    ]);
    eastRail.position.set(4.22, railY, 0);
    eastRail.receiveShadow = true;
    boardGroup.add(eastRail);

    // 3) Four Thin Brushed-Brass Perimeter Inlay Strips framing the 8x8 tiles (strictly outside ±4.00)
    const brassTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0xd4b06a,
      metalness: 0.88,
      roughness: 0.22,
      clearcoat: 0.35,
    });
    const hBrassGeo = new THREE.BoxGeometry(8.08, 0.02, 0.04);
    const vBrassGeo = new THREE.BoxGeometry(0.04, 0.02, 8.08);

    const brassN = new THREE.Mesh(hBrassGeo, brassTrimMat);
    brassN.position.set(0, 0.005, -4.02);
    const brassS = new THREE.Mesh(hBrassGeo, brassTrimMat);
    brassS.position.set(0, 0.005, 4.02);
    const brassW = new THREE.Mesh(vBrassGeo, brassTrimMat);
    brassW.position.set(-4.02, 0.005, 0);
    const brassE = new THREE.Mesh(vBrassGeo, brassTrimMat);
    brassE.position.set(4.02, 0.005, 0);
    boardGroup.add(brassN, brassS, brassW, brassE);

    // 4) 64 Individual Polished Marble & Ivory Board Tiles (top strictly at y = 0.000, unobstructed!)
    const squareMeshes = new Map<Square, THREE.Mesh>();
    const squareBaseMaterials = new Map<Square, THREE.MeshPhysicalMaterial>();
    const hitMeshes: THREE.Mesh[] = [];

    const lightBaseMat = new THREE.MeshPhysicalMaterial({
      map: propsRef.current.usePbrTextures ? ivoryMarbleTex : null,
      color: 0xffffff,
      roughness: 0.26,
      metalness: 0.02,
      clearcoat: 0.32,
      clearcoatRoughness: 0.22,
    });
    const darkBaseMat = new THREE.MeshPhysicalMaterial({
      map: propsRef.current.usePbrTextures ? darkMarbleTex : null,
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.35,
      clearcoatRoughness: 0.22,
    });

    // Slight 0.992 tile footprint leaves crisp marble grout seams between squares
    const tileGeo = new THREE.BoxGeometry(0.992, 0.1, 0.992);

    for (let idx = 0; idx < 64; idx++) {
      const sq = indexToSquare(idx);
      const r = Math.floor(idx / 8);
      const f = idx % 8;
      const isLight = (r + f) % 2 === 0;
      const mat = (isLight ? lightBaseMat : darkBaseMat).clone();
      const mesh = new THREE.Mesh(tileGeo, mat);
      const { x, z } = squareToWorld(sq);
      mesh.position.set(x, -0.05, z); // Top surface strictly at y = 0.000
      mesh.receiveShadow = true;
      mesh.layers.enable(1);
      mesh.userData = { square: sq, isLight };
      boardGroup.add(mesh);
      squareMeshes.set(sq, mesh);
      squareBaseMaterials.set(sq, mat);
      hitMeshes.push(mesh);
    }

    // 5) High-Contrast Piece Materials
    // White Pieces: Warm Alabaster Ivory with satin polish + bronze-gold trim + dark charcoal felt base
    const whitePieceMat = new THREE.MeshPhysicalMaterial({
      color: 0xfbf6eb,
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 0.42,
      clearcoatRoughness: 0.18,
    });
    const whiteTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0xb8893c,
      metalness: 0.85,
      roughness: 0.26,
    });
    const whiteFeltMat = new THREE.MeshStandardMaterial({
      color: 0x262a33, // Dark base pad gives white pieces unmistakable contrast on Ivory squares!
      roughness: 0.92,
      metalness: 0.0,
    });

    // Black Pieces: Deep Obsidian Ebony with crisp metallic champagne trim + subtle lighter rim response
    const blackPieceMat = new THREE.MeshPhysicalMaterial({
      color: 0x161920,
      roughness: 0.18,
      metalness: 0.18,
      clearcoat: 0.65,
      clearcoatRoughness: 0.14,
    });
    const blackTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9ba78,
      metalness: 0.88,
      roughness: 0.2,
    });
    const blackFeltMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563, // Subtle slate rim under black base separates black pieces cleanly on dark marble
      roughness: 0.88,
      metalness: 0.05,
    });

    const piecesGroup = new THREE.Group();
    scene.add(piecesGroup);

    const markersGroup = new THREE.Group();
    scene.add(markersGroup);

    const arrowsGroup = new THREE.Group();
    scene.add(arrowsGroup);

    const particlesGroup = new THREE.Group();
    scene.add(particlesGroup);

    const activeParticles: CaptureParticle[] = [];
    const particleGeo = new THREE.OctahedronGeometry(0.055, 0);
    const particleMat = new THREE.MeshStandardMaterial({
      color: 0xe6c173,
      roughness: 0.25,
      metalness: 0.75,
    });

    const spawnCaptureParticles = (sq: Square) => {
      const p = propsRef.current;
      if (p.reducedMotion || p.particlePreset === 'none' || p.maxParticlesPerCapture <= 0) {
        return;
      }
      const count = Math.min(
        p.maxParticlesPerCapture,
        p.particlePreset === 'subtle' ? 12 : 24,
      );
      const { x, z } = squareToWorld(sq);
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(particleGeo, particleMat);
        mesh.position.set(x, 0.35, z);
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const speed = 1.2 + Math.random() * 1.8;
        particlesGroup.add(mesh);
        activeParticles.push({
          mesh,
          vx: Math.cos(angle) * speed,
          vy: 2.2 + Math.random() * 1.8,
          vz: Math.sin(angle) * speed,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.25,
        });
      }
    };

    interface ActivePieceAnim {
      group: THREE.Group;
      targetX: number;
      targetZ: number;
      active: boolean;
    }
    const pieceAnims: ActivePieceAnim[] = [];
    let prevLastMoveKey = '';
    let prevOrientation = propsRef.current.orientation;
    let cameraTransitionActive = false;
    const cameraTargetPos = new THREE.Vector3();

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastTimestamp = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
        lastTimestamp = now;

        let needsMoreFrames = false;

        if (cameraTransitionActive) {
          if (propsRef.current.reducedMotion) {
            camera.position.copy(cameraTargetPos);
            cameraTransitionActive = false;
          } else {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraTargetPos.x, 8, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraTargetPos.y, 8, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraTargetPos.z, 8, dt);
            if (camera.position.distanceTo(cameraTargetPos) < 0.04) {
              camera.position.copy(cameraTargetPos);
              cameraTransitionActive = false;
            } else {
              needsMoreFrames = true;
            }
          }
          camera.lookAt(0, -0.1, 0);
        }

        for (const anim of pieceAnims) {
          if (!anim.active) continue;
          if (propsRef.current.reducedMotion) {
            anim.group.position.set(anim.targetX, 0, anim.targetZ);
            anim.active = false;
          } else {
            anim.group.position.x = THREE.MathUtils.damp(anim.group.position.x, anim.targetX, 16, dt);
            anim.group.position.z = THREE.MathUtils.damp(anim.group.position.z, anim.targetZ, 16, dt);
            const dist = Math.hypot(
              anim.group.position.x - anim.targetX,
              anim.group.position.z - anim.targetZ,
            );
            if (dist < 0.015) {
              anim.group.position.set(anim.targetX, 0, anim.targetZ);
              anim.active = false;
            } else {
              needsMoreFrames = true;
            }
          }
        }

        for (let i = activeParticles.length - 1; i >= 0; i--) {
          const pt = activeParticles[i];
          pt.life += dt;
          if (pt.life >= pt.maxLife || propsRef.current.reducedMotion) {
            particlesGroup.remove(pt.mesh);
            activeParticles.splice(i, 1);
          } else {
            pt.vy -= 9.5 * dt;
            pt.mesh.position.x += pt.vx * dt;
            pt.mesh.position.y = Math.max(0.05, pt.mesh.position.y + pt.vy * dt);
            pt.mesh.position.z += pt.vz * dt;
            pt.mesh.rotation.x += 5 * dt;
            pt.mesh.rotation.y += 4 * dt;
            const s = Math.max(0.01, 1 - pt.life / pt.maxLife);
            pt.mesh.scale.setScalar(s);
            needsMoreFrames = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMoreFrames) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      cameraTransitionActive = false;
    });

    const clearGroup = (g: THREE.Group) => {
      while (g.children.length > 0) {
        g.remove(g.children[0]);
      }
    };

    const markerDotGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.02, 22);
    const markerRingGeo = new THREE.RingGeometry(0.36, 0.46, 28);
    const legalDotMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const captureRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const hintRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    const syncBoard = () => {
      const p = propsRef.current;
      const pos = parseFen(p.fen);

      if (p.orientation !== prevOrientation) {
        prevOrientation = p.orientation;
        cameraTargetPos.set(0, 9.6, p.orientation === 'w' ? 7.8 : -7.8);
        cameraTransitionActive = true;
      }

      const legalTargetSet = new Set<Square>();
      if (p.selectedSquare) {
        for (const m of p.legalMoves) {
          if (m.from === p.selectedSquare) legalTargetSet.add(m.to);
        }
      }

      for (const [sq, mat] of squareBaseMaterials.entries()) {
        const mesh = squareMeshes.get(sq);
        const isLight = Boolean(mesh?.userData.isLight);
        mat.map = p.usePbrTextures && !p.highContrast ? (isLight ? ivoryMarbleTex : darkMarbleTex) : null;

        if (p.inCheckSquare === sq) {
          mat.color.setHex(0xdc2626);
        } else if (p.selectedSquare === sq) {
          mat.color.setHex(p.highContrast ? 0xfacc15 : 0xd4ad5a);
        } else if (p.lastMove && (p.lastMove.from === sq || p.lastMove.to === sq)) {
          mat.color.setHex(isLight ? 0xe5d396 : 0x768557);
        } else if (p.highContrast) {
          mat.color.setHex(isLight ? 0xf8fafc : 0x263241);
        } else if (!p.usePbrTextures) {
          mat.color.setHex(isLight ? 0xf1eae0 : 0x3b4957);
        } else {
          mat.color.setHex(0xffffff);
        }
        mat.needsUpdate = true;
      }

      clearGroup(piecesGroup);
      pieceAnims.length = 0;

      const currentLastKey = p.lastMove ? `${p.lastMove.from}-${p.lastMove.to}-${p.fen}` : '';
      const shouldAnimateLast =
        Boolean(p.lastMove) && currentLastKey !== prevLastMoveKey && !p.reducedMotion;
      if (p.lastMove?.isCapture && currentLastKey !== prevLastMoveKey) {
        spawnCaptureParticles(p.lastMove.to);
      }
      prevLastMoveKey = currentLastKey;

      for (let idx = 0; idx < 64; idx++) {
        const piece = pos.board[idx];
        if (!piece) continue;
        const sq = indexToSquare(idx);
        const { x, z } = squareToWorld(sq);
        const meshGroup = buildCompositePieceMesh(
          piece.type,
          piece.color === 'w' ? whitePieceMat : blackPieceMat,
          piece.color === 'w' ? whiteFeltMat : blackFeltMat,
          piece.color === 'w' ? whiteTrimMat : blackTrimMat,
        );

        if (piece.type === 'n' && piece.color === 'b') {
          meshGroup.rotation.y = Math.PI;
        }

        if (shouldAnimateLast && p.lastMove && p.lastMove.to === sq) {
          const fromPos = squareToWorld(p.lastMove.from);
          meshGroup.position.set(fromPos.x, 0, fromPos.z);
          pieceAnims.push({ group: meshGroup, targetX: x, targetZ: z, active: true });
        } else {
          meshGroup.position.set(x, 0, z);
        }
        piecesGroup.add(meshGroup);
      }

      clearGroup(markersGroup);
      for (const targetSq of legalTargetSet) {
        const { x, z } = squareToWorld(targetSq);
        const occupant = pos.board[squareToIndex(targetSq)];
        if (occupant) {
          const ring = new THREE.Mesh(markerRingGeo, captureRingMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(x, 0.018, z);
          markersGroup.add(ring);
        } else {
          const dot = new THREE.Mesh(markerDotGeo, legalDotMat);
          dot.position.set(x, 0.018, z);
          markersGroup.add(dot);
        }
      }

      for (const hSq of p.highlightSquares) {
        const { x, z } = squareToWorld(hSq);
        const ring = new THREE.Mesh(markerRingGeo, hintRingMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x, 0.022, z);
        markersGroup.add(ring);
      }

      clearGroup(arrowsGroup);
      for (let i = 0; i < p.arrows.length; i++) {
        const arr = p.arrows[i];
        const fromW = squareToWorld(arr.from);
        const toW = squareToWorld(arr.to);
        _vec3A.set(fromW.x, 0.08 + i * 0.015, fromW.z);
        _vec3B.set(toW.x, 0.08 + i * 0.015, toW.z);
        const dir = _vec3B.clone().sub(_vec3A);
        const len = dir.length();
        if (len < 0.1) continue;
        _colorTmp.set(arr.color);
        const arrMat = new THREE.MeshBasicMaterial({
          color: _colorTmp,
          transparent: true,
          opacity: arr.opacity ?? 0.85,
        });
        const shaftLen = Math.max(0.1, len - 0.32);
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, shaftLen), arrMat);
        const mid = _vec3A.clone().addScaledVector(dir.clone().normalize(), shaftLen / 2);
        shaft.position.copy(mid);
        shaft.lookAt(_vec3B);
        arrowsGroup.add(shaft);

        const head = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.32, 12), arrMat);
        const headPos = _vec3A.clone().addScaledVector(dir.clone().normalize(), shaftLen + 0.14);
        head.position.copy(headPos);
        head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        arrowsGroup.add(head);
      }

      requestRender();
    };

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let pointerDownPos: { x: number; y: number } | null = null;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!pointerDownPos || !propsRef.current.interactive) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dist > 8) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length === 0) return;

      const sq = hits[0].object.userData.square as Square | undefined;
      if (!sq) return;

      const cur = propsRef.current;
      if (cur.selectedSquare) {
        const isLegal = cur.legalMoves.some(
          (m) => m.from === cur.selectedSquare && m.to === sq,
        );
        if (isLegal) {
          cur.onAttemptMove(cur.selectedSquare, sq);
          return;
        }
      }
      cur.onSelectSquare(sq);
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      propsRef.current.onContextLost();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(100, entry.contentRect.width);
        const h = Math.max(100, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      }
    });
    ro.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    sceneApiRef.current = {
      syncBoard,
      triggerContextLoss: () => {
        const gl = renderer.getContext();
        const ext = gl?.getExtension('WEBGL_lose_context');
        if (ext) {
          ext.loseContext();
        } else {
          propsRef.current.onContextLost();
        }
      },
    };

    syncBoard();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);

      ivoryMarbleTex.dispose();
      darkMarbleTex.dispose();
      obsidianFrameTex.dispose();
      fileRailTex.dispose();
      rankRailTex.dispose();
      shadowTex.dispose();
      envTex.dispose();
      tileGeo.dispose();
      northSouthGeo.dispose();
      eastWestGeo.dispose();
      hBrassGeo.dispose();
      vBrassGeo.dispose();
      markerDotGeo.dispose();
      markerRingGeo.dispose();
      particleGeo.dispose();
      whitePieceMat.dispose();
      blackPieceMat.dispose();
      whiteTrimMat.dispose();
      blackTrimMat.dispose();
      whiteFeltMat.dispose();
      blackFeltMat.dispose();
      substrateMat.dispose();
      railSideMat.dispose();
      fileTopMat.dispose();
      rankTopMat.dispose();
      brassTrimMat.dispose();
      lightBaseMat.dispose();
      darkBaseMat.dispose();
      legalDotMat.dispose();
      captureRingMat.dispose();
      hintRingMat.dispose();
      particleMat.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneApiRef.current?.syncBoard();
  }, [
    props.fen,
    props.orientation,
    props.legalMoves,
    props.selectedSquare,
    props.lastMove,
    props.inCheckSquare,
    props.highlightSquares,
    props.arrows,
    props.usePbrTextures,
    props.particlePreset,
    props.maxParticlesPerCapture,
    props.reducedMotion,
    props.highContrast,
  ]);

  const lastLossTokenRef = useRef(props.simulateLossToken);
  useEffect(() => {
    if (props.simulateLossToken !== lastLossTokenRef.current) {
      lastLossTokenRef.current = props.simulateLossToken;
      sceneApiRef.current?.triggerContextLoss();
    }
  }, [props.simulateLossToken]);

  return (
    <div
      ref={mountRef}
      className="absolute inset-0 w-full h-full"
      aria-label="Tablero de ajedrez 3D en mármol y marfil. Arrastra para rotar la cámara o haz clic en las casillas para mover."
    />
  );
}
