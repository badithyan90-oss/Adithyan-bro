import * as THREE from 'three';
import { createMalayalamSignTexture, type ProceduralTexturePack } from './textures.ts';
import type { WallBoxCollider } from './cityBuilder.ts';

export const SEA_START_Z = 358;
export const TSUNAMI_START_SEC = 300; // 5 minutes after starting play
export const MUD_START_SEC = 600; // 10 minutes after starting play (water recedes into mud)
export const CITY_BASE_Y = 0.85;

export const HOSPITAL_POS = { x: 49, z: 331 };
export const HOSPITAL_BOUNDS = {
  minX: 38,
  maxX: 60,
  minZ: 321,
  maxZ: 341,
  floorY: 0.94,
};

export type HospitalBedSpot = {
  id: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
};

export type DebrisItem = {
  mesh: THREE.Object3D;
  x: number;
  z: number;
  speedMul: number;
  rotSpdX: number;
  rotSpdY: number;
  rotSpdZ: number;
  phase: number;
};

export type TsunamiWorldAssets = {
  group: THREE.Group;
  oceanMesh: THREE.Mesh;
  foamBand: THREE.Mesh;
  waveGroup: THREE.Group;
  waveWallMat: THREE.MeshPhysicalMaterial;
  sprayPoints: THREE.Points;
  sprayVelocities: Float32Array;
  floodMesh: THREE.Mesh;
  floodMat: THREE.MeshPhysicalMaterial;
  floodTex: THREE.CanvasTexture;
  waveTex: THREE.CanvasTexture;
  debrisGroup: THREE.Group;
  debrisItems: DebrisItem[];
  mudOverlay: THREE.Mesh;
  mudMat: THREE.MeshPhysicalMaterial;
  mudPuddles: THREE.Mesh[];
  mudSplashGeo: THREE.SphereGeometry;
  mudSplashMat: THREE.MeshStandardMaterial;
  dispose: () => void;
};

export type RescueLogRig = {
  group: THREE.Group;
  x: number;
  y: number;
  z: number;
  rotY: number;
  velX: number;
  velZ: number;
  ringMesh: THREE.Mesh;
  seatOffsets: { x: number; y: number; z: number }[];
};

export type HospitalRefs = {
  group: THREE.Group;
  wallColliders: WallBoxCollider[];
  beds: HospitalBedSpot[];
  doctorStation: { x: number; z: number };
  doctorRing: THREE.Mesh;
  ambulanceLights: THREE.MeshStandardMaterial[];
  monitorScreenMat: THREE.MeshStandardMaterial;
  dispose: () => void;
};

export function buildSeaAndTsunami(scene: THREE.Scene, textures: ProceduralTexturePack): TsunamiWorldAssets {
  const group = new THREE.Group();
  const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];

  // Sandy coastal beach slope right south of the city (z = 354..366)
  const beachGeo = new THREE.PlaneGeometry(460, 18, 24, 4);
  const beachMat = new THREE.MeshStandardMaterial({
    color: 0xd4b587,
    normalMap: textures.groundNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.94,
  });
  const beach = new THREE.Mesh(beachGeo, beachMat);
  beach.rotation.x = -Math.PI / 2 + 0.04;
  beach.position.set(0, 0.62, 358);
  beach.receiveShadow = true;
  group.add(beach);
  disposables.push(beachGeo, beachMat);

  // Vast Arabian Sea / Ocean south of the city (z = 358..680)
  const oceanGeo = new THREE.PlaneGeometry(680, 320, 48, 24);
  const oceanMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b5e7a,
    normalMap: textures.riverNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.16,
    metalness: 0.08,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
    transparent: true,
    opacity: 0.92,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(0, 0.52, SEA_START_Z + 160);
  oceanMesh.receiveShadow = true;
  group.add(oceanMesh);
  disposables.push(oceanGeo, oceanMat);

  // Animated white foam shoreline band
  const foamGeo = new THREE.PlaneGeometry(460, 5.5, 32, 2);
  const foamMat = new THREE.MeshStandardMaterial({
    color: 0xe6f7ff,
    emissive: 0x93c5fd,
    emissiveIntensity: 0.18,
    transparent: true,
    opacity: 0.62,
    roughness: 0.6,
  });
  const foamBand = new THREE.Mesh(foamGeo, foamMat);
  foamBand.rotation.x = -Math.PI / 2;
  foamBand.position.set(0, 0.62, SEA_START_Z + 3.2);
  group.add(foamBand);
  disposables.push(foamGeo, foamMat);

  // Massive Curved Tsunami Wave Wall surging north from the sea
  const waveGroup = new THREE.Group();
  waveGroup.position.set(0, 0.4, 485);
  waveGroup.visible = false;

  const waveWidth = 340;
  const waveHeight = 19.5;
  const segX = 42;
  const segY = 14;
  const waveGeo = new THREE.PlaneGeometry(waveWidth, waveHeight, segX, segY);
  const wPos = waveGeo.attributes.position;
  for (let i = 0; i < wPos.count; i++) {
    const x = wPos.getX(i);
    const y = wPos.getY(i);
    const t = (y + waveHeight / 2) / waveHeight; // 0 = base, 1 = curling crest
    const arch = Math.sin(x * 0.032) * 1.1 + Math.cos(x * 0.017) * 0.8;
    // Parabolic forward curl toward -Z (into the city)
    const curlZ = -Math.pow(t, 1.85) * 11.5 + arch;
    const lipY = t > 0.84 ? y - Math.pow((t - 0.84) / 0.16, 1.5) * 2.1 : y;
    wPos.setY(i, lipY + waveHeight / 2);
    wPos.setZ(i, curlZ);
  }
  waveGeo.computeVertexNormals();

  // Procedural churning muddy brown sediment tsunami wave canvas texture (കലങ്ങിയ വെള്ളം!)
  const wCanvas = document.createElement('canvas');
  wCanvas.width = 512;
  wCanvas.height = 256;
  const wCtx = wCanvas.getContext('2d')!;
  const wGrad = wCtx.createLinearGradient(0, 0, 0, 256);
  wGrad.addColorStop(0.0, '#e6d6bc'); // dirty tan foam lip
  wGrad.addColorStop(0.14, '#b89468');
  wGrad.addColorStop(0.32, '#7c552e');
  wGrad.addColorStop(0.66, '#56391c');
  wGrad.addColorStop(1.0, '#362210');
  wCtx.fillStyle = wGrad;
  wCtx.fillRect(0, 0, 512, 256);
  // Swirling mud plumes & dirty whitewater foam streaks
  for (let i = 0; i < 95; i++) {
    const sx = Math.random() * 512;
    const sy = Math.random() * 235;
    const sr = 8 + Math.random() * 34;
    const isLight = Math.random() > 0.42;
    wCtx.fillStyle = isLight
      ? `rgba(222,199,164,${(1 - sy / 256) * 0.34})`
      : `rgba(48,30,14,${0.26 + Math.random() * 0.22})`;
    wCtx.beginPath();
    wCtx.ellipse(sx, sy, sr * 1.5, sr * 0.32, (Math.random() - 0.5) * 0.28, 0, Math.PI * 2);
    wCtx.fill();
  }
  const waveTex = new THREE.CanvasTexture(wCanvas);
  waveTex.wrapS = THREE.RepeatWrapping;
  waveTex.wrapT = THREE.ClampToEdgeWrapping;
  waveTex.repeat.set(3.5, 1);
  waveTex.colorSpace = THREE.SRGBColorSpace;

  const waveWallMat = new THREE.MeshPhysicalMaterial({
    map: waveTex,
    color: 0xffffff,
    emissive: 0x3b2612,
    emissiveIntensity: 0.16,
    normalMap: textures.riverNormal,
    normalScale: new THREE.Vector2(1.85, 1.85),
    roughness: 0.24,
    metalness: 0.04,
    clearcoat: 0.72,
    clearcoatRoughness: 0.18,
    transparent: true,
    opacity: 0.94,
    side: THREE.DoubleSide,
  });
  const waveMesh = new THREE.Mesh(waveGeo, waveWallMat);
  waveGroup.add(waveMesh);
  disposables.push(waveGeo, waveWallMat);

  // Rolling dirty-foam crest tube along top edge of tsunami
  const crestGeo = new THREE.CylinderGeometry(2.8, 3.4, waveWidth, 12, 28);
  crestGeo.rotateZ(Math.PI / 2);
  const cPos = crestGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const cx = cPos.getX(i);
    const bump = Math.sin(cx * 0.14) * 0.68 + Math.cos(cx * 0.31) * 0.44;
    cPos.setY(i, cPos.getY(i) + bump);
    cPos.setZ(i, cPos.getZ(i) + Math.sin(cx * 0.032) * 1.15);
  }
  crestGeo.computeVertexNormals();
  const crestMat = new THREE.MeshStandardMaterial({
    color: 0xe3d3b8,
    emissive: 0x8b6a44,
    emissiveIntensity: 0.22,
    roughness: 0.68,
    transparent: true,
    opacity: 0.94,
  });
  const crestMesh = new THREE.Mesh(crestGeo, crestMat);
  crestMesh.position.set(0, waveHeight - 1.85, -11.3);
  waveGroup.add(crestMesh);

  // Churning muddy base surge foam apron directly in front of the breaking wave wall
  const apronGeo = new THREE.PlaneGeometry(waveWidth, 18, 18, 2);
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0xcab08c,
    emissive: 0x6d4c2b,
    emissiveIntensity: 0.18,
    transparent: true,
    opacity: 0.82,
    roughness: 0.65,
  });
  const apronMesh = new THREE.Mesh(apronGeo, apronMat);
  apronMesh.rotation.x = -Math.PI / 2;
  apronMesh.position.set(0, 1.35, -14.0);
  waveGroup.add(apronMesh);

  // Secondary trailing muddy swell wave behind the main tsunami wall
  const trailGeo = new THREE.CylinderGeometry(5.8, 8.6, waveWidth, 10, 1);
  trailGeo.rotateZ(Math.PI / 2);
  const trailMat = new THREE.MeshPhysicalMaterial({
    color: 0x4d331a,
    roughness: 0.28,
    metalness: 0.04,
    transparent: true,
    opacity: 0.92,
  });
  const trailMesh = new THREE.Mesh(trailGeo, trailMat);
  trailMesh.position.set(0, 3.9, 16);
  waveGroup.add(trailMesh);
  disposables.push(crestGeo, crestMat, apronGeo, apronMat, trailGeo, trailMat);

  // Tsunami billowing muddy-foam spray particles
  const sprayCount = 190;
  const sprayPositions = new Float32Array(sprayCount * 3);
  const sprayVelocities = new Float32Array(sprayCount * 3);
  for (let i = 0; i < sprayCount; i++) {
    sprayPositions[i * 3] = (Math.random() - 0.5) * 280;
    sprayPositions[i * 3 + 1] = 2 + Math.random() * 19;
    sprayPositions[i * 3 + 2] = -6 - Math.random() * 12;
    sprayVelocities[i * 3] = (Math.random() - 0.5) * 3.0;
    sprayVelocities[i * 3 + 1] = 2.4 + Math.random() * 4.8;
    sprayVelocities[i * 3 + 2] = -4.0 - Math.random() * 6.5;
  }
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPositions, 3));
  const sprayMat = new THREE.PointsMaterial({
    color: 0xdcc6a4,
    size: 2.35,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
  waveGroup.add(sprayPoints);
  disposables.push(sprayGeo, sprayMat);

  group.add(waveGroup);

  // Swirling fast-rushing muddy floodwater canvas texture (repeats seamlessly as it races inland!)
  const fCanvas = document.createElement('canvas');
  fCanvas.width = 512;
  fCanvas.height = 512;
  const fCtx = fCanvas.getContext('2d')!;
  fCtx.fillStyle = '#5c4024';
  fCtx.fillRect(0, 0, 512, 512);
  // Dark silt patches & lighter clay streaks aligned along the flow direction (Y axis)
  for (let i = 0; i < 160; i++) {
    const fx = Math.random() * 512;
    const fy = Math.random() * 512;
    const fw = 8 + Math.random() * 26;
    const fh = 38 + Math.random() * 110;
    const r = Math.random();
    if (r < 0.36) {
      fCtx.fillStyle = `rgba(54, 34, 15, ${0.32 + Math.random() * 0.25})`; // deep mud
    } else if (r < 0.74) {
      fCtx.fillStyle = `rgba(128, 92, 52, ${0.28 + Math.random() * 0.25})`; // clay brown
    } else {
      fCtx.fillStyle = `rgba(218, 196, 162, ${0.22 + Math.random() * 0.28})`; // dirty rushing foam streaks
    }
    fCtx.beginPath();
    fCtx.ellipse(fx, fy, fw, fh, (Math.random() - 0.5) * 0.16, 0, Math.PI * 2);
    fCtx.fill();
    // Wrap vertically so streaks tile seamlessly
    if (fy + fh > 512) {
      fCtx.beginPath();
      fCtx.ellipse(fx, fy - 512, fw, fh, 0, 0, Math.PI * 2);
      fCtx.fill();
    }
    if (fy - fh < 0) {
      fCtx.beginPath();
      fCtx.ellipse(fx, fy + 512, fw, fh, 0, 0, Math.PI * 2);
      fCtx.fill();
    }
  }
  const floodTex = new THREE.CanvasTexture(fCanvas);
  floodTex.wrapS = THREE.RepeatWrapping;
  floodTex.wrapT = THREE.RepeatWrapping;
  floodTex.repeat.set(9, 10);
  floodTex.colorSpace = THREE.SRGBColorSpace;

  // Rising Muddy Floodwater Sheet covering the entire city & lower jungle
  const floodGeo = new THREE.PlaneGeometry(360, 380, 14, 14);
  const floodMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: floodTex,
    normalMap: textures.riverNormal,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughness: 0.24,
    metalness: 0.04,
    clearcoat: 0.72,
    clearcoatRoughness: 0.18,
    transparent: true,
    opacity: 0.9,
  });
  const floodMesh = new THREE.Mesh(floodGeo, floodMat);
  floodMesh.rotation.x = -Math.PI / 2;
  floodMesh.position.set(0, -1.2, 200);
  floodMesh.visible = false;
  floodMesh.receiveShadow = true;
  group.add(floodMesh);
  disposables.push(floodGeo, floodMat);

  // Floating Tsunami Debris (wooden planks, crates, oil barrels, tree logs, plastic drums) sweeping inland!
  const debrisGroup = new THREE.Group();
  debrisGroup.visible = false;
  const debrisItems: DebrisItem[] = [];
  const plankGeo = new THREE.BoxGeometry(2.6, 0.14, 0.42);
  const crateGeo = new THREE.BoxGeometry(1.1, 0.85, 1.1);
  const barrelGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.25, 10);
  const branchGeo = new THREE.CylinderGeometry(0.18, 0.28, 3.2, 8);
  branchGeo.rotateZ(Math.PI / 2);
  const plankMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.86 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x8f6237, roughness: 0.9 });
  const barrelRedMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.55, metalness: 0.35 });
  const barrelBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.48, metalness: 0.25 });
  const branchMat = new THREE.MeshStandardMaterial({ color: 0x453120, roughness: 0.94 });
  disposables.push(plankGeo, crateGeo, barrelGeo, branchGeo, plankMat, crateMat, barrelRedMat, barrelBlueMat, branchMat);

  for (let i = 0; i < 34; i++) {
    const kind = i % 5;
    let mesh: THREE.Mesh;
    if (kind === 0) mesh = new THREE.Mesh(plankGeo, plankMat);
    else if (kind === 1) mesh = new THREE.Mesh(crateGeo, crateMat);
    else if (kind === 2) mesh = new THREE.Mesh(barrelGeo, barrelRedMat);
    else if (kind === 3) mesh = new THREE.Mesh(branchGeo, branchMat);
    else mesh = new THREE.Mesh(barrelGeo, barrelBlueMat);
    if (kind === 2 || kind === 4) mesh.rotation.z = Math.PI / 2;
    const dx = -85 + Math.random() * 170;
    const dz = 175 + Math.random() * 175;
    mesh.position.set(dx, 1.8, dz);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    debrisGroup.add(mesh);
    debrisItems.push({
      mesh,
      x: dx,
      z: dz,
      speedMul: 0.82 + Math.random() * 0.58,
      rotSpdX: (Math.random() - 0.5) * 1.1,
      rotSpdY: (Math.random() - 0.5) * 1.6,
      rotSpdZ: (Math.random() - 0.5) * 0.9,
      phase: Math.random() * Math.PI * 2,
    });
  }
  group.add(debrisGroup);

  // Thick Post-Tsunami Brown Mud Coverage Layer (after 10 minutes)
  const mudGeo = new THREE.PlaneGeometry(340, 260, 1, 1);
  const mudMat = new THREE.MeshPhysicalMaterial({
    color: 0x4b321d,
    normalMap: textures.groundNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.36,
    metalness: 0.04,
    clearcoat: 0.42,
    clearcoatRoughness: 0.28,
    transparent: true,
    opacity: 0,
  });
  const mudOverlay = new THREE.Mesh(mudGeo, mudMat);
  mudOverlay.rotation.x = -Math.PI / 2;
  mudOverlay.position.set(0, CITY_BASE_Y + 0.095, 232);
  mudOverlay.receiveShadow = true;
  mudOverlay.visible = false;
  group.add(mudOverlay);
  disposables.push(mudGeo, mudMat);

  // Shiny shallow mud puddles scattered across streets & courtyard
  const mudPuddles: THREE.Mesh[] = [];
  const puddleGeo = new THREE.CircleGeometry(1, 18);
  const puddleMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b2615,
    roughness: 0.14,
    metalness: 0.12,
    clearcoat: 0.85,
    transparent: true,
    opacity: 0,
  });
  disposables.push(puddleGeo, puddleMat);

  const puddleSpots = [
    { x: 28, z: 224, rx: 4.5, rz: 6.2 },
    { x: 28, z: 262, rx: 4.8, rz: 5.5 },
    { x: 28, z: 294, rx: 5.2, rz: 4.8 },
    { x: 28, z: 328, rx: 4.6, rz: 6.5 },
    { x: 36, z: 332, rx: 3.4, rz: 4.2 },
    { x: 10, z: 248, rx: 4.4, rz: 3.8 },
    { x: -16, z: 248, rx: 4.2, rz: 4.0 },
    { x: -46, z: 268, rx: 4.5, rz: 5.8 },
    { x: -46, z: 318, rx: 5.0, rz: 4.8 },
    { x: 52, z: 248, rx: 5.5, rz: 3.8 },
    { x: 60, z: 290, rx: 4.8, rz: 4.2 },
    { x: 16, z: 185, rx: 5.0, rz: 6.0 },
    { x: 28, z: 145, rx: 5.5, rz: 6.5 },
  ];
  puddleSpots.forEach((ps) => {
    const p = new THREE.Mesh(puddleGeo, puddleMat);
    p.rotation.x = -Math.PI / 2;
    p.scale.set(ps.rx, ps.rz, 1);
    p.position.set(ps.x, CITY_BASE_Y + 0.11, ps.z);
    p.visible = false;
    group.add(p);
    mudPuddles.push(p);
  });

  const mudSplashGeo = new THREE.SphereGeometry(0.11, 6, 5);
  const mudSplashMat = new THREE.MeshStandardMaterial({ color: 0x3b2615, roughness: 0.45 });
  disposables.push(mudSplashGeo, mudSplashMat);

  scene.add(group);

  return {
    group,
    oceanMesh,
    foamBand,
    waveGroup,
    waveWallMat,
    sprayPoints,
    sprayVelocities,
    floodMesh,
    floodMat,
    floodTex,
    waveTex,
    debrisGroup,
    debrisItems,
    mudOverlay,
    mudMat,
    mudPuddles,
    mudSplashGeo,
    mudSplashMat,
    dispose: () => {
      floodTex.dispose();
      waveTex.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function buildRescueLog(scene: THREE.Scene, textures: ProceduralTexturePack): RescueLogRig {
  const g = new THREE.Group();
  const barkMat = new THREE.MeshPhysicalMaterial({
    map: textures.woodPlankMap,
    normalMap: textures.woodPlankNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.55,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25,
    color: 0x5c381f,
  });
  const endMat = new THREE.MeshStandardMaterial({ color: 0xa17347, roughness: 0.85 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xd9b372, roughness: 0.92 });

  // Heavy floating jungle timber log (~6.2m long, sturdy enough for player + 4 kids + residents)
  const logGeo = new THREE.CylinderGeometry(0.62, 0.72, 6.2, 16, 4);
  logGeo.rotateX(Math.PI / 2);
  const logMesh = new THREE.Mesh(logGeo, barkMat);
  logMesh.position.y = 0.22;
  logMesh.castShadow = true;
  logMesh.receiveShadow = true;
  g.add(logMesh);

  // Side stabilizer branch log tied together for realism & stability
  const sideGeo = new THREE.CylinderGeometry(0.32, 0.36, 4.8, 12);
  sideGeo.rotateX(Math.PI / 2);
  const sideL = new THREE.Mesh(sideGeo, barkMat);
  sideL.position.set(-0.76, 0.14, 0.1);
  sideL.castShadow = true;
  const sideR = new THREE.Mesh(sideGeo, barkMat);
  sideR.position.set(0.76, 0.14, 0.1);
  sideR.castShadow = true;
  g.add(sideL, sideR);

  // Flat end rings
  const ringF = new THREE.Mesh(new THREE.CircleGeometry(0.6, 16), endMat);
  ringF.position.set(0, 0.22, 3.11);
  const ringB = new THREE.Mesh(new THREE.CircleGeometry(0.7, 16), endMat);
  ringB.rotation.y = Math.PI;
  ringB.position.set(0, 0.22, -3.11);
  g.add(ringF, ringB);

  // Coiled rope lashings & grab rings
  [-1.6, 0, 1.6].forEach((rz) => {
    const lash = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 8, 18), ropeMat);
    lash.scale.set(1.15, 0.56, 1);
    lash.position.set(0, 0.2, rz);
    g.add(lash);
  });

  // Pulsing rescue glow ring underneath when waiting to be grabbed
  const ringMesh = new THREE.Mesh(
    new THREE.RingGeometry(1.5, 1.95, 28),
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    }),
  );
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.08;
  g.add(ringMesh);

  g.visible = false;
  scene.add(g);

  return {
    group: g,
    x: 28,
    y: CITY_BASE_Y,
    z: 270,
    rotY: 0,
    velX: 0,
    velZ: 0,
    ringMesh,
    seatOffsets: [
      { x: -0.35, y: 0.78, z: -0.55 },
      { x: 0.35, y: 0.78, z: -1.15 },
      { x: -0.32, y: 0.78, z: -1.8 },
      { x: 0.32, y: 0.78, z: -2.4 },
      { x: 0, y: 0.82, z: 0.35 },
      { x: -0.4, y: 0.76, z: 1.15 },
      { x: 0.4, y: 0.76, z: 1.15 },
      { x: 0, y: 0.76, z: 1.85 },
    ],
  };
}

export function createDoctorCoatOverlay(): THREE.Group {
  const coat = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.55 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 });

  // White coat torso jacket shell around player (~1.78m height rig)
  const torsoCoat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.25), whiteMat);
  torsoCoat.position.set(0, 1.21, 0);
  coat.add(torsoCoat);

  // Coat skirt flaps
  const skirtL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.23), whiteMat);
  skirtL.position.set(-0.11, 0.82, -0.02);
  const skirtR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.23), whiteMat);
  skirtR.position.set(0.11, 0.82, -0.02);
  coat.add(skirtL, skirtR);

  // Teal collar lapels
  const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.03), trimMat);
  lapelL.position.set(-0.07, 1.36, 0.125);
  lapelL.rotation.z = -0.22;
  const lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.03), trimMat);
  lapelR.position.set(0.07, 1.36, 0.125);
  lapelR.rotation.z = 0.22;
  coat.add(lapelL, lapelR);

  // Red cross pocket badge
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.075, 0.015), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
  crossV.position.set(0.12, 1.32, 0.13);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.025, 0.015), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
  crossH.position.set(0.12, 1.32, 0.13);
  coat.add(crossV, crossH);

  // Stethoscope draped around neck
  const steth = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.016, 8, 18, Math.PI * 1.15), trimMat);
  steth.rotation.x = Math.PI * 0.44;
  steth.rotation.z = Math.PI * 0.92;
  steth.position.set(0, 1.46, 0.07);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.016, 12), metalMat);
  disc.rotation.x = Math.PI / 2;
  disc.position.set(0, 1.3, 0.138);
  coat.add(steth, disc);

  return coat;
}

export function buildKeralaHospital(scene: THREE.Scene, _textures: ProceduralTexturePack): HospitalRefs {
  const g = new THREE.Group();
  const wallColliders: WallBoxCollider[] = [];
  const signTextures: THREE.Texture[] = [];
  const floorY = HOSPITAL_BOUNDS.floorY;

  const whiteWall = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 });
  const tealAccent = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.52 });
  const floorTile = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.34, metalness: 0.08 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.15,
    metalness: 0.15,
    transparent: true,
    opacity: 0.45,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x991b1b,
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });

  // Main ground floor slab (x: 38..60, z: 321..341)
  const w = 22;
  const d = 20;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), floorTile);
  slab.position.set(HOSPITAL_POS.x, floorY - 0.12, HOSPITAL_POS.z);
  slab.receiveShadow = true;
  g.add(slab);

  // Subtle exterior entrance ramp facing West onto Main Ave
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 7.6), floorTile);
  ramp.position.set(HOSPITAL_BOUNDS.minX - 2.0, floorY - 0.12, HOSPITAL_POS.z);
  ramp.receiveShadow = true;
  g.add(ramp);

  // Walls (4.1m tall ground floor, wide open 6.4m doorway on West side facing Main Ave!)
  const wallH = 4.1;
  const addWall = (minX: number, maxX: number, minZ: number, maxZ: number, mat = whiteWall) => {
    const ww = maxX - minX;
    const dd = maxZ - minZ;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(ww, wallH, dd), mat);
    mesh.position.set((minX + maxX) / 2, floorY + wallH / 2, (minZ + maxZ) / 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    wallColliders.push({ minX, maxX, minZ, maxZ });
  };

  addWall(38, 60, 321, 321.5); // North
  addWall(38, 60, 340.5, 341); // South
  addWall(59.5, 60, 321, 341); // East
  // West facade with wide central entrance (z = 327.6..334.4 open)
  addWall(38, 38.5, 321, 327.6);
  addWall(38, 38.5, 334.4, 341);

  // Glass window strip panels above lower sill feel on N/S facades
  [321.02, 340.98].forEach((wz) => {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(16, 1.3, 0.08), glassMat);
    strip.position.set(HOSPITAL_POS.x, floorY + 2.5, wz);
    g.add(strip);
  });

  // Second story decorative upper ward block (raised visually above open interior)
  const upperBlock = new THREE.Mesh(new THREE.BoxGeometry(22.4, 3.6, 20.4), whiteWall);
  upperBlock.position.set(HOSPITAL_POS.x, floorY + wallH + 1.8, HOSPITAL_POS.z);
  upperBlock.castShadow = true;
  upperBlock.receiveShadow = true;
  g.add(upperBlock);

  const upperBand = new THREE.Mesh(new THREE.BoxGeometry(22.7, 0.55, 20.7), tealAccent);
  upperBand.position.set(HOSPITAL_POS.x, floorY + wallH + 0.3, HOSPITAL_POS.z);
  g.add(upperBand);

  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(23.2, 0.38, 21.2), roofMat);
  roofCap.position.set(HOSPITAL_POS.x, floorY + wallH + 3.75, HOSPITAL_POS.z);
  g.add(roofCap);

  // Second floor reflective windows facing West & South
  [324.5, 329, 333.5, 337.5].forEach((wz) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.6, 2.4), glassMat);
    win.position.set(HOSPITAL_BOUNDS.minX - 0.25, floorY + wallH + 1.9, wz);
    g.add(win);
  });

  // Illuminated Red Cross Emblem on West facade & Roof beacon
  const makeCross = (x: number, y: number, z: number, scale: number) => {
    const cg = new THREE.Group();
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.22 * scale, 1.8 * scale, 0.55 * scale), redMat);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.22 * scale, 0.55 * scale, 1.8 * scale), redMat);
    cg.add(vBar, hBar);
    cg.position.set(x, y, z);
    return cg;
  };
  g.add(makeCross(HOSPITAL_BOUNDS.minX - 0.4, floorY + wallH + 2.1, HOSPITAL_POS.z, 1.15));
  g.add(makeCross(HOSPITAL_POS.x, floorY + wallH + 5.2, HOSPITAL_POS.z, 1.45));

  // Malayalam Hospital Signboard above portico
  const signTex = createMalayalamSignTexture(
    'ആശുപത്രി · HOSPITAL',
    'സഹകരണ ആശുപത്രി · 24x7 EMERGENCY',
    '#f8fafc',
    '#0f766e',
    '#dc2626',
  );
  signTextures.push(signTex);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0xffffff,
    emissiveMap: signTex,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.6, 7.2), signMat);
  signBoard.position.set(HOSPITAL_BOUNDS.minX - 0.35, floorY + 4.35, HOSPITAL_POS.z);
  g.add(signBoard);

  // Entrance Portico Canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 8.2), tealAccent);
  canopy.position.set(HOSPITAL_BOUNDS.minX - 2.1, floorY + 3.45, HOSPITAL_POS.z);
  canopy.castShadow = true;
  g.add(canopy);
  [327.4, 334.6].forEach((pz) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.45, 10), whiteWall);
    col.position.set(HOSPITAL_BOUNDS.minX - 3.8, floorY + 1.72, pz);
    g.add(col);
  });

  // Soft interior lighting
  const wardLight1 = new THREE.PointLight(0xe0f2fe, 5.2, 22, 1.4);
  wardLight1.position.set(47, floorY + 3.5, 326);
  const wardLight2 = new THREE.PointLight(0xe0f2fe, 5.2, 22, 1.4);
  wardLight2.position.set(47, floorY + 3.5, 336);
  g.add(wardLight1, wardLight2);

  // 8 Clean Hospital Beds (4 along north wall, 4 along south wall) with IV drip stands
  const beds: HospitalBedSpot[] = [];
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.55, roughness: 0.35 });
  const sheetMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.85 });
  const ivPoleMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.25 });

  const buildBed = (id: string, bx: number, bz: number, rotY: number) => {
    const bg = new THREE.Group();
    bg.position.set(bx, floorY, bz);
    bg.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 2.25), frameMat);
    frame.position.y = 0.54;
    const matt = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.16, 2.12), sheetMat);
    matt.position.y = 0.67;
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.08, 1.2), blanketMat);
    blanket.position.set(0, 0.77, 0.42);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.38), sheetMat);
    pillow.position.set(0, 0.81, -0.78);
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.55, 0.08), frameMat);
    headboard.position.set(0, 0.82, -1.1);
    bg.add(frame, matt, blanket, pillow, headboard);
    [[-0.5, -1.0], [0.5, -1.0], [-0.5, 1.0], [0.5, 1.0]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.54, 8), frameMat);
      leg.position.set(lx, 0.27, lz);
      bg.add(leg);
    });
    // IV drip stand beside bed
    const ivPole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.9, 8), ivPoleMat);
    ivPole.position.set(0.72, 0.95, -0.65);
    const ivBag = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.22, 0.06),
      new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.8, roughness: 0.2 }),
    );
    ivBag.position.set(0.72, 1.72, -0.65);
    bg.add(ivPole, ivBag);

    g.add(bg);
    beds.push({ id, x: bx, y: floorY + 0.74, z: bz, rotY });
  };

  [43.8, 47.4, 51.0, 54.6].forEach((bx, i) => {
    buildBed(`child_${i}`, bx, 323.6, 0);
    buildBed(`res_${i}`, bx, 338.4, Math.PI);
  });

  // Glowing vitals monitor stand near east ward desk
  const monitorStand = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 2.8), tealAccent);
  monitorStand.position.set(57.8, floorY + 0.45, 331);
  const monitorScreenMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x10b981,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const monitorBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, 0.88), monitorScreenMat);
  monitorBox.position.set(57.7, floorY + 1.25, 331);
  g.add(monitorStand, monitorBox);

  // Doctor Coat Station (inside entrance right beside reception)
  const doctorStation = { x: 42.2, z: 331.0 };
  const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.14, 16), tealAccent);
  standBase.position.set(doctorStation.x, floorY + 0.07, doctorStation.z);
  const rackPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.85, 8), ivPoleMat);
  rackPole.position.set(doctorStation.x, floorY + 0.92, doctorStation.z);
  const hangingCoat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.92, 0.22), whiteWall);
  hangingCoat.position.set(doctorStation.x, floorY + 1.22, doctorStation.z);
  const coatLabelTex = createMalayalamSignTexture('ഡോക്ടർ കോട്ട്', 'WEAR COAT (E)', '#0f766e', '#ffffff', '#fde047');
  signTextures.push(coatLabelTex);
  const coatLabel = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.56, 1.5),
    new THREE.MeshStandardMaterial({ map: coatLabelTex, emissive: 0x0f766e, emissiveMap: coatLabelTex, emissiveIntensity: 0.5 }),
  );
  coatLabel.position.set(doctorStation.x, floorY + 2.25, doctorStation.z);
  const doctorRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.28, 28),
    new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
  );
  doctorRing.rotation.x = -Math.PI / 2;
  doctorRing.position.set(doctorStation.x, floorY + 0.06, doctorStation.z);
  g.add(standBase, rackPole, hangingCoat, coatLabel, doctorRing);

  // Parked Realistic 108 Ambulance outside North-West of Hospital plaza
  const amb = new THREE.Group();
  amb.position.set(36.2, CITY_BASE_Y, 320.2);
  amb.rotation.y = Math.PI * 0.5;
  const ambBody = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.05, 4.9), whiteWall);
  ambBody.position.y = 1.45;
  ambBody.castShadow = true;
  const ambStripe = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.28, 4.95), redMat);
  ambStripe.position.y = 1.25;
  const ambWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 0.14), glassMat);
  ambWindshield.position.set(0, 1.85, 2.43);
  const ambLightR = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.8 });
  const ambLightB = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0.2 });
  const beaconL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.28), ambLightR);
  beaconL.position.set(-0.42, 2.58, 1.35);
  const beaconR = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.28), ambLightB);
  beaconR.position.set(0.42, 2.58, 1.35);
  amb.add(ambBody, ambStripe, ambWindshield, beaconL, beaconR);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
  [[-1.08, 1.5], [1.08, 1.5], [-1.08, -1.5], [1.08, -1.5]].forEach(([wx, wz]) => {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 14), wheelMat);
    wh.rotation.z = Math.PI / 2;
    wh.position.set(wx, 0.42, wz);
    amb.add(wh);
  });
  g.add(amb);

  scene.add(g);

  return {
    group: g,
    wallColliders,
    beds,
    doctorStation,
    doctorRing,
    ambulanceLights: [ambLightR, ambLightB],
    monitorScreenMat,
    dispose: () => {
      signTextures.forEach((t) => t.dispose());
    },
  };
}
