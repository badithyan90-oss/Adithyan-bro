import * as THREE from 'three';
import type { ProceduralTexturePack } from './textures.ts';

import type { FruitKind } from './types.ts';

export interface HumanRig {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftKnee?: THREE.Object3D;
  rightKnee?: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftElbow?: THREE.Object3D;
  rightElbow?: THREE.Object3D;
  labelSprite?: THREE.Sprite;
  signalSprite?: THREE.Sprite;
  gunGroup?: THREE.Group;
  muzzleFlash?: THREE.Object3D;
}

/**
 * Natural articulated human walking/running animation:
 * opposite arm-leg swing, forward-bent elbows, and backward-bending knees!
 */
export function applyHumanWalkPose(
  rig: HumanRig,
  phase: number,
  amp = 0.5,
  opts?: { sprinting?: boolean; holdRightArm?: number; holdLeftArm?: number; carryElbow?: number },
): void {
  const sprinting = opts?.sprinting ?? amp > 0.6;
  const sL = Math.sin(phase);
  const sR = -sL;

  // Thighs swing forward (-X) and back (+X)
  rig.leftLeg.rotation.x = sL * amp;
  rig.rightLeg.rotation.x = sR * amp;

  // Knees bend backward (+X) naturally on swing phase and trail push-off
  if (rig.leftKnee && rig.rightKnee) {
    const kneeMax = sprinting ? 1.08 : 0.72;
    rig.leftKnee.rotation.x = Math.max(0.05, Math.sin(phase + 0.62) * kneeMax);
    rig.rightKnee.rotation.x = Math.max(0.05, Math.sin(phase + Math.PI + 0.62) * kneeMax);
  }

  // Arms swing opposite the legs
  if (opts?.holdLeftArm !== undefined) {
    rig.leftArm.rotation.x = opts.holdLeftArm;
  } else {
    rig.leftArm.rotation.x = sR * amp * (sprinting ? 0.95 : 0.78);
  }
  if (opts?.holdRightArm !== undefined) {
    rig.rightArm.rotation.x = opts.holdRightArm;
  } else {
    rig.rightArm.rotation.x = sL * amp * (sprinting ? 0.95 : 0.78);
  }

  // Elbows bend forward (-X), deepening on the forward swing
  if (rig.leftElbow && rig.rightElbow) {
    const base = opts?.carryElbow ?? (sprinting ? -0.92 : -0.34);
    const flex = sprinting ? 0.52 : 0.34;
    rig.leftElbow.rotation.x = opts?.holdLeftArm !== undefined ? base : base - Math.max(0, -rig.leftArm.rotation.x) * flex;
    rig.rightElbow.rotation.x = opts?.holdRightArm !== undefined ? base : base - Math.max(0, -rig.rightArm.rotation.x) * flex;
  }
}

export function resetHumanPose(rig: HumanRig, dt: number, rightArmTarget = 0, leftArmTarget = 0): void {
  rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
  rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
  rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, leftArmTarget, 10, dt);
  rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, rightArmTarget, 12, dt);
  if (rig.leftKnee) rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, 0.04, 10, dt);
  if (rig.rightKnee) rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, 0.04, 10, dt);
  if (rig.leftElbow) rig.leftElbow.rotation.x = THREE.MathUtils.damp(rig.leftElbow.rotation.x, -0.18, 10, dt);
  if (rig.rightElbow) rig.rightElbow.rotation.x = THREE.MathUtils.damp(rig.rightElbow.rotation.x, rightArmTarget < -0.3 ? -0.42 : -0.18, 10, dt);
}

export interface GiantManRig {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  head: THREE.Object3D;
}

export interface ErumaadamTreehouse {
  id: string;
  x: number;
  z: number;
  baseY: number;
  platformY: number;
  halfW: number;
  halfD: number;
  trunkRadius: number;
  ladderX: number;
  ladderZ: number;
  chairX: number;
  chairY: number;
  chairZ: number;
  chairRotY: number;
  bedX: number;
  bedY: number;
  bedZ: number;
  bedRotY: number;
  group: THREE.Group;
}

export interface AnimalRig {
  group: THREE.Group;
  name: string;
  isPredator: boolean;
  speed: number;
  baseSpeed: number;
  dir: number;
  legs: THREE.Object3D[];
  tail?: THREE.Object3D;
  trunk?: THREE.Object3D;
  segments?: THREE.Object3D[];
  leftWing?: THREE.Object3D;
  rightWing?: THREE.Object3D;
  kind: 'elephant' | 'panther' | 'leopard' | 'tiger' | 'lion' | 'giraffe' | 'snake' | 'crow' | 'bird' | 'fish';
  phase: number;
  homeX: number;
  homeZ: number;
  orbitRadius: number;
  altitude: number;
  attackCooldown: number;
  fleeTimer?: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
}

// --- Sculpted HD Expedition Rifle / Carbine (Unlimited Ammo) ---
export function createRifleGroup(): { gunGroup: THREE.Group; muzzleFlash: THREE.Group } {
  const gunGroup = new THREE.Group();
  const gunmetalMat = new THREE.MeshPhysicalMaterial({
    color: 0x22272c,
    roughness: 0.3,
    metalness: 0.86,
    clearcoat: 0.62,
    clearcoatRoughness: 0.18,
  });
  const steelMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b4249,
    roughness: 0.22,
    metalness: 0.94,
    clearcoat: 0.8,
    clearcoatRoughness: 0.12,
  });
  const woodMat = new THREE.MeshPhysicalMaterial({
    color: 0x5c361d,
    roughness: 0.56,
    metalness: 0.06,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25,
  });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x16181a, roughness: 0.9, metalness: 0.05 });

  // Buttstock
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.14, 0.34), woodMat);
  stock.position.set(0, -0.02, -0.26);
  stock.rotation.x = 0.06;
  const buttPad = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.15, 0.04), rubberMat);
  buttPad.position.set(0, -0.03, -0.43);

  // Receiver housing
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.13, 0.34), gunmetalMat);
  receiver.position.set(0, 0.02, 0.05);
  receiver.castShadow = true;

  // Pistol grip & angled magazine
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.15, 0.072), rubberMat);
  grip.position.set(0, -0.09, -0.06);
  grip.rotation.x = -0.35;

  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.19, 0.085), gunmetalMat);
  mag.position.set(0, -0.1, 0.12);
  mag.rotation.x = 0.22;

  // Forend / handguard
  const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.092, 0.34), woodMat);
  handguard.position.set(0, 0.015, 0.36);

  // Long rifled steel barrel + muzzle brake
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.56, 18), steelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.035, 0.58);
  barrel.castShadow = true;

  const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.028, 0.09, 14), gunmetalMat);
  muzzleBrake.rotation.x = Math.PI / 2;
  muzzleBrake.position.set(0, 0.035, 0.87);

  // Optical scope mounted on rail
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.024, 0.24), gunmetalMat);
  rail.position.set(0, 0.095, 0.06);
  const scopeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.26, 18), steelMat);
  scopeBody.rotation.x = Math.PI / 2;
  scopeBody.position.set(0, 0.135, 0.06);
  const scopeLens = new THREE.Mesh(
    new THREE.CircleGeometry(0.024, 14),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.4,
      roughness: 0.1,
    }),
  );
  scopeLens.position.set(0, 0.135, 0.191);

  // Bright HDR emissive muzzle flash group (triggers Emissive Bloom when firing)
  const muzzleFlash = new THREE.Group();
  muzzleFlash.position.set(0, 0.035, 0.96);
  muzzleFlash.visible = false;
  const flashCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef08a, emissiveIntensity: 3.2 }),
  );
  const flashCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.1, 0.38, 10),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf97316,
      emissiveIntensity: 2.6,
      transparent: true,
      opacity: 0.92,
    }),
  );
  flashCone.rotation.x = Math.PI / 2;
  flashCone.position.z = 0.18;
  muzzleFlash.add(flashCore, flashCone);

  gunGroup.add(stock, buttPad, receiver, grip, mag, handguard, barrel, muzzleBrake, rail, scopeBody, scopeLens, muzzleFlash);
  return { gunGroup, muzzleFlash };
}

export function createNameSprite(text: string, accentHex = '#fde047'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 58;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 58);

  ctx.fillStyle = 'rgba(8, 18, 13, 0.78)';
  const w = 196;
  const x = (256 - w) / 2;
  ctx.beginPath();
  ctx.roundRect(x, 10, w, 38, 10);
  ctx.fill();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.font = 'bold 23px "Noto Sans Malayalam", "Outfit", sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 14), 128, 30);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.9, 0.66, 1);
  sprite.renderOrder = 20;
  return sprite;
}

export function addContactShadow(parent: THREE.Group, tex: THREE.CanvasTexture, radius: number) {
  const geo = new THREE.PlaneGeometry(radius * 2.2, radius * 2.2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.75,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadow = new THREE.Mesh(geo, mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  parent.add(shadow);
}

// --- Sculpted HD Realistic Explorer / Hero Character ---
export function createHumanRig(
  vestColor: number,
  pantsColor: number,
  hasBackpack: boolean,
  shadowTex: THREE.CanvasTexture,
  labelText?: string,
  faceMap?: THREE.CanvasTexture,
  style: 'survivor' | 'hero' | 'civilian' = 'survivor',
  maps?: { skinNormal?: THREE.DataTexture; fabricNormal?: THREE.DataTexture },
  skinToneOverride?: number,
): HumanRig {
  const group = new THREE.Group();
  addContactShadow(group, shadowTex, 0.78);

  const isHero = style === 'hero';
  const isCivilian = style === 'civilian';
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: skinToneOverride ?? (isHero ? 0xb87a52 : isCivilian ? 0xb97c54 : 0xc2814c),
    normalMap: maps?.skinNormal ?? null,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.74,
    metalness: 0.0,
    sheen: 0.14,
    sheenColor: new THREE.Color(0xdca082),
    sheenRoughness: 0.85,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: vestColor,
    normalMap: maps?.fabricNormal ?? null,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughness: 0.86,
    metalness: 0.01,
  });
  const shirtMat = new THREE.MeshPhysicalMaterial({
    color: isHero ? 0x15171a : isCivilian ? vestColor : 0xd8dfd6,
    normalMap: maps?.fabricNormal ?? null,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.12,
    sheenRoughness: 0.88,
  });
  const pantsMat = new THREE.MeshPhysicalMaterial({
    color: isHero ? 0xf1ede3 : pantsColor,
    normalMap: maps?.fabricNormal ?? null,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.1,
    sheenRoughness: 0.9,
  });
  const shoeMat = new THREE.MeshPhysicalMaterial({
    color: isHero ? 0xf6f6f3 : isCivilian ? 0x26262a : 0x3b2416,
    roughness: 0.68,
    metalness: 0.04,
    clearcoat: 0.06,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: isHero ? 0xe4e4de : 0x18181b,
    roughness: 0.92,
    metalness: 0.02,
  });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.72, metalness: 0.05 });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: isHero ? 0x0b0d10 : 0x171210,
    roughness: 0.82,
    metalness: 0.02,
    sheen: 0.12,
    sheenColor: new THREE.Color(0x28262b),
    sheenRoughness: 0.78,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.46, metalness: 0.62 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x2c3b30, roughness: 0.9, metalness: 0.02 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x6b533b, roughness: 0.92, metalness: 0.0 });
  const watchMat = new THREE.MeshPhysicalMaterial({
    color: 0x121417,
    roughness: 0.42,
    metalness: 0.35,
    clearcoat: 0.25,
    clearcoatRoughness: 0.28,
  });
  const necklaceMat = new THREE.MeshPhysicalMaterial({
    color: 0x2b86ad,
    roughness: 0.56,
    metalness: 0.1,
    clearcoat: 0.15,
  });

  // True real-life adult human proportions (~1.78m height, 7.4-head ratio)
  // Articulated sculpted legs: Thigh (hip pivot) -> Knee pivot -> Shin/Calf + realistic shoe!
  const thighProfile = [
    new THREE.Vector2(0.01, -0.42),
    new THREE.Vector2(0.062, -0.39),
    new THREE.Vector2(0.072, -0.26),
    new THREE.Vector2(0.086, -0.06),
    new THREE.Vector2(0.082, 0.04),
    new THREE.Vector2(0.01, 0.06),
  ];
  const thighGeo = new THREE.LatheGeometry(thighProfile, 14);
  thighGeo.scale(0.95, 1.0, 1.04);

  const calfProfile = [
    new THREE.Vector2(0.01, -0.41),
    new THREE.Vector2(0.044, -0.39),
    new THREE.Vector2(0.054, -0.25),
    new THREE.Vector2(0.067, -0.09),
    new THREE.Vector2(0.062, 0.02),
    new THREE.Vector2(0.01, 0.05),
  ];
  const calfGeo = new THREE.LatheGeometry(calfProfile, 14);
  calfGeo.scale(0.94, 1.0, 1.02);

  const makeLeg = (sideX: number) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(sideX, 0.91, 0);

    const thighMesh = new THREE.Mesh(thighGeo, pantsMat);
    thighMesh.castShadow = true;

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 8), pantsMat);
    kneeCap.scale.set(0.92, 0.96, 1.04);
    kneeCap.position.set(0, -0.42, 0.012);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.42, 0);

    const calfMesh = new THREE.Mesh(calfGeo, pantsMat);
    calfMesh.castShadow = true;

    const bootUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.13, 8, 12), shoeMat);
    bootUpper.rotation.x = Math.PI / 2;
    bootUpper.scale.set(0.98, 1.0, 0.78);
    bootUpper.position.set(0, -0.435, 0.065);
    bootUpper.castShadow = true;

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), shoeMat);
    toeCap.scale.set(0.98, 0.68, 1.18);
    toeCap.position.set(0, -0.45, 0.145);

    const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.03, 0.27), soleMat);
    bootSole.position.set(0, -0.475, 0.068);

    const lacePatch = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.018, 0.09), shoeMat);
    lacePatch.position.set(0, -0.402, 0.075);
    lacePatch.rotation.x = 0.24;

    kneePivot.add(calfMesh, bootUpper, toeCap, bootSole, lacePatch);
    hipPivot.add(thighMesh, kneeCap, kneePivot);
    return { hipPivot, kneePivot };
  };
  const leftLegBuilt = makeLeg(-0.105);
  const rightLegBuilt = makeLeg(0.105);
  const leftLeg = leftLegBuilt.hipPivot;
  const rightLeg = rightLegBuilt.hipPivot;
  const leftKnee = leftLegBuilt.kneePivot;
  const rightKnee = rightLegBuilt.kneePivot;
  group.add(leftLeg, rightLeg);

  // Pelvis / tailored waistband
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.158, 0.15, 16), pantsMat);
  pelvis.scale.set(1.16, 1, 0.74);
  pelvis.position.y = 0.9;
  pelvis.castShadow = true;
  group.add(pelvis);

  if (!isHero) {
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.042, 16), leatherMat);
    belt.scale.set(1.16, 1, 0.76);
    belt.position.y = 0.96;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.04, 0.025), metalMat);
    buckle.position.set(0, 0.96, 0.132);
    group.add(belt, buckle);
  }

  // Tapered natural adult torso (waist -> ribcage -> broad sloped chest)
  const torsoPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.152, 0.02),
    new THREE.Vector2(0.158, 0.18),
    new THREE.Vector2(0.194, 0.4),
    new THREE.Vector2(0.164, 0.49),
    new THREE.Vector2(0.01, 0.51),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 24);
  torsoGeo.scale(1.16, 1, 0.7);
  const torso = new THREE.Mesh(torsoGeo, shirtMat);
  torso.position.y = 0.96;
  torso.castShadow = true;
  group.add(torso);

  if (isHero) {
    // Signature black textured collared shirt front, open collar flaps, buttons & thin blue cord necklace
    const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.058, 0.028), shirtMat);
    collarL.position.set(-0.048, 1.445, 0.088);
    collarL.rotation.set(0.2, 0.25, -0.35);
    const collarR = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.058, 0.028), shirtMat);
    collarR.position.set(0.048, 1.445, 0.088);
    collarR.rotation.set(0.2, -0.25, 0.35);
    const collarBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.082, 0.05, 14, 1, true, Math.PI * 0.65, Math.PI * 1.7),
      shirtMat,
    );
    collarBack.position.set(0, 1.462, -0.01);

    const chestSkin = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.092, 0.028), skinMat);
    chestSkin.position.set(0, 1.402, 0.102);
    const cord = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.006, 6, 18), necklaceMat);
    cord.rotation.x = Math.PI / 2 - 0.35;
    cord.position.set(0, 1.422, 0.04);

    const btnMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.4, metalness: 0.3 });
    for (let b = 0; b < 4; b++) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 8), btnMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0, 1.3 - b * 0.082, 0.128 + (b < 2 ? 0.008 : 0));
      group.add(btn);
    }
    group.add(collarL, collarR, collarBack, chestSkin, cord);
  } else if (isCivilian) {
    const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.05, 0.026), shirtMat);
    collarL.position.set(-0.044, 1.445, 0.086);
    collarL.rotation.set(0.18, 0.22, -0.32);
    const collarR = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.05, 0.026), shirtMat);
    collarR.position.set(0.044, 1.445, 0.086);
    collarR.rotation.set(0.18, -0.22, 0.32);
    const chestSkin = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.072, 0.024), skinMat);
    chestSkin.position.set(0, 1.41, 0.102);
    const placket = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.38, 0.012),
      new THREE.MeshStandardMaterial({ color: vestColor, roughness: 0.92 }),
    );
    placket.position.set(0, 1.19, 0.13);
    group.add(collarL, collarR, chestSkin, placket);
  } else {
    const vestGeo = new THREE.CylinderGeometry(0.19, 0.158, 0.42, 16);
    vestGeo.scale(1.15, 1, 0.74);
    const vest = new THREE.Mesh(vestGeo, vestMat);
    vest.position.y = 1.2;
    vest.castShadow = true;
    group.add(vest);

    [-0.088, 0.088].forEach((px) => {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.082, 0.03), vestMat);
      pocket.position.set(px, 1.24, 0.145);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.46, 0.024), leatherMat);
      strap.position.set(px * 1.15, 1.21, 0.138);
      group.add(pocket, strap);
    });

    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xd9c26a,
      roughness: 0.62,
      metalness: 0.15,
    });
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.174, 0.044, 16), stripeMat);
    stripe.scale.set(1.16, 1, 0.76);
    stripe.position.y = 1.11;
    group.add(stripe);
  }

  // Sculpted natural adult arms with articulated elbow pivot!
  const forearmPts = [
    new THREE.Vector2(0.008, -0.22),
    new THREE.Vector2(0.032, -0.21),
    new THREE.Vector2(0.043, -0.09),
    new THREE.Vector2(0.048, 0.01),
    new THREE.Vector2(0.043, 0.045),
    new THREE.Vector2(0.008, 0.052),
  ];
  const forearmGeo = new THREE.LatheGeometry(forearmPts, 12);

  const makeArm = (sideX: number, isLeft: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(sideX, 1.385, 0);

    // Keep children[0] using shirtMat so Thunikada outfit recolor updates shirt color cleanly
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), shirtMat);
    shoulder.castShadow = true;

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, isHero ? 0.19 : 0.155, 6, 12), shirtMat);
    upperArm.position.y = isHero ? -0.135 : -0.115;
    upperArm.castShadow = true;

    const sleeveCuff = new THREE.Mesh(new THREE.TorusGeometry(0.051, 0.01, 6, 14), shirtMat);
    sleeveCuff.rotation.x = Math.PI / 2;
    sleeveCuff.position.y = isHero ? -0.24 : -0.2;

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), skinMat);
    elbowJoint.position.set(0, isHero ? -0.255 : -0.235, 0.004);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, isHero ? -0.255 : -0.235, 0.004);

    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.position.set(0, -0.01, 0.01);
    forearm.castShadow = true;

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.068, 0.028), skinMat);
    palm.position.set(0, -0.245, 0.016);

    const fingerBank = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.04, 4, 8), skinMat);
    fingerBank.scale.set(1.18, 1.0, 0.62);
    fingerBank.position.set(0, -0.298, 0.024);
    fingerBank.rotation.x = 0.2;

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.032, 4, 6), skinMat);
    thumb.position.set(isLeft ? 0.03 : -0.03, -0.235, 0.034);
    thumb.rotation.z = isLeft ? -0.42 : 0.42;

    elbowPivot.add(forearm, palm, fingerBank, thumb);

    if (isHero && isLeft) {
      const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.024, 12), watchMat);
      strap.position.set(0, -0.185, 0.012);
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.016, 12), watchMat);
      dial.rotation.z = Math.PI / 2;
      dial.position.set(-0.038, -0.185, 0.012);
      elbowPivot.add(strap, dial);
    }

    pivot.add(shoulder, upperArm, sleeveCuff, elbowJoint, elbowPivot);
    return { pivot, elbowPivot };
  };

  // Natural trapezius/clavicle shoulder bridge
  const shoulderBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 0.44, 12), shirtMat);
  shoulderBridge.rotation.z = Math.PI / 2;
  shoulderBridge.position.set(0, 1.415, 0);
  group.add(shoulderBridge);

  const leftArmBuilt = makeArm(-0.235, true);
  const rightArmBuilt = makeArm(0.235, false);
  const leftArm = leftArmBuilt.pivot;
  const rightArm = rightArmBuilt.pivot;
  const leftElbow = leftArmBuilt.elbowPivot;
  const rightElbow = rightArmBuilt.elbowPivot;
  group.add(leftArm, rightArm);

  // Realistic slender neck & anatomically sculpted adult human head (~0.24m height = 7.4 heads tall!)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.068, 0.14, 14), skinMat);
  neck.position.y = 1.51;
  group.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.112, 28, 24), skinMat);
  head.scale.set(0.86, 1.12, 0.96);
  head.position.y = 1.655;
  head.castShadow = true;
  group.add(head);

  if (faceMap) {
    const faceGeo = new THREE.SphereGeometry(0.1145, 28, 24, -Math.PI * 0.27, Math.PI * 0.54, Math.PI * 0.22, Math.PI * 0.56);
    faceGeo.rotateY(-Math.PI / 2);
    faceGeo.scale(0.86, 1.12, 0.96);
    const faceMat = new THREE.MeshPhysicalMaterial({
      map: faceMap,
      normalMap: maps?.skinNormal ?? null,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.72,
      metalness: 0.0,
      sheen: 0.12,
      sheenColor: new THREE.Color(0xdca082),
      sheenRoughness: 0.85,
    });
    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    faceMesh.position.y = 1.655;
    group.add(faceMesh);
  }

  // Subtle sculpted brow ridge, nose bridge/tip, cheekbones, chin/jawline & ears
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.016, 0.028), skinMat);
  brow.position.set(0, 1.688, 0.095);
  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.032, 4, 8), skinMat);
  nose.position.set(0, 1.648, 0.106);
  nose.rotation.x = -0.22;
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), skinMat);
  noseTip.scale.set(1.18, 0.82, 0.94);
  noseTip.position.set(0, 1.628, 0.114);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.078, 14, 12), skinMat);
  jaw.scale.set(0.84, 0.72, 0.88);
  jaw.position.set(0, 1.568, 0.034);
  group.add(brow, nose, noseTip, jaw);

  [-0.098, 0.098].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), skinMat);
    ear.scale.set(0.42, 1.05, 0.72);
    ear.position.set(ex, 1.65, -0.004);
    group.add(ear);
  });

  if (isHero) {
    // Signature thick wavy collar-length jet-black hair proportioned to the real adult head
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.122, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.6),
      hairMat,
    );
    hairCrown.scale.set(0.92, 1.12, 1.01);
    hairCrown.position.set(0, 1.678, -0.012);
    hairCrown.castShadow = true;
    group.add(hairCrown);

    const lockSpecs: [number, number, number, number, number, number, number][] = [
      [-0.042, 1.755, 0.078, 0.036, 0.056, 0.28, -0.45],
      [0.045, 1.75, 0.078, 0.034, 0.052, 0.22, 0.42],
      [0.0, 1.77, 0.074, 0.038, 0.046, 0.35, 0.15],
      [-0.1, 1.69, 0.028, 0.036, 0.07, 0.1, 0.25],
      [0.1, 1.69, 0.028, 0.036, 0.07, 0.1, -0.25],
      [-0.085, 1.62, -0.072, 0.042, 0.084, -0.28, 0.2],
      [0.085, 1.62, -0.072, 0.042, 0.084, -0.28, -0.2],
      [0.0, 1.6, -0.098, 0.062, 0.09, -0.22, 0.0],
      [-0.046, 1.568, -0.094, 0.04, 0.072, -0.25, 0.12],
      [0.046, 1.568, -0.094, 0.04, 0.072, -0.25, -0.12],
    ];
    lockSpecs.forEach(([lx, ly, lz, r, len, rx, rz]) => {
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 5, 8), hairMat);
      lock.position.set(lx, ly, lz);
      lock.rotation.set(rx, 0, rz);
      group.add(lock);
    });
  } else if (isCivilian) {
    // Natural styled short hair for everyday city people
    const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hairCrown.scale.set(0.9, 1.12, 1.0);
    hairCrown.position.set(0, 1.676, -0.012);
    hairCrown.castShadow = true;
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), hairMat);
    backHair.scale.set(1.02, 0.85, 0.72);
    backHair.position.set(0, 1.632, -0.072);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.062, 0.048), hairMat);
    sideL.position.set(-0.096, 1.652, 0.004);
    const sideR = sideL.clone();
    sideR.position.x = 0.096;
    group.add(hairCrown, backHair, sideL, sideR);
  } else {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.116, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hair.scale.set(0.9, 1.1, 0.99);
    hair.position.set(0, 1.674, -0.01);
    group.add(hair);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.275, 0.024, 20), hatMat);
    brim.position.y = 1.756;
    brim.castShadow = true;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.132, 0.12, 16), hatMat);
    crown.scale.set(0.92, 1, 1.06);
    crown.position.y = 1.816;
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.131, 0.134, 0.03, 16), leatherMat);
    hatBand.scale.set(0.94, 1, 1.06);
    hatBand.position.y = 1.772;
    group.add(brim, crown, hatBand);

    if (hasBackpack) {
      const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.128, 0.25, 6, 12), packMat);
      pack.scale.set(1.22, 1, 0.68);
      pack.position.set(0, 1.21, -0.2);
      pack.castShadow = true;

      const topFlap = new THREE.Mesh(new THREE.SphereGeometry(0.136, 12, 8), packMat);
      topFlap.scale.set(1.18, 0.5, 0.72);
      topFlap.position.set(0, 1.37, -0.2);

      const matRoll = new THREE.Mesh(
        new THREE.CylinderGeometry(0.056, 0.056, 0.36, 12),
        new THREE.MeshStandardMaterial({ color: 0x3b593a, roughness: 0.92 }),
      );
      matRoll.rotation.z = Math.PI / 2;
      matRoll.position.set(0, 1.44, -0.21);

      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.16, 10), metalMat);
      bottle.position.set(-0.18, 1.15, -0.2);

      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.48, 6), metalMat);
      antenna.position.set(0.14, 1.56, -0.24);

      group.add(pack, topFlap, matRoll, bottle, antenna);
    }
  }

  let labelSprite: THREE.Sprite | undefined;
  if (labelText) {
    labelSprite = createNameSprite(labelText, isHero || hasBackpack ? '#86efac' : '#fde047');
    labelSprite.position.set(0, 2.22, 0);
    group.add(labelSprite);
  }

  return { group, leftLeg, rightLeg, leftKnee, rightKnee, leftArm, rightArm, leftElbow, rightElbow, labelSprite };
}

// --- Handcrafted Traditional Wooden Canoe (വള്ളം / തോണി) ---
export function createCanoeGroup(textures: ProceduralTexturePack): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshPhysicalMaterial({
    map: textures.woodPlankMap,
    normalMap: textures.woodPlankNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.woodPlankRoughness,
    roughness: 0.55,
    metalness: 0.05,
    clearcoat: 0.65,
    clearcoatRoughness: 0.2,
    color: 0x8b4a26,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x3c1806,
    normalMap: textures.woodPlankNormal,
    roughness: 0.82,
    metalness: 0.04,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd97706,
    roughness: 0.22,
    metalness: 0.88,
    clearcoat: 0.7,
    clearcoatRoughness: 0.14,
  });

  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 3.6);
  hullShape.quadraticCurveTo(1.28, 1.85, 1.18, 0);
  hullShape.quadraticCurveTo(1.28, -1.85, 0, -3.6);
  hullShape.quadraticCurveTo(-1.28, -1.85, -1.18, 0);
  hullShape.quadraticCurveTo(-1.28, 1.85, 0, 3.6);

  const outerGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.66,
    curveSegments: 24,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.12,
    bevelSegments: 5,
  });
  outerGeo.rotateX(Math.PI / 2);
  outerGeo.translate(0, 0.72, 0);
  const hull = new THREE.Mesh(outerGeo, hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  const floorMat = new THREE.MeshStandardMaterial({ color: 0x261408, roughness: 0.92 });
  const innerFloor = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.1, 4.4), floorMat);
  innerFloor.position.y = 0.68;
  g.add(innerFloor);

  [-1.25, 0, 1.25].forEach((z) => {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.12, 0.42), trimMat);
    seat.position.set(0, 0.86, z);
    seat.castShadow = true;
    g.add(seat);
  });

  [-1.08, 1.08].forEach((x) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 4.2), trimMat);
    rail.position.set(x, 0.92, 0);
    g.add(rail);
  });

  // Curved traditional bow pole + glowing brass lantern (HDR emissive bloom)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.7, 10), trimMat);
  pole.position.set(0, 1.5, 2.8);
  pole.rotation.x = 0.3;
  g.add(pole);

  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.14, 12), brassMat);
  lanternCap.position.set(0, 2.22, 3.08);
  const lanternGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.11, 0.28, 14),
    new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.1,
      roughness: 0.15,
    }),
  );
  lanternGlass.position.set(0, 2.06, 3.08);
  const lanternLight = new THREE.PointLight(0xffb74d, 4.5, 20, 2);
  lanternLight.position.set(0, 2.05, 3.12);
  g.add(lanternCap, lanternGlass, lanternLight);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.25, 8), trimMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(0.86, 1.02, -0.2);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.78), hullMat);
  blade.position.set(0.86, 1.02, -1.35);
  g.add(shaft, blade);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 14), brassMat);
  ring.position.set(0, 0.85, 3.62);
  g.add(ring);

  return g;
}

function addRealisticAnimalEye(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  radius: number,
  irisColor: number,
) {
  const scleraMat = new THREE.MeshPhysicalMaterial({
    color: irisColor,
    roughness: 0.08,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050507 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const eye = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), scleraMat);
  eye.position.set(x, y, z);
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.62, 8, 6), pupilMat);
  pupil.position.set(x + (x > 0 ? radius * 0.14 : -radius * 0.14), y, z + radius * 0.56);
  const glint = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.24, 6, 6), glintMat);
  glint.position.set(x + radius * 0.2, y + radius * 0.25, z + radius * 0.85);
  parent.add(eye, pupil, glint);
}

// --- Sculpted HD Elephant (ആന) ---
function createElephant(textures: ProceduralTexturePack): AnimalRig {
  const g = new THREE.Group();
  addContactShadow(g, textures.contactShadowTex, 2.8);

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.elephantSkinMap,
    normalMap: textures.elephantSkinNormal,
    normalScale: new THREE.Vector2(1.55, 1.55),
    roughness: 0.88,
    metalness: 0.02,
    sheen: 0.28,
    sheenRoughness: 0.78,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x3b3f42,
    normalMap: textures.elephantSkinNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.92,
    metalness: 0.02,
  });
  const innerEarMat = new THREE.MeshStandardMaterial({ color: 0x6b534c, roughness: 0.88 });
  const ivoryMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7f0d8,
    roughness: 0.2,
    metalness: 0.04,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
  });
  const nailMat = new THREE.MeshStandardMaterial({ color: 0xd6cdb8, roughness: 0.55 });

  // High-poly organic rounded ribcage + broad shoulders + curved haunches + belly sag
  const barrel = new THREE.Mesh(new THREE.CapsuleGeometry(1.34, 2.24, 14, 24), skinMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 2.75, 0);
  barrel.castShadow = true;
  g.add(barrel);

  const shoulder = new THREE.Mesh(new THREE.SphereGeometry(1.4, 22, 18), skinMat);
  shoulder.scale.set(0.96, 1.08, 0.92);
  shoulder.position.set(0, 2.95, 1.15);
  shoulder.castShadow = true;
  const rump = new THREE.Mesh(new THREE.SphereGeometry(1.28, 22, 18), skinMat);
  rump.scale.set(0.98, 0.98, 0.9);
  rump.position.set(0, 2.68, -1.25);
  rump.castShadow = true;
  g.add(shoulder, rump);

  // Pillar legs with sculpted knee fold, ankle pads & toenails
  const legs: THREE.Object3D[] = [];
  const legPos: [number, number][] = [
    [-0.86, 1.25],
    [0.86, 1.25],
    [-0.84, -1.3],
    [0.84, -1.3],
  ];
  legPos.forEach(([x, z]) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.95, z);
    const upperLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.43, 0.98, 14), skinMat);
    upperLeg.position.y = -0.45;
    upperLeg.castShadow = true;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 10), skinMat);
    knee.position.set(0, -0.9, 0.04);
    const lowerLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.85, 14), skinMat);
    lowerLeg.position.y = -1.32;
    lowerLeg.castShadow = true;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.53, 0.28, 14), darkMat);
    foot.position.y = -1.8;
    pivot.add(upperLeg, knee, lowerLeg, foot);

    [-0.22, 0, 0.22].forEach((nx) => {
      const nail = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), nailMat);
      nail.position.set(nx, -1.88, 0.44);
      pivot.add(nail);
    });
    g.add(pivot);
    legs.push(pivot);
  });

  // Domed Asian/Kerala elephant forehead, cheek ridge & glossy realistic eyes
  const head = new THREE.Mesh(new THREE.SphereGeometry(1.02, 20, 16), skinMat);
  head.scale.set(0.98, 1.12, 1.05);
  head.position.set(0, 3.22, 2.42);
  head.castShadow = true;
  g.add(head);

  [-0.36, 0.36].forEach((bx) => {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), skinMat);
    dome.position.set(bx, 3.92, 2.28);
    g.add(dome);
    addRealisticAnimalEye(g, bx * 1.98, 3.22, 3.08, 0.086, 0x2b190d);
  });

  // Sculpted organic ears with inner pink-gray ear flap
  [-1.08, 1.08].forEach((sx) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.86, 14, 12), darkMat);
    ear.scale.set(0.16, 1.18, 0.92);
    ear.position.set(sx, 3.16, 1.92);
    ear.rotation.y = sx > 0 ? -0.45 : 0.45;
    ear.castShadow = true;
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), innerEarMat);
    inner.scale.set(0.12, 1.0, 0.78);
    inner.position.set(sx * 0.96, 3.14, 2.02);
    inner.rotation.y = sx > 0 ? -0.45 : 0.45;
    g.add(ear, inner);
  });

  // Sweeping curved ivory tusks
  [-0.48, 0.48].forEach((tx) => {
    const tuskCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(tx, 2.6, 2.88),
      new THREE.Vector3(tx * 1.15, 2.15, 3.72),
      new THREE.Vector3(tx * 0.92, 2.62, 4.55),
    ]);
    const tusk = new THREE.Mesh(new THREE.TubeGeometry(tuskCurve, 14, 0.115, 10, false), ivoryMat);
    tusk.castShadow = true;
    g.add(tusk);
  });

  // Articulated tapered muscular trunk with muscle rings
  const trunkPivot = new THREE.Group();
  trunkPivot.position.set(0, 2.85, 3.18);
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.82, 0.42),
    new THREE.Vector3(0, -1.78, 0.24),
    new THREE.Vector3(0, -2.18, 0.62),
  ]);
  const trunkMesh = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 20, 0.25, 14, false), skinMat);
  trunkMesh.castShadow = true;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), darkMat);
  tip.position.set(0, -2.18, 0.62);
  trunkPivot.add(trunkMesh, tip);
  g.add(trunkPivot);

  // Tufted tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 2.65, -2.28);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.04, 1.38, 8), skinMat);
  tail.position.y = -0.68;
  const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.35, 8), darkMat);
  tuft.position.y = -1.35;
  tailPivot.add(tail, tuft);
  g.add(tailPivot);

  return {
    group: g,
    name: 'ആന',
    isPredator: false,
    speed: 2.3,
    baseSpeed: 2.3,
    dir: Math.random() * Math.PI * 2,
    legs,
    tail: tailPivot,
    trunk: trunkPivot,
    kind: 'elephant',
    phase: Math.random() * Math.PI * 2,
    homeX: 34,
    homeZ: 12,
    orbitRadius: 24,
    altitude: 0,
    attackCooldown: 0,
    hp: 4,
    maxHp: 4,
    alive: true,
    respawnTimer: 0,
  };
}

// --- Sculpted HD Muscular Big Cats (Black Panther, Leopard, Tiger, Lion) ---
function createBigCat(
  kind: 'panther' | 'leopard' | 'tiger' | 'lion',
  name: string,
  mat: THREE.MeshStandardMaterial,
  maneColor: number | null,
  eyeColor: number,
  textures: ProceduralTexturePack,
  scale = 1,
): AnimalRig {
  const g = new THREE.Group();
  addContactShadow(g, textures.contactShadowTex, 1.28 * scale);

  const bellyMat = new THREE.MeshPhysicalMaterial({
    color: kind === 'panther' ? 0x13171d : 0xf4e8d1,
    normalMap: textures.furNormal,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughness: kind === 'panther' ? 0.36 : 0.78,
    metalness: kind === 'panther' ? 0.12 : 0.02,
    sheen: 0.65,
    sheenRoughness: 0.62,
  });
  const noseMat = new THREE.MeshPhysicalMaterial({
    color: kind === 'panther' ? 0x16161a : 0x3f2428,
    roughness: 0.22,
    metalness: 0.06,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
  });
  const innerEarMat = new THREE.MeshStandardMaterial({
    color: kind === 'panther' ? 0x26242a : 0xd69f96,
    roughness: 0.85,
  });
  const fangMat = new THREE.MeshPhysicalMaterial({
    color: 0xfefce8,
    roughness: 0.18,
    clearcoat: 0.7,
  });
  const whiskerMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 });

  // Muscular curved torso (ribcage + narrow waist + muscular haunches + shoulder blades)
  const ribcage = new THREE.Mesh(new THREE.CapsuleGeometry(0.47, 0.84, 10, 18), mat);
  ribcage.rotation.x = Math.PI / 2;
  ribcage.position.set(0, 1.25, 0.42);
  ribcage.castShadow = true;

  const haunch = new THREE.Mesh(new THREE.CapsuleGeometry(0.43, 0.72, 10, 18), mat);
  haunch.rotation.x = Math.PI / 2;
  haunch.position.set(0, 1.19, -0.48);
  haunch.castShadow = true;

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 12), bellyMat);
  chest.scale.set(0.84, 0.72, 1.6);
  chest.position.set(0, 0.94, 0.15);
  g.add(ribcage, haunch, chest);

  // Sculpted articulated feline legs (muscular thigh + knee angle + hock + rounded padded paw)
  const legs: THREE.Object3D[] = [];
  const legPos: [number, number][] = [
    [-0.32, 0.78],
    [0.32, 0.78],
    [-0.31, -0.78],
    [0.31, -0.78],
  ];
  legPos.forEach(([lx, lz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 1.04, lz);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.36, 6, 12), mat);
    upper.position.set(0, -0.22, lz < 0 ? -0.02 : 0.02);
    upper.rotation.x = lz < 0 ? 0.14 : -0.08;
    upper.castShadow = true;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), mat);
    knee.position.set(0, -0.44, lz < 0 ? -0.05 : 0.03);
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.35, 6, 12), mat);
    lower.position.set(0, -0.66, lz < 0 ? -0.02 : 0.01);
    lower.rotation.x = lz < 0 ? -0.14 : 0.08;
    lower.castShadow = true;
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.148, 10, 8), mat);
    paw.scale.set(1.02, 0.58, 1.42);
    paw.position.set(0, -0.92, 0.07);
    pivot.add(upper, knee, lower, paw);
    g.add(pivot);
    legs.push(pivot);
  });

  // Neck bridging shoulders to skull
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.43, 0.58, 16), mat);
  neck.rotation.x = Math.PI / 2 - 0.32;
  neck.position.set(0, 1.44, 1.05);
  neck.castShadow = true;
  g.add(neck);

  // Layered organic sculpted Lion mane
  if (kind === 'lion' && maneColor !== null) {
    const maneMat = new THREE.MeshPhysicalMaterial({
      color: maneColor,
      normalMap: textures.furNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.94,
      metalness: 0.02,
      sheen: 0.55,
      sheenRoughness: 0.8,
    });
    const maneMain = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 2), maneMat);
    maneMain.scale.set(1.06, 1.1, 0.85);
    maneMain.position.set(0, 1.54, 1.12);
    maneMain.castShadow = true;
    const maneRuff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 1), maneMat);
    maneRuff.position.set(0, 1.24, 0.92);
    const crownTuft = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), maneMat);
    crownTuft.position.set(0, 1.76, 1.18);
    g.add(maneMain, maneRuff, crownTuft);
  }

  // Sculpted feline head, cheek ruffs, muzzle, chin, fangs, whiskers, wet nose pad & catchlight eyes
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.365, 18, 16), mat);
  head.scale.set(1.06, 0.92, 1.1);
  head.position.set(0, 1.56, 1.38);
  head.castShadow = true;
  g.add(head);

  [-0.24, 0.24].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), bellyMat);
    cheek.scale.set(0.9, 0.72, 1.0);
    cheek.position.set(cx, 1.44, 1.48);
    g.add(cheek);
  });

  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), bellyMat);
  muzzle.scale.set(0.96, 0.72, 1.28);
  muzzle.position.set(0, 1.44, 1.72);
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), bellyMat);
  chin.scale.set(0.92, 0.65, 1.15);
  chin.position.set(0, 1.34, 1.72);
  g.add(muzzle, chin);

  // Subtle white feline canine fangs
  [-0.085, 0.085].forEach((fx) => {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.095, 6), fangMat);
    fang.rotation.x = Math.PI;
    fang.position.set(fx, 1.355, 1.88);
    g.add(fang);
  });

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), noseMat);
  nose.scale.set(1.25, 0.82, 0.9);
  nose.position.set(0, 1.49, 1.97);
  g.add(nose);

  [-1, 1].forEach((side) => {
    for (let w = 0; w < 2; w++) {
      const whisk = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.003, 0.28, 4), whiskerMat);
      whisk.rotation.z = side * (Math.PI / 2 - 0.14 + w * 0.22);
      whisk.rotation.y = side * -0.18;
      whisk.position.set(side * 0.24, 1.42 - w * 0.04, 1.82);
      g.add(whisk);
    }
  });

  [-0.25, 0.25].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), mat);
    ear.scale.set(0.9, 1.15, 0.48);
    ear.position.set(ex, 1.88, 1.3);
    const earIn = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), innerEarMat);
    earIn.scale.set(0.75, 0.95, 0.35);
    earIn.position.set(ex, 1.87, 1.34);
    g.add(ear, earIn);

    addRealisticAnimalEye(g, ex * 0.66, 1.62, 1.72, 0.054, eyeColor);
  });

  // Sweeping S-curved feline tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 1.34, -1.04);
  const tCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.35, -0.68),
    new THREE.Vector3(0, -0.2, -1.25),
    new THREE.Vector3(0, 0.25, -1.62),
  ]);
  const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tCurve, 14, 0.082, 8, false), mat);
  tailMesh.castShadow = true;
  tailPivot.add(tailMesh);
  g.add(tailPivot);

  g.scale.setScalar(scale);

  return {
    group: g,
    name,
    isPredator: true,
    speed: kind === 'panther' || kind === 'leopard' ? 5.6 : 4.8,
    baseSpeed: kind === 'panther' || kind === 'leopard' ? 5.6 : 4.8,
    dir: Math.random() * Math.PI * 2,
    legs,
    tail: tailPivot,
    kind,
    phase: Math.random() * Math.PI * 2,
    homeX: 0,
    homeZ: 0,
    orbitRadius: 28,
    altitude: 0,
    attackCooldown: 0,
    hp: 2,
    maxHp: 2,
    alive: true,
    respawnTimer: 0,
  };
}

// --- Sculpted HD Giraffe (ജിറാഫ്) ---
function createGiraffe(textures: ProceduralTexturePack): AnimalRig {
  const g = new THREE.Group();
  addContactShadow(g, textures.contactShadowTex, 1.55);
  const coatMat = new THREE.MeshPhysicalMaterial({
    map: textures.giraffeMap,
    normalMap: textures.furNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.82,
    metalness: 0.02,
    sheen: 0.45,
    sheenRoughness: 0.78,
  });
  const hoofMat = new THREE.MeshStandardMaterial({ color: 0x362216, roughness: 0.72, metalness: 0.05 });
  const maneMat = new THREE.MeshStandardMaterial({ color: 0x5c3416, roughness: 0.9 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.68, 1.48, 12, 18), coatMat);
  body.rotation.x = Math.PI / 2 - 0.14;
  body.position.set(0, 3.05, 0);
  body.castShadow = true;
  g.add(body);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.7, 14, 12), coatMat);
  chest.scale.set(0.9, 1.08, 0.95);
  chest.position.set(0, 3.22, 0.75);
  g.add(chest);

  const legs: THREE.Object3D[] = [];
  const legPos: [number, number][] = [
    [-0.46, 0.9],
    [0.46, 0.9],
    [-0.44, -0.9],
    [0.44, -0.9],
  ];
  legPos.forEach(([lx, lz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 2.52, lz);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.145, 1.28, 12), coatMat);
    upper.position.y = -0.64;
    upper.castShadow = true;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.145, 8, 8), coatMat);
    knee.position.y = -1.28;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.11, 1.2, 12), coatMat);
    lower.position.y = -1.86;
    lower.castShadow = true;
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.165, 0.24, 10), hoofMat);
    hoof.position.y = -2.42;
    pivot.add(upper, knee, lower, hoof);
    g.add(pivot);
    legs.push(pivot);
  });

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.49, 4.45, 16), coatMat);
  neck.position.set(0, 5.25, 1.25);
  neck.rotation.x = 0.24;
  neck.castShadow = true;
  const neckMane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.9, 0.18), maneMat);
  neckMane.position.set(0, 5.3, 0.96);
  neckMane.rotation.x = 0.24;
  g.add(neck, neckMane);

  const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.64, 10, 14), coatMat);
  head.rotation.x = Math.PI / 2 + 0.15;
  head.position.set(0, 7.28, 1.98);
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), hoofMat);
  muzzle.scale.set(0.95, 0.82, 1.2);
  muzzle.position.set(0, 7.18, 2.38);
  g.add(head, muzzle);

  [-0.14, 0.14].forEach((ox) => {
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.052, 0.36, 8), coatMat);
    horn.position.set(ox, 7.62, 1.66);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), hoofMat);
    tip.position.set(ox, 7.82, 1.66);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28, 6), coatMat);
    ear.rotation.z = ox > 0 ? -1.1 : 1.1;
    ear.position.set(ox * 2.1, 7.36, 1.62);
    g.add(horn, tip, ear);
    addRealisticAnimalEye(g, ox * 1.45, 7.34, 2.02, 0.056, 0x2a1810);
  });

  return {
    group: g,
    name: 'ജിറാഫ്',
    isPredator: false,
    speed: 2.8,
    baseSpeed: 2.8,
    dir: Math.random() * Math.PI * 2,
    legs,
    kind: 'giraffe',
    phase: Math.random() * Math.PI * 2,
    homeX: -36,
    homeZ: -8,
    orbitRadius: 24,
    altitude: 0,
    attackCooldown: 0,
    hp: 3,
    maxHp: 3,
    alive: true,
    respawnTimer: 0,
  };
}

// --- Sculpted HD Hooded Viper Snake (പാമ്പ്) ---
function createSnake(textures: ProceduralTexturePack): AnimalRig {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    map: textures.snakeMap,
    normalMap: textures.elephantSkinNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.24,
    metalness: 0.12,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
  });
  const fangMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
  const segments: THREE.Object3D[] = [];
  for (let i = 0; i < 16; i++) {
    const radius = i === 0 ? 0.25 : Math.max(0.05, 0.22 - i * 0.0115);
    const seg = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 14), bodyMat);
    seg.scale.set(i === 0 ? 1.4 : 1.0, 0.82, 1.45);
    seg.position.set(0, 0.22 + (i === 0 ? 0.18 : 0), -i * 0.3);
    if (i === 0) {
      const hood = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 14, 12),
        new THREE.MeshPhysicalMaterial({ color: 0x16532c, roughness: 0.3, clearcoat: 0.72 }),
      );
      hood.scale.set(1.26, 0.96, 0.35);
      hood.position.set(0, 0.02, -0.1);
      seg.add(hood);

      [-0.14, 0.14].forEach((ex) => {
        addRealisticAnimalEye(seg, ex, 0.1, 0.22, 0.044, 0xfbbf24);
        const fang = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.075, 5), fangMat);
        fang.rotation.x = Math.PI;
        fang.position.set(ex * 0.45, -0.04, 0.3);
        seg.add(fang);
      });
      const tongue = new THREE.Mesh(
        new THREE.BoxGeometry(0.026, 0.016, 0.38),
        new THREE.MeshBasicMaterial({ color: 0xef4444 }),
      );
      tongue.position.set(0, -0.03, 0.42);
      seg.add(tongue);
    }
    seg.castShadow = i < 6;
    g.add(seg);
    segments.push(seg);
  }
  return {
    group: g,
    name: 'പാമ്പ്',
    isPredator: true,
    speed: 3.4,
    baseSpeed: 3.4,
    dir: Math.random() * Math.PI * 2,
    legs: [],
    segments,
    kind: 'snake',
    phase: Math.random() * Math.PI * 2,
    homeX: 28,
    homeZ: 42,
    orbitRadius: 16,
    altitude: 0,
    attackCooldown: 0,
    hp: 1,
    maxHp: 1,
    alive: true,
    respawnTimer: 0,
  };
}

// --- Streamlined HD Crows (കാക്ക) & Jungle Birds (കിളികൾ) ---
function createWingedBird(isCrow: boolean, color: number, name: string, altitude: number, radius: number): AnimalRig {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color,
    roughness: isCrow ? 0.32 : 0.58,
    metalness: isCrow ? 0.32 : 0.08,
  });
  const beakMat = new THREE.MeshStandardMaterial({ color: isCrow ? 0x18181b : 0xf59e0b, roughness: 0.38 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(isCrow ? 0.18 : 0.12, isCrow ? 0.55 : 0.36, 6, 10), bodyMat);
  body.rotation.x = Math.PI / 2;
  g.add(body);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(isCrow ? 0.2 : 0.14, isCrow ? 0.45 : 0.32, 4), bodyMat);
  tail.rotation.x = -Math.PI / 2;
  tail.scale.set(1.2, 1, 0.2);
  tail.position.set(0, 0, isCrow ? -0.58 : -0.4);
  g.add(tail);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(isCrow ? 0.065 : 0.045, isCrow ? 0.32 : 0.2, 6), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.02, isCrow ? 0.52 : 0.34);
  g.add(beak);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.quadraticCurveTo(0.55, 0.3, isCrow ? 1.25 : 0.8, 0.05);
  wingShape.quadraticCurveTo(0.6, -0.22, 0, -0.35);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.03, bevelEnabled: false });
  wingGeo.rotateX(-Math.PI / 2);

  const rightWing = new THREE.Group();
  const rwMesh = new THREE.Mesh(wingGeo, bodyMat);
  rightWing.add(rwMesh);

  const leftWing = new THREE.Group();
  const lwMesh = new THREE.Mesh(wingGeo, bodyMat);
  lwMesh.scale.x = -1;
  leftWing.add(lwMesh);

  g.add(leftWing, rightWing);

  return {
    group: g,
    name,
    isPredator: false,
    speed: isCrow ? 0.36 : 0.52,
    baseSpeed: isCrow ? 0.36 : 0.52,
    dir: Math.random() * Math.PI * 2,
    legs: [],
    leftWing,
    rightWing,
    kind: isCrow ? 'crow' : 'bird',
    phase: Math.random() * Math.PI * 2,
    homeX: (Math.random() - 0.5) * 90,
    homeZ: (Math.random() - 0.5) * 110,
    orbitRadius: radius,
    altitude,
    attackCooldown: 0,
    hp: 1,
    maxHp: 1,
    alive: true,
    respawnTimer: 0,
  };
}

// --- Shimmering Streamlined River Fish (മീനുകൾ) ---
function createRiverFish(color: number, idx: number): AnimalRig {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.18, metalness: 0.72 });
  const finMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.35, transparent: true, opacity: 0.78 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), mat);
  body.scale.set(0.46, 0.86, 2.3);
  g.add(body);

  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4), finMat);
  dorsal.scale.set(0.18, 1, 1.4);
  dorsal.position.set(0, 0.22, -0.05);
  g.add(dorsal);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0, -0.48);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 4), finMat);
  fin.rotation.x = Math.PI / 2;
  fin.scale.set(0.18, 1, 1);
  tailPivot.add(fin);
  g.add(tailPivot);

  return {
    group: g,
    name: 'മീൻ',
    isPredator: false,
    speed: 3.0 + Math.random() * 1.6,
    baseSpeed: 3.0,
    dir: idx % 2 === 0 ? 0 : Math.PI,
    legs: [],
    tail: tailPivot,
    kind: 'fish',
    phase: Math.random() * Math.PI * 2,
    homeX: -7 + (idx % 7) * 2.3,
    homeZ: -80 + (idx % 12) * 14,
    orbitRadius: 4,
    altitude: -0.18,
    attackCooldown: 0,
    hp: 1,
    maxHp: 1,
    alive: true,
    respawnTimer: 0,
  };
}

export function spawnJungleWildlife(textures: ProceduralTexturePack): AnimalRig[] {
  const list: AnimalRig[] = [];

  const el1 = createElephant(textures);
  el1.homeX = 48;
  el1.homeZ = 18;
  list.push(el1);

  const el2 = createElephant(textures);
  el2.group.scale.setScalar(0.76);
  el2.homeX = -64;
  el2.homeZ = 48;
  list.push(el2);

  const el3 = createElephant(textures);
  el3.homeX = 96;
  el3.homeZ = -86;
  list.push(el3);

  const pantherMat = new THREE.MeshPhysicalMaterial({
    map: textures.pantherMap,
    normalMap: textures.furNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.34,
    metalness: 0.14,
    clearcoat: 0.45,
    clearcoatRoughness: 0.26,
    sheen: 0.65,
    sheenColor: new THREE.Color(0x334155),
    sheenRoughness: 0.55,
  });
  const panther1 = createBigCat('panther', 'കരിപ്പുലി', pantherMat, null, 0xfbbf24, textures, 1.08);
  panther1.homeX = -52;
  panther1.homeZ = -72;
  list.push(panther1);

  const panther2 = createBigCat('panther', 'കരിപ്പുലി', pantherMat, null, 0xfbbf24, textures, 1.0);
  panther2.homeX = 82;
  panther2.homeZ = 78;
  list.push(panther2);

  const leopardMat = new THREE.MeshPhysicalMaterial({
    map: textures.leopardMap,
    normalMap: textures.furNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.64,
    metalness: 0.03,
    sheen: 0.62,
    sheenColor: new THREE.Color(0xfef3c7),
    sheenRoughness: 0.72,
  });
  const leo1 = createBigCat('leopard', 'പുലി', leopardMat, null, 0xfef08a, textures, 1.0);
  leo1.homeX = 46;
  leo1.homeZ = -68;
  list.push(leo1);

  const leo2 = createBigCat('leopard', 'പുലി', leopardMat, null, 0xfef08a, textures, 0.96);
  leo2.homeX = -98;
  leo2.homeZ = -24;
  list.push(leo2);

  const tigerMat = new THREE.MeshPhysicalMaterial({
    map: textures.tigerMap,
    normalMap: textures.furNormal,
    normalScale: new THREE.Vector2(0.78, 0.78),
    roughness: 0.66,
    metalness: 0.03,
    sheen: 0.62,
    sheenColor: new THREE.Color(0xfed7aa),
    sheenRoughness: 0.72,
  });
  const tiger1 = createBigCat('tiger', 'കടുവ', tigerMat, null, 0xfde047, textures, 1.15);
  tiger1.homeX = -76;
  tiger1.homeZ = 92;
  list.push(tiger1);

  const tiger2 = createBigCat('tiger', 'കടുവ', tigerMat, null, 0xfde047, textures, 1.1);
  tiger2.homeX = 114;
  tiger2.homeZ = -34;
  list.push(tiger2);

  const lionMat = new THREE.MeshPhysicalMaterial({
    map: textures.lionMap,
    normalMap: textures.furNormal,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughness: 0.74,
    metalness: 0.02,
    sheen: 0.58,
    sheenColor: new THREE.Color(0xfde68a),
    sheenRoughness: 0.76,
  });
  const lion = createBigCat('lion', 'സിംഹം', lionMat, 0x5c3415, 0xfef08a, textures, 1.18);
  lion.homeX = 94;
  lion.homeZ = 34;
  list.push(lion);

  const giraffe1 = createGiraffe(textures);
  giraffe1.homeX = -52;
  giraffe1.homeZ = -12;
  list.push(giraffe1);

  const giraffe2 = createGiraffe(textures);
  giraffe2.homeX = -110;
  giraffe2.homeZ = -108;
  list.push(giraffe2);

  const snakeCoords: [number, number][] = [
    [34, 46],
    [-46, -34],
    [76, -84],
    [-92, 62],
    [104, 108],
  ];
  snakeCoords.forEach(([sx, sz]) => {
    const sn = createSnake(textures);
    sn.homeX = sx;
    sn.homeZ = sz;
    list.push(sn);
  });

  for (let i = 0; i < 12; i++) {
    const crow = createWingedBird(true, 0x11151b, 'കാക്ക', 19 + (i % 4) * 4, 34 + (i % 5) * 14);
    crow.homeX = i < 4 ? 0 : i % 2 === 0 ? 78 : -78;
    crow.homeZ = i < 4 ? -115 : (i - 6) * 38;
    list.push(crow);
  }

  const birdColors = [0x38bdf8, 0xf43f5e, 0xfacc15, 0x34d399, 0xfb923c];
  for (let i = 0; i < 18; i++) {
    const bird = createWingedBird(false, birdColors[i % birdColors.length], 'കിളി', 12 + (i % 5) * 3, 24 + (i % 6) * 10);
    bird.homeX = Math.sin(i * 2.1) * 105;
    bird.homeZ = Math.cos(i * 1.7) * 112;
    list.push(bird);
  }

  const fishColors = [0xf97316, 0x38bdf8, 0xfacc15, 0xe2e8f0, 0xf43f5e];
  for (let i = 0; i < 24; i++) {
    const f = createRiverFish(fishColors[i % fishColors.length], i);
    f.homeZ = -135 + (i % 16) * 18;
    list.push(f);
  }

  return list;
}

export function createCampfireGroup(textures: ProceduralTexturePack): {
  group: THREE.Group;
  flame1: THREE.Mesh;
  flame2: THREE.Mesh;
  light: THREE.PointLight;
} {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.rockMap,
    normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: textures.rockRoughness,
    roughness: 0.9,
    metalness: 0.04,
  });
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (i % 2) * 0.08, 2), stoneMat);
    stone.position.set(Math.cos(ang) * 1.05, 0.2, Math.sin(ang) * 1.05);
    stone.scale.set(1.1, 0.65, 1.1);
    stone.castShadow = true;
    group.add(stone);
  }

  const logMat = new THREE.MeshStandardMaterial({
    color: 0x3b2314,
    normalMap: textures.jungleBarkNormal,
    roughness: 0.96,
    metalness: 0.02,
  });
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.65, 12), logMat);
    log.position.set(0, 0.22, 0);
    log.rotation.z = Math.PI / 2 - 0.18;
    log.rotation.y = (i / 4) * Math.PI;
    log.castShadow = true;
    group.add(log);
  }

  const flame1 = new THREE.Mesh(
    new THREE.ConeGeometry(0.46, 1.4, 14),
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 2.3,
      transparent: true,
      opacity: 0.9,
    }),
  );
  flame1.position.y = 0.72;

  const flame2 = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.98, 12),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 2.9,
      transparent: true,
      opacity: 0.95,
    }),
  );
  flame2.position.y = 0.64;

  const light = new THREE.PointLight(0xff8c2b, 16, 28, 2);
  light.position.y = 1.65;

  group.add(flame1, flame2, light);
  return { group, flame1, flame2, light };
}

const sharedGhostMat = new THREE.MeshStandardMaterial({
  color: 0xa5f3fc,
  emissive: 0x22d3ee,
  emissiveIntensity: 0.95,
  transparent: true,
  opacity: 0.46,
  roughness: 0.22,
  metalness: 0.08,
  depthWrite: false,
});

export function setHumanGhostAppearance(rig: HumanRig, isGhost: boolean): void {
  if (Boolean(rig.group.userData.isGhostVisual) === isGhost) return;
  rig.group.userData.isGhostVisual = isGhost;

  rig.group.traverse((obj) => {
    if (rig.gunGroup && (obj === rig.gunGroup || rig.gunGroup.children.includes(obj))) return;
    if (rig.muzzleFlash && obj === rig.muzzleFlash) return;
    if (obj instanceof THREE.Mesh) {
      if (!obj.userData.origMat) {
        obj.userData.origMat = obj.material;
      }
      obj.material = isGhost ? sharedGhostMat : (obj.userData.origMat as THREE.Material);
    }
  });
}

// --- Towering Jungle Giant Man Boss (വലിയ മനുഷ്യൻ) ---
export function createGiantMan(): GiantManRig {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x5c3824,
    roughness: 0.78,
    metalness: 0.04,
  });
  const clothMat = new THREE.MeshStandardMaterial({
    color: 0x241911,
    roughness: 0.94,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x111010,
    roughness: 0.92,
    metalness: 0.02,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const clubMat = new THREE.MeshStandardMaterial({
    color: 0x3b2314,
    roughness: 0.92,
    metalness: 0.04,
  });

  // Heavy muscular legs
  const makeLeg = (xOff: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 2.7, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.1, 6, 10), skinMat);
    thigh.position.y = -0.65;
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.15, 6, 10), skinMat);
    shin.position.y = -1.9;
    shin.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.36, 1.12), skinMat);
    foot.position.set(0, -2.55, 0.18);
    pivot.add(thigh, shin, foot);
    return pivot;
  };
  const leftLeg = makeLeg(-0.68);
  const rightLeg = makeLeg(0.68);
  group.add(leftLeg, rightLeg);

  // Massive pelvis & tattered fur/hide loincloth
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.12, 1.15, 10), clothMat);
  pelvis.position.y = 2.95;
  pelvis.castShadow = true;
  group.add(pelvis);

  // Broad muscular chest & shoulders
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 0.98, 2.35, 12), skinMat);
  torso.position.y = 4.55;
  torso.castShadow = true;
  group.add(torso);

  // Rugged head, heavy brow, matted hair, wild beard, glowing red eyes
  const head = new THREE.Group();
  head.position.set(0, 6.25, 0.12);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 12), skinMat);
  cranium.scale.set(0.96, 1.12, 1.0);
  cranium.castShadow = true;
  head.add(cranium);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.74, 10, 10), hairMat);
  hair.position.set(0, 0.22, -0.1);
  head.add(hair);

  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.05, 8), hairMat);
  beard.rotation.x = Math.PI;
  beard.position.set(0, -0.58, 0.35);
  head.add(beard);

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeMat);
  eyeL.position.set(-0.24, 0.08, 0.62);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeMat);
  eyeR.position.set(0.24, 0.08, 0.62);
  head.add(eyeL, eyeR);

  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.16, 0.24), skinMat);
  brow.position.set(0, 0.22, 0.56);
  head.add(brow);
  group.add(head);

  // Massive arms + giant wooden club in right arm
  const makeArm = (xOff: number, withClub: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 5.4, 0);
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.46, 8, 8), skinMat);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 1.15, 6, 10), skinMat);
    upper.position.y = -0.75;
    upper.castShadow = true;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.31, 1.1, 6, 10), skinMat);
    fore.position.y = -1.95;
    fore.castShadow = true;
    pivot.add(shoulder, upper, fore);

    if (withClub) {
      const club = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.14, 3.3, 8), clubMat);
      club.position.set(0, -2.6, 1.1);
      club.rotation.x = Math.PI / 2 - 0.15;
      club.castShadow = true;
      pivot.add(club);
    }
    return pivot;
  };

  const leftArm = makeArm(-1.62, false);
  const rightArm = makeArm(1.62, true);
  group.add(leftArm, rightArm);

  const badge = createNameSprite('വലിയ മനുഷ്യൻ', '#ef4444');
  badge.position.set(0, 7.65, 0);
  badge.scale.set(4.8, 1.15, 1);
  group.add(badge);

  return { group, leftLeg, rightLeg, leftArm, rightArm, head };
}

// --- Interactive Edible Tree Fruits (മാങ്ങ, തേങ്ങ, ചക്ക) ---
export function createEdibleFruitMesh(kind: FruitKind): THREE.Group {
  const g = new THREE.Group();
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.55 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x422006, roughness: 0.9 });

  if (kind === 'mango') {
    const mangoMat = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.25,
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), mangoMat);
    body.scale.set(0.88, 1.32, 0.85);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.22, 6), stemMat);
    stem.position.y = 0.38;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), leafMat);
    leaf.scale.set(1.5, 0.2, 0.7);
    leaf.position.set(0.12, 0.36, 0);
    leaf.rotation.z = -0.35;
    g.add(body, stem, leaf);
  } else if (kind === 'coconut') {
    const cocoMat = new THREE.MeshPhysicalMaterial({
      color: 0x65a30d,
      emissive: 0x3f6212,
      emissiveIntensity: 0.16,
      roughness: 0.48,
      metalness: 0.04,
      clearcoat: 0.52,
      clearcoatRoughness: 0.22,
    });
    const offsets: [number, number, number][] = [
      [-0.2, 0, 0.12],
      [0.2, -0.05, 0.1],
      [0, -0.1, -0.18],
    ];
    offsets.forEach(([ox, oy, oz]) => {
      const nut = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 14), cocoMat);
      nut.scale.set(0.95, 1.12, 0.95);
      nut.position.set(ox, oy, oz);
      g.add(nut);
    });
  } else {
    // Jackfruit (ചക്ക)
    const jackMat = new THREE.MeshStandardMaterial({
      color: 0x84cc16,
      emissive: 0x4d7c0f,
      emissiveIntensity: 0.18,
      roughness: 0.78,
      metalness: 0.03,
    });
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 2), jackMat);
    body.scale.set(0.86, 1.42, 0.86);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.28, 6), stemMat);
    stem.position.y = 0.62;
    g.add(body, stem);
  }

  return g;
}

// --- Elevated Jungle Treehouse (ഏറുമാടം) with Bamboo Ladder, Chair (കസേര), and Bed/Cot (കട്ടിൽ) ---
export function createErumaadamTreehouse(
  textures: ProceduralTexturePack,
  id: string,
  x: number,
  baseY: number,
  z: number,
): ErumaadamTreehouse {
  const g = new THREE.Group();
  g.position.set(x, baseY, z);

  const barkMat = new THREE.MeshStandardMaterial({
    map: textures.jungleBarkMap,
    normalMap: textures.jungleBarkNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: textures.jungleBarkRoughness,
    roughness: 0.92,
    metalness: 0.02,
  });
  const plankMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlankMap,
    normalMap: textures.woodPlankNormal,
    roughnessMap: textures.woodPlankRoughness,
    roughness: 0.8,
    metalness: 0.04,
    color: 0xa4683b,
  });
  const bambooMat = new THREE.MeshPhysicalMaterial({
    color: 0x9b8647,
    roughness: 0.56,
    metalness: 0.04,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
  });
  const thatchMat = new THREE.MeshStandardMaterial({
    color: 0x5f4b23,
    roughness: 0.95,
    metalness: 0.01,
  });
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.8 });
  const mattressMat = new THREE.MeshStandardMaterial({ color: 0xf1ece1, roughness: 0.88 });
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.86 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    map: textures.leafClusterMap,
    alphaTest: 0.36,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });

  const deckH = 8.4;
  const halfW = 3.0;
  const halfD = 3.0;
  const trunkRadius = 1.45;

  // Massive host tree trunk rising past deck into leafy crown
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.85, 16.5, 12), barkMat);
  trunk.position.y = 7.8;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  // Leafy crown canopy shading the treehouse roof
  const crownSpecs: [number, number, number, number][] = [
    [0, 15.2, 0, 5.2],
    [-2.4, 14.0, 1.8, 3.8],
    [2.6, 13.8, -1.6, 3.8],
  ];
  crownSpecs.forEach(([cx, cy, cz, cs]) => {
    const foliage = new THREE.Mesh(new THREE.IcosahedronGeometry(cs * 0.65, 1), new THREE.MeshStandardMaterial({ color: 0x164a24, roughness: 0.92 }));
    foliage.scale.set(1.3, 0.75, 1.3);
    foliage.position.set(cx, cy, cz);
    g.add(foliage);
    const card = new THREE.Mesh(new THREE.PlaneGeometry(cs * 1.8, cs * 1.4), canopyMat);
    card.position.set(cx, cy + 0.4, cz);
    card.rotation.x = Math.PI / 2 - 0.15;
    g.add(card);
  });

  // 4 Sturdy diagonal wooden support struts beneath deck
  const braceOffsets: [number, number][] = [
    [-2.2, -2.2],
    [2.2, -2.2],
    [-2.2, 2.2],
    [2.2, 2.2],
  ];
  braceOffsets.forEach(([bx, bz]) => {
    const p1 = new THREE.Vector3(bx * 0.35, deckH - 3.6, bz * 0.35);
    const p2 = new THREE.Vector3(bx, deckH - 0.15, bz);
    const len = p1.distanceTo(p2);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, len, 8), bambooMat);
    strut.position.copy(p1).add(p2).multiplyScalar(0.5);
    strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
    strut.castShadow = true;
    g.add(strut);
  });

  // Wooden Plank Deck (5.8 x 5.8)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.28, halfD * 2), plankMat);
  deck.position.y = deckH - 0.14;
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  // Corner Bamboo Pillars supporting pitched thatched roof
  const cornerCoords: [number, number][] = [
    [-halfW + 0.22, -halfD + 0.22],
    [halfW - 0.22, -halfD + 0.22],
    [-halfW + 0.22, halfD - 0.22],
    [halfW - 0.22, halfD - 0.22],
  ];
  cornerCoords.forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 3.2, 8), bambooMat);
    post.position.set(px, deckH + 1.6, pz);
    post.castShadow = true;
    g.add(post);
  });

  // Bamboo Perimeter Safety Railings (opening on +Z front where ladder meets deck)
  const addRail = (x1: number, z1: number, x2: number, z2: number) => {
    for (const hOff of [0.55, 1.05]) {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 6), bambooMat);
      rail.position.set((x1 + x2) / 2, deckH + hOff, (z1 + z2) / 2);
      rail.rotation.z = Math.PI / 2;
      rail.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
      g.add(rail);
    }
  };
  addRail(-halfW + 0.2, -halfD + 0.2, halfW - 0.2, -halfD + 0.2); // back
  addRail(-halfW + 0.2, -halfD + 0.2, -halfW + 0.2, halfD - 0.2); // left
  addRail(halfW - 0.2, -halfD + 0.2, halfW - 0.2, halfD - 0.2); // right
  addRail(-halfW + 0.2, halfD - 0.2, -0.85, halfD - 0.2); // front-left
  addRail(0.85, halfD - 0.2, halfW - 0.2, halfD - 0.2); // front-right

  // Pitched Palm-Thatched Roof (ഓല മേൽക്കൂര)
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2.25, 0.16, halfD * 1.35), thatchMat);
  roofL.position.set(0, deckH + 3.55, -halfD * 0.48);
  roofL.rotation.x = -0.38;
  roofL.castShadow = true;
  const roofR = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2.25, 0.16, halfD * 1.35), thatchMat);
  roofR.position.set(0, deckH + 3.55, halfD * 0.48);
  roofR.rotation.x = 0.38;
  roofR.castShadow = true;
  g.add(roofL, roofR);

  // Warm Glowing Hanging Lantern inside treehouse
  const lanternCord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6), bambooMat);
  lanternCord.position.set(0, deckH + 3.3, 0.6);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.36, 8), lanternMat);
  lantern.position.set(0, deckH + 2.85, 0.6);
  g.add(lanternCord, lantern);

  // Sturdy Bamboo Ladder (മുള ഏണി) descending from front opening to forest floor
  const ladderZLocal = halfD + 0.45;
  const ladderH = deckH + 0.6;
  [-0.42, 0.42].forEach((lx) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, ladderH, 8), bambooMat);
    pole.position.set(lx, ladderH / 2 - 0.1, ladderZLocal);
    pole.rotation.x = -0.08;
    pole.castShadow = true;
    g.add(pole);
  });
  const rungCount = Math.floor(ladderH / 0.55);
  for (let r = 1; r <= rungCount; r++) {
    const ry = r * 0.55;
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.92, 6), bambooMat);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, ry, ladderZLocal + (ladderH / 2 - ry) * 0.08);
    g.add(rung);
  }

  // --- Interior Chair (കസേര) on West Side of Deck ---
  const cLocalX = -1.65;
  const cLocalZ = 0.65;
  const chairGroup = new THREE.Group();
  chairGroup.position.set(cLocalX, deckH, cLocalZ);
  chairGroup.rotation.y = 0.45; // angled comfortably looking out toward jungle
  [
    [-0.26, -0.24],
    [0.26, -0.24],
    [-0.26, 0.24],
    [0.26, 0.24],
  ].forEach(([lx, lz]) => {
    const cLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.52, 6), plankMat);
    cLeg.position.set(lx, 0.26, lz);
    chairGroup.add(cLeg);
  });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.09, 0.58), plankMat);
  seat.position.y = 0.52;
  const seatPad = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.5), cushionMat);
  seatPad.position.y = 0.58;
  const backRest = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.68, 0.08), plankMat);
  backRest.position.set(0, 0.88, -0.25);
  backRest.rotation.x = -0.12;
  [-0.3, 0.3].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.54), plankMat);
    arm.position.set(ax, 0.76, -0.02);
    const armPost = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.26, 6), plankMat);
    armPost.position.set(ax, 0.64, 0.21);
    chairGroup.add(arm, armPost);
  });
  chairGroup.add(seat, seatPad, backRest);
  g.add(chairGroup);

  // --- Interior Coir Bed / Cot (കട്ടിൽ) on East Side of Deck ---
  const bLocalX = 1.65;
  const bLocalZ = -0.65;
  const bedGroup = new THREE.Group();
  bedGroup.position.set(bLocalX, deckH, bLocalZ);
  [
    [-0.56, -1.12],
    [0.56, -1.12],
    [-0.56, 1.12],
    [0.56, 1.12],
  ].forEach(([lx, lz]) => {
    const bLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.56, 8), plankMat);
    bLeg.position.set(lx, 0.28, lz);
    bedGroup.add(bLeg);
  });
  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.14, 2.42), plankMat);
  bedFrame.position.y = 0.52;
  const headBoard = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.52, 0.1), plankMat);
  headBoard.position.set(0, 0.76, -1.18);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.18, 2.26), mattressMat);
  mattress.position.y = 0.66;
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.19, 1.32), blanketMat);
  blanket.position.set(0, 0.67, 0.45);
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 0.44), pillowMat);
  pillow.position.set(0, 0.79, -0.82);
  bedGroup.add(bedFrame, headBoard, mattress, blanket, pillow);
  g.add(bedGroup);

  const sign = createNameSprite('ഏറുമാടം', '#fde047');
  sign.position.set(0, deckH + 4.35, halfD);
  sign.scale.set(3.8, 0.95, 1);
  g.add(sign);

  return {
    id,
    x,
    z,
    baseY,
    platformY: baseY + deckH,
    halfW,
    halfD,
    trunkRadius,
    ladderX: x,
    ladderZ: z + ladderZLocal,
    chairX: x + cLocalX,
    chairY: baseY + deckH,
    chairZ: z + cLocalZ,
    chairRotY: 0.45,
    bedX: x + bLocalX,
    bedY: baseY + deckH,
    bedZ: z + bLocalZ,
    bedRotY: 0,
    group: g,
  };
}

export interface CrashPlaneRig {
  group: THREE.Group;
  fireFlames: THREE.Mesh[];
  smokePuffs: THREE.Mesh[];
  engineGlow: THREE.PointLight;
}

function createAirlinerLiveryTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Crisp pearl-white upper hull + soft metallic grey belly
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#f8fafc');
  grad.addColorStop(0.58, '#eef2f6');
  grad.addColorStop(0.7, '#cbd5e1');
  grad.addColorStop(1.0, '#94a3b8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle metallic panel seams
  ctx.strokeStyle = 'rgba(71,85,105,0.16)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  // Airline crimson & navy cheatline stripes
  ctx.fillStyle = '#0f2d5e';
  ctx.fillRect(0, 140, 512, 16);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 128, 512, 10);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 156, 512, 4);

  // Oval passenger cabin windows & exits
  for (let x = 76; x < 436; x += 17) {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(x, 102, 8, 13, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(186,230,253,0.45)';
    ctx.beginPath();
    ctx.roundRect(x + 1, 104, 3, 5, 2);
    ctx.fill();
  }
  // Forward & aft passenger doors
  [54, 444].forEach((dx) => {
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.strokeRect(dx, 92, 16, 42);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(dx + 4, 102, 8, 10);
  });

  // Airline title text
  ctx.fillStyle = '#0f2d5e';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('KERALA AIR', 110, 90);
  ctx.fillText('KERALA AIR', 320, 90);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function createCrashPlaneGroup(contactShadowTex: THREE.Texture): CrashPlaneRig {
  const g = new THREE.Group();

  const liveryTex = createAirlinerLiveryTexture();
  const hullMat = new THREE.MeshPhysicalMaterial({
    map: liveryTex,
    color: 0xffffff,
    roughness: 0.24,
    metalness: 0.32,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
  });
  const plainWhiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    roughness: 0.28,
    metalness: 0.34,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const stripeMat = new THREE.MeshPhysicalMaterial({
    color: 0xc81e1e,
    roughness: 0.32,
    metalness: 0.2,
    clearcoat: 0.82,
    clearcoatRoughness: 0.16,
  });
  const navyMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f2d5e,
    roughness: 0.34,
    metalness: 0.22,
    clearcoat: 0.78,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.4,
    metalness: 0.78,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.92,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1220,
    roughness: 0.06,
    metalness: 0.85,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const flameMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 2.6,
    transparent: true,
    opacity: 0.92,
  });
  const coreFlameMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 3.2,
    transparent: true,
    opacity: 0.96,
  });
  const smokeMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.95,
    transparent: true,
    opacity: 0.72,
  });

  // 1. Sculpted LatheGeometry Pressurized Jetliner Fuselage (+Z nose forward)
  const fuseProfile = [
    new THREE.Vector2(0.01, -9.2), // Tail APU tip
    new THREE.Vector2(0.32, -8.8),
    new THREE.Vector2(0.76, -6.9),
    new THREE.Vector2(1.18, -4.6),
    new THREE.Vector2(1.26, -1.5),
    new THREE.Vector2(1.26, 4.6),
    new THREE.Vector2(1.15, 6.2), // Cockpit forehead curve
    new THREE.Vector2(0.84, 7.6),
    new THREE.Vector2(0.45, 8.6),
    new THREE.Vector2(0.14, 9.15), // Radome nose
    new THREE.Vector2(0.01, 9.25),
  ];
  const fuselageGeo = new THREE.LatheGeometry(fuseProfile, 24);
  fuselageGeo.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeo, hullMat);
  fuselage.scale.set(1.0, 1.06, 1.0);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  g.add(fuselage);

  // Dark radar nose tip cone
  const radome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), darkMetalMat);
  radome.scale.set(0.95, 0.85, 1.4);
  radome.position.set(0, -0.04, 8.7);
  g.add(radome);

  // Belly wing-box aerodynamic fairing
  const fairing = new THREE.Mesh(new THREE.CapsuleGeometry(0.92, 3.8, 6, 12), plainWhiteMat);
  fairing.rotation.x = Math.PI / 2;
  fairing.scale.set(1.38, 1.0, 0.62);
  fairing.position.set(0, -0.78, 0.25);
  g.add(fairing);

  // Wrap-around recessed multi-pane dark cockpit windshield
  const cockpitCenter = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.42, 0.55), glassMat);
  cockpitCenter.position.set(0, 0.58, 7.18);
  cockpitCenter.rotation.x = 0.42;
  g.add(cockpitCenter);
  [-1, 1].forEach((side) => {
    const sidePane = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.85), glassMat);
    sidePane.position.set(side * 0.68, 0.54, 6.72);
    sidePane.rotation.set(0.28, side * -0.58, 0);
    g.add(sidePane);
  });

  // 2. Sculpted Swept-Back Airfoil Wings with Winglets, Flaps & Twin Turbofan Engines
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 2.3);
  wingShape.lineTo(0, -1.6);
  wingShape.lineTo(8.6, -3.55);
  wingShape.lineTo(8.8, -2.35);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  wingGeo.rotateX(Math.PI / 2);

  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(wingGeo, plainWhiteMat);
    wing.scale.x = side;
    wing.position.set(side * 0.92, -0.35, 0.55);
    wing.rotation.z = side * 0.075; // realistic dihedral upward angle
    wing.castShadow = true;
    g.add(wing);

    // Swept aerodynamic sharklet / winglet
    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.55, 1.15), stripeMat);
    winglet.position.set(side * 9.55, 0.82, -2.35);
    winglet.rotation.set(-0.22, 0, side * -0.26);
    g.add(winglet);

    // Wingtip red (port/left) & green (starboard/right) navigation strobe lights
    const navLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xef4444 : 0x22c55e }),
    );
    navLight.position.set(side * 9.48, 0.28, -2.1);
    g.add(navLight);

    // Flap track fairings under wing
    [2.6, 5.1, 7.2].forEach((fx, fIdx) => {
      const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 1.1 - fIdx * 0.16, 4, 8), darkMetalMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(side * fx, -0.45 + fx * 0.06, -1.6 - fx * 0.18);
      g.add(pod);
    });

    // Under-wing engine pylon strut
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.82, 2.3), plainWhiteMat);
    pylon.position.set(side * 3.45, -0.68, 0.82);
    pylon.rotation.x = 0.08;
    g.add(pylon);

    // Sculpted Turbofan Engine Nacelle + Metallic Intake Lip + Spinning Fan Spinner
    const engGeo = new THREE.CylinderGeometry(0.66, 0.56, 2.65, 18);
    engGeo.rotateX(Math.PI / 2);
    const engine = new THREE.Mesh(engGeo, plainWhiteMat);
    engine.position.set(side * 3.45, -1.16, 1.18);
    engine.castShadow = true;
    g.add(engine);

    const engStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.67, 0.65, 0.36, 18), navyMat);
    engStripe.rotation.x = Math.PI / 2;
    engStripe.position.set(side * 3.45, -1.16, 1.75);
    g.add(engStripe);

    const intake = new THREE.Mesh(new THREE.TorusGeometry(0.61, 0.085, 10, 20), chromeMat);
    intake.position.set(side * 3.45, -1.16, 2.5);
    g.add(intake);

    const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.25, 16), darkMetalMat);
    duct.rotation.x = Math.PI / 2;
    duct.position.set(side * 3.45, -1.16, 2.34);
    g.add(duct);

    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 10), chromeMat);
    spinner.rotation.x = Math.PI / 2;
    spinner.position.set(side * 3.45, -1.16, 2.48);
    g.add(spinner);

    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.34, 0.85, 14), darkMetalMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(side * 3.45, -1.16, -0.35);
    g.add(exhaust);
  });

  // 3. Swept Vertical Tail Stabilizer & Tapered Horizontal Tailplanes
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(-3.4, 0);
  finShape.lineTo(-4.8, 3.6);
  finShape.lineTo(-3.0, 3.6);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.26,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  finGeo.rotateY(Math.PI / 2);
  const tailFin = new THREE.Mesh(finGeo, stripeMat);
  tailFin.position.set(-0.13, 0.88, -4.65);
  tailFin.castShadow = true;
  g.add(tailFin);

  // Navy lower rudder accent on tail fin
  const finBand = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.65, 2.55), navyMat);
  finBand.position.set(0, 1.45, -6.25);
  finBand.rotation.x = -0.32;
  g.add(finBand);

  const hStabShape = new THREE.Shape();
  hStabShape.moveTo(0, 1.15);
  hStabShape.lineTo(0, -0.95);
  hStabShape.lineTo(3.45, -1.85);
  hStabShape.lineTo(3.55, -0.95);
  hStabShape.closePath();
  const hStabGeo = new THREE.ExtrudeGeometry(hStabShape, { depth: 0.14, bevelEnabled: false });
  hStabGeo.rotateX(Math.PI / 2);
  [-1, 1].forEach((side) => {
    const hs = new THREE.Mesh(hStabGeo, plainWhiteMat);
    hs.scale.x = side;
    hs.position.set(side * 0.42, 0.26, -6.55);
    hs.rotation.z = side * 0.08;
    hs.castShadow = true;
    g.add(hs);
  });

  // Bright nose landing light
  const landingBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef9c3 }),
  );
  landingBulb.position.set(0, -0.92, 6.2);
  g.add(landingBulb);

  // Fire & Smoke bursts on burning wing/engine/fuselage
  const fireFlames: THREE.Mesh[] = [];
  const smokePuffs: THREE.Mesh[] = [];
  const flamePositions: [number, number, number][] = [
    [3.45, -1.05, -0.65],
    [-3.45, -0.95, -0.45],
    [0.2, 0.95, -1.8],
    [0, 0.65, -5.2],
  ];
  flamePositions.forEach(([fx, fy, fz], idx) => {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(idx < 2 ? 0.85 : 0.98, 8, 8), idx % 2 === 0 ? flameMat : coreFlameMat);
    fl.position.set(fx, fy, fz);
    g.add(fl);
    fireFlames.push(fl);

    const sm = new THREE.Mesh(new THREE.SphereGeometry(1.25 + idx * 0.15, 8, 8), smokeMat);
    sm.position.set(fx * 0.9, fy + 1.3 + idx * 0.3, fz - 1.4);
    g.add(sm);
    smokePuffs.push(sm);
  });

  const engineGlow = new THREE.PointLight(0xff6b2c, 16, 30, 1.8);
  engineGlow.position.set(0, 1.2, 0);
  g.add(engineGlow);

  // Contact shadow disc under wreck
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.25;
  g.add(shadow);

  return { group: g, fireFlames, smokePuffs, engineGlow };
}

export interface CrashExplosionRig {
  dangerRing: THREE.Mesh;
  explosionGroup: THREE.Group;
  fireball: THREE.Mesh;
  shockwave: THREE.Mesh;
  flashLight: THREE.PointLight;
  shards: { mesh: THREE.Mesh; vel: THREE.Vector3 }[];
}

export function createCrashExplosionGroup(blastRadius: number): CrashExplosionRig {
  const ringGeo = new THREE.RingGeometry(blastRadius - 1.15, blastRadius, 64);
  ringGeo.rotateX(-Math.PI / 2);
  const dangerRing = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  dangerRing.visible = false;

  const explosionGroup = new THREE.Group();
  explosionGroup.visible = false;

  const fireball = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 18, 16),
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.94,
    }),
  );
  explosionGroup.add(fireball);

  const innerCore = new THREE.Mesh(
    new THREE.SphereGeometry(1.45, 14, 12),
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.96,
    }),
  );
  explosionGroup.add(innerCore);

  const swGeo = new THREE.RingGeometry(1.2, 2.5, 40);
  swGeo.rotateX(-Math.PI / 2);
  const shockwave = new THREE.Mesh(
    swGeo,
    new THREE.MeshBasicMaterial({
      color: 0xfdba74,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  shockwave.position.y = 0.4;
  explosionGroup.add(shockwave);

  const flashLight = new THREE.PointLight(0xff7722, 48, 72, 1.5);
  flashLight.position.y = 3.5;
  explosionGroup.add(flashLight);

  const shardGeo = new THREE.BoxGeometry(0.65, 0.25, 0.85);
  const shardMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.5 });
  const shards: { mesh: THREE.Mesh; vel: THREE.Vector3 }[] = [];
  for (let i = 0; i < 16; i++) {
    const sh = new THREE.Mesh(shardGeo, shardMat);
    const ang = (i / 16) * Math.PI * 2 + (i % 3) * 0.2;
    const spd = 12 + (i % 5) * 4.2;
    sh.position.set(0, 1.0, 0);
    explosionGroup.add(sh);
    shards.push({
      mesh: sh,
      vel: new THREE.Vector3(Math.cos(ang) * spd, 8 + (i % 4) * 3.8, Math.sin(ang) * spd),
    });
  }

  return { dangerRing, explosionGroup, fireball, shockwave, flashLight, shards };
}

// --- Edible Animal Meat Drop (മൃഗത്തിന്റെ ഇറച്ചി) ---
export function createMeatPickupMesh(): THREE.Group {
  const g = new THREE.Group();
  const meatMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0x450a0a,
    emissiveIntensity: 0.25,
    roughness: 0.42,
    metalness: 0.05,
  });
  const fatMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.4 });

  const haunch = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.42, 8, 12), meatMat);
  haunch.rotation.z = Math.PI / 2 - 0.15;
  haunch.position.set(-0.06, 0.34, 0);
  haunch.castShadow = true;

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.09, 10), fatMat);
  cap.rotation.z = Math.PI / 2;
  cap.position.set(0.22, 0.36, 0);

  const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.46, 8), boneMat);
  bone.rotation.z = Math.PI / 2;
  bone.position.set(0.42, 0.36, 0);

  const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), boneMat);
  knuckle.position.set(0.64, 0.36, 0);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.56, 0.72, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;

  g.add(haunch, cap, bone, knuckle, ring);
  return g;
}

// --- Small Cozy Thatched Grass Hut (കുഞ്ഞു പുല്ല് വീട്) ---
export interface GrassHut {
  id: string;
  x: number;
  z: number;
  baseY: number;
  radius: number;
  doorZ: number;
  group: THREE.Group;
}

export function createGrassHut(
  textures: ProceduralTexturePack,
  id: string,
  x: number,
  baseY: number,
  z: number,
): GrassHut {
  const g = new THREE.Group();
  g.position.set(x, baseY, z);

  const radius = 2.65;
  const wallH = 2.05;

  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x8f773d, roughness: 0.78 });
  const mudWallMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlankMap,
    normalMap: textures.woodPlankNormal,
    roughnessMap: textures.woodPlankRoughness,
    color: 0x9c7b49,
    roughness: 0.92,
  });
  const thatchOuterMat = new THREE.MeshStandardMaterial({
    color: 0xb68d3a,
    normalMap: textures.groundNormal,
    roughness: 0.96,
    metalness: 0.01,
  });
  const thatchDarkMat = new THREE.MeshStandardMaterial({
    color: 0x7c5a20,
    roughness: 0.98,
    metalness: 0.01,
  });
  const matMat = new THREE.MeshStandardMaterial({ color: 0x5c7a38, roughness: 0.9 });

  // Circular packed-earth floor
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(radius + 0.15, radius + 0.25, 0.18, 20),
    mudWallMat,
  );
  floor.position.y = 0.09;
  floor.receiveShadow = true;
  g.add(floor);

  // Curved reed/mud walls leaving front +Z doorway open
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(radius - 0.1, radius - 0.05, wallH, 22, 1, true, 0.55, Math.PI * 2 - 1.1),
    mudWallMat,
  );
  wall.position.y = wallH / 2 + 0.12;
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);

  // 8 Bamboo support posts around hut perimeter
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.22;
    const px = Math.sin(ang) * (radius - 0.08);
    const pz = Math.cos(ang) * (radius - 0.08);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, wallH + 0.3, 10), bambooMat);
    post.position.set(px, (wallH + 0.3) / 2, pz);
    post.castShadow = true;
    g.add(post);
  }

  // Multi-tiered golden dried-grass conical thatch roof
  const roofLower = new THREE.Mesh(new THREE.ConeGeometry(radius + 1.05, 1.55, 22), thatchDarkMat);
  roofLower.position.y = wallH + 0.65;
  roofLower.castShadow = true;
  roofLower.receiveShadow = true;

  const roofMid = new THREE.Mesh(new THREE.ConeGeometry(radius + 0.5, 1.65, 22), thatchOuterMat);
  roofMid.position.y = wallH + 1.32;
  roofMid.castShadow = true;

  const roofTop = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.1, 16), thatchOuterMat);
  roofTop.position.y = wallH + 2.15;

  const topTuft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 0.55, 12), thatchDarkMat);
  topTuft.position.y = wallH + 2.7;
  g.add(roofLower, roofMid, roofTop, topTuft);

  // Cozy interior reed sleeping mat + glowing clay lantern
  const reedMat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 1.85), matMat);
  reedMat.position.set(-0.75, 0.21, -0.35);
  reedMat.rotation.y = 0.2;
  g.add(reedMat);

  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 12, 12),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.3,
    }),
  );
  lamp.position.set(0.85, 0.32, -0.55);
  const lampLight = new THREE.PointLight(0xffa94d, 4.5, 11, 2);
  lampLight.position.set(0.85, 0.7, -0.55);
  g.add(lamp, lampLight);

  const sign = createNameSprite('പുല്ല് വീട്', '#fde68a');
  sign.position.set(0, wallH + 3.45, 0);
  sign.scale.set(3.2, 0.8, 1);
  g.add(sign);

  return { id, x, z, baseY, radius, doorZ: z + radius, group: g };
}

// --- 20 Armed Tribal Warriors (10 ആൺ + 10 പെൺ) with Bow & Arrow ---
export interface TribalWarriorRig {
  id: string;
  gender: 'male' | 'female';
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  bowGroup: THREE.Group;
  x: number;
  y: number;
  z: number;
  rotY: number;
  homeX: number;
  homeZ: number;
  dir: number;
  phase: number;
  hp: number;
  alive: boolean;
  respawnTimer: number;
  shootCooldown: number;
  alert: boolean;
}

function createTribalWarrior(
  id: string,
  gender: 'male' | 'female',
  shadowTex: THREE.CanvasTexture,
  idx: number,
): TribalWarriorRig {
  const group = new THREE.Group();
  addContactShadow(group, shadowTex, 0.7);

  const isMale = gender === 'male';
  const skinMat = new THREE.MeshStandardMaterial({
    color: idx % 2 === 0 ? 0x7c4a2d : 0x8b5333,
    roughness: 0.62,
    metalness: 0.02,
  });
  const wrapColors = [0x991b1b, 0x9a3412, 0x854d0e, 0x365314, 0x7f1d1d];
  const clothMat = new THREE.MeshStandardMaterial({
    color: wrapColors[idx % wrapColors.length],
    roughness: 0.88,
  });
  const paintMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x0f0f12, roughness: 0.75 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3416, roughness: 0.7 });
  const featherMat = new THREE.MeshStandardMaterial({ color: isMale ? 0xef4444 : 0xfacc15, roughness: 0.6 });

  // Real-life adult human proportions for tribal warriors (~1.75m male, ~1.64m female)
  const hScale = isMale ? 1.0 : 0.94;
  const makeLeg = (sx: number) => {
    const p = new THREE.Group();
    p.position.set(sx, 0.89, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(isMale ? 0.068 : 0.064, 0.3, 6, 10), skinMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.3, 6, 10), skinMat);
    shin.position.y = -0.56;
    shin.castShadow = true;
    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.12, 4, 6), skinMat);
    foot.rotation.x = Math.PI / 2;
    foot.position.set(0, -0.84, 0.05);
    p.add(thigh, shin, foot);
    return p;
  };
  const leftLeg = makeLeg(-0.102);
  const rightLeg = makeLeg(0.102);
  group.add(leftLeg, rightLeg);

  // Pelvis / traditional woven wrap skirt
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(isMale ? 0.162 : 0.152, isMale ? 0.175 : 0.22, isMale ? 0.3 : 0.46, 14),
    clothMat,
  );
  skirt.scale.set(1.12, 1, 0.8);
  skirt.position.y = isMale ? 0.84 : 0.77;
  skirt.castShadow = true;
  group.add(skirt);

  // Sculpted athletic torso
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(isMale ? 0.188 : 0.155, isMale ? 0.152 : 0.135, 0.48, 14),
    skinMat,
  );
  torso.scale.set(1.14, 1, 0.72);
  torso.position.y = 1.19;
  torso.castShadow = true;
  group.add(torso);

  if (isMale) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.036, 0.24), paintMat);
    stripe.position.set(0, 1.28, 0.015);
    group.add(stripe);
  } else {
    const topCloth = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.152, 0.2, 14), clothMat);
    topCloth.scale.set(1.14, 1, 0.76);
    topCloth.position.y = 1.28;
    const necklace = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.013, 6, 14), paintMat);
    necklace.rotation.x = Math.PI / 2 - 0.3;
    necklace.position.set(0, 1.4, 0.025);
    group.add(topCloth, necklace);
  }

  // Arms
  const makeArm = (sx: number) => {
    const p = new THREE.Group();
    p.position.set(sx, 1.38, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.2, 5, 8), skinMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.2, 5, 8), skinMat);
    fore.position.set(0, -0.37, 0.02);
    p.add(upper, fore);
    return p;
  };
  const leftArm = makeArm(isMale ? -0.228 : -0.195);
  const rightArm = makeArm(isMale ? 0.228 : 0.195);
  group.add(leftArm, rightArm);

  // Curved wooden Bow (വില്ല്) + string + nocked arrow in left hand
  const bowGroup = new THREE.Group();
  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.56, -0.12),
    new THREE.Vector3(0, 0.2, 0.14),
    new THREE.Vector3(0, -0.2, 0.14),
    new THREE.Vector3(0, -0.56, -0.12),
  ]);
  const bowWood = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 12, 0.022, 6, false), woodMat);
  const bowString = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 1.12, 4),
    new THREE.MeshBasicMaterial({ color: 0xe7e5e4 }),
  );
  bowString.position.set(0, 0, -0.12);
  const nockedShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.68, 5), woodMat);
  nockedShaft.rotation.x = Math.PI / 2;
  nockedShaft.position.set(0, 0.02, 0.18);
  const nockedTip = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.085, 4), paintMat);
  nockedTip.rotation.x = Math.PI / 2;
  nockedTip.position.set(0, 0.02, 0.54);
  bowGroup.add(bowWood, bowString, nockedShaft, nockedTip);
  bowGroup.position.set(0, -0.48, 0.08);
  leftArm.add(bowGroup);
  leftArm.rotation.x = -1.25;

  // Back Quiver with arrows
  const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.04, 0.42, 8), clothMat);
  quiver.position.set(-0.075, 1.24, -0.18);
  quiver.rotation.z = -0.3;
  group.add(quiver);

  // Realistic human-proportioned head, jaw, nose, ears, war paint, eyes & feathered headband
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.064, 0.12, 10), skinMat);
  neck.position.y = 1.49;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.108, 16, 14), skinMat);
  head.scale.set(0.86, 1.12, 0.96);
  head.position.y = 1.635;
  head.castShadow = true;
  const tJaw = new THREE.Mesh(new THREE.SphereGeometry(0.074, 10, 8), skinMat);
  tJaw.scale.set(0.82, 0.72, 0.86);
  tJaw.position.set(0, 1.552, 0.032);
  const tNose = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.03, 4, 6), skinMat);
  tNose.position.set(0, 1.628, 0.102);
  tNose.rotation.x = -0.2;
  const tEyeMat = new THREE.MeshBasicMaterial({ color: 0x0f0e0d });
  [-0.034, 0.034].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), tEyeMat);
    eye.position.set(ex, 1.646, 0.09);
    const cheekPaint = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.01, 0.01), paintMat);
    cheekPaint.position.set(ex * 1.15, 1.616, 0.09);
    group.add(eye, cheekPaint);
  });
  [-0.095, 0.095].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), skinMat);
    ear.scale.set(0.42, 1.0, 0.7);
    ear.position.set(ex, 1.63, 0);
    group.add(ear);
  });
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.114, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hairCap.scale.set(0.92, 1.12, 1.0);
  hairCap.position.set(0, 1.656, -0.012);
  const headband = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.106, 0.032, 14), clothMat);
  headband.position.y = 1.695;
  const feather = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.22, 5), featherMat);
  feather.position.set(0.072, 1.815, -0.032);
  feather.rotation.z = -0.35;
  group.add(neck, head, tJaw, tNose, hairCap, headband, feather);

  if (!isMale) {
    const braid = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.28, 4, 8), hairMat);
    braid.position.set(0, 1.48, -0.12);
    braid.rotation.x = 0.22;
    group.add(braid);
  }
  group.scale.setScalar(hScale);

  return {
    id,
    gender,
    group,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    bowGroup,
    x: 0,
    y: 0,
    z: 0,
    rotY: 0,
    homeX: 0,
    homeZ: 0,
    dir: Math.random() * Math.PI * 2,
    phase: Math.random() * Math.PI * 2,
    hp: 2,
    alive: true,
    respawnTimer: 0,
    shootCooldown: 1.5 + Math.random() * 2.0,
    alert: false,
  };
}

export function spawnTribalWarriors(
  centerX: number,
  centerZ: number,
  shadowTex: THREE.CanvasTexture,
  groundHeightAt: (x: number, z: number) => number,
): TribalWarriorRig[] {
  const list: TribalWarriorRig[] = [];
  for (let i = 0; i < 20; i++) {
    const gender: 'male' | 'female' = i < 10 ? 'male' : 'female';
    const w = createTribalWarrior(`tribal_${i}`, gender, shadowTex, i);
    const ring = i < 8 ? 8 + (i % 3) * 2.5 : 15 + (i % 4) * 3.2;
    const ang = (i / 20) * Math.PI * 2 + (i % 2) * 0.25;
    w.homeX = centerX + Math.cos(ang) * ring;
    w.homeZ = centerZ + Math.sin(ang) * ring;
    w.x = w.homeX;
    w.z = w.homeZ;
    w.y = groundHeightAt(w.x, w.z);
    w.group.position.set(w.x, w.y, w.z);
    list.push(w);
  }
  return list;
}

// --- Tribal Bamboo Prison Cage (ആദിവാസി കൂട്) ---
export interface TribalCageRig {
  group: THREE.Group;
  doorPivot: THREE.Group;
  x: number;
  baseY: number;
  z: number;
}

export function createTribalCage(
  textures: ProceduralTexturePack,
  x: number,
  baseY: number,
  z: number,
): TribalCageRig {
  const group = new THREE.Group();
  group.position.set(x, baseY, z);

  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x7c622b, roughness: 0.78 });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlankMap,
    color: 0x4b2e16,
    roughness: 0.88,
  });
  const half = 1.9;
  const height = 2.85;

  // Base wooden platform frame
  const base = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 0.3, 0.14, half * 2 + 0.3), darkWoodMat);
  base.position.y = 0.07;
  base.receiveShadow = true;
  group.add(base);

  // 4 Heavy corner posts + top rim beams
  const corners: [number, number][] = [
    [-half, -half],
    [half, -half],
    [-half, half],
    [half, half],
  ];
  corners.forEach(([cx, cz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, height + 0.3, 8), darkWoodMat);
    post.position.set(cx, (height + 0.3) / 2, cz);
    post.castShadow = true;
    group.add(post);
  });

  // Top lattice roof bars
  for (let i = -3; i <= 3; i++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, half * 2 + 0.2, 6), bambooMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, height, i * 0.54);
    bar.castShadow = true;
    group.add(bar);
  }

  // Back, Left & Right vertical bamboo bars
  for (let i = -3; i <= 3; i++) {
    const bBack = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, height, 6), bambooMat);
    bBack.position.set(i * 0.52, height / 2, -half);
    const bLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, height, 6), bambooMat);
    bLeft.position.set(-half, height / 2, i * 0.52);
    const bRight = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, height, 6), bambooMat);
    bRight.position.set(half, height / 2, i * 0.52);
    group.add(bBack, bLeft, bRight);
  }

  // Swinging front bamboo gate (hinged at -half, +half)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-half, 0, half);
  for (let i = 1; i <= 6; i++) {
    const gx = (i / 7) * (half * 2);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, height, 6), bambooMat);
    bar.position.set(gx, height / 2, 0);
    bar.castShadow = true;
    doorPivot.add(bar);
  }
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.12, 0.1), darkWoodMat);
  crossbar.position.set(half, height * 0.5, 0);
  doorPivot.add(crossbar);
  group.add(doorPivot);

  const sign = createNameSprite('ആദിവാസി കൂട്', '#fb7185');
  sign.position.set(0, height + 0.9, 0);
  sign.scale.set(3.8, 0.92, 1);
  group.add(sign);

  return { group, doorPivot, x, baseY, z };
}

// --- Flying 3D Tribal Arrow Projectile ---
export function createArrowMesh(): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.95, 5),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 }),
  );
  shaft.rotation.x = Math.PI / 2;
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.05, 0.16, 4),
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.3, metalness: 0.7 }),
  );
  tip.rotation.x = Math.PI / 2;
  tip.position.z = 0.52;
  const fletch = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.015, 0.18),
    new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  );
  fletch.position.z = -0.38;
  g.add(shaft, tip, fletch);
  return g;
}


