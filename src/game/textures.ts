import * as THREE from 'three';

export interface ProceduralTexturePack {
  groundMap: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  groundNormal: THREE.DataTexture;
  groundRoughness: THREE.DataTexture;
  riverNormalBump: THREE.CanvasTexture;
  riverNormal: THREE.DataTexture;
  riverRoughness: THREE.DataTexture;
  waterfallMap: THREE.CanvasTexture;
  waterfallFoamOverlayMap: THREE.CanvasTexture;
  foamRingMap: THREE.CanvasTexture;
  mistPuffMap: THREE.CanvasTexture;
  palmBarkMap: THREE.CanvasTexture;
  palmBarkBump: THREE.CanvasTexture;
  palmBarkNormal: THREE.DataTexture;
  palmBarkRoughness: THREE.DataTexture;
  palmFrondMap: THREE.CanvasTexture;
  jungleBarkMap: THREE.CanvasTexture;
  jungleBarkBump: THREE.CanvasTexture;
  jungleBarkNormal: THREE.DataTexture;
  jungleBarkRoughness: THREE.DataTexture;
  leafClusterMap: THREE.CanvasTexture;
  singleLeafMap: THREE.CanvasTexture;
  rockMap: THREE.CanvasTexture;
  rockBump: THREE.CanvasTexture;
  rockNormal: THREE.DataTexture;
  rockRoughness: THREE.DataTexture;
  woodPlankMap: THREE.CanvasTexture;
  woodPlankNormal: THREE.DataTexture;
  woodPlankRoughness: THREE.DataTexture;
  elephantSkinMap: THREE.CanvasTexture;
  elephantSkinBump: THREE.CanvasTexture;
  elephantSkinNormal: THREE.DataTexture;
  leopardMap: THREE.CanvasTexture;
  tigerMap: THREE.CanvasTexture;
  lionMap: THREE.CanvasTexture;
  pantherMap: THREE.CanvasTexture;
  giraffeMap: THREE.CanvasTexture;
  snakeMap: THREE.CanvasTexture;
  humanFaceMap: THREE.CanvasTexture;
  heroFaceMap: THREE.CanvasTexture;
  cloudPuffMap: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  asphaltRoadMap: THREE.CanvasTexture;
  asphaltNormal: THREE.DataTexture;
  asphaltRoughness: THREE.DataTexture;
  flatFacadeMap: THREE.CanvasTexture;
  tileFloorMap: THREE.CanvasTexture;
  furNormal: THREE.DataTexture;
  fabricNormal: THREE.DataTexture;
  skinNormal: THREE.DataTexture;
  bloodDecalMap: THREE.CanvasTexture;
  disposeAll: () => void;
}

export function createMalayalamSignTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  textColor: string,
  accentColor: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 172);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textColor;
  ctx.font = 'bold 46px "Noto Sans Malayalam", sans-serif';
  ctx.fillText(title, 256, subtitle ? 76 : 96, 468);
  if (subtitle) {
    ctx.fillStyle = accentColor;
    ctx.font = 'bold 26px "Noto Sans Malayalam", sans-serif';
    ctx.fillText(subtitle, 256, 134, 468);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Fast deterministic integer hash in [0, 1] for periodic procedural noise
function hash2D(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

// Seamless tileable 2D value noise with quintic C2 interpolation
function periodicNoise2D(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;

  const wx0 = ((x0 % period) + period) % period;
  const wy0 = ((y0 % period) + period) % period;
  const wx1 = (wx0 + 1) % period;
  const wy1 = (wy0 + 1) % period;

  const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);

  const n00 = hash2D(wx0, wy0, seed);
  const n10 = hash2D(wx1, wy0, seed);
  const n01 = hash2D(wx0, wy1, seed);
  const n11 = hash2D(wx1, wy1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

export function tileableFbm2D(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += periodicNoise2D(u, v, freq, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function buildNormalAndRoughnessFromHeight(
  size: number,
  heightAt: (u: number, v: number) => number,
  roughnessAt: (u: number, v: number, h: number) => number,
  normalStrength: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  tracker: THREE.Texture[],
): { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
  const heightField = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const h = heightAt(u, v);
      heightField[idx] = h;
      const rVal = Math.max(0, Math.min(255, Math.round(roughnessAt(u, v, h) * 255)));
      const p = idx * 4;
      roughData[p] = rVal;
      roughData[p + 1] = rVal;
      roughData[p + 2] = rVal;
      roughData[p + 3] = 255;
    }
  }

  const normalData = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dhdx = (heightField[y * size + xp] - heightField[y * size + xm]) * normalStrength;
      const dhdy = (heightField[yp * size + x] - heightField[ym * size + x]) * normalStrength;

      let nx = -dhdx;
      let ny = -dhdy;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const p = (y * size + x) * 4;
      normalData[p] = Math.round((nx * 0.5 + 0.5) * 255);
      normalData[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData[p + 3] = 255;
    }
  }

  const normalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeatX, repeatY);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = anisotropy;
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = anisotropy;
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.needsUpdate = true;

  tracker.push(normalMap, roughnessMap);
  return { normalMap, roughnessMap };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  anisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const textures: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // 1. HD Lush Rainforest Floor (procedural fBm moss/soil + pebbles + fallen leaves)
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = 512;
  groundCanvas.height = 512;
  const gCtx = groundCanvas.getContext('2d')!;
  const gRand = seededRandom(101);
  const gImg = gCtx.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const n1 = tileableFbm2D(x / 512, y / 512, 6, 4, 11);
      const n2 = tileableFbm2D(x / 512, y / 512, 18, 3, 29);
      const idx = (y * 512 + x) * 4;
      // Blend rich humus soil with deep emerald moss patches
      const mossMix = Math.max(0, Math.min(1, (n1 - 0.34) * 2.4));
      const r = Math.round(52 * (1 - mossMix) + 36 * mossMix + (n2 - 0.5) * 28);
      const g = Math.round(42 * (1 - mossMix) + 84 * mossMix + (n2 - 0.5) * 34);
      const b = Math.round(25 * (1 - mossMix) + 31 * mossMix + (n2 - 0.5) * 16);
      gImg.data[idx] = Math.max(0, Math.min(255, r));
      gImg.data[idx + 1] = Math.max(0, Math.min(255, g));
      gImg.data[idx + 2] = Math.max(0, Math.min(255, b));
      gImg.data[idx + 3] = 255;
    }
  }
  gCtx.putImageData(gImg, 0, 0);
  // Scattered dry tropical leaves
  for (let i = 0; i < 420; i++) {
    const x = gRand() * 512;
    const y = gRand() * 512;
    gCtx.save();
    gCtx.translate(x, y);
    gCtx.rotate(gRand() * Math.PI * 2);
    gCtx.fillStyle = gRand() > 0.45 ? '#5c3f21' : '#3d571e';
    gCtx.globalAlpha = 0.42;
    gCtx.beginPath();
    gCtx.ellipse(0, 0, 2.5 + gRand() * 3.5, 1 + gRand() * 1.4, 0, 0, Math.PI * 2);
    gCtx.fill();
    gCtx.restore();
  }
  // Fine blades of moss/grass
  gCtx.globalAlpha = 0.38;
  for (let i = 0; i < 2200; i++) {
    const x = gRand() * 512;
    const y = gRand() * 512;
    gCtx.strokeStyle = gRand() > 0.45 ? '#4c8532' : '#1f3f1a';
    gCtx.lineWidth = 1;
    gCtx.beginPath();
    gCtx.moveTo(x, y);
    gCtx.lineTo(x + (gRand() - 0.5) * 6, y - 4 - gRand() * 5);
    gCtx.stroke();
  }
  const groundMap = track(configureTexture(groundCanvas, 32, 32, true, maxAnisotropy));

  // 2. Ground HD bump + procedural fBm Normal & Roughness maps (damp soil patches have lower roughness)
  const gBumpCanvas = document.createElement('canvas');
  gBumpCanvas.width = 256;
  gBumpCanvas.height = 256;
  const gbCtx = gBumpCanvas.getContext('2d')!;
  const gbRand = seededRandom(202);
  gbCtx.fillStyle = '#808080';
  gbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const v = Math.floor(25 + gbRand() * 205);
    gbCtx.fillStyle = `rgb(${v},${v},${v})`;
    gbCtx.globalAlpha = 0.3;
    gbCtx.beginPath();
    gbCtx.arc(gbRand() * 256, gbRand() * 256, 1 + gbRand() * 3, 0, Math.PI * 2);
    gbCtx.fill();
  }
  const groundBump = track(configureTexture(gBumpCanvas, 32, 32, false, maxAnisotropy));

  const { normalMap: groundNormal, roughnessMap: groundRoughness } = buildNormalAndRoughnessFromHeight(
    256,
    (u, v) => tileableFbm2D(u, v, 8, 4, 211) * 0.72 + tileableFbm2D(u, v, 24, 2, 223) * 0.28,
    (u, v, h) => {
      const wetPatch = tileableFbm2D(u, v, 4, 3, 241);
      // Damp depressions slightly smoother (0.62) vs rough dry leaf-litter ridges (0.97)
      return wetPatch < 0.42 ? 0.62 + h * 0.16 : 0.82 + h * 0.15;
    },
    6.5,
    32,
    32,
    maxAnisotropy,
    textures,
  );

  // 3. Flowing river procedural ripple bump, tangent-space normal map & roughness map
  const waterCanvas = document.createElement('canvas');
  waterCanvas.width = 512;
  waterCanvas.height = 512;
  const wCtx = waterCanvas.getContext('2d')!;
  const wRand = seededRandom(303);
  wCtx.fillStyle = '#787878';
  wCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 8) {
    wCtx.strokeStyle = y % 16 === 0 ? '#e6e6e6' : '#2d2d2d';
    wCtx.lineWidth = 3;
    wCtx.globalAlpha = 0.34;
    wCtx.beginPath();
    for (let x = 0; x <= 512; x += 12) {
      const wave = Math.sin((x / 512) * Math.PI * 6 + y * 0.16) * 5.5 + Math.cos((x / 512) * Math.PI * 10) * 2;
      if (x === 0) wCtx.moveTo(x, y + wave);
      else wCtx.lineTo(x, y + wave);
    }
    wCtx.stroke();
  }
  for (let i = 0; i < 520; i++) {
    wCtx.fillStyle = '#ffffff';
    wCtx.globalAlpha = 0.12 + wRand() * 0.16;
    wCtx.fillRect(wRand() * 512, wRand() * 512, 3 + wRand() * 22, 1.5 + wRand() * 3);
  }
  const riverNormalBump = track(configureTexture(waterCanvas, 3, 24, false, maxAnisotropy));

  const { normalMap: riverNormal, roughnessMap: riverRoughness } = buildNormalAndRoughnessFromHeight(
    256,
    (u, v) => {
      const ripple =
        Math.sin(u * Math.PI * 8 + v * Math.PI * 6) * 0.16 +
        Math.cos(u * Math.PI * 12 - v * Math.PI * 10) * 0.11;
      return tileableFbm2D(u, v, 8, 4, 313) * 0.72 + 0.15 + ripple * 0.5;
    },
    (u, v, h) => 0.04 + Math.abs(h - 0.5) * 0.16 + tileableFbm2D(u, v, 10, 2, 331) * 0.06,
    7.2,
    3,
    24,
    maxAnisotropy,
    textures,
  );

  // 4. Realistic Waterfall base sheet (deep emerald-aqua water with frothy vertical streaks & soft side fade)
  const wfCanvas = document.createElement('canvas');
  wfCanvas.width = 512;
  wfCanvas.height = 512;
  const wfCtx = wfCanvas.getContext('2d')!;
  const wfRand = seededRandom(404);
  wfCtx.clearRect(0, 0, 512, 512);
  const grad = wfCtx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, 'rgba(8, 72, 92, 0.05)');
  grad.addColorStop(0.1, 'rgba(14, 116, 144, 0.85)');
  grad.addColorStop(0.28, 'rgba(56, 189, 248, 0.96)');
  grad.addColorStop(0.5, 'rgba(186, 230, 253, 0.98)');
  grad.addColorStop(0.72, 'rgba(56, 189, 248, 0.96)');
  grad.addColorStop(0.9, 'rgba(14, 116, 144, 0.85)');
  grad.addColorStop(1, 'rgba(8, 72, 92, 0.05)');
  wfCtx.fillStyle = grad;
  wfCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 480; i++) {
    const x = 18 + wfRand() * 476;
    const y = wfRand() * 512;
    const h = 40 + wfRand() * 220;
    const w = 1.2 + wfRand() * 7.5;
    wfCtx.fillStyle = wfRand() > 0.3 ? '#e0f2fe' : '#ffffff';
    wfCtx.globalAlpha = 0.16 + wfRand() * 0.56;
    wfCtx.fillRect(x, y, w, h);
    if (y + h > 512) wfCtx.fillRect(x, y - 512, w, h);
  }
  wfCtx.globalAlpha = 1;
  const waterfallMap = track(configureTexture(wfCanvas, 1, 1, true, maxAnisotropy));

  // 4b. Secondary lacy whitewater foam overlay (scrolls faster for parallax depth)
  const wfoCanvas = document.createElement('canvas');
  wfoCanvas.width = 512;
  wfoCanvas.height = 512;
  const wfoCtx = wfoCanvas.getContext('2d')!;
  const wfoRand = seededRandom(409);
  wfoCtx.clearRect(0, 0, 512, 512);
  for (let i = 0; i < 520; i++) {
    const x = 10 + wfoRand() * 492;
    const y = wfoRand() * 512;
    const w = 1.5 + wfoRand() * 6.5;
    const h = 22 + wfoRand() * 140;
    const sg = wfoCtx.createLinearGradient(0, y, 0, y + h);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.3, `rgba(240,249,255,${0.25 + wfoRand() * 0.55})`);
    sg.addColorStop(0.75, `rgba(224,242,254,${0.2 + wfoRand() * 0.45})`);
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    wfoCtx.fillStyle = sg;
    wfoCtx.fillRect(x, y, w, h);
    if (y + h > 512) wfoCtx.fillRect(x, y - 512, w, h);
  }
  const waterfallFoamOverlayMap = track(configureTexture(wfoCanvas, 1, 1, true, maxAnisotropy));

  // 4c. Radial churning plunge-pool whitewater foam ring
  const frCanvas = document.createElement('canvas');
  frCanvas.width = 512;
  frCanvas.height = 512;
  const frCtx = frCanvas.getContext('2d')!;
  const frRand = seededRandom(419);
  frCtx.clearRect(0, 0, 512, 512);
  const fRad = frCtx.createRadialGradient(256, 256, 18, 256, 256, 248);
  fRad.addColorStop(0, 'rgba(255,255,255,0.92)');
  fRad.addColorStop(0.28, 'rgba(224,242,254,0.72)');
  fRad.addColorStop(0.55, 'rgba(186,230,253,0.34)');
  fRad.addColorStop(0.82, 'rgba(224,242,254,0.12)');
  fRad.addColorStop(1, 'rgba(255,255,255,0)');
  frCtx.fillStyle = fRad;
  frCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 48; i++) {
    const rad = 28 + frRand() * 200;
    const startA = frRand() * Math.PI * 2;
    const sweep = 0.4 + frRand() * 1.4;
    frCtx.strokeStyle = `rgba(255,255,255,${0.25 + frRand() * 0.45})`;
    frCtx.lineWidth = 2 + frRand() * 5;
    frCtx.beginPath();
    frCtx.arc(256, 256, rad, startA, startA + sweep);
    frCtx.stroke();
  }
  const foamRingMap = track(configureTexture(frCanvas, 1, 1, true, maxAnisotropy));

  // 4d. Soft radial mist puff sprite
  const mpCanvas = document.createElement('canvas');
  mpCanvas.width = 128;
  mpCanvas.height = 128;
  const mpCtx = mpCanvas.getContext('2d')!;
  const mpGrad = mpCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  mpGrad.addColorStop(0, 'rgba(240,249,255,0.82)');
  mpGrad.addColorStop(0.45, 'rgba(224,242,254,0.36)');
  mpGrad.addColorStop(1, 'rgba(224,242,254,0)');
  mpCtx.fillStyle = mpGrad;
  mpCtx.fillRect(0, 0, 128, 128);
  const mistPuffMap = track(configureTexture(mpCanvas, 1, 1, true, maxAnisotropy));

  // 5. Coconut palm bark (ringed fibers)
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 512;
  pCanvas.height = 512;
  const pCtx = pCanvas.getContext('2d')!;
  const pRand = seededRandom(505);
  pCtx.fillStyle = '#684f3a';
  pCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 12) {
    pCtx.fillStyle = y % 24 === 0 ? '#423022' : '#856950';
    pCtx.globalAlpha = 0.6;
    pCtx.fillRect(0, y, 512, 4 + pRand() * 3);
  }
  for (let i = 0; i < 1400; i++) {
    pCtx.fillStyle = pRand() > 0.2 ? '#2e2015' : '#4a6035';
    pCtx.globalAlpha = 0.22;
    pCtx.fillRect(pRand() * 512, pRand() * 512, 2 + pRand() * 2, 12 + pRand() * 34);
  }
  const palmBarkMap = track(configureTexture(pCanvas, 1, 5, true, maxAnisotropy));

  const pbCanvas = document.createElement('canvas');
  pbCanvas.width = 256;
  pbCanvas.height = 256;
  const pbCtx = pbCanvas.getContext('2d')!;
  pbCtx.fillStyle = '#808080';
  pbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 10) {
    pbCtx.fillStyle = y % 20 === 0 ? '#181818' : '#e0e0e0';
    pbCtx.fillRect(0, y, 256, 4);
  }
  const palmBarkBump = track(configureTexture(pbCanvas, 1, 5, false, maxAnisotropy));

  const { normalMap: palmBarkNormal, roughnessMap: palmBarkRoughness } = buildNormalAndRoughnessFromHeight(
    256,
    (u, v) => {
      const rings = Math.sin(v * Math.PI * 32) * 0.32;
      return tileableFbm2D(u, v, 8, 3, 509) * 0.65 + 0.18 + rings * 0.5;
    },
    (_u, _v, h) => 0.72 + (1 - h) * 0.24,
    5.8,
    1,
    5,
    maxAnisotropy,
    textures,
  );

  // 6. Rainforest tree bark with fissures & moss lichen
  const jbCanvas = document.createElement('canvas');
  jbCanvas.width = 512;
  jbCanvas.height = 512;
  const jbCtx = jbCanvas.getContext('2d')!;
  const jbRand = seededRandom(606);
  jbCtx.fillStyle = '#472f1f';
  jbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 950; i++) {
    jbCtx.fillStyle = jbRand() > 0.26 ? '#26170e' : '#63432b';
    jbCtx.globalAlpha = 0.48;
    jbCtx.fillRect(jbRand() * 512, 0, 1.5 + jbRand() * 7, 512);
  }
  for (let i = 0; i < 220; i++) {
    jbCtx.fillStyle = jbRand() > 0.4 ? '#2f5927' : '#4a6b35';
    jbCtx.globalAlpha = 0.28;
    jbCtx.beginPath();
    jbCtx.arc(jbRand() * 512, jbRand() * 512, 5 + jbRand() * 18, 0, Math.PI * 2);
    jbCtx.fill();
  }
  const jungleBarkMap = track(configureTexture(jbCanvas, 2, 2, true, maxAnisotropy));

  const jbbCanvas = document.createElement('canvas');
  jbbCanvas.width = 256;
  jbbCanvas.height = 256;
  const jbbCtx = jbbCanvas.getContext('2d')!;
  const jbbRand = seededRandom(607);
  jbbCtx.fillStyle = '#808080';
  jbbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 620; i++) {
    const v = Math.floor(20 + jbbRand() * 215);
    jbbCtx.fillStyle = `rgb(${v},${v},${v})`;
    jbbCtx.globalAlpha = 0.4;
    jbbCtx.fillRect(jbbRand() * 256, 0, 1 + jbbRand() * 4, 256);
  }
  const jungleBarkBump = track(configureTexture(jbbCanvas, 2, 2, false, maxAnisotropy));

  const { normalMap: jungleBarkNormal, roughnessMap: jungleBarkRoughness } = buildNormalAndRoughnessFromHeight(
    256,
    (u, v) => tileableFbm2D(u * 2.5, v * 0.6, 10, 4, 613) * 0.78 + tileableFbm2D(u, v, 24, 2, 619) * 0.22,
    (u, v, h) => {
      const moss = tileableFbm2D(u, v, 5, 2, 629);
      return moss > 0.62 ? 0.96 : 0.76 + (1 - h) * 0.2;
    },
    7.4,
    2,
    2,
    maxAnisotropy,
    textures,
  );

  // 7. Granite cliff rock with wet mineral streaks & moss (procedural fBm base)
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 512;
  const rCtx = rCanvas.getContext('2d')!;
  const rRand = seededRandom(707);
  const rImg = rCtx.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const f = tileableFbm2D(x / 512, y / 512, 6, 4, 709);
      const grain = tileableFbm2D(x / 512, y / 512, 22, 2, 719);
      const idx = (y * 512 + x) * 4;
      const base = 54 + f * 72 + (grain - 0.5) * 32;
      rImg.data[idx] = Math.max(0, Math.min(255, Math.round(base * 0.94)));
      rImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(base * 1.01)));
      rImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(base * 0.96)));
      rImg.data[idx + 3] = 255;
    }
  }
  rCtx.putImageData(rImg, 0, 0);
  for (let i = 0; i < 420; i++) {
    rCtx.fillStyle = rRand() > 0.5 ? '#2f4d28' : '#7a7e78';
    rCtx.globalAlpha = 0.22 + rRand() * 0.22;
    rCtx.fillRect(rRand() * 512, rRand() * 512, 8 + rRand() * 30, 5 + rRand() * 18);
  }
  for (let i = 0; i < 120; i++) {
    rCtx.fillStyle = '#1b201c';
    rCtx.globalAlpha = 0.25;
    rCtx.fillRect(rRand() * 512, rRand() * 256, 2 + rRand() * 8, 60 + rRand() * 220);
  }
  const rockMap = track(configureTexture(rCanvas, 3, 2, true, maxAnisotropy));

  const rbCanvas = document.createElement('canvas');
  rbCanvas.width = 256;
  rbCanvas.height = 256;
  const rbCtx = rbCanvas.getContext('2d')!;
  const rbRand = seededRandom(708);
  rbCtx.fillStyle = '#808080';
  rbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 800; i++) {
    const v = Math.floor(20 + rbRand() * 215);
    rbCtx.fillStyle = `rgb(${v},${v},${v})`;
    rbCtx.globalAlpha = 0.35;
    rbCtx.fillRect(rbRand() * 256, rbRand() * 256, 6 + rbRand() * 18, 5 + rbRand() * 14);
  }
  const rockBump = track(configureTexture(rbCanvas, 3, 2, false, maxAnisotropy));

  const { normalMap: rockNormal, roughnessMap: rockRoughness } = buildNormalAndRoughnessFromHeight(
    256,
    (u, v) => tileableFbm2D(u, v, 6, 4, 727) * 0.72 + tileableFbm2D(u, v, 20, 3, 733) * 0.28,
    (u, v, h) => {
      const streak = tileableFbm2D(u * 2, v * 0.5, 6, 2, 743);
      return streak < 0.4 ? 0.38 + h * 0.16 : 0.72 + (1 - h) * 0.24;
    },
    8.2,
    3,
    2,
    maxAnisotropy,
    textures,
  );

  // 8. Wood planks for canoes & bridge
  const wdCanvas = document.createElement('canvas');
  wdCanvas.width = 512;
  wdCanvas.height = 512;
  const wdCtx = wdCanvas.getContext('2d')!;
  const wdRand = seededRandom(808);
  wdCtx.fillStyle = '#6c3c1c';
  wdCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 64) {
    wdCtx.fillStyle = '#2d1609';
    wdCtx.fillRect(x, 0, 4, 512);
  }
  for (let i = 0; i < 1100; i++) {
    wdCtx.fillStyle = wdRand() > 0.5 ? '#8b522c' : '#4a2610';
    wdCtx.globalAlpha = 0.3;
    wdCtx.fillRect(wdRand() * 512, wdRand() * 512, 1.5 + wdRand() * 3, 24 + wdRand() * 72);
  }
  const woodPlankMap = track(configureTexture(wdCanvas, 1, 2, true, maxAnisotropy));

  const { normalMap: woodPlankNormal, roughnessMap: woodPlankRoughness } = buildNormalAndRoughnessFromHeight(
    256,
    (u, v) => {
      const plankSeam = (u * 8) % 1 < 0.06 ? -0.35 : 0;
      return tileableFbm2D(u * 2, v * 0.4, 12, 3, 811) * 0.7 + 0.25 + plankSeam;
    },
    (u, _v, h) => ((u * 8) % 1 < 0.06 ? 0.92 : 0.46 + (1 - h) * 0.32),
    6.0,
    1,
    2,
    maxAnisotropy,
    textures,
  );

  // 9. Wrinkled Elephant Hide (color + bump + normal)
  const elCanvas = document.createElement('canvas');
  elCanvas.width = 512;
  elCanvas.height = 512;
  const elCtx = elCanvas.getContext('2d')!;
  const elRand = seededRandom(851);
  elCtx.fillStyle = '#5c5f61';
  elCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2000; i++) {
    elCtx.fillStyle = elRand() > 0.5 ? '#484b4d' : '#737678';
    elCtx.globalAlpha = 0.25;
    elCtx.fillRect(elRand() * 512, elRand() * 512, 3 + elRand() * 14, 2 + elRand() * 5);
  }
  elCtx.strokeStyle = '#333638';
  for (let i = 0; i < 180; i++) {
    elCtx.lineWidth = 1 + elRand() * 1.5;
    elCtx.globalAlpha = 0.42;
    const x = elRand() * 512;
    const y = elRand() * 512;
    elCtx.beginPath();
    elCtx.moveTo(x, y);
    elCtx.lineTo(x + 25 + elRand() * 45, y + (elRand() - 0.5) * 18);
    elCtx.stroke();
  }
  const elephantSkinMap = track(configureTexture(elCanvas, 2, 2, true, maxAnisotropy));

  const elbCanvas = document.createElement('canvas');
  elbCanvas.width = 256;
  elbCanvas.height = 256;
  const elbCtx = elbCanvas.getContext('2d')!;
  const elbRand = seededRandom(852);
  elbCtx.fillStyle = '#808080';
  elbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    elbCtx.strokeStyle = i % 2 === 0 ? '#242424' : '#cccccc';
    elbCtx.lineWidth = 1.5;
    elbCtx.globalAlpha = 0.5;
    const x = elbRand() * 256;
    const y = elbRand() * 256;
    elbCtx.beginPath();
    elbCtx.moveTo(x, y);
    elbCtx.lineTo(x + 18 + elbRand() * 32, y + (elbRand() - 0.5) * 12);
    elbCtx.stroke();
  }
  const elephantSkinBump = track(configureTexture(elbCanvas, 2, 2, false, maxAnisotropy));

  const { normalMap: elephantSkinNormal } = buildNormalAndRoughnessFromHeight(
    256,
    (u, v) => tileableFbm2D(u * 0.7, v * 1.8, 12, 4, 853),
    () => 0.85,
    6.8,
    2,
    2,
    maxAnisotropy,
    textures,
  );

  // 10. HD Leopard rosette fur coat
  const lpCanvas = document.createElement('canvas');
  lpCanvas.width = 512;
  lpCanvas.height = 512;
  const lpCtx = lpCanvas.getContext('2d')!;
  const lpRand = seededRandom(901);
  lpCtx.fillStyle = '#d49d3b';
  lpCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2400; i++) {
    lpCtx.strokeStyle = lpRand() > 0.5 ? '#c48d2d' : '#e6b85c';
    lpCtx.globalAlpha = 0.35;
    const x = lpRand() * 512;
    const y = lpRand() * 512;
    lpCtx.beginPath();
    lpCtx.moveTo(x, y);
    lpCtx.lineTo(x + 4, y + 2);
    lpCtx.stroke();
  }
  lpCtx.globalAlpha = 1;
  for (let i = 0; i < 260; i++) {
    const x = lpRand() * 512;
    const y = lpRand() * 512;
    const r = 6 + lpRand() * 9;
    lpCtx.strokeStyle = '#1b130b';
    lpCtx.lineWidth = 3.5;
    lpCtx.beginPath();
    lpCtx.arc(x, y, r, lpRand() * 0.5, Math.PI * 1.65);
    lpCtx.stroke();
    lpCtx.fillStyle = '#99651c';
    lpCtx.beginPath();
    lpCtx.arc(x, y, r * 0.48, 0, Math.PI * 2);
    lpCtx.fill();
  }
  const leopardMap = track(configureTexture(lpCanvas, 1, 1, true, maxAnisotropy));

  // 11. HD Tiger striped fur coat
  const tgCanvas = document.createElement('canvas');
  tgCanvas.width = 512;
  tgCanvas.height = 512;
  const tgCtx = tgCanvas.getContext('2d')!;
  const tgRand = seededRandom(902);
  const tGrad = tgCtx.createLinearGradient(0, 0, 512, 0);
  tGrad.addColorStop(0, '#cf5d17');
  tGrad.addColorStop(0.5, '#e87e22');
  tGrad.addColorStop(1, '#c85a16');
  tgCtx.fillStyle = tGrad;
  tgCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    tgCtx.fillStyle = tgRand() > 0.5 ? '#f59e42' : '#9c430e';
    tgCtx.globalAlpha = 0.22;
    tgCtx.fillRect(tgRand() * 512, tgRand() * 512, 6, 2);
  }
  tgCtx.globalAlpha = 0.92;
  for (let i = 0; i < 34; i++) {
    const y = (i / 34) * 512;
    tgCtx.fillStyle = '#18110c';
    tgCtx.beginPath();
    tgCtx.moveTo(0, y);
    tgCtx.quadraticCurveTo(180 + tgRand() * 90, y + 12, 512, y + 3);
    tgCtx.lineTo(512, y + 10);
    tgCtx.quadraticCurveTo(220 + tgRand() * 80, y + 20, 0, y + 8);
    tgCtx.closePath();
    tgCtx.fill();
  }
  const tigerMap = track(configureTexture(tgCanvas, 1, 1, true, maxAnisotropy));

  // 12. HD Lion tawny fur
  const liCanvas = document.createElement('canvas');
  liCanvas.width = 256;
  liCanvas.height = 256;
  const liCtx = liCanvas.getContext('2d')!;
  const liRand = seededRandom(904);
  liCtx.fillStyle = '#c49245';
  liCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2200; i++) {
    liCtx.strokeStyle = liRand() > 0.5 ? '#d9ab5d' : '#9c6e2c';
    liCtx.globalAlpha = 0.35;
    const x = liRand() * 256;
    const y = liRand() * 256;
    liCtx.beginPath();
    liCtx.moveTo(x, y);
    liCtx.lineTo(x + 5, y + 1);
    liCtx.stroke();
  }
  const lionMap = track(configureTexture(liCanvas, 1, 1, true, maxAnisotropy));

  // 13. HD Black Panther glossy coat with subtle ghost rosettes
  const paCanvas = document.createElement('canvas');
  paCanvas.width = 256;
  paCanvas.height = 256;
  const paCtx = paCanvas.getContext('2d')!;
  const paRand = seededRandom(905);
  paCtx.fillStyle = '#12161c';
  paCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 140; i++) {
    paCtx.strokeStyle = '#07090d';
    paCtx.lineWidth = 2.5;
    paCtx.globalAlpha = 0.65;
    paCtx.beginPath();
    paCtx.arc(paRand() * 256, paRand() * 256, 4 + paRand() * 5, 0, Math.PI * 1.6);
    paCtx.stroke();
  }
  for (let i = 0; i < 1500; i++) {
    paCtx.fillStyle = paRand() > 0.5 ? '#1f252e' : '#090c10';
    paCtx.globalAlpha = 0.28;
    paCtx.fillRect(paRand() * 256, paRand() * 256, 4, 1.5);
  }
  const pantherMap = track(configureTexture(paCanvas, 1, 1, true, maxAnisotropy));

  // 14. HD Giraffe coat
  const gfCanvas = document.createElement('canvas');
  gfCanvas.width = 512;
  gfCanvas.height = 512;
  const gfCtx = gfCanvas.getContext('2d')!;
  const gfRand = seededRandom(903);
  gfCtx.fillStyle = '#f0d48b';
  gfCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) {
    const x = gfRand() * 512;
    const y = gfRand() * 512;
    const s = 14 + gfRand() * 22;
    gfCtx.fillStyle = '#874c20';
    gfCtx.beginPath();
    gfCtx.moveTo(x, y - s * 0.6);
    gfCtx.lineTo(x + s * 0.7, y - s * 0.2);
    gfCtx.lineTo(x + s * 0.5, y + s * 0.6);
    gfCtx.lineTo(x - s * 0.6, y + s * 0.4);
    gfCtx.lineTo(x - s * 0.7, y - s * 0.3);
    gfCtx.closePath();
    gfCtx.fill();
  }
  const giraffeMap = track(configureTexture(gfCanvas, 1, 1, true, maxAnisotropy));

  // 15. HD Snake overlapping diamond scales
  const snCanvas = document.createElement('canvas');
  snCanvas.width = 256;
  snCanvas.height = 256;
  const snCtx = snCanvas.getContext('2d')!;
  snCtx.fillStyle = '#1b5e34';
  snCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 256; x += 24) {
      const ox = (y / 16) % 2 === 0 ? 0 : 12;
      snCtx.fillStyle = (x + y) % 32 === 0 ? '#113a1f' : '#3a8c4e';
      snCtx.beginPath();
      snCtx.moveTo(x + ox, y + 8);
      snCtx.lineTo(x + ox + 12, y);
      snCtx.lineTo(x + ox + 24, y + 8);
      snCtx.lineTo(x + ox + 12, y + 16);
      snCtx.closePath();
      snCtx.fill();
      snCtx.strokeStyle = '#0c2715';
      snCtx.lineWidth = 1;
      snCtx.stroke();
    }
  }
  const snakeMap = track(configureTexture(snCanvas, 2, 1, true, maxAnisotropy));

  // 16. Photorealistic 512x512 human face texture (warm skin shading, eyelids, realistic irises, lips, subtle nose/jaw contour)
  const hfCanvas = document.createElement('canvas');
  hfCanvas.width = 512;
  hfCanvas.height = 512;
  const hfCtx = hfCanvas.getContext('2d')!;
  hfCtx.fillStyle = '#c2834f';
  hfCtx.fillRect(0, 0, 512, 512);
  // Subtle forehead, bridge & cheekbone ambient warmth
  const cheekGradL = hfCtx.createRadialGradient(168, 296, 10, 168, 296, 70);
  cheekGradL.addColorStop(0, 'rgba(176, 86, 62, 0.34)');
  cheekGradL.addColorStop(1, 'rgba(176, 86, 62, 0)');
  hfCtx.fillStyle = cheekGradL;
  hfCtx.fillRect(80, 220, 180, 180);
  const cheekGradR = hfCtx.createRadialGradient(344, 296, 10, 344, 296, 70);
  cheekGradR.addColorStop(0, 'rgba(176, 86, 62, 0.34)');
  cheekGradR.addColorStop(1, 'rgba(176, 86, 62, 0)');
  hfCtx.fillStyle = cheekGradR;
  hfCtx.fillRect(260, 220, 180, 180);
  // Eye socket soft ambient occlusion
  [190, 322].forEach((ex) => {
    const sock = hfCtx.createRadialGradient(ex, 248, 8, ex, 248, 42);
    sock.addColorStop(0, 'rgba(92, 46, 26, 0.32)');
    sock.addColorStop(1, 'rgba(92, 46, 26, 0)');
    hfCtx.fillStyle = sock;
    hfCtx.fillRect(ex - 48, 200, 96, 96);
  });
  // Eyebrows (layered individual hairs look)
  hfCtx.strokeStyle = '#1b120e';
  hfCtx.lineWidth = 10;
  hfCtx.lineCap = 'round';
  hfCtx.beginPath();
  hfCtx.moveTo(148, 212);
  hfCtx.quadraticCurveTo(190, 198, 228, 214);
  hfCtx.moveTo(284, 214);
  hfCtx.quadraticCurveTo(322, 198, 364, 212);
  hfCtx.stroke();
  // Soft realistic cheekbone & under-eye ambient shading
  const cheekAoL = hfCtx.createRadialGradient(168, 294, 8, 168, 294, 62);
  cheekAoL.addColorStop(0, 'rgba(130, 62, 42, 0.22)');
  cheekAoL.addColorStop(1, 'rgba(130, 62, 42, 0)');
  hfCtx.fillStyle = cheekAoL;
  hfCtx.fillRect(100, 232, 140, 130);
  const cheekAoR = hfCtx.createRadialGradient(344, 294, 8, 344, 294, 62);
  cheekAoR.addColorStop(0, 'rgba(130, 62, 42, 0.22)');
  cheekAoR.addColorStop(1, 'rgba(130, 62, 42, 0)');
  hfCtx.fillStyle = cheekAoR;
  hfCtx.fillRect(272, 232, 140, 130);
  // Subtle nose bridge highlight & nostril shadows
  const nbGrad = hfCtx.createLinearGradient(242, 235, 270, 235);
  nbGrad.addColorStop(0, 'rgba(72, 36, 18, 0.16)');
  nbGrad.addColorStop(0.5, 'rgba(255, 228, 204, 0.22)');
  nbGrad.addColorStop(1, 'rgba(72, 36, 18, 0.16)');
  hfCtx.fillStyle = nbGrad;
  hfCtx.fillRect(242, 235, 28, 86);
  hfCtx.fillStyle = 'rgba(54, 24, 14, 0.45)';
  hfCtx.beginPath();
  hfCtx.ellipse(244, 318, 7, 4, 0.25, 0, Math.PI * 2);
  hfCtx.ellipse(268, 318, 7, 4, -0.25, 0, Math.PI * 2);
  hfCtx.fill();
  // Eyes with upper eyelid crease, sclera shading, hazel/dark-brown iris, pupil & bright catchlight
  [190, 322].forEach((ex) => {
    hfCtx.strokeStyle = 'rgba(54, 28, 16, 0.38)';
    hfCtx.lineWidth = 3.5;
    hfCtx.beginPath();
    hfCtx.ellipse(ex, 244, 30, 16, 0, Math.PI * 1.12, Math.PI * 1.88);
    hfCtx.stroke();
    hfCtx.fillStyle = '#e7edf2';
    hfCtx.beginPath();
    hfCtx.ellipse(ex, 248, 25, 11.5, 0, 0, Math.PI * 2);
    hfCtx.fill();
    hfCtx.fillStyle = '#3b2416';
    hfCtx.beginPath();
    hfCtx.arc(ex, 248, 11.4, 0, Math.PI * 2);
    hfCtx.fill();
    hfCtx.fillStyle = '#09090b';
    hfCtx.beginPath();
    hfCtx.arc(ex, 248, 5.8, 0, Math.PI * 2);
    hfCtx.fill();
    hfCtx.fillStyle = '#ffffff';
    hfCtx.beginPath();
    hfCtx.arc(ex - 3.6, 244.5, 2.7, 0, Math.PI * 2);
    hfCtx.fill();
    hfCtx.strokeStyle = '#150e0a';
    hfCtx.lineWidth = 4.2;
    hfCtx.beginPath();
    hfCtx.ellipse(ex, 248, 26, 12, 0, Math.PI * 1.06, Math.PI * 1.94);
    hfCtx.stroke();
  });
  // Philtrum & upper/lower lips
  hfCtx.strokeStyle = 'rgba(92, 48, 30, 0.25)';
  hfCtx.lineWidth = 4;
  hfCtx.beginPath();
  hfCtx.moveTo(256, 326);
  hfCtx.lineTo(256, 348);
  hfCtx.stroke();
  hfCtx.fillStyle = '#8b4636';
  hfCtx.beginPath();
  hfCtx.moveTo(218, 358);
  hfCtx.quadraticCurveTo(256, 348, 294, 358);
  hfCtx.quadraticCurveTo(256, 376, 218, 358);
  hfCtx.fill();
  hfCtx.strokeStyle = '#5c2b1e';
  hfCtx.lineWidth = 2.8;
  hfCtx.beginPath();
  hfCtx.moveTo(220, 358);
  hfCtx.quadraticCurveTo(256, 362, 292, 358);
  hfCtx.stroke();
  // Natural light stubble shadow along chin & jawline
  const beardGrad = hfCtx.createRadialGradient(256, 405, 16, 256, 398, 92);
  beardGrad.addColorStop(0, 'rgba(30, 22, 18, 0.16)');
  beardGrad.addColorStop(1, 'rgba(30, 22, 18, 0)');
  hfCtx.fillStyle = beardGrad;
  hfCtx.fillRect(150, 340, 212, 128);

  const humanFaceMap = new THREE.CanvasTexture(hfCanvas);
  humanFaceMap.colorSpace = THREE.SRGBColorSpace;
  humanFaceMap.anisotropy = maxAnisotropy;
  textures.push(humanFaceMap);

  // 16b. High-res 512x512 Custom Hero Character Face Map from user photo (crisp portrait & skin blend)
  const heroCanvas = document.createElement('canvas');
  heroCanvas.width = 512;
  heroCanvas.height = 512;
  const heroCtx = heroCanvas.getContext('2d')!;
  heroCtx.fillStyle = '#b87c54';
  heroCtx.fillRect(0, 0, 512, 512);
  heroCtx.strokeStyle = '#151210';
  heroCtx.lineWidth = 12;
  heroCtx.lineCap = 'round';
  heroCtx.beginPath();
  heroCtx.moveTo(148, 214);
  heroCtx.quadraticCurveTo(190, 200, 228, 214);
  heroCtx.moveTo(284, 214);
  heroCtx.quadraticCurveTo(322, 200, 364, 214);
  heroCtx.stroke();
  [190, 322].forEach((ex) => {
    heroCtx.fillStyle = '#f8fafc';
    heroCtx.beginPath();
    heroCtx.ellipse(ex, 248, 25, 13, 0, 0, Math.PI * 2);
    heroCtx.fill();
    heroCtx.fillStyle = '#241710';
    heroCtx.beginPath();
    heroCtx.arc(ex, 248, 12, 0, Math.PI * 2);
    heroCtx.fill();
    heroCtx.fillStyle = '#09090b';
    heroCtx.beginPath();
    heroCtx.arc(ex, 248, 6, 0, Math.PI * 2);
    heroCtx.fill();
    heroCtx.fillStyle = '#ffffff';
    heroCtx.beginPath();
    heroCtx.arc(ex - 3.5, 244, 2.8, 0, Math.PI * 2);
    heroCtx.fill();
  });
  heroCtx.strokeStyle = 'rgba(22, 18, 16, 0.72)';
  heroCtx.lineWidth = 7;
  heroCtx.beginPath();
  heroCtx.moveTo(208, 336);
  heroCtx.quadraticCurveTo(256, 320, 304, 336);
  heroCtx.stroke();
  heroCtx.strokeStyle = '#8b4e38';
  heroCtx.lineWidth = 9;
  heroCtx.beginPath();
  heroCtx.moveTo(220, 358);
  heroCtx.quadraticCurveTo(256, 370, 292, 358);
  heroCtx.stroke();
  heroCtx.fillStyle = 'rgba(22, 18, 16, 0.55)';
  heroCtx.beginPath();
  heroCtx.ellipse(256, 412, 32, 18, 0, 0, Math.PI * 2);
  heroCtx.fill();

  const heroFaceMap = new THREE.CanvasTexture(heroCanvas);
  heroFaceMap.colorSpace = THREE.SRGBColorSpace;
  heroFaceMap.anisotropy = maxAnisotropy;
  textures.push(heroFaceMap);

  const photoImg = new Image();
  photoImg.onload = () => {
    const tmp = document.createElement('canvas');
    tmp.width = 512;
    tmp.height = 512;
    const tctx = tmp.getContext('2d')!;
    tctx.save();
    tctx.translate(256, 260);
    // Use the clean, straight front-facing portrait panel (top row, 4th panel) without rotation tilt
    const sx = photoImg.width * 0.515;
    const sy = photoImg.height * 0.085;
    const sw = photoImg.width * 0.165;
    const sh = photoImg.height * 0.345;
    tctx.drawImage(photoImg, sx, sy, sw, sh, -214, -228, 428, 456);
    tctx.restore();

    tctx.globalCompositeOperation = 'destination-in';
    const mask = tctx.createRadialGradient(256, 260, 88, 256, 260, 212);
    mask.addColorStop(0, 'rgba(255,255,255,1)');
    mask.addColorStop(0.7, 'rgba(255,255,255,0.92)');
    mask.addColorStop(1, 'rgba(255,255,255,0)');
    tctx.fillStyle = mask;
    tctx.fillRect(0, 0, 512, 512);

    heroCtx.fillStyle = '#b47850';
    heroCtx.fillRect(0, 0, 512, 512);
    heroCtx.drawImage(tmp, 0, 0);
    heroFaceMap.needsUpdate = true;
  };
  photoImg.src = '/assets/aistudio/file_0000000045e482088a27855bcf12d161_5d1a79d4.png';

  // 17. Soft volumetric cloud puff texture
  const clCanvas = document.createElement('canvas');
  clCanvas.width = 256;
  clCanvas.height = 128;
  const clCtx = clCanvas.getContext('2d')!;
  const clGrad = clCtx.createRadialGradient(128, 64, 12, 128, 64, 110);
  clGrad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  clGrad.addColorStop(0.5, 'rgba(226, 238, 240, 0.25)');
  clGrad.addColorStop(1, 'rgba(226, 238, 240, 0)');
  clCtx.fillStyle = clGrad;
  clCtx.fillRect(0, 0, 256, 128);
  const cloudPuffMap = new THREE.CanvasTexture(clCanvas);
  cloudPuffMap.colorSpace = THREE.SRGBColorSpace;
  textures.push(cloudPuffMap);

  // 18. Soft radial contact shadow decal
  const csCanvas = document.createElement('canvas');
  csCanvas.width = 128;
  csCanvas.height = 128;
  const csCtx = csCanvas.getContext('2d')!;
  const csGrad = csCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  csGrad.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
  csGrad.addColorStop(0.52, 'rgba(0, 0, 0, 0.24)');
  csGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadowTex = new THREE.CanvasTexture(csCanvas);
  contactShadowTex.colorSpace = THREE.SRGBColorSpace;
  textures.push(contactShadowTex);

  // 19. Realistic Botanical Leaf Cluster Alpha Texture (broadleaf twigs, midribs, lateral veins)
  const lcCanvas = document.createElement('canvas');
  lcCanvas.width = 512;
  lcCanvas.height = 512;
  const lcCtx = lcCanvas.getContext('2d')!;
  const lcRand = seededRandom(818);
  lcCtx.clearRect(0, 0, 512, 512);

  const drawBotanicalLeaf = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    len: number,
    wid: number,
    angle: number,
    hueShift: number,
    light: number,
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Stem
    ctx.strokeStyle = '#3b2e1e';
    ctx.lineWidth = Math.max(1.5, len * 0.04);
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(0, -len * 0.14);
    ctx.stroke();

    // Leaf blade gradient
    const g = ctx.createLinearGradient(-wid, 0, wid, -len);
    g.addColorStop(0, `hsl(${108 + hueShift}, 56%, ${Math.max(16, light - 8)}%)`);
    g.addColorStop(0.55, `hsl(${114 + hueShift}, 60%, ${light}%)`);
    g.addColorStop(1, `hsl(${96 + hueShift}, 64%, ${Math.min(54, light + 12)}%)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-wid * 1.15, -len * 0.28, -wid * 0.9, -len * 0.78, 0, -len);
    ctx.bezierCurveTo(wid * 0.9, -len * 0.78, wid * 1.15, -len * 0.28, 0, 0);
    ctx.closePath();
    ctx.fill();

    // Crisp leaf edge + central midrib
    ctx.strokeStyle = `hsla(${115 + hueShift}, 55%, ${Math.max(10, light - 14)}%, 0.7)`;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.strokeStyle = `hsla(${90 + hueShift}, 55%, ${Math.min(62, light + 18)}%, 0.65)`;
    ctx.lineWidth = Math.max(1, len * 0.024);
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.lineTo(0, -len * 0.92);
    ctx.stroke();

    // Lateral veins
    ctx.lineWidth = Math.max(0.7, len * 0.012);
    for (let v = 1; v <= 5; v++) {
      const vy = -len * (0.16 + v * 0.14);
      const vw = wid * (1 - v * 0.13) * 0.65;
      ctx.beginPath();
      ctx.moveTo(0, vy);
      ctx.quadraticCurveTo(-vw * 0.5, vy - len * 0.05, -vw, vy - len * 0.09);
      ctx.moveTo(0, vy);
      ctx.quadraticCurveTo(vw * 0.5, vy - len * 0.05, vw, vy - len * 0.09);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Woody twigs radiating from center
  for (let b = 0; b < 7; b++) {
    const ang = (b / 7) * Math.PI * 2 + (lcRand() - 0.5) * 0.3;
    lcCtx.strokeStyle = '#3f2d1c';
    lcCtx.lineWidth = 5;
    lcCtx.beginPath();
    lcCtx.moveTo(256, 286);
    lcCtx.quadraticCurveTo(
      256 + Math.cos(ang) * 75,
      256 + Math.sin(ang) * 75,
      256 + Math.cos(ang) * 165,
      256 + Math.sin(ang) * 165,
    );
    lcCtx.stroke();
  }
  // Dense layered realistic tropical leaves
  for (let i = 0; i < 62; i++) {
    const r = 24 + lcRand() * 145;
    const theta = lcRand() * Math.PI * 2;
    const lx = 256 + Math.cos(theta) * r;
    const ly = 256 + Math.sin(theta) * r;
    const len = 58 + lcRand() * 58;
    const wid = len * (0.28 + lcRand() * 0.12);
    const angle = theta + Math.PI / 2 + (lcRand() - 0.5) * 0.85;
    drawBotanicalLeaf(lcCtx, lx, ly, len, wid, angle, (lcRand() - 0.5) * 16, 26 + lcRand() * 15);
  }
  const leafClusterMap = new THREE.CanvasTexture(lcCanvas);
  leafClusterMap.colorSpace = THREE.SRGBColorSpace;
  leafClusterMap.anisotropy = maxAnisotropy;
  textures.push(leafClusterMap);

  // 20. Feathered Coconut Palm Frond Alpha Texture (pinnate leaflets along central rachis)
  const pfCanvas = document.createElement('canvas');
  pfCanvas.width = 512;
  pfCanvas.height = 256;
  const pfCtx = pfCanvas.getContext('2d')!;
  const pfRand = seededRandom(828);
  pfCtx.clearRect(0, 0, 512, 256);

  // Central arching rachis spine
  const rachisGrad = pfCtx.createLinearGradient(0, 128, 512, 128);
  rachisGrad.addColorStop(0, '#5a6e22');
  rachisGrad.addColorStop(1, '#79992b');
  pfCtx.fillStyle = rachisGrad;
  pfCtx.beginPath();
  pfCtx.moveTo(0, 122);
  pfCtx.lineTo(506, 127);
  pfCtx.lineTo(506, 129);
  pfCtx.lineTo(0, 134);
  pfCtx.closePath();
  pfCtx.fill();

  // Individual long pointed pinnate palm leaflets along top & bottom
  for (let x = 22; x < 495; x += 9.5) {
    const t = x / 512;
    const leafletLen = Math.sin(Math.min(1, t * 0.96 + 0.12) * Math.PI * 0.86) * 116;
    if (leafletLen < 12) continue;
    [-1, 1].forEach((side) => {
      const tilt = 16 + t * 24 + (pfRand() - 0.5) * 6;
      const tipX = x + tilt;
      const tipY = 128 + side * leafletLen;
      const lg = pfCtx.createLinearGradient(x, 128, tipX, tipY);
      lg.addColorStop(0, '#1e5b24');
      lg.addColorStop(0.6, '#2d7c30');
      lg.addColorStop(1, '#589c3b');
      pfCtx.fillStyle = lg;
      pfCtx.beginPath();
      pfCtx.moveTo(x - 3.5, 128);
      pfCtx.quadraticCurveTo(x + tilt * 0.45 - 4, 128 + side * leafletLen * 0.52, tipX, tipY);
      pfCtx.quadraticCurveTo(x + tilt * 0.45 + 3.5, 128 + side * leafletLen * 0.48, x + 3.5, 128);
      pfCtx.closePath();
      pfCtx.fill();
    });
  }
  const palmFrondMap = new THREE.CanvasTexture(pfCanvas);
  palmFrondMap.colorSpace = THREE.SRGBColorSpace;
  palmFrondMap.anisotropy = maxAnisotropy;
  textures.push(palmFrondMap);

  // 21. Single Detailed Falling Leaf Texture
  const slCanvas = document.createElement('canvas');
  slCanvas.width = 128;
  slCanvas.height = 128;
  const slCtx = slCanvas.getContext('2d')!;
  slCtx.clearRect(0, 0, 128, 128);
  drawBotanicalLeaf(slCtx, 64, 114, 98, 34, 0, 0, 44);
  const singleLeafMap = new THREE.CanvasTexture(slCanvas);
  singleLeafMap.colorSpace = THREE.SRGBColorSpace;
  textures.push(singleLeafMap);

  // 22. City Asphalt Road (procedural fBm tarmac + dashed lane stripe + normal/roughness)
  const asCanvas = document.createElement('canvas');
  asCanvas.width = 512;
  asCanvas.height = 512;
  const asCtx = asCanvas.getContext('2d')!;
  const asImg = asCtx.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const f = tileableFbm2D(x / 512, y / 512, 14, 3, 911);
      const g = tileableFbm2D(x / 512, y / 512, 40, 2, 919);
      const v = Math.round(34 + f * 24 + (g - 0.5) * 18);
      const idx = (y * 512 + x) * 4;
      asImg.data[idx] = v;
      asImg.data[idx + 1] = v + 1;
      asImg.data[idx + 2] = v + 4;
      asImg.data[idx + 3] = 255;
    }
  }
  asCtx.putImageData(asImg, 0, 0);
  // Edge lines
  asCtx.fillStyle = '#e2e8f0';
  asCtx.fillRect(14, 0, 8, 512);
  asCtx.fillRect(490, 0, 8, 512);
  // Center dashed yellow stripe
  asCtx.fillStyle = '#facc15';
  for (let y = 16; y < 512; y += 96) {
    asCtx.fillRect(251, y, 10, 52);
  }
  const asphaltRoadMap = track(configureTexture(asCanvas, 1, 14, true, maxAnisotropy));

  const { normalMap: asphaltNormal, roughnessMap: asphaltRoughness } = buildNormalAndRoughnessFromHeight(
    256,
    (u, v) => tileableFbm2D(u, v, 24, 3, 929),
    (_u, _v, h) => 0.72 + (1 - h) * 0.22,
    4.2,
    1,
    14,
    maxAnisotropy,
    textures,
  );

  // 23. Photorealistic Kerala Apartment Flat Facade (plaster grain, recessed reflective glass, curtains, sills)
  const ffCanvas = document.createElement('canvas');
  ffCanvas.width = 512;
  ffCanvas.height = 512;
  const ffCtx = ffCanvas.getContext('2d')!;
  const ffRand = seededRandom(941);
  // Subtle stucco plaster base with faint organic noise
  ffCtx.fillStyle = '#e4dfd4';
  ffCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 420; i++) {
    const nx = ffRand() * 512;
    const ny = ffRand() * 512;
    const nw = 6 + ffRand() * 24;
    const nh = 4 + ffRand() * 14;
    ffCtx.fillStyle = ffRand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(92,84,72,0.06)';
    ffCtx.fillRect(nx, ny, nw, nh);
  }
  for (let row = 0; row < 4; row++) {
    const ry = row * 128;
    // Floor slab band + subtle rain shadow underneath
    ffCtx.fillStyle = '#c8c2b6';
    ffCtx.fillRect(0, ry, 512, 9);
    ffCtx.fillStyle = 'rgba(40,44,52,0.12)';
    ffCtx.fillRect(0, ry + 9, 512, 6);
    for (let col = 0; col < 4; col++) {
      const wx = 22 + col * 124;
      const wy = 24 + ry;
      // Subtle weather streak below sill
      ffCtx.fillStyle = 'rgba(60, 62, 68, 0.08)';
      ffCtx.fillRect(wx + 2, wy + 76, 76, 20);
      // Outer recessed masonry reveal & aluminum frame
      ffCtx.fillStyle = '#334155';
      ffCtx.fillRect(wx - 4, wy - 4, 86, 78);
      ffCtx.fillStyle = '#94a3b8';
      ffCtx.fillRect(wx - 1, wy - 1, 80, 72);
      // Reflective sky-tinted interior glass gradient (only occasional warm dusk light)
      const isWarmLit = ffRand() > 0.82;
      const g = ffCtx.createLinearGradient(wx, wy, wx + 78, wy + 70);
      if (isWarmLit) {
        g.addColorStop(0, '#c29b61');
        g.addColorStop(0.55, '#8c693e');
        g.addColorStop(1, '#4b3824');
      } else {
        g.addColorStop(0, '#506478');
        g.addColorStop(0.45, '#2b3948');
        g.addColorStop(1, '#1a2430');
      }
      ffCtx.fillStyle = g;
      ffCtx.fillRect(wx, wy, 78, 70);
      // Subtle draped curtain hints inside edges
      if (ffRand() > 0.3) {
        ffCtx.fillStyle = isWarmLit ? 'rgba(245, 226, 196, 0.34)' : 'rgba(203, 213, 225, 0.22)';
        ffCtx.fillRect(wx + 2, wy + 2, 16, 66);
        ffCtx.fillRect(wx + 60, wy + 2, 16, 66);
      }
      // Diagonal soft glass reflection sheen
      ffCtx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ffCtx.beginPath();
      ffCtx.moveTo(wx + 8, wy);
      ffCtx.lineTo(wx + 32, wy);
      ffCtx.lineTo(wx + 12, wy + 70);
      ffCtx.lineTo(wx, wy + 70);
      ffCtx.closePath();
      ffCtx.fill();
      // Window mullions + sill
      ffCtx.fillStyle = '#475569';
      ffCtx.fillRect(wx + 37, wy, 4, 70);
      ffCtx.fillRect(wx, wy + 34, 78, 3);
      ffCtx.fillStyle = '#64748b';
      ffCtx.fillRect(wx - 7, wy + 72, 92, 6);
      // Subtle vertical ventilation louver / grill line beside selected windows
      if (col % 2 === 1) {
        ffCtx.fillStyle = '#9ca3af';
        for (let lv = 0; lv < 3; lv++) {
          ffCtx.fillRect(wx + 88, wy + 18 + lv * 10, 14, 4);
        }
      }
    }
  }
  const flatFacadeMap = track(configureTexture(ffCanvas, 2, 2, true, maxAnisotropy));

  // 24. Bungalow & Bathroom Ceramic Tile Floor
  const tfCanvas = document.createElement('canvas');
  tfCanvas.width = 256;
  tfCanvas.height = 256;
  const tfCtx = tfCanvas.getContext('2d')!;
  tfCtx.fillStyle = '#ede8dc';
  tfCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      tfCtx.fillStyle = (x / 64 + y / 64) % 2 === 0 ? '#f4efe6' : '#e4ddd0';
      tfCtx.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  const tileFloorMap = track(configureTexture(tfCanvas, 6, 6, true, maxAnisotropy));

  // 25. Realistic Animal Fur Directional Normal Map, Cloth Fabric Weave Normal, Skin Micro-Normal & Blood Splatter Decal
  const { normalMap: furNormal } = buildNormalAndRoughnessFromHeight(
    256,
    (u, v) => tileableFbm2D(u * 1.0, v * 3.5, 22, 3, 953) * 0.75 + tileableFbm2D(u, v * 2.5, 52, 2, 961) * 0.25,
    () => 0.72,
    5.4,
    2,
    2,
    maxAnisotropy,
    textures,
  );

  const { normalMap: fabricNormal } = buildNormalAndRoughnessFromHeight(
    128,
    (u, v) =>
      Math.sin(u * Math.PI * 64) * 0.25 +
      Math.sin(v * Math.PI * 64) * 0.25 +
      tileableFbm2D(u, v, 14, 2, 971) * 0.5,
    () => 0.85,
    3.6,
    4,
    4,
    maxAnisotropy,
    textures,
  );

  const { normalMap: skinNormal } = buildNormalAndRoughnessFromHeight(
    128,
    (u, v) => tileableFbm2D(u, v, 36, 3, 983),
    () => 0.54,
    2.1,
    3,
    3,
    maxAnisotropy,
    textures,
  );

  const blCanvas = document.createElement('canvas');
  blCanvas.width = 128;
  blCanvas.height = 128;
  const blCtx = blCanvas.getContext('2d')!;
  const blRand = seededRandom(991);
  blCtx.clearRect(0, 0, 128, 128);
  const blGrad = blCtx.createRadialGradient(64, 64, 6, 64, 64, 52);
  blGrad.addColorStop(0, 'rgba(138, 12, 18, 0.96)');
  blGrad.addColorStop(0.55, 'rgba(165, 16, 22, 0.82)');
  blGrad.addColorStop(1, 'rgba(110, 8, 12, 0)');
  blCtx.fillStyle = blGrad;
  blCtx.beginPath();
  blCtx.arc(64, 64, 48, 0, Math.PI * 2);
  blCtx.fill();
  for (let i = 0; i < 18; i++) {
    const ang = blRand() * Math.PI * 2;
    const dist = 16 + blRand() * 38;
    const r = 3 + blRand() * 7;
    blCtx.fillStyle = blRand() > 0.4 ? 'rgba(155, 14, 20, 0.92)' : 'rgba(98, 7, 12, 0.85)';
    blCtx.beginPath();
    blCtx.arc(64 + Math.cos(ang) * dist, 64 + Math.sin(ang) * dist, r, 0, Math.PI * 2);
    blCtx.fill();
  }
  const bloodDecalMap = track(new THREE.CanvasTexture(blCanvas));
  bloodDecalMap.colorSpace = THREE.SRGBColorSpace;

  return {
    groundMap,
    groundBump,
    groundNormal,
    groundRoughness,
    riverNormalBump,
    riverNormal,
    riverRoughness,
    waterfallMap,
    waterfallFoamOverlayMap,
    foamRingMap,
    mistPuffMap,
    palmBarkMap,
    palmBarkBump,
    palmBarkNormal,
    palmBarkRoughness,
    palmFrondMap,
    jungleBarkMap,
    jungleBarkBump,
    jungleBarkNormal,
    jungleBarkRoughness,
    leafClusterMap,
    singleLeafMap,
    rockMap,
    rockBump,
    rockNormal,
    rockRoughness,
    woodPlankMap,
    woodPlankNormal,
    woodPlankRoughness,
    elephantSkinMap,
    elephantSkinBump,
    elephantSkinNormal,
    leopardMap,
    tigerMap,
    lionMap,
    pantherMap,
    giraffeMap,
    snakeMap,
    humanFaceMap,
    heroFaceMap,
    cloudPuffMap,
    contactShadowTex,
    asphaltRoadMap,
    asphaltNormal,
    asphaltRoughness,
    flatFacadeMap,
    tileFloorMap,
    furNormal,
    fabricNormal,
    skinNormal,
    bloodDecalMap,
    disposeAll: () => {
      textures.forEach((t) => t.dispose());
    },
  };
}
