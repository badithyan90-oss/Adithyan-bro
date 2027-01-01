import * as THREE from 'three';
import { createMalayalamSignTexture, type ProceduralTexturePack } from './textures.ts';
import { applyHumanWalkPose, createHumanRig, type HumanRig } from './models.ts';

export const JUNGLE_EXIT_X = 28;
export const CITY_START_Z = 186;
export const CITY_END_Z = 358;
export const BUNGALOW_POS = { x: 64, z: 218 };
export const CHAYAKADA_POS = { x: 43, z: 268 };
export const THUNIKADA_POS = { x: 43, z: 286 };
export const EXIT_SIGN_NEAR_CAMP = { x: 33.5, z: 48 };
export const EXIT_GATE_POS = { x: 28, z: 166 };

export interface WallBoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CitySeatSpot {
  x: number;
  y: number;
  z: number;
  rotY: number;
  kind: 'chair' | 'bed';
  label: string;
}

export interface CityVehicle {
  kind: 'bus' | 'car' | 'auto' | 'bike';
  group: THREE.Group;
  wheels: THREE.Mesh[];
  brakeLights: THREE.MeshStandardMaterial[];
  axis: 'x' | 'z';
  dir: 1 | -1;
  laneCoord: number;
  pos: number;
  minPos: number;
  maxPos: number;
  speed: number;
  currentSpeed: number;
  halfLen: number;
  busStopTimer: number;
  busStopCooldown: number;
  rider?: HumanRig;
  drivenByPlayer?: boolean;
  parkedByPlayer?: boolean;
  doorPivot?: THREE.Group;
  doorOpenTimer?: number;
  doorAngle?: number;
  joltPitch?: number;
  joltRoll?: number;
  joltPitchVel?: number;
  joltRollVel?: number;
}

export interface CityPedestrian {
  rig: HumanRig;
  axis: 'x' | 'z';
  dir: 1 | -1;
  fixedCoord: number;
  pos: number;
  minPos: number;
  maxPos: number;
  speed: number;
  phase: number;
}

export interface ChayaStaffRefs {
  teaMaker: HumanRig;
  teaStream: THREE.Mesh;
  teaCupTop: THREE.Mesh;
  teaCupBottom: THREE.Mesh;
  samovarSteam: THREE.Mesh;
  teaServer: HumanRig;
  serverTray: THREE.Group;
  paperReader: HumanRig;
  dosaWoman: HumanRig;
  dosaMesh: THREE.Mesh;
  dosaSteam: THREE.Mesh;
  dosaSpatula: THREE.Mesh;
}

export interface TrafficSignalSet {
  nsRed: THREE.MeshStandardMaterial[];
  nsYellow: THREE.MeshStandardMaterial[];
  nsGreen: THREE.MeshStandardMaterial[];
  ewRed: THREE.MeshStandardMaterial[];
  ewYellow: THREE.MeshStandardMaterial[];
  ewGreen: THREE.MeshStandardMaterial[];
  stateNS: 'green' | 'yellow' | 'red';
  stateEW: 'green' | 'yellow' | 'red';
}

export interface CityRefs {
  group: THREE.Group;
  wallColliders: WallBoxCollider[];
  seats: CitySeatSpot[];
  bungalowRoof: THREE.Group;
  bungalowBounds: { minX: number; maxX: number; minZ: number; maxZ: number; floorY: number };
  tvPos: { x: number; z: number };
  tvScreenMesh: THREE.Mesh;
  tvScreenMat: THREE.MeshStandardMaterial;
  tvLight: THREE.PointLight;
  vehicles: CityVehicle[];
  pedestrians: CityPedestrian[];
  chayaStaff: ChayaStaffRefs;
  trafficSignals: TrafficSignalSet;
  dispose: () => void;
}

export function getBungalowRoomName(x: number, z: number): string | null {
  if (x < 52 || x > 76 || z < 208 || z > 228) return null;
  if (x >= 64 && z >= 218) return 'മാസ്റ്റർ ബെഡ്‌റൂം';
  if (x >= 64 && z < 218) return 'ബെഡ്‌റൂം 2';
  if (x >= 60 && x < 64 && z < 214) return 'ബാത്‌റൂം';
  if (x < 60 && z < 214) return 'കിച്ചൻ & ഡൈനിംഗ്';
  return 'ലിവിംഗ് റൂം';
}

export function buildCityWorld(scene: THREE.Scene, textures: ProceduralTexturePack): CityRefs {
  const cityGroup = new THREE.Group();
  const wallColliders: WallBoxCollider[] = [];
  const seats: CitySeatSpot[] = [];
  const vehicles: CityVehicle[] = [];
  const pedestrians: CityPedestrian[] = [];
  const signTextures: THREE.Texture[] = [];
  const cityY = 0.85;

  const makeSignBoard = (
    title: string,
    subtitle: string,
    bg: string,
    fg: string,
    accent: string,
    w = 4.6,
    h = 1.75,
  ): THREE.Mesh => {
    const tex = createMalayalamSignTexture(title, subtitle, bg, fg, accent);
    signTextures.push(tex);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: new THREE.Color(bg),
      emissiveMap: tex,
      emissiveIntensity: 0.55,
      roughness: 0.4,
    });
    return new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), mat);
  };

  // 1. Jungle Dirt Exit Trail (x = 28, z = 44..186) + Two Clear Malayalam Signboards
  const trailMat = new THREE.MeshStandardMaterial({
    color: 0x7c5c3e,
    normalMap: textures.groundNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.94,
  });
  const trailMesh = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 144, 4, 24), trailMat);
  trailMesh.rotation.x = -Math.PI / 2;
  trailMesh.position.set(JUNGLE_EXIT_X, 0.88, 115);
  trailMesh.receiveShadow = true;
  cityGroup.add(trailMesh);

  // Signboard 1 inside Jungle near camp pointing South to City
  const postMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.88 });
  const sign1Group = new THREE.Group();
  sign1Group.position.set(EXIT_SIGN_NEAR_CAMP.x, 0.85, EXIT_SIGN_NEAR_CAMP.z);
  sign1Group.rotation.y = -0.35;
  const s1PoleL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.8, 10), postMat);
  s1PoleL.position.set(-1.6, 1.9, 0);
  const s1PoleR = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.8, 10), postMat);
  s1PoleR.position.set(1.6, 1.9, 0);
  const s1Board = makeSignBoard('പുറത്തേക്കുള്ള വഴി → നഗരം', 'CITY EXIT (130m ↓)', '#064e3b', '#fef08a', '#34d399', 4.4, 1.7);
  s1Board.position.set(0, 3.1, 0);
  const s1Lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xd97706, emissiveIntensity: 0.7 }),
  );
  s1Lamp.position.set(0, 4.15, 0);
  sign1Group.add(s1PoleL, s1PoleR, s1Board, s1Lamp);
  cityGroup.add(sign1Group);

  // Signboard 2: Jungle Exit Archway Gate at z = 166
  const gateGroup = new THREE.Group();
  gateGroup.position.set(EXIT_GATE_POS.x, 0.85, EXIT_GATE_POS.z);
  const gPoleL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 5.4, 12), postMat);
  gPoleL.position.set(-4.8, 2.7, 0);
  gPoleL.castShadow = true;
  const gPoleR = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 5.4, 12), postMat);
  gPoleR.position.set(4.8, 2.7, 0);
  gPoleR.castShadow = true;
  const gBeam = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.45, 0.45), postMat);
  gBeam.position.set(0, 5.1, 0);
  const gBoard = makeSignBoard('പുറത്തേക്കുള്ള വഴി · നഗരം', 'നഗരത്തിലേക്ക് സ്വാഗതം (CITY →)', '#1e293b', '#fde047', '#38bdf8', 7.4, 2.1);
  gBoard.position.set(0, 4.9, 0);
  gateGroup.add(gPoleL, gPoleR, gBeam, gBoard);
  cityGroup.add(gateGroup);

  // 2. Paved City Asphalt Road Grid + Sidewalks + River Bridges + Streetlights
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltRoadMap,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.9,
    metalness: 0.06,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.86,
    metalness: 0.04,
  });

  // Main N-S Boulevard (x = 28, z = 186..356)
  const mainAve = new THREE.Mesh(new THREE.BoxGeometry(12, 0.08, 172), roadMat);
  mainAve.position.set(28, cityY + 0.03, 272);
  mainAve.receiveShadow = true;
  cityGroup.add(mainAve);

  // Sidewalks flanking Main Ave
  [20.4, 35.6].forEach((sx) => {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 172), sidewalkMat);
    sw.position.set(sx, cityY + 0.05, 272);
    sw.receiveShadow = true;
    cityGroup.add(sw);
  });

  // West N-S Avenue (x = -46, z = 200..350)
  const westAve = new THREE.Mesh(new THREE.BoxGeometry(11, 0.08, 152), roadMat);
  westAve.position.set(-46, cityY + 0.03, 276);
  westAve.receiveShadow = true;
  cityGroup.add(westAve);

  [-53.0, -39.0].forEach((sx) => {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.14, 152), sidewalkMat);
    sw.position.set(sx, cityY + 0.05, 276);
    sw.receiveShadow = true;
    cityGroup.add(sw);
  });

  // Two East-West Cross Avenues (z = 248 and z = 308) with Concrete River Bridges
  const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.4, roughness: 0.4 });
  [248, 308].forEach((cz) => {
    const roadEast = new THREE.Mesh(new THREE.BoxGeometry(118, 0.09, 12), roadMat);
    roadEast.position.set(77, cityY + 0.04, cz);
    roadEast.receiveShadow = true;

    const roadWest = new THREE.Mesh(new THREE.BoxGeometry(118, 0.09, 12), roadMat);
    roadWest.position.set(-77, cityY + 0.04, cz);
    roadWest.receiveShadow = true;

    // Concrete Bridge over River (x = -18..18)
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(36, 0.5, 13.4), bridgeMat);
    bridgeDeck.position.set(0, cityY + 0.3, cz);
    bridgeDeck.castShadow = true;
    bridgeDeck.receiveShadow = true;

    const railN = new THREE.Mesh(new THREE.BoxGeometry(36, 0.9, 0.25), railMat);
    railN.position.set(0, cityY + 1.0, cz - 6.4);
    const railS = new THREE.Mesh(new THREE.BoxGeometry(36, 0.9, 0.25), railMat);
    railS.position.set(0, cityY + 1.0, cz + 6.4);

    // Sidewalks along cross road
    const swN = new THREE.Mesh(new THREE.BoxGeometry(272, 0.14, 2.8), sidewalkMat);
    swN.position.set(0, cityY + 0.05, cz - 7.4);
    const swS = new THREE.Mesh(new THREE.BoxGeometry(272, 0.14, 2.8), sidewalkMat);
    swS.position.set(0, cityY + 0.05, cz + 7.4);

    cityGroup.add(roadEast, roadWest, bridgeDeck, railN, railS, swN, swS);
  });

  // Glowing HDR Emissive City Streetlights
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xf3e8bc,
    emissive: 0xd4b04a,
    emissiveIntensity: 0.85,
    roughness: 0.45,
  });
  const lampCoords: [number, number][] = [
    [35.2, 200], [35.2, 232], [35.2, 260], [35.2, 294], [35.2, 332],
    [20.8, 214], [20.8, 274], [20.8, 324],
    [-39.2, 216], [-39.2, 272], [-39.2, 326],
    [82, 241], [116, 241], [-82, 241], [82, 301], [-82, 301],
  ];
  lampCoords.forEach(([lx, lz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 6.2, 8), lampPoleMat);
    pole.position.set(lx, cityY + 3.1, lz);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.1), lampPoleMat);
    arm.position.set(lx > 28 || lx < -46 ? lx - 0.5 : lx + 0.5, cityY + 6.1, lz);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), lampBulbMat);
    bulb.position.set(lx > 28 || lx < -46 ? lx - 0.95 : lx + 0.95, cityY + 5.95, lz);
    cityGroup.add(pole, arm, bulb);
  });

  // Painted White Zebra Crossings, Stop Lines & 3-Lamp Working Traffic Signal Poles at (28, 248) & (28, 308)
  const stripeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.85 });
  const trafficSignals: TrafficSignalSet = {
    nsRed: [],
    nsYellow: [],
    nsGreen: [],
    ewRed: [],
    ewYellow: [],
    ewGreen: [],
    stateNS: 'green',
    stateEW: 'red',
  };
  const makeLampMat = (col: number) =>
    new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.08,
      roughness: 0.35,
    });
  const addSignalPole = (px: number, pz: number, rotY: number, axisGroup: 'ns' | 'ew') => {
    const sg = new THREE.Group();
    sg.position.set(px, cityY, pz);
    sg.rotation.y = rotY;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 5.4, 8), lampPoleMat);
    pole.position.y = 2.7;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 0.1), lampPoleMat);
    arm.position.set(0.9, 5.1, 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.24, 0.28), lampPoleMat);
    box.position.set(1.7, 4.9, 0);
    const rMat = makeLampMat(0xef4444);
    const yMat = makeLampMat(0xf59e0b);
    const gMat = makeLampMat(0x22c55e);
    const rLamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), rMat);
    rLamp.position.set(1.7, 5.28, 0.14);
    const yLamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), yMat);
    yLamp.position.set(1.7, 4.9, 0.14);
    const gLamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), gMat);
    gLamp.position.set(1.7, 4.52, 0.14);
    const rBack = rLamp.clone();
    rBack.position.z = -0.14;
    const yBack = yLamp.clone();
    yBack.position.z = -0.14;
    const gBack = gLamp.clone();
    gBack.position.z = -0.14;
    sg.add(pole, arm, box, rLamp, yLamp, gLamp, rBack, yBack, gBack);
    cityGroup.add(sg);
    if (axisGroup === 'ns') {
      trafficSignals.nsRed.push(rMat);
      trafficSignals.nsYellow.push(yMat);
      trafficSignals.nsGreen.push(gMat);
    } else {
      trafficSignals.ewRed.push(rMat);
      trafficSignals.ewYellow.push(yMat);
      trafficSignals.ewGreen.push(gMat);
    }
  };

  [248, 308].forEach((cz) => {
    // Zebra stripes across Main Ave north & south of intersection
    [cz - 7.8, cz + 7.8].forEach((zz) => {
      for (let s = -4.5; s <= 4.5; s += 1.5) {
        const zBar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.025, 2.8), stripeWhiteMat);
        zBar.position.set(28 + s, cityY + 0.088, zz);
        cityGroup.add(zBar);
      }
    });
    // Zebra stripes across Cross Road east & west of intersection
    [28 - 7.8, 28 + 7.8].forEach((zx) => {
      for (let s = -4.5; s <= 4.5; s += 1.5) {
        const zBar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.025, 0.75), stripeWhiteMat);
        zBar.position.set(zx, cityY + 0.095, cz + s);
        cityGroup.add(zBar);
      }
    });
    // Stop lines
    const stN = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.03, 0.35), stripeWhiteMat);
    stN.position.set(25.2, cityY + 0.09, cz - 9.8);
    const stS = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.03, 0.35), stripeWhiteMat);
    stS.position.set(30.8, cityY + 0.09, cz + 9.8);
    const stW = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.03, 5.2), stripeWhiteMat);
    stW.position.set(28 - 9.8, cityY + 0.098, cz + 2.8);
    const stE = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.03, 5.2), stripeWhiteMat);
    stE.position.set(28 + 9.8, cityY + 0.098, cz - 2.8);
    cityGroup.add(stN, stS, stW, stE);

    // 4 Corner Signals
    addSignalPole(21.4, cz - 7.2, 0, 'ns');
    addSignalPole(34.6, cz + 7.2, Math.PI, 'ns');
    addSignalPole(21.4, cz + 7.2, Math.PI / 2, 'ew');
    addSignalPole(34.6, cz - 7.2, -Math.PI / 2, 'ew');
  });

  // Kerala Roadside Bus Stop Shelter ("ബസ് സ്റ്റോപ്പ്") near Main Ave x=36, z=232
  const bsGrp = new THREE.Group();
  bsGrp.position.set(36.2, cityY, 232);
  const bsRoof = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 6.8), new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.65 }));
  bsRoof.position.y = 3.05;
  bsRoof.castShadow = true;
  const bsBack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.5, 6.4), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 }));
  bsBack.position.set(1.05, 1.35, 0);
  const bsBench = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.44, 5.4), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6 }));
  bsBench.position.set(0.6, 0.35, 0);
  const bsBoard = makeSignBoard('ബസ് സ്റ്റോപ്പ്', 'BUS STOP', '#065f46', '#fef08a', '#34d399', 2.8, 0.9);
  bsBoard.rotation.y = -Math.PI / 2;
  bsBoard.position.set(-1.12, 3.35, 0);
  [[-0.9, -2.9], [-0.9, 2.9], [0.95, -2.9], [0.95, 2.9]].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.0, 8), lampPoleMat);
    post.position.set(px, 1.5, pz);
    bsGrp.add(post);
  });
  bsGrp.add(bsRoof, bsBack, bsBench, bsBoard);
  cityGroup.add(bsGrp);

  // 3. Many Multi-Story Apartment Flats (ഒരുപാടു ഫ്ലാറ്റ് വീട്)
  const flatSpecs: { x: number; z: number; w: number; d: number; floors: number; color: number }[] = [
    { x: 96, z: 214, w: 15, d: 14, floors: 6, color: 0xe2d5c3 },
    { x: 120, z: 222, w: 16, d: 15, floors: 7, color: 0xcbd5e1 },
    { x: 76, z: 274, w: 15, d: 13, floors: 5, color: 0xfde68a },
    { x: 108, z: 276, w: 18, d: 15, floors: 8, color: 0xd6d3d1 },
    { x: 74, z: 334, w: 16, d: 14, floors: 6, color: 0xfecaca },
    { x: 108, z: 334, w: 18, d: 16, floors: 7, color: 0xbfdbfe },
    { x: -29, z: 218, w: 11, d: 14, floors: 5, color: 0xfed7aa },
    { x: -29, z: 278, w: 11, d: 14, floors: 6, color: 0xe2e8f0 },
    { x: -29, z: 332, w: 11, d: 14, floors: 5, color: 0xd9f99d },
    { x: -74, z: 218, w: 16, d: 14, floors: 6, color: 0xfde68a },
    { x: -108, z: 222, w: 18, d: 16, floors: 8, color: 0xcbd5e1 },
    { x: -74, z: 278, w: 16, d: 14, floors: 7, color: 0xe9d5ff },
    { x: -108, z: 280, w: 18, d: 16, floors: 6, color: 0xfecdd3 },
    { x: -82, z: 334, w: 18, d: 15, floors: 7, color: 0xbae6fd },
  ];

  const roofCapMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.88 });
  const balconyMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.82, metalness: 0.12 });
  const trimConcreteMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.86 });
  const railingMat = new THREE.MeshStandardMaterial({ color: 0x2a313a, roughness: 0.65, metalness: 0.4 });
  const glassBalconyMat = new THREE.MeshPhysicalMaterial({ color: 0x334155, transparent: true, opacity: 0.48, roughness: 0.18, metalness: 0.2 });
  const terracottaAccentMat = new THREE.MeshStandardMaterial({ color: 0x9a4b2c, roughness: 0.84 });
  const louverWoodMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.78 });
  const tankBlackMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.72, metalness: 0.08 });
  const awningMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78 });
  const acUnitMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.75 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x525d6b, roughness: 0.65, metalness: 0.35 });
  const lobbyDoorMat = new THREE.MeshStandardMaterial({ color: 0x1a2430, roughness: 0.38, metalness: 0.3 });
  const compoundWallMat = new THREE.MeshStandardMaterial({ color: 0xc8c0b2, roughness: 0.9 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.7, metalness: 0.2 });
  const potMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 });
  const plantMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.9 });
  const solarMat = new THREE.MeshPhysicalMaterial({ color: 0x0f2544, metalness: 0.7, roughness: 0.22, clearcoat: 0.65 });
  const laundryColors = [0xef4444, 0xf8fafc, 0x38bdf8, 0xfacc15];
  const shopLabels = [
    ['മെഡിക്കൽ സ്റ്റോർ', 'MEDICALS', '#065f46'],
    ['ബേക്കറി', 'BAKERY', '#7c2d12'],
    ['സൂപ്പർമാർക്കറ്റ്', 'SUPERMARKET', '#1e3a8a'],
    ['ഫ്രൂട്ട്സ് & വെജ്', 'FRESH', '#365314'],
    ['സ്റ്റേഷനറി', 'BOOKS & MORE', '#581c87'],
    ['ജ്യൂസ് കട', 'COOLBAR', '#9a3412'],
  ];

  flatSpecs.forEach((f, idx) => {
    const floorH = 3.4;
    const h = f.floors * floorH;
    const grp = new THREE.Group();
    grp.position.set(f.x, cityY, f.z);

    const mat = new THREE.MeshStandardMaterial({
      color: f.color,
      map: textures.flatFacadeMap,
      roughness: 0.88,
      metalness: 0.02,
    });
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(f.w, h, f.d), mat);
    bldg.position.y = h / 2;
    bldg.castShadow = true;
    bldg.receiveShadow = true;
    grp.add(bldg);

    // Ground-floor architectural plinth, entrance steps, canopy & pillars
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(f.w + 0.65, 0.52, f.d + 0.65), roofCapMat);
    plinth.position.y = 0.26;
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 1.4), trimConcreteMat);
    step1.position.set(0, 0.09, f.d / 2 + 0.85);
    const podiumLedge = new THREE.Mesh(new THREE.BoxGeometry(f.w + 0.96, 0.34, f.d + 0.96), trimConcreteMat);
    podiumLedge.position.y = floorH;
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.85, 0.24), lobbyDoorMat);
    door.position.set(0, 1.45, f.d / 2 + 0.08);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.2, 2.2), idx % 2 === 0 ? terracottaAccentMat : awningMat);
    canopy.position.set(0, 3.06, f.d / 2 + 1.05);
    const pillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 3.0, 8), trimConcreteMat);
    pillarL.position.set(-2.05, 1.5, f.d / 2 + 1.85);
    const pillarR = pillarL.clone();
    pillarR.position.x = 2.05;
    // Vertical terracotta/brick cladding accent column
    const cladding = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, h + 1.2, 0.38),
      idx % 3 === 0 ? terracottaAccentMat : balconyMat,
    );
    cladding.position.set(idx % 2 === 0 ? -f.w * 0.26 : f.w * 0.26, h / 2 + 0.6, f.d / 2 + 0.16);
    // Rainwater PVC downpipes along front corners
    [-f.w / 2 - 0.06, f.w / 2 + 0.06].forEach((px) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, h, 8), pipeMat);
      pipe.position.set(px, h / 2, f.d / 2 + 0.08);
      grp.add(pipe);
    });
    grp.add(plinth, step1, podiumLedge, door, canopy, pillarL, pillarR, cladding);

    // Ground-floor commercial shops with Malayalam signboards beside the lobby entrance
    [-f.w * 0.3, f.w * 0.3].forEach((sx, si) => {
      if (Math.abs(sx) > 3.2) {
        const shutter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.45, 0.14), shutterMat);
        shutter.position.set(sx, 1.35, f.d / 2 + 0.06);
        const shopAwning = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.12, 1.05), awningMat);
        shopAwning.position.set(sx, 2.75, f.d / 2 + 0.5);
        shopAwning.rotation.x = 0.18;
        const sl = shopLabels[(idx + si) % shopLabels.length];
        const sBoard = makeSignBoard(sl[0], sl[1], sl[2], '#fef08a', '#fbbf24', 3.2, 0.68);
        sBoard.position.set(sx, 3.02, f.d / 2 + 0.25);
        grp.add(shutter, shopAwning, sBoard);
      }
    });

    // Wood privacy louver strip flanking stairwell
    const louverX = idx % 2 === 0 ? -f.w * 0.26 : f.w * 0.26;
    for (let lv = 0; lv < f.floors - 1; lv++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.22), louverWoodMat);
      louver.position.set(louverX, 2.4 + lv * floorH, f.d / 2 + 0.42);
      grp.add(louver);
    }

    for (let fl = 1; fl < f.floors; fl++) {
      const fy = fl * floorH;
      const band = new THREE.Mesh(new THREE.BoxGeometry(f.w + 0.28, 0.2, f.d + 0.28), trimConcreteMat);
      band.position.y = fy;
      grp.add(band);

      // Projecting balconies with alternating glass / metal railings, potted plants & laundry
      const bX = idx % 2 === 0 ? f.w * 0.22 : -f.w * 0.22;
      const bSlab = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 1.55), trimConcreteMat);
      bSlab.position.set(bX, fy + 0.08, f.d / 2 + 0.75);
      const bRail = new THREE.Mesh(
        new THREE.BoxGeometry(4.3, 0.96, 0.08),
        (fl + idx) % 2 === 0 ? glassBalconyMat : railingMat,
      );
      bRail.position.set(bX, fy + 0.62, f.d / 2 + 1.46);
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.07, 0.14), railingMat);
      topBar.position.set(bX, fy + 1.12, f.d / 2 + 1.46);
      const bSideL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.96, 1.42), railingMat);
      bSideL.position.set(bX - 2.12, fy + 0.62, f.d / 2 + 0.75);
      const bSideR = bSideL.clone();
      bSideR.position.x = bX + 2.12;
      // Terracotta balcony planter + foliage
      if ((fl + idx) % 2 === 0) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.28, 8), potMat);
        pot.position.set(bX + 1.45, fy + 0.28, f.d / 2 + 1.05);
        const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), plantMat);
        shrub.position.set(bX + 1.45, fy + 0.56, f.d / 2 + 1.05);
        grp.add(pot, shrub);
      }
      // Subtle hanging laundry towel on occasional residential balcony
      if ((fl + idx) % 3 === 1) {
        const cloth = new THREE.Mesh(
          new THREE.BoxGeometry(0.75, 0.62, 0.03),
          new THREE.MeshStandardMaterial({ color: laundryColors[(fl + idx) % laundryColors.length], roughness: 0.92 }),
        );
        cloth.position.set(bX - 1.0, fy + 1.5, f.d / 2 + 1.12);
        grp.add(cloth);
      }
      const chajja = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.12, 0.74), awningMat);
      chajja.position.set(-bX, fy + 2.45, f.d / 2 + 0.36);
      const acBox = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.58, 0.38), acUnitMat);
      acBox.position.set(bX > 0 ? f.w / 2 + 0.18 : -f.w / 2 - 0.18, fy + 1.35, -1.8 + (fl % 3) * 2.2);
      grp.add(bSlab, bRail, topBar, bSideL, bSideR, chajja, acBox);
    }

    // Authentic Rooftop: parapet wall, mumty stair room, solar panels, twin Sintex tanks, satellite dish & mast
    const parapetN = new THREE.Mesh(new THREE.BoxGeometry(f.w + 0.5, 0.98, 0.36), roofCapMat);
    parapetN.position.set(0, h + 0.49, -f.d / 2);
    const parapetS = parapetN.clone();
    parapetS.position.z = f.d / 2;
    const parapetE = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.98, f.d + 0.5), roofCapMat);
    parapetE.position.set(f.w / 2, h + 0.49, 0);
    const parapetW = parapetE.clone();
    parapetW.position.x = -f.w / 2;

    const mumty = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.75, 3.6), idx % 2 === 0 ? trimConcreteMat : terracottaAccentMat);
    mumty.position.set(f.w * 0.22, h + 1.38, -f.d * 0.18);
    mumty.castShadow = true;
    const tank1 = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.55, 12), tankBlackMat);
    tank1.position.set(-f.w * 0.22, h + 0.8, 0.5);
    const tank2 = tank1.clone();
    tank2.position.set(-f.w * 0.22 + 2.0, h + 0.8, 0.5);
    const solarPanel = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 2.2), solarMat);
    solarPanel.position.set(-f.w * 0.18, h + 0.55, -f.d * 0.22);
    solarPanel.rotation.x = 0.24;
    const dish = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.22, 12), acUnitMat);
    dish.position.set(f.w * 0.28, h + 3.05, f.d * 0.15);
    dish.rotation.x = -0.8;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 4.0, 6), railingMat);
    mast.position.set(f.w * 0.22, h + 4.5, -f.d * 0.18);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    );
    beacon.position.set(f.w * 0.22, h + 6.55, -f.d * 0.18);

    // Compound wall & gate pillars around plot
    const cwL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.2, f.d + 2.4), compoundWallMat);
    cwL.position.set(-f.w / 2 - 1.2, 0.6, 0);
    const cwR = cwL.clone();
    cwR.position.x = f.w / 2 + 1.2;
    const gatePL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.65, 0.55), terracottaAccentMat);
    gatePL.position.set(-2.9, 0.82, f.d / 2 + 1.6);
    const gatePR = gatePL.clone();
    gatePR.position.x = 2.9;

    grp.add(
      parapetN,
      parapetS,
      parapetE,
      parapetW,
      mumty,
      tank1,
      tank2,
      solarPanel,
      dish,
      mast,
      beacon,
      cwL,
      cwR,
      gatePL,
      gatePR,
    );
    cityGroup.add(grp);

    wallColliders.push({
      minX: f.x - f.w / 2,
      maxX: f.x + f.w / 2,
      minZ: f.z - f.d / 2,
      maxZ: f.z + f.d / 2,
    });
  });

  // 4. OUR WALK-IN MULTI-ROOM BUNGALOW ("നമ്മുടെ വീട്") at (x: 52..76, z: 208..228)
  const floorY = cityY + 0.2;
  const bGroup = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf8f3e8, roughness: 0.78 });
  const accentWallMat = new THREE.MeshStandardMaterial({ color: 0xd9c7ad, roughness: 0.74 });
  const bathTileMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    map: textures.tileFloorMap,
    roughness: 0.28,
    metalness: 0.08,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.tileFloorMap,
    roughness: 0.36,
    metalness: 0.06,
  });
  const woodMat = new THREE.MeshPhysicalMaterial({
    map: textures.woodPlankMap,
    normalMap: textures.woodPlankNormal,
    roughness: 0.45,
    clearcoat: 0.4,
  });

  // Main Bungalow Floor Platform + Veranda Steps
  const bFloor = new THREE.Mesh(new THREE.BoxGeometry(24.4, 0.24, 20.4), floorMat);
  bFloor.position.set(64, floorY - 0.12, 218);
  bFloor.receiveShadow = true;
  bGroup.add(bFloor);

  // Veranda entrance ramp/porch at x = 49..52, z = 214..222
  const porch = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.18, 7.6), sidewalkMat);
  porch.position.set(50.3, cityY + 0.09, 218);
  porch.receiveShadow = true;
  bGroup.add(porch);

  // Home Name Signboard at front garden gate
  const homeSignGrp = new THREE.Group();
  homeSignGrp.position.set(42.5, cityY, 212);
  homeSignGrp.rotation.y = -Math.PI / 2;
  const hsPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.8, 8), postMat);
  hsPole.position.y = 1.4;
  const hsBoard = makeSignBoard('നമ്മുടെ വീട് (ബംഗ്ലാവ്)', 'OUR HOME · അകത്തു കയറാം', '#7c2d12', '#fef08a', '#fb923c', 3.8, 1.45);
  hsBoard.position.y = 2.6;
  homeSignGrp.add(hsPole, hsBoard);
  bGroup.add(homeSignGrp);

  // Helper to add solid bungalow wall segment + matching collider
  const wallH = 3.8;
  const addWall = (minX: number, maxX: number, minZ: number, maxZ: number, mat = wallMat) => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), mat);
    mesh.position.set((minX + maxX) / 2, floorY + wallH / 2, (minZ + maxZ) / 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bGroup.add(mesh);
    wallColliders.push({ minX, maxX, minZ, maxZ });
  };

  // Outer perimeter walls (with 3.6m front doorway at x=52, z=216.2..219.8)
  addWall(51.8, 52.2, 208.0, 216.2);
  addWall(51.8, 52.2, 219.8, 228.0);
  addWall(75.8, 76.2, 208.0, 228.0);
  addWall(52.0, 76.0, 207.8, 208.2);
  addWall(52.0, 76.0, 227.8, 228.2);

  // Partition between Living/Bath/Kitchen (x < 64) and Two Bedrooms (x > 64) with doorways!
  addWall(63.8, 64.2, 208.0, 211.6, accentWallMat);
  // Doorway to Guest Bedroom: z = 211.6..214.4
  addWall(63.8, 64.2, 214.4, 223.4, accentWallMat);
  // Doorway to Master Bedroom: z = 223.4..226.4
  addWall(63.8, 64.2, 226.4, 228.0, accentWallMat);

  // Divider between Master Bedroom (z >= 218) and Guest Bedroom (z < 218)
  addWall(64.2, 75.8, 217.8, 218.2, accentWallMat);

  // Kitchen/Dining & Bathroom divider along z = 214 (wide open archway x = 54.6..58.6 for Kitchen, doorway x = 60.8..63.2 for Bathroom)
  addWall(52.2, 54.6, 213.8, 214.2, accentWallMat);
  addWall(58.6, 60.8, 213.8, 214.2, accentWallMat);
  // Vertical divider between Kitchen (x < 60) and Bathroom (x = 60..64)
  addWall(59.8, 60.2, 208.2, 213.8, bathTileMat);

  // Sloped Terracotta Bungalow Roof Group (hidden automatically when player is indoors!)
  const bungalowRoof = new THREE.Group();
  const roofTileMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.72 });
  const roofPitchL = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.35, 22.6), roofTileMat);
  roofPitchL.position.set(57.8, floorY + wallH + 1.5, 218);
  roofPitchL.rotation.z = 0.28;
  roofPitchL.castShadow = true;
  const roofPitchR = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.35, 22.6), roofTileMat);
  roofPitchR.position.set(70.2, floorY + wallH + 1.5, 218);
  roofPitchR.rotation.z = -0.28;
  roofPitchR.castShadow = true;
  const ceilingTrim = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.22, 20.6), wallMat);
  ceilingTrim.position.set(64, floorY + wallH + 0.1, 218);
  bungalowRoof.add(roofPitchL, roofPitchR, ceilingTrim);
  bGroup.add(bungalowRoof);

  // --- Furniture inside Living Room ---
  // Sofa + Chairs
  const sofaMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.85 });
  const sofa = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 3.8), sofaMat);
  sofa.position.set(55.2, floorY + 0.42, 221.2);
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.75, 3.8), sofaMat);
  sofaBack.position.set(54.6, floorY + 0.95, 221.2);
  bGroup.add(sofa, sofaBack);
  seats.push({ x: 55.3, y: floorY, z: 221.2, rotY: Math.PI / 2, kind: 'chair', label: 'സോഫയിൽ ഇരിക്കുക' });

  const addArmchair = (cx: number, cz: number, rotY: number) => {
    const ch = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.9), sofaMat);
    seat.position.y = 0.28;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.65, 0.2), sofaMat);
    back.position.set(0, 0.65, -0.35);
    ch.add(seat, back);
    ch.position.set(cx, floorY, cz);
    ch.rotation.y = rotY;
    bGroup.add(ch);
    seats.push({ x: cx, y: floorY, z: cz, rotY, kind: 'chair', label: 'കസേരയിൽ ഇരിക്കുക' });
  };
  addArmchair(58.5, 224.8, Math.PI);
  addArmchair(56.5, 210.8, 0);

  // Coffee Table
  const cTable = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.48, 2.2), woodMat);
  cTable.position.set(58.2, floorY + 0.24, 221.2);
  bGroup.add(cTable);

  // Large Glowing 3D TV + Stand mounted on x = 63.2 wall facing West
  const tvStand = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.75, 3.4), woodMat);
  tvStand.position.set(63.2, floorY + 0.38, 221.2);
  const tvFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 1.45, 2.65),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.5 }),
  );
  tvFrame.position.set(63.45, floorY + 1.65, 221.2);
  const tvScreenMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0e7490,
    emissiveIntensity: 0.9,
    roughness: 0.35,
  });
  const tvScreenMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.42, 1.25), tvScreenMat);
  tvScreenMesh.rotation.y = -Math.PI / 2;
  tvScreenMesh.position.set(63.36, floorY + 1.65, 221.2);
  const tvLight = new THREE.PointLight(0x7dd3fc, 2.2, 10);
  tvLight.position.set(62.2, floorY + 1.7, 221.2);
  bGroup.add(tvStand, tvFrame, tvScreenMesh, tvLight);

  // Living Room warm chandelier light
  const livingLight = new THREE.PointLight(0xf2d79f, 3.6, 14);
  livingLight.position.set(58, floorY + 3.2, 221);
  bGroup.add(livingLight);

  // --- Furniture inside Master Bedroom & Bedroom 2 (കട്ടിൽ, കസേര, Wardrobe) ---
  const addBungalowBed = (bx: number, bz: number, blanketColor: number, rotY: number) => {
    const bed = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.42, 3.1), woodMat);
    frame.position.y = 0.26;
    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.24, 2.9),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 }),
    );
    mattress.position.y = 0.56;
    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(2.12, 0.26, 1.85),
      new THREE.MeshStandardMaterial({ color: blanketColor, roughness: 0.82 }),
    );
    blanket.position.set(0, 0.57, 0.45);
    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.16, 0.55),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 }),
    );
    pillow.position.set(0, 0.72, -1.05);
    const headBoard = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.15, 0.16), woodMat);
    headBoard.position.set(0, 0.65, -1.52);
    bed.add(frame, mattress, blanket, pillow, headBoard);
    bed.position.set(bx, floorY, bz);
    bed.rotation.y = rotY;
    bGroup.add(bed);
    seats.push({ x: bx, y: floorY, z: bz, rotY, kind: 'bed', label: 'ബംഗ്ലാവ് കട്ടിലിൽ കിടക്കുക' });
  };

  addBungalowBed(71.6, 223.8, 0x0f766e, 0);
  addBungalowBed(71.6, 212.4, 0x7c2d12, 0);
  addArmchair(66.8, 220.4, Math.PI / 2);

  const bedLight1 = new THREE.PointLight(0xf0cba4, 2.6, 12);
  bedLight1.position.set(70, floorY + 3.1, 223);
  const bedLight2 = new THREE.PointLight(0xf0cba4, 2.4, 12);
  bedLight2.position.set(70, floorY + 3.1, 213);
  bGroup.add(bedLight1, bedLight2);

  // --- Kitchen & Dining ---
  const dTable = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.82, 1.4), woodMat);
  dTable.position.set(56.5, floorY + 0.41, 211.8);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.95, 1.0), accentWallMat);
  counter.position.set(54.8, floorY + 0.48, 208.9);
  const fridge = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 2.2, 0.95),
    new THREE.MeshPhysicalMaterial({ color: 0x8b95a3, metalness: 0.25, roughness: 0.48, clearcoat: 0.2 }),
  );
  fridge.position.set(58.4, floorY + 1.1, 208.9);
  bGroup.add(dTable, counter, fridge);

  // --- Bathroom (ബാത്‌റൂം: Ceramic tiles, Toilet, Washbasin & Mirror, Shower) ---
  const bathFloor = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.04, 5.6), bathTileMat);
  bathFloor.position.set(62.0, floorY + 0.02, 211.0);
  const ceramicMat = new THREE.MeshPhysicalMaterial({ color: 0xeaecef, roughness: 0.42, clearcoat: 0.22 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xbac3cd, metalness: 0.65, roughness: 0.38 });
  // Toilet
  const toiletBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.46, 12), ceramicMat);
  toiletBase.position.set(63.1, floorY + 0.23, 209.2);
  const toiletTank = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.24), ceramicMat);
  toiletTank.position.set(63.1, floorY + 0.62, 208.7);
  // Sink + Mirror
  const sinkBowl = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.22, 0.55), ceramicMat);
  sinkBowl.position.set(61.1, floorY + 0.95, 208.8);
  const mirror = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 1.0, 0.06),
    new THREE.MeshPhysicalMaterial({ color: 0xbcd4dc, metalness: 0.55, roughness: 0.24, clearcoat: 0.3 }),
  );
  mirror.position.set(61.1, floorY + 1.8, 208.42);
  // Glass Shower Stall + Showerhead
  const showerGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 2.2, 1.5),
    new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.36, roughness: 0.26 }),
  );
  showerGlass.position.set(62.2, floorY + 1.1, 211.8);
  const showerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.06, 0.12, 12), chromeMat);
  showerHead.position.set(63.2, floorY + 2.35, 212.1);
  const bathLight = new THREE.PointLight(0xd8ebf5, 2.6, 8);
  bathLight.position.set(62.0, floorY + 3.2, 211.0);
  bGroup.add(bathFloor, toiletBase, toiletTank, sinkBowl, mirror, showerGlass, showerHead, bathLight);

  cityGroup.add(bGroup);

  // 5. ROADSIDE CHAYAKADA ("ചായക്കട") at (43, 268) facing -X toward Main Ave
  const chayaGroup = new THREE.Group();
  chayaGroup.position.set(CHAYAKADA_POS.x, cityY, CHAYAKADA_POS.z);
  const chayaDeck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.18, 7.6), sidewalkMat);
  chayaDeck.position.y = 0.09;
  const chayaBack = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.3, 7.2), accentWallMat);
  chayaBack.position.set(3.3, 1.65, 0);
  const chayaRoof = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.2, 8.0), roofTileMat);
  chayaRoof.position.set(0, 3.45, 0);
  chayaRoof.rotation.z = 0.12;
  const chayaCounter = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.05, 5.2), woodMat);
  chayaCounter.position.set(-1.6, 0.55, 0);
  const samovar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.36, 0.85, 14),
    new THREE.MeshPhysicalMaterial({ color: 0xfbbf24, metalness: 0.82, roughness: 0.22, clearcoat: 0.8 }),
  );
  samovar.position.set(-1.6, 1.45, -1.2);
  const chayaSign = makeSignBoard('ചായക്കട · CHAYAKADA', 'ചൂട് ചായ & കടി', '#78350f', '#fef08a', '#fb923c', 4.6, 1.35);
  chayaSign.rotation.y = -Math.PI / 2;
  chayaSign.position.set(-3.95, 3.65, 0);
  const chayaLight = new THREE.PointLight(0xf5b942, 3.4, 11);
  chayaLight.position.set(-1.5, 2.9, 0);
  // Roadside bench seat outside Chayakada
  const cBench = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.45, 3.0), woodMat);
  cBench.position.set(-3.2, 0.25, 1.25);
  chayaGroup.add(chayaDeck, chayaBack, chayaRoof, chayaCounter, samovar, chayaSign, chayaLight, cBench);

  // --- Chayakada Living Scene: Old Tea-Maker, Tea Server, & Newspaper Reader ---
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xc8d0d8, roughness: 0.35, metalness: 0.72 });
  const teaLiquidMat = new THREE.MeshStandardMaterial({ color: 0xa15326, roughness: 0.42 });
  const thorthuMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.92 });
  const greyHairMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.88 });

  // 1) Old man inside Chayakada pouring stretched "meter tea" (വയസായ ചായക്കടക്കാരൻ)
  const teaMaker = createHumanRig(
    0xe8eaed,
    0xf5f5f4,
    false,
    textures.contactShadowTex,
    undefined,
    textures.humanFaceMap,
    'civilian',
    { skinNormal: textures.skinNormal, fabricNormal: textures.fabricNormal },
    0x9b6844,
  );
  teaMaker.group.position.set(0.35, 0.14, -1.05);
  teaMaker.group.rotation.y = -Math.PI / 2;
  // Grey hair overlay & classic Kerala mundu/thorthu towel on shoulder (fit to 1.78m real human)
  const greyHairCap = new THREE.Mesh(new THREE.SphereGeometry(0.122, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), greyHairMat);
  greyHairCap.scale.set(0.92, 1.12, 1.0);
  greyHairCap.position.set(0, 1.678, -0.012);
  const thorthu = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.36, 0.1), thorthuMat);
  thorthu.position.set(-0.14, 1.32, 0.08);
  thorthu.rotation.z = 0.22;
  teaMaker.group.add(greyHairCap, thorthu);

  const cupGeo = new THREE.CylinderGeometry(0.044, 0.036, 0.1, 10);
  const teaCupTop = new THREE.Mesh(cupGeo, steelMat);
  teaCupTop.position.set(0, -0.52, 0.055);
  teaMaker.rightArm.add(teaCupTop);
  const teaCupBottom = new THREE.Mesh(cupGeo, steelMat);
  teaCupBottom.position.set(0, -0.52, 0.055);
  teaMaker.leftArm.add(teaCupBottom);

  const teaStream = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.01, 0.48, 8), teaLiquidMat);
  teaStream.position.set(-0.42, 1.24, 0);
  teaMaker.group.add(teaStream);

  // Rising soft steam puff above the brass samovar
  const samovarSteam = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.36, depthWrite: false }),
  );
  samovarSteam.position.set(-1.6, 2.1, -1.2);
  chayaGroup.add(teaMaker.group, samovarSteam);

  // 2) Second worker serving hot tea on a tray to customers (ചായ കൊടുക്കുന്നയാൾ)
  const teaServer = createHumanRig(
    0x1e6091,
    0x272a30,
    false,
    textures.contactShadowTex,
    undefined,
    textures.humanFaceMap,
    'civilian',
    { skinNormal: textures.skinNormal, fabricNormal: textures.fabricNormal },
    0xa86f49,
  );
  teaServer.group.position.set(-2.25, 0.14, 0.0);
  teaServer.group.rotation.y = Math.PI;
  const serverTray = new THREE.Group();
  const trayPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.04, 14), steelMat);
  const glass1 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.14, 10), teaLiquidMat);
  glass1.position.set(-0.1, 0.09, 0.04);
  const glass2 = glass1.clone();
  glass2.position.set(0.1, 0.09, -0.04);
  serverTray.add(trayPlate, glass1, glass2);
  serverTray.position.set(0, 1.02, 0.42);
  teaServer.group.add(serverTray);
  chayaGroup.add(teaServer.group);

  // 3) Man sitting on the front bench reading a Malayalam Newspaper (പത്രം വായിച്ചിരിക്കുന്നയാൾ)
  const paperReader = createHumanRig(
    0x7c2d12,
    0xe5e5e0,
    false,
    textures.contactShadowTex,
    undefined,
    textures.humanFaceMap,
    'civilian',
    { skinNormal: textures.skinNormal, fabricNormal: textures.fabricNormal },
    0x9b6540,
  );
  paperReader.group.position.set(-3.25, -0.14, 0.92);
  paperReader.group.rotation.y = -Math.PI / 2;
  paperReader.leftLeg.rotation.x = -1.48;
  paperReader.rightLeg.rotation.x = -1.48;
  paperReader.leftArm.rotation.x = -1.18;
  paperReader.rightArm.rotation.x = -1.18;
  // Folded Malayalam Newspaper CanvasTexture
  const npCanvas = document.createElement('canvas');
  npCanvas.width = 256;
  npCanvas.height = 192;
  const npCtx = npCanvas.getContext('2d')!;
  npCtx.fillStyle = '#ece6d8';
  npCtx.fillRect(0, 0, 256, 192);
  npCtx.fillStyle = '#1f2937';
  npCtx.fillRect(10, 10, 236, 28);
  npCtx.fillStyle = '#fef3c7';
  npCtx.font = 'bold 16px "Noto Sans Malayalam", sans-serif';
  npCtx.textAlign = 'center';
  npCtx.fillText('കേരള ദിനപത്രം', 128, 30);
  npCtx.fillStyle = '#374151';
  for (let r = 0; r < 5; r++) {
    npCtx.fillRect(14, 52 + r * 24, 102, 10);
    npCtx.fillRect(132, 52 + r * 24, 110, 8);
  }
  npCtx.fillStyle = '#64748b';
  npCtx.fillRect(132, 116, 108, 60);
  const npTex = new THREE.CanvasTexture(npCanvas);
  npTex.colorSpace = THREE.SRGBColorSpace;
  signTextures.push(npTex);
  const npMat = new THREE.MeshStandardMaterial({ map: npTex, roughness: 0.92, side: THREE.DoubleSide });
  const newspaper = new THREE.Group();
  const npLeft = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.56), npMat);
  npLeft.position.set(-0.2, 0, 0.04);
  npLeft.rotation.y = 0.25;
  const npRight = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.56), npMat);
  npRight.position.set(0.2, 0, 0.04);
  npRight.rotation.y = -0.25;
  newspaper.add(npLeft, npRight);
  newspaper.position.set(0, 1.18, 0.44);
  newspaper.rotation.x = -0.25;
  paperReader.group.add(newspaper);
  chayaGroup.add(paperReader.group);

  // 4) Woman making golden Dosa on a hot cast-iron tava (ദോശ ചുടുന്ന പെണ്ണ്)
  const dosaWoman = createHumanRig(
    0xbe123c, // maroon Kerala saree/blouse
    0xfacc15, // kasavu gold drape border
    false,
    textures.contactShadowTex,
    undefined,
    textures.humanFaceMap,
    'civilian',
    { skinNormal: textures.skinNormal, fabricNormal: textures.fabricNormal },
    0xa56d47,
  );
  dosaWoman.group.scale.setScalar(0.95);
  dosaWoman.group.position.set(-0.25, 0.14, 1.85);
  dosaWoman.group.rotation.y = Math.PI;
  // Neat Kerala hair bun at back of head
  const bun = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 8, 7),
    new THREE.MeshStandardMaterial({ color: 0x16100e, roughness: 0.9 }),
  );
  bun.position.set(0, 1.63, -0.115);
  dosaWoman.group.add(bun);

  // Small concrete dosa stove counter + iron tava (ദോശക്കല്ല്)
  const dosaStove = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.86, 0.72),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 }),
  );
  dosaStove.position.set(-0.25, 0.56, 1.15);
  const burnerRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.3, 0.05, 16),
    new THREE.MeshStandardMaterial({ color: 0x18181b, emissive: 0xea580c, emissiveIntensity: 0.55, roughness: 0.6 }),
  );
  burnerRing.position.set(-0.25, 1.01, 1.15);
  const tava = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.28, 0.04, 18),
    new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.6, roughness: 0.38 }),
  );
  tava.position.set(-0.25, 1.05, 1.15);
  // Crisp thin golden Dosa on the hot tava
  const dosaMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.23, 0.23, 0.015, 18),
    new THREE.MeshStandardMaterial({ color: 0xd99b43, roughness: 0.78 }),
  );
  dosaMesh.position.set(-0.25, 1.08, 1.15);
  // Steel batter bowl beside tava
  const batterBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.14, 12), steelMat);
  batterBowl.position.set(0.08, 1.06, 1.24);
  const batterFill = new THREE.Mesh(
    new THREE.CylinderGeometry(0.125, 0.125, 0.02, 12),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }),
  );
  batterFill.position.set(0.08, 1.12, 1.24);
  // Spatula held in her right hand
  const dosaSpatula = new THREE.Mesh(
    new THREE.BoxGeometry(0.045, 0.44, 0.018),
    steelMat,
  );
  dosaSpatula.position.set(0, -0.5, 0.12);
  dosaSpatula.rotation.x = 0.65;
  dosaWoman.rightArm.add(dosaSpatula);

  // Soft rising steam puff from the hot dosa tava
  const dosaSteam = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  dosaSteam.position.set(-0.25, 1.28, 1.15);

  chayaGroup.add(dosaWoman.group, dosaStove, burnerRing, tava, dosaMesh, batterBowl, batterFill, dosaSteam);

  const chayaStaff: ChayaStaffRefs = {
    teaMaker,
    teaStream,
    teaCupTop,
    teaCupBottom,
    samovarSteam,
    teaServer,
    serverTray,
    paperReader,
    dosaWoman,
    dosaMesh,
    dosaSteam,
    dosaSpatula,
  };

  cityGroup.add(chayaGroup);
  wallColliders.push({ minX: CHAYAKADA_POS.x + 2.6, maxX: CHAYAKADA_POS.x + 3.6, minZ: CHAYAKADA_POS.z - 3.6, maxZ: CHAYAKADA_POS.z + 3.6 });
  wallColliders.push({ minX: CHAYAKADA_POS.x - 2.2, maxX: CHAYAKADA_POS.x - 1.0, minZ: CHAYAKADA_POS.z - 2.6, maxZ: CHAYAKADA_POS.z + 2.6 });
  seats.push({ x: CHAYAKADA_POS.x - 3.2, y: cityY, z: CHAYAKADA_POS.z + 2.05, rotY: -Math.PI / 2, kind: 'chair', label: 'ചായക്കട ബെഞ്ചിൽ ഇരിക്കുക' });

  // 6. ROADSIDE THUNIKADA ("തുണിക്കട") at (43, 286) facing -X toward Main Ave
  const thuniGroup = new THREE.Group();
  thuniGroup.position.set(THUNIKADA_POS.x, cityY, THUNIKADA_POS.z);
  const thuniDeck = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.18, 9.2), sidewalkMat);
  thuniDeck.position.y = 0.09;
  const thuniBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.8, 9.0), wallMat);
  thuniBack.position.set(3.8, 1.9, 0);
  const thuniSideN = new THREE.Mesh(new THREE.BoxGeometry(8.0, 3.8, 0.28), wallMat);
  thuniSideN.position.set(0, 1.9, -4.4);
  const thuniSideS = new THREE.Mesh(new THREE.BoxGeometry(8.0, 3.8, 0.28), wallMat);
  thuniSideS.position.set(0, 1.9, 4.4);
  const thuniRoof = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.25, 9.6), roofCapMat);
  thuniRoof.position.set(0, 3.9, 0);
  const thuniSign = makeSignBoard('തുണിക്കട · TEXTILES', 'സിൽക്സ് & റെഡിമെയ്ഡ്സ്', '#831843', '#fdf2f8', '#f472b6', 5.4, 1.45);
  thuniSign.rotation.y = -Math.PI / 2;
  thuniSign.position.set(-4.45, 3.95, 0);
  // Colorful hanging garments on display racks
  const garmentColors = [0xef4444, 0x3b82f6, 0xec4899, 0xfacc15, 0x10b981, 0xa855f7];
  garmentColors.forEach((col, i) => {
    const shirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 1.1, 0.58),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.72 }),
    );
    shirt.position.set(-2.4 + (i % 2) * 1.4, 1.85, -2.5 + i * 0.95);
    thuniGroup.add(shirt);
  });
  const thuniLight = new THREE.PointLight(0xeec0d8, 3.2, 12);
  thuniLight.position.set(-1.5, 3.2, 0);
  thuniGroup.add(thuniDeck, thuniBack, thuniSideN, thuniSideS, thuniRoof, thuniSign, thuniLight);
  cityGroup.add(thuniGroup);
  wallColliders.push({ minX: THUNIKADA_POS.x + 3.4, maxX: THUNIKADA_POS.x + 4.1, minZ: THUNIKADA_POS.z - 4.5, maxZ: THUNIKADA_POS.z + 4.5 });

  // 7. REALISTIC MULTI-PART BUSES, CARS, AUTO-RICKSHAWS & MOTORBIKES
  const tireGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.26, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.28, 14);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.3, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.92, metalness: 0.02 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa3af, roughness: 0.45, metalness: 0.65 });
  const trimBlackMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.72, metalness: 0.15 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf4f1de,
    emissive: 0xe6d39a,
    emissiveIntensity: 0.78,
    roughness: 0.35,
  });
  const indicatorMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    roughness: 0.4,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0x991b1b,
    emissiveIntensity: 0.72,
    roughness: 0.4,
  });
  const makeBrakeMat = () => taillightMat.clone();
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.28,
    metalness: 0.15,
    clearcoat: 0.28,
    clearcoatRoughness: 0.3,
    transparent: true,
    opacity: 0.84,
  });

  const makeWheelAssembly = (scaleX = 1, scaleYZ = 1): THREE.Group => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, wheelMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    const hub = new THREE.Mesh(hubGeo, trimBlackMat);
    wg.add(tire, rim, hub);
    wg.scale.set(scaleX, scaleYZ, scaleYZ);
    return wg;
  };

  const makeVehiclePaintMat = (color: number, roughness = 0.46) =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness,
      metalness: 0.18,
      clearcoat: 0.32,
      clearcoatRoughness: 0.35,
    });

  const createBus = (bodyColor: number, stripeColor = 0xf2f4f7): { group: THREE.Group; wheels: THREE.Mesh[]; brakeLights: THREE.MeshStandardMaterial[]; doorPivot: THREE.Group } => {
    const g = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const bMat = makeBrakeMat();
    const bodyMat = makeVehiclePaintMat(bodyColor, 0.48);
    const upperMat = makeVehiclePaintMat(stripeColor, 0.52);

    // Lower chassis & skirt + upper cabin
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.32, 7.95), trimBlackMat);
    chassis.position.y = 0.52;
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.56, 1.18, 8.15), bodyMat);
    lowerBody.position.y = 1.18;
    lowerBody.castShadow = true;
    const upperBody = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.3, 8.0), upperMat);
    upperBody.position.y = 2.4;
    upperBody.castShadow = true;
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.18, 7.82), upperMat);
    roofCap.position.y = 3.12;
    // Accent livery stripe
    const livery = new THREE.Mesh(new THREE.BoxGeometry(2.59, 0.24, 8.17), makeVehiclePaintMat(0xd97706, 0.5));
    livery.position.y = 1.72;
    // Roof AC unit & luggage rail
    const acBox = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.26, 2.2), trimBlackMat);
    acBox.position.set(0, 3.3, 0.2);

    // Recessed front panoramic windshield + destination board
    const frontWind = new THREE.Mesh(new THREE.BoxGeometry(2.26, 1.05, 0.08), glassMat);
    frontWind.position.set(0, 2.38, 4.02);
    const destBoard = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.28, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x7c5a18, emissiveIntensity: 0.45 }),
    );
    destBoard.position.set(0, 2.98, 4.03);
    // Rear window
    const rearWind = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.85, 0.08), glassMat);
    rearWind.position.set(0, 2.4, -4.02);

    // Side passenger window strips with vertical pillars
    const sideGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 6.7), glassMat);
    sideGlassL.position.set(-1.26, 2.38, -0.2);
    const sideGlassR = sideGlassL.clone();
    sideGlassR.position.x = 1.26;
    g.add(chassis, lowerBody, upperBody, roofCap, livery, acBox, frontWind, destBoard, rearWind, sideGlassL, sideGlassR);
    for (let pz = -2.8; pz <= 2.8; pz += 1.4) {
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.98, 0.14), bodyMat);
      pL.position.set(-1.26, 2.38, pz);
      const pR = pL.clone();
      pR.position.x = 1.26;
      g.add(pL, pR);
    }

    // Front grille, heavy bumpers, twin headlights, turn indicators, brake taillights & mirrors
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.3, 0.22), trimBlackMat);
    fBumper.position.set(0, 0.66, 4.14);
    const rBumper = fBumper.clone();
    rBumper.position.z = -4.14;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.42, 0.08), trimBlackMat);
    grille.position.set(0, 1.02, 4.09);
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.08), headlightMat);
    hlL.position.set(-0.88, 0.98, 4.09);
    const hlR = hlL.clone();
    hlR.position.x = 0.88;
    const indL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.08), indicatorMat);
    indL.position.set(-1.14, 0.98, 4.09);
    const indR = indL.clone();
    indR.position.x = 1.14;
    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.08), bMat);
    tlL.position.set(-0.92, 1.0, -4.09);
    const tlR = tlL.clone();
    tlR.position.x = 0.92;
    [-1.42, 1.42].forEach((mx) => {
      const mArm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.05), trimBlackMat);
      mArm.position.set(mx * 0.95, 2.28, 3.85);
      const mPad = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.16), trimBlackMat);
      mPad.position.set(mx, 2.15, 3.85);
      g.add(mArm, mPad);
    });
    // Dark recessed doorway frame + hinged swinging passenger door on front-right side
    const doorWell = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.98, 0.86), new THREE.MeshStandardMaterial({ color: 0x090b0f, roughness: 0.95 }));
    doorWell.position.set(1.265, 1.65, 2.95);
    const doorPivot = new THREE.Group();
    doorPivot.position.set(1.29, 1.65, 3.38); // hinged at front edge
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.96, 0.84), bodyMat);
    doorPanel.position.set(0, 0, -0.42);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.82, 0.62), glassMat);
    doorGlass.position.set(0, 0.38, -0.42);
    const doorBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.56), rimMat);
    doorBar.position.set(0.02, -0.18, -0.42);
    doorPivot.add(doorPanel, doorGlass, doorBar);
    g.add(fBumper, rBumper, grille, hlL, hlR, indL, indR, tlL, tlR, doorWell, doorPivot);

    [[-1.24, 2.6], [1.24, 2.6], [-1.24, -2.55], [1.24, -2.55]].forEach(([wx, wz]) => {
      const w = makeWheelAssembly(1.15, 1.12);
      w.position.set(wx, 0.48, wz);
      g.add(w);
      wheels.push(w as unknown as THREE.Mesh);
    });
    return { group: g, wheels, brakeLights: [bMat], doorPivot };
  };

  const createCar = (bodyColor: number): { group: THREE.Group; wheels: THREE.Mesh[]; brakeLights: THREE.MeshStandardMaterial[]; doorPivot: THREE.Group } => {
    const g = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const bMat = makeBrakeMat();
    const bodyMat = makeVehiclePaintMat(bodyColor, 0.44);

    const underPan = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.24, 4.18), trimBlackMat);
    underPan.position.y = 0.34;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.56, 4.32), bodyMat);
    base.position.y = 0.68;
    base.castShadow = true;
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.18, 1.18), bodyMat);
    hood.position.set(0, 0.94, 1.38);
    hood.rotation.x = 0.09;
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.18, 0.84), bodyMat);
    trunk.position.set(0, 0.96, -1.58);
    trunk.rotation.x = -0.05;

    const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.52, 2.1), glassMat);
    cabinGlass.position.set(0, 1.24, -0.18);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.12, 1.72), bodyMat);
    roof.position.set(0, 1.54, -0.22);
    roof.castShadow = true;
    const fGlass = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.58, 0.08), glassMat);
    fGlass.position.set(0, 1.24, 0.92);
    fGlass.rotation.x = -0.56;
    const rGlass = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.54, 0.08), glassMat);
    rGlass.position.set(0, 1.24, -1.26);
    rGlass.rotation.x = 0.52;
    [-0.81, 0.81].forEach((px) => {
      const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.54, 0.12), trimBlackMat);
      bPillar.position.set(px, 1.24, -0.18);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.16), bodyMat);
      mirror.position.set(px * 1.18, 1.04, 0.72);
      g.add(bPillar, mirror);
    });

    // Hinged right-side driver/entry door with panel, upper window glass & chrome handle!
    const doorWell = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.94, 1.02), new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.95 }));
    doorWell.position.set(0.92, 0.94, 0.34);
    const doorPivot = new THREE.Group();
    doorPivot.position.set(0.95, 0.72, 0.84); // hinged on front A-pillar edge
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.58, 1.0), bodyMat);
    doorPanel.position.set(0, 0, -0.5);
    const doorWindow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.88), glassMat);
    doorWindow.position.set(-0.04, 0.48, -0.5);
    const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, 0.18), rimMat);
    doorHandle.position.set(0.04, 0.12, -0.78);
    doorPivot.add(doorPanel, doorWindow, doorHandle);

    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.24, 0.22), trimBlackMat);
    fBumper.position.set(0, 0.44, 2.18);
    const rBumper = fBumper.clone();
    rBumper.position.z = -2.18;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, 0.08), trimBlackMat);
    grille.position.set(0, 0.72, 2.16);
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), headlightMat);
    hlL.position.set(-0.62, 0.74, 2.15);
    const hlR = hlL.clone();
    hlR.position.x = 0.62;
    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.08), bMat);
    tlL.position.set(-0.62, 0.76, -2.15);
    const tlR = tlL.clone();
    tlR.position.x = 0.62;
    g.add(underPan, base, hood, trunk, cabinGlass, roof, fGlass, rGlass, fBumper, rBumper, grille, hlL, hlR, tlL, tlR, doorWell, doorPivot);

    [[-0.92, 1.32], [0.92, 1.32], [-0.92, -1.32], [0.92, -1.32]].forEach(([wx, wz]) => {
      const w = makeWheelAssembly(0.95, 0.84);
      w.position.set(wx, 0.35, wz);
      g.add(w);
      wheels.push(w as unknown as THREE.Mesh);
    });
    return { group: g, wheels, brakeLights: [bMat], doorPivot };
  };

  // Classic Kerala Yellow-and-Black Auto-Rickshaw (ഓട്ടോറിക്ഷ)
  const createAutoRickshaw = (): { group: THREE.Group; wheels: THREE.Mesh[]; rider: HumanRig; brakeLights: THREE.MeshStandardMaterial[]; doorPivot: THREE.Group } => {
    const g = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const bMat = makeBrakeMat();
    const autoBlack = makeVehiclePaintMat(0x16191e, 0.5);
    const autoYellow = makeVehiclePaintMat(0xeab308, 0.52);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xdca50a, roughness: 0.86, metalness: 0.02 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.85 });

    // Lower metal tub + front curved apron
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.2, 2.55), autoBlack);
    floor.position.set(0, 0.34, -0.05);
    const rearBody = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.72, 1.48), autoBlack);
    rearBody.position.set(0, 0.68, -0.58);
    rearBody.castShadow = true;
    const frontShield = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.86, 0.36), autoBlack);
    frontShield.position.set(0, 0.74, 0.96);
    frontShield.rotation.x = -0.18;
    const yellowBelt = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.16, 1.5), autoYellow);
    yellowBelt.position.set(0, 0.98, -0.58);
    const frontMud = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 14, 1, false, 0, Math.PI), autoYellow);
    frontMud.rotation.z = Math.PI / 2;
    frontMud.rotation.x = -Math.PI / 2;
    frontMud.position.set(0, 0.44, 1.15);

    // Windshield frame + glass + arched yellow canopy roof
    const windGlass = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.58, 0.06), glassMat);
    windGlass.position.set(0, 1.38, 0.82);
    windGlass.rotation.x = -0.22;
    const canopyTop = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.18, 2.15), canopyMat);
    canopyTop.position.set(0, 1.72, -0.22);
    canopyTop.castShadow = true;
    const canopyBack = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.72, 0.12), canopyMat);
    canopyBack.position.set(0, 1.36, -1.26);
    // Support rods
    [[-0.64, -1.16], [0.64, -1.16], [-0.52, 0.74], [0.52, 0.74]].forEach(([px, pz]) => {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.78, 8), trimBlackMat);
      rod.position.set(px, 1.36, pz);
      g.add(rod);
    });
    // Passenger rear bench & driver handlebar
    const rearBench = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.28, 0.52), seatMat);
    rearBench.position.set(0, 0.74, -0.82);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.05), trimBlackMat);
    handle.position.set(0, 0.98, 0.58);
    // Classic round headlight, amber side indicators & taillights
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), headlightMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.84, 1.15);
    const indL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.06), indicatorMat);
    indL.position.set(-0.46, 0.84, 1.08);
    const indR = indL.clone();
    indR.position.x = 0.46;
    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.06), bMat);
    tlL.position.set(-0.52, 0.68, -1.34);
    const tlR = tlL.clone();
    tlR.position.x = 0.52;
    // Bumpers
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.08), rimMat);
    fBumper.position.set(0, 0.32, 1.34);
    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.1, 0.1), rimMat);
    rBumper.position.set(0, 0.34, -1.36);

    g.add(
      floor,
      rearBody,
      frontShield,
      yellowBelt,
      frontMud,
      windGlass,
      canopyTop,
      canopyBack,
      rearBench,
      handle,
      hl,
      indL,
      indR,
      tlL,
      tlR,
      fBumper,
      rBumper,
    );

    // 3 tires: 1 front + 2 rear
    [[0, 1.15], [-0.66, -0.82], [0.66, -0.82]].forEach(([wx, wz]) => {
      const w = makeWheelAssembly(0.65, 0.62);
      w.position.set(wx, 0.27, wz);
      g.add(w);
      wheels.push(w as unknown as THREE.Mesh);
    });

    // Realistic Kerala auto driver in khaki shirt inside cab
    const rider = createHumanRig(
      0x9b8658,
      0x272a30,
      false,
      textures.contactShadowTex,
      undefined,
      textures.humanFaceMap,
      'civilian',
      { skinNormal: textures.skinNormal, fabricNormal: textures.fabricNormal },
      0x9c623d,
    );
    rider.group.scale.setScalar(0.88);
    rider.group.position.set(0, 0.12, 0.18);
    rider.leftLeg.rotation.x = -0.92;
    rider.rightLeg.rotation.x = -0.92;
    rider.leftArm.rotation.x = -1.05;
    rider.rightArm.rotation.x = -1.05;
    g.add(rider.group);
    // Hinged half-door / safety rail on right entry side of auto-rickshaw
    const doorPivot = new THREE.Group();
    doorPivot.position.set(0.71, 0.72, 0.65);
    const autoDoorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.66), autoYellow);
    autoDoorPanel.position.set(0, 0, -0.33);
    const autoDoorRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.66), rimMat);
    autoDoorRail.position.set(0, 0.28, -0.33);
    doorPivot.add(autoDoorPanel, autoDoorRail);
    g.add(doorPivot);
    return { group: g, wheels, rider, brakeLights: [bMat], doorPivot };
  };

  const createMotorbike = (
    paintColor: number,
    shirtColor: number,
    skinTone: number,
  ): { group: THREE.Group; wheels: THREE.Mesh[]; rider: HumanRig; brakeLights: THREE.MeshStandardMaterial[] } => {
    const g = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const bMat = makeBrakeMat();
    const bikeMat = makeVehiclePaintMat(paintColor, 0.42);
    const engineMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.56, metalness: 0.6 });

    // Engine block, sculpted fuel tank, stepped seat, exhaust muffler & mudguards
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.64), engineMat);
    engine.position.set(0, 0.48, 0.04);
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.38, 6, 12), bikeMat);
    tank.rotation.x = Math.PI / 2;
    tank.scale.set(0.95, 1, 0.82);
    tank.position.set(0, 0.82, 0.24);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.72), trimBlackMat);
    seat.position.set(0, 0.76, -0.32);
    const tailCowl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.36), bikeMat);
    tailCowl.position.set(0, 0.8, -0.78);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.92, 10), rimMat);
    exhaust.rotation.x = Math.PI / 2 + 0.06;
    exhaust.position.set(0.22, 0.38, -0.45);
    // Front telescopic forks
    [-0.1, 0.1].forEach((fx) => {
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.76, 8), rimMat);
      fork.position.set(fx, 0.68, 0.62);
      fork.rotation.x = -0.32;
      g.add(fork);
    });
    const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.74, 8), trimBlackMat);
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 1.06, 0.5);
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.12, 12), headlightMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.92, 0.74);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.06), bMat);
    tl.position.set(0, 0.78, -0.96);
    g.add(engine, tank, seat, tailCowl, exhaust, handlebar, hl, tl);

    [0.7, -0.68].forEach((wz) => {
      const w = makeWheelAssembly(0.42, 0.8);
      w.position.set(0, 0.34, wz);
      g.add(w);
      wheels.push(w as unknown as THREE.Mesh);
    });
    const rider = createHumanRig(
      shirtColor,
      0x263140,
      false,
      textures.contactShadowTex,
      undefined,
      textures.humanFaceMap,
      'civilian',
      { skinNormal: textures.skinNormal, fabricNormal: textures.fabricNormal },
      skinTone,
    );
    rider.group.scale.setScalar(0.95);
    rider.group.position.set(0, 0.24, -0.14);
    rider.leftLeg.rotation.x = -0.82;
    rider.rightLeg.rotation.x = -0.82;
    rider.leftArm.rotation.x = -1.12;
    rider.rightArm.rotation.x = -1.12;
    g.add(rider.group);
    return { group: g, wheels, rider, brakeLights: [bMat] };
  };

  const trafficSpecs: {
    kind: 'bus' | 'car' | 'auto' | 'bike';
    axis: 'x' | 'z';
    dir: 1 | -1;
    lane: number;
    startPos: number;
    min: number;
    max: number;
    speed: number;
    color: number;
  }[] = [
    { kind: 'bus', axis: 'z', dir: 1, lane: 25.0, startPos: 205, min: 192, max: 350, speed: 10.5, color: 0xb91c1c },
    { kind: 'bus', axis: 'z', dir: -1, lane: 31.0, startPos: 325, min: 192, max: 350, speed: 10.0, color: 0x0369a1 },
    { kind: 'bus', axis: 'x', dir: 1, lane: 250.8, startPos: -95, min: -130, max: 130, speed: 11.2, color: 0x15803d },
    { kind: 'car', axis: 'z', dir: 1, lane: 25.0, startPos: 280, min: 192, max: 350, speed: 14.5, color: 0xe5e7eb },
    { kind: 'car', axis: 'z', dir: -1, lane: 31.0, startPos: 235, min: 192, max: 350, speed: 13.8, color: 0x334155 },
    { kind: 'car', axis: 'x', dir: -1, lane: 245.2, startPos: 95, min: -130, max: 130, speed: 15.0, color: 0xb45309 },
    { kind: 'car', axis: 'x', dir: 1, lane: 310.8, startPos: -60, min: -130, max: 130, speed: 14.2, color: 0x991b1b },
    { kind: 'car', axis: 'x', dir: -1, lane: 305.2, startPos: 70, min: -130, max: 130, speed: 13.4, color: 0x475569 },
    { kind: 'car', axis: 'z', dir: 1, lane: -48.5, startPos: 230, min: 204, max: 344, speed: 12.8, color: 0x0f766e },
    // Kerala Auto-Rickshaws (ഓട്ടോറിക്ഷകൾ)
    { kind: 'auto', axis: 'z', dir: 1, lane: 24.8, startPos: 258, min: 192, max: 350, speed: 11.4, color: 0xeab308 },
    { kind: 'auto', axis: 'z', dir: -1, lane: 31.2, startPos: 268, min: 192, max: 350, speed: 11.0, color: 0xeab308 },
    { kind: 'auto', axis: 'x', dir: 1, lane: 251.2, startPos: -25, min: -130, max: 130, speed: 10.8, color: 0xeab308 },
    { kind: 'auto', axis: 'x', dir: -1, lane: 305.4, startPos: 15, min: -130, max: 130, speed: 11.2, color: 0xeab308 },
    { kind: 'auto', axis: 'z', dir: -1, lane: -43.5, startPos: 270, min: 204, max: 344, speed: 10.5, color: 0xeab308 },
    // Motorbikes
    { kind: 'bike', axis: 'z', dir: -1, lane: 31.6, startPos: 295, min: 192, max: 350, speed: 16.5, color: 0x111827 },
    { kind: 'bike', axis: 'z', dir: 1, lane: 24.4, startPos: 240, min: 192, max: 350, speed: 17.2, color: 0x9f1239 },
    { kind: 'bike', axis: 'x', dir: 1, lane: 251.4, startPos: 25, min: -130, max: 130, speed: 16.8, color: 0x1e40af },
    { kind: 'bike', axis: 'x', dir: -1, lane: 244.6, startPos: -45, min: -130, max: 130, speed: 15.8, color: 0x78350f },
    { kind: 'bike', axis: 'z', dir: -1, lane: -43.5, startPos: 310, min: 204, max: 344, speed: 15.5, color: 0x065f46 },
  ];

  const skinPalette = [0xa96f48, 0xb87a52, 0x945b38, 0xc38a62, 0x8c5636];
  const shirtPalette = [0x334155, 0x1e3a5f, 0x7c2d12, 0x14532d, 0x4c1d95, 0x854d0e, 0x7f1d1d, 0x0f4c5c];
  const pantsPalette = [0x1f2937, 0x2c3539, 0x3b352c, 0x1e293b];

  trafficSpecs.forEach((sp, idx) => {
    let built: { group: THREE.Group; wheels: THREE.Mesh[]; brakeLights: THREE.MeshStandardMaterial[]; rider?: HumanRig; doorPivot?: THREE.Group };
    if (sp.kind === 'bus') {
      built = createBus(sp.color);
    } else if (sp.kind === 'car') {
      built = createCar(sp.color);
    } else if (sp.kind === 'auto') {
      built = createAutoRickshaw();
    } else {
      built = createMotorbike(sp.color, shirtPalette[idx % shirtPalette.length], skinPalette[idx % skinPalette.length]);
    }
    const yOff = sp.axis === 'x' && Math.abs(sp.startPos) < 18 ? cityY + 0.56 : cityY + 0.08;
    if (sp.axis === 'z') {
      built.group.position.set(sp.lane, yOff, sp.startPos);
      built.group.rotation.y = sp.dir === 1 ? 0 : Math.PI;
    } else {
      built.group.position.set(sp.startPos, yOff, sp.lane);
      built.group.rotation.y = sp.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    }
    cityGroup.add(built.group);
    const halfLen = sp.kind === 'bus' ? 4.2 : sp.kind === 'car' ? 2.25 : sp.kind === 'auto' ? 1.45 : 1.05;
    vehicles.push({
      kind: sp.kind,
      group: built.group,
      wheels: built.wheels,
      brakeLights: built.brakeLights,
      axis: sp.axis,
      dir: sp.dir,
      laneCoord: sp.lane,
      pos: sp.startPos,
      minPos: sp.min,
      maxPos: sp.max,
      speed: sp.speed,
      currentSpeed: sp.speed,
      halfLen,
      busStopTimer: 0,
      busStopCooldown: 0,
      rider: built.rider,
      doorPivot: built.doorPivot,
      doorOpenTimer: 0,
      doorAngle: 0,
      joltPitch: 0,
      joltRoll: 0,
      joltPitchVel: 0,
      joltRollVel: 0,
    });
  });

  // 8. REALISTIC CITY PEDESTRIANS WALKING ALONG SIDEWALKS & SHOPS
  for (let i = 0; i < 18; i++) {
    const rig = createHumanRig(
      shirtPalette[i % shirtPalette.length],
      pantsPalette[i % pantsPalette.length],
      false,
      textures.contactShadowTex,
      undefined,
      textures.humanFaceMap,
      'civilian',
      { skinNormal: textures.skinNormal, fabricNormal: textures.fabricNormal },
      skinPalette[i % skinPalette.length],
    );
    const axis: 'x' | 'z' = i < 10 ? 'z' : 'x';
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const fixedCoord = axis === 'z' ? (i % 3 === 0 ? 20.4 : i % 3 === 1 ? 35.6 : -39.0) : (i % 2 === 0 ? 240.5 : 255.5);
    const minPos = axis === 'z' ? 196 : -118;
    const maxPos = axis === 'z' ? 344 : 118;
    const pos = minPos + ((i * 29) % (maxPos - minPos));
    rig.group.position.set(axis === 'z' ? fixedCoord : pos, cityY + 0.12, axis === 'z' ? pos : fixedCoord);
    rig.group.rotation.y = axis === 'z' ? (dir === 1 ? 0 : Math.PI) : (dir === 1 ? Math.PI / 2 : -Math.PI / 2);
    cityGroup.add(rig.group);
    pedestrians.push({
      rig,
      axis,
      dir,
      fixedCoord,
      pos,
      minPos,
      maxPos,
      speed: 2.1 + (i % 4) * 0.45,
      phase: i * 1.1,
    });
  }

  scene.add(cityGroup);

  return {
    group: cityGroup,
    wallColliders,
    seats,
    bungalowRoof,
    bungalowBounds: { minX: 52, maxX: 76, minZ: 208, maxZ: 228, floorY },
    tvPos: { x: 63.2, z: 221.2 },
    tvScreenMesh,
    tvScreenMat,
    tvLight,
    vehicles,
    pedestrians,
    chayaStaff,
    trafficSignals,
    dispose: () => {
      signTextures.forEach((t) => t.dispose());
    },
  };
}

export function updateCityTrafficAndPedestrians(
  city: CityRefs,
  dt: number,
  elapsedTotal: number,
  raiders?: { x: number; z: number }[],
  floodLevel = -10,
): { hornTriggered: boolean } {
  const baseCityY = 0.85;
  const isFlooded = floodLevel > baseCityY + 0.35;
  let hornTriggered = false;

  // Real-life traffic signal cycle (26s loop: NS Green 10s -> Yellow 2s -> All-Red 1s -> EW Green 10s -> Yellow 2s -> All-Red 1s)
  const cyc = elapsedTotal % 26;
  const sig = city.trafficSignals;
  if (cyc < 10) {
    sig.stateNS = 'green';
    sig.stateEW = 'red';
  } else if (cyc < 12) {
    sig.stateNS = 'yellow';
    sig.stateEW = 'red';
  } else if (cyc < 13) {
    sig.stateNS = 'red';
    sig.stateEW = 'red';
  } else if (cyc < 23) {
    sig.stateNS = 'red';
    sig.stateEW = 'green';
  } else if (cyc < 25) {
    sig.stateNS = 'red';
    sig.stateEW = 'yellow';
  } else {
    sig.stateNS = 'red';
    sig.stateEW = 'red';
  }
  const applyLamp = (mats: THREE.MeshStandardMaterial[], on: boolean) => {
    const em = on ? 2.4 : 0.08;
    for (let k = 0; k < mats.length; k++) mats[k].emissiveIntensity = em;
  };
  applyLamp(sig.nsRed, sig.stateNS === 'red');
  applyLamp(sig.nsYellow, sig.stateNS === 'yellow');
  applyLamp(sig.nsGreen, sig.stateNS === 'green');
  applyLamp(sig.ewRed, sig.stateEW === 'red');
  applyLamp(sig.ewYellow, sig.stateEW === 'yellow');
  applyLamp(sig.ewGreen, sig.stateEW === 'green');

  for (let i = 0; i < city.vehicles.length; i++) {
    const v = city.vehicles[i];

    // Smoothly open & close hinged vehicle doors (even while parked or driven by player!)
    if (v.doorPivot) {
      if ((v.doorOpenTimer ?? 0) > 0) {
        v.doorOpenTimer = Math.max(0, (v.doorOpenTimer ?? 0) - dt);
      }
      const targetAngle = (v.doorOpenTimer ?? 0) > 0 ? 1.08 : 0;
      v.doorAngle = THREE.MathUtils.damp(v.doorAngle ?? 0, targetAngle, 7.5, dt);
      v.doorPivot.rotation.y = v.doorAngle;
    }

    // Spring-damper collision shake / rock physics for ALL vehicles (player & traffic!)
    let jp = v.joltPitch ?? 0;
    let jr = v.joltRoll ?? 0;
    let jpv = v.joltPitchVel ?? 0;
    let jrv = v.joltRollVel ?? 0;
    const springK = 54.0;
    const dampC = 6.2;
    jpv += (-jp * springK - jpv * dampC) * dt;
    jrv += (-jr * springK - jrv * dampC) * dt;
    jp += jpv * dt;
    jr += jrv * dt;
    if (Math.abs(jp) < 0.0005 && Math.abs(jpv) < 0.005) {
      jp = 0;
      jpv = 0;
    }
    if (Math.abs(jr) < 0.0005 && Math.abs(jrv) < 0.005) {
      jr = 0;
      jrv = 0;
    }
    v.joltPitch = jp;
    v.joltRoll = jr;
    v.joltPitchVel = jpv;
    v.joltRollVel = jrv;

    if (v.drivenByPlayer || v.parkedByPlayer) {
      if (!isFlooded) {
        v.group.rotation.x = jp;
        v.group.rotation.z = jr;
      }
      continue;
    }
    if (v.busStopCooldown > 0) v.busStopCooldown -= dt;

    // Tsunami Muddy Torrent Sweep: cars, buses, autos & bikes float up, tumble, bob & rush rapidly inland (-Z)!
    if (isFlooded) {
      const surgeSpeed = (v.kind === 'bus' ? 5.6 : v.kind === 'car' ? 7.8 : 9.4) + (i % 3) * 0.85;
      if (v.axis === 'z') {
        v.pos -= surgeSpeed * dt;
        if (v.pos < CITY_START_Z + 8) v.pos = CITY_END_Z - 12;
      } else {
        v.laneCoord -= surgeSpeed * 0.82 * dt;
        v.pos += Math.sin(elapsedTotal * 1.45 + i * 1.3) * 2.25 * dt;
        if (v.laneCoord < CITY_START_Z + 8) v.laneCoord = CITY_END_Z - 12;
      }
      const bob = Math.sin(elapsedTotal * 3.1 + i * 1.1) * 0.34;
      const swayX = Math.sin(elapsedTotal * 1.85 + i * 0.8) * 1.25;
      const vy = Math.max(baseCityY + 0.25, floodLevel - 0.14 + bob);
      if (v.axis === 'z') {
        v.group.position.set(v.laneCoord + swayX, vy, v.pos);
      } else {
        v.group.position.set(v.pos, vy, v.laneCoord);
      }
      v.group.rotation.y += Math.sin(elapsedTotal * 0.9 + i * 1.7) * 0.55 * dt;
      v.group.rotation.z = Math.sin(elapsedTotal * 2.5 + i) * 0.26 + jr;
      v.group.rotation.x = Math.cos(elapsedTotal * 2.2 + i * 0.7) * 0.18 + jp;
      for (let b = 0; b < v.brakeLights.length; b++) {
        v.brakeLights[b].emissiveIntensity = Math.floor(elapsedTotal * 6 + i) % 2 === 0 ? 2.4 : 0.15;
      }
      continue;
    }

    // Restore upright orientation once flood recedes (+ live collision wobble)
    v.group.rotation.x = THREE.MathUtils.damp(v.group.rotation.x, jp, 10, dt);
    v.group.rotation.z = THREE.MathUtils.damp(v.group.rotation.z, jr, 10, dt);
    // Keep vehicle heading locked to its lane axis after flood
    const laneYaw = v.axis === 'z' ? (v.dir === 1 ? 0 : Math.PI) : v.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    v.group.rotation.y = THREE.MathUtils.damp(v.group.rotation.y, laneYaw, 4, dt);

    let shouldStop = false;
    let targetSpeed = v.speed;

    // 1) Obey traffic signals at Main Ave intersections (x=28, z=248 & z=308)
    if (v.axis === 'z' && Math.abs(v.laneCoord - 28) < 6) {
      if (sig.stateNS !== 'green') {
        for (const cz of [248, 308]) {
          const stopLine = v.dir === 1 ? cz - 10.6 - v.halfLen : cz + 10.6 + v.halfLen;
          const distToStop = (stopLine - v.pos) * v.dir;
          if (distToStop > -1.0 && distToStop < 11.5) {
            if (distToStop < 1.8) shouldStop = true;
            else targetSpeed = Math.min(targetSpeed, Math.max(1.2, (distToStop / 11.5) * v.speed));
          }
        }
      }
      // Realistic bus stop pause near shelter (z = 232) for buses heading North (-Z) or South (+Z)
      if (v.kind === 'bus' && v.busStopCooldown <= 0) {
        if (v.busStopTimer > 0) {
          v.busStopTimer -= dt;
          shouldStop = true;
          if (v.busStopTimer <= 0) v.busStopCooldown = 14;
        } else if (Math.abs(v.pos - 232) < 1.6) {
          v.busStopTimer = 3.2;
          shouldStop = true;
        }
      }
    } else if (v.axis === 'x' && sig.stateEW !== 'green') {
      const stopLine = v.dir === 1 ? 28 - 10.6 - v.halfLen : 28 + 10.6 + v.halfLen;
      const distToStop = (stopLine - v.pos) * v.dir;
      if (distToStop > -1.0 && distToStop < 12.0) {
        if (distToStop < 1.8) shouldStop = true;
        else targetSpeed = Math.min(targetSpeed, Math.max(1.2, (distToStop / 12.0) * v.speed));
      }
    }

    // 2) Real-life car-following spacing: queue cleanly behind ANY vehicle in same lane (including player-driven/parked!)
    for (let j = 0; j < city.vehicles.length; j++) {
      if (i === j) continue;
      const other = city.vehicles[j];
      const oPos = v.axis === 'z' ? other.group.position.z : other.group.position.x;
      const oLane = v.axis === 'z' ? other.group.position.x : other.group.position.z;
      if (Math.abs(oLane - v.laneCoord) > 2.3) continue;
      const gap = (oPos - v.pos) * v.dir - (v.halfLen + other.halfLen);
      if (gap > -1.0 && gap < 10.5) {
        if (gap < 3.4) {
          shouldStop = true;
          if (other.drivenByPlayer || other.parkedByPlayer) hornTriggered = true;
        } else {
          targetSpeed = Math.min(targetSpeed, Math.max(1.5, ((gap - 3.4) / 7.1) * v.speed));
        }
      }
    }

    // Smooth deceleration / acceleration like real traffic
    const desired = shouldStop ? 0 : targetSpeed;
    const rate = desired < v.currentSpeed ? 6.8 : 3.1;
    v.currentSpeed = THREE.MathUtils.damp(v.currentSpeed, desired, rate, dt);
    if (Math.abs(v.currentSpeed) < 0.08 && shouldStop) v.currentSpeed = 0;

    // Brighten brake lights while braking or stopped
    const braking = shouldStop || v.currentSpeed < v.speed * 0.65;
    for (let b = 0; b < v.brakeLights.length; b++) {
      v.brakeLights[b].emissiveIntensity = braking ? 2.25 : 0.68;
    }

    v.pos += v.dir * v.currentSpeed * dt;
    if (v.dir === 1 && v.pos > v.maxPos) v.pos = v.minPos;
    if (v.dir === -1 && v.pos < v.minPos) v.pos = v.maxPos;

    const onBridge = v.axis === 'x' && Math.abs(v.pos) < 18.5;
    const vy = onBridge ? baseCityY + 0.56 : baseCityY + 0.08;
    if (v.axis === 'z') {
      v.group.position.set(v.laneCoord, vy, v.pos);
    } else {
      v.group.position.set(v.pos, vy, v.laneCoord);
    }
    for (let w = 0; w < v.wheels.length; w++) {
      v.wheels[w].rotation.x += v.currentSpeed * dt * 1.8;
    }
  }

  for (let i = 0; i < city.pedestrians.length; i++) {
    const p = city.pedestrians[i];

    // Tsunami Muddy Torrent Sweep: people swept rapidly off their feet, spinning & flailing in brown rushing flood!
    if (isFlooded) {
      const driftSpeed = 8.4 + (i % 4) * 1.15;
      if (p.axis === 'z') {
        p.pos -= driftSpeed * dt;
        if (p.pos < CITY_START_Z + 8) p.pos = CITY_END_Z - 12;
      } else {
        p.fixedCoord -= driftSpeed * 0.82 * dt;
        if (p.fixedCoord < CITY_START_Z + 8) p.fixedCoord = CITY_END_Z - 12;
      }
      const py = floodLevel - 0.82 + Math.sin(elapsedTotal * 3.8 + i) * 0.22;
      const sway = Math.sin(elapsedTotal * 2.2 + i * 1.2) * 1.1;
      if (p.axis === 'z') {
        p.rig.group.position.set(p.fixedCoord + sway, py, p.pos);
      } else {
        p.rig.group.position.set(p.pos + sway, py, p.fixedCoord);
      }
      p.rig.group.rotation.y += (i % 2 === 0 ? 1 : -1) * 1.45 * dt;
      p.rig.group.rotation.z = Math.sin(elapsedTotal * 3.1 + i) * 0.56;
      p.rig.group.rotation.x = Math.cos(elapsedTotal * 2.7 + i * 0.7) * 0.45;
      p.phase += dt * 13.5;
      p.rig.leftArm.rotation.x = -2.45 + Math.sin(p.phase) * 0.65;
      p.rig.rightArm.rotation.x = -2.45 - Math.sin(p.phase) * 0.65;
      p.rig.leftLeg.rotation.x = Math.sin(p.phase * 1.15) * 0.68;
      p.rig.rightLeg.rotation.x = -Math.sin(p.phase * 1.15) * 0.68;
      if (p.rig.leftKnee) p.rig.leftKnee.rotation.x = 0.78 + Math.sin(p.phase) * 0.28;
      if (p.rig.rightKnee) p.rig.rightKnee.rotation.x = 0.78 - Math.sin(p.phase) * 0.28;
      continue;
    }

    p.rig.group.rotation.x = THREE.MathUtils.damp(p.rig.group.rotation.x, 0, 6, dt);
    p.rig.group.rotation.z = THREE.MathUtils.damp(p.rig.group.rotation.z, 0, 6, dt);

    const px = p.axis === 'z' ? p.fixedCoord : p.pos;
    const pz = p.axis === 'z' ? p.pos : p.fixedCoord;
    let speedMul = 1.0;

    // Panic & hustle away when raiding tribal warriors march near pedestrians
    if (raiders && raiders.length > 0) {
      for (let r = 0; r < raiders.length; r++) {
        const d = Math.hypot(px - raiders[r].x, pz - raiders[r].z);
        if (d < 16) {
          speedMul = 2.4;
          const awaySign = p.axis === 'z' ? (pz >= raiders[r].z ? 1 : -1) : (px >= raiders[r].x ? 1 : -1);
          p.dir = awaySign as 1 | -1;
          p.rig.group.rotation.y = p.axis === 'z' ? (p.dir === 1 ? 0 : Math.PI) : (p.dir === 1 ? Math.PI / 2 : -Math.PI / 2);
          break;
        }
      }
    }

    const effSpeed = p.speed * speedMul;
    p.pos += p.dir * effSpeed * dt;
    if (p.dir === 1 && p.pos >= p.maxPos) {
      p.dir = -1;
      p.rig.group.rotation.y = p.axis === 'z' ? Math.PI : -Math.PI / 2;
    } else if (p.dir === -1 && p.pos <= p.minPos) {
      p.dir = 1;
      p.rig.group.rotation.y = p.axis === 'z' ? 0 : Math.PI / 2;
    }
    const onBridge = p.axis === 'x' && Math.abs(p.pos) < 18.5;
    const py = onBridge ? baseCityY + 0.56 : baseCityY + 0.12;
    if (p.axis === 'z') {
      p.rig.group.position.set(p.fixedCoord, py, p.pos);
    } else {
      p.rig.group.position.set(p.pos, py, p.fixedCoord);
    }
    p.phase += dt * effSpeed * 3.4;
    if (speedMul > 1.5) {
      applyHumanWalkPose(p.rig, p.phase, 0.68, { sprinting: true, holdLeftArm: -1.1 + Math.sin(p.phase) * 0.5, holdRightArm: -1.1 - Math.sin(p.phase) * 0.5 });
    } else {
      applyHumanWalkPose(p.rig, p.phase, 0.48, { sprinting: false });
    }
  }

  // Living Chayakada NPC animations:
  const cs = city.chayaStaff;
  const pourWave = Math.sin(elapsedTotal * 3.2);
  cs.teaMaker.rightArm.rotation.x = -1.55 - pourWave * 0.36;
  cs.teaMaker.leftArm.rotation.x = -0.88 + pourWave * 0.24;
  cs.teaStream.visible = pourWave > -0.35;
  cs.teaStream.scale.y = 0.75 + Math.abs(pourWave) * 0.55;
  cs.teaStream.position.y = 1.2 + pourWave * 0.1;
  const steamCycle = (elapsedTotal * 0.65) % 1;
  cs.samovarSteam.position.y = 1.98 + steamCycle * 1.1;
  const sScale = 0.65 + steamCycle * 1.15;
  cs.samovarSteam.scale.setScalar(sScale);
  (cs.samovarSteam.material as THREE.MeshBasicMaterial).opacity = 0.34 * (1 - steamCycle);

  const serveCycle = (Math.sin(elapsedTotal * 0.65) + 1) * 0.5;
  const sz = THREE.MathUtils.lerp(-1.2, 2.05, serveCycle);
  const sx = THREE.MathUtils.lerp(-2.35, -3.75, Math.sin(serveCycle * Math.PI));
  cs.teaServer.group.position.set(sx, 0.14, sz);
  const movingForward = Math.cos(elapsedTotal * 0.65) >= 0;
  cs.teaServer.group.rotation.y = movingForward ? 0.15 : Math.PI - 0.15;
  applyHumanWalkPose(cs.teaServer, elapsedTotal * 6.4, 0.36, {
    sprinting: false,
    holdLeftArm: -0.92,
    holdRightArm: -0.92,
    carryElbow: -0.45,
  });
  cs.serverTray.position.y = 1.02 + Math.abs(Math.sin(elapsedTotal * 6.4)) * 0.025;

  const readSway = Math.sin(elapsedTotal * 1.4) * 0.04;
  cs.paperReader.leftArm.rotation.x = -1.18 + readSway;
  cs.paperReader.rightArm.rotation.x = -1.18 - readSway;

  // Woman cooking & flipping golden dosa on hot tava!
  const dosaPhase = elapsedTotal * 2.4;
  const flipWindow = Math.sin(dosaPhase * 0.42);
  cs.dosaWoman.rightArm.rotation.x = -1.32 + Math.sin(dosaPhase * 1.8) * 0.18;
  cs.dosaWoman.rightArm.rotation.z = Math.cos(dosaPhase * 1.8) * 0.22;
  cs.dosaWoman.leftArm.rotation.x = -0.78 + Math.sin(dosaPhase * 0.9) * 0.08;
  // Gentle dosa lift & flip animation
  if (flipWindow > 0.85) {
    const f = (flipWindow - 0.85) / 0.15;
    cs.dosaMesh.position.y = 1.08 + Math.sin(f * Math.PI) * 0.18;
    cs.dosaMesh.rotation.z = f * Math.PI;
  } else {
    cs.dosaMesh.position.y = 1.08;
    cs.dosaMesh.rotation.z = 0;
  }
  const dsCycle = (elapsedTotal * 0.85 + 0.3) % 1;
  cs.dosaSteam.position.y = 1.2 + dsCycle * 0.88;
  cs.dosaSteam.scale.setScalar(0.55 + dsCycle * 0.95);
  (cs.dosaSteam.material as THREE.MeshBasicMaterial).opacity = 0.3 * (1 - dsCycle);

  if (city.tvLight.visible) {
    city.tvScreenMat.emissiveIntensity = 0.8 + Math.sin(elapsedTotal * 6.5) * 0.16 + Math.cos(elapsedTotal * 11) * 0.08;
  }

  return { hornTriggered };
}
