import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { ProceduralTexturePack } from './textures.ts';
import {
  createEdibleFruitMesh,
  createErumaadamTreehouse,
  createGrassHut,
  type ErumaadamTreehouse,
  type GrassHut,
} from './models.ts';
import type { FruitKind } from './types.ts';

export const WATER_LEVEL = 0.0;
export const RIVER_HALF_WIDTH = 13.5;
export const WATERFALL_Z = -172;
export const CAMPFIRE_POS = { x: 22, z: 18 };
export const BRIDGE_Z = 4;
export const CRASH_SITE = { x: 36, z: -10 };
export const CRASH_BLAST_RADIUS = 26;
export const TRIBAL_ZONE = { x: -108, z: -12 };

export interface CreekDef {
  id: string;
  side: 1 | -1;
  baseZ: number;
  freq: number;
  amp: number;
  phase: number;
  halfW: number;
}

export const CREEK_DEFS: CreekDef[] = [
  { id: 'creek_east_south', side: 1, baseZ: 48, freq: 0.055, amp: 9.2, phase: 0.2, halfW: 2.2 },
  { id: 'creek_east_north', side: 1, baseZ: -58, freq: 0.048, amp: 10.5, phase: 1.2, halfW: 2.0 },
  { id: 'creek_west_north', side: -1, baseZ: -42, freq: 0.052, amp: 9.8, phase: 0.5, halfW: 2.1 },
  { id: 'creek_west_south', side: -1, baseZ: 68, freq: 0.05, amp: 10.8, phase: 2.1, halfW: 2.3 },
];

export function creekZAt(c: CreekDef, x: number): number {
  return c.baseZ + Math.sin(x * c.freq + c.phase) * c.amp + Math.cos(x * c.freq * 0.48) * 3.2;
}

export function creekInfoAt(x: number, z: number): { dist: number; halfW: number; creek: CreekDef } | null {
  const rx = riverCenterXAt(z);
  for (const c of CREEK_DEFS) {
    if (c.side === 1 && x < rx + RIVER_HALF_WIDTH - 2.0) continue;
    if (c.side === -1 && x > rx - RIVER_HALF_WIDTH + 2.0) continue;
    if (Math.abs(x) > 176) continue;
    const cz = creekZAt(c, x);
    const dist = Math.abs(z - cz);
    if (dist <= c.halfW) {
      return { dist, halfW: c.halfW, creek: c };
    }
  }
  return null;
}

export const ERUMAADAM_SPOTS: { id: string; x: number; z: number }[] = [
  { id: 'th_camp', x: 34, z: 30 },
  { id: 'th_west', x: -46, z: 24 },
  { id: 'th_ne', x: 84, z: -74 },
  { id: 'th_nw', x: -86, z: -98 },
  { id: 'th_se', x: 96, z: 108 },
  { id: 'th_sw', x: -92, z: 126 },
];

export const GRASS_HUT_SPOTS: { id: string; x: number; z: number }[] = [
  { id: 'hut_camp', x: 25, z: 34 },
  { id: 'hut_west', x: -30, z: 12 },
  { id: 'hut_ne', x: 64, z: -32 },
  { id: 'hut_se', x: 68, z: 82 },
  { id: 'hut_sw', x: -62, z: 98 },
  { id: 'hut_tribal', x: -118, z: -22 },
];

export interface CircleCollider {
  x: number;
  z: number;
  r: number;
}

export interface ClimbableTree {
  x: number;
  z: number;
  baseY: number;
  trunkRadius: number;
  topY: number;
  canopyRadius: number;
}

export interface FallingLeafState {
  x: number;
  y: number;
  z: number;
  vy: number;
  swayFreq: number;
  swayAmp: number;
  phase: number;
  rx: number;
  ry: number;
  rz: number;
  scale: number;
  gy: number;
}

export interface EdibleFruitNode {
  id: string;
  kind: FruitKind;
  label: string;
  x: number;
  y: number;
  z: number;
  heal: number;
  stamina: number;
  mesh: THREE.Group;
  eatenUntil: number;
}

export interface WorldRefs {
  riverMesh: THREE.Mesh;
  riverMat: THREE.MeshPhysicalMaterial;
  riverReflector: Reflector;
  waterfallSheets: THREE.Mesh[];
  foamRings: THREE.Mesh[];
  rainbowArc: THREE.Mesh;
  mistParticles: THREE.Points;
  mistVelocities: Float32Array;
  waterfallDrops: THREE.Points;
  wfDropVelocities: Float32Array;
  fireflies: THREE.Points;
  clouds: THREE.Group;
  skyUniforms: {
    topColor: { value: THREE.Color };
    horizonColor: { value: THREE.Color };
    bottomColor: { value: THREE.Color };
  };
  volumetricUniforms: {
    uTime: { value: number };
    uFogColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
  };
  colliders: CircleCollider[];
  climbableTrees: ClimbableTree[];
  treehouses: ErumaadamTreehouse[];
  grassHuts: GrassHut[];
  sunbeams: THREE.Group;
  edibleFruits: EdibleFruitNode[];
  fallingLeavesMesh: THREE.InstancedMesh;
  fallingLeavesData: FallingLeafState[];
  groundHeightAt: (x: number, z: number) => number;
  riverCenterXAt: (z: number) => number;
}

export function riverCenterXAt(z: number): number {
  return Math.sin(z * 0.022) * 5.2 + Math.cos(z * 0.009) * 2.0;
}

export function groundHeightAt(x: number, z: number): number {
  const rx = riverCenterXAt(z);
  const distRiver = Math.abs(x - rx);

  let h =
    Math.sin(x * 0.045) * Math.cos(z * 0.042) * 1.15 +
    Math.sin(x * 0.11 + z * 0.09) * 0.28 +
    0.75;

  if (distRiver < RIVER_HALF_WIDTH + 6) {
    const t = Math.max(0, Math.min(1, (distRiver - (RIVER_HALF_WIDTH - 2.5)) / 8.5));
    const smooth = t * t * (3 - 2 * t);
    const bedDepth = -2.35;
    h = bedDepth * (1 - smooth) + h * smooth;
  }

  for (const c of CREEK_DEFS) {
    const inSide = c.side === 1 ? x > rx + RIVER_HALF_WIDTH - 3.5 : x < rx - RIVER_HALF_WIDTH + 3.5;
    if (!inSide || Math.abs(x) > 178) continue;
    const cz = creekZAt(c, x);
    const d = Math.abs(z - cz);
    if (d < c.halfW + 3.4) {
      const t = Math.max(0, Math.min(1, (d - (c.halfW - 0.5)) / 3.9));
      const smooth = t * t * (3 - 2 * t);
      const creekBed = -0.62;
      h = creekBed * (1 - smooth) + h * smooth;
    }
  }

  if (z < WATERFALL_Z + 12) {
    const cz = Math.max(0, (WATERFALL_Z + 12 - z) / 22);
    h += cz * cz * 34;
  }

  const inExitCorridor = z > 135 && Math.abs(x - 28) < 16;
  const inCityPlateau = z >= 184 && z <= 372 && Math.abs(x) < 166;

  if (inCityPlateau && distRiver >= RIVER_HALF_WIDTH + 6) {
    return 0.85;
  }

  if (inExitCorridor) {
    const t = Math.max(0, Math.min(1, (Math.abs(x - 28) - 8) / 8));
    const smooth = t * t * (3 - 2 * t);
    h = 0.85 * (1 - smooth) + h * smooth;
  }

  const edgeX = Math.abs(x) - 174;
  const edgeZ = z < 0 ? -z - 176 : z - 376;
  const edgeDist = Math.max(edgeX, edgeZ);
  if (edgeDist > 0 && !inExitCorridor) {
    const norm = Math.min(1, edgeDist / 110);
    h += norm * norm * 36 + Math.sin(x * 0.08 + z * 0.07) * 3.5 * norm;
  }

  const distTribal = Math.hypot(x - TRIBAL_ZONE.x, z - TRIBAL_ZONE.z);
  if (distTribal < 22) {
    const t = Math.max(0, Math.min(1, (distTribal - 12) / 10));
    const smooth = t * t * (3 - 2 * t);
    h = 0.85 * (1 - smooth) + h * smooth;
  }

  return h;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createCurvedPalmFrondGeometry(): THREE.BufferGeometry {
  // High-poly UV-mapped feathered coconut frond card bent into a realistic tropical arch
  const geo = new THREE.PlaneGeometry(7.6, 2.5, 16, 4);
  geo.rotateX(-Math.PI / 2);
  geo.translate(3.8, 0, 0);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.max(0, x / 7.6);
    const archY = Math.sin(t * Math.PI * 0.78) * 1.45 - t * t * 2.65;
    // Slight V-fold along frond leaflets for natural 3D volume
    const vFold = -Math.abs(z) * 0.22;
    pos.setY(i, y + archY + vFold);
  }
  geo.computeVertexNormals();
  return geo;
}

function createCrossedLeafClusterGeometry(): THREE.BufferGeometry {
  // Three intersecting angled botanical leaf-twig cards forming a lush 3D foliage cluster
  const buildCard = (rotY: number, tiltX: number): THREE.BufferGeometry => {
    const p = new THREE.PlaneGeometry(5.6, 5.6);
    p.rotateX(tiltX);
    p.rotateY(rotY);
    return p;
  };
  const g1 = buildCard(0, 0.25);
  const g2 = buildCard(Math.PI / 3, -0.22);
  const g3 = buildCard((2 * Math.PI) / 3, 0.18);

  const cards = [g1, g2, g3];
  const merged = new THREE.BufferGeometry();
  const posArr: number[] = [];
  const normArr: number[] = [];
  const uvArr: number[] = [];
  const idxArr: number[] = [];
  let vertexOffset = 0;

  for (const c of cards) {
    const p = c.attributes.position;
    const n = c.attributes.normal;
    const u = c.attributes.uv;
    const ix = c.index!;
    for (let i = 0; i < p.count; i++) {
      posArr.push(p.getX(i), p.getY(i), p.getZ(i));
      normArr.push(n.getX(i), n.getY(i), n.getZ(i));
      uvArr.push(u.getX(i), u.getY(i));
    }
    for (let i = 0; i < ix.count; i++) {
      idxArr.push(ix.getX(i) + vertexOffset);
    }
    vertexOffset += p.count;
    c.dispose();
  }
  merged.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  merged.setIndex(idxArr);
  return merged;
}

function createCurvedVineGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 4.0, 0),
    new THREE.Vector3(0.38, 1.8, 0.15),
    new THREE.Vector3(-0.22, -0.8, -0.18),
    new THREE.Vector3(0.24, -3.5, 0.12),
    new THREE.Vector3(0, -5.2, 0),
  ]);
  return new THREE.TubeGeometry(curve, 14, 0.055, 6, false);
}

export function buildJungleWorld(
  scene: THREE.Scene,
  textures: ProceduralTexturePack,
  isSoftwareGl = false,
): WorldRefs {
  const colliders: CircleCollider[] = [];
  const climbableTrees: ClimbableTree[] = [];
  const treehouses: ErumaadamTreehouse[] = [];
  const grassHuts: GrassHut[] = [];
  const rand = seededRand(2026);
  const dummy = new THREE.Object3D();

  // 0. Procedural Atmospheric Gradient Sky Dome + Soft Drifting Cloud Layer
  const skyUniforms = {
    topColor: { value: new THREE.Color(0x162f2a) },
    horizonColor: { value: new THREE.Color(0x365b4e) },
    bottomColor: { value: new THREE.Color(0x1a3022) },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = h >= 0.0
          ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.55))
          : mix(horizonColor, bottomColor, pow(clamp(-h, 0.0, 1.0), 0.6));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(480, 36, 24), skyMat);
  scene.add(skyDome);

  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    map: textures.cloudPuffMap,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 26; i++) {
    const cloud = new THREE.Mesh(new THREE.PlaneGeometry(64 + rand() * 48, 26 + rand() * 20), cloudMat);
    cloud.position.set((rand() - 0.5) * 420, 74 + rand() * 32, (rand() - 0.5) * 420);
    cloud.rotation.x = Math.PI / 2;
    cloud.rotation.z = rand() * Math.PI;
    clouds.add(cloud);
  }
  scene.add(clouds);

  // 1. Open-World High-Poly Sculpted HD Terrain (covering Jungle + Southern City District)
  const terrainGeo = new THREE.PlaneGeometry(640, 820, 240, 280);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(0, 0, 70);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(vx, vz));
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.groundMap,
    normalMap: textures.groundNormal,
    normalScale: new THREE.Vector2(1.08, 1.08),
    roughnessMap: textures.groundRoughness,
    roughness: 1.0,
    metalness: 0.04,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 2. Planar Reflection + Clearcoat Normal-Mapped Flowing River Surface (flows past City too)
  const reflectorGeo = new THREE.PlaneGeometry(RIVER_HALF_WIDTH * 2.12, 600, 12, 96);
  reflectorGeo.rotateX(-Math.PI / 2);
  reflectorGeo.translate(0, 0, 80);
  const refPos = reflectorGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < refPos.count; i++) {
    const lx = refPos.getX(i);
    const lz = refPos.getZ(i);
    refPos.setX(i, lx + riverCenterXAt(lz));
  }
  reflectorGeo.computeVertexNormals();

  const riverReflector = new Reflector(reflectorGeo, {
    clipBias: 0.003,
    textureWidth: isSoftwareGl ? 256 : 512,
    textureHeight: isSoftwareGl ? 256 : 512,
    color: 0x5c8b96,
    multisample: isSoftwareGl ? 0 : 2,
  });
  riverReflector.position.y = WATER_LEVEL - 0.035;
  scene.add(riverReflector);

  const riverGeo = new THREE.PlaneGeometry(RIVER_HALF_WIDTH * 2.18, 600, 48, 260);
  riverGeo.rotateX(-Math.PI / 2);
  riverGeo.translate(0, 0, 80);
  const rPos = riverGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rPos.count; i++) {
    const lx = rPos.getX(i);
    const lz = rPos.getZ(i);
    rPos.setX(i, lx + riverCenterXAt(lz));
  }
  riverGeo.computeVertexNormals();

  const riverMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b5f7d,
    normalMap: textures.riverNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.riverRoughness,
    roughness: 0.36,
    metalness: 0.04,
    clearcoat: 0.24,
    clearcoatRoughness: 0.32,
    ior: 1.333,
    reflectivity: 0.38,
    transparent: true,
    opacity: 0.62,
    side: THREE.FrontSide,
  });
  const riverMesh = new THREE.Mesh(riverGeo, riverMat);
  riverMesh.position.y = WATER_LEVEL;
  riverMesh.receiveShadow = true;
  scene.add(riverMesh);

  // 2b. Small Winding Forest Creeks (ചെറിയ ചെറിയ തോടുകൾ) with gentle matte ripples
  const creekMat = new THREE.MeshPhysicalMaterial({
    color: 0x137492,
    normalMap: textures.riverNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: textures.riverRoughness,
    roughness: 0.38,
    metalness: 0.04,
    clearcoat: 0.2,
    clearcoatRoughness: 0.34,
    ior: 1.333,
    transparent: true,
    opacity: 0.72,
    side: THREE.FrontSide,
  });
  const pebbleGeo = new THREE.DodecahedronGeometry(0.42, 2);
  const pebbleMat = new THREE.MeshPhysicalMaterial({
    map: textures.rockMap,
    normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: textures.rockRoughness,
    roughness: 0.72,
    metalness: 0.03,
    clearcoat: 0.16,
    clearcoatRoughness: 0.42,
    color: 0x6f7870,
  });
  const creekPebbleCount = 220;
  const creekPebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, creekPebbleCount);
  creekPebbles.receiveShadow = true;
  let pebbleIdx = 0;

  CREEK_DEFS.forEach((c) => {
    const spanLen = 172;
    const cGeo = new THREE.PlaneGeometry(spanLen, c.halfW * 2.15, 96, 8);
    cGeo.rotateX(-Math.PI / 2);
    const cPos = cGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cPos.count; i++) {
      const lx = cPos.getX(i);
      const lz = cPos.getZ(i);
      const worldX = c.side === 1 ? lx + spanLen / 2 + (RIVER_HALF_WIDTH - 4) : lx - spanLen / 2 - (RIVER_HALF_WIDTH - 4);
      cPos.setX(i, worldX);
      cPos.setZ(i, lz + creekZAt(c, worldX));
    }
    cGeo.computeVertexNormals();
    const cMesh = new THREE.Mesh(cGeo, creekMat);
    cMesh.position.y = WATER_LEVEL + 0.04;
    cMesh.receiveShadow = true;
    scene.add(cMesh);

    const perCreek = Math.floor(creekPebbleCount / CREEK_DEFS.length);
    for (let p = 0; p < perCreek && pebbleIdx < creekPebbleCount; p++) {
      const px = c.side * (RIVER_HALF_WIDTH + 2 + rand() * 155);
      const bankSide = rand() > 0.5 ? 1 : -1;
      const pz = creekZAt(c, px) + bankSide * (c.halfW + 0.25 + rand() * 1.15);
      const py = groundHeightAt(px, pz);
      dummy.position.set(px, py + 0.08, pz);
      dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5);
      const ps = 0.65 + rand() * 1.15;
      dummy.scale.set(ps * 1.25, ps * 0.62, ps);
      dummy.updateMatrix();
      creekPebbles.setMatrixAt(pebbleIdx++, dummy.matrix);
    }
  });
  creekPebbles.count = pebbleIdx;
  creekPebbles.computeBoundingSphere();
  scene.add(creekPebbles);

  // 3. Towering Granite Waterfall Cliff, Wet Clearcoat Rocks & Plunge Mist
  const cliffCenterX = riverCenterXAt(WATERFALL_Z);
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.rockMap,
    normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(1.12, 1.12),
    roughnessMap: textures.rockRoughness,
    roughness: 0.94,
    metalness: 0.06,
  });
  const wetRockMat = new THREE.MeshPhysicalMaterial({
    map: textures.rockMap,
    normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: textures.rockRoughness,
    color: 0x5c6660,
    roughness: 0.72,
    metalness: 0.04,
    clearcoat: 0.22,
    clearcoatRoughness: 0.42,
  });

  const cliffSpecs: [number, number, number, number, number, number, boolean][] = [
    [-23, 18, WATERFALL_Z - 13, 16, 26, 12, false],
    [0, 20, WATERFALL_Z - 16, 20, 28, 14, true],
    [23, 17, WATERFALL_Z - 13, 16, 25, 12, false],
    [-12, 7.5, WATERFALL_Z - 4.2, 9, 15, 9, true],
    [13, 8.0, WATERFALL_Z - 3.6, 10, 16, 9, true],
    [-35, 14, WATERFALL_Z - 3, 14, 22, 13, false],
    [35, 14, WATERFALL_Z - 3, 14, 22, 13, false],
    [-11, 30, WATERFALL_Z - 19, 13, 14, 11, false],
    [12, 31, WATERFALL_Z - 20, 14, 14, 11, false],
    [0, 32, WATERFALL_Z - 24, 18, 10, 12, false],
  ];
  cliffSpecs.forEach(([ox, y, z, sx, sy, sz, wet]) => {
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 3), wet ? wetRockMat : rockMat);
    boulder.position.set(cliffCenterX + ox, y, z);
    boulder.scale.set(sx, sy, sz);
    boulder.rotation.set(rand() * 0.4, rand() * Math.PI, rand() * 0.4);
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    scene.add(boulder);
  });

  // Protruding wet splitting boulders inside the cascade for authentic broken streams
  const innerSplitRocks: [number, number, number, number, number, number][] = [
    [-4.8, 22.0, WATERFALL_Z - 6.0, 2.8, 2.4, 2.4],
    [5.2, 16.5, WATERFALL_Z - 4.4, 3.2, 2.6, 2.8],
    [-1.6, 6.2, WATERFALL_Z - 1.8, 2.6, 2.1, 2.6],
    [3.8, 2.8, WATERFALL_Z - 0.8, 2.4, 1.8, 2.2],
    [-7.8, 1.8, WATERFALL_Z + 0.4, 2.7, 1.5, 2.4],
    [8.2, 2.0, WATERFALL_Z + 0.3, 2.9, 1.7, 2.5],
  ];
  innerSplitRocks.forEach(([ox, y, z, sx, sy, sz]) => {
    const sr = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 3), wetRockMat);
    sr.position.set(cliffCenterX + ox, y, z);
    sr.scale.set(sx, sy, sz);
    sr.rotation.set(rand() * 0.4, rand() * Math.PI, rand() * 0.4);
    sr.castShadow = true;
    sr.receiveShadow = true;
    scene.add(sr);
  });

  const waterfallSheets: THREE.Mesh[] = [];
  const wfSheetMat = new THREE.MeshStandardMaterial({
    map: textures.waterfallMap,
    color: 0xcbe8f6,
    roughness: 0.48,
    metalness: 0.04,
    emissive: 0x0b3a50,
    emissiveIntensity: 0.06,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  });

  const wfFoamOverlayMat = new THREE.MeshBasicMaterial({
    map: textures.waterfallFoamOverlayMap,
    color: 0xe6f4fb,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // High upper river bed feeding forward over the cliff edge
  const upperRiverFeed = new THREE.Mesh(new THREE.PlaneGeometry(17.5, 13.0, 1, 4), wfSheetMat);
  upperRiverFeed.rotation.x = -Math.PI / 2 + 0.14;
  upperRiverFeed.position.set(cliffCenterX, 34.4, WATERFALL_Z - 14.5);
  scene.add(upperRiverFeed);
  waterfallSheets.push(upperRiverFeed);

  // Curved upper lip sloping smoothly downward from the high cliff ledge
  const upperLip = new THREE.Mesh(new THREE.PlaneGeometry(16.2, 6.2, 1, 6), wfSheetMat);
  upperLip.position.set(cliffCenterX, 32.1, WATERFALL_Z - 7.3);
  upperLip.rotation.x = -0.62;
  scene.add(upperLip);
  waterfallSheets.push(upperLip);

  const upperLipFoam = new THREE.Mesh(new THREE.PlaneGeometry(16.8, 6.4, 1, 6), wfFoamOverlayMat);
  upperLipFoam.position.set(cliffCenterX, 32.25, WATERFALL_Z - 6.95);
  upperLipFoam.rotation.x = -0.62;
  scene.add(upperLipFoam);

  // Main towering roaring cascade pouring straight down from y = 34 to y = 0
  const mainFall = new THREE.Mesh(new THREE.PlaneGeometry(15.6, 34.8, 1, 10), wfSheetMat);
  mainFall.position.set(cliffCenterX, 16.5, WATERFALL_Z - 4.0);
  mainFall.rotation.x = -0.14;
  scene.add(mainFall);
  waterfallSheets.push(mainFall);

  const mainFoam = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 35.2, 1, 10), wfFoamOverlayMat);
  mainFoam.position.set(cliffCenterX, 16.5, WATERFALL_Z - 3.35);
  mainFoam.rotation.x = -0.14;
  scene.add(mainFoam);

  // Multi-tiered left & right side split cascades pouring from high ledges down to pool
  const sideSpecs: [number, number, number, number, number, number][] = [
    [-8.8, 13.8, WATERFALL_Z - 1.9, 5.4, 28.5, -0.18],
    [9.1, 13.0, WATERFALL_Z - 1.6, 5.0, 26.8, -0.16],
    [-12.6, 8.2, WATERFALL_Z - 0.9, 3.2, 17.5, -0.2],
    [12.4, 7.6, WATERFALL_Z - 0.7, 3.0, 16.4, -0.19],
  ];
  sideSpecs.forEach(([ox, y, z, w, h, rx]) => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wfSheetMat);
    s.position.set(cliffCenterX + ox, y, z);
    s.rotation.x = rx;
    scene.add(s);
    waterfallSheets.push(s);

    const sf = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.06, h * 1.02), wfFoamOverlayMat);
    sf.position.set(cliffCenterX + ox, y, z + 0.5);
    sf.rotation.x = rx;
    scene.add(sf);
  });

  // Churning radial whitewater plunge-pool foam rings
  const foamRings: THREE.Mesh[] = [];
  const foamRingGeo = new THREE.PlaneGeometry(26, 22);
  foamRingGeo.rotateX(-Math.PI / 2);
  const foamRingMat1 = new THREE.MeshBasicMaterial({
    map: textures.foamRingMap,
    color: 0xf0f9ff,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const foamRing1 = new THREE.Mesh(foamRingGeo, foamRingMat1);
  foamRing1.position.set(cliffCenterX, 0.09, WATERFALL_Z + 1.8);
  scene.add(foamRing1);
  foamRings.push(foamRing1);

  const foamRingGeo2 = new THREE.PlaneGeometry(34, 28);
  foamRingGeo2.rotateX(-Math.PI / 2);
  const foamRingMat2 = new THREE.MeshBasicMaterial({
    map: textures.foamRingMap,
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const foamRing2 = new THREE.Mesh(foamRingGeo2, foamRingMat2);
  foamRing2.position.set(cliffCenterX, 0.06, WATERFALL_Z + 4.4);
  scene.add(foamRing2);
  foamRings.push(foamRing2);

  // Subtle sunlit rainbow arc floating through the waterfall mist
  const rbCanvas = document.createElement('canvas');
  rbCanvas.width = 64;
  rbCanvas.height = 128;
  const rbCtx = rbCanvas.getContext('2d')!;
  const rbGrad = rbCtx.createLinearGradient(0, 0, 0, 128);
  rbGrad.addColorStop(0, 'rgba(255,0,0,0)');
  rbGrad.addColorStop(0.18, 'rgba(255,90,90,0.55)');
  rbGrad.addColorStop(0.32, 'rgba(255,200,80,0.55)');
  rbGrad.addColorStop(0.48, 'rgba(250,250,120,0.5)');
  rbGrad.addColorStop(0.62, 'rgba(110,245,160,0.5)');
  rbGrad.addColorStop(0.76, 'rgba(90,190,255,0.52)');
  rbGrad.addColorStop(0.88, 'rgba(170,120,255,0.45)');
  rbGrad.addColorStop(1, 'rgba(170,120,255,0)');
  rbCtx.fillStyle = rbGrad;
  rbCtx.fillRect(0, 0, 64, 128);
  const rbTex = new THREE.CanvasTexture(rbCanvas);
  const rainbowArc = new THREE.Mesh(
    new THREE.RingGeometry(10.5, 13.8, 36, 1, 0, Math.PI),
    new THREE.MeshBasicMaterial({
      map: rbTex,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  rainbowArc.position.set(cliffCenterX + 1.5, 1.2, WATERFALL_Z + 9.5);
  scene.add(rainbowArc);

  // Soft billowing waterfall mist puffs
  const mistCount = 240;
  const mistPositions = new Float32Array(mistCount * 3);
  const mistVelocities = new Float32Array(mistCount * 3);
  for (let i = 0; i < mistCount; i++) {
    mistPositions[i * 3] = cliffCenterX + (rand() - 0.5) * 24;
    mistPositions[i * 3 + 1] = 0.4 + rand() * 11.0;
    mistPositions[i * 3 + 2] = WATERFALL_Z + 0.2 + rand() * 15;
    mistVelocities[i * 3] = (rand() - 0.5) * 1.15;
    mistVelocities[i * 3 + 1] = 1.8 + rand() * 2.8;
    mistVelocities[i * 3 + 2] = 0.9 + rand() * 1.9;
  }
  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
  const mistMat = new THREE.PointsMaterial({
    map: textures.mistPuffMap,
    color: 0xf0f9ff,
    size: 6.2,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const mistParticles = new THREE.Points(mistGeo, mistMat);
  scene.add(mistParticles);

  // Gravity-accelerated downward-plunging waterfall spray/droplet particles
  const wfDropCount = 340;
  const wfDropPositions = new Float32Array(wfDropCount * 3);
  const wfDropVelocities = new Float32Array(wfDropCount * 3);
  for (let i = 0; i < wfDropCount; i++) {
    const startY = 1.0 + rand() * 32.5;
    const progress = (33.5 - startY) / 33.5;
    wfDropPositions[i * 3] = cliffCenterX + (rand() - 0.5) * 18.0;
    wfDropPositions[i * 3 + 1] = startY;
    wfDropPositions[i * 3 + 2] = WATERFALL_Z - 6.0 + progress * 5.2 + rand() * 1.4;
    wfDropVelocities[i * 3] = (rand() - 0.5) * 0.8;
    wfDropVelocities[i * 3 + 1] = -(6.0 + progress * 14.0 + rand() * 4.5);
    wfDropVelocities[i * 3 + 2] = 1.2 + rand() * 1.4;
  }
  const wfDropGeo = new THREE.BufferGeometry();
  wfDropGeo.setAttribute('position', new THREE.BufferAttribute(wfDropPositions, 3));
  const wfDropMat = new THREE.PointsMaterial({
    map: textures.mistPuffMap,
    color: 0xe6f4fb,
    size: 1.55,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const waterfallDrops = new THREE.Points(wfDropGeo, wfDropMat);
  scene.add(waterfallDrops);

  // 4. Wooden Suspension Footbridge across the river
  buildWoodenBridge(scene, textures);

  const pickJunglePos = (maxRadius: number, avoidRadius = 2): { x: number; z: number; y: number } => {
    for (let attempt = 0; attempt < 35; attempt++) {
      const x = (rand() - 0.5) * maxRadius * 2;
      const z = (rand() - 0.5) * maxRadius * 2;
      const rx = riverCenterXAt(z);
      if (Math.abs(x - rx) < RIVER_HALF_WIDTH + 4.5 + avoidRadius) continue;
      if (z < WATERFALL_Z + 12 || z > 172) continue;
      if (Math.abs(x - 28) < 7.5 && z > 42) continue;
      if (Math.hypot(x - CAMPFIRE_POS.x, z - CAMPFIRE_POS.z) < 9.5) continue;
      if (avoidRadius >= 0 && Math.hypot(x - CRASH_SITE.x, z - CRASH_SITE.z) < 11.5) continue;
      if (avoidRadius >= 0 && Math.hypot(x - TRIBAL_ZONE.x, z - TRIBAL_ZONE.z) < 19.5) continue;
      if (Math.abs(z - BRIDGE_Z) < 6 && Math.abs(x - rx) < RIVER_HALF_WIDTH + 12) continue;
      if (avoidRadius >= 0 && ERUMAADAM_SPOTS.some((s) => Math.hypot(x - s.x, z - s.z) < 8.5)) continue;
      if (avoidRadius >= 0 && GRASS_HUT_SPOTS.some((s) => Math.hypot(x - s.x, z - s.z) < 5.8)) continue;
      if (
        CREEK_DEFS.some((c) => {
          const onSide = c.side === 1 ? x > rx + RIVER_HALF_WIDTH - 2 : x < rx - RIVER_HALF_WIDTH + 2;
          return onSide && Math.abs(z - creekZAt(c, x)) < c.halfW + Math.max(1.2, avoidRadius + 0.8);
        })
      ) {
        continue;
      }
      return { x, z, y: groundHeightAt(x, z) };
    }
    return { x: 64, z: 64, y: groundHeightAt(64, 64) };
  };

  // 5. Towering Coconut Palms (തെങ്ങ്) with High-Poly Normal-Mapped Trunks, Clearcoat Fronds & Hanging Vines
  const palmCount = 240;
  const pTrunkGeo = new THREE.CylinderGeometry(0.32, 0.64, 17.5, 16);
  pTrunkGeo.translate(0, 8.75, 0);
  const pTrunkMat = new THREE.MeshStandardMaterial({
    map: textures.palmBarkMap,
    normalMap: textures.palmBarkNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: textures.palmBarkRoughness,
    roughness: 0.95,
    metalness: 0.02,
  });
  const pTrunks = new THREE.InstancedMesh(pTrunkGeo, pTrunkMat, palmCount);
  pTrunks.castShadow = true;

  const pFrondGeo = createCurvedPalmFrondGeometry();
  const pFrondMat = new THREE.MeshPhysicalMaterial({
    map: textures.palmFrondMap,
    alphaTest: 0.32,
    roughness: 0.72,
    metalness: 0.0,
    clearcoat: 0.14,
    clearcoatRoughness: 0.45,
    side: THREE.DoubleSide,
  });
  const frondsPerPalm = 9;
  const pFronds = new THREE.InstancedMesh(pFrondGeo, pFrondMat, palmCount * frondsPerPalm);
  pFronds.castShadow = true;

  const coconutGeo = new THREE.SphereGeometry(0.35, 14, 12);
  const coconutMat = new THREE.MeshPhysicalMaterial({
    color: 0x5c6b1c,
    roughness: 0.54,
    metalness: 0.04,
    clearcoat: 0.38,
    clearcoatRoughness: 0.28,
  });
  const pCoconuts = new THREE.InstancedMesh(coconutGeo, coconutMat, palmCount * 3);

  const vineGeo = createCurvedVineGeometry();
  const vineMat = new THREE.MeshStandardMaterial({ color: 0x2f6f2e, roughness: 0.85, metalness: 0.02 });
  const pVines = new THREE.InstancedMesh(vineGeo, vineMat, palmCount * 2);

  for (let i = 0; i < palmCount; i++) {
    const p = pickJunglePos(215, 1);
    const scaleY = 0.94 + rand() * 0.46;
    const rotY = rand() * Math.PI * 2;
    const leanX = (rand() - 0.5) * 0.16;
    const leanZ = (rand() - 0.5) * 0.16;

    dummy.position.set(p.x, p.y - 0.35, p.z);
    dummy.rotation.set(leanX, rotY, leanZ);
    dummy.scale.set(1, scaleY, 1);
    dummy.updateMatrix();
    pTrunks.setMatrixAt(i, dummy.matrix);

    const topVec = new THREE.Vector3(0, 17.2 * scaleY, 0);
    topVec.applyEuler(new THREE.Euler(leanX, rotY, leanZ));
    const cx = p.x + topVec.x;
    const cy = p.y - 0.35 + topVec.y;
    const cz = p.z + topVec.z;

    if (Math.abs(p.x) < 174 && Math.abs(p.z) < 174) {
      colliders.push({ x: p.x, z: p.z, r: 0.8 });
      climbableTrees.push({
        x: p.x,
        z: p.z,
        baseY: p.y,
        trunkRadius: 0.75,
        topY: cy - 0.9,
        canopyRadius: 3.2,
      });
    }

    for (let f = 0; f < frondsPerPalm; f++) {
      const ang = (f / frondsPerPalm) * Math.PI * 2 + rand() * 0.22;
      dummy.position.set(cx, cy, cz);
      dummy.rotation.set(0.08, ang, -0.05 - rand() * 0.14);
      dummy.scale.set(0.95 + rand() * 0.28, 1, 0.95 + rand() * 0.24);
      dummy.updateMatrix();
      pFronds.setMatrixAt(i * frondsPerPalm + f, dummy.matrix);
      pFronds.setColorAt(
        i * frondsPerPalm + f,
        new THREE.Color().setHSL(0.32 + (rand() - 0.5) * 0.04, 0.35, 0.84 + rand() * 0.16),
      );
    }

    for (let c = 0; c < 3; c++) {
      const ang = (c / 3) * Math.PI * 2;
      dummy.position.set(cx + Math.cos(ang) * 0.55, cy - 0.55, cz + Math.sin(ang) * 0.55);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pCoconuts.setMatrixAt(i * 3 + c, dummy.matrix);
    }

    for (let v = 0; v < 2; v++) {
      const ang = rand() * Math.PI * 2;
      const dist = 1.6 + rand() * 2.2;
      dummy.position.set(cx + Math.cos(ang) * dist, cy - 4.6, cz + Math.sin(ang) * dist);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(1, 0.85 + rand() * 0.55, 1);
      dummy.updateMatrix();
      pVines.setMatrixAt(i * 2 + v, dummy.matrix);
    }
  }
  pTrunks.computeBoundingSphere();
  pFronds.computeBoundingSphere();
  if (pFronds.instanceColor) pFronds.instanceColor.needsUpdate = true;
  pCoconuts.computeBoundingSphere();
  pVines.computeBoundingSphere();
  scene.add(pTrunks, pFronds, pCoconuts, pVines);

  // 6. Giant Towering Rainforest Trees (വമ്പൻ കാട്ടുമരങ്ങൾ) with Flared Buttress Roots, Branch Limbs & Dense Layered Canopies
  const treeCount = 215;
  const trunkProfile = [
    new THREE.Vector2(2.35, 0.0), // flared buttress roots gripping the soil
    new THREE.Vector2(1.85, 1.1),
    new THREE.Vector2(1.42, 3.0),
    new THREE.Vector2(1.18, 6.2),
    new THREE.Vector2(0.96, 9.6),
    new THREE.Vector2(0.68, 12.6),
    new THREE.Vector2(0.45, 14.0),
  ];
  const jTrunkGeo = new THREE.LatheGeometry(trunkProfile, 14);
  const jTrunkMat = new THREE.MeshStandardMaterial({
    map: textures.jungleBarkMap,
    normalMap: textures.jungleBarkNormal,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: textures.jungleBarkRoughness,
    roughness: 0.94,
    metalness: 0.02,
  });
  const jTrunks = new THREE.InstancedMesh(jTrunkGeo, jTrunkMat, treeCount);
  jTrunks.castShadow = true;
  jTrunks.receiveShadow = true;

  // Spreading wooden canopy limb branches emerging near crown fork
  const limbGeo = new THREE.CylinderGeometry(0.18, 0.44, 5.2, 8);
  limbGeo.translate(0, 2.6, 0);
  const jLimbs = new THREE.InstancedMesh(limbGeo, jTrunkMat, treeCount * 3);

  // Inner shaded core volume + outer alpha-cutout realistic botanical leaf-twig clusters
  const jCanopyCoreGeo = new THREE.IcosahedronGeometry(3.2, 2);
  const jCanopyCoreMat = new THREE.MeshStandardMaterial({ color: 0x0d3618, roughness: 0.92, metalness: 0.02 });
  const jCanopyCores = new THREE.InstancedMesh(jCanopyCoreGeo, jCanopyCoreMat, treeCount * 2);

  const leafClusterGeo = createCrossedLeafClusterGeometry();
  const leafClusterMat = new THREE.MeshPhysicalMaterial({
    map: textures.leafClusterMap,
    alphaTest: 0.34,
    roughness: 0.56,
    metalness: 0.02,
    clearcoat: 0.22,
    clearcoatRoughness: 0.38,
    side: THREE.DoubleSide,
  });
  const clustersPerTree = 9;
  const jLeafClusters = new THREE.InstancedMesh(leafClusterGeo, leafClusterMat, treeCount * clustersPerTree);
  jLeafClusters.castShadow = true;

  const jFruitGeo = new THREE.SphereGeometry(0.45, 14, 12);
  jFruitGeo.scale(0.82, 1.38, 0.82);
  const jFruitMat = new THREE.MeshPhysicalMaterial({
    color: 0x7a9a1b,
    roughness: 0.48,
    metalness: 0.04,
    clearcoat: 0.32,
    clearcoatRoughness: 0.28,
  });
  const jFruits = new THREE.InstancedMesh(jFruitGeo, jFruitMat, treeCount * 2);

  const jVines = new THREE.InstancedMesh(vineGeo, vineMat, treeCount * 2);

  for (let i = 0; i < treeCount; i++) {
    const p = pickJunglePos(218, 2);
    const s = 1.08 + rand() * 0.68;

    dummy.position.set(p.x, p.y - 0.55, p.z);
    dummy.rotation.set((rand() - 0.5) * 0.05, rand() * Math.PI * 2, (rand() - 0.5) * 0.05);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    jTrunks.setMatrixAt(i, dummy.matrix);

    // 3 spreading bough limbs reaching outward into the dense crown
    for (let b = 0; b < 3; b++) {
      const bAng = (b / 3) * Math.PI * 2 + rand() * 0.8;
      dummy.position.set(p.x + Math.cos(bAng) * 0.35 * s, p.y + 10.6 * s, p.z + Math.sin(bAng) * 0.35 * s);
      dummy.rotation.set(Math.sin(bAng) * 0.68, 0, -Math.cos(bAng) * 0.68);
      dummy.scale.set(s * 0.9, s * (0.85 + rand() * 0.28), s * 0.9);
      dummy.updateMatrix();
      jLimbs.setMatrixAt(i * 3 + b, dummy.matrix);
    }

    const treeTopY = p.y + 13.4 * s;
    const canopyRad = 5.6 * s;
    if (Math.abs(p.x) < 174 && Math.abs(p.z) < 174) {
      colliders.push({ x: p.x, z: p.z, r: 1.55 * s });
      climbableTrees.push({
        x: p.x,
        z: p.z,
        baseY: p.y,
        trunkRadius: 1.45 * s,
        topY: treeTopY,
        canopyRadius: canopyRad,
      });
    }

    // Inner shaded core lobes
    for (let c = 0; c < 2; c++) {
      dummy.position.set(
        p.x + (c === 0 ? 0 : (rand() - 0.5) * 3.4 * s),
        p.y + (c === 0 ? 15.2 : 12.6) * s,
        p.z + (c === 0 ? 0 : (rand() - 0.5) * 3.4 * s),
      );
      dummy.rotation.set(rand() * 0.4, rand() * 3, rand() * 0.4);
      const cs = c === 0 ? 1.28 : 1.02;
      dummy.scale.set(s * cs, s * cs * 0.72, s * cs);
      dummy.updateMatrix();
      jCanopyCores.setMatrixAt(i * 2 + c, dummy.matrix);
    }

    // Dense sunlit layered botanical leaf clusters fanning across the wide crown
    for (let l = 0; l < clustersPerTree; l++) {
      const ang = (l / clustersPerTree) * Math.PI * 2 + rand() * 0.45;
      const dist = l === 0 ? 0 : l < 6 ? (2.2 + rand() * 2.4) * s : (3.6 + rand() * 2.0) * s;
      const ly = l === 0 ? 17.2 * s : l < 6 ? (13.6 + rand() * 2.6) * s : (11.8 + rand() * 2.2) * s;
      const ls = (l === 0 ? 1.45 : 1.02 + rand() * 0.36) * s;
      dummy.position.set(p.x + Math.cos(ang) * dist, p.y + ly, p.z + Math.sin(ang) * dist);
      dummy.rotation.set((rand() - 0.5) * 0.34, rand() * Math.PI * 2, (rand() - 0.5) * 0.34);
      dummy.scale.set(ls, ls * 0.84, ls);
      dummy.updateMatrix();
      jLeafClusters.setMatrixAt(i * clustersPerTree + l, dummy.matrix);
      jLeafClusters.setColorAt(
        i * clustersPerTree + l,
        new THREE.Color().setHSL(0.28 + (rand() - 0.5) * 0.08, 0.36 + rand() * 0.14, 0.72 + rand() * 0.26),
      );
    }

    for (let f = 0; f < 2; f++) {
      const ang = f * 2.8 + rand();
      dummy.position.set(
        p.x + Math.cos(ang) * 1.15 * s,
        p.y + (3.6 + f * 1.9) * s,
        p.z + Math.sin(ang) * 1.15 * s,
      );
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      jFruits.setMatrixAt(i * 2 + f, dummy.matrix);
    }

    for (let v = 0; v < 2; v++) {
      const ang = rand() * Math.PI * 2;
      const vr = (3.2 + rand() * 2.2) * s;
      dummy.position.set(p.x + Math.cos(ang) * vr, p.y + 8.6 * s, p.z + Math.sin(ang) * vr);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(1, s * (0.95 + rand() * 0.55), 1);
      dummy.updateMatrix();
      jVines.setMatrixAt(i * 2 + v, dummy.matrix);
    }
  }
  jTrunks.computeBoundingSphere();
  jLimbs.computeBoundingSphere();
  jCanopyCores.computeBoundingSphere();
  jLeafClusters.computeBoundingSphere();
  if (jLeafClusters.instanceColor) jLeafClusters.instanceColor.needsUpdate = true;
  jFruits.computeBoundingSphere();
  jVines.computeBoundingSphere();
  scene.add(jTrunks, jLimbs, jCanopyCores, jLeafClusters, jFruits, jVines);

  // 6b. Thick Towering Outer Rainforest Perimeter Wall
  const borderCount = 132;
  const brTrunk = new THREE.InstancedMesh(jTrunkGeo, jTrunkMat, borderCount);
  const brCanopy = new THREE.InstancedMesh(leafClusterGeo, leafClusterMat, borderCount * 2);
  for (let i = 0; i < borderCount; i++) {
    const ang = (i / borderCount) * Math.PI * 2 + (rand() - 0.5) * 0.08;
    const rad = 186 + rand() * 44;
    let bx = Math.cos(ang) * rad;
    const bz = Math.sin(ang) * rad;
    const rx = riverCenterXAt(bz);
    const keepOffWater = bz < WATERFALL_Z + 6 || Math.abs(bx - rx) > RIVER_HALF_WIDTH + 6;
    let finalX = keepOffWater ? bx : bx + (bx >= rx ? 18 : -18);
    // Keep the southern Jungle Exit Road & City completely open!
    if (bz > 142 && Math.abs(finalX) < 170) {
      finalX = finalX >= 28 ? 176 + rand() * 28 : -176 - rand() * 28;
    }
    const by = groundHeightAt(finalX, bz);
    const s = 1.45 + rand() * 0.85;
    dummy.position.set(finalX, by - 0.5, bz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s * 1.15, s);
    dummy.updateMatrix();
    brTrunk.setMatrixAt(i, dummy.matrix);

    for (let l = 0; l < 2; l++) {
      dummy.position.set(
        finalX + (l === 0 ? 0 : (rand() - 0.5) * 4.5 * s),
        by + (l === 0 ? 16.5 : 13.5) * s,
        bz + (l === 0 ? 0 : (rand() - 0.5) * 4.5 * s),
      );
      dummy.rotation.set(rand() * 0.3, rand() * 3, rand() * 0.3);
      const ls = l === 0 ? 1.7 : 1.35;
      dummy.scale.set(s * ls, s * ls * 0.9, s * ls);
      dummy.updateMatrix();
      brCanopy.setMatrixAt(i * 2 + l, dummy.matrix);
      brCanopy.setColorAt(
        i * 2 + l,
        new THREE.Color().setHSL(0.32 + (rand() - 0.5) * 0.05, 0.34, 0.68 + rand() * 0.2),
      );
    }
  }
  brTrunk.computeBoundingSphere();
  brCanopy.computeBoundingSphere();
  if (brCanopy.instanceColor) brCanopy.instanceColor.needsUpdate = true;
  scene.add(brTrunk, brCanopy);

  // 7. Instanced High-Poly Riverbank & Jungle Boulders (പാറകൾ)
  const rockCount = 195;
  const bGeo = new THREE.DodecahedronGeometry(1.42, 2);
  const bMesh = new THREE.InstancedMesh(bGeo, rockMat, rockCount);
  bMesh.castShadow = true;
  bMesh.receiveShadow = true;

  for (let i = 0; i < rockCount; i++) {
    let rx: number;
    let rz: number;
    if (i < 58) {
      rz = -155 + rand() * 320;
      const side = rand() > 0.5 ? 1 : -1;
      rx = riverCenterXAt(rz) + side * (RIVER_HALF_WIDTH - 0.5 + rand() * 5.2);
    } else {
      const pos = pickJunglePos(182, 0.5);
      rx = pos.x;
      rz = pos.z;
    }
    const ry = groundHeightAt(rx, rz);
    const sx = 0.78 + rand() * 1.48;
    const sy = 0.55 + rand() * 0.95;
    const sz = 0.78 + rand() * 1.38;

    dummy.position.set(rx, ry + sy * 0.32, rz);
    dummy.rotation.set(rand() * 0.5, rand() * Math.PI, rand() * 0.5);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    bMesh.setMatrixAt(i, dummy.matrix);
    bMesh.setColorAt(i, new THREE.Color().setScalar(0.75 + rand() * 0.34));

    if (Math.abs(rx) < 174 && Math.abs(rz) < 174 && sx > 1.2) {
      colliders.push({ x: rx, z: rz, r: Math.max(sx, sz) * 1.05 });
    }
  }
  bMesh.computeBoundingSphere();
  if (bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true;
  scene.add(bMesh);

  // 8. Very Dense Instanced Tropical Grass Tufts & Ferns (ചെറിയ ചെടികൾ)
  const grassCount = 1800;
  const grassGeo = new THREE.ConeGeometry(0.18, 1.35, 4);
  grassGeo.translate(0, 0.65, 0);
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x2f6f2e, roughness: 0.85, metalness: 0.02 });
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  for (let i = 0; i < grassCount; i++) {
    let gx: number;
    let gz: number;
    if (i < 240) {
      gz = -155 + rand() * 320;
      const side = rand() > 0.5 ? 1 : -1;
      gx = riverCenterXAt(gz) + side * (RIVER_HALF_WIDTH + 0.6 + rand() * 4.5);
    } else {
      const p = pickJunglePos(178, -1.5);
      gx = p.x;
      gz = p.z;
    }
    const gy = groundHeightAt(gx, gz);
    const gs = 0.65 + rand() * 0.85;
    dummy.position.set(gx, gy - 0.08, gz);
    dummy.rotation.set((rand() - 0.5) * 0.35, rand() * Math.PI * 2, (rand() - 0.5) * 0.35);
    dummy.scale.set(gs * 1.2, gs, gs * 1.2);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(i, dummy.matrix);
    grassMesh.setColorAt(
      i,
      new THREE.Color().setHSL(0.3 + (rand() - 0.5) * 0.06, 0.55, 0.24 + rand() * 0.16),
    );
  }
  grassMesh.computeBoundingSphere();
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  scene.add(grassMesh);

  // 9. Abundant Realistic Leafy Shrubs & Ferns
  const bushCount = 820;
  const bushGeo = leafClusterGeo;
  const bushMat = leafClusterMat;
  const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);

  const flowerGeo = new THREE.SphereGeometry(0.2, 6, 6);
  const flowerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, bushCount);
  const flowerPalette = [
    new THREE.Color(0xf43f5e),
    new THREE.Color(0xfacc15),
    new THREE.Color(0xc084fc),
    new THREE.Color(0xfb923c),
    new THREE.Color(0xf8fafc),
  ];

  for (let i = 0; i < bushCount; i++) {
    const p = pickJunglePos(182, -1);
    const bs = 0.28 + rand() * 0.34;
    dummy.position.set(p.x, p.y + 0.55 * bs * 2.2, p.z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(bs, bs * 0.78, bs);
    dummy.updateMatrix();
    bushes.setMatrixAt(i, dummy.matrix);
    bushes.setColorAt(
      i,
      new THREE.Color().setHSL(0.31 + (rand() - 0.5) * 0.06, 0.36, 0.74 + rand() * 0.22),
    );

    dummy.position.set(p.x + (rand() - 0.5) * 0.45, p.y + 0.75 * bs * 2.2, p.z + (rand() - 0.5) * 0.45);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    flowers.setMatrixAt(i, dummy.matrix);
    flowers.setColorAt(i, flowerPalette[i % flowerPalette.length]);
  }
  bushes.computeBoundingSphere();
  if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
  flowers.computeBoundingSphere();
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  scene.add(bushes, flowers);

  // 10. Floating Fireflies / Pollen Spores
  const ffCount = 210;
  const ffPos = new Float32Array(ffCount * 3);
  for (let i = 0; i < ffCount; i++) {
    ffPos[i * 3] = (rand() - 0.5) * 350;
    ffPos[i * 3 + 1] = 1.5 + rand() * 10;
    ffPos[i * 3 + 2] = (rand() - 0.5) * 350;
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  const ffMat = new THREE.PointsMaterial({
    color: 0xfde047,
    size: 0.4,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  scene.add(fireflies);

  // 11. Fluttering Falling Leaves Drifting Gently from High Canopy
  const fallingLeafCount = 520;
  const leafPlaneGeo = new THREE.PlaneGeometry(0.42, 0.42);
  const fallingLeafMat = new THREE.MeshStandardMaterial({
    map: textures.singleLeafMap,
    alphaTest: 0.3,
    roughness: 0.65,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const fallingLeavesMesh = new THREE.InstancedMesh(leafPlaneGeo, fallingLeafMat, fallingLeafCount);
  const fallingLeavesData: FallingLeafState[] = [];
  const leafTints = [
    new THREE.Color(0x84cc16),
    new THREE.Color(0x65a30d),
    new THREE.Color(0xd97706),
    new THREE.Color(0xeab308),
    new THREE.Color(0x4d7c0f),
  ];
  for (let i = 0; i < fallingLeafCount; i++) {
    const lx = (rand() - 0.5) * 320;
    const lz = (rand() - 0.5) * 320;
    const ly = 1.2 + rand() * 24;
    const state: FallingLeafState = {
      x: lx,
      y: ly,
      z: lz,
      vy: 0.75 + rand() * 1.1,
      swayFreq: 1.2 + rand() * 1.8,
      swayAmp: 0.8 + rand() * 1.4,
      phase: rand() * Math.PI * 2,
      rx: rand() * Math.PI,
      ry: rand() * Math.PI,
      rz: rand() * Math.PI,
      scale: 0.72 + rand() * 0.68,
      gy: groundHeightAt(lx, lz),
    };
    fallingLeavesData.push(state);
    dummy.position.set(lx, ly, lz);
    dummy.rotation.set(state.rx, state.ry, state.rz);
    dummy.scale.setScalar(state.scale);
    dummy.updateMatrix();
    fallingLeavesMesh.setMatrixAt(i, dummy.matrix);
    fallingLeavesMesh.setColorAt(i, leafTints[i % leafTints.length]);
  }
  fallingLeavesMesh.computeBoundingSphere();
  if (fallingLeavesMesh.instanceColor) fallingLeavesMesh.instanceColor.needsUpdate = true;
  scene.add(fallingLeavesMesh);

  // 12. Interactive Edible Fruits (മാങ്ങ, തേങ്ങ, ചക്ക) on Trees (both reachable & treetop!)
  const edibleFruits: EdibleFruitNode[] = [];
  const addFruit = (kind: FruitKind, x: number, y: number, z: number) => {
    const labelMap: Record<FruitKind, string> = {
      mango: 'മാങ്ങ',
      coconut: 'തേങ്ങ',
      jackfruit: 'ചക്ക',
    };
    const mesh = createEdibleFruitMesh(kind);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    edibleFruits.push({
      id: `fruit_${edibleFruits.length}`,
      kind,
      label: labelMap[kind],
      x,
      y,
      z,
      heal: kind === 'jackfruit' ? 36 : kind === 'coconut' ? 24 : 28,
      stamina: kind === 'coconut' ? 55 : kind === 'mango' ? 40 : 35,
      mesh,
      eatenUntil: 0,
    });
  };

  // Guaranteed nearby orchard cluster right around the starting camp so all 3 fruits are immediately discoverable
  const starterSpecs: [FruitKind, number, number, number][] = [
    ['mango', 26.5, 2.0, 24.5],
    ['coconut', 16.8, 1.7, 25.0],
    ['jackfruit', 27.0, 2.1, 14.5],
  ];
  starterSpecs.forEach(([kind, fx, fyOff, fz]) => {
    addFruit(kind, fx, groundHeightAt(fx, fz) + fyOff, fz);
  });

  climbableTrees.forEach((tr, idx) => {
    const isPalm = tr.trunkRadius < 1.0;
    const ang = (idx * 2.1) % (Math.PI * 2);
    if (isPalm) {
      // Every coconut palm has a visible edible coconut cluster right at its crown top!
      const topAng = ang;
      const fx = tr.x + Math.cos(topAng) * 0.95;
      const fy = tr.topY + 0.55;
      const fz = tr.z + Math.sin(topAng) * 0.95;
      addFruit('coconut', fx, fy, fz);
      edibleFruits[edibleFruits.length - 1].mesh.scale.setScalar(1.22);
      if (idx % 12 === 0 && edibleFruits.length < 440) {
        addFruit('coconut', tr.x + Math.cos(ang + 1.2) * 1.15, tr.baseY + 1.65, tr.z + Math.sin(ang + 1.2) * 1.15);
      }
    } else {
      // Every tall jungle tree has visible ripe mango or jackfruit right at treetop canopy!
      const fruitKind: FruitKind = idx % 2 === 0 ? 'mango' : 'jackfruit';
      addFruit(
        fruitKind,
        tr.x + Math.cos(ang + 1.6) * 1.55,
        tr.topY + 0.65,
        tr.z + Math.sin(ang + 1.6) * 1.55,
      );
      edibleFruits[edibleFruits.length - 1].mesh.scale.setScalar(1.28);
      if (idx % 5 === 0 && edibleFruits.length < 440) {
        addFruit(
          'jackfruit',
          tr.x + Math.cos(ang) * (tr.trunkRadius + 0.4),
          tr.baseY + 2.05,
          tr.z + Math.sin(ang) * (tr.trunkRadius + 0.4),
        );
      }
    }
  });

  // 13. Elevated Jungle Treehouses (ഏറുമാടങ്ങൾ) with Bamboo Ladders, Chairs (കസേര), and Cots (കട്ടിൽ)
  ERUMAADAM_SPOTS.forEach((spot) => {
    const baseY = groundHeightAt(spot.x, spot.z);
    const th = createErumaadamTreehouse(textures, spot.id, spot.x, baseY, spot.z);
    scene.add(th.group);
    treehouses.push(th);
    colliders.push({ x: th.x, z: th.z, r: th.trunkRadius });
  });

  // 14. Cozy Small Thatched Grass Huts (കുഞ്ഞു പുല്ല് വീടുകൾ) + Tribal Village Totem Props
  GRASS_HUT_SPOTS.forEach((spot) => {
    const baseY = groundHeightAt(spot.x, spot.z);
    const hut = createGrassHut(textures, spot.id, spot.x, baseY, spot.z);
    scene.add(hut.group);
    grassHuts.push(hut);
    // Thin wall segments allow walking right in through the front (+Z) doorway
    colliders.push({ x: hut.x, z: hut.z - 2.35, r: 0.75 });
    colliders.push({ x: hut.x - 2.35, z: hut.z, r: 0.75 });
    colliders.push({ x: hut.x + 2.35, z: hut.z, r: 0.75 });
  });

  // Tribal village decorative timber totem poles framing TRIBAL_ZONE clearing
  const totemWoodMat = new THREE.MeshStandardMaterial({ color: 0x4b2e16, roughness: 0.88 });
  const totemAccentMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 });
  [
    [TRIBAL_ZONE.x - 8, TRIBAL_ZONE.z + 6],
    [TRIBAL_ZONE.x + 8, TRIBAL_ZONE.z + 6],
    [TRIBAL_ZONE.x + 9, TRIBAL_ZONE.z - 7],
  ].forEach(([tx, tz]) => {
    const ty = groundHeightAt(tx, tz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 4.4, 8), totemWoodMat);
    pole.position.set(tx, ty + 2.2, tz);
    pole.castShadow = true;
    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), totemAccentMat);
    cap.position.set(tx, ty + 4.55, tz);
    scene.add(pole, cap);
  });

  // 15. Custom GLSL Volumetric God-Ray Sunbeams + Drifting Volumetric Valley Fog Layers
  const volumetricUniforms = {
    uTime: { value: 0 },
    uFogColor: { value: new THREE.Color(0x2c4e41) },
    uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.38).normalize() },
  };

  const sunbeams = new THREE.Group();
  const beamGeo = new THREE.CylinderGeometry(1.4, 5.4, 46, 24, 1, true);
  const beamMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: volumetricUniforms.uTime,
      uColor: { value: new THREE.Color(0xfef3c7) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float fresnel = pow(abs(dot(normalize(vNormalView), viewDir)), 2.2);
        float vertFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
        float rayNoise = 0.72 + 0.28 * sin(vUv.x * 37.7 + uTime * 0.65) * cos(vUv.y * 9.0 - uTime * 0.45);
        float alpha = fresnel * vertFade * rayNoise * 0.085;
        gl_FragColor = vec4(uColor * 1.35, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamSpots: [number, number][] = [
    [22, 18],
    [4, -18],
    [-34, 14],
    [52, -48],
    [-64, -52],
    [76, 52],
    [-72, 74],
    [-108, -12],
  ];
  beamSpots.forEach(([bx, bz]) => {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(bx, 18, bz);
    beam.rotation.set(0.22, 0.15, -0.32);
    sunbeams.add(beam);
  });
  scene.add(sunbeams);

  // Volumetric Valley Height-Fog Layers with procedural fBm density & Mie sun forward-scattering
  const volFogMat = new THREE.ShaderMaterial({
    uniforms: volumetricUniforms,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
          v += a * noise2(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uvFlow = vWorldPos.xz * 0.018 + vec2(uTime * 0.018, -uTime * 0.011);
        float density = fbm(uvFlow);
        float radialFade = smoothstep(0.5, 0.14, length(vUv - 0.5));
        float distCam = length(cameraPosition - vWorldPos);
        float nearClear = smoothstep(6.0, 28.0, distCam);
        vec3 viewDir = normalize(vWorldPos - cameraPosition);
        float mie = pow(max(dot(viewDir, normalize(uSunDir)), 0.0), 4.0);
        vec3 col = mix(uFogColor * 1.18, vec3(1.0, 0.92, 0.75), mie * 0.52);
        float alpha = density * radialFade * nearClear * 0.22;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const fogSheetGeo = new THREE.PlaneGeometry(340, 340);
  fogSheetGeo.rotateX(-Math.PI / 2);
  [1.35, 3.6].forEach((fy, idx) => {
    const fogLayer = new THREE.Mesh(fogSheetGeo, volFogMat);
    fogLayer.position.set(0, fy, -12 + idx * 8);
    scene.add(fogLayer);
  });

  return {
    riverMesh,
    riverMat,
    riverReflector,
    waterfallSheets,
    foamRings,
    rainbowArc,
    mistParticles,
    mistVelocities,
    waterfallDrops,
    wfDropVelocities,
    fireflies,
    clouds,
    skyUniforms,
    volumetricUniforms,
    colliders,
    climbableTrees,
    treehouses,
    grassHuts,
    sunbeams,
    edibleFruits,
    fallingLeavesMesh,
    fallingLeavesData,
    groundHeightAt,
    riverCenterXAt,
  };
}

function buildWoodenBridge(scene: THREE.Scene, textures: ProceduralTexturePack) {
  const bridgeGroup = new THREE.Group();
  const cx = riverCenterXAt(BRIDGE_Z);
  bridgeGroup.position.set(cx, 0, BRIDGE_Z);

  const plankMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlankMap,
    normalMap: textures.woodPlankNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: textures.woodPlankRoughness,
    roughness: 0.92,
    metalness: 0.04,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x3b2314,
    normalMap: textures.jungleBarkNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.92,
    metalness: 0.02,
  });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.9 });

  const span = (RIVER_HALF_WIDTH + 5) * 2;
  const plankCount = 32;
  for (let i = 0; i < plankCount; i++) {
    const t = i / (plankCount - 1) - 0.5;
    const x = t * span;
    const archY = 1.6 + Math.cos(t * Math.PI) * 1.15;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 4.2), plankMat);
    plank.position.set(x, archY, 0);
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridgeGroup.add(plank);
  }

  for (const sideZ of [-2.0, 2.0]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6 - 0.5;
      const x = t * span;
      const archY = 1.6 + Math.cos(t * Math.PI) * 1.15;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 12), postMat);
      post.position.set(x, archY - 0.5, sideZ);
      post.castShadow = true;
      bridgeGroup.add(post);
      pts.push(new THREE.Vector3(x, archY + 1.35, sideZ));
    }
    const ropeCurve = new THREE.CatmullRomCurve3(pts);
    const rope = new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, 32, 0.075, 10, false), ropeMat);
    bridgeGroup.add(rope);
  }

  scene.add(bridgeGroup);
}
