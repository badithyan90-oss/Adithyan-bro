import * as THREE from 'three';

export interface PoliceVehicle {
  group: THREE.Group;
  x: number;
  y: number;
  z: number;
  targetZ: number;
  wheels: THREE.Object3D[];
  lightRed: THREE.MeshStandardMaterial;
  lightBlue: THREE.MeshStandardMaterial;
  laneX: number;
}

export interface PoliceOfficer {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftKnee: THREE.Object3D;
  rightKnee: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftElbow: THREE.Object3D;
  rightElbow: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  dir: number;
  phase: number;
  squadIdx: number;
  slotInSquad: number;
  visible: boolean;
}

export type PolicePhase = 'idle' | 'arriving' | 'chasing' | 'returning';

export interface PoliceForceRefs {
  group: THREE.Group;
  vehicles: PoliceVehicle[];
  officers: PoliceOfficer[];
  phase: PolicePhase;
  chaseTimer: number;
  dispose: () => void;
}

const TOTAL_OFFICERS = 39;

function createKeralaPoliceSideDecal(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 128);
  // Official Kerala Police Navy & Crimson Chevron Band
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(0, 52, 512, 34);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 86, 512, 12);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 46, 512, 6);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('KERALA POLICE', 256, 69);
  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('EMERGENCY 112', 256, 26);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPolicePlateTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 58);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(6, 6, 36, 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('POL', 24, 32);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('KL 01 P 2025', 146, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildPoliceForce(scene: THREE.Scene): PoliceForceRefs {
  const group = new THREE.Group();
  const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];

  const sideDecalTex = createKeralaPoliceSideDecal();
  const plateTex = createPolicePlateTexture();
  disposables.push(sideDecalTex, plateTex);

  // Glossy clearcoat official white paint & matte rubber/steel trim (shared for mobile FPS!)
  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.24,
    metalness: 0.14,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const decalMat = new THREE.MeshPhysicalMaterial({
    map: sideDecalTex,
    roughness: 0.26,
    metalness: 0.1,
    clearcoat: 0.88,
  });
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.45 });
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.35, metalness: 0.22 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.94 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.86 });
  const bullbarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.32 });
  const headLampMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef08a,
    emissiveIntensity: 1.35,
    roughness: 0.15,
  });
  const tailLampMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0xef4444,
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });

  // Beveled realistic Kerala Police SUV / Bolero profile (side view extruded along X)
  const lowerShape = new THREE.Shape();
  lowerShape.moveTo(-2.35, 0.48);
  lowerShape.lineTo(2.32, 0.48);
  lowerShape.quadraticCurveTo(2.42, 0.56, 2.38, 1.04); // rounded front nose
  lowerShape.lineTo(2.26, 1.24); // front grille top
  lowerShape.lineTo(1.06, 1.32); // gently sloped curved bonnet
  lowerShape.lineTo(0.84, 1.36);
  lowerShape.lineTo(-2.22, 1.36);
  lowerShape.quadraticCurveTo(-2.4, 1.32, -2.38, 0.52);
  lowerShape.closePath();
  const lowerGeo = new THREE.ExtrudeGeometry(lowerShape, {
    depth: 1.98,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.07,
    bevelSegments: 2,
  });
  lowerGeo.translate(0, 0, -0.99);
  lowerGeo.rotateY(-Math.PI / 2);

  // Sculpted slightly tapered SUV cabin roof
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-2.12, 1.32);
  cabinShape.lineTo(0.95, 1.32);
  cabinShape.lineTo(0.46, 2.08); // raked front windshield
  cabinShape.quadraticCurveTo(0.38, 2.18, 0.22, 2.18);
  cabinShape.lineTo(-1.92, 2.18);
  cabinShape.quadraticCurveTo(-2.14, 2.16, -2.18, 1.96);
  cabinShape.closePath();
  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 1.84,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  cabinGeo.translate(0, 0, -0.92);
  cabinGeo.rotateY(-Math.PI / 2);

  const archGeo = new THREE.TorusGeometry(0.48, 0.08, 7, 14, Math.PI);
  archGeo.rotateY(Math.PI / 2);
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.32, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const sirenPodGeo = new THREE.BoxGeometry(0.56, 0.16, 0.3);
  const sideDecalGeo = new THREE.PlaneGeometry(3.8, 0.68);
  const plateGeo = new THREE.PlaneGeometry(0.68, 0.17);

  // Khaki officer shared materials
  const khakiShirtMat = new THREE.MeshStandardMaterial({ color: 0xb59b6a, roughness: 0.82 });
  const khakiPantMat = new THREE.MeshStandardMaterial({ color: 0x8f764a, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xa46d44, roughness: 0.72 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x172554, roughness: 0.7 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x3b1d0d, roughness: 0.75 });
  const lathiMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.78 });
  const badgeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65 });

  disposables.push(
    whiteMat,
    decalMat,
    plateMat,
    navyMat,
    glassMat,
    rubberMat,
    rimMat,
    bullbarMat,
    headLampMat,
    tailLampMat,
    amberMat,
    lowerGeo,
    cabinGeo,
    archGeo,
    wheelGeo,
    rimGeo,
    sirenPodGeo,
    sideDecalGeo,
    plateGeo,
    khakiShirtMat,
    khakiPantMat,
    skinMat,
    capMat,
    beltMat,
    lathiMat,
    badgeMat,
    shoeMat,
  );

  // Build 3 realistic sculpted Kerala Police Patrol SUVs / Boleros
  const vehicles: PoliceVehicle[] = [];
  const vehicleSpecs = [
    { laneX: 25.0, targetZ: 266 },
    { laneX: 31.0, targetZ: 271 },
    { laneX: 28.0, targetZ: 279 },
  ];

  vehicleSpecs.forEach((spec) => {
    const vg = new THREE.Group();
    const lightRed = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.2,
      roughness: 0.15,
    });
    const lightBlue = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.2,
      roughness: 0.15,
    });
    disposables.push(lightRed, lightBlue);

    const lowerBody = new THREE.Mesh(lowerGeo, whiteMat);
    lowerBody.castShadow = true;
    const cabin = new THREE.Mesh(cabinGeo, whiteMat);
    cabin.castShadow = true;

    // Raised hood power bulge
    const hoodScoop = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 1.05), whiteMat);
    hoodScoop.position.set(0, 1.38, 1.66);
    hoodScoop.rotation.x = 0.06;

    // KERALA POLICE side livery decals
    const decalL = new THREE.Mesh(sideDecalGeo, decalMat);
    decalL.position.set(-1.075, 0.96, -0.05);
    decalL.rotation.y = -Math.PI / 2;
    const decalR = new THREE.Mesh(sideDecalGeo, decalMat);
    decalR.position.set(1.075, 0.96, -0.05);
    decalR.rotation.y = Math.PI / 2;

    // Slanted dark tinted front windshield + rubber seal + rear window + side windows
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.62, 0.08), glassMat);
    frontGlass.position.set(0, 1.74, 0.72);
    frontGlass.rotation.x = -0.58;
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.56, 0.08), glassMat);
    rearGlass.position.set(0, 1.76, -2.14);
    const sideGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.54, 2.38), glassMat);
    sideGlassL.position.set(-0.96, 1.75, -0.78);
    const sideGlassR = sideGlassL.clone();
    sideGlassR.position.x = 0.96;

    // Side wing mirrors
    [-1.12, 1.12].forEach((mx) => {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.12), rubberMat);
      mirror.position.set(mx, 1.48, 0.72);
      vg.add(mirror);
    });

    // Heavy front steel bumper + tubular bull bar + fog lamps
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.24, 0.26), bullbarMat);
    frontBumper.position.set(0, 0.54, 2.44);
    const bullBarTop = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.09, 0.09), bullbarMat);
    bullBarTop.position.set(0, 0.98, 2.58);
    const bullBarL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.52, 8), bullbarMat);
    bullBarL.position.set(-0.56, 0.74, 2.56);
    const bullBarR = bullBarL.clone();
    bullBarR.position.x = 0.56;

    // Front grille + slats + dual headlights + indicators
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.34, 0.08), rubberMat);
    grille.position.set(0, 1.0, 2.42);
    for (let s = -2; s <= 2; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.05), rimMat);
      slat.position.set(s * 0.22, 1.0, 2.46);
      vg.add(slat);
    }
    [-0.78, 0.78].forEach((hx) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.08), headLampMat);
      lamp.position.set(hx, 1.02, 2.42);
      const ind = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.08), amberMat);
      ind.position.set(hx * 1.18, 0.84, 2.41);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.08), tailLampMat);
      tail.position.set(hx * 1.04, 1.08, -2.44);
      vg.add(lamp, ind, tail);
    });

    // License plates front & rear
    const plateF = new THREE.Mesh(plateGeo, plateMat);
    plateF.position.set(0, 0.56, 2.59);
    const plateR = new THREE.Mesh(plateGeo, plateMat);
    plateR.position.set(0, 0.86, -2.46);
    plateR.rotation.y = Math.PI;

    // Tailgate-mounted spare tyre!
    const spareWheel = new THREE.Mesh(wheelGeo, rubberMat);
    spareWheel.rotation.y = Math.PI / 2;
    spareWheel.position.set(0.22, 1.15, -2.56);
    const spareRim = new THREE.Mesh(rimGeo, rimMat);
    spareRim.rotation.y = Math.PI / 2;
    spareRim.position.set(0.22, 1.15, -2.58);

    // Roof rack base + sleek polycarbonate red/blue strobe lightbar!
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.38), bullbarMat);
    barBase.position.set(0, 2.24, 0.05);
    const barCenter = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.3), whiteMat);
    barCenter.position.set(0, 2.34, 0.05);
    const barL = new THREE.Mesh(sirenPodGeo, lightRed);
    barL.position.set(-0.4, 2.34, 0.05);
    const barR = new THREE.Mesh(sirenPodGeo, lightBlue);
    barR.position.set(0.4, 2.34, 0.05);

    // Flared wheel arches + 4 spinning deep-tread tyres with metallic alloy rims
    const wheels: THREE.Object3D[] = [];
    [
      [-1.08, 1.48],
      [1.08, 1.48],
      [-1.08, -1.48],
      [1.08, -1.48],
    ].forEach(([wx, wz]) => {
      const arch = new THREE.Mesh(archGeo, rubberMat);
      arch.position.set(wx * 0.96, 0.44, wz);
      vg.add(arch);

      const whGroup = new THREE.Group();
      whGroup.position.set(wx, 0.42, wz);
      const tire = new THREE.Mesh(wheelGeo, rubberMat);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, rimMat);
      whGroup.add(tire, rim);
      wheels.push(whGroup);
      vg.add(whGroup);
    });

    vg.add(
      lowerBody,
      cabin,
      hoodScoop,
      decalL,
      decalR,
      frontGlass,
      rearGlass,
      sideGlassL,
      sideGlassR,
      frontBumper,
      bullBarTop,
      bullBarL,
      bullBarR,
      grille,
      plateF,
      plateR,
      spareWheel,
      spareRim,
      barBase,
      barCenter,
      barL,
      barR,
    );
    vg.visible = false;
    group.add(vg);
    vehicles.push({
      group: vg,
      x: spec.laneX,
      y: 0.92,
      z: 356,
      targetZ: spec.targetZ,
      wheels,
      lightRed,
      lightBlue,
      laneX: spec.laneX,
    });
  });

  // Shared articulated geometries for all 39 uniformed Police Officers (thigh/knee/calf + upper/elbow/forearm!)
  const thighGeo = new THREE.BoxGeometry(0.145, 0.42, 0.155);
  thighGeo.translate(0, -0.21, 0);
  const calfGeo = new THREE.BoxGeometry(0.125, 0.4, 0.135);
  calfGeo.translate(0, -0.2, 0);
  const shoeGeo = new THREE.BoxGeometry(0.15, 0.095, 0.25);
  shoeGeo.translate(0, -0.43, 0.045);

  const torsoGeo = new THREE.BoxGeometry(0.38, 0.54, 0.22);
  const upperArmGeo = new THREE.BoxGeometry(0.11, 0.29, 0.115);
  upperArmGeo.translate(0, -0.145, 0);
  const forearmGeo = new THREE.BoxGeometry(0.092, 0.28, 0.096);
  forearmGeo.translate(0, -0.14, 0);

  const headGeo = new THREE.SphereGeometry(0.115, 8, 7);
  const capGeo = new THREE.CylinderGeometry(0.125, 0.118, 0.09, 10);
  const visorGeo = new THREE.BoxGeometry(0.19, 0.025, 0.12);
  const beltGeo = new THREE.BoxGeometry(0.4, 0.065, 0.24);
  const badgeGeo = new THREE.BoxGeometry(0.055, 0.055, 0.02);
  const lathiGeo = new THREE.CylinderGeometry(0.02, 0.024, 0.84, 6);
  lathiGeo.translate(0, -0.34, 0.26);
  lathiGeo.rotateX(0.6);

  disposables.push(thighGeo, calfGeo, shoeGeo, torsoGeo, upperArmGeo, forearmGeo, headGeo, capGeo, visorGeo, beltGeo, badgeGeo, lathiGeo);

  const officers: PoliceOfficer[] = [];
  for (let i = 0; i < TOTAL_OFFICERS; i++) {
    const og = new THREE.Group();
    const squadIdx = i % 3;
    const slotInSquad = Math.floor(i / 3);

    const makeOfficerLeg = (sx: number) => {
      const hip = new THREE.Group();
      hip.position.set(sx, 0.89, 0);
      hip.add(new THREE.Mesh(thighGeo, khakiPantMat));
      const knee = new THREE.Group();
      knee.position.set(0, -0.42, 0);
      knee.add(new THREE.Mesh(calfGeo, khakiPantMat));
      knee.add(new THREE.Mesh(shoeGeo, shoeMat));
      hip.add(knee);
      return { hip, knee };
    };
    const lLeg = makeOfficerLeg(-0.095);
    const rLeg = makeOfficerLeg(0.095);

    const torso = new THREE.Mesh(torsoGeo, khakiShirtMat);
    torso.position.y = 1.18;
    const belt = new THREE.Mesh(beltGeo, beltMat);
    belt.position.y = 0.94;
    const badge = new THREE.Mesh(badgeGeo, badgeMat);
    badge.position.set(-0.1, 1.28, 0.115);

    const makeOfficerArm = (sx: number, withLathi: boolean) => {
      const sh = new THREE.Group();
      sh.position.set(sx, 1.4, 0);
      sh.add(new THREE.Mesh(upperArmGeo, khakiShirtMat));
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.27, 0);
      elbow.add(new THREE.Mesh(forearmGeo, skinMat));
      if (withLathi) elbow.add(new THREE.Mesh(lathiGeo, lathiMat));
      sh.add(elbow);
      return { sh, elbow };
    };
    const lArm = makeOfficerArm(-0.24, false);
    const rArm = makeOfficerArm(0.24, true);

    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 1.61;
    head.scale.set(0.9, 1.08, 0.96);
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 1.71;
    const visor = new THREE.Mesh(visorGeo, rubberMat);
    visor.position.set(0, 1.675, 0.115);

    og.add(lLeg.hip, rLeg.hip, torso, belt, badge, lArm.sh, rArm.sh, head, cap, visor);
    og.visible = false;
    group.add(og);

    officers.push({
      group: og,
      leftLeg: lLeg.hip,
      rightLeg: rLeg.hip,
      leftKnee: lLeg.knee,
      rightKnee: rLeg.knee,
      leftArm: lArm.sh,
      rightArm: rArm.sh,
      leftElbow: lArm.elbow,
      rightElbow: rArm.elbow,
      x: vehicleSpecs[squadIdx].laneX,
      y: 0.92,
      z: 356,
      dir: Math.PI,
      phase: i * 0.45,
      squadIdx,
      slotInSquad,
      visible: false,
    });
  }

  scene.add(group);

  return {
    group,
    vehicles,
    officers,
    phase: 'idle',
    chaseTimer: 0,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

function animateOfficerRun(o: PoliceOfficer, amp: number, lathiSwing: boolean) {
  const sL = Math.sin(o.phase);
  const sR = -sL;
  o.leftLeg.rotation.x = sL * amp;
  o.rightLeg.rotation.x = sR * amp;
  o.leftKnee.rotation.x = Math.max(0.06, Math.sin(o.phase + 0.62) * (amp > 0.5 ? 1.02 : 0.72));
  o.rightKnee.rotation.x = Math.max(0.06, Math.sin(o.phase + Math.PI + 0.62) * (amp > 0.5 ? 1.02 : 0.72));
  o.leftArm.rotation.x = sR * amp * 0.85;
  o.leftElbow.rotation.x = -0.58 - Math.max(0, -o.leftArm.rotation.x) * 0.45;
  if (lathiSwing) {
    o.rightArm.rotation.x = -1.35 + Math.sin(o.phase * 1.15) * 0.5;
    o.rightElbow.rotation.x = -0.55;
  } else {
    o.rightArm.rotation.x = sL * amp * 0.85;
    o.rightElbow.rotation.x = -0.58 - Math.max(0, -o.rightArm.rotation.x) * 0.45;
  }
}

export function updatePoliceResponse(
  police: PoliceForceRefs,
  dt: number,
  elapsedTotal: number,
  raidPhase: 'idle' | 'marching' | 'hunting' | 'retreating',
  raiders: { x: number; z: number }[],
  groundYAt: (x: number, z: number) => number,
  floodLevel = -10,
): { justDispatched: boolean; shouldForceRetreat: boolean; active: boolean } {
  let justDispatched = false;
  let shouldForceRetreat = false;

  const raidersInTown =
    (raidPhase === 'marching' || raidPhase === 'hunting') &&
    raiders.some((r) => r.z > 215 && r.x > -52);

  if (police.phase === 'idle' && raidersInTown) {
    police.phase = 'arriving';
    police.chaseTimer = 0;
    justDispatched = true;
    police.vehicles.forEach((v) => {
      v.x = v.laneX;
      v.z = 352;
      v.group.visible = true;
      v.group.rotation.set(0, Math.PI, 0);
    });
    police.officers.forEach((o) => {
      o.group.visible = false;
      o.visible = false;
    });
  }

  if (police.phase === 'idle') {
    return { justDispatched: false, shouldForceRetreat: false, active: false };
  }

  // Blinking red/blue Kerala Police lightbars
  const blink = Math.floor(elapsedTotal * 7.5) % 2 === 0;
  police.vehicles.forEach((v) => {
    v.lightRed.emissiveIntensity = blink ? 2.6 : 0.15;
    v.lightBlue.emissiveIntensity = blink ? 0.15 : 2.6;
  });

  const isFlooded = floodLevel > 1.25;

  if (police.phase === 'arriving') {
    let allArrived = true;
    for (const v of police.vehicles) {
      if (isFlooded) {
        v.z -= dt * 8.4;
        if (v.z < 170) v.z = 348;
        v.group.position.set(v.x + Math.sin(elapsedTotal * 1.9 + v.laneX) * 0.9, floodLevel - 0.14 + Math.sin(elapsedTotal * 3.1 + v.laneX) * 0.28, v.z);
        v.group.rotation.z = Math.sin(elapsedTotal * 2.4 + v.laneX) * 0.22;
        v.group.rotation.x = Math.cos(elapsedTotal * 2.0 + v.laneX) * 0.16;
        allArrived = false;
        continue;
      }
      if (v.z > v.targetZ + 0.4) {
        const dz = v.z - v.targetZ;
        const spd = Math.min(20, dz * 1.4 + 4.5);
        v.z = Math.max(v.targetZ, v.z - spd * dt);
        for (const w of v.wheels) w.rotation.x += spd * dt * 1.8;
        allArrived = false;
      }
      v.group.position.set(v.x, 0.92, v.z);
      v.group.rotation.set(0, Math.PI, 0);
    }
    if (allArrived) {
      police.phase = 'chasing';
      police.chaseTimer = 0;
      for (const o of police.officers) {
        const v = police.vehicles[o.squadIdx];
        const col = (o.slotInSquad % 4) - 1.5;
        const row = Math.floor(o.slotInSquad / 4);
        o.x = v.x + col * 1.45;
        o.z = v.z - 2.6 - row * 1.45;
        o.y = Math.max(0.92, groundYAt(o.x, o.z));
        o.visible = true;
        o.group.visible = true;
        o.group.position.set(o.x, o.y, o.z);
      }
    }
  } else if (police.phase === 'chasing') {
    police.chaseTimer += dt;
    if (isFlooded) {
      // Sweep police patrol SUVs fast inland in the muddy torrent
      police.vehicles.forEach((v, idx) => {
        v.z -= dt * 7.6;
        if (v.z < 170) v.z = 348;
        v.group.position.set(v.x + Math.sin(elapsedTotal * 1.8 + idx) * 1.1, floodLevel - 0.14 + Math.sin(elapsedTotal * 2.8 + idx) * 0.28, v.z);
        v.group.rotation.z = Math.sin(elapsedTotal * 2.4 + idx) * 0.24;
        v.group.rotation.x = Math.cos(elapsedTotal * 2.1 + idx) * 0.15;
      });
    }
    if (police.chaseTimer > 4.2 && (raidPhase === 'marching' || raidPhase === 'hunting')) {
      shouldForceRetreat = true;
    }

    const fallbackTarget = { x: 28, z: 248 };
    const leadRaider = raiders.length > 0 ? raiders[0] : fallbackTarget;
    for (let i = 0; i < police.officers.length; i++) {
      const o = police.officers[i];
      if (isFlooded) {
        o.z -= dt * 8.6;
        if (o.z < 170) o.z = 348;
        o.x += Math.sin(elapsedTotal * 2.4 + i) * dt * 2.2;
        o.y = floodLevel - 0.68 + Math.sin(elapsedTotal * 3.8 + i) * 0.22;
        o.group.position.set(o.x, o.y, o.z);
        o.group.rotation.y += (i % 2 === 0 ? 1 : -1) * 1.35 * dt;
        o.group.rotation.z = Math.sin(elapsedTotal * 3.0 + i) * 0.48;
        o.leftArm.rotation.x = -2.4 + Math.sin(elapsedTotal * 9 + i) * 0.55;
        o.rightArm.rotation.x = -2.4 - Math.sin(elapsedTotal * 9 + i) * 0.55;
        continue;
      }
      const tgt = raiders.length > 0 ? raiders[i % raiders.length] : fallbackTarget;
      const spreadX = ((i % 7) - 3) * 1.45;
      const spreadZ = (Math.floor(i / 7) - 2.5) * 1.35;
      const tx = tgt.x + spreadX;
      const tz = tgt.z + spreadZ;
      const dx = tx - o.x;
      const dz = tz - o.z;
      const dist = Math.hypot(dx, dz);
      const speed = 11.4 + (i % 5) * 0.45;
      if (dist > 0.8) {
        const nx = o.x + (dx / dist) * Math.min(dist, speed * dt);
        const nz = o.z + (dz / dist) * Math.min(dist, speed * dt);
        o.x = THREE.MathUtils.clamp(nx, -62, 130);
        o.z = THREE.MathUtils.clamp(nz, 185, 348);
        o.dir = Math.atan2(dx, dz);
      }
      const onBridge = Math.abs(o.x) < 20 && Math.abs(o.z - 248) < 7.5;
      const gy = groundYAt(o.x, o.z);
      o.y = onBridge ? Math.max(gy, 1.42) : Math.max(0.92, gy);
      o.phase += dt * 12.5;
      animateOfficerRun(o, 0.58, true);
      o.group.position.set(o.x, o.y, o.z);
      o.group.rotation.set(0, o.dir, 0);
    }

    if ((raidPhase === 'idle' || leadRaider.x < -38) && police.chaseTimer > 6.5) {
      police.phase = 'returning';
    }
  } else if (police.phase === 'returning') {
    let allBack = true;
    for (const o of police.officers) {
      if (!o.visible) continue;
      const v = police.vehicles[o.squadIdx];
      const dx = v.x - o.x;
      const dz = v.z - o.z;
      const d = Math.hypot(dx, dz);
      if (d > 2.4) {
        allBack = false;
        const spd = 9.5;
        o.x += (dx / d) * Math.min(d, spd * dt);
        o.z += (dz / d) * Math.min(d, spd * dt);
        o.dir = Math.atan2(dx, dz);
        o.phase += dt * 10.5;
        animateOfficerRun(o, 0.48, false);
        const onBridge = Math.abs(o.x) < 20 && Math.abs(o.z - 248) < 7.5;
        o.y = onBridge ? Math.max(groundYAt(o.x, o.z), 1.42) : Math.max(0.92, groundYAt(o.x, o.z));
        o.group.position.set(o.x, o.y, o.z);
        o.group.rotation.set(0, o.dir, 0);
      } else {
        o.visible = false;
        o.group.visible = false;
      }
    }
    if (allBack) {
      let allDrivenOut = true;
      for (const v of police.vehicles) {
        v.group.rotation.set(0, 0, 0);
        if (v.z < 358) {
          v.z += dt * 18;
          for (const w of v.wheels) w.rotation.x += dt * 24;
          v.group.position.set(v.x, 0.92, v.z);
          allDrivenOut = false;
        } else {
          v.group.visible = false;
        }
      }
      if (allDrivenOut) {
        police.phase = 'idle';
      }
    }
  }

  return { justDispatched, shouldForceRetreat, active: police.phase !== 'idle' };
}
