import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createProceduralTextures, type ProceduralTexturePack } from './textures.ts';
import { JungleAudioEngine } from './audio.ts';
import {
  applyHumanWalkPose,
  createArrowMesh,
  createCampfireGroup,
  createCanoeGroup,
  createCrashExplosionGroup,
  createCrashPlaneGroup,
  createGiantMan,
  createHumanRig,
  createMeatPickupMesh,
  createNameSprite,
  createRifleGroup,
  createTribalCage,
  resetHumanPose,
  setHumanGhostAppearance,
  spawnJungleWildlife,
  spawnTribalWarriors,
  type AnimalRig,
  type CrashExplosionRig,
  type CrashPlaneRig,
  type ErumaadamTreehouse,
  type GiantManRig,
  type GrassHut,
  type HumanRig,
  type TribalCageRig,
  type TribalWarriorRig,
} from './models.ts';
import {
  BRIDGE_Z,
  buildJungleWorld,
  CAMPFIRE_POS,
  CRASH_BLAST_RADIUS,
  CRASH_SITE,
  creekInfoAt,
  groundHeightAt,
  RIVER_HALF_WIDTH,
  riverCenterXAt,
  TRIBAL_ZONE,
  WATER_LEVEL,
  WATERFALL_Z,
  type ClimbableTree,
  type EdibleFruitNode,
  type WorldRefs,
} from './worldBuilder.ts';
import {
  buildCityWorld,
  CHAYAKADA_POS,
  CITY_END_Z,
  CITY_START_Z,
  EXIT_GATE_POS,
  EXIT_SIGN_NEAR_CAMP,
  getBungalowRoomName,
  THUNIKADA_POS,
  updateCityTrafficAndPedestrians,
  type CityRefs,
  type CitySeatSpot,
} from './cityBuilder.ts';
import { VoiceChatManager } from './voiceChat.ts';
import {
  buildKeralaHospital,
  buildRescueLog,
  buildSeaAndTsunami,
  createDoctorCoatOverlay,
  HOSPITAL_BOUNDS,
  HOSPITAL_POS,
  MUD_START_SEC,
  SEA_START_Z,
  TSUNAMI_START_SEC,
  type HospitalRefs,
  type RescueLogRig,
  type TsunamiWorldAssets,
} from './tsunamiSystem.ts';
import {
  buildPoliceForce,
  updatePoliceResponse,
  type PoliceForceRefs,
} from './policeSystem.ts';
import type {
  AtmosphereMode,
  BoatState,
  CameraViewMode,
  ChatSignalMessage,
  ClientToServerMessage,
  FriendStatus,
  GiantManPhase,
  GraphicsQuality,
  HudSnapshot,
  PlaneCrashPhase,
  PlayerPosture,
  PredatorAlert,
  RemotePlayerState,
  ServerToClientMessage,
  TsunamiPhase,
} from './types.ts';

// Pre-allocated math helpers (zero GC inside animation loop)
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _lookAtTarget = new THREE.Vector3();
const _bulletDir = new THREE.Vector3();
const _bulletOrigin = new THREE.Vector3();
const _aimTarget = new THREE.Vector3();
const _leafDummy = new THREE.Object3D();

const MotionBlurShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVelocity: { value: new THREE.Vector2(0, 0) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uVelocity;
    varying vec2 vUv;
    void main() {
      float speed = length(uVelocity);
      if (speed < 0.0008) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }
      float centerMask = smoothstep(0.05, 0.42, length(vUv - 0.5));
      vec2 vel = uVelocity * centerMask;
      vec4 acc = texture2D(tDiffuse, vUv);
      for (int i = 1; i <= 6; i++) {
        float t = float(i) / 6.0 - 0.5;
        vec2 sampleUv = clamp(vUv + vel * t, vec2(0.001), vec2(0.999));
        acc += texture2D(tDiffuse, sampleUv);
      }
      gl_FragColor = acc / 7.0;
    }
  `,
};

interface TrappedFriendEntity {
  id: string;
  name: string;
  x: number;
  z: number;
  color: number;
  found: boolean;
  foundBy?: string;
  rig: HumanRig;
  beacon: THREE.Mesh;
  beam: THREE.Mesh;
  beaconLight: THREE.PointLight;
}

interface RemotePlayerEntity {
  state: RemotePlayerState;
  rig: HumanRig;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetRotY: number;
  walkPhase: number;
}

interface CanoeEntity {
  state: BoatState;
  mesh: THREE.Group;
  targetX: number;
  targetZ: number;
  targetRotY: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onToast: (message: string) => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class JungleEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private isMobileDevice = false;
  private police!: PoliceForceRefs;
  private prevNearChayakada = false;
  private chayaGreetCooldown = 0;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private motionBlurPass: ShaderPass | null = null;
  private textures: ProceduralTexturePack;
  private world: WorldRefs;
  private city: CityRefs;
  private audio: JungleAudioEngine;
  private clock: THREE.Clock;
  private prevCamYaw = 0;
  private prevCamPitch = 0;
  private prevCamPos = new THREE.Vector3();
  private smoothedBlurVel = new THREE.Vector2();

  // Lighting & Graphics Quality
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private playerTorchLight: THREE.SpotLight;
  private playerTorchTarget = new THREE.Object3D();
  private atmosphere: AtmosphereMode = 'misty';
  private graphicsQuality: GraphicsQuality = 'medium';
  private lightLevel = 0.78;
  private torchOn = false;
  private baseHemiIntensity = 0.6;
  private baseSunIntensity = 0.96;
  private baseRimIntensity = 0.32;
  private baseExposure = 0.9;
  private smoothedDt = 0.016;
  private cityTrafficInitialized = false;

  // Blood splatter & ground decals on animal bite
  private bloodIntensity = 0;
  private bloodDropGeo: THREE.SphereGeometry;
  private bloodDropMat: THREE.MeshPhysicalMaterial;
  private bloodDecalGeo: THREE.PlaneGeometry;
  private bloodParticles: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[] = [];
  private bloodDecals: { mesh: THREE.Mesh; life: number }[] = [];

  // Campfire
  private campfire: ReturnType<typeof createCampfireGroup>;
  private tribalFire!: ReturnType<typeof createCampfireGroup>;

  // Actors
  private playerRig: HumanRig;
  private playerX = 20;
  private playerY = 0;
  private playerZ = 22;
  private playerRotY = Math.PI;
  private playerVelY = 0;
  private isGrounded = true;
  private walkPhase = 0;
  private health = 100;
  private stamina = 100;
  private knockedOut = false;
  private damageFlashCooldown = 0;

  private animals: AnimalRig[] = [];
  private friends: Map<string, TrappedFriendEntity> = new Map();
  private canoes: Map<string, CanoeEntity> = new Map();
  private remotePlayers: Map<string, RemotePlayerEntity> = new Map();

  // Boat riding, swimming, creek wading, tree climbing, fruit eating & postures
  private activeBoatId: string | null = null;
  private nearBoatId: string | null = null;
  private isSwimming = false;
  private inCreek = false;
  private swimRipple: THREE.Mesh;
  private isClimbing = false;
  private climbingTree: ClimbableTree | null = null;
  private climbAngle = 0;
  private climbPhase = 0;
  private nearTree: ClimbableTree | null = null;
  private perchedTree: ClimbableTree | null = null;
  private activeLadder: ErumaadamTreehouse | null = null;
  private nearLadder: ErumaadamTreehouse | null = null;
  private currentTreehouse: ErumaadamTreehouse | null = null;
  private nearChair: ErumaadamTreehouse | null = null;
  private nearBed: ErumaadamTreehouse | null = null;
  private nearCitySeat: CitySeatSpot | null = null;
  private sittingOnChair = false;
  private lyingOnBed = false;
  private nearFruit: EdibleFruitNode | null = null;
  private currentGrassHut: GrassHut | null = null;
  private inCity = false;
  private inBungalow = false;
  private bungalowRoom: string | null = null;
  private nearBungalowTv = false;
  private tvOn = true;
  private nearChayakada = false;
  private nearThunikada = false;
  private nearExitSign = false;
  private outfitColorIdx = 0;
  private meatDrops: {
    id: string;
    label: string;
    x: number;
    y: number;
    z: number;
    mesh: THREE.Group;
    animal: AnimalRig;
  }[] = [];
  private nearMeat: {
    id: string;
    label: string;
    x: number;
    y: number;
    z: number;
    mesh: THREE.Group;
    animal: AnimalRig;
  } | null = null;
  private tribalWarriors: TribalWarriorRig[] = [];
  private tribalCage!: TribalCageRig;
  private arrows: { mesh: THREE.Group; vel: THREE.Vector3; life: number }[] = [];
  private tribalAlert: { distance: number; count: number; isHidingSafe: boolean } | null = null;
  private tribalAlertCooldown = 0;
  private isCaptured = false;
  private cageProgress = 0;
  private nearCapturedFriendId: string | null = null;
  private tribalDanceAngle = 0;
  private tribalsDancing = false;
  private tribalRaidPhase: 'idle' | 'marching' | 'hunting' | 'retreating' = 'idle';
  private tribalRaidTimer = 26;
  private tribalRaidProgress = 0;
  private hornCooldown = 0;
  private activeRaiderPositions: { x: number; z: number }[] = [];

  // Tsunami (5m), Floating Rescue Log, Children, Trapped Residents, Mud (10m) & Kerala Hospital Doctor Rescue
  private tsunami!: TsunamiWorldAssets;
  private rescueLog!: RescueLogRig;
  private hospital!: HospitalRefs;
  private doctorCoatOverlay!: THREE.Group;
  private playElapsedSec = 0;
  private tsunamiPhase: TsunamiPhase = 'countdown';
  private floodLevel = -1.2;
  private mudOpacity = 0;
  private waterDepthAtPlayer = 0;
  private onRescueLog = false;
  private nearRescueLog = false;
  private nearChildId: string | null = null;
  private nearTrappedResidentId: string | null = null;
  private inHospital = false;
  private isDoctor = false;
  private nearDoctorStation = false;
  private nearPatientId: string | null = null;
  private heroReachTimer = 0;
  private lastAmbientCryAt = 0;
  private tsunamiWarningSounded = false;
  private floodRoarSounded = false;
  private mudNoticeSounded = false;
  private activeSpeech: {
    speaker: string;
    text: string;
    role: 'child' | 'resident' | 'doctor' | 'citizen' | 'system';
    until: number;
  } | null = null;
  private mudParticles: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[] = [];
  private rescueChildren: {
    id: string;
    name: string;
    x: number;
    y: number;
    z: number;
    homeX: number;
    homeZ: number;
    rig: HumanRig;
    rescued: boolean;
    seatIdx: number;
    healed: boolean;
    bedIdx: number;
    cryLine: string;
  }[] = [];
  private trappedResidents: {
    id: string;
    name: string;
    x: number;
    y: number;
    z: number;
    homeX: number;
    homeY: number;
    homeZ: number;
    rig: HumanRig;
    rescued: boolean;
    seatIdx: number;
    healed: boolean;
    bedIdx: number;
    cryLine: string;
  }[] = [];
  private activeVehicleIdx: number | null = null;
  private vehicleSpeed = 0;
  private nearVehicle: { index: number; kind: 'bus' | 'car' | 'auto' | 'bike'; label: string } | null = null;
  private coyoteTimer = 0;
  private runJumpBoost = 0;
  private posture: PlayerPosture = 'stand';
  private isScoped = false;
  private isGhost = false;

  // Opening Airplane Crash & Scattered Survivors Sequence
  private crashPlane: CrashPlaneRig;
  private crashExplosion: CrashExplosionRig;
  private crashPhase: PlaneCrashPhase = 'idle';
  private crashTimer = 0;
  private explosionAnimTimer = 0;
  private cameraShake = 0;
  private scatteredPassengers: {
    rig: HumanRig;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    rotY: number;
    spinX: number;
    spinZ: number;
    grounded: boolean;
    runTimer: number;
  }[] = [];

  // Giant Man Stalker Boss (വലിയ മനുഷ്യൻ)
  private giantRig: GiantManRig;
  private giantPhase: GiantManPhase = 'hidden';
  private giantX = -82;
  private giantY = 0;
  private giantZ = -74;
  private giantRotY = 0;
  private giantSpawnPos = { x: -82, z: -74 };
  private giantSearchCenter = { x: 20, z: 22 };
  private giantPhaseTimer = 18;
  private giantWalkPhase = 0;
  private giantStompSign = 1;
  private giantStaggerTimer = 0;
  private giantHits = 0;

  // Unlimited-ammo Rifle & Ballistics
  private fpGunGroup: THREE.Group;
  private fpMuzzleFlash: THREE.Group;
  private muzzleLight: THREE.PointLight;
  private gunFlashTimer = 0;
  private gunCooldown = 0;
  private gunRecoil = 0;
  private gunAimTimer = 0;
  private bulletGeo: THREE.CylinderGeometry;
  private bulletMat: THREE.MeshStandardMaterial;
  private sparkGeo: THREE.SphereGeometry;
  private sparkMat: THREE.MeshStandardMaterial;
  private bullets: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number; scoped: boolean }[] = [];
  private hitSparks: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[] = [];
  private mouseDownX = 0;
  private mouseDownY = 0;
  private mouseMoved = false;

  // Game & Camera state
  private isPlaying = false;
  private victory = false;
  private startedAt = Date.now();
  private completedAt: number | null = null;
  private cameraYaw = 0;
  private cameraPitch = 0.28;
  private isDragging = false;
  private camTouchId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Input & Player Control Options
  private keys = new Set<string>();
  private joyForward = 0;
  private joyRight = 0;
  private turnInput = 0;
  private sprintHeld = false;
  private cameraView: CameraViewMode = 'third';
  private moveSpeedScale = 1.0;
  private lookSensitivity = 1.0;
  private autoWalk = false;
  private isCrouching = false;

  // Multiplayer WebSocket
  private ws: WebSocket | null = null;
  private connected = false;
  private playerId = 'local';
  private playerName = 'സർവേയർ';
  private roomCode = 'JNG-849';
  private reconnectTimer: number | null = null;
  private destroyed = false;
  private lastNetSend = 0;
  private lastHudPush = 0;
  private signals: ChatSignalMessage[] = [];
  private voiceManager: VoiceChatManager;
  private micEnabled = false;
  private voicePeers = 0;

  // Loop
  private frameId = 0;
  private elapsedTotal = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.audio = new JungleAudioEngine();
    this.clock = new THREE.Clock();

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.15,
      680,
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);

    // Zero-dependency Studio PBR reflection map (toned down to eliminate harsh plastic glare)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.36;
    pmrem.dispose();

    // Balanced warm/cool outdoor lighting rig (<= 1 shadow caster)
    this.hemiLight = new THREE.HemisphereLight(0x88b8a8, 0x1a2f1d, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffefd5, 1.45);
    this.sunLight.position.set(55, 88, 38);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.radius = 2.8;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.028;
    const d = 46;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 200;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x6fb8e8, 0.45);
    this.rimLight.position.set(-48, 36, -64);
    this.scene.add(this.rimLight);

    this.playerTorchLight = new THREE.SpotLight(0xfff1c9, 0, 44, Math.PI / 4.8, 0.52, 1.4);
    this.scene.add(this.playerTorchLight);
    this.scene.add(this.playerTorchTarget);
    this.playerTorchLight.target = this.playerTorchTarget;

    this.bloodDropGeo = new THREE.SphereGeometry(0.085, 6, 6);
    this.bloodDropMat = new THREE.MeshPhysicalMaterial({
      color: 0x991b1b,
      emissive: 0x3b0707,
      emissiveIntensity: 0.16,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
    });
    this.bloodDecalGeo = new THREE.PlaneGeometry(2.1, 2.1);
    this.bloodDecalGeo.rotateX(-Math.PI / 2);

    this.isMobileDevice =
      typeof navigator !== 'undefined' &&
      (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
        (navigator.maxTouchPoints > 1 && window.innerWidth < 1024));

    try {
      const savedQ = window.localStorage.getItem('jungle_graphics_quality');
      if (savedQ === 'low' || savedQ === 'medium' || savedQ === 'high') {
        this.graphicsQuality = savedQ;
      } else if (this.isMobileDevice) {
        // Default Android / mobile devices to smooth fast rendering (zero lag!)
        this.graphicsQuality = 'low';
      }
      const savedLight = Number(window.localStorage.getItem('jungle_light_level'));
      if (Number.isFinite(savedLight) && savedLight >= 0.35 && savedLight <= 1.5) {
        this.lightLevel = savedLight;
      }
    } catch {
      if (this.isMobileDevice) this.graphicsQuality = 'low';
    }

    const maxAniso = this.isMobileDevice ? 2 : this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    // Build outdoor open-world jungle terrain, flowing river, planar reflection, volumetric fog & flora
    this.world = buildJungleWorld(this.scene, this.textures, this.isSoftwareGl || this.isMobileDevice);

    // Build Jungle Exit Signboards + City District (Flats, Walkable Bungalow, Chayakada, Thunikada & Traffic)
    this.city = buildCityWorld(this.scene, this.textures);

    // Build Sea, Towering Tsunami Wave Wall, Rising Floodwater, Mud Overlay, Rescue Log & Kerala Hospital
    this.tsunami = buildSeaAndTsunami(this.scene, this.textures);
    this.rescueLog = buildRescueLog(this.scene, this.textures);
    this.hospital = buildKeralaHospital(this.scene, this.textures);
    this.police = buildPoliceForce(this.scene);
    this.initTsunamiSurvivors();

    // Campfire safe zone on the starting riverbank
    this.campfire = createCampfireGroup(this.textures);
    const cfY = this.world.groundHeightAt(CAMPFIRE_POS.x, CAMPFIRE_POS.z);
    this.campfire.group.position.set(CAMPFIRE_POS.x, cfY - 0.05, CAMPFIRE_POS.z);
    this.scene.add(this.campfire.group);

    // Spawn wildlife (elephant, black panther, leopard, tiger, lion, giraffe, snake, crows, birds, fish)
    this.animals = spawnJungleWildlife(this.textures);
    this.animals.forEach((a) => {
      const ay =
        a.kind === 'fish'
          ? WATER_LEVEL + a.altitude
          : a.kind === 'crow' || a.kind === 'bird'
            ? a.altitude
            : this.world.groundHeightAt(a.homeX, a.homeZ);
      a.group.position.set(a.homeX, ay, a.homeZ);
      this.scene.add(a.group);
    });

    // Giant Man Stalker Boss (initially hidden deep in woods)
    this.giantRig = createGiantMan();
    this.giantRig.group.visible = false;
    this.scene.add(this.giantRig.group);

    // 20 Armed Tribal Warriors (10 ആൺ + 10 പെൺ) & Bamboo Prison Cage
    this.tribalWarriors = spawnTribalWarriors(
      TRIBAL_ZONE.x,
      TRIBAL_ZONE.z,
      this.textures.contactShadowTex,
      this.world.groundHeightAt,
    );
    this.tribalWarriors.forEach((w) => this.scene.add(w.group));

    const cageY = this.world.groundHeightAt(TRIBAL_ZONE.x, TRIBAL_ZONE.z);
    this.tribalCage = createTribalCage(this.textures, TRIBAL_ZONE.x, cageY, TRIBAL_ZONE.z);
    this.tribalCage.doorPivot.rotation.y = -1.35;
    this.scene.add(this.tribalCage.group);

    // Roaring bonfire beside the tribal camp & bamboo cage
    this.tribalFire = createCampfireGroup(this.textures);
    const tfX = TRIBAL_ZONE.x + 5.2;
    const tfZ = TRIBAL_ZONE.z + 4.8;
    const tfY = this.world.groundHeightAt(tfX, tfZ);
    this.tribalFire.group.position.set(tfX, tfY - 0.05, tfZ);
    this.tribalFire.group.scale.setScalar(1.22);
    this.scene.add(this.tribalFire.group);

    // Local Player Rig (custom Hero likeness & outfit from reference photo)
    this.playerRig = createHumanRig(
      0x141619,
      0xf1ede3,
      false,
      this.textures.contactShadowTex,
      undefined,
      this.textures.heroFaceMap,
      'hero',
      { skinNormal: this.textures.skinNormal, fabricNormal: this.textures.fabricNormal },
    );
    // Mount 3D sculpted rifle on player's right arm
    const pRifle = createRifleGroup();
    pRifle.gunGroup.position.set(0.02, -0.46, 0.08);
    pRifle.gunGroup.rotation.x = Math.PI / 2;
    this.playerRig.rightArm.add(pRifle.gunGroup);
    this.playerRig.gunGroup = pRifle.gunGroup;
    this.playerRig.muzzleFlash = pRifle.muzzleFlash;

    this.playerY = this.surfaceHeightAt(this.playerX, this.playerZ);
    this.playerRig.group.rotation.order = 'YXZ';
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.doctorCoatOverlay = createDoctorCoatOverlay();
    this.doctorCoatOverlay.visible = false;
    this.playerRig.group.add(this.doctorCoatOverlay);
    this.scene.add(this.playerRig.group);

    // Mount 1st-person viewmodel rifle directly onto camera (visible only in 'first' view)
    const fpRifle = createRifleGroup();
    this.fpGunGroup = fpRifle.gunGroup;
    this.fpMuzzleFlash = fpRifle.muzzleFlash;
    this.fpGunGroup.position.set(0.28, -0.24, -0.56);
    this.fpGunGroup.rotation.y = Math.PI;
    this.fpGunGroup.scale.setScalar(0.86);
    this.fpGunGroup.visible = false;
    this.camera.add(this.fpGunGroup);
    this.scene.add(this.camera);

    // Brief dynamic muzzle flash light
    this.muzzleLight = new THREE.PointLight(0xffb74d, 0, 14);
    this.scene.add(this.muzzleLight);

    // Shared HDR emissive tracer bullet & impact spark geometries (triggers Emissive Bloom)
    this.bulletGeo = new THREE.CylinderGeometry(0.036, 0.036, 1.42, 8);
    this.bulletGeo.rotateX(Math.PI / 2);
    this.bulletMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 3.0,
      roughness: 0.2,
    });
    this.sparkGeo = new THREE.SphereGeometry(0.11, 8, 8);
    this.sparkMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xf97316,
      emissiveIntensity: 2.8,
      roughness: 0.25,
    });

    // Expanding water ripple ring shown when swimming in the river
    const srGeo = new THREE.RingGeometry(0.55, 1.15, 24);
    srGeo.rotateX(-Math.PI / 2);
    this.swimRipple = new THREE.Mesh(
      srGeo,
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      }),
    );
    this.swimRipple.visible = false;
    this.scene.add(this.swimRipple);

    // Crashing Airplane + Danger Blast Zone + 6 Scattered Survivors
    this.crashPlane = createCrashPlaneGroup(this.textures.contactShadowTex);
    this.crashPlane.group.visible = false;
    this.scene.add(this.crashPlane.group);

    this.crashExplosion = createCrashExplosionGroup(CRASH_BLAST_RADIUS);
    const crashGroundY = this.world.groundHeightAt(CRASH_SITE.x, CRASH_SITE.z);
    this.crashExplosion.dangerRing.position.set(CRASH_SITE.x, crashGroundY + 0.35, CRASH_SITE.z);
    this.crashExplosion.explosionGroup.position.set(CRASH_SITE.x, crashGroundY + 1.2, CRASH_SITE.z);
    this.scene.add(this.crashExplosion.dangerRing);
    this.scene.add(this.crashExplosion.explosionGroup);

    const passengerColors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0xa855f7, 0xec4899];
    for (let i = 0; i < passengerColors.length; i++) {
      const rig = createHumanRig(
        passengerColors[i],
        0x1e293b,
        false,
        this.textures.contactShadowTex,
        undefined,
        this.textures.humanFaceMap,
        'survivor',
        { skinNormal: this.textures.skinNormal, fabricNormal: this.textures.fabricNormal },
      );
      rig.group.visible = false;
      this.scene.add(rig.group);
      this.scatteredPassengers.push({
        rig,
        x: CRASH_SITE.x,
        y: crashGroundY,
        z: CRASH_SITE.z,
        vx: 0,
        vy: 0,
        vz: 0,
        rotY: 0,
        spinX: 0,
        spinZ: 0,
        grounded: false,
        runTimer: 0,
      });
    }

    // Real-Time WebRTC Voice Chat Manager
    this.voiceManager = new VoiceChatManager({
      sendSignal: (targetId, signalType, data) => {
        this.sendSocket({ type: 'voice:signal', targetId, signalType, data });
      },
      onStatusChange: (micOn, peerCount) => {
        this.micEnabled = micOn;
        this.voicePeers = peerCount;
        this.pushHudSnapshot();
      },
      onToast: (msg) => this.callbacks.onToast(msg),
    });

    // Seed default offline/initial canoes & lost friends immediately so lobby looks alive before joining
    this.syncBoats([
      { id: 'canoe_1', x: riverCenterXAt(18) - 4.0, z: 18, rotY: Math.PI, occupantId: null },
      { id: 'canoe_2', x: riverCenterXAt(-34) + 4.2, z: -34, rotY: 0, occupantId: null },
    ]);
    this.syncFriends([
      { id: 'friend_rahul', name: 'രാഹുൽ', x: -94, z: -62, color: 0xef4444, found: false },
      { id: 'friend_sana', name: 'സന', x: 108, z: -108, color: 0xec4899, found: false },
      { id: 'friend_anu', name: 'അനു', x: -84, z: 114, color: 0x8b5cf6, found: false },
    ]);

    this.applyAtmosphere('misty');
    this.bindEvents();

    if (!this.isSoftwareGl) {
      const initW = container.clientWidth || window.innerWidth;
      const initH = container.clientHeight || window.innerHeight;
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.14, 0.3, 1.28);
      this.composer.addPass(this.bloomPass);
      this.motionBlurPass = new ShaderPass(MotionBlurShader);
      this.composer.addPass(this.motionBlurPass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }

    this.prevCamYaw = this.cameraYaw;
    this.prevCamPitch = this.cameraPitch;
    this.prevCamPos.copy(this.camera.position);

    this.applyGraphicsQuality(this.graphicsQuality, true);
    this.applyLightingScale();

    this.pushHudSnapshot();
    this.tick();
  }

  private surfaceHeightAt(x: number, z: number): number {
    const baseGround = this.world.groundHeightAt(x, z);
    // City Concrete Bridges across the river at z = 248 and z = 308
    if (Math.abs(x) <= 18.4 && (Math.abs(z - 248) <= 6.8 || Math.abs(z - 308) <= 6.8)) {
      return Math.max(1.42, baseGround);
    }
    // Walkable Multi-Room Bungalow interior & veranda floor
    if (x >= 51.4 && x <= 76.4 && z >= 207.4 && z <= 228.4) {
      return Math.max(this.city.bungalowBounds.floorY, baseGround);
    }
    // Walkable Kerala Hospital ground floor ward
    if (
      x >= HOSPITAL_BOUNDS.minX - 1.2 &&
      x <= HOSPITAL_BOUNDS.maxX &&
      z >= HOSPITAL_BOUNDS.minZ &&
      z <= HOSPITAL_BOUNDS.maxZ
    ) {
      return Math.max(HOSPITAL_BOUNDS.floorY, baseGround);
    }
    // Elevated dry beach / coastal road near the sea
    if (z >= SEA_START_Z - 4) {
      return Math.max(0.75, baseGround);
    }
    // Elevated Erumaadam treehouse decks
    for (const th of this.world.treehouses) {
      if (
        Math.abs(x - th.x) <= th.halfW + 0.15 &&
        Math.abs(z - th.z) <= th.halfD + 0.15 &&
        this.playerY >= th.platformY - 1.6
      ) {
        return Math.max(th.platformY, baseGround);
      }
    }
    // Allow smooth walking over the wooden footbridge across the river
    const rx = this.world.riverCenterXAt(BRIDGE_Z);
    const bridgeHalfLen = RIVER_HALF_WIDTH + 5.2;
    if (Math.abs(z - BRIDGE_Z) < 2.2 && Math.abs(x - rx) <= bridgeHalfLen) {
      const t = (x - rx) / (bridgeHalfLen * 2);
      const bridgeY = 1.7 + Math.cos(t * Math.PI) * 1.15;
      return Math.max(bridgeY, baseGround);
    }
    return baseGround;
  }

  public applyAtmosphere(mode: AtmosphereMode) {
    this.atmosphere = mode;
    if (mode === 'misty') {
      // Moody emerald-twilight jungle
      const sky = new THREE.Color(0x28473c);
      this.scene.background = sky;
      this.scene.fog = new THREE.FogExp2(0x2c4e41, 0.0076);
      this.world.skyUniforms.topColor.value.setHex(0x102924);
      this.world.skyUniforms.horizonColor.value.setHex(0x2f5446);
      this.world.skyUniforms.bottomColor.value.setHex(0x132418);
      this.hemiLight.color.setHex(0x94ccb8);
      this.hemiLight.groundColor.setHex(0x182b1c);
      this.baseHemiIntensity = 0.6;
      this.baseSunIntensity = 0.96;
      this.baseRimIntensity = 0.32;
      this.baseExposure = 0.9;
      this.sunLight.position.set(42, 68, 36);
      this.rimLight.color.setHex(0x69b5e0);
    } else if (mode === 'dusk') {
      const sky = new THREE.Color(0x563933);
      this.scene.background = sky;
      this.scene.fog = new THREE.FogExp2(0x563933, 0.0074);
      this.world.skyUniforms.topColor.value.setHex(0x231b2e);
      this.world.skyUniforms.horizonColor.value.setHex(0x8e4e38);
      this.world.skyUniforms.bottomColor.value.setHex(0x211612);
      this.hemiLight.color.setHex(0xe09f79);
      this.hemiLight.groundColor.setHex(0x1f1714);
      this.sunLight.color.setHex(0xe89652);
      this.baseHemiIntensity = 0.56;
      this.baseSunIntensity = 1.18;
      this.baseRimIntensity = 0.3;
      this.baseExposure = 0.88;
      this.sunLight.position.set(-72, 32, -25);
      this.rimLight.color.setHex(0x6876d4);
    } else {
      // Natural balanced Kerala morning (soft, non-glaring)
      const sky = new THREE.Color(0x74b2cc);
      this.scene.background = sky;
      this.scene.fog = new THREE.FogExp2(0x6b9c89, 0.0052);
      this.world.skyUniforms.topColor.value.setHex(0x276898);
      this.world.skyUniforms.horizonColor.value.setHex(0x85b9cd);
      this.world.skyUniforms.bottomColor.value.setHex(0x2b4d2f);
      this.hemiLight.color.setHex(0xbad6e2);
      this.hemiLight.groundColor.setHex(0x233b1d);
      this.sunLight.color.setHex(0xf2e6c8);
      this.baseHemiIntensity = 0.64;
      this.baseSunIntensity = 1.24;
      this.baseRimIntensity = 0.28;
      this.baseExposure = 0.86;
      this.sunLight.position.set(60, 92, 42);
      this.rimLight.color.setHex(0x7bb9d6);
    }
    this.applyLightingScale();
    const rbMat = this.world.rainbowArc.material as THREE.MeshBasicMaterial;
    rbMat.opacity = mode === 'morning' ? 0.16 : mode === 'dusk' ? 0.09 : 0.06;
    this.world.sunbeams.visible = this.graphicsQuality !== 'low';
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.world.volumetricUniforms.uFogColor.value.copy(this.scene.fog.color);
    }
    this.world.volumetricUniforms.uSunDir.value.copy(this.sunLight.position).normalize();
    this.pushHudSnapshot();
  }

  private applyLightingScale() {
    this.hemiLight.intensity = this.baseHemiIntensity * this.lightLevel;
    this.sunLight.intensity = this.baseSunIntensity * this.lightLevel;
    this.rimLight.intensity = this.baseRimIntensity * this.lightLevel;
    this.renderer.toneMappingExposure = this.baseExposure * (0.62 + this.lightLevel * 0.38);
  }

  public setLightLevel(level: number) {
    this.lightLevel = THREE.MathUtils.clamp(level, 0.35, 1.5);
    this.applyLightingScale();
    try {
      window.localStorage.setItem('jungle_light_level', String(this.lightLevel));
    } catch {
      // ignore
    }
    this.pushHudSnapshot();
  }

  public toggleTorch() {
    this.audio.init();
    this.torchOn = !this.torchOn;
    this.playerTorchLight.intensity = this.torchOn ? 22 : 0;
    this.audio.playSignalPing();
    this.pushHudSnapshot();
  }

  public setGraphicsQuality(quality: GraphicsQuality) {
    this.applyGraphicsQuality(quality, false);
    this.pushHudSnapshot();
  }

  private applyGraphicsQuality(quality: GraphicsQuality, silent: boolean) {
    this.graphicsQuality = quality;
    try {
      window.localStorage.setItem('jungle_graphics_quality', quality);
    } catch {
      // ignore
    }

    const dpr = window.devicePixelRatio || 1;
    if (quality === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
      this.world.riverReflector.visible = false;
      this.world.sunbeams.visible = false;
      this.world.fireflies.visible = false;
      this.world.fallingLeavesMesh.count = Math.min(120, this.world.fallingLeavesData.length);
      if (this.bloomPass) this.bloomPass.enabled = false;
      if (this.motionBlurPass) this.motionBlurPass.enabled = false;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(dpr, 1.25));
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.sunLight.castShadow = !this.isSoftwareGl;
      if (this.sunLight.shadow.mapSize.width !== 1024) {
        this.sunLight.shadow.mapSize.set(1024, 1024);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      this.world.riverReflector.visible = false;
      this.world.sunbeams.visible = true;
      this.world.fireflies.visible = true;
      this.world.fallingLeavesMesh.count = Math.min(240, this.world.fallingLeavesData.length);
      if (this.bloomPass) this.bloomPass.enabled = true;
      if (this.motionBlurPass) this.motionBlurPass.enabled = false;
    } else {
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(dpr, 1.75));
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.sunLight.castShadow = !this.isSoftwareGl;
      if (this.sunLight.shadow.mapSize.width !== 2048) {
        this.sunLight.shadow.mapSize.set(2048, 2048);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      this.world.riverReflector.visible = !this.isSoftwareGl;
      this.world.sunbeams.visible = true;
      this.world.fireflies.visible = true;
      this.world.fallingLeavesMesh.count = this.world.fallingLeavesData.length;
      if (this.bloomPass) this.bloomPass.enabled = true;
      if (this.motionBlurPass) this.motionBlurPass.enabled = true;
    }

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (!silent) {
      const label = quality === 'low' ? 'ലോ (Fast)' : quality === 'medium' ? 'മീഡിയം (Smooth)' : 'ഹൈ (Ultra HD)';
      this.callbacks.onToast(`ഗ്രാഫിക്സ്: ${label}`);
    }
  }

  private triggerBloodBite(sourceName: string, damage: number, scream: boolean) {
    this.bloodIntensity = 1.0;
    this.damageFlashCooldown = 0.55;
    this.cameraShake = Math.max(this.cameraShake, 0.52);

    const dropCount = this.graphicsQuality === 'low' ? 7 : 14;
    for (let i = 0; i < dropCount; i++) {
      const drop = new THREE.Mesh(this.bloodDropGeo, this.bloodDropMat);
      drop.position.set(
        this.playerX + (Math.random() - 0.5) * 0.45,
        this.playerY + 1.05 + Math.random() * 0.55,
        this.playerZ + (Math.random() - 0.5) * 0.45,
      );
      drop.scale.setScalar(0.65 + Math.random() * 0.9);
      this.scene.add(drop);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.6 + Math.random() * 4.8;
      this.bloodParticles.push({
        mesh: drop,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.2 + Math.random() * 3.8, Math.sin(ang) * spd),
        life: 0.65 + Math.random() * 0.35,
      });
    }

    // Ground arterial blood pool decal
    if (this.bloodDecals.length >= 12) {
      const oldest = this.bloodDecals.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }
    const decalMat = new THREE.MeshBasicMaterial({
      map: this.textures.bloodDecalMap,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const decal = new THREE.Mesh(this.bloodDecalGeo, decalMat);
    const gy = this.world.groundHeightAt(this.playerX, this.playerZ);
    decal.position.set(this.playerX, gy + 0.045, this.playerZ);
    decal.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(decal);
    this.bloodDecals.push({ mesh: decal, life: 16 });

    if (scream) {
      this.audio.playAyyoAmmeScream();
      this.callbacks.onToast(`അയ്യോ അമ്മേ! ${sourceName} കടിച്ചു! (-${damage} ആരോഗ്യം)`);
    } else {
      this.callbacks.onToast(`${sourceName}! (-${damage} ആരോഗ്യം)`);
    }
  }

  public startSession(playerName: string, roomCode: string) {
    this.playerName = playerName.trim() || 'സർവേയർ';
    this.roomCode = roomCode.trim().toUpperCase() || 'JNG-849';
    this.isPlaying = true;
    this.knockedOut = false;
    this.isGhost = false;
    this.isScoped = false;
    this.posture = 'stand';
    this.isCrouching = false;
    this.activeBoatId = null;
    this.isClimbing = false;
    this.climbingTree = null;
    this.activeLadder = null;
    this.currentTreehouse = null;
    this.currentGrassHut = null;
    this.isCaptured = false;
    this.cageProgress = 0;
    this.playerRig.group.scale.y = 1.0;
    setHumanGhostAppearance(this.playerRig, false);
    this.health = 100;
    this.stamina = 100;
    this.giantPhase = 'hidden';
    this.giantPhaseTimer = 24;
    this.giantRig.group.visible = false;
    this.resetTsunamiState();

    // Position player right near the burning plane crash landing site & aim camera at the diving plane
    this.playerX = 24;
    this.playerZ = 6;
    this.playerY = this.surfaceHeightAt(this.playerX, this.playerZ);
    const dx = CRASH_SITE.x - this.playerX;
    const dz = CRASH_SITE.z - this.playerZ;
    this.playerRotY = Math.atan2(dx, dz);
    this.cameraYaw = Math.atan2(-dx, -dz);
    this.cameraPitch = 0.06;
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerRotY;

    this.audio.init();
    this.connectSocket();
    this.startPlaneCrashSequence();
    this.pushHudSnapshot();
  }

  private startPlaneCrashSequence() {
    this.crashPhase = 'falling';
    this.crashTimer = 2.4;
    this.explosionAnimTimer = 0;
    this.cameraShake = 0.25;
    this.crashPlane.group.visible = true;
    this.crashPlane.group.position.set(92, 54, -70);
    this.crashExplosion.dangerRing.visible = false;
    this.crashExplosion.explosionGroup.visible = false;
    this.scatteredPassengers.forEach((p) => {
      p.rig.group.visible = false;
      p.grounded = false;
      p.runTimer = 0;
    });
    this.audio.playPlaneDiveWarning();
    this.callbacks.onToast('സൂക്ഷിക്കൂ! ഒരു വിമാനം താഴെ വീഴുന്നു!');
  }

  public async toggleMic() {
    this.audio.init();
    const enabled = await this.voiceManager.toggleMic();
    this.micEnabled = enabled;
    if (this.connected) {
      this.sendSocket({ type: 'voice:status', micOn: enabled });
      if (enabled) {
        this.remotePlayers.forEach((rp) => {
          this.voiceManager.ensurePeer(rp.state.id, Boolean(rp.state.micOn));
        });
      }
    }
    this.pushHudSnapshot();
  }

  public setMuted(muted: boolean) {
    this.audio.init();
    this.audio.setMuted(muted);
    this.pushHudSnapshot();
  }

  public setJoystickInput(forward: number, right: number) {
    this.joyForward = forward;
    this.joyRight = right;
  }

  public setSprintHeld(held: boolean) {
    this.sprintHeld = held;
    if (held && this.posture !== 'stand') {
      this.setPosture('stand', true);
    }
  }

  public setTurnInput(dir: number) {
    this.turnInput = dir;
  }

  public setCameraView(mode: CameraViewMode) {
    this.cameraView = mode;
    this.playerRig.group.visible = mode !== 'first' && !this.isScoped;
    this.pushHudSnapshot();
  }

  public cycleCameraView() {
    const order: CameraViewMode[] = ['third', 'first', 'top'];
    const idx = order.indexOf(this.cameraView);
    const next = order[(idx + 1) % order.length];
    this.setCameraView(next);
    const labels: Record<CameraViewMode, string> = {
      third: 'പിന്നിൽ നിന്നുള്ള കാഴ്ച (3P)',
      first: 'ആദ്യ കാഴ്ച (1P)',
      top: 'മുകളിൽ നിന്നുള്ള കാഴ്ച',
    };
    this.callbacks.onToast(labels[next]);
  }

  public setMoveSpeedScale(scale: number) {
    this.moveSpeedScale = THREE.MathUtils.clamp(scale, 0.6, 1.6);
    this.pushHudSnapshot();
  }

  public setLookSensitivity(sens: number) {
    this.lookSensitivity = THREE.MathUtils.clamp(sens, 0.5, 2.0);
    this.pushHudSnapshot();
  }

  public resetCameraBehindPlayer() {
    this.cameraYaw = this.playerRotY + Math.PI;
    this.cameraPitch = this.cameraView === 'top' ? 1.08 : 0.28;
    this.callbacks.onToast('ക്യാമറ നേരെയാക്കി.');
  }

  public toggleAutoWalk() {
    this.autoWalk = !this.autoWalk;
    if (this.autoWalk && this.posture !== 'stand') {
      this.setPosture('stand', true);
    }
    this.callbacks.onToast(this.autoWalk ? 'ഓട്ടോ നടത്തം ഓൺ ചെയ്തു.' : 'ഓട്ടോ നടത്തം നിർത്തി.');
    this.pushHudSnapshot();
  }

  public setPosture(target: PlayerPosture, silent = false) {
    if (target !== 'stand' && (this.activeBoatId || this.isClimbing || this.activeLadder || this.isSwimming || this.isGhost)) {
      return;
    }
    this.posture = target;
    this.isCrouching = target === 'crouch';
    if (target !== 'sit') this.sittingOnChair = false;
    if (target !== 'lie') this.lyingOnBed = false;
    if (target === 'sit' || target === 'lie' || target === 'crouch') {
      this.autoWalk = false;
    }
    this.playerRig.group.scale.y = target === 'crouch' ? 0.72 : 1.0;

    if (!silent) {
      const msgMap: Record<PlayerPosture, string> = {
        stand: 'നിവർന്നു നിന്നു.',
        crouch: 'പതുങ്ങി നടക്കുന്നു (മൃഗങ്ങൾ എളുപ്പം കാണില്ല).',
        sit: 'ഇരുന്നു (ഊർജ്ജവും ആരോഗ്യവും വേഗത്തിൽ തിരികെ വരും).',
        lie: 'നിലത്ത് കിടന്നു (വലിയ മനുഷ്യനിൽ നിന്നും ഒളിക്കാം!).',
      };
      this.callbacks.onToast(msgMap[target]);
    }
    this.pushHudSnapshot();
  }

  public toggleCrouch() {
    this.setPosture(this.posture === 'crouch' ? 'stand' : 'crouch');
  }

  public toggleSit() {
    if (!this.sittingOnChair && (this.nearChair || this.nearCitySeat?.kind === 'chair') && this.posture !== 'sit') {
      this.sitOnNearestChair();
      return;
    }
    this.sittingOnChair = false;
    this.setPosture(this.posture === 'sit' ? 'stand' : 'sit');
  }

  public toggleLie() {
    if (!this.lyingOnBed && (this.nearBed || this.nearCitySeat?.kind === 'bed') && this.posture !== 'lie') {
      this.lieOnNearestBed();
      return;
    }
    this.lyingOnBed = false;
    this.setPosture(this.posture === 'lie' ? 'stand' : 'lie');
  }

  public sitOnNearestChair() {
    if (!this.isPlaying || this.knockedOut || this.isGhost || this.activeBoatId) return;
    if (this.nearChair) {
      const th = this.nearChair;
      this.audio.init();
      this.playerX = th.chairX;
      this.playerZ = th.chairZ;
      this.playerY = th.platformY;
      this.playerRotY = th.chairRotY;
      this.lyingOnBed = false;
      this.sittingOnChair = true;
      this.setPosture('sit', true);
      this.callbacks.onToast('ഏറുമാടത്തിലെ കസേരയിൽ ഇരുന്നു.');
      this.pushHudSnapshot();
      return;
    }
    if (this.nearCitySeat && this.nearCitySeat.kind === 'chair') {
      const seat = this.nearCitySeat;
      this.audio.init();
      this.playerX = seat.x;
      this.playerZ = seat.z;
      this.playerY = seat.y;
      this.playerRotY = seat.rotY;
      this.lyingOnBed = false;
      this.sittingOnChair = true;
      this.setPosture('sit', true);
      this.callbacks.onToast(`${seat.label}!`);
      this.pushHudSnapshot();
    }
  }

  public lieOnNearestBed() {
    if (!this.isPlaying || this.knockedOut || this.isGhost || this.activeBoatId) return;
    if (this.nearBed) {
      const th = this.nearBed;
      this.audio.init();
      this.playerX = th.bedX;
      this.playerZ = th.bedZ;
      this.playerY = th.platformY;
      this.playerRotY = th.bedRotY;
      this.sittingOnChair = false;
      this.lyingOnBed = true;
      this.setPosture('lie', true);
      this.callbacks.onToast('ഏറുമാടത്തിലെ കട്ടിലിൽ കിടന്നു! ആരോഗ്യം വേഗം തിരികെ വരും.');
      this.pushHudSnapshot();
      return;
    }
    if (this.nearCitySeat && this.nearCitySeat.kind === 'bed') {
      const seat = this.nearCitySeat;
      this.audio.init();
      this.playerX = seat.x;
      this.playerZ = seat.z;
      this.playerY = seat.y;
      this.playerRotY = seat.rotY;
      this.sittingOnChair = false;
      this.lyingOnBed = true;
      this.setPosture('lie', true);
      this.callbacks.onToast('നമ്മുടെ വീട്ടിലെ കട്ടിലിൽ കിടന്നു! ആരോഗ്യം വേഗത്തിൽ തിരികെ വരും.');
      this.pushHudSnapshot();
    }
  }

  public toggleBungalowTv() {
    if (!this.isPlaying || !this.nearBungalowTv) return;
    this.audio.init();
    this.audio.playSignalPing();
    this.tvOn = !this.tvOn;
    this.city.tvLight.visible = this.tvOn;
    this.city.tvScreenMat.color.setHex(this.tvOn ? 0x38bdf8 : 0x0f172a);
    this.city.tvScreenMat.emissive.setHex(this.tvOn ? 0x0ea5e9 : 0x000000);
    this.city.tvScreenMat.emissiveIntensity = this.tvOn ? 2.2 : 0;
    this.callbacks.onToast(this.tvOn ? 'ടിവി ഓൺ ചെയ്തു!' : 'ടിവി ഓഫ് ചെയ്തു.');
    this.pushHudSnapshot();
  }

  public drinkTeaAtChayakada() {
    if (!this.isPlaying || this.isGhost || this.knockedOut || !this.nearChayakada) return;
    this.audio.init();
    this.audio.playEatFruit();
    this.heroReachTimer = 0.85;
    this.health = Math.min(100, this.health + 35);
    this.stamina = Math.min(100, this.stamina + 50);
    this.speakDialogue(
      'ചായക്കടക്കാരൻ',
      'ഇതാ നല്ല ചൂട് ചായ മോനെ! ചൂടോടെ കുടിച്ചോളൂ! നല്ല ദോശയും റെഡിയാണ്!',
      'resident',
      4.5,
      0.88,
    );
    this.pushHudSnapshot();
  }

  public changeClothesAtThunikada() {
    if (!this.isPlaying || this.isGhost || this.knockedOut || !this.nearThunikada) return;
    this.audio.init();
    this.audio.playRescueChime();
    const palette = [0x15171a, 0x1d4ed8, 0xdc2626, 0x059669, 0x9333ea, 0xd97706];
    this.outfitColorIdx = (this.outfitColorIdx + 1) % palette.length;
    const nextColor = palette[this.outfitColorIdx];
    const armMesh = this.playerRig.leftArm.children[0] as THREE.Mesh | undefined;
    if (armMesh && armMesh.material instanceof THREE.MeshStandardMaterial) {
      armMesh.material.color.setHex(nextColor);
    }
    this.callbacks.onToast('തുണിക്കടയിൽ നിന്ന് പുതിയ ഷർട്ട് മാറ്റി!');
    this.pushHudSnapshot();
  }

  public toggleScope() {
    if (!this.isPlaying || this.isGhost || this.knockedOut) return;
    this.isScoped = !this.isScoped;
    this.callbacks.onToast(this.isScoped ? 'ഗൺ സ്കോപ്പ് (4x) ഓൺ ചെയ്തു!' : 'ഗൺ സ്കോപ്പ് ഓഫ് ചെയ്തു.');
    this.pushHudSnapshot();
  }

  public eatNearestFruit() {
    if (!this.isPlaying || this.isGhost || this.knockedOut || !this.nearFruit) return;
    const fruit = this.nearFruit;
    fruit.eatenUntil = this.elapsedTotal + 45;
    fruit.mesh.visible = false;
    this.health = Math.min(100, this.health + fruit.heal);
    this.stamina = Math.min(100, this.stamina + fruit.stamina);
    this.nearFruit = null;
    this.audio.init();
    this.audio.playEatFruit();
    this.callbacks.onToast(`${fruit.label} കഴിച്ചു! (+${fruit.heal} ആരോഗ്യം)`);
    this.pushHudSnapshot();
  }

  public eatNearestMeat() {
    if (!this.isPlaying || this.isGhost || this.knockedOut || !this.nearMeat) return;
    const meat = this.nearMeat;
    this.scene.remove(meat.mesh);
    this.meatDrops = this.meatDrops.filter((m) => m.id !== meat.id);
    this.nearMeat = null;
    this.health = Math.min(100, this.health + 38);
    this.stamina = Math.min(100, this.stamina + 45);
    this.audio.init();
    this.audio.playEatFruit();
    this.callbacks.onToast(`${meat.label} കഴിച്ചു! (+38 ആരോഗ്യം, +45 ഊർജ്ജം)`);
    this.pushHudSnapshot();
  }

  public struggleBreakCage() {
    if (!this.isPlaying || !this.isCaptured || this.isGhost) return;
    this.audio.init();
    this.audio.playCageBreak();
    this.cageProgress = Math.min(100, this.cageProgress + 22);
    this.tribalCage.doorPivot.rotation.y = -0.25 * (this.cageProgress / 100);
    if (this.cageProgress >= 100) {
      this.isCaptured = false;
      this.cageProgress = 0;
      this.playerX = TRIBAL_ZONE.x;
      this.playerZ = TRIBAL_ZONE.z + 4.4;
      this.playerY = this.surfaceHeightAt(this.playerX, this.playerZ);
      this.tribalAlertCooldown = 4.0;
      this.callbacks.onToast('കൂട് പൊളിച്ചു രക്ഷപ്പെട്ടു! വേഗം ഓടൂ!');
    }
    this.pushHudSnapshot();
  }

  public rescueCapturedFriend() {
    if (!this.isPlaying || this.isGhost || this.isCaptured || !this.nearCapturedFriendId) return;
    this.audio.init();
    this.audio.playCageBreak();
    const targetId = this.nearCapturedFriendId;
    if (this.connected) {
      this.sendSocket({ type: 'cage:rescue', targetId });
    }
    this.nearCapturedFriendId = null;
    this.pushHudSnapshot();
  }

  public jump() {
    if (!this.isPlaying || this.knockedOut) return;
    if (this.isCaptured) {
      this.struggleBreakCage();
      return;
    }
    if (this.isGhost) {
      this.playerVelY = 6.2;
      return;
    }
    this.sittingOnChair = false;
    this.lyingOnBed = false;
    if (this.posture !== 'stand') {
      this.setPosture('stand', true);
    }
    if (this.activeLadder) {
      const th = this.activeLadder;
      this.activeLadder = null;
      this.playerX = th.ladderX;
      this.playerZ = th.ladderZ + 0.95;
      this.playerVelY = 6.2;
      this.isGrounded = false;
      this.audio.playFootstep(false);
      this.pushHudSnapshot();
      return;
    }
    if (this.isClimbing && this.climbingTree) {
      const tree = this.climbingTree;
      this.isClimbing = false;
      this.climbingTree = null;
      this.playerX = tree.x + Math.sin(this.climbAngle) * (tree.trunkRadius + 0.95);
      this.playerZ = tree.z + Math.cos(this.climbAngle) * (tree.trunkRadius + 0.95);
      this.playerVelY = 7.4;
      this.isGrounded = false;
      this.audio.playFootstep(false);
      this.pushHudSnapshot();
      return;
    }
    if (!this.activeBoatId && this.activeVehicleIdx === null && (this.isGrounded || this.coyoteTimer > 0)) {
      this.perchedTree = null;
      const isRunningNow =
        this.sprintHeld || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.joyForward > 0.65 || this.keys.has('KeyW') || this.keys.has('ArrowUp');
      this.playerVelY = isRunningNow ? 9.1 : 8.1;
      this.runJumpBoost = isRunningNow ? 3.8 : 0;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.audio.playFootstep(false);
    }
  }

  public toggleDriveVehicle() {
    if (!this.isPlaying || this.knockedOut || this.isGhost || this.isCaptured || this.activeBoatId) return;
    this.audio.init();
    if (this.activeVehicleIdx !== null) {
      const v = this.city.vehicles[this.activeVehicleIdx];
      if (v) {
        v.drivenByPlayer = false;
        v.parkedByPlayer = true;
        v.doorOpenTimer = 2.4;
        const sideOffset = v.kind === 'bus' ? 2.8 : v.kind === 'car' ? 2.2 : 1.7;
        const exitRot = v.group.rotation.y + Math.PI / 2;
        this.playerX = THREE.MathUtils.clamp(v.group.position.x + Math.sin(exitRot) * sideOffset, -158, 158);
        this.playerZ = THREE.MathUtils.clamp(v.group.position.z + Math.cos(exitRot) * sideOffset, WATERFALL_Z + 12, CITY_END_Z - 6);
        this.playerY = this.surfaceHeightAt(this.playerX, this.playerZ);
        this.playerRotY = v.group.rotation.y;
      }
      this.activeVehicleIdx = null;
      this.vehicleSpeed = 0;
      this.playerRig.group.visible = this.cameraView !== 'first';
      this.callbacks.onToast('വാഹനത്തിൽ നിന്ന് ഇറങ്ങി.');
      this.pushHudSnapshot();
      return;
    }

    if (!this.nearVehicle) return;
    const v = this.city.vehicles[this.nearVehicle.index];
    if (!v) return;
    this.sittingOnChair = false;
    this.lyingOnBed = false;
    this.autoWalk = false;
    this.setPosture('stand', true);
    v.drivenByPlayer = true;
    v.parkedByPlayer = true;
    v.doorOpenTimer = 2.4;
    this.activeVehicleIdx = this.nearVehicle.index;
    this.vehicleSpeed = 0;
    this.playerX = v.group.position.x;
    this.playerZ = v.group.position.z;
    this.playerY = v.group.position.y;
    this.playerRotY = v.group.rotation.y;
    this.cameraYaw = v.group.rotation.y + Math.PI;
    this.playerRig.group.visible = false;
    const labelMap: Record<'bus' | 'car' | 'auto' | 'bike', string> = {
      bus: 'ബസ്',
      car: 'കാർ',
      auto: 'ഓട്ടോ',
      bike: 'ബൈക്ക്',
    };
    this.callbacks.onToast(`${labelMap[v.kind]} ഓടിക്കാം! W/S: വേഗത · A/D: തിരിക്കുക`);
    this.pushHudSnapshot();
  }

  public toggleErumaadamClimb() {
    if (!this.isPlaying || this.knockedOut || this.activeBoatId || this.isGhost) return;
    this.audio.init();
    this.sittingOnChair = false;
    this.lyingOnBed = false;
    this.setPosture('stand', true);

    if (this.activeLadder) {
      const th = this.activeLadder;
      this.activeLadder = null;
      if (this.playerY >= th.platformY - 2.2) {
        this.playerX = th.x;
        this.playerZ = th.z + 2.05;
        this.playerY = th.platformY;
        this.currentTreehouse = th;
        this.callbacks.onToast('ഏറുമാടത്തിൽ കയറി!');
      } else {
        this.playerX = th.ladderX;
        this.playerZ = th.ladderZ + 0.95;
        this.playerY = th.baseY;
        this.currentTreehouse = null;
        this.callbacks.onToast('ഏറുമാടത്തിൽ നിന്ന് താഴെയിറങ്ങി.');
      }
      this.pushHudSnapshot();
      return;
    }

    if (this.nearLadder) {
      const th = this.nearLadder;
      this.activeLadder = th;
      this.isClimbing = false;
      this.climbingTree = null;
      this.perchedTree = null;
      this.autoWalk = false;
      this.playerVelY = 0;
      if (this.currentTreehouse === th) {
        this.playerX = th.ladderX;
        this.playerZ = th.ladderZ + 0.35;
        this.playerY = th.platformY - 0.65;
        this.currentTreehouse = null;
        this.callbacks.onToast('മുള ഏണിയിലൂടെ താഴേക്ക് ഇറങ്ങാം (S).');
      } else {
        this.playerX = th.ladderX;
        this.playerZ = th.ladderZ + 0.35;
        this.playerY = Math.max(this.playerY, th.baseY + 0.55);
        this.callbacks.onToast('ഏറുമാടത്തിലെ ഏണിയിൽ കയറുന്നു! (W മുകളിലേക്ക്)');
      }
      this.audio.playFootstep(false);
      this.pushHudSnapshot();
    }
  }

  public toggleTreeClimb() {
    if (!this.isPlaying || this.knockedOut || this.activeBoatId || this.isGhost) return;
    if (this.activeLadder || this.nearLadder) {
      this.toggleErumaadamClimb();
      return;
    }
    this.audio.init();

    if (this.isClimbing && this.climbingTree) {
      const tree = this.climbingTree;
      this.isClimbing = false;
      this.climbingTree = null;
      this.playerX = tree.x + Math.sin(this.climbAngle) * (tree.trunkRadius + 0.95);
      this.playerZ = tree.z + Math.cos(this.climbAngle) * (tree.trunkRadius + 0.95);
      this.isGrounded = false;
      this.callbacks.onToast('മരത്തിൽ നിന്ന് ഇറങ്ങുന്നു.');
      this.pushHudSnapshot();
      return;
    }

    if (this.perchedTree) {
      const tree = this.perchedTree;
      this.perchedTree = null;
      this.isClimbing = true;
      this.climbingTree = tree;
      this.climbAngle = Math.atan2(this.playerX - tree.x, this.playerZ - tree.z);
      this.playerY = tree.topY - 0.5;
      this.callbacks.onToast('തടിയിലൂടെ താഴേക്ക് ഇറങ്ങാം (S).');
      this.pushHudSnapshot();
      return;
    }

    if (this.nearTree) {
      this.isClimbing = true;
      this.climbingTree = this.nearTree;
      this.perchedTree = null;
      this.autoWalk = false;
      this.setPosture('stand', true);
      this.climbAngle = Math.atan2(this.playerX - this.nearTree.x, this.playerZ - this.nearTree.z);
      this.playerY = Math.max(this.playerY, this.nearTree.baseY + 0.65);
      this.playerVelY = 0;
      this.audio.playFootstep(false);
      this.callbacks.onToast('മരത്തിൽ കയറുന്നു! (W/S മുകളിലേക്കും താഴേക്കും)');
      this.pushHudSnapshot();
    }
  }

  public toggleBoat() {
    if (!this.isPlaying || this.knockedOut) return;
    if (this.isClimbing) {
      this.isClimbing = false;
      this.climbingTree = null;
    }
    this.perchedTree = null;
    if (this.activeBoatId) {
      const boat = this.canoes.get(this.activeBoatId);
      const boatId = this.activeBoatId;
      this.activeBoatId = null;
      if (boat) {
        const bx = boat.mesh.position.x;
        const bz = boat.mesh.position.z;
        const rx = this.world.riverCenterXAt(bz);
        const side = bx >= rx ? 1 : -1;
        this.playerX = rx + side * (RIVER_HALF_WIDTH + 3.2);
        this.playerZ = bz;
        this.playerY = this.surfaceHeightAt(this.playerX, this.playerZ);
        this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
        boat.state.occupantId = null;
        this.sendSocket({ type: 'boat:exit', boatId, x: bx, z: bz, rotY: boat.mesh.rotation.y });
      }
      this.callbacks.onToast('കരയിലേക്ക് ഇറങ്ങി.');
      this.pushHudSnapshot();
      return;
    }

    if (this.nearBoatId) {
      const boat = this.canoes.get(this.nearBoatId);
      if (!boat) return;
      if (boat.state.occupantId && boat.state.occupantId !== this.playerId) {
        this.callbacks.onToast('ഈ തോണിയിൽ മറ്റൊരു കളിക്കാരനുണ്ട്.');
        return;
      }
      this.activeBoatId = boat.state.id;
      boat.state.occupantId = this.playerId;
      this.playerX = boat.mesh.position.x;
      this.playerZ = boat.mesh.position.z;
      this.playerY = WATER_LEVEL + 0.55;
      this.audio.playFootstep(true);
      this.sendSocket({ type: 'boat:board', boatId: boat.state.id });
      this.callbacks.onToast('തോണിയിൽ കയറി! പുഴയിലൂടെ തുഴയാം.');
      this.pushHudSnapshot();
    }
  }

  public sendQuickSignal(text: string) {
    if (!this.isPlaying) return;
    this.audio.init();
    this.audio.playSignalPing();
    if (this.connected) {
      this.sendSocket({ type: 'player:signal', text });
    } else {
      // Local echo fallback if socket disconnected
      const msg: ChatSignalMessage = {
        id: `${Date.now()}`,
        senderName: this.playerName,
        senderColor: 0xf59e0b,
        text,
        timestamp: Date.now(),
      };
      this.signals = [...this.signals.slice(-5), msg];
      this.callbacks.onToast(`${this.playerName}: ${text}`);
      this.pushHudSnapshot();
    }
  }

  private enterGhostMode(reasonToast: string) {
    this.isGhost = true;
    this.knockedOut = false;
    this.isScoped = false;
    this.health = 0;
    this.activeBoatId = null;
    if (this.activeVehicleIdx !== null && this.city.vehicles[this.activeVehicleIdx]) {
      this.city.vehicles[this.activeVehicleIdx].drivenByPlayer = false;
    }
    this.activeVehicleIdx = null;
    this.vehicleSpeed = 0;
    this.isClimbing = false;
    this.climbingTree = null;
    this.perchedTree = null;
    this.activeLadder = null;
    this.currentTreehouse = null;
    this.currentGrassHut = null;
    this.isCaptured = false;
    this.cageProgress = 0;
    this.sittingOnChair = false;
    this.lyingOnBed = false;
    this.isSwimming = false;
    this.swimRipple.visible = false;
    this.posture = 'stand';
    this.isCrouching = false;
    this.playerRig.group.scale.y = 1.0;
    this.playerRig.group.rotation.x = 0;
    setHumanGhostAppearance(this.playerRig, true);
    this.audio.playGhostCue();
    this.callbacks.onToast(reasonToast);
    if (this.connected) {
      this.sendSocket({
        type: 'player:move',
        x: this.playerX,
        y: this.playerY + 1.2,
        z: this.playerZ,
        rotY: this.playerRotY,
        inBoat: false,
        boatId: null,
        health: 0,
        posture: 'stand',
        isGhost: true,
        isCaptured: false,
      });
    }
    this.pushHudSnapshot();
  }

  public respawnAtCampfire() {
    this.health = 100;
    this.stamina = 100;
    this.knockedOut = false;
    this.isGhost = false;
    this.isCaptured = false;
    this.cageProgress = 0;
    this.isScoped = false;
    this.posture = 'stand';
    this.isCrouching = false;
    this.playerRig.group.scale.y = 1.0;
    setHumanGhostAppearance(this.playerRig, false);
    this.activeBoatId = null;
    if (this.activeVehicleIdx !== null && this.city.vehicles[this.activeVehicleIdx]) {
      this.city.vehicles[this.activeVehicleIdx].drivenByPlayer = false;
    }
    this.activeVehicleIdx = null;
    this.vehicleSpeed = 0;
    this.isSwimming = false;
    this.isClimbing = false;
    this.climbingTree = null;
    this.perchedTree = null;
    this.activeLadder = null;
    this.currentTreehouse = null;
    this.currentGrassHut = null;
    this.sittingOnChair = false;
    this.lyingOnBed = false;
    this.swimRipple.visible = false;
    this.playerRig.group.rotation.x = 0;
    this.playerX = CAMPFIRE_POS.x + 2.5;
    this.playerZ = CAMPFIRE_POS.z + 2.5;
    this.playerY = this.surfaceHeightAt(this.playerX, this.playerZ);
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    if (this.connected) {
      this.sendSocket({
        type: 'player:move',
        x: this.playerX,
        y: this.playerY,
        z: this.playerZ,
        rotY: this.playerRotY,
        inBoat: false,
        boatId: null,
        health: 100,
        posture: 'stand',
        isGhost: false,
        isCaptured: false,
      });
    }
    this.callbacks.onToast('ക്യാമ്പ് ഫയറിൽ പുനർജനിച്ചു!');
    this.pushHudSnapshot();
  }

  public fireGun() {
    if (!this.isPlaying || this.knockedOut || this.isGhost || this.gunCooldown > 0) return;
    this.audio.init();
    this.gunCooldown = this.isScoped ? 0.22 : 0.16;
    this.gunFlashTimer = 0.065;
    this.gunRecoil = 1.0;
    this.gunAimTimer = 1.4;
    this.audio.playGunshot();

    if (this.cameraView === 'first' || this.isScoped) {
      // Exact pinpoint crosshair ray from camera / 4x optical scope center
      this.camera.getWorldDirection(_bulletDir);
      _bulletOrigin.copy(this.camera.position).addScaledVector(_bulletDir, 1.05);
      if (!this.isScoped) _bulletOrigin.y -= 0.06;
    } else {
      // Aim from player muzzle straight toward camera aim point ahead
      this.camera.getWorldDirection(_bulletDir);
      _aimTarget.copy(this.camera.position).addScaledVector(_bulletDir, 42);
      if (this.playerRig.muzzleFlash) {
        this.playerRig.muzzleFlash.getWorldPosition(_bulletOrigin);
      } else {
        _bulletOrigin.set(this.playerX, this.playerY + 1.45, this.playerZ);
      }
      // Face player toward shot direction for crisp feel
      this.playerRotY = Math.atan2(_aimTarget.x - this.playerX, _aimTarget.z - this.playerZ);
      _bulletDir.subVectors(_aimTarget, _bulletOrigin).normalize();
    }

    // Muzzle flash visuals
    if (this.playerRig.muzzleFlash) {
      this.playerRig.muzzleFlash.visible = this.cameraView !== 'first' && !this.isScoped;
    }
    this.fpMuzzleFlash.visible = this.cameraView === 'first' && !this.isScoped;
    this.muzzleLight.position.copy(_bulletOrigin);
    this.muzzleLight.intensity = 4.5;

    // Spawn high-velocity glowing tracer bullet (unlimited ammo)
    const tracer = new THREE.Mesh(this.bulletGeo, this.bulletMat);
    tracer.position.copy(_bulletOrigin);
    tracer.lookAt(_bulletOrigin.x + _bulletDir.x * 10, _bulletOrigin.y + _bulletDir.y * 10, _bulletOrigin.z + _bulletDir.z * 10);
    this.scene.add(tracer);
    this.bullets.push({
      mesh: tracer,
      vel: _bulletDir.clone().multiplyScalar(this.isScoped ? 132 : 94),
      life: 1.25,
      scoped: this.isScoped,
    });
  }

  public resetRoom() {
    if (this.connected) {
      this.sendSocket({ type: 'room:reset' });
    } else {
      this.victory = false;
      this.completedAt = null;
      this.startedAt = Date.now();
      this.friends.forEach((f) => {
        f.found = false;
        f.foundBy = undefined;
        f.beacon.visible = true;
        f.beam.visible = true;
        f.beaconLight.visible = true;
      });
      this.respawnAtCampfire();
    }
  }

  // --- WebSocket Real-Time Multiplayer ---
  private connectSocket() {
    if (this.destroyed) return;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      this.sendSocket({ type: 'room:join', roomCode: this.roomCode, name: this.playerName });
      this.pushHudSnapshot();
    };

    ws.onmessage = (ev) => {
      let msg: ServerToClientMessage;
      try {
        msg = JSON.parse(String(ev.data)) as ServerToClientMessage;
      } catch {
        return;
      }
      this.handleServerMessage(msg);
    };

    ws.onclose = () => {
      this.connected = false;
      this.pushHudSnapshot();
      if (!this.destroyed && this.isPlaying) {
        this.reconnectTimer = window.setTimeout(() => this.connectSocket(), 3000);
      }
    };

    ws.onerror = () => {
      this.connected = false;
    };
  }

  private sendSocket(payload: ClientToServerMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private handleServerMessage(msg: ServerToClientMessage) {
    switch (msg.type) {
      case 'room:welcome': {
        this.playerId = msg.playerId;
        this.voiceManager.setLocalId(msg.playerId);
        this.victory = msg.state.victory;
        this.startedAt = msg.state.startedAt;
        this.completedAt = msg.state.completedAt;
        this.syncFriends(msg.state.friends);
        this.syncBoats(msg.state.boats);
        this.clearRemotePlayers();
        msg.state.players.forEach((p) => {
          if (p.id !== this.playerId) {
            this.upsertRemotePlayer(p);
            this.voiceManager.ensurePeer(p.id, Boolean(p.micOn));
          }
        });
        if (this.micEnabled) {
          this.sendSocket({ type: 'voice:status', micOn: true });
        }
        this.pushHudSnapshot();
        break;
      }
      case 'player:joined': {
        if (msg.player.id !== this.playerId) {
          this.upsertRemotePlayer(msg.player);
          this.voiceManager.ensurePeer(msg.player.id, Boolean(msg.player.micOn));
          this.callbacks.onToast(`${msg.player.name} റൂമിൽ ചേർന്നു!`);
          this.audio.playSignalPing();
        }
        break;
      }
      case 'player:updated': {
        if (msg.player.id !== this.playerId) {
          this.upsertRemotePlayer(msg.player);
          if (msg.player.micOn || this.micEnabled) {
            this.voiceManager.ensurePeer(msg.player.id, Boolean(msg.player.micOn));
          }
        }
        break;
      }
      case 'player:left': {
        this.voiceManager.removePeer(msg.playerId);
        const rp = this.remotePlayers.get(msg.playerId);
        if (rp) {
          this.scene.remove(rp.rig.group);
          this.remotePlayers.delete(msg.playerId);
          this.callbacks.onToast(`${rp.state.name} പുറത്തുപോയി.`);
        }
        break;
      }
      case 'voice:signal': {
        this.voiceManager.handleSignal(msg.fromId, msg.signalType, msg.data);
        break;
      }
      case 'boat:updated': {
        const canoe = this.canoes.get(msg.boat.id);
        if (canoe) {
          canoe.state = msg.boat;
          if (msg.boat.occupantId !== this.playerId) {
            canoe.targetX = msg.boat.x;
            canoe.targetZ = msg.boat.z;
            canoe.targetRotY = msg.boat.rotY;
          }
        }
        break;
      }
      case 'friend:rescued': {
        const entity = this.friends.get(msg.friend.id);
        if (entity && !entity.found) {
          entity.found = true;
          entity.foundBy = msg.rescuerName;
          entity.beacon.visible = false;
          entity.beam.visible = false;
          entity.beaconLight.visible = false;
          this.audio.playRescueChime();
          this.callbacks.onToast(`${msg.rescuerName} കൂട്ടുകാരൻ ${msg.friend.name}-നെ കണ്ടെത്തി!`);
        }
        if (msg.victory) {
          this.victory = true;
          this.completedAt = msg.completedAt;
        }
        this.pushHudSnapshot();
        break;
      }
      case 'cage:rescued': {
        if (msg.targetId === this.playerId && this.isCaptured) {
          this.isCaptured = false;
          this.cageProgress = 0;
          this.playerX = TRIBAL_ZONE.x;
          this.playerZ = TRIBAL_ZONE.z + 4.4;
          this.playerY = this.surfaceHeightAt(this.playerX, this.playerZ);
          this.audio.playCageBreak();
          this.callbacks.onToast(`${msg.rescuerName} നിങ്ങളെ ആദിവാസിക്കൂട്ടിൽ നിന്ന് രക്ഷപ്പെടുത്തി!`);
        } else {
          this.callbacks.onToast(`${msg.rescuerName} കൂട്ടുകാരനെ കൂട്ടിൽ നിന്ന് രക്ഷപ്പെടുത്തി!`);
        }
        this.pushHudSnapshot();
        break;
      }
      case 'player:signal': {
        this.signals = [...this.signals.slice(-19), msg.message];
        this.audio.playSignalPing();
        this.callbacks.onToast(`${msg.message.senderName}: ${msg.message.text}`);
        const rp = this.remotePlayers.get(msg.playerId);
        if (rp) {
          if (rp.rig.signalSprite) rp.rig.group.remove(rp.rig.signalSprite);
          const sp = createNameSprite(msg.message.text, '#38bdf8');
          sp.position.set(0, 4.15, 0);
          rp.rig.group.add(sp);
          rp.rig.signalSprite = sp;
          rp.state.signalAt = Date.now();
        }
        this.pushHudSnapshot();
        break;
      }
      case 'room:reset': {
        this.victory = false;
        this.completedAt = null;
        this.startedAt = msg.state.startedAt;
        this.activeBoatId = null;
        this.syncFriends(msg.state.friends);
        this.syncBoats(msg.state.boats);
        this.respawnAtCampfire();
        this.callbacks.onToast('പുതിയ റൗണ്ട് തുടങ്ങി!');
        break;
      }
      case 'error': {
        this.callbacks.onToast(msg.message);
        break;
      }
    }
  }

  private clearRemotePlayers() {
    this.remotePlayers.forEach((rp) => this.scene.remove(rp.rig.group));
    this.remotePlayers.clear();
  }

  private upsertRemotePlayer(p: RemotePlayerState) {
    let entity = this.remotePlayers.get(p.id);
    if (!entity) {
      const rig = createHumanRig(
        p.color,
        0x1e293b,
        true,
        this.textures.contactShadowTex,
        p.name,
        this.textures.humanFaceMap,
        'survivor',
        { skinNormal: this.textures.skinNormal, fabricNormal: this.textures.fabricNormal },
      );
      rig.group.rotation.order = 'YXZ';
      rig.group.position.set(p.x, p.y, p.z);
      setHumanGhostAppearance(rig, Boolean(p.isGhost));
      this.scene.add(rig.group);
      entity = {
        state: p,
        rig,
        targetX: p.x,
        targetY: p.y,
        targetZ: p.z,
        targetRotY: p.rotY,
        walkPhase: 0,
      };
      this.remotePlayers.set(p.id, entity);
    } else {
      const wasGhost = Boolean(entity.state.isGhost);
      const nowGhost = Boolean(p.isGhost);
      if (wasGhost !== nowGhost) {
        setHumanGhostAppearance(entity.rig, nowGhost);
        if (nowGhost) {
          this.audio.playGhostCue();
          this.callbacks.onToast(`${p.name} പ്രേതമായി മാറി!`);
        } else {
          this.callbacks.onToast(`${p.name} ക്യാമ്പിൽ പുനർജനിച്ചു!`);
        }
      }
      entity.state = p;
      entity.targetX = p.x;
      entity.targetY = p.y;
      entity.targetZ = p.z;
      entity.targetRotY = p.rotY;
    }
  }

  private syncBoats(boatList: BoatState[]) {
    boatList.forEach((b) => {
      let canoe = this.canoes.get(b.id);
      if (!canoe) {
        const mesh = createCanoeGroup(this.textures);
        mesh.position.set(b.x, WATER_LEVEL - 0.1, b.z);
        mesh.rotation.y = b.rotY;
        this.scene.add(mesh);
        canoe = { state: { ...b }, mesh, targetX: b.x, targetZ: b.z, targetRotY: b.rotY };
        this.canoes.set(b.id, canoe);
      } else {
        canoe.state = { ...b };
        canoe.targetX = b.x;
        canoe.targetZ = b.z;
        canoe.targetRotY = b.rotY;
        if (b.occupantId !== this.playerId) {
          canoe.mesh.position.set(b.x, WATER_LEVEL - 0.1, b.z);
          canoe.mesh.rotation.y = b.rotY;
        }
      }
    });
  }

  private syncFriends(list: FriendStatus[]) {
    list.forEach((f) => {
      let entity = this.friends.get(f.id);
      if (!entity) {
        const rig = createHumanRig(
          f.color,
          0x374151,
          false,
          this.textures.contactShadowTex,
          f.name,
          this.textures.humanFaceMap,
          'survivor',
          { skinNormal: this.textures.skinNormal, fabricNormal: this.textures.fabricNormal },
        );
        const fy = this.world.groundHeightAt(f.x, f.z);
        rig.group.position.set(f.x, fy, f.z);

        const beacon = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.65, 1),
          new THREE.MeshStandardMaterial({
            color: 0xfde047,
            emissive: 0xf59e0b,
            emissiveIntensity: 2.5,
            roughness: 0.2,
          }),
        );
        beacon.position.set(0, 4.4, 0);
        rig.group.add(beacon);

        // Tall HDR emissive distress light beam visible through jungle volumetric mist
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.85, 36, 14, 1, true),
          new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: 0xfbbf24,
            emissiveIntensity: 1.9,
            transparent: true,
            opacity: 0.24,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        beam.position.set(0, 18, 0);
        rig.group.add(beam);

        const beaconLight = new THREE.PointLight(0xfbbf24, 6, 18, 2);
        beaconLight.position.set(0, 4.2, 0);
        rig.group.add(beaconLight);

        this.scene.add(rig.group);
        entity = {
          id: f.id,
          name: f.name,
          x: f.x,
          z: f.z,
          color: f.color,
          found: f.found,
          foundBy: f.foundBy,
          rig,
          beacon,
          beam,
          beaconLight,
        };
        this.friends.set(f.id, entity);
      } else {
        entity.found = f.found;
        entity.foundBy = f.foundBy;
      }
      entity.beacon.visible = !f.found;
      entity.beam.visible = !f.found;
      entity.beaconLight.visible = !f.found;
    });
  }

  // --- Events ---
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keys.add(e.code);
    if (e.code === 'Space') {
      e.preventDefault();
      this.jump();
    } else if (e.code === 'KeyE') {
      if (this.isCaptured) this.struggleBreakCage();
      else if (this.performTsunamiInteraction()) return;
      else if (this.activeVehicleIdx !== null || this.nearVehicle) this.toggleDriveVehicle();
      else if (this.nearCapturedFriendId) this.rescueCapturedFriend();
      else if (this.nearBungalowTv) this.toggleBungalowTv();
      else if (this.nearChayakada) this.drinkTeaAtChayakada();
      else if (this.nearThunikada) this.changeClothesAtThunikada();
      else if (this.nearMeat) this.eatNearestMeat();
      else if (this.nearBoatId || this.activeBoatId) this.toggleBoat();
      else if (this.activeLadder || this.nearLadder) this.toggleErumaadamClimb();
      else if (this.nearFruit) this.eatNearestFruit();
    } else if (e.code === 'KeyU') {
      if (this.nearMeat) this.eatNearestMeat();
      else this.eatNearestFruit();
    } else if (e.code === 'KeyC') {
      this.toggleCrouch();
    } else if (e.code === 'KeyB') {
      this.toggleSit();
    } else if (e.code === 'KeyZ') {
      this.toggleLie();
    } else if (e.code === 'KeyO') {
      this.toggleScope();
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (this.posture !== 'stand') this.setPosture('stand', true);
    } else if (e.code === 'KeyV') {
      this.cycleCameraView();
    } else if (e.code === 'KeyF') {
      this.toggleAutoWalk();
    } else if (e.code === 'KeyR') {
      this.resetCameraBehindPlayer();
    } else if (e.code === 'KeyG' || e.code === 'KeyX') {
      this.fireGun();
    } else if (e.code === 'KeyT') {
      this.toggleTreeClimb();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onMouseDown = (e: MouseEvent) => {
    this.isDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.mouseDownX = e.clientX;
    this.mouseDownY = e.clientY;
    this.mouseMoved = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.isDragging || !this.isPlaying) return;
    if (Math.hypot(e.clientX - this.mouseDownX, e.clientY - this.mouseDownY) > 6) {
      this.mouseMoved = true;
    }
    const sensScale = this.isScoped ? 0.38 : 1.0;
    this.cameraYaw -= (e.clientX - this.lastPointerX) * 0.0055 * this.lookSensitivity * sensScale;
    this.cameraPitch = THREE.MathUtils.clamp(
      this.cameraPitch + (e.clientY - this.lastPointerY) * 0.0045 * this.lookSensitivity * sensScale,
      this.cameraView === 'first' || this.isScoped ? -0.45 : -0.06,
      this.cameraView === 'top' ? 1.25 : 1.05,
    );
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onMouseUp = (e: MouseEvent) => {
    if (this.isPlaying && !this.mouseMoved) {
      if (e.button === 0) this.fireGun();
      else if (e.button === 2) this.toggleScope();
    }
    this.isDragging = false;
  };

  private onTouchStart = (e: TouchEvent) => {
    if (this.camTouchId !== null) return;
    const t = e.changedTouches[0];
    this.camTouchId = t.identifier;
    this.lastPointerX = t.clientX;
    this.lastPointerY = t.clientY;
  };

  private onTouchMove = (e: TouchEvent) => {
    if (!this.isPlaying || this.camTouchId === null) return;
    const sensScale = this.isScoped ? 0.38 : 1.0;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.camTouchId) {
        this.cameraYaw -= (t.clientX - this.lastPointerX) * 0.007 * this.lookSensitivity * sensScale;
        this.cameraPitch = THREE.MathUtils.clamp(
          this.cameraPitch + (t.clientY - this.lastPointerY) * 0.0055 * this.lookSensitivity * sensScale,
          this.cameraView === 'first' || this.isScoped ? -0.45 : -0.06,
          this.cameraView === 'top' ? 1.25 : 1.05,
        );
        this.lastPointerX = t.clientX;
        this.lastPointerY = t.clientY;
      }
    }
  };

  private onTouchEnd = (e: TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.camTouchId) {
        this.camTouchId = null;
      }
    }
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = Math.max(1, w) / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost();
  };

  private onContextRestored = () => {
    this.callbacks.onContextRestored();
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('resize', this.onResize);

    const dom = this.renderer.domElement;
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('mousedown', this.onMouseDown);
    dom.addEventListener('touchstart', this.onTouchStart, { passive: true });
    dom.addEventListener('touchmove', this.onTouchMove, { passive: true });
    dom.addEventListener('touchend', this.onTouchEnd, { passive: true });
    dom.addEventListener('touchcancel', this.onTouchEnd, { passive: true });
    dom.addEventListener('webglcontextlost', this.onContextLost, false);
    dom.addEventListener('webglcontextrestored', this.onContextRestored, false);
  }

  // --- Frame Pacing (software WebGL safe) ---
  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.destroyed) return;
    const rawDelta = Math.min(this.clock.getDelta(), 0.05);
    this.smoothedDt = THREE.MathUtils.lerp(this.smoothedDt, rawDelta, 0.42);
    const dt = this.smoothedDt;
    this.elapsedTotal += dt;

    this.updateEnvironmentAnimations(dt);
    this.updateWildlife(dt);
    this.updateRemotePlayers(dt);

    if (this.isPlaying) {
      this.playElapsedSec += dt;
      this.updateTsunamiSystem(dt);
      this.updatePlayer(dt);
      this.updateCamera(dt);
    } else {
      this.updateTsunamiAmbient(dt);
      // Sweeping cinematic orbit overlooking waterfall, river, canoes, and jungle mist
      const t = this.elapsedTotal * 0.14;
      this.camera.position.set(Math.sin(t) * 62, 22 + Math.sin(t * 2) * 3.5, Math.cos(t) * 58 - 18);
      this.camera.lookAt(riverCenterXAt(-45), 6.5, -45);
    }

    if (this.motionBlurPass && this.graphicsQuality === 'high') {
      const safeDt = Math.max(0.004, dt);
      let dYaw = this.cameraYaw - this.prevCamYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const dPitch = this.cameraPitch - this.prevCamPitch;
      const camMoveDist = this.camera.position.distanceTo(this.prevCamPos);
      const speedNorm = Math.min(1.0, camMoveDist / (safeDt * 18));

      let targetBlurX = 0;
      let targetBlurY = 0;
      if (this.isPlaying && !this.isScoped) {
        targetBlurX = THREE.MathUtils.clamp((dYaw / safeDt) * 0.0045 + Math.sin(this.elapsedTotal * 38) * this.cameraShake * 0.008, -0.022, 0.022);
        targetBlurY = THREE.MathUtils.clamp((dPitch / safeDt) * 0.0045 + speedNorm * 0.0055, -0.02, 0.02);
      }
      this.smoothedBlurVel.x = THREE.MathUtils.damp(this.smoothedBlurVel.x, targetBlurX, 12, dt);
      this.smoothedBlurVel.y = THREE.MathUtils.damp(this.smoothedBlurVel.y, targetBlurY, 12, dt);
      (this.motionBlurPass.uniforms.uVelocity.value as THREE.Vector2).copy(this.smoothedBlurVel);
    }
    this.prevCamYaw = this.cameraYaw;
    this.prevCamPitch = this.cameraPitch;
    this.prevCamPos.copy(this.camera.position);

    const nowMs = performance.now();
    if (nowMs - this.lastHudPush > 110) {
      this.pushHudSnapshot();
      this.lastHudPush = nowMs;
    }

    if (this.composer && !this.isSoftwareGl && !this.isMobileDevice && this.graphicsQuality !== 'low') {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateEnvironmentAnimations(dt: number) {
    // Flowing river normal ripples & dual-speed parallax waterfall cascade scrolling
    this.textures.riverNormal.offset.y -= dt * 0.34;
    this.textures.riverNormalBump.offset.y -= dt * 0.34;
    this.textures.waterfallMap.offset.y += dt * 1.48;
    this.textures.waterfallFoamOverlayMap.offset.y += dt * 2.58;
    this.world.volumetricUniforms.uTime.value = this.elapsedTotal;

    // Zone-culled city traffic (runs on startup, near city, or during tribal city raids)
    if (this.hornCooldown > 0) this.hornCooldown -= dt;
    if (!this.cityTrafficInitialized || this.playerZ > 95 || this.tribalRaidPhase !== 'idle') {
      this.cityTrafficInitialized = true;
      const floodH = this.tsunami.floodMesh.visible ? this.floodLevel : -10;
      const trafficRes = updateCityTrafficAndPedestrians(
        this.city,
        dt,
        this.elapsedTotal,
        this.activeRaiderPositions,
        floodH,
      );
      if (trafficRes.hornTriggered && this.hornCooldown <= 0 && this.playerZ > 110 && this.isPlaying) {
        this.audio.playVehicleHorn();
        this.hornCooldown = 2.6;
      }
    }

    // Churning radial whitewater plunge-pool foam rings
    if (this.world.foamRings.length >= 2) {
      this.world.foamRings[0].rotation.y += dt * 0.28;
      this.world.foamRings[1].rotation.y -= dt * 0.18;
      const p1 = 1 + Math.sin(this.elapsedTotal * 3.4) * 0.045;
      const p2 = 1 + Math.cos(this.elapsedTotal * 2.4) * 0.06;
      this.world.foamRings[0].scale.set(p1, 1, p1);
      this.world.foamRings[1].scale.set(p2, 1, p2);
    }

    // Slow drifting cloud layer
    this.world.clouds.rotation.y += dt * 0.006;

    // Billowing waterfall mist + gravity-accelerated falling water droplets (when near waterfall / lobby)
    if (!this.isPlaying || this.playerZ < 55) {
      const mAttr = this.world.mistParticles.geometry.attributes.position as THREE.BufferAttribute;
      const cliffX = riverCenterXAt(WATERFALL_Z);
      for (let i = 0; i < mAttr.count; i++) {
        let mx = mAttr.getX(i) + this.world.mistVelocities[i * 3] * dt;
        let my = mAttr.getY(i) + this.world.mistVelocities[i * 3 + 1] * dt;
        let mz = mAttr.getZ(i) + this.world.mistVelocities[i * 3 + 2] * dt;
        if (my > 12.8) {
          mx = cliffX + (Math.random() - 0.5) * 23;
          my = 0.4;
          mz = WATERFALL_Z + 0.5 + Math.random() * 12;
        }
        mAttr.setXYZ(i, mx, my, mz);
      }
      mAttr.needsUpdate = true;

      const dAttr = this.world.waterfallDrops.geometry.attributes.position as THREE.BufferAttribute;
      const dVel = this.world.wfDropVelocities;
      for (let i = 0; i < dAttr.count; i++) {
        const idx = i * 3;
        dVel[idx + 1] -= 16.5 * dt;
        let dx = dAttr.getX(i) + dVel[idx] * dt;
        let dy = dAttr.getY(i) + dVel[idx + 1] * dt;
        let dz = dAttr.getZ(i) + dVel[idx + 2] * dt;
        if (dy <= 0.25) {
          dx = cliffX + (Math.random() - 0.5) * 18.0;
          dy = 33.2 + Math.random() * 1.4;
          dz = WATERFALL_Z - 6.8 + Math.random() * 1.8;
          dVel[idx] = (Math.random() - 0.5) * 0.85;
          dVel[idx + 1] = -(4.5 + Math.random() * 4.5);
          dVel[idx + 2] = 1.4 + Math.random() * 1.4;
        }
        dAttr.setXYZ(i, dx, dy, dz);
      }
      dAttr.needsUpdate = true;
    }

    // Decay screen blood overlay & update 3D blood droplets + decals
    if (this.bloodIntensity > 0) {
      this.bloodIntensity = Math.max(0, this.bloodIntensity - dt * 0.68);
    }
    for (let i = this.bloodParticles.length - 1; i >= 0; i--) {
      const bp = this.bloodParticles[i];
      bp.life -= dt;
      bp.vel.y -= 19 * dt;
      bp.mesh.position.addScaledVector(bp.vel, dt);
      bp.mesh.scale.setScalar(Math.max(0.05, bp.life * 1.3));
      if (bp.life <= 0) {
        this.scene.remove(bp.mesh);
        this.bloodParticles.splice(i, 1);
      }
    }
    for (let i = this.bloodDecals.length - 1; i >= 0; i--) {
      const bd = this.bloodDecals[i];
      bd.life -= dt;
      if (bd.life < 3) {
        (bd.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (bd.life / 3) * 0.9);
      }
      if (bd.life <= 0) {
        this.scene.remove(bd.mesh);
        (bd.mesh.material as THREE.Material).dispose();
        this.bloodDecals.splice(i, 1);
      }
    }

    // Update tracer bullets & hit sparks
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);

      let hit = false;

      // Check hit against Giant Man boss (വലിയ മനുഷ്യൻ)
      if (this.giantPhase !== 'hidden') {
        const gDist = Math.hypot(
          b.mesh.position.x - this.giantX,
          b.mesh.position.y - (this.giantY + 3.6),
          b.mesh.position.z - this.giantZ,
        );
        if (gDist < 2.65) {
          hit = true;
          this.audio.playBulletHit();
          this.giantStaggerTimer = b.scoped ? 1.7 : 0.75;
          this.giantHits += b.scoped ? 2 : 1;
          for (let s = 0; s < 8; s++) {
            const sp = new THREE.Mesh(this.sparkGeo, this.sparkMat);
            sp.position.copy(b.mesh.position);
            this.scene.add(sp);
            this.hitSparks.push({
              mesh: sp,
              vel: new THREE.Vector3((Math.random() - 0.5) * 10, 2 + Math.random() * 6, (Math.random() - 0.5) * 10),
              life: 0.4,
            });
          }
          if (this.giantHits >= 4 && this.giantPhase !== 'returning') {
            this.giantPhase = 'returning';
            this.giantPhaseTimer = 14;
            this.audio.playGiantRoar();
            this.callbacks.onToast('വെടിയേറ്റ് വലിയ മനുഷ്യൻ കാട്ടിലേക്ക് മടങ്ങി!');
          } else {
            this.callbacks.onToast(b.scoped ? 'സ്കോപ്പ് വെടി! വലിയ മനുഷ്യൻ ഞെട്ടി!' : 'വലിയ മനുഷ്യന് വെടിയേറ്റു!');
          }
        }
      }

      for (const a of this.animals) {
        if (hit) break;
        if (!a.alive || a.kind === 'fish' || a.kind === 'crow' || a.kind === 'bird') continue;
        const hitRadius = a.kind === 'elephant' ? 3.2 : a.kind === 'giraffe' ? 2.4 : a.kind === 'snake' ? 1.4 : 2.1;
        const targetY = a.group.position.y + (a.kind === 'snake' ? 0.5 : a.kind === 'elephant' ? 2.2 : 1.2);
        const dist = Math.hypot(
          b.mesh.position.x - a.group.position.x,
          b.mesh.position.y - targetY,
          b.mesh.position.z - a.group.position.z,
        );
        if (dist < hitRadius) {
          hit = true;
          this.audio.playBulletHit();
          a.hp -= b.scoped ? 2 : 1;

          // Burst of hit sparks
          for (let s = 0; s < 6; s++) {
            const sp = new THREE.Mesh(this.sparkGeo, this.sparkMat);
            sp.position.copy(b.mesh.position);
            this.scene.add(sp);
            this.hitSparks.push({
              mesh: sp,
              vel: new THREE.Vector3(
                (Math.random() - 0.5) * 9,
                2 + Math.random() * 6,
                (Math.random() - 0.5) * 9,
              ),
              life: 0.35 + Math.random() * 0.2,
            });
          }

          if (a.hp <= 0) {
            a.alive = false;
            a.respawnTimer = 45;
            a.group.rotation.z = Math.PI / 2;
            const gy = this.world.groundHeightAt(a.group.position.x, a.group.position.z);
            a.group.position.y = gy + 0.35;
            this.audio.playAnimalDeath();

            const meatMesh = createMeatPickupMesh();
            const mx = a.group.position.x + 0.8;
            const mz = a.group.position.z + 0.6;
            const my = this.world.groundHeightAt(mx, mz) + 0.06;
            meatMesh.position.set(mx, my, mz);
            this.scene.add(meatMesh);
            this.meatDrops.push({
              id: `meat_${Date.now()}_${Math.random()}`,
              label: `${a.name} ഇറച്ചി`,
              x: mx,
              y: my,
              z: mz,
              mesh: meatMesh,
              animal: a,
            });
            this.callbacks.onToast(`${a.name}-നെ വെടിവെച്ചു കൊന്നു! ഇറച്ചി കഴിക്കാം!`);
          } else {
            const awayAngle = Math.atan2(
              a.group.position.x - this.playerX,
              a.group.position.z - this.playerZ,
            );
            a.dir = awayAngle;
            a.fleeTimer = 8.0;
            a.attackCooldown = 2.5;
            if (a.isPredator) {
              this.callbacks.onToast(`${a.name}-ന് വെടിയേറ്റു!`);
            }
          }
          break;
        }
      }

      // Check bullet hit against 20 Tribal Warriors
      for (const w of this.tribalWarriors) {
        if (hit) break;
        if (!w.alive) continue;
        const wDist = Math.hypot(
          b.mesh.position.x - w.x,
          b.mesh.position.y - (w.y + 1.25),
          b.mesh.position.z - w.z,
        );
        if (wDist < 1.35) {
          hit = true;
          this.audio.playBulletHit();
          w.hp -= b.scoped ? 2 : 1;
          if (w.hp <= 0) {
            w.alive = false;
            w.respawnTimer = 45;
            w.group.rotation.z = Math.PI / 2;
            w.group.position.y = w.y + 0.25;
            this.callbacks.onToast('ആദിവാസി വീണു! വേഗം രക്ഷപ്പെടൂ!');
          } else {
            w.shootCooldown = 1.6;
          }
          break;
        }
      }

      if (hit || b.life <= 0 || b.mesh.position.y < this.world.groundHeightAt(b.mesh.position.x, b.mesh.position.z)) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
      }
    }

    // Update flying Tribal Arrows
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const ar = this.arrows[i];
      ar.life -= dt;
      ar.vel.y -= 5.5 * dt;
      ar.mesh.position.addScaledVector(ar.vel, dt);
      ar.mesh.lookAt(
        ar.mesh.position.x + ar.vel.x,
        ar.mesh.position.y + ar.vel.y,
        ar.mesh.position.z + ar.vel.z,
      );

      let removeArrow = ar.life <= 0 || ar.mesh.position.y < this.world.groundHeightAt(ar.mesh.position.x, ar.mesh.position.z);
      if (
        !removeArrow &&
        this.isPlaying &&
        !this.isGhost &&
        !this.isCaptured &&
        this.currentGrassHut === null
      ) {
        const hitDist = Math.hypot(
          ar.mesh.position.x - this.playerX,
          ar.mesh.position.y - (this.playerY + 1.15),
          ar.mesh.position.z - this.playerZ,
        );
        if (hitDist < 1.15) {
          removeArrow = true;
          this.audio.playArrowHit();
          this.health = Math.max(0, this.health - 22);
          this.triggerBloodBite('ആദിവാസിയുടെ അമ്പ്', 22, true);
          if (this.health <= 0) {
            this.enterGhostMode('ആദിവാസികളുടെ അമ്പേറ്റ് മരണപ്പെട്ടു! നിങ്ങൾ പ്രേതമായി!');
          }
        }
      }

      if (removeArrow) {
        this.scene.remove(ar.mesh);
        this.arrows.splice(i, 1);
      }
    }

    for (let i = this.hitSparks.length - 1; i >= 0; i--) {
      const sp = this.hitSparks[i];
      sp.life -= dt;
      sp.vel.y -= 18 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.scale.setScalar(Math.max(0.01, sp.life * 2.2));
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        this.hitSparks.splice(i, 1);
      }
    }

    // Gun cooldown, muzzle flash & recoil recovery
    if (this.gunCooldown > 0) this.gunCooldown -= dt;
    if (this.gunAimTimer > 0) this.gunAimTimer -= dt;
    if (this.gunRecoil > 0) this.gunRecoil = Math.max(0, this.gunRecoil - dt * 8.5);
    if (this.gunFlashTimer > 0) {
      this.gunFlashTimer -= dt;
      if (this.gunFlashTimer <= 0) {
        if (this.playerRig.muzzleFlash) this.playerRig.muzzleFlash.visible = false;
        this.fpMuzzleFlash.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    // Gentle firefly sway
    this.world.fireflies.position.y = Math.sin(this.elapsedTotal * 0.7) * 0.65;

    // Animated falling leaves drifting & twisting gently from the canopy (zone-culled + cached gy)
    const leaves = this.world.fallingLeavesData;
    const leavesMesh = this.world.fallingLeavesMesh;
    const leafActiveCount = Math.min(leavesMesh.count, leaves.length);
    if (this.playerZ < 210) {
      for (let i = 0; i < leafActiveCount; i++) {
        const lf = leaves[i];
        lf.y -= lf.vy * dt;
        lf.x += Math.sin(this.elapsedTotal * lf.swayFreq + lf.phase) * lf.swayAmp * dt;
        lf.z += Math.cos(this.elapsedTotal * lf.swayFreq * 0.8 + lf.phase) * lf.swayAmp * 0.8 * dt;
        lf.rx += dt * (1.2 + lf.swayFreq * 0.4);
        lf.ry += dt * (0.9 + lf.swayFreq * 0.5);
        lf.rz += dt * 1.4;

        if (lf.y <= lf.gy + 0.15) {
          lf.x = this.playerX + (Math.random() - 0.5) * 145;
          lf.z = this.playerZ + (Math.random() - 0.5) * 145;
          lf.gy = this.world.groundHeightAt(lf.x, lf.z);
          lf.y = lf.gy + 17 + Math.random() * 12;
        }

        _leafDummy.position.set(lf.x, lf.y, lf.z);
        _leafDummy.rotation.set(lf.rx, lf.ry, lf.rz);
        _leafDummy.scale.setScalar(lf.scale);
        _leafDummy.updateMatrix();
        leavesMesh.setMatrixAt(i, _leafDummy.matrix);
      }
      leavesMesh.instanceMatrix.needsUpdate = true;
    }

    // Campfire flicker (soft natural warm glow)
    const fl = 0.88 + Math.sin(this.elapsedTotal * 14) * 0.12 + Math.cos(this.elapsedTotal * 23) * 0.08;
    this.campfire.flame1.scale.set(1, fl, 1);
    this.campfire.flame2.scale.set(1, 0.9 + Math.cos(this.elapsedTotal * 17) * 0.15, 1);
    this.campfire.light.intensity = 6.5 + fl * 2.2;

    // Tribal camp bonfire flicker
    if (this.tribalFire) {
      const tfl = 0.92 + Math.sin(this.elapsedTotal * 12.5 + 1.1) * 0.16 + Math.cos(this.elapsedTotal * 21) * 0.1;
      this.tribalFire.flame1.scale.set(1, tfl * 1.12, 1);
      this.tribalFire.flame2.scale.set(1, 0.95 + Math.cos(this.elapsedTotal * 15.5) * 0.18, 1);
      this.tribalFire.light.intensity = 8.2 + tfl * 2.8;
    }

    // Rotate trapped friends rescue beacons & bob them
    this.friends.forEach((f) => {
      if (!f.found) {
        f.beacon.rotation.y += dt * 2.2;
        f.beacon.position.y = 4.3 + Math.sin(this.elapsedTotal * 3.0 + f.x) * 0.35;
        // Friendly waving arm
        f.rig.rightArm.rotation.x = -2.4 + Math.sin(this.elapsedTotal * 6.5) * 0.35;
      } else {
        f.rig.rightArm.rotation.x = 0;
      }
    });

    // Gentle bobbing & regrowth for interactive edible fruits (മാങ്ങ, തേങ്ങ, ചക്ക)
    for (let i = 0; i < this.world.edibleFruits.length; i++) {
      const fr = this.world.edibleFruits[i];
      if (!fr.mesh.visible && this.elapsedTotal >= fr.eatenUntil) {
        fr.mesh.visible = true;
      }
      if (fr.mesh.visible) {
        fr.mesh.rotation.y += dt * 0.7;
        fr.mesh.position.y = fr.y + Math.sin(this.elapsedTotal * 2.2 + i) * 0.08;
      }
    }

    // Gentle bobbing for unmanned canoes
    this.canoes.forEach((canoe) => {
      const bob = Math.sin(this.elapsedTotal * 2.1 + canoe.mesh.position.z * 0.2) * 0.08;
      if (canoe.state.occupantId !== this.playerId) {
        canoe.mesh.position.x = THREE.MathUtils.damp(canoe.mesh.position.x, canoe.targetX, 6, dt);
        canoe.mesh.position.z = THREE.MathUtils.damp(canoe.mesh.position.z, canoe.targetZ, 6, dt);
        canoe.mesh.position.y = WATER_LEVEL - 0.1 + bob;
        canoe.mesh.rotation.y = THREE.MathUtils.damp(canoe.mesh.rotation.y, canoe.targetRotY, 6, dt);
      } else {
        canoe.mesh.position.y = WATER_LEVEL - 0.1 + bob;
      }
    });

    this.updatePlaneCrash(dt);
  }

  private updatePlaneCrash(dt: number) {
    if (this.crashPhase === 'idle') return;
    const crashGroundY = this.world.groundHeightAt(CRASH_SITE.x, CRASH_SITE.z);

    if (this.crashPhase === 'falling') {
      this.crashTimer = Math.max(0, this.crashTimer - dt);
      const t = 1 - this.crashTimer / 2.4;
      const startX = 92;
      const startY = 54;
      const startZ = -70;
      const targetY = crashGroundY + 1.15;

      const px = THREE.MathUtils.lerp(startX, CRASH_SITE.x, t);
      const py = THREE.MathUtils.lerp(startY, targetY, t * t * 0.65 + t * 0.35);
      const pz = THREE.MathUtils.lerp(startZ, CRASH_SITE.z, t);

      this.crashPlane.group.position.set(px, py, pz);
      this.crashPlane.group.rotation.order = 'YXZ';
      this.crashPlane.group.rotation.y = Math.atan2(CRASH_SITE.x - startX, CRASH_SITE.z - startZ);
      this.crashPlane.group.rotation.x = 0.42 * (1 - t * 0.45);
      this.crashPlane.group.rotation.z = Math.sin(this.elapsedTotal * 7.5) * 0.28 + 0.18;

      this.crashPlane.fireFlames.forEach((fl, idx) => {
        const sc = 0.85 + Math.sin(this.elapsedTotal * 18 + idx) * 0.32;
        fl.scale.setScalar(sc);
      });

      if (this.crashTimer <= 0) {
        // Plane impact!
        this.crashPhase = 'countdown';
        this.crashTimer = 7.5;
        this.cameraShake = 1.05;
        this.crashPlane.group.position.set(CRASH_SITE.x, targetY, CRASH_SITE.z);
        this.crashPlane.group.rotation.x = -0.06;
        this.crashPlane.group.rotation.z = 0.24;
        this.crashExplosion.dangerRing.visible = true;
        this.audio.playPlaneCrashImpact();

        // Eject 6 passengers flying outward in parabolic arcs!
        this.scatteredPassengers.forEach((p, idx) => {
          const ang = (idx / this.scatteredPassengers.length) * Math.PI * 2 + 0.35;
          const speed = 13 + (idx % 3) * 3.8;
          p.x = CRASH_SITE.x + Math.cos(ang) * 2.2;
          p.y = crashGroundY + 2.4;
          p.z = CRASH_SITE.z + Math.sin(ang) * 2.2;
          p.vx = Math.cos(ang) * speed;
          p.vy = 11.5 + (idx % 2) * 3.4;
          p.vz = Math.sin(ang) * speed;
          p.rotY = Math.atan2(p.vx, p.vz);
          p.spinX = (idx % 2 === 0 ? 1 : -1) * 4.5;
          p.spinZ = (idx % 3 === 0 ? 1 : -1) * 3.2;
          p.grounded = false;
          p.runTimer = 6.2;
          p.rig.group.visible = true;
          p.rig.group.position.set(p.x, p.y, p.z);
        });

        this.callbacks.onToast('വിമാനം തകർന്നു! 7.5s-ൽ പൊട്ടിത്തെറിക്കും — പുറത്തേക്ക് ഓടൂ!');
      }
      return;
    }

    // Animate ejected passengers tumbling through the air then running away into the jungle
    this.scatteredPassengers.forEach((p, idx) => {
      if (!p.rig.group.visible) return;
      if (!p.grounded) {
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.vy -= 18 * dt;
        p.y += p.vy * dt;
        p.rig.group.rotation.x += p.spinX * dt;
        p.rig.group.rotation.z += p.spinZ * dt;
        p.rig.leftArm.rotation.x = -2.1;
        p.rig.rightArm.rotation.x = -2.1;

        const gy = this.world.groundHeightAt(p.x, p.z);
        if (p.y <= gy) {
          p.y = gy;
          p.grounded = true;
          p.rig.group.rotation.x = 0;
          p.rig.group.rotation.z = 0;
        }
      } else if (p.runTimer > 0) {
        p.runTimer -= dt;
        const awayX = p.x - CRASH_SITE.x;
        const awayZ = p.z - CRASH_SITE.z;
        const ang = Math.atan2(awayX, awayZ);
        const runSpeed = 8.4;
        p.x = THREE.MathUtils.clamp(p.x + Math.sin(ang) * runSpeed * dt, -168, 168);
        p.z = THREE.MathUtils.clamp(p.z + Math.cos(ang) * runSpeed * dt, WATERFALL_Z + 14, 168);
        p.y = Math.max(WATER_LEVEL, this.world.groundHeightAt(p.x, p.z));
        p.rotY = ang;
        applyHumanWalkPose(p.rig, this.elapsedTotal * 13 + idx, 0.68, { sprinting: true });
        if (p.runTimer <= 0) {
          p.rig.group.visible = false;
        }
      }
      p.rig.group.position.set(p.x, p.y, p.z);
      p.rig.group.rotation.y = p.rotY;
    });

    if (this.crashPhase === 'countdown') {
      this.crashTimer = Math.max(0, this.crashTimer - dt);
      const pulse = 0.55 + Math.sin(this.elapsedTotal * 12) * 0.35;
      const ringMat = this.crashExplosion.dangerRing.material as THREE.MeshBasicMaterial;
      ringMat.opacity = pulse;
      this.crashExplosion.dangerRing.scale.setScalar(1 + Math.sin(this.elapsedTotal * 6) * 0.02);

      this.crashPlane.fireFlames.forEach((fl, idx) => {
        fl.scale.setScalar(1.0 + Math.sin(this.elapsedTotal * 20 + idx) * 0.42);
      });
      this.crashPlane.engineGlow.intensity = 16 + Math.sin(this.elapsedTotal * 24) * 8;

      if (this.crashTimer <= 0) {
        // Trigger massive plane explosion!
        this.crashPhase = 'exploded';
        this.explosionAnimTimer = 2.4;
        this.cameraShake = 1.65;
        this.crashExplosion.dangerRing.visible = false;
        this.crashPlane.group.visible = false;
        this.crashExplosion.explosionGroup.visible = true;
        this.crashExplosion.fireball.scale.setScalar(1);
        this.crashExplosion.shockwave.scale.setScalar(1);
        this.crashExplosion.shards.forEach((sh, idx) => {
          sh.mesh.position.set(0, 1.0, 0);
          const ang = (idx / 16) * Math.PI * 2 + (idx % 3) * 0.2;
          const spd = 14 + (idx % 5) * 4.5;
          sh.vel.set(Math.cos(ang) * spd, 10 + (idx % 4) * 4, Math.sin(ang) * spd);
        });
        this.audio.playPlaneExplosion();

        const distFromCrash = Math.hypot(this.playerX - CRASH_SITE.x, this.playerZ - CRASH_SITE.z);
        if (distFromCrash < CRASH_BLAST_RADIUS && !this.isGhost && this.isPlaying) {
          this.enterGhostMode('വിമാന സ്ഫോടനത്തിൽ നിങ്ങൾ മരണപ്പെട്ടു! പ്രേതമായി മാറി!');
        } else {
          this.callbacks.onToast('വിമാനം പൊട്ടിത്തെറിച്ചു! നിങ്ങൾ സുരക്ഷിതമായി രക്ഷപ്പെട്ടു!');
        }
      }
    } else if (this.crashPhase === 'exploded' && this.explosionAnimTimer > 0) {
      this.explosionAnimTimer = Math.max(0, this.explosionAnimTimer - dt);
      const p = 1 - this.explosionAnimTimer / 2.4;
      const fbScale = 1 + Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5) * 7.8;
      this.crashExplosion.fireball.scale.setScalar(fbScale);
      (this.crashExplosion.fireball.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.94 * (1 - p));

      const swScale = 1 + p * 16;
      this.crashExplosion.shockwave.scale.set(swScale, 1, swScale);
      (this.crashExplosion.shockwave.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.88 * (1 - p));

      this.crashExplosion.flashLight.intensity = 52 * Math.max(0, 1 - p * 1.6);

      this.crashExplosion.shards.forEach((sh) => {
        sh.vel.y -= 24 * dt;
        sh.mesh.position.addScaledVector(sh.vel, dt);
        sh.mesh.rotation.x += dt * 7;
        sh.mesh.rotation.z += dt * 6;
      });

      if (this.explosionAnimTimer <= 0) {
        this.crashExplosion.explosionGroup.visible = false;
        this.scatteredPassengers.forEach((sp) => {
          sp.rig.group.visible = false;
        });
      }
    }
  }

  private updateWildlife(dt: number) {
    let closestPredator: PredatorAlert | null = null;

    // Spin & gently float animal meat drops
    for (const m of this.meatDrops) {
      m.mesh.rotation.y += dt * 0.9;
    }

    for (const a of this.animals) {
      if (!a.alive) {
        a.respawnTimer -= dt;
        if (a.respawnTimer <= 0) {
          a.alive = true;
          a.hp = a.maxHp;
          a.group.rotation.z = 0;
          a.group.visible = true;
          const ay = this.world.groundHeightAt(a.homeX, a.homeZ);
          a.group.position.set(a.homeX, ay, a.homeZ);
        } else if (a.respawnTimer < 38) {
          a.group.visible = false;
        }
        continue;
      }

      a.phase += dt * (a.isPredator ? 5.8 : 3.4);
      if (a.attackCooldown > 0) a.attackCooldown -= dt;

      if (a.kind === 'crow' || a.kind === 'bird') {
        const ang = this.elapsedTotal * a.speed + a.phase * 0.12;
        const nx = a.homeX + Math.cos(ang) * a.orbitRadius;
        const nz = a.homeZ + Math.sin(ang) * a.orbitRadius;
        a.group.position.set(
          nx,
          a.altitude + Math.sin(ang * 2.5) * 1.4,
          nz,
        );
        a.group.rotation.y = Math.atan2(-Math.sin(ang), Math.cos(ang));
        const flap = Math.sin(this.elapsedTotal * (a.kind === 'crow' ? 7.5 : 13.0) + a.phase) * 0.55;
        if (a.leftWing) a.leftWing.rotation.z = flap;
        if (a.rightWing) a.rightWing.rotation.z = -flap;
        continue;
      }

      if (a.kind === 'fish') {
        const nz = a.group.position.z + Math.cos(a.dir) * a.speed * dt;
        const rx = riverCenterXAt(nz);
        const targetX = rx + Math.sin(this.elapsedTotal * 0.9 + a.phase) * (RIVER_HALF_WIDTH - 4.2);
        const leaping = Math.sin(this.elapsedTotal * 1.1 + a.phase * 2.4) > 0.965;
        const y = WATER_LEVEL + (leaping ? 0.55 : -0.18);
        a.group.position.set(THREE.MathUtils.damp(a.group.position.x, targetX, 3.0, dt), y, nz);
        if (a.group.position.z > 168) a.group.position.z = -152;
        if (a.group.position.z < -154) a.group.position.z = 166;
        a.group.rotation.y = a.dir + Math.cos(this.elapsedTotal * 0.9 + a.phase) * 0.35;
        if (a.tail) a.tail.rotation.y = Math.sin(this.elapsedTotal * 11 + a.phase) * 0.45;
        continue;
      }

      // Ground animals: check predator stalking distance when player is on foot
      const distToPlayer = Math.hypot(a.group.position.x - this.playerX, a.group.position.z - this.playerZ);
      let chasing = false;
      const fleeing = (a.fleeTimer ?? 0) > 0;
      if (fleeing) {
        a.fleeTimer = Math.max(0, (a.fleeTimer ?? 0) - dt);
      }

      if (a.isPredator && !fleeing && this.isPlaying && !this.knockedOut && !this.isGhost && !this.activeBoatId && !this.isCaptured) {
        const distCamp = Math.hypot(this.playerX - CAMPFIRE_POS.x, this.playerZ - CAMPFIRE_POS.z);
        const hiddenFactor = this.currentGrassHut
          ? 0.25
          : this.posture === 'lie'
            ? 0.35
            : this.posture === 'sit' || this.posture === 'crouch'
              ? 0.55
              : 1.0;
        const detectRange = 22 * hiddenFactor;
        const chaseRange = 16 * hiddenFactor;
        if (distToPlayer < detectRange && distCamp > 11) {
          const level: 'caution' | 'danger' = distToPlayer < 11.5 ? 'danger' : 'caution';
          if (!closestPredator || distToPlayer < closestPredator.distance) {
            closestPredator = { animalName: a.name, distance: Math.round(distToPlayer), level };
          }
          if (distToPlayer < chaseRange) {
            chasing = true;
            a.dir = Math.atan2(this.playerX - a.group.position.x, this.playerZ - a.group.position.z);
            if (distToPlayer < 12) this.audio.playPredatorGrowl();
            if (distToPlayer < 2.6 && a.attackCooldown <= 0) {
              a.attackCooldown = 2.0;
              const dmg = a.kind === 'snake' ? 14 : 18;
              this.health = Math.max(0, this.health - dmg);
              this.triggerBloodBite(a.name, dmg, true);
              if (this.health <= 0) {
                this.enterGhostMode(`${a.name} കടിച്ചു! നിങ്ങൾ പ്രേതമായി മാറി!`);
              }
            }
          }
        }
      }

      const moveSpeed = fleeing ? a.baseSpeed * 1.65 : chasing ? a.baseSpeed * 1.12 : a.baseSpeed * 0.55;
      const nx = a.group.position.x + Math.sin(a.dir) * moveSpeed * dt;
      const nz = a.group.position.z + Math.cos(a.dir) * moveSpeed * dt;

      // Keep land animals out of the flowing river and within their expanded jungle territory
      const rx = riverCenterXAt(nz);
      if (Math.abs(nx - rx) < RIVER_HALF_WIDTH + 3.2 || Math.abs(nx) > 170 || Math.abs(nz) > 172 || nz < WATERFALL_Z + 18) {
        a.dir += Math.PI * 0.72;
      } else {
        a.group.position.x = nx;
        a.group.position.z = nz;
        if (!chasing && Math.hypot(nx - a.homeX, nz - a.homeZ) > a.orbitRadius) {
          a.dir = Math.atan2(a.homeX - nx, a.homeZ - nz);
        } else if (!chasing && Math.random() < dt * 0.45) {
          a.dir += (Math.random() - 0.5) * 1.4;
        }
      }

      a.group.position.y = this.world.groundHeightAt(a.group.position.x, a.group.position.z);
      a.group.rotation.y = a.dir;

      // Articulated limbs / snake slither / elephant trunk sway
      if (a.legs.length >= 4) {
        const swing = Math.sin(a.phase) * (chasing ? 0.55 : 0.34);
        a.legs[0].rotation.x = swing;
        a.legs[3].rotation.x = swing;
        a.legs[1].rotation.x = -swing;
        a.legs[2].rotation.x = -swing;
      }
      if (a.trunk) {
        a.trunk.rotation.x = Math.sin(this.elapsedTotal * 1.8 + a.phase) * 0.28;
      }
      if (a.tail) {
        a.tail.rotation.y = Math.sin(this.elapsedTotal * 4 + a.phase) * 0.32;
      }
      if (a.segments) {
        a.segments.forEach((seg, idx) => {
          seg.position.x = Math.sin(this.elapsedTotal * 6 - idx * 0.65 + a.phase) * (0.04 + idx * 0.032);
        });
      }
    }

    if (this.damageFlashCooldown > 0) this.damageFlashCooldown -= dt;
    this.lastPredatorAlert = closestPredator;
    this.updateGiantMan(dt);
    this.updateTribals(dt);
  }

  private lastPredatorAlert: PredatorAlert | null = null;

  private isPlayerHiddenFromGiant(): boolean {
    if (this.isGhost || this.victory || this.isCaptured) return true;
    if (this.posture === 'lie' || this.posture === 'sit' || this.posture === 'crouch') return true;
    if (this.perchedTree || this.isClimbing || this.currentTreehouse || this.activeLadder || this.currentGrassHut) return true;
    const distCamp = Math.hypot(this.playerX - CAMPFIRE_POS.x, this.playerZ - CAMPFIRE_POS.z);
    return distCamp < 8.5;
  }

  private sampleRaidRoute(dist: number): { x: number; z: number; tx: number; tz: number } {
    const pts = [
      { x: TRIBAL_ZONE.x + 2, z: TRIBAL_ZONE.z + 7 },
      { x: -84, z: 42 },
      { x: -58, z: 120 },
      { x: -46, z: 196 },
      { x: -46, z: 248 },
      { x: 0, z: 248 },
      { x: 28, z: 248 },
      { x: 28, z: 306 },
    ];
    let remain = Math.max(0, dist);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      if (remain <= segLen || i === pts.length - 2) {
        const t = segLen > 0 ? THREE.MathUtils.clamp(remain / segLen, 0, 1) : 0;
        const inv = segLen > 0 ? 1 / segLen : 0;
        return {
          x: a.x + (b.x - a.x) * t,
          z: a.z + (b.z - a.z) * t,
          tx: (b.x - a.x) * inv,
          tz: (b.z - a.z) * inv,
        };
      }
      remain -= segLen;
    }
    return { x: 28, z: 306, tx: 0, tz: 1 };
  }

  private getRaidRouteTotalLength(): number {
    const pts = [
      { x: TRIBAL_ZONE.x + 2, z: TRIBAL_ZONE.z + 7 },
      { x: -84, z: 42 },
      { x: -58, z: 120 },
      { x: -46, z: 196 },
      { x: -46, z: 248 },
      { x: 0, z: 248 },
      { x: 28, z: 248 },
      { x: 28, z: 306 },
    ];
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    }
    return total;
  }

  private updateTribals(dt: number) {
    if (this.tribalAlertCooldown > 0) this.tribalAlertCooldown -= dt;

    const anyRemoteCaptured = Array.from(this.remotePlayers.values()).some((r) => r.state.isCaptured);
    const doorClosed = this.isCaptured || anyRemoteCaptured;
    const targetDoorAngle = doorClosed ? 0 : -1.35;
    if (!this.isCaptured) {
      this.tribalCage.doorPivot.rotation.y = THREE.MathUtils.damp(
        this.tribalCage.doorPivot.rotation.y,
        targetDoorAngle,
        7,
        dt,
      );
    }

    const totalRaidLen = this.getRaidRouteTotalLength();
    if (doorClosed) {
      this.tribalRaidPhase = 'idle';
      this.tribalRaidProgress = 0;
      this.tribalRaidTimer = 42;
    } else if (this.isPlaying) {
      if (this.tribalRaidPhase === 'idle') {
        if (this.playerZ > 155 && this.tribalRaidTimer > 10) {
          this.tribalRaidTimer = 10;
        }
        this.tribalRaidTimer -= dt;
        if (this.tribalRaidTimer <= 0) {
          this.tribalRaidPhase = 'marching';
          this.tribalRaidProgress = 0;
          this.audio.playTribalAlert();
          this.callbacks.onToast('ആദിവാസികൾ നഗരത്തിലേക്ക് വരിവരിയായി വേട്ടയ്ക്കിറങ്ങി!');
        }
      } else if (this.tribalRaidPhase === 'marching') {
        this.tribalRaidProgress += dt * 13.5;
        if (this.tribalRaidProgress >= totalRaidLen) {
          this.tribalRaidProgress = totalRaidLen;
          this.tribalRaidPhase = 'hunting';
          this.tribalRaidTimer = 32;
        }
      } else if (this.tribalRaidPhase === 'hunting') {
        this.tribalRaidTimer -= dt;
        // Sweep back and forth gently along Main Ave near city pedestrians
        this.tribalRaidProgress = totalRaidLen - 28 + Math.sin(this.elapsedTotal * 0.24) * 28;
        if (this.tribalRaidTimer <= 0) {
          this.tribalRaidPhase = 'retreating';
          this.callbacks.onToast('ആദിവാസികൾ കാട്ടിലേക്ക് മടങ്ങുന്നു...');
        }
      } else if (this.tribalRaidPhase === 'retreating') {
        this.tribalRaidProgress -= dt * 15;
        if (this.tribalRaidProgress <= 0) {
          this.tribalRaidProgress = 0;
          this.tribalRaidPhase = 'idle';
          this.tribalRaidTimer = 48;
        }
      }
    }

    const isElevatedOrBoat =
      this.isGhost ||
      this.isCaptured ||
      this.inBungalow ||
      this.activeVehicleIdx !== null ||
      Boolean(this.activeBoatId) ||
      Boolean(this.perchedTree) ||
      this.isClimbing ||
      Boolean(this.currentTreehouse) ||
      Boolean(this.activeLadder);
    const isStealth =
      Boolean(this.currentGrassHut) ||
      this.posture === 'lie' ||
      this.posture === 'crouch' ||
      this.posture === 'sit';
    const sightRange = !this.isPlaying || isElevatedOrBoat ? 0 : isStealth ? 10 : 28;

    let alertCount = 0;
    let minDist = Infinity;
    this.activeRaiderPositions = [];

    this.tribalsDancing = doorClosed;
    if (doorClosed) {
      this.tribalDanceAngle += dt * 1.18;
    }

    let danceIdx = 0;
    for (let wi = 0; wi < this.tribalWarriors.length; wi++) {
      const w = this.tribalWarriors[wi];
      if (!w.alive) {
        w.respawnTimer -= dt;
        if (w.respawnTimer <= 0) {
          w.alive = true;
          w.hp = 2;
          w.x = w.homeX;
          w.z = w.homeZ;
          w.y = this.world.groundHeightAt(w.x, w.z);
          w.group.rotation.z = 0;
          w.group.visible = true;
          w.group.position.set(w.x, w.y, w.z);
        } else if (w.respawnTimer < 38) {
          w.group.visible = false;
        }
        continue;
      }

      if (w.shootCooldown > 0) w.shootCooldown -= dt;

      // When player (or friend) is captured inside the cage, tribes dance in a rotating circle around the cage!
      if (doorClosed) {
        const isInner = danceIdx % 2 === 0;
        const ringCount = Math.max(1, Math.ceil(this.tribalWarriors.length / 2));
        const ringSlot = Math.floor(danceIdx / 2);
        const radius = isInner ? 5.2 : 7.4;
        const dirSign = isInner ? 1 : -1;
        const angle = this.tribalDanceAngle * dirSign + (ringSlot / ringCount) * Math.PI * 2;
        const targetX = TRIBAL_ZONE.x + Math.cos(angle) * radius;
        const targetZ = TRIBAL_ZONE.z + Math.sin(angle) * radius;
        w.x = THREE.MathUtils.damp(w.x, targetX, 5.5, dt);
        w.z = THREE.MathUtils.damp(w.z, targetZ, 5.5, dt);
        w.dir = Math.atan2(TRIBAL_ZONE.x - w.x, TRIBAL_ZONE.z - w.z);
        w.phase += dt * 9.5;
        const bounce = Math.abs(Math.sin(w.phase + danceIdx * 0.5));
        const wave = Math.sin(w.phase * 1.1 + danceIdx);
        w.leftLeg.rotation.x = wave * 0.58;
        w.rightLeg.rotation.x = -wave * 0.58;
        w.leftArm.rotation.x = -2.45 + wave * 0.48;
        w.rightArm.rotation.x = -2.45 - wave * 0.48;
        w.y = this.world.groundHeightAt(w.x, w.z) + bounce * 0.42;
        w.group.position.set(w.x, w.y, w.z);
        w.group.rotation.y = w.dir;
        w.group.rotation.z = wave * 0.14;
        danceIdx++;
        continue;
      }

      w.group.rotation.z = THREE.MathUtils.damp(w.group.rotation.z, 0, 8, dt);

      const isRaider = wi < 8 && this.tribalRaidPhase !== 'idle';
      const distP = Math.hypot(this.playerX - w.x, this.playerZ - w.z);
      const distHome = Math.hypot(w.x - TRIBAL_ZONE.x, w.z - TRIBAL_ZONE.z);
      const spotted = sightRange > 0 && distP < sightRange && (isRaider || distHome < 46);

      if (isRaider) {
        this.activeRaiderPositions.push({ x: w.x, z: w.z });
      }

      if (spotted) {
        if (!w.alert && this.tribalAlertCooldown <= 0) {
          this.tribalAlertCooldown = 5.5;
          this.audio.playTribalAlert();
          this.callbacks.onToast('ആദിവാസികൾ കണ്ടു! വില്ലും അമ്പുമായി വരുന്നു — ഓടി രക്ഷപ്പെടൂ!');
        }
        w.alert = true;
        alertCount++;
        if (distP < minDist) minDist = distP;

        const targetAngle = Math.atan2(this.playerX - w.x, this.playerZ - w.z);
        w.dir = targetAngle;

        // Fire bow & arrow from medium range
        if (distP > 4.5 && distP < 25 && w.shootCooldown <= 0) {
          w.shootCooldown = 2.6 + Math.random() * 1.4;
          const arrowMesh = createArrowMesh();
          arrowMesh.position.set(w.x, w.y + 1.25, w.z);
          const aimX = this.playerX - w.x;
          const aimY = (this.playerY + 1.05) - (w.y + 1.25) + 0.55;
          const aimZ = this.playerZ - w.z;
          const vel = new THREE.Vector3(aimX, aimY, aimZ).normalize().multiplyScalar(28);
          arrowMesh.lookAt(w.x + vel.x, w.y + 1.25 + vel.y, w.z + vel.z);
          this.scene.add(arrowMesh);
          this.arrows.push({ mesh: arrowMesh, vel, life: 1.8 });
          this.audio.playBowShoot();
        }

        // Capture player & lock in bamboo cage!
        if (distP < 2.6 && !this.isCaptured && !this.isGhost && !this.currentGrassHut) {
          this.isCaptured = true;
          this.cageProgress = 0;
          this.autoWalk = false;
          this.setPosture('stand', true);
          this.playerX = TRIBAL_ZONE.x;
          this.playerZ = TRIBAL_ZONE.z;
          this.playerY = this.world.groundHeightAt(TRIBAL_ZONE.x, TRIBAL_ZONE.z);
          this.audio.playCageLock();
          this.callbacks.onToast('ആദിവാസികൾ പിടികൂടി കൂട്ടിലിട്ടു! പുറത്ത് വട്ടത്തിൽ ഡാൻസ് കളിക്കുന്നു!');
        } else {
          const speed = 6.2;
          const nx = THREE.MathUtils.clamp(w.x + Math.sin(w.dir) * speed * dt, -170, 170);
          const nz = THREE.MathUtils.clamp(w.z + Math.cos(w.dir) * speed * dt, WATERFALL_Z + 18, 345);
          const rx = riverCenterXAt(nz);
          const onBridge = Math.abs(nz - 248) < 6.8 && Math.abs(nx) < 22;
          if (onBridge || Math.abs(nx - rx) > RIVER_HALF_WIDTH + 2.5) {
            w.x = nx;
            w.z = nz;
          }
          w.phase += dt * 11;
          const sw = Math.sin(w.phase) * 0.55;
          w.leftLeg.rotation.x = sw;
          w.rightLeg.rotation.x = -sw;
          w.rightArm.rotation.x = -1.2;
          w.leftArm.rotation.x = -1.35;
        }
      } else if (isRaider) {
        // March in a disciplined single/double-file line (വരി വരിയായി) along the raid route over the bridge into the city!
        w.alert = false;
        const slotDist = Math.max(0, this.tribalRaidProgress - wi * 3.1);
        const pt = this.sampleRaidRoute(slotDist);
        const sideOffset = wi % 2 === 0 ? -0.48 : 0.48;
        const targetX = pt.x - pt.tz * sideOffset;
        const targetZ = pt.z + pt.tx * sideOffset;
        const dx = targetX - w.x;
        const dz = targetZ - w.z;
        const dTarget = Math.hypot(dx, dz);
        if (dTarget > 0.25) {
          const marchSpeed = Math.min(18, dTarget * 2.8 + 4.5);
          w.x += (dx / dTarget) * Math.min(dTarget, marchSpeed * dt);
          w.z += (dz / dTarget) * Math.min(dTarget, marchSpeed * dt);
          w.dir = Math.atan2(dx, dz);
        } else {
          const rev = this.tribalRaidPhase === 'retreating' ? -1 : 1;
          w.dir = Math.atan2(pt.tx * rev, pt.tz * rev);
        }
        w.phase += dt * 9.2;
        const sw = Math.sin(w.phase + wi * 0.4) * 0.46;
        w.leftLeg.rotation.x = sw;
        w.rightLeg.rotation.x = -sw;
        w.rightArm.rotation.x = -sw * 0.5;
        w.leftArm.rotation.x = -1.18;
      } else {
        w.alert = false;
        const dHome = Math.hypot(w.homeX - w.x, w.homeZ - w.z);
        if (dHome > 4.2) {
          w.dir = Math.atan2(w.homeX - w.x, w.homeZ - w.z);
        } else if (Math.random() < dt * 0.5) {
          w.dir += (Math.random() - 0.5) * 1.6;
        }
        const speed = 2.4;
        w.x += Math.sin(w.dir) * speed * dt;
        w.z += Math.cos(w.dir) * speed * dt;
        w.phase += dt * 5.2;
        const sw = Math.sin(w.phase) * 0.28;
        w.leftLeg.rotation.x = sw;
        w.rightLeg.rotation.x = -sw;
        w.rightArm.rotation.x = -sw * 0.35;
        w.leftArm.rotation.x = -1.05;
      }

      const groundY = this.world.groundHeightAt(w.x, w.z);
      const onBridgeDeck = Math.abs(w.x) < 20 && Math.abs(w.z - 248) < 7.5;
      w.y = onBridgeDeck ? Math.max(groundY, 0.85 + 0.56) : groundY;
      w.group.position.set(w.x, w.y, w.z);
      w.group.rotation.y = w.dir;
    }

    this.tribalAlert =
      alertCount > 0
        ? {
            distance: Math.round(minDist),
            count: alertCount,
            isHidingSafe: isElevatedOrBoat || Boolean(this.currentGrassHut),
          }
        : null;

    // Dispatch 3 Kerala Police patrol jeeps & 39 officers whenever tribal raiders enter the city!
    if (this.police) {
      const floodH = this.tsunami.floodMesh.visible ? this.floodLevel : -10;
      const pRes = updatePoliceResponse(
        this.police,
        dt,
        this.elapsedTotal,
        this.tribalRaidPhase,
        this.activeRaiderPositions,
        (x, z) => this.world.groundHeightAt(x, z),
        floodH,
      );
      if (pRes.justDispatched) {
        this.audio.playPoliceSiren();
        this.speakDialogue(
          'പോലീസ്',
          'ആദിവാസികൾ നാട്ടിലിറങ്ങി! പോലീസ് വണ്ടികളിൽ 39 പോലീസുകാർ എത്തി — കാട്ടിലേക്ക് ഓടിക്കൂ!',
          'system',
          5.6,
          0.92,
        );
      }
      if (pRes.shouldForceRetreat && (this.tribalRaidPhase === 'marching' || this.tribalRaidPhase === 'hunting')) {
        this.tribalRaidPhase = 'retreating';
        this.speakDialogue(
          'പോലീസ്',
          '39 പോലീസുകാർ ആദിവാസികളെ കാട്ടിലേക്ക് ഓടിച്ചു വിട്ടു! നഗരം സുരക്ഷിതം!',
          'system',
          5.2,
          0.92,
        );
      }
    }
  }

  private updateGiantMan(dt: number) {
    if (!this.isPlaying) {
      this.giantRig.group.visible = false;
      return;
    }

    if (this.giantStaggerTimer > 0) {
      this.giantStaggerTimer -= dt;
    }

    if (this.giantPhase === 'hidden') {
      this.giantPhaseTimer -= dt;
      this.giantRig.group.visible = false;
      if (this.giantPhaseTimer <= 0) {
        const ang = Math.random() * Math.PI * 2;
        const spawnR = 64;
        let sx = THREE.MathUtils.clamp(this.playerX + Math.cos(ang) * spawnR, -162, 162);
        const sz = THREE.MathUtils.clamp(this.playerZ + Math.sin(ang) * spawnR, WATERFALL_Z + 22, 162);
        const rx = riverCenterXAt(sz);
        if (Math.abs(sx - rx) < RIVER_HALF_WIDTH + 6) {
          sx = rx + (sx >= rx ? RIVER_HALF_WIDTH + 9 : -(RIVER_HALF_WIDTH + 9));
        }
        this.giantSpawnPos = { x: sx, z: sz };
        this.giantX = sx;
        this.giantZ = sz;
        this.giantY = this.world.groundHeightAt(sx, sz);
        this.giantSearchCenter = { x: this.playerX, z: this.playerZ };
        this.giantPhase = 'approaching';
        this.giantPhaseTimer = 14;
        this.giantHits = 0;
        this.giantRig.group.visible = true;
        this.audio.playGiantRoar();
        this.callbacks.onToast('വലിയ മനുഷ്യൻ കാട്ടിൽ നിന്ന് വരുന്നു! ഇരിക്കുകയോ കിടക്കുകയോ മരത്തിൽ കയറുകയോ ചെയ്ത് ഒളിക്കൂ!');
      }
      return;
    }

    const distToPlayer = Math.hypot(this.playerX - this.giantX, this.playerZ - this.giantZ);
    const isHidden = this.isPlayerHiddenFromGiant();
    let moveTargetX = this.giantX;
    let moveTargetZ = this.giantZ;
    let speed = 0;

    if (this.giantPhase === 'approaching') {
      this.giantPhaseTimer -= dt;
      moveTargetX = this.giantSearchCenter.x;
      moveTargetZ = this.giantSearchCenter.z;
      speed = 6.0;
      if (!isHidden && distToPlayer < 32 && !this.activeBoatId) {
        this.giantPhase = 'chasing';
        this.giantPhaseTimer = 12;
        this.audio.playGiantRoar();
        this.callbacks.onToast('വലിയ മനുഷ്യൻ നിങ്ങളെ കണ്ടു! ഓടൂ അല്ലെങ്കിൽ ഒളിക്കൂ!');
      } else if (Math.hypot(moveTargetX - this.giantX, moveTargetZ - this.giantZ) < 8 || this.giantPhaseTimer <= 0) {
        this.giantPhase = 'searching';
        this.giantPhaseTimer = 5.5;
        this.callbacks.onToast('വലിയ മനുഷ്യൻ ചുറ്റും തിരയുന്നു... അനങ്ങാതെ ഒളിച്ചിരിക്കൂ!');
      }
    } else if (this.giantPhase === 'searching') {
      this.giantPhaseTimer -= dt;
      this.giantRig.head.rotation.y = Math.sin(this.elapsedTotal * 2.4) * 0.72;
      if (!isHidden && distToPlayer < 26 && !this.activeBoatId) {
        this.giantPhase = 'chasing';
        this.giantPhaseTimer = 12;
        this.audio.playGiantRoar();
        this.callbacks.onToast('വലിയ മനുഷ്യൻ നിങ്ങളെ കണ്ടുപിടിച്ചു! ഓടൂ!');
      } else if (this.giantPhaseTimer <= 0) {
        this.giantPhase = 'returning';
        this.giantPhaseTimer = 14;
        this.callbacks.onToast('ഒളിച്ചിരുന്നതിനാൽ വലിയ മനുഷ്യൻ തിരികെ പോകുന്നു!');
      }
    } else if (this.giantPhase === 'chasing') {
      this.giantPhaseTimer -= dt;
      moveTargetX = this.playerX;
      moveTargetZ = this.playerZ;
      speed = this.giantStaggerTimer > 0 ? 1.8 : 9.4;

      if (isHidden && distToPlayer > 18) {
        this.giantPhase = 'searching';
        this.giantPhaseTimer = 4.5;
        this.callbacks.onToast('നിങ്ങൾ ഒളിച്ചു! വലിയ മനുഷ്യൻ തിരയുന്നു...');
      } else if (this.isGhost || this.activeBoatId || this.giantPhaseTimer <= 0) {
        this.giantPhase = 'returning';
        this.giantPhaseTimer = 14;
        this.callbacks.onToast('വലിയ മനുഷ്യൻ തിരികെ കാട്ടിലേക്ക് മടങ്ങുന്നു.');
      } else if (distToPlayer < 3.6 && !isHidden && !this.isGhost && !this.activeBoatId) {
        // Giant Man catches and eats the player -> player becomes Ghost!
        this.audio.playGiantEat();
        this.giantRig.rightArm.rotation.x = -2.2;
        this.giantPhase = 'returning';
        this.giantPhaseTimer = 12;
        this.enterGhostMode('വലിയ മനുഷ്യൻ നിങ്ങളെ പിടിച്ചു തിന്നു! നിങ്ങൾ പ്രേതമായി!');
      }
    } else if (this.giantPhase === 'returning') {
      this.giantPhaseTimer -= dt;
      moveTargetX = this.giantSpawnPos.x;
      moveTargetZ = this.giantSpawnPos.z;
      speed = 7.4;
      if (Math.hypot(moveTargetX - this.giantX, moveTargetZ - this.giantZ) < 6 || this.giantPhaseTimer <= 0) {
        this.giantPhase = 'hidden';
        this.giantPhaseTimer = 34;
        this.giantRig.group.visible = false;
        return;
      }
    }

    if (speed > 0.1) {
      const dx = moveTargetX - this.giantX;
      const dz = moveTargetZ - this.giantZ;
      const d = Math.hypot(dx, dz);
      if (d > 0.2) {
        this.giantRotY = Math.atan2(dx, dz);
        this.giantX = THREE.MathUtils.clamp(this.giantX + (dx / d) * speed * dt, -172, 172);
        this.giantZ = THREE.MathUtils.clamp(this.giantZ + (dz / d) * speed * dt, WATERFALL_Z + 14, 172);
      }
      this.giantWalkPhase += dt * (speed * 0.92);
      const sw = Math.sin(this.giantWalkPhase);
      if ((sw >= 0 && this.giantStompSign < 0) || (sw < 0 && this.giantStompSign >= 0)) {
        this.giantStompSign = sw >= 0 ? 1 : -1;
        this.audio.playGiantStomp(distToPlayer);
      }
      this.giantRig.leftLeg.rotation.x = sw * 0.56;
      this.giantRig.rightLeg.rotation.x = -sw * 0.56;
      this.giantRig.leftArm.rotation.x = -sw * 0.45;
      this.giantRig.rightArm.rotation.x = this.giantPhase === 'chasing' ? -0.95 + sw * 0.5 : sw * 0.45;
      this.giantRig.head.rotation.y = THREE.MathUtils.damp(this.giantRig.head.rotation.y, 0, 6, dt);
    } else {
      this.giantRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.giantRig.leftLeg.rotation.x, 0, 6, dt);
      this.giantRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.giantRig.rightLeg.rotation.x, 0, 6, dt);
      this.giantRig.leftArm.rotation.x = THREE.MathUtils.damp(this.giantRig.leftArm.rotation.x, 0, 6, dt);
      this.giantRig.rightArm.rotation.x = THREE.MathUtils.damp(this.giantRig.rightArm.rotation.x, -0.3, 6, dt);
    }

    this.giantY = Math.max(WATER_LEVEL, this.world.groundHeightAt(this.giantX, this.giantZ));
    this.giantRig.group.position.set(this.giantX, this.giantY, this.giantZ);
    this.giantRig.group.rotation.y = this.giantRotY;
  }

  private updateRemotePlayers(dt: number) {
    const now = Date.now();
    this.remotePlayers.forEach((rp) => {
      const prevX = rp.rig.group.position.x;
      const prevZ = rp.rig.group.position.z;
      const posture = rp.state.posture ?? 'stand';
      const isGhost = Boolean(rp.state.isGhost);

      rp.rig.group.position.x = THREE.MathUtils.damp(prevX, rp.targetX, 10, dt);
      const targetVisualY = isGhost
        ? rp.targetY + Math.sin(this.elapsedTotal * 3 + prevX) * 0.28
        : posture === 'sit'
          ? rp.targetY - 0.78
          : posture === 'lie'
            ? rp.targetY + 0.34
            : rp.targetY;
      rp.rig.group.position.y = THREE.MathUtils.damp(rp.rig.group.position.y, targetVisualY, 10, dt);
      rp.rig.group.position.z = THREE.MathUtils.damp(prevZ, rp.targetZ, 10, dt);
      rp.rig.group.rotation.y = THREE.MathUtils.damp(rp.rig.group.rotation.y, rp.targetRotY, 10, dt);
      rp.rig.group.rotation.x = THREE.MathUtils.damp(
        rp.rig.group.rotation.x,
        !isGhost && posture === 'lie' ? -Math.PI / 2 : 0,
        10,
        dt,
      );
      rp.rig.group.scale.y = !isGhost && posture === 'crouch' ? 0.72 : 1.0;

      const moved = Math.hypot(rp.rig.group.position.x - prevX, rp.rig.group.position.z - prevZ);
      if (isGhost) {
        rp.rig.leftLeg.rotation.x = 0.25 + Math.sin(this.elapsedTotal * 3) * 0.14;
        rp.rig.rightLeg.rotation.x = 0.25 - Math.sin(this.elapsedTotal * 3) * 0.14;
        rp.rig.leftArm.rotation.x = -0.75 + Math.sin(this.elapsedTotal * 2.5) * 0.2;
        rp.rig.rightArm.rotation.x = -0.75 - Math.sin(this.elapsedTotal * 2.5) * 0.2;
      } else if (posture === 'sit' && !rp.state.inBoat) {
        rp.rig.leftLeg.rotation.x = -1.48;
        rp.rig.rightLeg.rotation.x = -1.48;
        rp.rig.leftArm.rotation.x = -0.35;
        rp.rig.rightArm.rotation.x = -0.45;
      } else if (posture === 'lie' && !rp.state.inBoat) {
        const crawl = moved > 0.008 ? Math.sin(this.elapsedTotal * 9) * 0.32 : 0;
        rp.rig.leftLeg.rotation.x = crawl;
        rp.rig.rightLeg.rotation.x = -crawl;
        rp.rig.leftArm.rotation.x = -1.2 + crawl;
        rp.rig.rightArm.rotation.x = -1.2 - crawl;
      } else if (moved > 0.01 && !rp.state.inBoat) {
        rp.walkPhase += dt * 10;
        const sw = Math.sin(rp.walkPhase) * 0.52;
        rp.rig.leftLeg.rotation.x = sw;
        rp.rig.rightLeg.rotation.x = -sw;
        rp.rig.leftArm.rotation.x = -sw * 0.7;
        rp.rig.rightArm.rotation.x = sw * 0.7;
      } else {
        rp.rig.leftLeg.rotation.x = THREE.MathUtils.damp(rp.rig.leftLeg.rotation.x, 0, 8, dt);
        rp.rig.rightLeg.rotation.x = THREE.MathUtils.damp(rp.rig.rightLeg.rotation.x, 0, 8, dt);
        rp.rig.leftArm.rotation.x = THREE.MathUtils.damp(rp.rig.leftArm.rotation.x, 0, 8, dt);
        rp.rig.rightArm.rotation.x = THREE.MathUtils.damp(rp.rig.rightArm.rotation.x, 0, 8, dt);
      }

      if (rp.rig.signalSprite && rp.state.signalAt && now - rp.state.signalAt > 4500) {
        rp.rig.group.remove(rp.rig.signalSprite);
        rp.rig.signalSprite = undefined;
      }
    });
  }

  private updatePlayer(dt: number) {
    if (this.knockedOut) return;

    // Continuous camera turn via Q/E-like on-screen buttons or keyboard Q
    if (this.turnInput !== 0) {
      this.cameraYaw -= this.turnInput * 1.9 * this.lookSensitivity * dt;
    } else if (this.keys.has('KeyQ')) {
      this.cameraYaw += 1.8 * this.lookSensitivity * dt;
    }

    let inputF = this.joyForward;
    let inputR = this.joyRight;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) {
      inputF -= 1;
      if (this.autoWalk) this.autoWalk = false;
    }
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputR -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputR += 1;
    if (this.autoWalk && inputF === 0) inputF = 1;

    _forward.set(-Math.sin(this.cameraYaw), 0, -Math.cos(this.cameraYaw));
    _right.set(Math.cos(this.cameraYaw), 0, -Math.sin(this.cameraYaw));
    _moveDir.set(0, 0, 0).addScaledVector(_forward, inputF).addScaledVector(_right, inputR);

    const isMoving = _moveDir.lengthSq() > 0.01;
    const wantsSprint =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.sprintHeld) &&
      isMoving;
    if (wantsSprint && this.posture !== 'stand') {
      this.setPosture('stand', true);
    }
    const isSprinting = wantsSprint && this.stamina > 2 && !this.activeBoatId && !this.isGhost;

    if (isSprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 22);
    } else {
      const staminaGain = this.lyingOnBed ? 36 : this.posture === 'sit' || this.posture === 'lie' ? 28 : 16;
      this.stamina = Math.min(100, this.stamina + dt * staminaGain);
    }

    if ((this.posture === 'sit' || this.posture === 'lie') && !this.isGhost && this.health < 100 && this.health > 0) {
      const healRate = this.lyingOnBed ? 6.5 : this.sittingOnChair ? 4.2 : this.posture === 'lie' ? 3.5 : 2.5;
      this.health = Math.min(100, this.health + dt * healRate);
    }

    const rawSpeed = this.isGhost
      ? 13.5
      : this.activeBoatId
        ? 13.5
        : this.posture === 'lie'
          ? 2.2
          : this.posture === 'sit'
            ? 1.9
            : this.posture === 'crouch'
              ? 4.4
              : isSprinting
                ? 12.2
                : 7.6;
    const baseSpeed = rawSpeed * this.moveSpeedScale;

    if (this.isGhost) {
      // Translucent floating Ghost mode (dead player can fly freely around friends!)
      this.isSwimming = false;
      this.swimRipple.visible = false;
      if (isMoving) {
        _moveDir.normalize();
        this.playerX = THREE.MathUtils.clamp(this.playerX + _moveDir.x * baseSpeed * dt, -174, 174);
        this.playerZ = THREE.MathUtils.clamp(this.playerZ + _moveDir.z * baseSpeed * dt, WATERFALL_Z + 12, 174);
        this.playerRotY = Math.atan2(_moveDir.x, _moveDir.z);
      }
      if (this.keys.has('Space')) {
        this.playerY = Math.min(34, this.playerY + 9 * dt);
      } else if (this.keys.has('KeyC') || this.keys.has('KeyZ')) {
        this.playerY = Math.max(this.surfaceHeightAt(this.playerX, this.playerZ) + 0.5, this.playerY - 9 * dt);
      } else {
        const minHover = Math.max(WATER_LEVEL + 0.9, this.surfaceHeightAt(this.playerX, this.playerZ) + 0.9);
        if (this.playerY < minHover) {
          this.playerY = THREE.MathUtils.damp(this.playerY, minHover, 6, dt);
        } else if (this.playerVelY !== 0) {
          this.playerY = Math.min(34, this.playerY + this.playerVelY * dt);
          this.playerVelY = THREE.MathUtils.damp(this.playerVelY, 0, 5, dt);
        }
      }
      this.playerRig.group.rotation.x = 0.14;
      this.playerRig.leftLeg.rotation.x = 0.25 + Math.sin(this.elapsedTotal * 3) * 0.15;
      this.playerRig.rightLeg.rotation.x = 0.25 - Math.sin(this.elapsedTotal * 3) * 0.15;
      this.playerRig.leftArm.rotation.x = -0.75 + Math.sin(this.elapsedTotal * 2.4) * 0.2;
      this.playerRig.rightArm.rotation.x = -0.75 - Math.sin(this.elapsedTotal * 2.4) * 0.2;
      this.playerRig.group.position.set(
        this.playerX,
        this.playerY + Math.sin(this.elapsedTotal * 2.8) * 0.24,
        this.playerZ,
      );
      this.playerRig.group.rotation.y = this.playerRotY;
    } else if (this.activeVehicleIdx !== null && this.city.vehicles[this.activeVehicleIdx]) {
      // Driving Bus, Car, Auto-Rickshaw or Motorbike!
      const v = this.city.vehicles[this.activeVehicleIdx];
      this.isSwimming = false;
      this.swimRipple.visible = false;
      const maxSpeed = v.kind === 'bike' ? 28 : v.kind === 'car' ? 26 : v.kind === 'bus' ? 20 : 19;
      const accel = v.kind === 'bike' ? 24 : v.kind === 'car' ? 20 : 14;
      if (Math.abs(inputF) > 0.05) {
        this.vehicleSpeed = THREE.MathUtils.clamp(this.vehicleSpeed + inputF * accel * dt, -maxSpeed * 0.45, maxSpeed);
      } else {
        this.vehicleSpeed = THREE.MathUtils.damp(this.vehicleSpeed, 0, 2.8, dt);
      }

      if (Math.abs(this.vehicleSpeed) > 0.35 && Math.abs(inputR) > 0.05) {
        const steerSign = this.vehicleSpeed >= 0 ? -1 : 1;
        const turnRate = v.kind === 'bus' ? 1.45 : v.kind === 'auto' ? 2.4 : 2.05;
        v.group.rotation.y += inputR * steerSign * turnRate * dt;
      }

      const fwdX = Math.sin(v.group.rotation.y);
      const fwdZ = Math.cos(v.group.rotation.y);
      let nx = THREE.MathUtils.clamp(v.group.position.x + fwdX * this.vehicleSpeed * dt, -158, 158);
      let nz = THREE.MathUtils.clamp(v.group.position.z + fwdZ * this.vehicleSpeed * dt, WATERFALL_Z + 18, CITY_END_Z - 6);

      // Gentle collision check with city buildings so vehicles don't clip through walls
      const vr = v.kind === 'bus' ? 1.45 : v.kind === 'car' ? 1.15 : 0.78;
      let hitWall = false;
      if (nz > 180) {
        for (const wb of this.city.wallColliders) {
          if (nx > wb.minX - vr && nx < wb.maxX + vr && nz > wb.minZ - vr && nz < wb.maxZ + vr) {
            hitWall = true;
            break;
          }
        }
      }
      if (hitWall) {
        const impact = Math.min(1.0, Math.abs(this.vehicleSpeed) / 14);
        v.joltPitchVel = (v.joltPitchVel ?? 0) + (this.vehicleSpeed >= 0 ? -3.4 : 3.4) * (0.45 + impact);
        v.joltRollVel = (v.joltRollVel ?? 0) + (Math.random() - 0.5) * 3.8 * (0.45 + impact);
        this.cameraShake = Math.max(this.cameraShake, 0.22 + impact * 0.28);
        this.vehicleSpeed = -this.vehicleSpeed * 0.28;
        nx = v.group.position.x;
        nz = v.group.position.z;
      }

      // Vehicle-to-vehicle collision shake, bounce & horn feedback (വണ്ടികൾ കൂട്ടി ഇടിച്ചാൽ ഇളകണം!)
      for (let j = 0; j < this.city.vehicles.length; j++) {
        if (j === this.activeVehicleIdx) continue;
        const other = this.city.vehicles[j];
        const dx = nx - other.group.position.x;
        const dz = nz - other.group.position.z;
        const dist = Math.hypot(dx, dz);
        const minHitDist = Math.max(1.85, (v.halfLen + other.halfLen) * 0.56);
        if (dist < minHitDist && dist > 0.001) {
          const ux = dx / dist;
          const uz = dz / dist;
          const overlap = minHitDist - dist;
          const impactPower = Math.min(1.2, Math.abs(this.vehicleSpeed) / 12 + 0.35);

          // Recoil & separate vehicles cleanly
          nx = THREE.MathUtils.clamp(nx + ux * overlap * 0.65, -158, 158);
          nz = THREE.MathUtils.clamp(nz + uz * overlap * 0.65, WATERFALL_Z + 18, CITY_END_Z - 6);
          if (!other.drivenByPlayer && !other.parkedByPlayer) {
            other.currentSpeed = Math.max(-2.5, other.currentSpeed * 0.25);
          }

          // Realistic pitch/roll shake impulse on BOTH vehicles!
          const sideSign = Math.sin(v.group.rotation.y) * uz - Math.cos(v.group.rotation.y) * ux >= 0 ? 1 : -1;
          v.joltPitchVel = (v.joltPitchVel ?? 0) + (this.vehicleSpeed >= 0 ? -4.2 : 4.2) * impactPower;
          v.joltRollVel = (v.joltRollVel ?? 0) + sideSign * 4.8 * impactPower;

          other.joltPitchVel = (other.joltPitchVel ?? 0) + (uz >= 0 ? -4.6 : 4.6) * impactPower;
          other.joltRollVel = (other.joltRollVel ?? 0) - sideSign * 5.6 * impactPower;

          this.vehicleSpeed = -this.vehicleSpeed * 0.32;
          this.cameraShake = Math.max(this.cameraShake, 0.32 + impactPower * 0.26);
          if (this.hornCooldown <= 0) {
            this.audio.playVehicleHorn();
            this.hornCooldown = 1.4;
          }
          break;
        }
      }

      // Strong muddy tsunami current also pushes driven vehicle slightly inland!
      const inDeepFloodDrive = this.tsunami.floodMesh.visible && this.floodLevel > 1.35;
      if (inDeepFloodDrive) {
        nz = THREE.MathUtils.clamp(nz - dt * 2.8, WATERFALL_Z + 18, CITY_END_Z - 6);
      }

      const onBridge = Math.abs(nx) < 18.5 && (Math.abs(nz - 248) < 6.8 || Math.abs(nz - 308) < 6.8);
      const baseSurface = Math.max(0.93, this.world.groundHeightAt(nx, nz) + 0.08);
      const roadY = onBridge ? 1.41 : nz >= CITY_START_Z - 4 ? 0.93 : baseSurface;
      const vy = inDeepFloodDrive ? Math.max(roadY, this.floodLevel - 0.16 + Math.sin(this.elapsedTotal * 3.1) * 0.22) : roadY;
      v.group.position.set(nx, vy, nz);
      v.group.rotation.x = (v.joltPitch ?? 0) + (inDeepFloodDrive ? Math.cos(this.elapsedTotal * 2.3) * 0.09 : 0);
      v.group.rotation.z = (v.joltRoll ?? 0) + (inDeepFloodDrive ? Math.sin(this.elapsedTotal * 2.7) * 0.11 : 0);
      for (let w = 0; w < v.wheels.length; w++) {
        v.wheels[w].rotation.x += this.vehicleSpeed * dt * 1.9;
      }

      this.playerX = nx;
      this.playerZ = nz;
      this.playerY = vy;
      this.playerRotY = v.group.rotation.y;
      // Smoothly trail camera behind vehicle heading
      const targetYaw = v.group.rotation.y + Math.PI;
      let yawDiff = targetYaw - this.cameraYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.cameraYaw += yawDiff * Math.min(1, dt * 3.8);
      this.playerRig.group.visible = false;
    } else if (this.onRescueLog) {
      // Steering the floating wooden rescue log across the tsunami floodwater!
      this.isSwimming = false;
      this.swimRipple.visible = false;
      this.isGrounded = true;
      const logSpeed = 11.2 * this.moveSpeedScale;
      if (isMoving) {
        _moveDir.normalize();
        const targetRot = Math.atan2(_moveDir.x, _moveDir.z);
        let diff = targetRot - this.rescueLog.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.rescueLog.rotY += diff * Math.min(1, dt * 4.5);
        this.rescueLog.velX = THREE.MathUtils.damp(this.rescueLog.velX, _moveDir.x * logSpeed, 5, dt);
        this.rescueLog.velZ = THREE.MathUtils.damp(this.rescueLog.velZ, _moveDir.z * logSpeed, 5, dt);
        this.audio.playSplash();
      } else {
        this.rescueLog.velX = THREE.MathUtils.damp(this.rescueLog.velX, 0, 2.4, dt);
        this.rescueLog.velZ = THREE.MathUtils.damp(this.rescueLog.velZ, 0, 2.4, dt);
      }
      this.rescueLog.x = THREE.MathUtils.clamp(this.rescueLog.x + this.rescueLog.velX * dt, -145, 145);
      this.rescueLog.z = THREE.MathUtils.clamp(this.rescueLog.z + this.rescueLog.velZ * dt, 90, SEA_START_Z + 12);
      const bob = Math.sin(this.elapsedTotal * 2.6 + this.rescueLog.x * 0.1) * 0.14;
      const waterY = Math.max(this.surfaceHeightAt(this.rescueLog.x, this.rescueLog.z) + 0.12, this.floodLevel + 0.08);
      this.rescueLog.y = waterY + bob;
      this.rescueLog.group.position.set(this.rescueLog.x, this.rescueLog.y, this.rescueLog.z);
      this.rescueLog.group.rotation.y = this.rescueLog.rotY;
      this.rescueLog.group.rotation.z = Math.sin(this.elapsedTotal * 2.1) * 0.055 + inputR * 0.07;
      this.rescueLog.group.rotation.x = Math.cos(this.elapsedTotal * 1.9) * 0.04;

      // Player seated/balancing on the front of the floating log
      this.playerX = this.rescueLog.x + Math.sin(this.rescueLog.rotY) * 0.45;
      this.playerZ = this.rescueLog.z + Math.cos(this.rescueLog.rotY) * 0.45;
      this.playerY = this.rescueLog.y + 0.65;
      this.playerRotY = this.rescueLog.rotY;
      this.playerRig.group.visible = true;
      this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerRig.group.rotation.y = this.playerRotY;
      this.playerRig.group.rotation.z = this.rescueLog.group.rotation.z * 0.6;
      this.playerRig.leftLeg.rotation.x = -1.2;
      this.playerRig.rightLeg.rotation.x = -1.2;
      if (this.heroReachTimer > 0) {
        this.playerRig.rightArm.rotation.x = -1.95;
        this.playerRig.leftArm.rotation.x = -1.95;
      } else {
        this.playerRig.leftArm.rotation.x = -0.85 + Math.sin(this.elapsedTotal * 3.8) * (isMoving ? 0.45 : 0.08);
        this.playerRig.rightArm.rotation.x = -0.85 - Math.sin(this.elapsedTotal * 3.8) * (isMoving ? 0.45 : 0.08);
      }
    } else if (this.activeBoatId) {
      const canoe = this.canoes.get(this.activeBoatId);
      if (canoe) {
        let bx = canoe.mesh.position.x;
        let bz = canoe.mesh.position.z;

        if (isMoving) {
          _moveDir.normalize();
          bx += _moveDir.x * baseSpeed * dt;
          bz += _moveDir.z * baseSpeed * dt;
          canoe.mesh.rotation.y = Math.atan2(_moveDir.x, _moveDir.z);
          this.audio.playFootstep(true);
        } else {
          // Gentle downstream river current drift
          bz += 0.75 * dt;
        }

        // Keep canoe inside the curved flowing river channel (extended into City too)
        bz = THREE.MathUtils.clamp(bz, WATERFALL_Z + 12, CITY_END_Z - 6);
        const rx = riverCenterXAt(bz);
        bx = THREE.MathUtils.clamp(bx, rx - (RIVER_HALF_WIDTH - 2.6), rx + (RIVER_HALF_WIDTH - 2.6));

        canoe.mesh.position.x = bx;
        canoe.mesh.position.z = bz;
        canoe.state.x = bx;
        canoe.state.z = bz;
        canoe.state.rotY = canoe.mesh.rotation.y;

        this.isSwimming = false;
        this.swimRipple.visible = false;
        this.playerRig.group.rotation.x = 0;
        this.playerX = bx;
        this.playerZ = bz;
        this.playerY = WATER_LEVEL + 0.55;
        this.playerRotY = canoe.mesh.rotation.y;
        this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
        this.playerRig.group.rotation.y = this.playerRotY;

        // Seated rowing pose
        this.playerRig.leftLeg.rotation.x = -1.2;
        this.playerRig.rightLeg.rotation.x = -1.2;
        const paddleSwing = isMoving ? Math.sin(this.elapsedTotal * 6) * 0.45 : 0;
        this.playerRig.leftArm.rotation.x = -0.6 + paddleSwing;
        this.playerRig.rightArm.rotation.x = this.gunAimTimer > 0 ? -1.48 - this.gunRecoil * 0.25 : -0.6 - paddleSwing;
      }
    } else if (this.activeLadder) {
      // Climbing bamboo ladder up/down an Erumaadam treehouse!
      const th = this.activeLadder;
      this.isSwimming = false;
      this.swimRipple.visible = false;
      this.playerRig.group.rotation.x = 0;

      const climbSpeed = (isSprinting ? 8.4 : 5.8) * this.moveSpeedScale;
      if (Math.abs(inputF) > 0.05) {
        this.playerY += inputF * climbSpeed * dt;
        this.climbPhase += dt * Math.abs(inputF) * 11;
        this.audio.playFootstep(false);
      }

      this.playerX = th.ladderX;
      this.playerZ = th.ladderZ + 0.36;
      this.playerRotY = Math.PI;
      this.playerVelY = 0;
      this.isGrounded = true;

      const cl = Math.sin(this.climbPhase);
      this.playerRig.leftArm.rotation.x = -2.2 + cl * 0.55;
      this.playerRig.rightArm.rotation.x = this.gunAimTimer > 0 ? -1.48 - this.gunRecoil * 0.25 : -2.2 - cl * 0.55;
      this.playerRig.leftLeg.rotation.x = -0.45 - cl * 0.4;
      this.playerRig.rightLeg.rotation.x = -0.45 + cl * 0.4;

      if (this.playerY >= th.platformY) {
        this.playerY = th.platformY;
        this.playerX = th.x;
        this.playerZ = th.z + 2.05;
        this.currentTreehouse = th;
        this.activeLadder = null;
        this.callbacks.onToast('ഏറുമാടത്തിൽ എത്തി! കസേരയിലോ കട്ടിലിലോ വിശ്രമിക്കാം.');
      } else if (this.playerY <= th.baseY + 0.2 && inputF < -0.05) {
        this.activeLadder = null;
        this.currentTreehouse = null;
        this.playerX = th.ladderX;
        this.playerZ = th.ladderZ + 0.95;
        this.playerY = this.surfaceHeightAt(this.playerX, this.playerZ);
      }

      this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerRig.group.rotation.y = this.playerRotY;
    } else if (this.isClimbing && this.climbingTree) {
      // Climbing up/down giant jungle trees & coconut palms!
      const tree = this.climbingTree;
      this.isSwimming = false;
      this.swimRipple.visible = false;
      this.playerRig.group.rotation.x = 0;

      const climbSpeed = (isSprinting ? 9.2 : 6.4) * this.moveSpeedScale;
      if (Math.abs(inputF) > 0.05) {
        this.playerY += inputF * climbSpeed * dt;
        this.climbPhase += dt * Math.abs(inputF) * 11;
        this.audio.playFootstep(false);
      }
      if (Math.abs(inputR) > 0.05) {
        this.climbAngle -= inputR * 2.2 * dt;
      }

      const orbitR = tree.trunkRadius + 0.44;
      this.playerX = tree.x + Math.sin(this.climbAngle) * orbitR;
      this.playerZ = tree.z + Math.cos(this.climbAngle) * orbitR;
      this.playerRotY = this.climbAngle + Math.PI;
      this.playerVelY = 0;
      this.isGrounded = true;

      // Climbing limb animation
      const cl = Math.sin(this.climbPhase);
      this.playerRig.leftArm.rotation.x = -2.2 + cl * 0.55;
      this.playerRig.rightArm.rotation.x = this.gunAimTimer > 0 ? -1.48 - this.gunRecoil * 0.25 : -2.2 - cl * 0.55;
      this.playerRig.leftLeg.rotation.x = -0.45 - cl * 0.4;
      this.playerRig.rightLeg.rotation.x = -0.45 + cl * 0.4;

      if (this.playerY >= tree.topY) {
        // Reached the treetop canopy! Step out on top of the branches
        this.playerY = tree.topY;
        this.playerX = tree.x + Math.sin(this.climbAngle) * (tree.trunkRadius * 0.4 + 0.6);
        this.playerZ = tree.z + Math.cos(this.climbAngle) * (tree.trunkRadius * 0.4 + 0.6);
        this.perchedTree = tree;
        this.isClimbing = false;
        this.climbingTree = null;
        this.callbacks.onToast('മരത്തിനു മുകളിൽ എത്തി!');
      } else if (this.playerY <= tree.baseY + 0.25 && inputF < -0.05) {
        // Safely climbed down to the ground
        this.isClimbing = false;
        this.climbingTree = null;
        this.playerX = tree.x + Math.sin(this.climbAngle) * (tree.trunkRadius + 0.85);
        this.playerZ = tree.z + Math.cos(this.climbAngle) * (tree.trunkRadius + 0.85);
        this.playerY = this.surfaceHeightAt(this.playerX, this.playerZ);
      }

      this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerRig.group.rotation.y = this.playerRotY;
    } else {
      // Check if standing inside an elevated Erumaadam deck & nearby ladder / chair / bed
      let insideTh: ErumaadamTreehouse | null = null;
      let bestLadder: ErumaadamTreehouse | null = null;
      let bestLadderDist = 2.75;
      for (const th of this.world.treehouses) {
        const onDeck =
          Math.abs(this.playerX - th.x) <= th.halfW + 0.15 &&
          Math.abs(this.playerZ - th.z) <= th.halfD + 0.15 &&
          this.playerY >= th.platformY - 1.4;
        if (onDeck) insideTh = th;

        const dLad = Math.hypot(this.playerX - th.ladderX, this.playerZ - th.ladderZ);
        const vertOk = onDeck || Math.abs(this.playerY - th.baseY) < 2.2;
        if (vertOk && dLad < bestLadderDist) {
          bestLadderDist = dLad;
          bestLadder = th;
        }
      }
      this.currentTreehouse = insideTh;
      this.nearLadder = bestLadder;
      this.nearChair =
        insideTh && Math.hypot(this.playerX - insideTh.chairX, this.playerZ - insideTh.chairZ) < 2.25
          ? insideTh
          : null;
      this.nearBed =
        insideTh && Math.hypot(this.playerX - insideTh.bedX, this.playerZ - insideTh.bedZ) < 2.5
          ? insideTh
          : null;

      if (isMoving && (this.sittingOnChair || this.lyingOnBed)) {
        this.sittingOnChair = false;
        this.lyingOnBed = false;
        this.setPosture('stand', true);
      }

      // Check proximity to climbable trees
      let bestTree: ClimbableTree | null = null;
      let bestClearance = 2.05;
      for (const tr of this.world.climbableTrees) {
        const d = Math.hypot(this.playerX - tr.x, this.playerZ - tr.z) - tr.trunkRadius;
        if (d < bestClearance) {
          bestClearance = d;
          bestTree = tr;
        }
      }
      this.nearTree = bestTree;

      // Keep perched status only while staying on that tree's canopy crown
      if (this.perchedTree) {
        const distCrown = Math.hypot(this.playerX - this.perchedTree.x, this.playerZ - this.perchedTree.z);
        if (distCrown > this.perchedTree.canopyRadius) {
          this.perchedTree = null;
        }
      }

      // Check whether player is swimming in the flowing river or wading in a small jungle creek
      const currRx = riverCenterXAt(this.playerZ);
      const currOnBridge =
        Math.abs(this.playerZ - BRIDGE_Z) < 2.2 ||
        (Math.abs(this.playerX) <= 18.4 && (Math.abs(this.playerZ - 248) <= 6.8 || Math.abs(this.playerZ - 308) <= 6.8));
      const inRiverNow =
        !this.perchedTree &&
        !this.currentTreehouse &&
        !currOnBridge &&
        Math.abs(this.playerX - currRx) < RIVER_HALF_WIDTH - 0.55;
      const creekHit =
        !inRiverNow && !this.perchedTree && !this.currentTreehouse
          ? creekInfoAt(this.playerX, this.playerZ)
          : null;
      this.inCreek = Boolean(creekHit);
      this.isSwimming = inRiverNow;
      if (inRiverNow && this.posture !== 'stand') {
        this.setPosture('stand', true);
      }

      // Check if standing inside a thatched grass hut (പുല്ല് വീട്)
      let insideHut: GrassHut | null = null;
      for (const hut of this.world.grassHuts) {
        if (Math.hypot(this.playerX - hut.x, this.playerZ - hut.z) < hut.radius - 0.15 && Math.abs(this.playerY - hut.baseY) < 2.6) {
          insideHut = hut;
          break;
        }
      }
      this.currentGrassHut = insideHut;
      if (insideHut && !this.isGhost && this.health > 0 && this.health < 100) {
        this.health = Math.min(100, this.health + dt * 5.0);
        this.stamina = Math.min(100, this.stamina + dt * 10.0);
      }

      const moveSpeed = this.isCaptured
        ? baseSpeed * 0.25
        : inRiverNow
          ? baseSpeed * (isSprinting ? 0.78 : 0.68)
          : this.inCreek
            ? baseSpeed * 0.86
            : !this.isGrounded && this.runJumpBoost > 0
              ? baseSpeed + this.runJumpBoost
              : baseSpeed;

      if (isMoving) {
        _moveDir.normalize();
        let nx = THREE.MathUtils.clamp(this.playerX + _moveDir.x * moveSpeed * dt, -162, 162);
        let nz = THREE.MathUtils.clamp(this.playerZ + _moveDir.z * moveSpeed * dt, WATERFALL_Z + 12, CITY_END_Z - 4);
        // Strong rushing muddy tsunami current sweeps wading player inland (-Z)!
        if (this.waterDepthAtPlayer > 0.6 && !this.onRescueLog && !this.inHospital && !this.isCaptured && !this.perchedTree && !this.currentTreehouse) {
          nz = THREE.MathUtils.clamp(nz - dt * 3.4, WATERFALL_Z + 12, CITY_END_Z - 4);
        }

        if (this.isCaptured) {
          // Clamped strictly inside bamboo prison cage until broken out or rescued
          nx = THREE.MathUtils.clamp(nx, TRIBAL_ZONE.x - 1.35, TRIBAL_ZONE.x + 1.35);
          nz = THREE.MathUtils.clamp(nz, TRIBAL_ZONE.z - 1.35, TRIBAL_ZONE.z + 1.35);
        } else if (this.currentTreehouse) {
          // Keep smooth trunk avoidance & gentle safety railing bounds inside Erumaadam
          const th = this.currentTreehouse;
          const dx = nx - th.x;
          const dz = nz - th.z;
          const dist = Math.hypot(dx, dz);
          const minTrunk = 1.48;
          if (dist < minTrunk && dist > 0.001) {
            const push = (minTrunk - dist) / dist;
            nx += dx * push;
            nz += dz * push;
          }
          nx = THREE.MathUtils.clamp(nx, th.x - (th.halfW - 0.45), th.x + (th.halfW - 0.45));
          nz = THREE.MathUtils.clamp(nz, th.z - (th.halfD - 0.45), th.z + (th.halfD - 0.35));
        } else if (!this.perchedTree && this.playerY < this.world.groundHeightAt(nx, nz) + 5.5) {
          // Slide smoothly around tree trunk & boulder colliders only while on the ground
          for (const c of this.world.colliders) {
            const dx = nx - c.x;
            const dz = nz - c.z;
            const dist = Math.hypot(dx, dz);
            const minDist = c.r + 0.55;
            if (dist < minDist && dist > 0.001) {
              const push = (minDist - dist) / dist;
              nx += dx * push;
              nz += dz * push;
            }
          }
          // Slide cleanly along City Buildings, Bungalow Walls, Hospital Walls & Roadside Shops
          if (nz > 180) {
            const pr = 0.52;
            const checkWalls = (walls: { minX: number; maxX: number; minZ: number; maxZ: number }[]) => {
              for (const wb of walls) {
                const minX = wb.minX - pr;
                const maxX = wb.maxX + pr;
                const minZ = wb.minZ - pr;
                const maxZ = wb.maxZ + pr;
                if (nx > minX && nx < maxX && nz > minZ && nz < maxZ) {
                  const dL = nx - minX;
                  const dR = maxX - nx;
                  const dT = nz - minZ;
                  const dB = maxZ - nz;
                  const m = Math.min(dL, dR, dT, dB);
                  if (m === dL) nx = minX;
                  else if (m === dR) nx = maxX;
                  else if (m === dT) nz = minZ;
                  else nz = maxZ;
                }
              }
            };
            checkWalls(this.city.wallColliders);
            checkWalls(this.hospital.wallColliders);
          }
        }

        const inMudNow = this.mudOpacity > 0.35 && !this.inBungalow && !this.inHospital && nz > 120;
        const speedMul = inMudNow ? 0.72 : 1.0;
        this.playerX = this.playerX + (nx - this.playerX) * speedMul;
        this.playerZ = this.playerZ + (nz - this.playerZ) * speedMul;
        const targetRot = Math.atan2(_moveDir.x, _moveDir.z);
        let rotDiff = targetRot - this.playerRotY;
        while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
        while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
        this.playerRotY += rotDiff * Math.min(1, dt * 14);
        this.walkPhase += dt * (inRiverNow ? 7.8 : inMudNow ? 7.2 : isSprinting ? 14 : 9.5);
        if (inRiverNow || this.inCreek || this.waterDepthAtPlayer > 0.25) {
          this.audio.playSplash();
        } else if (inMudNow) {
          this.audio.playMudStep();
          if (Math.random() < dt * 8) {
            this.spawnMudSplash(this.playerX, this.playerY + 0.1, this.playerZ);
          }
        } else if (this.posture !== 'lie' && this.posture !== 'sit') {
          this.audio.playFootstep(false);
        }

        if (inRiverNow) {
          const sw = Math.sin(this.walkPhase);
          this.playerRig.leftLeg.rotation.x = sw * 0.42;
          this.playerRig.rightLeg.rotation.x = -sw * 0.42;
          this.playerRig.leftArm.rotation.x = -1.6 + sw * 0.95;
          this.playerRig.rightArm.rotation.x =
            this.gunAimTimer > 0 ? -1.48 - this.gunRecoil * 0.25 : -1.6 - sw * 0.95;
        } else if (this.posture === 'lie') {
          const crawl = Math.sin(this.elapsedTotal * 9) * 0.32;
          this.playerRig.leftLeg.rotation.x = crawl;
          this.playerRig.rightLeg.rotation.x = -crawl;
          this.playerRig.leftArm.rotation.x = -1.2 + crawl;
          this.playerRig.rightArm.rotation.x = this.gunAimTimer > 0 ? -1.45 : -1.2 - crawl;
        } else if (this.posture === 'sit') {
          this.playerRig.leftLeg.rotation.x = -1.48;
          this.playerRig.rightLeg.rotation.x = -1.48;
          this.playerRig.leftArm.rotation.x = -0.35;
          this.playerRig.rightArm.rotation.x = this.gunAimTimer > 0 ? -1.48 - this.gunRecoil * 0.25 : -0.45;
        } else if (!this.isGrounded) {
          // Dynamic jump-while-running mid-air pose (leading knee bent high, arms balanced!)
          this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, -0.78, 12, dt);
          this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, 0.56, 12, dt);
          if (this.playerRig.leftKnee) this.playerRig.leftKnee.rotation.x = THREE.MathUtils.damp(this.playerRig.leftKnee.rotation.x, 0.96, 12, dt);
          if (this.playerRig.rightKnee) this.playerRig.rightKnee.rotation.x = THREE.MathUtils.damp(this.playerRig.rightKnee.rotation.x, 0.55, 12, dt);
          this.playerRig.leftArm.rotation.x = THREE.MathUtils.damp(this.playerRig.leftArm.rotation.x, -1.45, 12, dt);
          this.playerRig.rightArm.rotation.x = THREE.MathUtils.damp(
            this.playerRig.rightArm.rotation.x,
            this.gunAimTimer > 0 ? -1.48 - this.gunRecoil * 0.25 : -1.15,
            12,
            dt,
          );
          if (this.playerRig.leftElbow) this.playerRig.leftElbow.rotation.x = THREE.MathUtils.damp(this.playerRig.leftElbow.rotation.x, -0.78, 12, dt);
          if (this.playerRig.rightElbow) this.playerRig.rightElbow.rotation.x = THREE.MathUtils.damp(this.playerRig.rightElbow.rotation.x, -0.65, 12, dt);
        } else {
          // Realistic articulated human walk / sprint with swinging arms, bent elbows & bending knees!
          applyHumanWalkPose(this.playerRig, this.walkPhase, isSprinting ? 0.72 : 0.48, {
            sprinting: isSprinting,
            holdRightArm: this.gunAimTimer > 0 ? -1.48 - this.gunRecoil * 0.25 : undefined,
          });
        }
      } else {
        if (inRiverNow) {
          this.playerZ = THREE.MathUtils.clamp(this.playerZ + 0.65 * dt, WATERFALL_Z + 12, 174);
        }
        if (this.posture === 'sit') {
          this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, -1.48, 10, dt);
          this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, -1.48, 10, dt);
          if (this.playerRig.leftKnee) this.playerRig.leftKnee.rotation.x = THREE.MathUtils.damp(this.playerRig.leftKnee.rotation.x, 1.48, 10, dt);
          if (this.playerRig.rightKnee) this.playerRig.rightKnee.rotation.x = THREE.MathUtils.damp(this.playerRig.rightKnee.rotation.x, 1.48, 10, dt);
          this.playerRig.leftArm.rotation.x = THREE.MathUtils.damp(this.playerRig.leftArm.rotation.x, -0.35, 10, dt);
          this.playerRig.rightArm.rotation.x = THREE.MathUtils.damp(
            this.playerRig.rightArm.rotation.x,
            this.gunAimTimer > 0 ? -1.48 - this.gunRecoil * 0.25 : -0.45,
            12,
            dt,
          );
        } else if (this.posture === 'lie') {
          this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, 0.08, 10, dt);
          this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, 0.08, 10, dt);
          if (this.playerRig.leftKnee) this.playerRig.leftKnee.rotation.x = THREE.MathUtils.damp(this.playerRig.leftKnee.rotation.x, 0.12, 10, dt);
          if (this.playerRig.rightKnee) this.playerRig.rightKnee.rotation.x = THREE.MathUtils.damp(this.playerRig.rightKnee.rotation.x, 0.12, 10, dt);
          this.playerRig.leftArm.rotation.x = THREE.MathUtils.damp(this.playerRig.leftArm.rotation.x, -1.25, 10, dt);
          this.playerRig.rightArm.rotation.x = THREE.MathUtils.damp(
            this.playerRig.rightArm.rotation.x,
            this.gunAimTimer > 0 ? -1.45 - this.gunRecoil * 0.2 : -1.2,
            12,
            dt,
          );
        } else if (inRiverNow) {
          this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, Math.sin(this.elapsedTotal * 3) * 0.16, 10, dt);
          this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, -Math.sin(this.elapsedTotal * 3) * 0.16, 10, dt);
          this.playerRig.leftArm.rotation.x = THREE.MathUtils.damp(this.playerRig.leftArm.rotation.x, -1.1, 10, dt);
          this.playerRig.rightArm.rotation.x = THREE.MathUtils.damp(this.playerRig.rightArm.rotation.x, this.gunAimTimer > 0 ? -1.48 - this.gunRecoil * 0.25 : -1.0, 12, dt);
        } else {
          resetHumanPose(
            this.playerRig,
            dt,
            this.gunAimTimer > 0 ? -1.48 - this.gunRecoil * 0.25 : -0.12,
            -0.06,
          );
        }
      }

      // Vertical surface height: float while swimming, else gravity on terrain/bridge/Erumaadam/treetop canopy
      if (inRiverNow) {
        const swimY = WATER_LEVEL - 0.72 + Math.sin(this.elapsedTotal * 3.8) * 0.08;
        this.playerY = THREE.MathUtils.damp(this.playerY, swimY, 6, dt);
        this.playerVelY = 0;
        this.isGrounded = true;
        this.playerRig.group.rotation.x = THREE.MathUtils.damp(
          this.playerRig.group.rotation.x,
          isMoving ? 0.68 : 0.24,
          7,
          dt,
        );

        this.swimRipple.visible = true;
        const rPulse = 1 + ((this.elapsedTotal * 1.4) % 1) * (isMoving ? 0.95 : 0.45);
        this.swimRipple.position.set(this.playerX, WATER_LEVEL + 0.06, this.playerZ);
        this.swimRipple.scale.set(rPulse, 1, rPulse);
        const rMat = this.swimRipple.material as THREE.MeshBasicMaterial;
        rMat.opacity = 0.58 * (1 - ((this.elapsedTotal * 1.4) % 1));
      } else {
        if (this.inCreek && isMoving) {
          this.swimRipple.visible = true;
          const rPulse = 0.65 + ((this.elapsedTotal * 1.8) % 1) * 0.6;
          this.swimRipple.position.set(this.playerX, WATER_LEVEL + 0.06, this.playerZ);
          this.swimRipple.scale.set(rPulse, 1, rPulse);
          const rMat = this.swimRipple.material as THREE.MeshBasicMaterial;
          rMat.opacity = 0.42 * (1 - ((this.elapsedTotal * 1.8) % 1));
        } else {
          this.swimRipple.visible = false;
        }
        const targetPitchX = this.posture === 'lie' ? -Math.PI / 2 : 0;
        this.playerRig.group.rotation.x = THREE.MathUtils.damp(this.playerRig.group.rotation.x, targetPitchX, 10, dt);
        const groundY = this.surfaceHeightAt(this.playerX, this.playerZ);
        const floorY = this.perchedTree ? Math.max(groundY, this.perchedTree.topY) : groundY;
        this.playerY += this.playerVelY * dt;
        if (this.playerY > floorY) {
          this.playerVelY -= 21 * dt;
          this.isGrounded = false;
          this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
        } else {
          this.playerY = floorY;
          this.playerVelY = 0;
          this.isGrounded = true;
          this.coyoteTimer = 0.12;
          this.runJumpBoost = 0;
        }
      }

      const visualY = this.sittingOnChair
        ? this.playerY - 0.32
        : this.lyingOnBed
          ? this.playerY + 0.88
          : this.posture === 'sit'
            ? this.playerY - 0.78
            : this.posture === 'lie'
              ? this.playerY + 0.34
              : this.playerY;
      this.playerRig.group.position.set(this.playerX, visualY, this.playerZ);
      this.playerRig.group.rotation.y = this.playerRotY;
    }

    // Update City, Bungalow Rooms, TV, Chayakada & Thunikada proximity states
    this.inCity = this.playerZ >= CITY_START_Z;
    this.bungalowRoom = getBungalowRoomName(this.playerX, this.playerZ);
    this.inBungalow = this.bungalowRoom !== null;
    this.city.bungalowRoof.visible = !this.inBungalow;
    this.nearBungalowTv =
      this.inBungalow && Math.hypot(this.playerX - this.city.tvPos.x, this.playerZ - this.city.tvPos.z) < 4.5;
    if (this.chayaGreetCooldown > 0) this.chayaGreetCooldown -= dt;
    this.nearChayakada =
      Math.hypot(this.playerX - (CHAYAKADA_POS.x - 2.6), this.playerZ - CHAYAKADA_POS.z) < 4.8;
    if (this.nearChayakada && !this.prevNearChayakada && this.chayaGreetCooldown <= 0 && this.isPlaying) {
      this.chayaGreetCooldown = 14.0;
      this.speakDialogue('ചായക്കടക്കാരൻ', 'ചായ വേണോ മോനെ?', 'resident', 4.0, 0.88);
    }
    this.prevNearChayakada = this.nearChayakada;
    this.nearThunikada =
      Math.hypot(this.playerX - (THUNIKADA_POS.x - 2.2), this.playerZ - THUNIKADA_POS.z) < 4.6;
    this.nearExitSign =
      Math.hypot(this.playerX - EXIT_SIGN_NEAR_CAMP.x, this.playerZ - EXIT_SIGN_NEAR_CAMP.z) < 6.0 ||
      Math.hypot(this.playerX - EXIT_GATE_POS.x, this.playerZ - EXIT_GATE_POS.z) < 7.0;

    let closestCitySeat: CitySeatSpot | null = null;
    let bestSeatDist = 2.35;
    if (!this.isGhost && !this.activeBoatId && this.playerZ > 180) {
      for (const s of this.city.seats) {
        const d = Math.hypot(this.playerX - s.x, this.playerZ - s.z);
        if (d < bestSeatDist) {
          bestSeatDist = d;
          closestCitySeat = s;
        }
      }
    }
    this.nearCitySeat = closestCitySeat;

    // Check nearby driveable City Vehicles (Bus, Car, Auto-Rickshaw, Motorbike)
    let closestVehicle: typeof this.nearVehicle = null;
    if (this.activeVehicleIdx === null && !this.isGhost && !this.activeBoatId && !this.isCaptured && this.playerZ > 170) {
      let bestVehDist = 5.4;
      const vehLabels: Record<'bus' | 'car' | 'auto' | 'bike', string> = {
        bus: 'ബസ്',
        car: 'കാർ',
        auto: 'ഓട്ടോ',
        bike: 'ബൈക്ക്',
      };
      for (let i = 0; i < this.city.vehicles.length; i++) {
        const v = this.city.vehicles[i];
        const d = Math.hypot(this.playerX - v.group.position.x, this.playerZ - v.group.position.z);
        const reach = v.kind === 'bus' ? 5.2 : v.kind === 'car' ? 4.2 : 3.6;
        if (d < reach && d < bestVehDist) {
          bestVehDist = d;
          closestVehicle = { index: i, kind: v.kind, label: vehLabels[v.kind] };
        }
      }
    }
    this.nearVehicle = closestVehicle;

    // Check edible fruits nearby (മാങ്ങ, തേങ്ങ, ചക്ക) - generous reach at treetops!
    let closestFruit: EdibleFruitNode | null = null;
    let closestFruitDist = this.perchedTree || this.isClimbing ? 4.8 : 3.85;
    if (!this.isGhost && !this.activeBoatId && !this.isCaptured) {
      for (const fr of this.world.edibleFruits) {
        if (!fr.mesh.visible) continue;
        const d = Math.hypot(this.playerX - fr.x, (this.playerY + 1.1) - fr.y, this.playerZ - fr.z);
        if (d < closestFruitDist) {
          closestFruitDist = d;
          closestFruit = fr;
        }
      }
    }
    this.nearFruit = closestFruit;

    // Check nearby hunted animal meat drops (മൃഗത്തിന്റെ ഇറച്ചി)
    let closestMeat: typeof this.nearMeat = null;
    let closestMeatDist = 3.5;
    if (!this.isGhost && !this.activeBoatId && !this.isCaptured) {
      for (const m of this.meatDrops) {
        const d = Math.hypot(this.playerX - m.x, this.playerY - m.y, this.playerZ - m.z);
        if (d < closestMeatDist) {
          closestMeatDist = d;
          closestMeat = m;
        }
      }
    }
    this.nearMeat = closestMeat;

    // Check if an online teammate is captured inside the Tribal Cage nearby
    let capFriendId: string | null = null;
    if (!this.isGhost && !this.isCaptured && Math.hypot(this.playerX - TRIBAL_ZONE.x, this.playerZ - TRIBAL_ZONE.z) < 5.6) {
      for (const rp of this.remotePlayers.values()) {
        if (rp.state.isCaptured) {
          capFriendId = rp.state.id;
          break;
        }
      }
    }
    this.nearCapturedFriendId = capFriendId;

    // Heal gently near the safe campfire
    const distCamp = Math.hypot(this.playerX - CAMPFIRE_POS.x, this.playerZ - CAMPFIRE_POS.z);
    if (!this.isGhost && distCamp < 8.5 && this.health < 100) {
      this.health = Math.min(100, this.health + dt * 12);
    }

    // Check boat boarding proximity
    let closestBoatId: string | null = null;
    let closestBoatDist = 11.5;
    this.canoes.forEach((c) => {
      const d = Math.hypot(this.playerX - c.mesh.position.x, this.playerZ - c.mesh.position.z);
      if (d < closestBoatDist) {
        closestBoatDist = d;
        closestBoatId = c.state.id;
      }
    });
    this.nearBoatId = closestBoatId;

    // Check trapped friend rescue proximity (living survivors rescue friends)
    if (!this.isGhost) {
      this.friends.forEach((f) => {
        if (!f.found) {
          const d = Math.hypot(this.playerX - f.x, this.playerZ - f.z);
          if (d < 4.5) {
            if (this.connected) {
              this.sendSocket({ type: 'friend:rescue', friendId: f.id });
            } else {
              f.found = true;
              f.foundBy = this.playerName;
              f.beacon.visible = false;
              f.beam.visible = false;
              f.beaconLight.visible = false;
              this.audio.playRescueChime();
              this.callbacks.onToast(`കൂട്ടുകാരൻ ${f.name}-നെ കണ്ടെത്തി!`);
              if (Array.from(this.friends.values()).every((fr) => fr.found)) {
                this.victory = true;
                this.completedAt = Date.now();
              }
            }
            this.pushHudSnapshot();
          }
        }
      });
    }

    // Update shadow camera to follow player crisply (only when shadows enabled)
    this.sunLight.position.set(this.playerX + 42, this.playerY + 68, this.playerZ + 32);
    this.sunLight.target.position.set(this.playerX, this.playerY, this.playerZ);

    // Update optional Player Headlamp / Torch beam
    if (this.torchOn) {
      this.playerTorchLight.position.set(this.playerX, this.playerY + 1.85, this.playerZ);
      this.playerTorchTarget.position.set(
        this.playerX - Math.sin(this.cameraYaw) * 14,
        this.playerY + 1.15 - Math.sin(this.cameraPitch) * 10,
        this.playerZ - Math.cos(this.cameraYaw) * 14,
      );
    }

    // Distance-attenuated waterfall/river soundscape
    const wfDist = Math.hypot(this.playerX - riverCenterXAt(WATERFALL_Z), this.playerZ - WATERFALL_Z);
    const rvDist = Math.abs(this.playerX - riverCenterXAt(this.playerZ));
    this.audio.updateAmbience(wfDist, rvDist, this.elapsedTotal);

    // Throttled multiplayer sync (~14 Hz)
    const nowMs = performance.now();
    if (this.connected && nowMs - this.lastNetSend > 70) {
      this.lastNetSend = nowMs;
      this.sendSocket({
        type: 'player:move',
        x: this.playerX,
        y: this.playerY,
        z: this.playerZ,
        rotY: this.playerRotY,
        inBoat: Boolean(this.activeBoatId),
        boatId: this.activeBoatId,
        health: Math.round(this.health),
        posture: this.posture,
        isGhost: this.isGhost,
        isCaptured: this.isCaptured,
      });
    }
  }

  private updateCamera(dt: number) {
    if (this.isScoped) {
      // 4x Optical Sniper Scope sightline
      this.playerRig.group.visible = false;
      this.fpGunGroup.visible = false;
      const eyeHeight = this.activeBoatId
        ? 1.58
        : this.isSwimming
          ? 1.18
          : this.posture === 'lie'
            ? 0.38
            : this.posture === 'sit'
              ? 0.94
              : this.posture === 'crouch'
                ? 1.12
                : 1.62;
      _targetCamPos.set(this.playerX, this.playerY + eyeHeight, this.playerZ);
      this.camera.position.copy(_targetCamPos);
      const lookX = this.playerX - Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * 18;
      const lookY = this.playerY + eyeHeight - Math.sin(this.cameraPitch) * 18;
      const lookZ = this.playerZ - Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * 18;
      _lookAtTarget.set(lookX, lookY, lookZ);
      this.camera.lookAt(_lookAtTarget);
    } else if (this.cameraView === 'first') {
      this.playerRig.group.visible = false;
      this.fpGunGroup.visible = !this.isGhost;
      this.fpGunGroup.position.set(0.28, -0.24 + Math.sin(this.walkPhase) * 0.012, -0.56 + this.gunRecoil * 0.09);
      this.fpGunGroup.rotation.x = -this.gunRecoil * 0.08;
      const eyeHeight = this.activeBoatId
        ? 1.58
        : this.isSwimming
          ? 1.18
          : this.posture === 'lie'
            ? 0.38
            : this.posture === 'sit'
              ? 0.94
              : this.posture === 'crouch'
                ? 1.12
                : 1.62;
      _targetCamPos.set(this.playerX, this.playerY + eyeHeight, this.playerZ);
      this.camera.position.copy(_targetCamPos);
      const lookX = this.playerX - Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * 12;
      const lookY = this.playerY + eyeHeight - Math.sin(this.cameraPitch) * 12;
      const lookZ = this.playerZ - Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * 12;
      _lookAtTarget.set(lookX, lookY, lookZ);
      this.camera.lookAt(_lookAtTarget);
    } else if (this.cameraView === 'top') {
      this.playerRig.group.visible = this.activeVehicleIdx === null;
      this.fpGunGroup.visible = false;
      const camDist = this.activeVehicleIdx !== null ? 26 : this.activeBoatId ? 24 : 20;
      const tx = this.playerX + Math.sin(this.cameraYaw) * 6.5;
      const tz = this.playerZ + Math.cos(this.cameraYaw) * 6.5;
      _targetCamPos.set(tx, this.playerY + camDist, tz);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, 7.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, 7.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, 7.5, dt);
      _lookAtTarget.set(this.playerX, this.playerY + 0.9, this.playerZ);
      this.camera.lookAt(_lookAtTarget);
    } else {
      this.playerRig.group.visible = this.activeVehicleIdx === null;
      this.fpGunGroup.visible = false;
      const veh = this.activeVehicleIdx !== null ? this.city.vehicles[this.activeVehicleIdx] : null;
      const isInterior = this.inBungalow || this.inHospital;
      const camDist = isInterior
        ? 4.7
        : veh
          ? veh.kind === 'bus'
            ? 14.8
            : veh.kind === 'car'
              ? 10.6
              : 8.6
          : this.onRescueLog
            ? 11.4
            : this.activeBoatId
              ? 13.5
              : 9.8;
      const tx = this.playerX + Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * camDist;
      const rawTy = Math.max(
        this.world.groundHeightAt(tx, this.playerZ + Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * camDist) + 1.8,
        this.playerY + Math.sin(this.cameraPitch) * camDist + (isInterior ? 1.85 : veh?.kind === 'bus' ? 4.4 : 3.0),
      );
      const interiorCap = this.inHospital ? HOSPITAL_BOUNDS.floorY + 3.55 : this.city.bungalowBounds.floorY + 3.45;
      const ty = isInterior ? Math.min(rawTy, interiorCap) : rawTy;
      const tz = this.playerZ + Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * camDist;

      _targetCamPos.set(tx, ty, tz);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, 8.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, 8.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, 8.5, dt);

      _lookAtTarget.set(
        this.playerX,
        this.playerY + (veh?.kind === 'bus' ? 2.6 : veh ? 1.6 : this.posture === 'lie' ? 0.65 : this.posture === 'sit' ? 1.15 : 2.0),
        this.playerZ,
      );
      this.camera.lookAt(_lookAtTarget);
    }

    // Subtle camera shake on plane crash impact & blast
    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.75);
      const sx = Math.sin(this.elapsedTotal * 43) * this.cameraShake * 0.42;
      const sy = Math.cos(this.elapsedTotal * 51) * this.cameraShake * 0.34;
      this.camera.position.x += sx;
      this.camera.position.y += sy;
    }

    // Dynamic FOV: 24 deg for 4x Gun Scope ADS, else normal/sprint/first-person
    const targetFov = this.isScoped
      ? 24
      : this.cameraView === 'first'
        ? 72
        : this.activeBoatId
          ? 66
          : this.sprintHeld || this.keys.has('ShiftLeft')
            ? 68
            : 62;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, this.isScoped ? 12 : 6, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private pushHudSnapshot() {
    const friendList: FriendStatus[] = Array.from(this.friends.values()).map((f) => ({
      id: f.id,
      name: f.name,
      x: f.x,
      z: f.z,
      color: f.color,
      found: f.found,
      foundBy: f.foundBy,
    }));

    let nearestFriend: HudSnapshot['nearestFriend'] = null;
    let minD = Infinity;
    for (const f of friendList) {
      if (f.found) continue;
      const dx = f.x - this.playerX;
      const dz = f.z - this.playerZ;
      const d = Math.hypot(dx, dz);
      if (d < minD) {
        minD = d;
        const targetAngle = Math.atan2(-dx, -dz);
        let diff = targetAngle - this.cameraYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        nearestFriend = { name: f.name, distance: Math.round(d), angleDiff: diff };
      }
    }

    let nearbyWildlife: string | null = null;
    let closestWild = 16;
    const radarAnimals = this.animals
      .filter((a) => a.alive && a.kind !== 'crow' && a.kind !== 'bird' && a.kind !== 'fish')
      .map((a) => {
        const d = Math.hypot(a.group.position.x - this.playerX, a.group.position.z - this.playerZ);
        if (d < closestWild) {
          closestWild = d;
          nearbyWildlife = `${a.name} · ${Math.round(d)}m`;
        }
        return {
          x: a.group.position.x,
          z: a.group.position.z,
          isPredator: a.isPredator,
          name: a.name,
        };
      });

    const elapsedSeconds = Math.floor(((this.completedAt ?? Date.now()) - this.startedAt) / 1000);
    const players: RemotePlayerState[] = [
      {
        id: this.playerId,
        name: this.playerName,
        color: 0xf59e0b,
        x: this.playerX,
        y: this.playerY,
        z: this.playerZ,
        rotY: this.playerRotY,
        inBoat: Boolean(this.activeBoatId),
        boatId: this.activeBoatId,
        health: Math.round(this.health),
        rescuedCount: 0,
        posture: this.posture,
        isGhost: this.isGhost,
        isCaptured: this.isCaptured,
      },
      ...Array.from(this.remotePlayers.values()).map((r) => r.state),
    ];

    this.callbacks.onHudUpdate({
      connected: this.connected,
      roomCode: this.roomCode,
      playerId: this.playerId,
      playerCount: players.length,
      players,
      friends: friendList,
      boats: Array.from(this.canoes.values()).map((c) => ({ ...c.state })),
      foundCount: friendList.filter((f) => f.found).length,
      totalFriends: friendList.length,
      nearestFriend,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerRotY: this.playerRotY,
      cameraYaw: this.cameraYaw,
      inBoat: Boolean(this.activeBoatId),
      nearBoatId: this.nearBoatId,
      health: Math.round(this.health),
      stamina: Math.round(this.stamina),
      isSprinting: this.sprintHeld || this.keys.has('ShiftLeft'),
      predatorAlert: this.lastPredatorAlert,
      radarAnimals,
      victory: this.victory,
      knockedOut: this.knockedOut,
      elapsedSeconds: Math.max(0, elapsedSeconds),
      atmosphere: this.atmosphere,
      muted: this.audio.isMuted(),
      signals: this.signals,
      nearCampfire: Math.hypot(this.playerX - CAMPFIRE_POS.x, this.playerZ - CAMPFIRE_POS.z) < 8.5,
      nearbyWildlife,
      cameraView: this.cameraView,
      moveSpeedScale: this.moveSpeedScale,
      lookSensitivity: this.lookSensitivity,
      autoWalk: this.autoWalk,
      isCrouching: this.isCrouching,
      posture: this.posture,
      isScoped: this.isScoped,
      isGhost: this.isGhost,
      isSwimming: this.isSwimming,
      inCreek: this.inCreek,
      nearTreeClimb: Boolean(this.nearTree || this.perchedTree),
      isClimbing: this.isClimbing || Boolean(this.activeLadder),
      nearErumaadam: Boolean(this.nearLadder || this.activeLadder),
      inErumaadam: Boolean(this.currentTreehouse),
      nearChair: Boolean(this.nearChair || this.nearCitySeat?.kind === 'chair'),
      nearBed: Boolean(this.nearBed || this.nearCitySeat?.kind === 'bed'),
      treehouses: this.world.treehouses.map((th) => ({ x: th.x, z: th.z })),
      grassHuts: this.world.grassHuts.map((h) => ({ x: h.x, z: h.z })),
      inGrassHut: Boolean(this.currentGrassHut),
      nearFruit: this.nearFruit ? { id: this.nearFruit.id, kind: this.nearFruit.kind, label: this.nearFruit.label } : null,
      nearMeat: this.nearMeat ? { id: this.nearMeat.id, label: this.nearMeat.label } : null,
      giantAlert:
        this.giantPhase !== 'hidden'
          ? {
              phase: this.giantPhase,
              distance: Math.round(Math.hypot(this.playerX - this.giantX, this.playerZ - this.giantZ)),
              isHidingSafe: this.isPlayerHiddenFromGiant(),
            }
          : null,
      giantPos: this.giantPhase !== 'hidden' ? { x: this.giantX, z: this.giantZ } : null,
      tribalAlert: this.tribalAlert,
      tribalZone: TRIBAL_ZONE,
      isCaptured: this.isCaptured,
      cageProgress: this.cageProgress,
      nearCapturedFriend: Boolean(this.nearCapturedFriendId),
      crashPhase: this.crashPhase,
      crashCountdown: Math.max(0, Number(this.crashTimer.toFixed(1))),
      crashDistance: Math.round(Math.hypot(this.playerX - CRASH_SITE.x, this.playerZ - CRASH_SITE.z)),
      crashBlastRadius: CRASH_BLAST_RADIUS,
      micEnabled: this.micEnabled,
      voicePeers: this.voicePeers,
      inCity: this.inCity,
      inBungalow: this.inBungalow,
      bungalowRoom: this.bungalowRoom,
      nearBungalowTv: this.nearBungalowTv,
      tvOn: this.tvOn,
      nearChayakada: this.nearChayakada,
      nearThunikada: this.nearThunikada,
      nearExitSign: this.nearExitSign,
      graphicsQuality: this.graphicsQuality,
      lightLevel: this.lightLevel,
      torchOn: this.torchOn,
      bloodIntensity: this.bloodIntensity,
      nearVehicle: this.nearVehicle,
      drivingVehicle:
        this.activeVehicleIdx !== null && this.city.vehicles[this.activeVehicleIdx]
          ? {
              kind: this.city.vehicles[this.activeVehicleIdx].kind,
              label:
                this.city.vehicles[this.activeVehicleIdx].kind === 'bus'
                  ? 'ബസ്'
                  : this.city.vehicles[this.activeVehicleIdx].kind === 'car'
                    ? 'കാർ'
                    : this.city.vehicles[this.activeVehicleIdx].kind === 'auto'
                      ? 'ഓട്ടോ'
                      : 'ബൈക്ക്',
              speedKmh: Math.round(Math.abs(this.vehicleSpeed) * 3.6),
            }
          : null,
      tribalsDancing: this.tribalsDancing,
      tribalRaidPhase: this.tribalRaidPhase,
      tribalRaidCount: this.activeRaiderPositions.length,
      tsunamiPhase: this.tsunamiPhase,
      tsunamiCountdown:
        this.tsunamiPhase === 'countdown'
          ? Math.max(0, Math.ceil(TSUNAMI_START_SEC - this.playElapsedSec))
          : this.tsunamiPhase === 'flooding' || this.tsunamiPhase === 'tsunami_warning'
            ? Math.max(0, Math.ceil(MUD_START_SEC - this.playElapsedSec))
            : 0,
      onRescueLog: this.onRescueLog,
      nearRescueLog: this.nearRescueLog,
      nearChildId: this.nearChildId,
      nearTrappedResidentId: this.nearTrappedResidentId,
      childrenRescued: this.rescueChildren.filter((c) => c.rescued).length,
      childrenTotal: this.rescueChildren.length,
      residentsRescued: this.trappedResidents.filter((r) => r.rescued).length,
      residentsTotal: this.trappedResidents.length,
      inHospital: this.inHospital,
      isDoctor: this.isDoctor,
      nearDoctorStation: this.nearDoctorStation,
      nearPatientId: this.nearPatientId,
      patientsHealed:
        this.rescueChildren.filter((c) => c.healed).length +
        this.trappedResidents.filter((r) => r.healed).length,
      patientsTotal: this.rescueChildren.length + this.trappedResidents.length,
      waterDepth: Number(this.waterDepthAtPlayer.toFixed(1)),
      activeSpeech:
        this.activeSpeech && this.elapsedTotal < this.activeSpeech.until
          ? {
              speaker: this.activeSpeech.speaker,
              text: this.activeSpeech.text,
              role: this.activeSpeech.role,
            }
          : null,
      policeActive: Boolean(this.police && this.police.phase !== 'idle'),
      policeCount: this.police && this.police.phase !== 'idle' ? this.police.officers.length : 0,
    });
  }

  // --- TSUNAMI, RESCUE LOG, CHILDREN, HOUSE RESIDENTS, MUD & HOSPITAL DOCTOR SYSTEM ---

  private speakDialogue(
    speaker: string,
    text: string,
    role: 'child' | 'resident' | 'doctor' | 'citizen' | 'system',
    duration = 4.6,
    pitch = 1.0,
  ) {
    this.activeSpeech = { speaker, text, role, until: this.elapsedTotal + duration };
    this.audio.speakMalayalam(text, pitch, role === 'child' ? 1.04 : 0.94);
    this.callbacks.onToast(`${speaker}: "${text}"`);
  }

  private initTsunamiSurvivors() {
    const childSpecs = [
      { id: 'c1', name: 'അപ്പു', x: 24, z: 292, shirt: 0x2563eb, shorts: 0xfacc15, cry: 'ചേട്ടാ എന്നെ രക്ഷിക്കൂ! വെള്ളം ഉയരുന്നു!' },
      { id: 'c2', name: 'മീനു', x: 32, z: 256, shirt: 0xec4899, shorts: 0x7c3aed, cry: 'അമ്മേ പേടിയാകുന്നു! എന്നെ തടിയിൽ കയറ്റൂ!' },
      { id: 'c3', name: 'കിച്ചു', x: 12, z: 248, shirt: 0x16a34a, shorts: 0x1e293b, cry: 'കൈ പിടിക്കൂ ചേട്ടാ! ഒഴുകിപ്പോകുന്നു!' },
      { id: 'c4', name: 'അമ്മു', x: -40, z: 274, shirt: 0xf97316, shorts: 0x0f766e, cry: 'ആരെങ്കിലും വരൂ! എനിക്ക് നീന്താൻ അറിയില്ല!' },
    ];
    childSpecs.forEach((cs, idx) => {
      const rig = createHumanRig(
        cs.shirt,
        cs.shorts,
        false,
        this.textures.contactShadowTex,
        cs.name,
        this.textures.humanFaceMap,
        'civilian',
        { skinNormal: this.textures.skinNormal, fabricNormal: this.textures.fabricNormal },
      );
      rig.group.scale.setScalar(0.64);
      const gy = this.world.groundHeightAt(cs.x, cs.z);
      rig.group.position.set(cs.x, Math.max(0.92, gy), cs.z);
      rig.group.visible = false;
      this.scene.add(rig.group);
      this.rescueChildren.push({
        id: cs.id,
        name: cs.name,
        x: cs.x,
        y: Math.max(0.92, gy),
        z: cs.z,
        homeX: cs.x,
        homeZ: cs.z,
        rig,
        rescued: false,
        seatIdx: idx,
        healed: false,
        bedIdx: idx, // beds 0..3 -> north wall hospital beds
        cryLine: cs.cry,
      });
    });

    const resSpecs = [
      { id: 'r1', name: 'രാമു അമ്മാവൻ', x: 65, y: 1.0, z: 266, shirt: 0xe2e8f0, pants: 0x475569, cry: 'ആരെങ്കിലും ഉണ്ടോ? ഞങ്ങൾ വീടിനുള്ളിൽ പെട്ടുപോയി!' },
      { id: 'r2', name: 'സരസ്വതി ചേച്ചി', x: 52, y: 1.15, z: 226, shirt: 0xb91c1c, pants: 0xfde047, cry: 'വെള്ളം വീടിനുള്ളിലേക്ക് കയറി! വേഗം രക്ഷിക്കൂ!' },
      { id: 'r3', name: 'ഗോപാലൻ', x: -21, y: 1.0, z: 278, shirt: 0x0f766e, pants: 0x1e293b, cry: 'സഹായിക്കൂ! ഇവിടെ നിന്നും പുറത്തിറങ്ങാൻ പറ്റുന്നില്ല!' },
      { id: 'r4', name: 'ഫാത്തിമ', x: 37, y: 1.0, z: 296, shirt: 0x7e22ce, pants: 0xf8fafc, cry: 'കടയുടെ മുന്നിൽ കുടുങ്ങിപ്പോയി! രക്ഷിക്കൂ!' },
    ];
    resSpecs.forEach((rs, idx) => {
      const rig = createHumanRig(
        rs.shirt,
        rs.pants,
        false,
        this.textures.contactShadowTex,
        rs.name,
        this.textures.humanFaceMap,
        'civilian',
        { skinNormal: this.textures.skinNormal, fabricNormal: this.textures.fabricNormal },
      );
      rig.group.position.set(rs.x, rs.y, rs.z);
      rig.group.visible = false;
      this.scene.add(rig.group);
      this.trappedResidents.push({
        id: rs.id,
        name: rs.name,
        x: rs.x,
        y: rs.y,
        z: rs.z,
        homeX: rs.x,
        homeY: rs.y,
        homeZ: rs.z,
        rig,
        rescued: false,
        seatIdx: 4 + idx,
        healed: false,
        bedIdx: 4 + idx, // beds 4..7 -> south wall hospital beds
        cryLine: rs.cry,
      });
    });
  }

  private resetTsunamiState() {
    this.playElapsedSec = 0;
    this.tsunamiPhase = 'countdown';
    this.floodLevel = -1.2;
    this.mudOpacity = 0;
    this.waterDepthAtPlayer = 0;
    this.onRescueLog = false;
    this.nearRescueLog = false;
    this.nearChildId = null;
    this.nearTrappedResidentId = null;
    this.isDoctor = false;
    this.nearDoctorStation = false;
    this.nearPatientId = null;
    this.tsunamiWarningSounded = false;
    this.floodRoarSounded = false;
    this.mudNoticeSounded = false;
    this.doctorCoatOverlay.visible = false;
    this.tsunami.waveGroup.visible = false;
    this.tsunami.waveGroup.position.z = 485;
    this.tsunami.floodMesh.visible = false;
    this.tsunami.debrisGroup.visible = false;
    this.tsunami.mudOverlay.visible = false;
    this.tsunami.mudPuddles.forEach((p) => (p.visible = false));
    this.rescueLog.group.visible = false;
    this.rescueChildren.forEach((c) => {
      c.rescued = false;
      c.healed = false;
      c.x = c.homeX;
      c.z = c.homeZ;
      c.rig.group.visible = false;
      c.rig.group.rotation.set(0, 0, 0);
    });
    this.trappedResidents.forEach((r) => {
      r.rescued = false;
      r.healed = false;
      r.x = r.homeX;
      r.y = r.homeY;
      r.z = r.homeZ;
      r.rig.group.visible = false;
      r.rig.group.rotation.set(0, 0, 0);
    });
  }

  public jumpToTsunamiPhase(target: 'tsunami_warning' | 'mud_hospital') {
    this.audio.init();
    if (target === 'tsunami_warning') {
      this.playElapsedSec = TSUNAMI_START_SEC;
      this.tsunamiPhase = 'tsunami_warning';
      this.tsunamiWarningSounded = false;
      this.floodRoarSounded = false;
      this.mudOpacity = 0;
      this.tsunami.mudOverlay.visible = false;
      this.tsunami.mudPuddles.forEach((p) => (p.visible = false));
      // Bring player near city Main Ave facing the sea so the tsunami wave is dramatic & immediate!
      this.activeVehicleIdx = null;
      this.activeBoatId = null;
      this.onRescueLog = false;
      this.playerX = 28;
      this.playerZ = 310;
      this.playerY = this.surfaceHeightAt(28, 310);
      this.playerRotY = 0;
      this.cameraYaw = Math.PI;
      // Place floating rescue log drifting right beside the player
      this.rescueLog.x = 28;
      this.rescueLog.z = 318;
      this.rescueLog.rotY = 0;
      this.rescueLog.group.visible = true;
      this.tsunami.waveGroup.position.set(0, 0.4, 428);
      this.tsunami.waveGroup.visible = true;
      this.tsunami.floodMesh.visible = true;
      this.tsunami.debrisGroup.visible = true;
      this.floodLevel = 1.0;
      this.rescueChildren.forEach((c) => {
        c.rescued = false;
        c.healed = false;
        c.rig.group.visible = true;
      });
      this.trappedResidents.forEach((r) => {
        r.rescued = false;
        r.healed = false;
        r.rig.group.visible = true;
      });
    } else {
      this.playElapsedSec = MUD_START_SEC + 30;
      this.tsunamiPhase = 'mud_hospital';
      this.floodLevel = -1.2;
      this.mudOpacity = 0.84;
      this.onRescueLog = false;
      this.tsunami.waveGroup.visible = false;
      this.tsunami.floodMesh.visible = false;
      this.tsunami.debrisGroup.visible = false;
      this.tsunami.mudOverlay.visible = true;
      this.tsunami.mudMat.opacity = 0.84;
      this.tsunami.mudPuddles.forEach((p) => {
        p.visible = true;
        (p.material as THREE.MeshPhysicalMaterial).opacity = 0.72;
      });
      this.rescueLog.group.visible = false;
      // Bring player right outside the Hospital entrance on Main Ave!
      this.activeVehicleIdx = null;
      this.activeBoatId = null;
      this.playerX = 33.5;
      this.playerZ = HOSPITAL_POS.z;
      this.playerY = this.surfaceHeightAt(33.5, HOSPITAL_POS.z);
      this.playerRotY = Math.PI / 2;
      this.cameraYaw = -Math.PI / 2;
      this.placePatientsInHospital();
      this.mudNoticeSounded = true;
      this.speakDialogue(
        'ആശുപത്രി അനൗൺസ്‌മെന്റ്',
        'വെള്ളമിറങ്ങി, എല്ലായിടവും ചെളിയായി! ആശുപത്രിയിൽ കയറി ഡോക്ടർ കോട്ട് ധരിച്ച് എല്ലാവരെയും ചികിത്സിച്ചു രക്ഷിക്കൂ!',
        'system',
        6.0,
      );
    }
    this.pushHudSnapshot();
  }

  private placePatientsInHospital() {
    this.rescueChildren.forEach((c) => {
      c.rescued = true;
      const bed = this.hospital.beds[c.bedIdx];
      c.x = bed.x;
      c.y = bed.y;
      c.z = bed.z;
      c.rig.group.visible = true;
      c.rig.group.position.set(bed.x, bed.y + 0.14, bed.z - 0.12);
      c.rig.group.rotation.set(c.healed ? 0 : -Math.PI / 2, bed.rotY, 0);
    });
    this.trappedResidents.forEach((r) => {
      r.rescued = true;
      const bed = this.hospital.beds[r.bedIdx];
      r.x = bed.x;
      r.y = bed.y;
      r.z = bed.z;
      r.rig.group.visible = true;
      r.rig.group.position.set(bed.x, bed.y + 0.18, bed.z - 0.12);
      r.rig.group.rotation.set(r.healed ? 0 : -Math.PI / 2, bed.rotY, 0);
    });
  }

  public performTsunamiInteraction(): boolean {
    if (!this.isPlaying || this.knockedOut || this.isGhost) return false;
    this.audio.init();

    // 1) Equip Doctor White Coat inside Hospital
    if (this.nearDoctorStation && !this.isDoctor) {
      this.isDoctor = true;
      this.doctorCoatOverlay.visible = true;
      this.heroReachTimer = 0.7;
      this.audio.playHealChime();
      this.speakDialogue(
        'ഡോക്ടർ',
        'പേടിക്കേണ്ട, ഞാൻ ഡോക്ടർ കോട്ട് ധരിച്ചു! എല്ലാ രോഗികളെയും ഞാൻ ഇപ്പോൾ ചികിത്സിച്ചു രക്ഷിക്കാം!',
        'doctor',
        5.0,
        0.95,
      );
      this.pushHudSnapshot();
      return true;
    }

    // 2) Treat a patient on a hospital bed as Doctor!
    if (this.nearPatientId) {
      if (!this.isDoctor) {
        this.speakDialogue(
          'നഴ്സ്',
          'ആദ്യം വാതിലിനരികിലുള്ള ഡോക്ടർ കോട്ട് ധരിക്കൂ!',
          'system',
          3.8,
        );
        return true;
      }
      const child = this.rescueChildren.find((c) => c.id === this.nearPatientId);
      const res = this.trappedResidents.find((r) => r.id === this.nearPatientId);
      const p = child || res;
      if (p && !p.healed) {
        p.healed = true;
        this.heroReachTimer = 1.1;
        this.audio.playHealChime();
        this.speakDialogue(
          p.name,
          child ? 'നന്ദി ഡോക്ടർ! ഇപ്പോൾ എനിക്ക് ഒട്ടും പേടിയില്ല, സുഖമായി!' : 'ദൈവം നിങ്ങളെ അനുഗ്രഹിക്കട്ടെ ഡോക്ടർ! ഇപ്പോൾ ആശ്വാസമായി!',
          child ? 'child' : 'resident',
          4.8,
          child ? 1.38 : 0.96,
        );
        const allHealed =
          this.rescueChildren.every((c) => c.healed) && this.trappedResidents.every((r) => r.healed);
        if (allHealed) {
          this.tsunamiPhase = 'completed';
          this.audio.playRescueChime();
          this.callbacks.onToast('എല്ലാവരെയും രക്ഷിച്ചു! നിങ്ങൾ ഒരു മഹാനായ ഡോക്ടറാണ്!');
        }
        this.pushHudSnapshot();
        return true;
      }
    }

    // 3) Pull stranded child onto the floating wooden log by hand!
    if (this.nearChildId) {
      const child = this.rescueChildren.find((c) => c.id === this.nearChildId);
      if (child && !child.rescued) {
        child.rescued = true;
        this.heroReachTimer = 0.9;
        this.audio.playRescueChime();
        this.speakDialogue(
          child.name,
          'നന്ദി ചേട്ടാ, കൈ പിടിച്ചു കയറ്റിയതിന്! ഇപ്പോൾ എനിക്ക് ധൈര്യമായി!',
          'child',
          4.5,
          1.38,
        );
        this.pushHudSnapshot();
        return true;
      }
    }

    // 4) Rescue trapped house/flat resident!
    if (this.nearTrappedResidentId) {
      const res = this.trappedResidents.find((r) => r.id === this.nearTrappedResidentId);
      if (res && !res.rescued) {
        res.rescued = true;
        this.heroReachTimer = 0.9;
        this.audio.playRescueChime();
        this.speakDialogue(
          res.name,
          'ദൈവം നിങ്ങളെ അനുഗ്രഹിക്കട്ടെ! ഞങ്ങൾ വീടിനുള്ളിൽ നിന്നും രക്ഷപ്പെട്ടു!',
          'resident',
          4.8,
          0.95,
        );
        this.pushHudSnapshot();
        return true;
      }
    }

    // 5) Grab & climb onto (or step off) the floating wooden rescue log!
    if (this.onRescueLog) {
      this.onRescueLog = false;
      this.playerX = this.rescueLog.x + 1.9;
      this.playerZ = this.rescueLog.z;
      this.playerY = this.surfaceHeightAt(this.playerX, this.playerZ);
      this.playerRig.group.rotation.z = 0;
      this.callbacks.onToast('തടിയിൽ നിന്ന് ഇറങ്ങി.');
      this.pushHudSnapshot();
      return true;
    } else if (this.nearRescueLog && this.rescueLog.group.visible) {
      this.onRescueLog = true;
      this.activeBoatId = null;
      this.activeVehicleIdx = null;
      this.setPosture('stand', true);
      this.audio.playSplash();
      this.speakDialogue(
        'നായകൻ',
        'തടിയിൽ പിടിച്ചു കയറി! ഇനി കുട്ടികളെയും വീടുകളിൽ കുടുങ്ങിയവരെയും രക്ഷിക്കാം!',
        'doctor',
        4.6,
        0.96,
      );
      this.pushHudSnapshot();
      return true;
    }

    return false;
  }

  private spawnMudSplash(x: number, y: number, z: number) {
    if (this.mudParticles.length > 26) return;
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(this.tsunami.mudSplashGeo, this.tsunami.mudSplashMat);
      m.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4);
      this.scene.add(m);
      this.mudParticles.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 2.4, 2.2 + Math.random() * 1.8, (Math.random() - 0.5) * 2.4),
        life: 0.48,
      });
    }
  }

  private updateTsunamiAmbient(dt: number) {
    // Gentle rolling shoreline foam on the Arabian Sea even before tsunami
    this.tsunami.foamBand.position.z = SEA_START_Z + 2.8 + Math.sin(this.elapsedTotal * 1.6) * 2.1;
    (this.tsunami.foamBand.material as THREE.MeshStandardMaterial).opacity =
      0.48 + Math.sin(this.elapsedTotal * 2.2) * 0.16;
    // Blinking 108 ambulance roof beacons outside the Hospital
    const blink = Math.floor(this.elapsedTotal * 4.5) % 2 === 0;
    this.hospital.ambulanceLights[0].emissiveIntensity = blink ? 2.2 : 0.15;
    this.hospital.ambulanceLights[1].emissiveIntensity = blink ? 0.15 : 2.2;
    this.hospital.monitorScreenMat.emissiveIntensity = 1.0 + Math.sin(this.elapsedTotal * 6.0) * 0.4;
    if (this.hospital.doctorRing.visible) {
      const s = 1 + Math.sin(this.elapsedTotal * 3.8) * 0.08;
      this.hospital.doctorRing.scale.set(s, s, 1);
    }
    // Update mud splash particles
    for (let i = this.mudParticles.length - 1; i >= 0; i--) {
      const p = this.mudParticles[i];
      p.life -= dt;
      p.vel.y -= 9.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(Math.max(0.1, p.life * 2));
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.mudParticles.splice(i, 1);
      }
    }
  }

  private updateTsunamiSystem(dt: number) {
    this.updateTsunamiAmbient(dt);
    if (this.heroReachTimer > 0) this.heroReachTimer -= dt;

    this.inHospital =
      this.playerX >= HOSPITAL_BOUNDS.minX &&
      this.playerX <= HOSPITAL_BOUNDS.maxX &&
      this.playerZ >= HOSPITAL_BOUNDS.minZ &&
      this.playerZ <= HOSPITAL_BOUNDS.maxZ;

    // Automatic timeline progression: 5 min -> Tsunami, 10 min -> Water recedes & turns to Mud
    if (this.tsunamiPhase === 'countdown' && this.playElapsedSec >= TSUNAMI_START_SEC) {
      this.tsunamiPhase = 'tsunami_warning';
      // Spawn floating rescue log drifting right near the player
      this.rescueLog.x = THREE.MathUtils.clamp(this.playerX + 4.5, -120, 120);
      this.rescueLog.z = THREE.MathUtils.clamp(this.playerZ + 6.5, 90, SEA_START_Z - 6);
      this.rescueLog.group.visible = true;
      this.tsunami.waveGroup.position.set(0, 0.4, 468);
      this.tsunami.waveGroup.visible = true;
      this.tsunami.floodMesh.visible = true;
      this.tsunami.debrisGroup.visible = true;
      this.rescueChildren.forEach((c) => (c.rig.group.visible = true));
      this.trappedResidents.forEach((r) => (r.rig.group.visible = true));
    } else if (this.tsunamiPhase === 'tsunami_warning') {
      if (!this.tsunamiWarningSounded) {
        this.tsunamiWarningSounded = true;
        this.audio.playTsunamiSiren();
        this.speakDialogue(
          'മുന്നറിയിപ്പ്',
          'സുനാമി വരുന്നു! വണ്ടികളും ആളുകളും ഒഴുക്കിൽ പെടുന്നു! പെട്ടന്ന് തടിയിൽ പിടിച്ചു കയറൂ!',
          'system',
          6.0,
        );
      }
      // Massive wave surges north across the beach and city!
      this.tsunami.waveGroup.position.z -= dt * 16.5;
      this.floodLevel = THREE.MathUtils.damp(this.floodLevel, 2.35, 0.65, dt);
      this.cameraShake = Math.max(this.cameraShake, 0.35);
      // Animate spray particles blowing over crest
      const sAttr = this.tsunami.sprayPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sAttr.count; i++) {
        let sx = sAttr.getX(i) + this.tsunami.sprayVelocities[i * 3] * dt;
        let sy = sAttr.getY(i) + this.tsunami.sprayVelocities[i * 3 + 1] * dt;
        let sz = sAttr.getZ(i) + this.tsunami.sprayVelocities[i * 3 + 2] * dt;
        if (sy > 25 || sz < -28) {
          sy = 14 + Math.random() * 5;
          sz = -8 - Math.random() * 4;
          sx = (Math.random() - 0.5) * 280;
        }
        sAttr.setXYZ(i, sx, sy, sz);
      }
      sAttr.needsUpdate = true;

      if (this.tsunami.waveGroup.position.z < 280 && !this.floodRoarSounded) {
        this.floodRoarSounded = true;
        this.audio.playTsunamiRoar();
      }
      if (this.tsunami.waveGroup.position.z < 110) {
        this.tsunamiPhase = 'flooding';
        this.tsunami.waveGroup.visible = false;
      }
    } else if (this.tsunamiPhase === 'flooding') {
      this.floodLevel = THREE.MathUtils.damp(this.floodLevel, 2.75, 0.4, dt);
      if (this.playElapsedSec >= MUD_START_SEC) {
        this.tsunamiPhase = 'receding';
        this.onRescueLog = false;
        this.speakDialogue(
          'അനൗൺസ്‌മെന്റ്',
          'വെള്ളം ഇറങ്ങാൻ തുടങ്ങി! എല്ലായിടവും ചെളിയാകുന്നു, ആശുപത്രിയിലേക്ക് പോകാം!',
          'system',
          5.5,
        );
      }
    } else if (this.tsunamiPhase === 'receding') {
      this.floodLevel = THREE.MathUtils.damp(this.floodLevel, -1.2, 0.25, dt);
      this.mudOpacity = THREE.MathUtils.damp(this.mudOpacity, 0.84, 0.28, dt);
      this.tsunami.mudOverlay.visible = true;
      this.tsunami.mudMat.opacity = this.mudOpacity;
      this.tsunami.mudPuddles.forEach((p) => {
        p.visible = true;
        (p.material as THREE.MeshPhysicalMaterial).opacity = this.mudOpacity * 0.86;
      });
      if (this.floodLevel < -0.2) {
        this.tsunamiPhase = 'mud_hospital';
        this.tsunami.floodMesh.visible = false;
        this.tsunami.debrisGroup.visible = false;
        this.rescueLog.group.visible = false;
        this.placePatientsInHospital();
        if (!this.mudNoticeSounded) {
          this.mudNoticeSounded = true;
          this.speakDialogue(
            'ആശുപത്രി',
            'വെള്ളം വറ്റി എല്ലായിടവും ചെളിയായി! ആശുപത്രിയിൽ ഡോക്ടറായി കയറി എല്ലാവരെയും ചികിത്സിച്ചു രക്ഷിക്കൂ!',
            'system',
            6.0,
          );
        }
      }
    }

    if (this.tsunami.floodMesh.visible) {
      this.tsunami.floodMesh.position.y = this.floodLevel;
      this.waterDepthAtPlayer = Math.max(0, this.floodLevel - this.surfaceHeightAt(this.playerX, this.playerZ));
      // Fast-rushing muddy torrent texture scroll (കലങ്ങിയ വെള്ളം കുത്തു ഒഴുക്ക്!)
      const surgeRate = this.tsunamiPhase === 'tsunami_warning' ? 1.45 : this.tsunamiPhase === 'flooding' ? 1.15 : 0.48;
      this.tsunami.floodTex.offset.y -= dt * surgeRate;
      this.tsunami.floodTex.offset.x += Math.sin(this.elapsedTotal * 0.7) * dt * 0.08;
      this.tsunami.waveTex.offset.x += dt * 0.28;
      this.textures.riverNormal.offset.y -= dt * 1.1;

      // Sweep & tumble floating debris (planks, crates, barrels, logs) rapidly inland!
      this.tsunami.debrisGroup.visible = true;
      const baseDebrisSpeed = (this.tsunamiPhase === 'tsunami_warning' ? 13.0 : 9.8);
      for (let i = 0; i < this.tsunami.debrisItems.length; i++) {
        const d = this.tsunami.debrisItems[i];
        d.z -= baseDebrisSpeed * d.speedMul * dt;
        d.x += Math.sin(this.elapsedTotal * 1.4 + d.phase) * 1.6 * dt;
        if (d.z < 110) {
          d.z = 352 + (i % 6) * 4;
          d.x = -85 + ((i * 37) % 170);
        }
        const bob = Math.sin(this.elapsedTotal * 3.4 + d.phase) * 0.22;
        d.mesh.position.set(d.x, Math.max(1.05, this.floodLevel + 0.04 + bob), d.z);
        d.mesh.rotation.x += d.rotSpdX * dt;
        d.mesh.rotation.y += d.rotSpdY * dt;
        d.mesh.rotation.z += d.rotSpdZ * dt;
      }

      // Gently sweep idle standing player north even without movement input
      if (this.waterDepthAtPlayer > 0.7 && !this.onRescueLog && this.activeVehicleIdx === null && !this.inHospital && !this.isCaptured && !this.perchedTree && !this.currentTreehouse) {
        this.playerZ = THREE.MathUtils.clamp(this.playerZ - dt * 2.2, WATERFALL_Z + 12, CITY_END_Z - 4);
      }
    } else {
      this.waterDepthAtPlayer = 0;
      this.tsunami.debrisGroup.visible = false;
    }

    // Drift & bob rescue log gently when not ridden
    if (this.rescueLog.group.visible && !this.onRescueLog) {
      const bob = Math.sin(this.elapsedTotal * 2.5) * 0.14;
      const base = Math.max(this.surfaceHeightAt(this.rescueLog.x, this.rescueLog.z) + 0.12, this.floodLevel + 0.08);
      this.rescueLog.y = base + bob;
      this.rescueLog.group.position.set(this.rescueLog.x, this.rescueLog.y, this.rescueLog.z);
      this.rescueLog.group.rotation.z = Math.sin(this.elapsedTotal * 2.0) * 0.05;
      this.rescueLog.ringMesh.visible = true;
      const rs = 1 + Math.sin(this.elapsedTotal * 4) * 0.12;
      this.rescueLog.ringMesh.scale.set(rs, rs, 1);
    } else if (this.onRescueLog) {
      this.rescueLog.ringMesh.visible = false;
    }

    // Check proximity to floating rescue log, children, trapped residents, doctor station & hospital patients
    this.nearRescueLog =
      this.rescueLog.group.visible &&
      !this.onRescueLog &&
      Math.hypot(this.playerX - this.rescueLog.x, this.playerZ - this.rescueLog.z) < 5.6;

    this.nearChildId = null;
    this.nearTrappedResidentId = null;
    this.nearPatientId = null;
    this.nearDoctorStation =
      this.inHospital &&
      !this.isDoctor &&
      Math.hypot(this.playerX - this.hospital.doctorStation.x, this.playerZ - this.hospital.doctorStation.z) < 3.6;

    const inFloodPhase = this.tsunamiPhase === 'tsunami_warning' || this.tsunamiPhase === 'flooding';
    const inHospitalPhase = this.tsunamiPhase === 'mud_hospital' || this.tsunamiPhase === 'completed';

    // Update Children animations & seated positions on rescue log OR hospital beds
    for (const c of this.rescueChildren) {
      if (!c.rig.group.visible) continue;
      if (inHospitalPhase) {
        c.rig.group.rotation.x = THREE.MathUtils.damp(c.rig.group.rotation.x, c.healed ? 0 : -Math.PI / 2, 6, dt);
        c.rig.leftArm.rotation.x = c.healed ? -2.3 + Math.sin(this.elapsedTotal * 7 + c.seatIdx) * 0.35 : -0.3;
        c.rig.rightArm.rotation.x = c.healed ? -2.3 - Math.sin(this.elapsedTotal * 7 + c.seatIdx) * 0.35 : -0.3;
        if (!c.healed && this.inHospital && Math.hypot(this.playerX - c.x, this.playerZ - c.z) < 3.4) {
          this.nearPatientId = c.id;
        }
      } else if (c.rescued) {
        const off = this.rescueLog.seatOffsets[c.seatIdx];
        const sinY = Math.sin(this.rescueLog.rotY);
        const cosY = Math.cos(this.rescueLog.rotY);
        c.x = this.rescueLog.x + off.x * cosY + off.z * sinY;
        c.z = this.rescueLog.z - off.x * sinY + off.z * cosY;
        c.y = this.rescueLog.y + off.y - 0.14;
        c.rig.group.position.set(c.x, c.y, c.z);
        c.rig.group.rotation.set(0, this.rescueLog.rotY, this.rescueLog.group.rotation.z * 0.5);
        c.rig.leftLeg.rotation.x = -1.35;
        c.rig.rightLeg.rotation.x = -1.35;
        c.rig.leftArm.rotation.x = -0.9;
        c.rig.rightArm.rotation.x = -0.9;
      } else if (inFloodPhase) {
        const waveY = Math.max(this.surfaceHeightAt(c.homeX, c.homeZ), this.floodLevel - 0.35);
        c.y = waveY + Math.sin(this.elapsedTotal * 4.2 + c.seatIdx) * 0.18;
        c.rig.group.position.set(c.x, c.y, c.z);
        c.rig.group.rotation.y = Math.atan2(this.playerX - c.x, this.playerZ - c.z);
        c.rig.leftArm.rotation.x = -2.5 + Math.sin(this.elapsedTotal * 8 + c.seatIdx) * 0.45;
        c.rig.rightArm.rotation.x = -2.5 - Math.sin(this.elapsedTotal * 8 + c.seatIdx) * 0.45;
        const d = Math.hypot(this.playerX - c.x, this.playerZ - c.z);
        if (d < 5.2 && !this.nearChildId) {
          this.nearChildId = c.id;
        }
        if (d < 22 && this.elapsedTotal - this.lastAmbientCryAt > 8.5) {
          this.lastAmbientCryAt = this.elapsedTotal;
          this.speakDialogue(c.name, c.cryLine, 'child', 3.8, 1.38);
        }
      }
    }

    // Update Trapped House Residents animations & positions
    for (const r of this.trappedResidents) {
      if (!r.rig.group.visible) continue;
      if (inHospitalPhase) {
        r.rig.group.rotation.x = THREE.MathUtils.damp(r.rig.group.rotation.x, r.healed ? 0 : -Math.PI / 2, 6, dt);
        r.rig.leftArm.rotation.x = r.healed ? -2.2 + Math.sin(this.elapsedTotal * 6 + r.seatIdx) * 0.32 : -0.25;
        r.rig.rightArm.rotation.x = r.healed ? -2.2 - Math.sin(this.elapsedTotal * 6 + r.seatIdx) * 0.32 : -0.25;
        if (!r.healed && this.inHospital && !this.nearPatientId && Math.hypot(this.playerX - r.x, this.playerZ - r.z) < 3.5) {
          this.nearPatientId = r.id;
        }
      } else if (r.rescued) {
        const off = this.rescueLog.seatOffsets[r.seatIdx];
        const sinY = Math.sin(this.rescueLog.rotY);
        const cosY = Math.cos(this.rescueLog.rotY);
        r.x = this.rescueLog.x + off.x * cosY + off.z * sinY;
        r.z = this.rescueLog.z - off.x * sinY + off.z * cosY;
        r.y = this.rescueLog.y + off.y - 0.1;
        r.rig.group.position.set(r.x, r.y, r.z);
        r.rig.group.rotation.set(0, this.rescueLog.rotY, this.rescueLog.group.rotation.z * 0.5);
        r.rig.leftLeg.rotation.x = -1.35;
        r.rig.rightLeg.rotation.x = -1.35;
        r.rig.leftArm.rotation.x = -0.8;
        r.rig.rightArm.rotation.x = -0.8;
      } else if (inFloodPhase) {
        const ry = Math.max(r.homeY, this.floodLevel - 0.25);
        r.rig.group.position.set(r.homeX, ry, r.homeZ);
        r.rig.group.rotation.y = Math.atan2(this.playerX - r.homeX, this.playerZ - r.homeZ);
        r.rig.leftArm.rotation.x = -2.4 + Math.sin(this.elapsedTotal * 7 + r.seatIdx) * 0.4;
        r.rig.rightArm.rotation.x = -2.4 - Math.sin(this.elapsedTotal * 7 + r.seatIdx) * 0.4;
        const d = Math.hypot(this.playerX - r.homeX, this.playerZ - r.homeZ);
        if (d < 6.4 && !this.nearTrappedResidentId) {
          this.nearTrappedResidentId = r.id;
        }
        if (d < 24 && this.elapsedTotal - this.lastAmbientCryAt > 8.5) {
          this.lastAmbientCryAt = this.elapsedTotal;
          this.speakDialogue(r.name, r.cryLine, 'resident', 4.0, 0.96);
        }
      }
    }

    this.hospital.doctorRing.visible = !this.isDoctor;
  }

  public dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    this.voiceManager.dispose();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('resize', this.onResize);

    const dom = this.renderer.domElement;
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('mousedown', this.onMouseDown);
    dom.removeEventListener('touchstart', this.onTouchStart);
    dom.removeEventListener('touchmove', this.onTouchMove);
    dom.removeEventListener('touchend', this.onTouchEnd);
    dom.removeEventListener('touchcancel', this.onTouchEnd);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.audio.dispose();
    this.city.dispose();
    this.tsunami.dispose();
    this.hospital.dispose();
    this.police.dispose();
    this.world.riverReflector.dispose();
    this.bloodDropGeo.dispose();
    this.bloodDropMat.dispose();
    this.bloodDecalGeo.dispose();
    this.bloodDecals.forEach((bd) => (bd.mesh.material as THREE.Material).dispose());
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.textures.disposeAll();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
