import * as THREE from 'three';

export type MunnarCameraMode = 'chase' | 'side' | 'wheel' | 'hood';

export interface MunnarHudState {
  speedKmh: number;
  rainOn: boolean;
  wipersOn: boolean;
  autoCruise: boolean;
  cameraMode: MunnarCameraMode;
  jeepName: string;
  potholesHit: number;
  suspensionBounceMm: number;
  distanceM: number;
  muted: boolean;
}

export interface PotholeDef {
  id: number;
  localX: number; // relative to road center at z
  z: number; // repeating road coordinate within [-ROAD_HALF_LEN, +ROAD_HALF_LEN]
  rx: number;
  rz: number;
  depth: number;
}

const ROAD_HALF_LEN = 180;
const ROAD_FULL_LEN = ROAD_HALF_LEN * 2;
const ROAD_HALF_WIDTH = 4.3;

// Deterministic 2D value noise & FBM for Munnar tea hills and procedural textures
function hash2(ix: number, iz: number): number {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise2(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2(x: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x * freq, z * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return sum;
}

// Gentle Munnar winding road center X offset as a periodic function of z
export function munnarRoadCenterX(z: number): number {
  const period = (Math.PI * 2) / ROAD_FULL_LEN;
  return Math.sin(z * period) * 9.5 + Math.sin(z * period * 2 + 0.8) * 3.8;
}

// Gentle rolling elevation of the hill road (periodic so looping is seamless!)
function munnarRoadBaseY(z: number): number {
  const period = (Math.PI * 2) / ROAD_FULL_LEN;
  return Math.sin(z * period * 2) * 1.15 + Math.cos(z * period) * 0.65;
}

// Exactly 9 distinct potholes scattered on both tracks so each wheel hits real dips & splashes mud!
const POTHOLE_DEFS: PotholeDef[] = [
  { id: 1, localX: -1.1, z: 16, rx: 0.72, rz: 1.05, depth: 0.24 },
  { id: 2, localX: 0.95, z: 42, rx: 0.68, rz: 0.92, depth: 0.22 },
  { id: 3, localX: -0.95, z: 72, rx: 0.85, rz: 1.15, depth: 0.27 },
  { id: 4, localX: 1.15, z: 108, rx: 0.76, rz: 1.0, depth: 0.24 },
  { id: 5, localX: -1.25, z: 142, rx: 0.9, rz: 1.18, depth: 0.26 },
  { id: 6, localX: 0.88, z: -154, rx: 0.74, rz: 0.95, depth: 0.23 },
  { id: 7, localX: -1.02, z: -112, rx: 0.82, rz: 1.12, depth: 0.26 },
  { id: 8, localX: 1.08, z: -64, rx: 0.78, rz: 1.05, depth: 0.24 },
  { id: 9, localX: -0.82, z: -22, rx: 0.88, rz: 1.15, depth: 0.28 },
];

function wrapZ(z: number): number {
  let wz = ((z + ROAD_HALF_LEN) % ROAD_FULL_LEN + ROAD_FULL_LEN) % ROAD_FULL_LEN - ROAD_HALF_LEN;
  if (wz === ROAD_HALF_LEN) wz = -ROAD_HALF_LEN;
  return wz;
}

function potholeDepthAt(x: number, z: number): { depth: number; potholeId: number | null } {
  const wz = wrapZ(z);
  const rcx = munnarRoadCenterX(wz);
  const lx = x - rcx;
  for (let i = 0; i < POTHOLE_DEFS.length; i++) {
    const p = POTHOLE_DEFS[i];
    const dz = wz - p.z;
    const dx = lx - p.localX;
    const d2 = (dx * dx) / (p.rx * p.rx) + (dz * dz) / (p.rz * p.rz);
    if (d2 < 1) {
      const bowl = Math.cos(Math.sqrt(d2) * Math.PI * 0.5);
      return { depth: p.depth * bowl, potholeId: p.id };
    }
  }
  return { depth: 0, potholeId: null };
}

function terrainHeightAt(x: number, z: number): number {
  const wz = wrapZ(z);
  const rcx = munnarRoadCenterX(wz);
  const distFromRoad = Math.abs(x - rcx);
  const baseRoadY = munnarRoadBaseY(wz);
  if (distFromRoad <= ROAD_HALF_WIDTH) {
    return baseRoadY - potholeDepthAt(x, wz).depth;
  }
  // Smooth red-soil shoulder transitioning into terraced Munnar tea-garden hills on both sides!
  const sideDist = distFromRoad - ROAD_HALF_WIDTH;
  const blend = Math.min(1, sideDist / 4.5);
  const sideSign = x >= rcx ? 1 : -1;
  const hillNoise = fbm2(x * 0.045 + sideSign * 4.2, wz * 0.045, 4);
  const ridge = Math.pow(Math.max(0, sideDist) / 28, 1.32) * 14.5;
  const terraceStep = Math.sin(sideDist * 0.62 + hillNoise * 2.2) * 0.55;
  return baseRoadY + blend * (ridge * (0.65 + hillNoise * 0.85) + terraceStep + 0.35);
}

// Convert grayscale canvas heightmap to tangent-space normal map DataTexture
function buildNormalMapFromCanvas(heightCanvas: HTMLCanvasElement, strength = 2.6, repeatX = 1, repeatY = 1): THREE.DataTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const ctx = heightCanvas.getContext('2d')!;
  const src = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);
  const sample = (x: number, y: number) => {
    const cx = ((x % w) + w) % w;
    const cy = ((y % h) + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const idx = (y * w + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function createNameStripTexture(name: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 82, 512, 14);
  ctx.fillStyle = '#fef3c7';
  ctx.font = '900 48px "Inter", "Noto Sans Malayalam", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((name.trim() || 'ADITHYAN').toUpperCase().slice(0, 14), 256, 44);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlateTexture(plate: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 28, 64);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IND', 14, 38);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  ctx.fillStyle = '#09090b';
  ctx.font = '900 28px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plate, 142, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Create procedural glossy Red Paint + Matte Dried Mud Splash Decal Map & matching Roughness Map!
function createJeepPaintAndMudMaps() {
  const size = 512;
  const colorC = document.createElement('canvas');
  colorC.width = size;
  colorC.height = size;
  const cCtx = colorC.getContext('2d')!;

  const roughC = document.createElement('canvas');
  roughC.width = size;
  roughC.height = size;
  const rCtx = roughC.getContext('2d')!;

  // Rich candy-apple / heritage crimson red paint
  const rGrad = cCtx.createLinearGradient(0, 0, 0, size);
  rGrad.addColorStop(0, '#c8141c');
  rGrad.addColorStop(0.55, '#a80d14');
  rGrad.addColorStop(1, '#7c0a0f');
  cCtx.fillStyle = rGrad;
  cCtx.fillRect(0, 0, size, size);

  // Glossy smooth roughness base (dark = super shiny clear coat!)
  rCtx.fillStyle = 'rgb(42,42,42)';
  rCtx.fillRect(0, 0, size, size);

  // Dried Munnar red-brown mud splashed across lower panel fading upward with tiny higher drops!
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const hBias = Math.pow(Math.random(), 2.35); // concentrated tightly along bottom!
    const y = size - hBias * size * 0.62;
    const r = 3 + (1 - hBias) * 18 + Math.random() * 8;
    const alpha = Math.min(0.95, (1 - hBias) * 0.92 + 0.12);
    cCtx.fillStyle = `rgba(${96 + Math.floor(Math.random() * 28)},${54 + Math.floor(Math.random() * 18)},${32 + Math.floor(Math.random() * 12)},${alpha})`;
    cCtx.beginPath();
    cCtx.ellipse(x, y, r * (0.8 + Math.random() * 0.8), r * 0.58, Math.random() * Math.PI, 0, Math.PI * 2);
    cCtx.fill();

    // Crucial Prompt 6 rule: WHERE THERE IS MUD, THE PAINT MUST NOT SHINE (matte white = high roughness 0.95!)
    rCtx.fillStyle = `rgba(242,242,242,${Math.min(1, alpha * 1.15)})`;
    rCtx.beginPath();
    rCtx.ellipse(x, y, r * (0.85 + Math.random() * 0.8), r * 0.62, Math.random() * Math.PI, 0, Math.PI * 2);
    rCtx.fill();
  }
  // Tiny scattered mud droplets higher on the door
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * size;
    const y = size * (0.28 + Math.random() * 0.45);
    const r = 1.2 + Math.random() * 3.2;
    cCtx.fillStyle = 'rgba(104,60,36,0.72)';
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();
    rCtx.fillStyle = 'rgba(235,235,235,0.9)';
    rCtx.beginPath();
    rCtx.arc(x, y, r * 1.2, 0, Math.PI * 2);
    rCtx.fill();
  }

  const paintMap = new THREE.CanvasTexture(colorC);
  paintMap.colorSpace = THREE.SRGBColorSpace;
  const paintRoughness = new THREE.CanvasTexture(roughC);

  // Subtle rain droplets bump normal map for wet paint (Prompt 7!)
  const rainH = document.createElement('canvas');
  rainH.width = 256;
  rainH.height = 256;
  const rh = rainH.getContext('2d')!;
  rh.fillStyle = '#000000';
  rh.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 190; i++) {
    const rx = Math.random() * 256;
    const ry = Math.random() * 256;
    const rr = 1.4 + Math.random() * 2.6;
    const dg = rh.createRadialGradient(rx, ry, 0.2, rx, ry, rr);
    dg.addColorStop(0, '#ffffff');
    dg.addColorStop(1, '#000000');
    rh.fillStyle = dg;
    rh.beginPath();
    rh.ellipse(rx, ry, rr * 0.72, rr * 1.25, 0, 0, Math.PI * 2);
    rh.fill();
  }
  const paintRainNormal = buildNormalMapFromCanvas(rainH, 1.9, 2, 2);

  return { paintMap, paintRoughness, paintRainNormal };
}

// Create procedural noise tar road map + cracks/stones/fallen leaves + normal + wet puddle roughness
function createTarRoadMaps() {
  const size = 512;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const ctx = col.getContext('2d')!;

  const hgt = document.createElement('canvas');
  hgt.width = size;
  hgt.height = size;
  const hCtx = hgt.getContext('2d')!;

  const rgh = document.createElement('canvas');
  rgh.width = size;
  rgh.height = size;
  const rCtx = rgh.getContext('2d')!;

  // Dark wet asphalt tar base
  ctx.fillStyle = '#24272c';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(148,148,148)';
  rCtx.fillRect(0, 0, size, size);

  // Subtle gritty gravel stones & grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 24 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
    const hv = 90 + Math.floor(Math.random() * 110);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(x, y, 2, 2);
  }

  // Cracks across the tar road
  ctx.strokeStyle = 'rgba(10,12,14,0.85)';
  hCtx.strokeStyle = 'rgb(18,18,18)';
  for (let c = 0; c < 18; c++) {
    let cx = Math.random() * size;
    let cy = Math.random() * size;
    ctx.lineWidth = 1.2 + Math.random() * 1.4;
    hCtx.lineWidth = 2.4;
    ctx.beginPath();
    hCtx.beginPath();
    ctx.moveTo(cx, cy);
    hCtx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (Math.random() - 0.5) * 46;
      cy += (Math.random() - 0.5) * 46;
      ctx.lineTo(cx, cy);
      hCtx.lineTo(cx, cy);
    }
    ctx.stroke();
    hCtx.stroke();
  }

  // Small pale stones & fallen yellow/brown tea leaves along road edges
  for (let i = 0; i < 140; i++) {
    const edgeBias = Math.random() < 0.72 ? (Math.random() < 0.5 ? Math.random() * 95 : size - Math.random() * 95) : Math.random() * size;
    const y = Math.random() * size;
    if (i % 2 === 0) {
      // Fallen leaf
      ctx.fillStyle = Math.random() < 0.5 ? '#855828' : '#a17c32';
      ctx.beginPath();
      ctx.ellipse(edgeBias, y, 4.2, 2.1, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      hCtx.fillStyle = '#c8c8c8';
      hCtx.beginPath();
      hCtx.ellipse(edgeBias, y, 4.2, 2.1, 0, 0, Math.PI * 2);
      hCtx.fill();
    } else {
      // Small pebble stone
      ctx.fillStyle = '#78716c';
      ctx.beginPath();
      ctx.arc(edgeBias, y, 1.8 + Math.random() * 2, 0, Math.PI * 2);
      ctx.fill();
      hCtx.fillStyle = '#dcdcdc';
      hCtx.beginPath();
      hCtx.arc(edgeBias, y, 2.4, 0, Math.PI * 2);
      hCtx.fill();
    }
  }

  // Faded painted road edge lines & dashed center line
  ctx.fillStyle = 'rgba(226,232,240,0.52)';
  ctx.fillRect(14, 0, 6, size);
  ctx.fillRect(size - 20, 0, 6, size);
  ctx.fillStyle = 'rgba(250,204,21,0.55)';
  for (let d = 0; d < size; d += 96) {
    ctx.fillRect(size / 2 - 4, d + 12, 8, 52);
  }

  // Mirror-like dark wet rainwater puddles in the roughness map (black = pure mirror!)
  for (let p = 0; p < 14; p++) {
    const px = 64 + Math.random() * (size - 128);
    const py = Math.random() * size;
    const rx = 28 + Math.random() * 58;
    const ry = 42 + Math.random() * 75;
    const pg = rCtx.createRadialGradient(px, py, 6, px, py, Math.max(rx, ry));
    pg.addColorStop(0, 'rgba(8,8,8,0.95)');
    pg.addColorStop(0.7, 'rgba(26,26,26,0.8)');
    pg.addColorStop(1, 'rgba(148,148,148,0)');
    rCtx.fillStyle = pg;
    rCtx.beginPath();
    rCtx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    rCtx.fill();

    // Slightly darken tar under puddle
    ctx.fillStyle = 'rgba(10,13,18,0.34)';
    ctx.beginPath();
    ctx.ellipse(px, py, rx * 0.88, ry * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const roadMap = new THREE.CanvasTexture(col);
  roadMap.wrapS = THREE.RepeatWrapping;
  roadMap.wrapT = THREE.RepeatWrapping;
  roadMap.repeat.set(1, 24);
  roadMap.colorSpace = THREE.SRGBColorSpace;

  const roadRoughness = new THREE.CanvasTexture(rgh);
  roadRoughness.wrapS = THREE.RepeatWrapping;
  roadRoughness.wrapT = THREE.RepeatWrapping;
  roadRoughness.repeat.set(1, 24);

  const roadNormal = buildNormalMapFromCanvas(hgt, 3.2, 1, 24);

  return { roadMap, roadNormal, roadRoughness };
}

function createRedSoilMaps() {
  const size = 256;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const ctx = col.getContext('2d')!;
  const hgt = document.createElement('canvas');
  hgt.width = size;
  hgt.height = size;
  const hCtx = hgt.getContext('2d')!;

  ctx.fillStyle = '#7c3c24';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random();
    ctx.fillStyle = r < 0.35 ? '#652d1a' : r < 0.72 ? '#8f472b' : '#a15836';
    ctx.fillRect(x, y, 3, 3);
    const hv = 60 + Math.floor(Math.random() * 140);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(x, y, 3, 3);
  }
  const soilMap = new THREE.CanvasTexture(col);
  soilMap.wrapS = THREE.RepeatWrapping;
  soilMap.wrapT = THREE.RepeatWrapping;
  soilMap.repeat.set(14, 18);
  soilMap.colorSpace = THREE.SRGBColorSpace;
  const soilNormal = buildNormalMapFromCanvas(hgt, 3.0, 14, 18);
  return { soilMap, soilNormal };
}

function createTeaLeafMaps() {
  const size = 256;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const ctx = col.getContext('2d')!;
  const hgt = document.createElement('canvas');
  hgt.width = size;
  hgt.height = size;
  const hCtx = hgt.getContext('2d')!;

  ctx.fillStyle = '#1f5222';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#404040';
  hCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const ang = Math.random() * Math.PI;
    const shade = Math.random();
    ctx.fillStyle = shade < 0.35 ? '#1b471d' : shade < 0.75 ? '#2d722c' : '#4a9a36';
    ctx.beginPath();
    ctx.ellipse(x, y, 6.2, 3.1, ang, 0, Math.PI * 2);
    ctx.fill();
    const hv = Math.floor(110 + shade * 140);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.beginPath();
    hCtx.ellipse(x, y, 6.2, 3.1, ang, 0, Math.PI * 2);
    hCtx.fill();
  }
  const teaMap = new THREE.CanvasTexture(col);
  teaMap.wrapS = THREE.RepeatWrapping;
  teaMap.wrapT = THREE.RepeatWrapping;
  teaMap.colorSpace = THREE.SRGBColorSpace;
  const teaNormal = buildNormalMapFromCanvas(hgt, 3.4, 2, 2);
  return { teaMap, teaNormal };
}

// Bake procedural Munnar Sky Gradient Environment Map for authentic horizon reflections on glossy red paint!
function createSkyEnvTexture(renderer: THREE.WebGLRenderer, rain: boolean): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (rain) {
    grad.addColorStop(0.0, '#475569');
    grad.addColorStop(0.32, '#64748b');
    grad.addColorStop(0.49, '#cbd5e1'); // bright horizon strip mirroring sharply along red doors!
    grad.addColorStop(0.51, '#1e3f20'); // misty green tea hills reflection below horizon!
    grad.addColorStop(0.68, '#1f2937');
    grad.addColorStop(1.0, '#111827');
  } else {
    grad.addColorStop(0.0, '#1d4ed8');
    grad.addColorStop(0.3, '#60a5fa');
    grad.addColorStop(0.47, '#fef3c7'); // warm low golden sun horizon line
    grad.addColorStop(0.51, '#255c28');
    grad.addColorStop(0.7, '#3f2e21');
    grad.addColorStop(1.0, '#1c1917');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (!rain) {
    const sun = ctx.createRadialGradient(380, 108, 4, 380, 108, 52);
    sun.addColorStop(0, 'rgba(255,250,220,1)');
    sun.addColorStop(1, 'rgba(254,215,170,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(320, 48, 120, 120);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromEquirectangular(tex).texture;
  pmrem.dispose();
  tex.dispose();
  return envTex;
}

interface WheelRig {
  pivot: THREE.Group; // moves up/down with exact road height under tyre
  spin: THREE.Group; // rotates around X when rolling
  localX: number;
  localZ: number;
  yOffset: number;
  lastPotholeId: number | null;
}

interface SprayParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  isMist: boolean;
}

export class MunnarJeepEngine {
  private container: HTMLElement;
  private onHud: (hud: MunnarHudState) => void;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private isSoftwareGl: boolean;
  private isMobile: boolean;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private envRain: THREE.Texture;
  private envSun: THREE.Texture;

  private roadMat!: THREE.MeshPhysicalMaterial;
  private jeepPaintMat!: THREE.MeshPhysicalMaterial;
  private nameStripMesh!: THREE.Mesh;
  private nameStripTex!: THREE.CanvasTexture;

  private jeepRoot = new THREE.Group();
  private bodyGroup = new THREE.Group();
  private wheels: WheelRig[] = [];
  private wipers: THREE.Group[] = [];
  private steeringWheel!: THREE.Mesh;
  private chassisShadow!: THREE.Mesh;

  private rainLines!: THREE.LineSegments;
  private rainPositions!: Float32Array;
  private sprayParticles: SprayParticle[] = [];
  private mistGeo: THREE.SphereGeometry;
  private dropGeo: THREE.SphereGeometry;
  private mistMat: THREE.MeshBasicMaterial;
  private waterDropMat: THREE.MeshBasicMaterial;
  private mudSplashMat: THREE.MeshStandardMaterial;

  // Driving & real 4-wheel spring-damper suspension physics
  private jeepX = 0;
  private jeepZ = -18;
  private jeepYaw = 0;
  private speed = 7.4; // relaxed cruising speed so player can see every stone & leaf on the road!
  private steerAngle = 0;
  private distanceM = 0;
  private autoCruise = true;
  private rainOn = true;
  private wipersOn = true;
  private cameraMode: MunnarCameraMode = 'chase';
  private jeepName = 'ADITHYAN';
  private potholesHit = 0;
  private muted = false;

  // Spring-damper body states
  private bodyY = 0;
  private bodyVelY = 0;
  private bodyPitch = 0;
  private bodyVelPitch = 0;
  private bodyRoll = 0;
  private bodyVelRoll = 0;

  // Camera orbit drag
  private camYawOffset = 0.42; // classic slight rear-3/4 hero angle showing glossy door reflections!
  private camPitchOffset = 0.14;
  private dragging = false;
  private lastPtrX = 0;
  private lastPtrY = 0;

  // Input
  private keys = new Set<string>();
  private touchGas = 0;
  private touchBrake = 0;
  private touchSteer = 0;

  // Audio (soft engine hum, rain hiss, muddy pothole splash)
  private audioCtx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private rainGain: GainNode | null = null;

  private clock = new THREE.Clock();
  private elapsed = 0;
  private frameId = 0;
  private destroyed = false;
  private lastHudAt = 0;

  constructor(container: HTMLElement, onHud: (hud: MunnarHudState) => void) {
    this.container = container;
    this.onHud = onHud;

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.isMobile =
      typeof navigator !== 'undefined' &&
      (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
        (navigator.maxTouchPoints > 1 && window.innerWidth < 1024));

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8899aa);
    this.scene.fog = new THREE.FogExp2(0x8899aa, 0.0085);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.15, 420);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : this.isMobile ? Math.min(window.devicePixelRatio || 1, 1.25) : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    // Baked procedural sky environment maps (mirror horizon line along glossy red doors!)
    this.envRain = createSkyEnvTexture(this.renderer, true);
    this.envSun = createSkyEnvTexture(this.renderer, false);
    this.scene.environment = this.envRain;

    // Warm low sun + misty hemisphere ambient
    this.hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x3b2f26, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
    this.sunLight.position.set(28, 17, 18);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(this.isMobile ? 1024 : 2048, this.isMobile ? 1024 : 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    const sc = 18;
    this.sunLight.shadow.camera.left = -sc;
    this.sunLight.shadow.camera.right = sc;
    this.sunLight.shadow.camera.top = sc;
    this.sunLight.shadow.camera.bottom = -sc;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.radius = 3.5; // sharp close, softer further out!
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Shared particle geometries & materials
    this.mistGeo = new THREE.SphereGeometry(0.32, 6, 5);
    this.dropGeo = new THREE.SphereGeometry(0.055, 5, 4);
    this.mistMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.34, depthWrite: false });
    this.waterDropMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.78 });
    this.mudSplashMat = new THREE.MeshStandardMaterial({ color: 0x5c3820, roughness: 0.5 });

    this.buildMunnarWorld();
    this.buildBeveledRedJeep();
    this.buildRainSystem();
    this.applyWeather(true);

    // Align jeep at start
    this.jeepX = munnarRoadCenterX(this.jeepZ);
    this.jeepYaw = Math.atan2(munnarRoadCenterX(this.jeepZ + 1) - this.jeepX, 1);
    this.bodyY = terrainHeightAt(this.jeepX, this.jeepZ);

    this.bindEvents();
    this.pushHud();
    this.tick();
  }

  private buildMunnarWorld() {
    const { roadMap, roadNormal, roadRoughness } = createTarRoadMaps();
    const { soilMap, soilNormal } = createRedSoilMaps();
    const { teaMap, teaNormal } = createTeaLeafMaps();

    // Winding tar road ribbon mesh following exact road curve & pothole elevations
    const segZ = 180;
    const segX = 16;
    const roadGeo = new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, ROAD_FULL_LEN, segX, segZ);
    roadGeo.rotateX(-Math.PI / 2);
    const rp = roadGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const lx = rp.getX(i);
      const z = rp.getZ(i);
      const cx = munnarRoadCenterX(z);
      const wx = cx + lx;
      const wy = munnarRoadBaseY(z) - potholeDepthAt(wx, z).depth;
      rp.setXYZ(i, wx, wy, z);
    }
    roadGeo.computeVertexNormals();

    this.roadMat = new THREE.MeshPhysicalMaterial({
      map: roadMap,
      normalMap: roadNormal,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: roadRoughness,
      roughness: 0.42,
      metalness: 0.14,
      clearcoat: 0.78,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.45,
    });
    const roadMesh = new THREE.Mesh(roadGeo, this.roadMat);
    roadMesh.receiveShadow = true;
    this.scene.add(roadMesh);

    // Visibly dark muddy water pools sitting right inside every one of the 9 potholes!
    const poolMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b2414,
      roughness: 0.05,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.88,
    });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.94 });
    POTHOLE_DEFS.forEach((p) => {
      const cx = munnarRoadCenterX(p.z);
      const py = munnarRoadBaseY(p.z);
      const rim = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.06, 18), rimMat);
      rim.rotation.x = -Math.PI / 2;
      rim.scale.set(p.rx, p.rz, 1);
      rim.position.set(cx + p.localX, py + 0.012, p.z);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(0.84, 18), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.scale.set(p.rx, p.rz, 1);
      pool.position.set(cx + p.localX, py - p.depth * 0.34, p.z);
      this.scene.add(rim, pool);
    });

    // Red-soil terraced Munnar tea hills extending widely on both sides of the road
    const hillGeo = new THREE.PlaneGeometry(148, ROAD_FULL_LEN, 48, 86);
    hillGeo.rotateX(-Math.PI / 2);
    const hp = hillGeo.attributes.position;
    for (let i = 0; i < hp.count; i++) {
      const x = hp.getX(i);
      const z = hp.getZ(i);
      const cx = munnarRoadCenterX(z);
      const dist = Math.abs(x - cx);
      if (dist < ROAD_HALF_WIDTH - 0.15) {
        hp.setY(i, munnarRoadBaseY(z) - 0.55); // keep safely beneath tar road
      } else {
        hp.setY(i, terrainHeightAt(x, z));
      }
    }
    hillGeo.computeVertexNormals();
    const soilMat = new THREE.MeshStandardMaterial({
      map: soilMap,
      normalMap: soilNormal,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughness: 0.92,
    });
    const hillMesh = new THREE.Mesh(hillGeo, soilMat);
    hillMesh.receiveShadow = true;
    this.scene.add(hillMesh);

    // Flat-topped uneven Munnar tea bushes packed in rows with thin red-soil paths between rows!
    const bushGeo = new THREE.CylinderGeometry(1.18, 0.94, 0.95, 11, 2);
    const bp = bushGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const bx = bp.getX(i);
      const by = bp.getY(i);
      const bz = bp.getZ(i);
      // Uneven organic outline while keeping characteristic flat Munnar manicured top!
      const wobble = 0.86 + noise2(bx * 2.1 + 3.1, bz * 2.1 + by) * 0.3;
      const topBump = by > 0.35 ? (noise2(bx * 3.2, bz * 3.2) - 0.5) * 0.16 : 0;
      bp.setXYZ(i, bx * wobble, by + 0.45 + topBump, bz * wobble);
    }
    bushGeo.computeVertexNormals();

    const bushMat = new THREE.MeshStandardMaterial({
      map: teaMap,
      normalMap: teaNormal,
      normalScale: new THREE.Vector2(1.6, 1.6),
      roughness: 0.86,
    });

    const maxBushes = this.isMobile ? 420 : 760;
    const bushTransforms: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let z = -ROAD_HALF_LEN + 6; z < ROAD_HALF_LEN - 6; z += 4.2) {
      const rcx = munnarRoadCenterX(z);
      for (const side of [-1, 1]) {
        for (let row = 0; row < 8; row++) {
          if (bushTransforms.length >= maxBushes) break;
          const dist = ROAD_HALF_WIDTH + 2.4 + row * 3.25; // thin red-soil path visible between rows!
          const bx = rcx + side * dist + (hash2(z, row) - 0.5) * 0.55;
          const bz = z + (hash2(row, z * 0.7) - 0.5) * 0.9;
          const by = terrainHeightAt(bx, bz) - 0.18;
          dummy.position.set(bx, by, bz);
          dummy.rotation.set(
            (hash2(bx, bz) - 0.5) * 0.08,
            hash2(bz, bx) * Math.PI * 2,
            (hash2(bx * 0.3, bz) - 0.5) * 0.08,
          );
          const sc = 0.86 + hash2(bx + 1, bz - 2) * 0.42;
          dummy.scale.set(sc * (0.95 + hash2(row, bx) * 0.3), sc * (0.78 + hash2(bx, row) * 0.25), sc * 1.15);
          dummy.updateMatrix();
          // No two bushes look alike — varied fresh green Munnar leaf tints!
          const gShift = 0.78 + hash2(bx * 1.7, bz * 1.3) * 0.42;
          tint.setRGB(0.68 * gShift, 0.95 * gShift, 0.62 * gShift);
          bushTransforms.push({ m: dummy.matrix.clone(), c: tint.clone() });
        }
      }
    }
    const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushTransforms.length);
    bushTransforms.forEach((b, i) => {
      bushInst.setMatrixAt(i, b.m);
      bushInst.setColorAt(i, b.c);
    });
    bushInst.receiveShadow = true;
    bushInst.castShadow = !this.isMobile;
    bushInst.instanceMatrix.needsUpdate = true;
    if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
    this.scene.add(bushInst);

    // Tall thin Munnar Silver-Oak shade trees scattered along the estates
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.92 });
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x1e4d2b, roughness: 0.88 });
    const treeCount = this.isMobile ? 34 : 58;
    for (let i = 0; i < treeCount; i++) {
      const z = -ROAD_HALF_LEN + (i / treeCount) * ROAD_FULL_LEN;
      const side = i % 2 === 0 ? -1 : 1;
      const dist = ROAD_HALF_WIDTH + 6.5 + hash2(i, 7.1) * 28;
      const tx = munnarRoadCenterX(z) + side * dist;
      const ty = terrainHeightAt(tx, z) - 0.3;
      const th = 9.5 + hash2(i, 2.3) * 7.5;
      const treeG = new THREE.Group();
      treeG.position.set(tx, ty, z);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, th, 7), trunkMat);
      trunk.position.y = th / 2;
      trunk.castShadow = !this.isMobile;
      treeG.add(trunk);
      // Narrow layered canopy tiers
      for (let tier = 0; tier < 3; tier++) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(1.9 - tier * 0.42, 3.6 - tier * 0.5, 8),
          crownMat,
        );
        cone.position.y = th * 0.62 + tier * 2.1;
        cone.castShadow = !this.isMobile;
        treeG.add(cone);
      }
      this.scene.add(treeG);
    }

    // Far misty blue layered mountain ridges framing the Munnar horizon
    const ridgeMat1 = new THREE.MeshBasicMaterial({ color: 0x5c738a, transparent: true, opacity: 0.72 });
    const ridgeMat2 = new THREE.MeshBasicMaterial({ color: 0x70879d, transparent: true, opacity: 0.56 });
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const r = 195 + (i % 3) * 32;
      const peak = new THREE.Mesh(
        new THREE.ConeGeometry(46 + (i % 4) * 14, 48 + (i % 3) * 22, 7),
        i % 2 === 0 ? ridgeMat1 : ridgeMat2,
      );
      peak.position.set(Math.cos(ang) * r, 14, Math.sin(ang) * r);
      this.scene.add(peak);
    }
  }

  private buildBeveledRedJeep() {
    const { paintMap, paintRoughness, paintRainNormal } = createJeepPaintAndMudMaps();

    // Prompt 5 & 6: Glossy clear-coat crimson car paint mirroring sky/hills, MATTE where mud is!
    this.jeepPaintMat = new THREE.MeshPhysicalMaterial({
      map: paintMap,
      roughnessMap: paintRoughness,
      normalMap: paintRainNormal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.92, // driven by roughnessMap (0.16 on clean paint, 0.95 on mud!)
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.6,
    });

    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.92, metalness: 0.04 });
    const tyreMat = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.95, metalness: 0.02 });
    const mudTyreMat = new THREE.MeshStandardMaterial({ color: 0x4b2f1d, roughness: 0.96 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x222022, roughness: 0.94 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.92, roughness: 0.16 });
    const darkGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1220,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.86,
      envMapIntensity: 1.9,
    });
    const headLightMat = new THREE.MeshStandardMaterial({
      color: 0xfefce8,
      emissive: 0xfef08a,
      emissiveIntensity: 1.6,
    });
    const tailLightMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xb91c1c,
      emissiveIntensity: 1.1,
    });

    // Dark ambient occlusion contact shadow plane directly beneath the jeep (Prompt 4!)
    const shC = document.createElement('canvas');
    shC.width = 128;
    shC.height = 256;
    const sc = shC.getContext('2d')!;
    const sg = sc.createRadialGradient(64, 128, 18, 64, 128, 118);
    sg.addColorStop(0, 'rgba(0,0,0,0.82)');
    sg.addColorStop(0.65, 'rgba(0,0,0,0.48)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    sc.fillStyle = sg;
    sc.fillRect(0, 0, 128, 256);
    const shTex = new THREE.CanvasTexture(shC);
    this.chassisShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.55, 4.9),
      new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }),
    );
    this.chassisShadow.rotation.x = -Math.PI / 2;
    this.chassisShadow.position.y = 0.03;
    this.jeepRoot.add(this.chassisShadow);

    // Beveled lower main body tub (rounded every hard edge!)
    const bodyShape = new THREE.Shape();
    const hw = 0.88;
    bodyShape.moveTo(-hw, -2.05);
    bodyShape.lineTo(hw, -2.05);
    bodyShape.quadraticCurveTo(hw + 0.06, -2.05, hw + 0.06, -1.9);
    bodyShape.lineTo(hw + 0.06, 1.9);
    bodyShape.quadraticCurveTo(hw + 0.06, 2.08, hw - 0.14, 2.08);
    bodyShape.lineTo(-hw + 0.14, 2.08);
    bodyShape.quadraticCurveTo(-hw - 0.06, 2.08, -hw - 0.06, 1.9);
    bodyShape.lineTo(-hw - 0.06, -1.9);
    bodyShape.quadraticCurveTo(-hw - 0.06, -2.05, -hw, -2.05);

    const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.72,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.065,
      bevelSegments: 4,
    });
    bodyGeo.rotateX(Math.PI / 2);
    bodyGeo.translate(0, 1.24, 0);
    const mainBody = new THREE.Mesh(bodyGeo, this.jeepPaintMat);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    this.bodyGroup.add(mainBody);

    // Gently curved beveled bonnet
    const bonnetShape = new THREE.Shape();
    bonnetShape.moveTo(-0.78, 0.56);
    bonnetShape.lineTo(0.78, 0.56);
    bonnetShape.quadraticCurveTo(0.84, 1.32, 0.74, 2.02);
    bonnetShape.lineTo(-0.74, 2.02);
    bonnetShape.quadraticCurveTo(-0.84, 1.32, -0.78, 0.56);
    const bonnetGeo = new THREE.ExtrudeGeometry(bonnetShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.06,
      bevelSegments: 4,
    });
    bonnetGeo.rotateX(Math.PI / 2);
    bonnetGeo.translate(0, 1.39, 0);
    const bonnet = new THREE.Mesh(bonnetGeo, this.jeepPaintMat);
    bonnet.castShadow = true;
    this.bodyGroup.add(bonnet);

    // Upper cabin + dark tinted windows with matte rubber seals
    const cabinShell = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.68, 2.05), this.jeepPaintMat);
    cabinShell.position.set(0, 1.66, -0.76);
    cabinShell.castShadow = true;
    this.bodyGroup.add(cabinShell);

    // Slightly curved beveled roof panel
    const roofGeo = new THREE.BoxGeometry(1.86, 0.12, 2.18, 4, 2, 4);
    const rPos = roofGeo.attributes.position;
    for (let i = 0; i < rPos.count; i++) {
      const rx = rPos.getX(i);
      const ry = rPos.getY(i);
      const rz = rPos.getZ(i);
      const arch = (1 - (rx * rx) / (0.95 * 0.95)) * 0.055 + (1 - (rz * rz) / (1.12 * 1.12)) * 0.035;
      rPos.setY(i, ry + arch);
    }
    roofGeo.computeVertexNormals();
    const roof = new THREE.Mesh(roofGeo, this.jeepPaintMat);
    roof.position.set(0, 2.04, -0.76);
    roof.castShadow = true;
    this.bodyGroup.add(roof);

    // Front windscreen + rubber frame + dark glass
    const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.72, 0.09), rubberMat);
    wsFrame.position.set(0, 1.64, 0.44);
    wsFrame.rotation.x = -0.22;
    const wsGlass = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.56, 0.11), darkGlassMat);
    wsGlass.position.set(0, 1.64, 0.445);
    wsGlass.rotation.x = -0.22;
    this.bodyGroup.add(wsFrame, wsGlass);

    // Windscreen top NAME STRIP ([NAME], default ADITHYAN!)
    this.nameStripTex = createNameStripTexture(this.jeepName);
    this.nameStripMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.52, 0.16),
      new THREE.MeshBasicMaterial({ map: this.nameStripTex }),
    );
    this.nameStripMesh.position.set(0, 1.88, 0.465);
    this.nameStripMesh.rotation.x = -0.22;
    this.bodyGroup.add(this.nameStripMesh);

    // Two Animated Windscreen Wipers
    [-0.4, 0.25].forEach((wx) => {
      const wp = new THREE.Group();
      wp.position.set(wx, 1.38, 0.54);
      wp.rotation.x = -0.22;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.5, 0.025), rubberMat);
      blade.position.y = 0.25;
      wp.add(blade);
      this.wipers.push(wp);
      this.bodyGroup.add(wp);
    });

    // Side & rear dark windows with rubber seals + door seam gaps & handles + side mirrors
    [-0.87, 0.87].forEach((sx) => {
      const sSign = sx > 0 ? 1 : -1;
      const winSeal = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.54, 1.68), rubberMat);
      winSeal.position.set(sx, 1.66, -0.78);
      const winGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 1.56), darkGlassMat);
      winGlass.position.set(sx + sSign * 0.005, 1.66, -0.78);
      // Door vertical gap seams
      const seamF = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.72, 0.022), rubberMat);
      seamF.position.set(sx + sSign * 0.072, 0.92, 0.28);
      const seamB = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.72, 0.022), rubberMat);
      seamB.position.set(sx + sSign * 0.072, 0.92, -0.78);
      // Door handle
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 0.18), chromeMat);
      handle.position.set(sx + sSign * 0.095, 1.15, -0.56);
      // Side mirror arm + housing
      const mArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.04), rubberMat);
      mArm.position.set(sx + sSign * 0.14, 1.48, 0.34);
      const mHead = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.19, 0.15), rubberMat);
      mHead.position.set(sx + sSign * 0.26, 1.5, 0.34);
      this.bodyGroup.add(winSeal, winGlass, seamF, seamB, handle, mArm, mHead);
    });

    // Rounded Wheel Arch Flares + Dark Inner Wheel Wells (Prompt 1 & 4!)
    const archGeo = new THREE.TorusGeometry(0.56, 0.09, 10, 18, Math.PI);
    const wellMat = new THREE.MeshBasicMaterial({ color: 0x050507 });
    [
      [-0.96, 1.32],
      [0.96, 1.32],
      [-0.96, -1.28],
      [0.96, -1.28],
    ].forEach(([ax, az]) => {
      const arch = new THREE.Mesh(archGeo, rubberMat);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(ax, 0.56, az);
      arch.castShadow = true;
      const well = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.42, 14), wellMat);
      well.rotation.z = Math.PI / 2;
      well.position.set(ax * 0.85, 0.56, az);
      this.bodyGroup.add(arch, well);
    });

    // Classic 7-Slot Front Jeep Grille + Round Headlights + Heavy Matte Bumpers
    const grilleBase = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.64, 0.1), this.jeepPaintMat);
    grilleBase.position.set(0, 0.98, 2.09);
    this.bodyGroup.add(grilleBase);
    for (let s = -3; s <= 3; s++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.42, 0.13), rubberMat);
      slot.position.set(s * 0.14, 0.98, 2.1);
      this.bodyGroup.add(slot);
    }
    [-0.6, 0.6].forEach((hx) => {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 16), chromeMat);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(hx, 1.02, 2.11);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.09, 16), headLightMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(hx, 1.02, 2.12);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.08), tailLightMat);
      tail.position.set(hx * 1.15, 0.96, -2.14);
      this.bodyGroup.add(bezel, lens, tail);
    });

    // Heavy matte bumpers front & rear + number plates
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.22, 0.24), rubberMat);
    bumperF.position.set(0, 0.62, 2.22);
    bumperF.castShadow = true;
    const bumperR = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.22, 0.22), rubberMat);
    bumperR.position.set(0, 0.62, -2.22);
    bumperR.castShadow = true;
    this.bodyGroup.add(bumperF, bumperR);

    const plateTex = createPlateTexture('KL 06 M 2025');
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.45 });
    const plateF = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.15, 0.03), plateMat);
    plateF.position.set(0, 0.62, 2.35);
    const plateR = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.15, 0.03), plateMat);
    plateR.position.set(0, 0.62, -2.34);
    this.bodyGroup.add(plateF, plateR);

    // Interior Matte Seats & Steering Wheel (visible through dark glass!)
    [-0.4, 0.4].forEach((sx) => {
      const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.48), seatMat);
      seatBase.position.set(sx, 1.04, -0.2);
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.12), seatMat);
      seatBack.position.set(sx, 1.32, -0.4);
      seatBack.rotation.x = -0.14;
      this.bodyGroup.add(seatBase, seatBack);
    });
    const rearBench = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.45, 0.45), seatMat);
    rearBench.position.set(0, 1.15, -1.25);
    this.steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 18), rubberMat);
    this.steeringWheel.position.set(0.4, 1.32, 0.18);
    this.steeringWheel.rotation.x = -0.35;
    this.bodyGroup.add(rearBench, this.steeringWheel);

    this.jeepRoot.add(this.bodyGroup);

    // 4 Independent Wheels with DEEP BLOCKY TREAD TYRES + mud coating!
    const wheelCoords = [
      { x: -0.96, z: 1.32 },
      { x: 0.96, z: 1.32 },
      { x: -0.96, z: -1.28 },
      { x: 0.96, z: -1.28 },
    ];
    const tyreGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.34, 20);
    tyreGeo.rotateZ(Math.PI / 2);
    const treadBlockGeo = new THREE.BoxGeometry(0.32, 0.055, 0.085);
    const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.36, 14);
    rimGeo.rotateZ(Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.26 });

    wheelCoords.forEach((wc) => {
      const pivot = new THREE.Group();
      pivot.position.set(wc.x, 0.46, wc.z);
      const spin = new THREE.Group();
      const tyre = new THREE.Mesh(tyreGeo, tyreMat);
      tyre.castShadow = true;
      const mudBand = new THREE.Mesh(new THREE.TorusGeometry(0.455, 0.04, 6, 16), mudTyreMat);
      mudBand.rotation.y = Math.PI / 2;
      const rim = new THREE.Mesh(rimGeo, rimMat);
      spin.add(tyre, mudBand, rim);
      // 18 raised deep tread blocks around every tyre!
      for (let t = 0; t < 18; t++) {
        const ang = (t / 18) * Math.PI * 2;
        const block = new THREE.Mesh(treadBlockGeo, t % 3 === 0 ? mudTyreMat : tyreMat);
        block.position.set(0, Math.cos(ang) * 0.47, Math.sin(ang) * 0.47);
        block.rotation.x = ang;
        spin.add(block);
      }
      pivot.add(spin);
      this.jeepRoot.add(pivot);
      this.wheels.push({
        pivot,
        spin,
        localX: wc.x,
        localZ: wc.z,
        yOffset: 0,
        lastPotholeId: null,
      });
    });

    this.scene.add(this.jeepRoot);
  }

  private buildRainSystem() {
    const count = this.isMobile ? 280 : 520;
    this.rainPositions = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * 44;
      const ry = Math.random() * 22;
      const rz = (Math.random() - 0.5) * 44;
      const idx = i * 6;
      this.rainPositions[idx] = rx;
      this.rainPositions[idx + 1] = ry;
      this.rainPositions[idx + 2] = rz;
      this.rainPositions[idx + 3] = rx - 0.08;
      this.rainPositions[idx + 4] = ry - 1.15;
      this.rainPositions[idx + 5] = rz;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.42 });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.scene.add(this.rainLines);
  }

  private ensureAudio() {
    if (this.audioCtx || this.muted) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtx();
      // Gentle diesel jeep rumble
      this.engineOsc = this.audioCtx.createOscillator();
      this.engineGain = this.audioCtx.createGain();
      const lp = this.audioCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 140;
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 46;
      this.engineGain.gain.value = 0.04;
      this.engineOsc.connect(lp);
      lp.connect(this.engineGain);
      this.engineGain.connect(this.audioCtx.destination);
      this.engineOsc.start();

      // Soft ambient rain hiss
      const len = this.audioCtx.sampleRate * 2;
      const buf = this.audioCtx.createBuffer(1, len, this.audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = this.audioCtx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const bp = this.audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      bp.Q.value = 0.5;
      this.rainGain = this.audioCtx.createGain();
      this.rainGain.gain.value = this.rainOn ? 0.045 : 0;
      src.connect(bp);
      bp.connect(this.rainGain);
      this.rainGain.connect(this.audioCtx.destination);
      src.start();
    } catch {
      // ignore audio block
    }
  }

  private playPotholeSplash() {
    if (!this.audioCtx || this.muted || this.audioCtx.state !== 'running') return;
    const now = this.audioCtx.currentTime;
    // Thud
    const osc = this.audioCtx.createOscillator();
    const g = this.audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.14);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
    // Muddy water splash burst
    const len = Math.floor(this.audioCtx.sampleRate * 0.24);
    const buf = this.audioCtx.createBuffer(1, len, this.audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.4);
    const src = this.audioCtx.createBufferSource();
    src.buffer = buf;
    const bp = this.audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(680, now);
    bp.frequency.exponentialRampToValueAtTime(240, now + 0.2);
    const sg = this.audioCtx.createGain();
    sg.gain.setValueAtTime(0.14, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(bp);
    bp.connect(sg);
    sg.connect(this.audioCtx.destination);
    src.start(now);
  }

  public setRain(on: boolean) {
    this.rainOn = on;
    this.wipersOn = on;
    this.applyWeather(on);
    this.pushHud();
  }

  public setWipers(on: boolean) {
    this.wipersOn = on;
    this.pushHud();
  }

  public setAutoCruise(on: boolean) {
    this.autoCruise = on;
    this.pushHud();
  }

  public setCameraMode(mode: MunnarCameraMode) {
    this.cameraMode = mode;
    this.pushHud();
  }

  public setJeepName(name: string) {
    this.jeepName = (name.trim() || 'ADITHYAN').toUpperCase().slice(0, 14);
    this.nameStripTex.dispose();
    this.nameStripTex = createNameStripTexture(this.jeepName);
    (this.nameStripMesh.material as THREE.MeshBasicMaterial).map = this.nameStripTex;
    (this.nameStripMesh.material as THREE.MeshBasicMaterial).needsUpdate = true;
    this.pushHud();
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.engineGain) this.engineGain.gain.value = m ? 0 : 0.04;
    if (this.rainGain) this.rainGain.gain.value = m || !this.rainOn ? 0 : 0.045;
    this.pushHud();
  }

  public setTouchControls(gas: number, brake: number, steer: number) {
    this.ensureAudio();
    this.touchGas = gas;
    this.touchBrake = brake;
    this.touchSteer = steer;
  }

  private applyWeather(rain: boolean) {
    if (rain) {
      this.scene.background = new THREE.Color(0x7c8a96);
      this.scene.fog = new THREE.FogExp2(0x7c8a96, 0.0095);
      this.scene.environment = this.envRain;
      this.sunLight.color.setHex(0xe2e8f0);
      this.sunLight.intensity = 1.35;
      this.hemiLight.intensity = 0.85;
      this.roadMat.color.setHex(0x889098);
      this.roadMat.clearcoat = 0.92;
      this.roadMat.clearcoatRoughness = 0.08;
      this.jeepPaintMat.normalScale.set(0.45, 0.45);
      this.rainLines.visible = true;
    } else {
      this.scene.background = new THREE.Color(0xa6c4df);
      this.scene.fog = new THREE.FogExp2(0xb8cdda, 0.0068);
      this.scene.environment = this.envSun;
      this.sunLight.color.setHex(0xffd7a1); // warm low sun!
      this.sunLight.intensity = 2.65;
      this.hemiLight.intensity = 0.65;
      this.roadMat.color.setHex(0xc4c4c4);
      this.roadMat.clearcoat = 0.25;
      this.roadMat.clearcoatRoughness = 0.35;
      this.jeepPaintMat.normalScale.set(0.0, 0.0);
      this.rainLines.visible = false;
    }
    if (this.rainGain && !this.muted) this.rainGain.gain.value = rain ? 0.045 : 0;
  }

  private spawnWheelSpray(x: number, y: number, z: number, speed: number, sideSign: number, potholeSplash: boolean) {
    if (this.sprayParticles.length > (this.isMobile ? 95 : 190)) return;
    if (potholeSplash) {
      // Prompt 9: When a wheel drops into a pothole, muddy brown water splashes to BOTH sides!
      for (let i = 0; i < 12; i++) {
        const m = new THREE.Mesh(this.dropGeo, this.mudSplashMat);
        m.position.set(x, y + 0.14, z);
        m.scale.setScalar(1.2 + Math.random() * 1.1);
        this.scene.add(m);
        const outDir = i % 2 === 0 ? 1 : -1;
        this.sprayParticles.push({
          mesh: m,
          vel: new THREE.Vector3(
            outDir * (2.6 + Math.random() * 3.4),
            3.2 + Math.random() * 2.8,
            (Math.random() - 0.5) * 3.0,
          ),
          life: 0.62,
          maxLife: 0.62,
          isMist: false,
        });
      }
      return;
    }
    if (!this.rainOn || Math.abs(speed) < 1.2) return;
    const fwdX = Math.sin(this.jeepYaw);
    const fwdZ = Math.cos(this.jeepYaw);
    // Fine water drop
    if (Math.random() < 0.72) {
      const m = new THREE.Mesh(this.dropGeo, this.waterDropMat);
      m.position.set(x + (Math.random() - 0.5) * 0.24, y + 0.1, z + (Math.random() - 0.5) * 0.24);
      this.scene.add(m);
      this.sprayParticles.push({
        mesh: m,
        vel: new THREE.Vector3(
          -fwdX * (speed * 0.35 + Math.random() * 1.5) + sideSign * (0.4 + Math.random() * 0.6),
          1.4 + Math.random() * 1.4,
          -fwdZ * (speed * 0.35 + Math.random() * 1.5),
        ),
        life: 0.42,
        maxLife: 0.42,
        isMist: false,
      });
    }
    // Soft trailing white mist scaling longer with jeep speed!
    if (Math.random() < Math.min(0.85, Math.abs(speed) * 0.08)) {
      const m = new THREE.Mesh(this.mistGeo, this.mistMat);
      m.position.set(x - fwdX * 0.45, y + 0.24, z - fwdZ * 0.45);
      const mistLife = 0.45 + Math.min(0.75, Math.abs(speed) * 0.055);
      this.scene.add(m);
      this.sprayParticles.push({
        mesh: m,
        vel: new THREE.Vector3(-fwdX * speed * 0.18 + (Math.random() - 0.5) * 0.5, 0.45, -fwdZ * speed * 0.18),
        life: mistLife,
        maxLife: mistLife,
        isMist: true,
      });
    }
  }

  private tick = () => {
    if (this.destroyed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    // Keyboard & touch throttle/steering
    let gas = this.touchGas;
    let brake = this.touchBrake;
    let steer = this.touchSteer;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) gas = 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) brake = 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;

    if (gas > 0) {
      this.speed = Math.min(11.5, this.speed + dt * 5.2); // slow scenic max (~41 km/h) so road detail shines!
    } else if (brake > 0) {
      this.speed = Math.max(-4.0, this.speed - dt * 8.5);
    } else if (this.autoCruise) {
      this.speed = THREE.MathUtils.damp(this.speed, 6.2, 1.8, dt); // silky ~22 km/h cruise!
    } else {
      this.speed = THREE.MathUtils.damp(this.speed, 0, 2.2, dt);
    }

    // Gentle auto lane guidance along the winding Munnar road when user isn't manually steering
    const targetRoadX = munnarRoadCenterX(this.jeepZ + 5.5);
    const desiredYaw = Math.atan2(targetRoadX - this.jeepX, 5.5);
    if (Math.abs(steer) > 0.05) {
      this.steerAngle = THREE.MathUtils.damp(this.steerAngle, steer * 0.42, 6, dt);
      this.jeepYaw += this.steerAngle * (this.speed >= 0 ? 1 : -1) * Math.min(1.4, Math.abs(this.speed) * 0.18) * dt;
    } else {
      this.steerAngle = THREE.MathUtils.damp(this.steerAngle, 0, 6, dt);
      let diff = desiredYaw - this.jeepYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.jeepYaw += diff * Math.min(1, dt * 3.8);
    }

    this.jeepX += Math.sin(this.jeepYaw) * this.speed * dt;
    this.jeepZ += Math.cos(this.jeepYaw) * this.speed * dt;
    this.distanceM += Math.abs(this.speed) * dt;

    // Seamless road wrapping loop
    if (this.jeepZ > ROAD_HALF_LEN) this.jeepZ -= ROAD_FULL_LEN;
    if (this.jeepZ < -ROAD_HALF_LEN) this.jeepZ += ROAD_FULL_LEN;
    const roadCX = munnarRoadCenterX(this.jeepZ);
    this.jeepX = THREE.MathUtils.clamp(this.jeepX, roadCX - ROAD_HALF_WIDTH + 0.9, roadCX + ROAD_HALF_WIDTH - 0.9);

    this.steeringWheel.rotation.z = this.steerAngle * 2.2;

    // Update audio engine frequency gently with speed
    if (this.engineOsc && this.audioCtx && !this.muted) {
      this.engineOsc.frequency.setTargetAtTime(40 + Math.abs(this.speed) * 4.5, this.audioCtx.currentTime, 0.08);
    }

    // Prompt 8: REAL 4-WHEEL INDEPENDENT ROAD HEIGHT + SPRING-DAMPER SUSPENSION!
    const sinY = Math.sin(this.jeepYaw);
    const cosY = Math.cos(this.jeepYaw);
    let flY = 0;
    let frY = 0;
    let rlY = 0;
    let rrY = 0;

    this.wheels.forEach((wh, idx) => {
      const wx = this.jeepX + wh.localX * cosY + wh.localZ * sinY;
      const wz = this.jeepZ - wh.localX * sinY + wh.localZ * cosY;
      const roadY = terrainHeightAt(wx, wz);
      const { potholeId } = potholeDepthAt(wx, wz);

      if (idx === 0) flY = roadY;
      else if (idx === 1) frY = roadY;
      else if (idx === 2) rlY = roadY;
      else rrY = roadY;

      wh.spin.rotation.x += (this.speed * dt) / 0.46;
      if (idx < 2) wh.pivot.rotation.y = this.steerAngle;

      // Wheel sits firmly on exact road/pothole height below it!
      wh.pivot.position.y = 0.46 + (roadY - this.bodyY);

      // Pothole hit splash!
      if (potholeId !== null && wh.lastPotholeId !== potholeId && Math.abs(this.speed) > 1.2) {
        wh.lastPotholeId = potholeId;
        this.potholesHit++;
        this.playPotholeSplash();
        this.spawnWheelSpray(wx, roadY, wz, this.speed, wh.localX > 0 ? 1 : -1, true);
        // Physical downward jolt velocity when dropping into pothole
        this.bodyVelY -= 0.72;
        this.bodyVelPitch += (idx < 2 ? 0.52 : -0.45);
        this.bodyVelRoll += (wh.localX < 0 ? 0.58 : -0.58);
      } else if (potholeId === null) {
        wh.lastPotholeId = null;
      }

      this.spawnWheelSpray(wx, roadY, wz, this.speed, wh.localX > 0 ? 1 : -1, false);
    });

    // Spring-damper solver for body heave, pitch, and roll!
    const targetY = (flY + frY + rlY + rrY) * 0.25;
    const targetPitch = Math.atan2(((rlY + rrY) * 0.5) - ((flY + frY) * 0.5), 2.6);
    const targetRoll = Math.atan2(((flY + rlY) * 0.5) - ((frY + rrY) * 0.5), 1.92);

    const kHeave = 92;
    const cHeave = 11.5;
    this.bodyVelY += ((targetY - this.bodyY) * kHeave - this.bodyVelY * cHeave) * dt;
    this.bodyY += this.bodyVelY * dt;

    const kAng = 68;
    const cAng = 8.4;
    this.bodyVelPitch += ((targetPitch - this.bodyPitch) * kAng - this.bodyVelPitch * cAng) * dt;
    this.bodyPitch += this.bodyVelPitch * dt;
    this.bodyVelRoll += ((targetRoll - this.bodyRoll) * kAng - this.bodyVelRoll * cAng) * dt;
    this.bodyRoll += this.bodyVelRoll * dt;

    this.jeepRoot.position.set(this.jeepX, this.bodyY, this.jeepZ);
    this.jeepRoot.rotation.y = this.jeepYaw;
    this.bodyGroup.rotation.x = this.bodyPitch;
    this.bodyGroup.rotation.z = this.bodyRoll;
    this.chassisShadow.position.y = Math.max(0.025, targetY - this.bodyY + 0.03);

    // Move warm sun shadow frustum right along with the jeep!
    this.sunLight.position.set(this.jeepX + 26, this.bodyY + 17, this.jeepZ + 14);
    this.sunLight.target.position.set(this.jeepX, this.bodyY, this.jeepZ);

    // Sweeping windscreen wipers
    if (this.wipersOn) {
      const wAng = Math.sin(this.elapsed * 4.4) * 0.95;
      this.wipers.forEach((wp) => (wp.rotation.z = wAng));
    } else {
      this.wipers.forEach((wp) => (wp.rotation.z = THREE.MathUtils.damp(wp.rotation.z, -1.25, 6, dt)));
    }

    // Falling rain streak lines around jeep
    if (this.rainOn) {
      const arr = this.rainPositions;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= dt * 26;
        arr[i + 4] -= dt * 26;
        if (arr[i + 1] < -2) {
          const rx = this.jeepX + (Math.random() - 0.5) * 44;
          const ry = this.bodyY + 18 + Math.random() * 8;
          const rz = this.jeepZ + (Math.random() - 0.5) * 44;
          arr[i] = rx;
          arr[i + 1] = ry;
          arr[i + 2] = rz;
          arr[i + 3] = rx - 0.1;
          arr[i + 4] = ry - 1.25;
          arr[i + 5] = rz - 0.06;
        }
      }
      (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // Update wheel spray & muddy pothole splash particles
    for (let i = this.sprayParticles.length - 1; i >= 0; i--) {
      const p = this.sprayParticles[i];
      p.life -= dt;
      if (!p.isMist) p.vel.y -= 11.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.isMist) {
        const s = 1 + (1 - p.life / p.maxLife) * 2.1;
        p.mesh.scale.setScalar(s);
      }
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.sprayParticles.splice(i, 1);
      }
    }

    // Smooth camera modes showcasing glossy red paint, low tyres & tea hills
    if (this.cameraMode === 'hood') {
      const hx = this.jeepX + sinY * 0.4;
      const hz = this.jeepZ + cosY * 0.4;
      this.camera.position.set(hx, this.bodyY + 1.85, hz);
      this.camera.lookAt(hx + sinY * 18, this.bodyY + 1.35 + this.bodyPitch * 4, hz + cosY * 18);
    } else if (this.cameraMode === 'wheel') {
      const cx = this.jeepX + cosY * 2.95 + sinY * 2.1;
      const cz = this.jeepZ - sinY * 2.95 + cosY * 2.1;
      this.camera.position.set(cx, this.bodyY + 0.85, cz);
      this.camera.lookAt(this.jeepX + cosY * 0.8, this.bodyY + 0.65, this.jeepZ - sinY * 0.8);
    } else if (this.cameraMode === 'side') {
      const cx = this.jeepX + cosY * 5.8;
      const cz = this.jeepZ - sinY * 5.8;
      this.camera.position.set(cx, this.bodyY + 1.95, cz);
      this.camera.lookAt(this.jeepX, this.bodyY + 1.05, this.jeepZ);
    } else {
      const yaw = this.jeepYaw + Math.PI + this.camYawOffset;
      const dist = 7.4;
      const tx = this.jeepX + Math.sin(yaw) * Math.cos(this.camPitchOffset) * dist;
      const tz = this.jeepZ + Math.cos(yaw) * Math.cos(this.camPitchOffset) * dist;
      const ty = Math.max(terrainHeightAt(tx, tz) + 1.1, this.bodyY + 2.35 + Math.sin(this.camPitchOffset) * 3.8);
      this.camera.position.lerp(new THREE.Vector3(tx, ty, tz), Math.min(1, dt * 6));
      this.camera.lookAt(this.jeepX, this.bodyY + 1.15, this.jeepZ);
    }

    const now = performance.now();
    if (now - this.lastHudAt > 120) {
      this.pushHud();
      this.lastHudAt = now;
    }

    this.renderer.render(this.scene, this.camera);
    this.frameId = requestAnimationFrame(this.tick);
  };

  private pushHud() {
    this.onHud({
      speedKmh: Math.round(Math.abs(this.speed) * 3.6),
      rainOn: this.rainOn,
      wipersOn: this.wipersOn,
      autoCruise: this.autoCruise,
      cameraMode: this.cameraMode,
      jeepName: this.jeepName,
      potholesHit: this.potholesHit,
      suspensionBounceMm: Math.round(Math.abs(this.bodyVelY) * 140),
      distanceM: Math.round(this.distanceM),
      muted: this.muted,
    });
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.ensureAudio();
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keys.delete(e.code);
  };

  private onPtrDown = (e: PointerEvent) => {
    this.ensureAudio();
    this.dragging = true;
    this.lastPtrX = e.clientX;
    this.lastPtrY = e.clientY;
  };

  private onPtrMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastPtrX;
    const dy = e.clientY - this.lastPtrY;
    this.lastPtrX = e.clientX;
    this.lastPtrY = e.clientY;
    this.camYawOffset -= dx * 0.008;
    this.camPitchOffset = THREE.MathUtils.clamp(this.camPitchOffset + dy * 0.005, -0.05, 0.72);
  };

  private onPtrUp = () => {
    this.dragging = false;
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPtrDown);
    window.addEventListener('pointermove', this.onPtrMove);
    window.addEventListener('pointerup', this.onPtrUp);
  }

  public dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPtrMove);
    window.removeEventListener('pointerup', this.onPtrUp);
    this.envRain.dispose();
    this.envSun.dispose();
    this.nameStripTex.dispose();
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
