import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export type VillaCameraId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface VillaCameraPreset {
  id: VillaCameraId;
  label: string;
  pos: [number, number, number];
  look: [number, number, number];
}

export const VILLA_CAMERA_PRESETS: VillaCameraPreset[] = [
  { id: 0, label: 'വൈഡ്', pos: [-56, 36, 138], look: [8, 22, -10] },
  { id: 1, label: 'വെള്ളച്ചാട്ടം', pos: [-38, 16, 56], look: [-22, 22, -26] },
  { id: 2, label: 'സീപ്ലെയിൻ', pos: [44, 14, 108], look: [4, 4, 62] },
  { id: 3, label: 'ഗ്ലാസ് വില്ല', pos: [28, 34, 24], look: [16, 33, -6] },
  { id: 4, label: 'ഫ്രെസ്നെൽ ചില്ല്', pos: [34, 34.5, 4], look: [15, 33.2, -9] },
  { id: 5, label: 'ഉള്ളിലെ മുറി', pos: [19.5, 33.2, -2.5], look: [13, 32.8, -11] },
  { id: 6, label: 'അടുക്കള LED', pos: [11.5, 33.0, -4.0], look: [16.5, 32.7, -12.5] },
  { id: 7, label: 'തേയില മലകൾ', pos: [-86, 54, 72], look: [24, 30, -40] },
  { id: 8, label: 'തീരം & തെങ്ങ്', pos: [74, 18, 92], look: [-10, 14, 32] },
];

export interface KeralaVillaHudState {
  cameraIndex: VillaCameraId;
  autoOrbit: boolean;
  filmGradeOn: boolean;
  hazeOn: boolean;
  interiorWarmth: number;
  sunAngleDeg: number;
  instanceCounts: { tea: number; trees: number; palms: number; droplets: number };
}

// Deterministic noise helpers for hills, cliffs, textures & instanced foliage placement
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
    freq *= 2.04;
    amp *= 0.5;
  }
  return sum;
}

// Terrain height function: lagoon shore (z > 30) -> cliff drop (z ~ 2 to -26) -> terraced plateau & distant mountains
function terrainHeightAt(x: number, z: number): number {
  // Distance mountains far behind the villa (z < -110)
  const farBlend = THREE.MathUtils.smoothstep(-z, 85, 310);
  const farMtns = farBlend * (28 + fbm2(x * 0.008 + 2.3, z * 0.008 + 1.1, 4) * 95);

  // Foreground coastal plateau & cliff shelf
  const baseCliffLine = -6 + Math.sin(x * 0.032) * 14 + Math.cos(x * 0.014 + 0.8) * 9;
  const cliffT = THREE.MathUtils.smoothstep(baseCliffLine - z, -12, 22);

  // Gentle villa flat pad around (16, -9) at y ~ 30.8 so glass house sits solidly
  const dxV = x - 16;
  const dzV = z + 9;
  const villaFlat = Math.exp(-(dxV * dxV) / (26 * 26) - (dzV * dzV) / (18 * 18));

  // Waterfall notch carved near (-22, -16)
  const dxW = x + 22;
  const dzW = z + 18;
  const notch = Math.exp(-(dxW * dxW) / (14 * 14) - (dzW * dzW) / (18 * 18)) * 6.5;

  const ridgeNoise = fbm2(x * 0.022 + 5.1, z * 0.022 + 3.4, 4);
  const hillH = cliffT * (29 + (ridgeNoise - 0.35) * 32) - notch;
  const plateauY = THREE.MathUtils.lerp(hillH, 30.8, villaFlat * 0.96);

  // Sandy lagoon shore slope near z = 14..52
  const shoreMask = 1 - cliffT;
  const beachY = shoreMask * (Math.max(-3.8, (22 - z) * 0.14) + (noise2(x * 0.06, z * 0.06) - 0.5) * 0.85);

  // Gently lift eastern/western flanks for framing tea hills
  const flank = THREE.MathUtils.smoothstep(Math.abs(x), 55, 190) * (10 + fbm2(x * 0.018, z * 0.018, 3) * 28);

  return Math.max(-4.5, plateauY + beachY + flank + farMtns);
}

// Keep all instanced trees/tea/palms clear of camera viewpoints & villa pad
function isNearCameraPath(x: number, z: number): boolean {
  // Keep villa & patio clear
  if (Math.hypot(x - 16, z + 9) < 16) return true;
  // Keep waterfall face & plunge pool clear
  if (Math.hypot(x + 22, z + 12) < 16) return true;
  // Keep seaplane corridor & camera sightlines clear
  for (const p of VILLA_CAMERA_PRESETS) {
    if (Math.hypot(x - p.pos[0], z - p.pos[2]) < 11) return true;
    const midX = (p.pos[0] + p.look[0]) * 0.5;
    const midZ = (p.pos[2] + p.look[2]) * 0.5;
    if (Math.hypot(x - midX, z - midZ) < 6.5) return true;
  }
  return false;
}

function createProceduralRockTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n1 = fbm2(x * 0.045, y * 0.045, 4);
      const n2 = fbm2(x * 0.14 + 7.1, y * 0.14 + 3.2, 3);
      const crack = Math.abs(Math.sin((x * 0.08 + n1 * 4.5))) < 0.055 ? -26 : 0;
      const base = 92 + n1 * 68 + n2 * 24 + crack;
      const idx = (y * size + x) * 4;
      img.data[idx] = THREE.MathUtils.clamp(base + 12, 30, 210);
      img.data[idx + 1] = THREE.MathUtils.clamp(base + 5, 30, 200);
      img.data[idx + 2] = THREE.MathUtils.clamp(base - 4, 28, 188);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createProceduralGrassTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n1 = fbm2(x * 0.05 + 11.4, y * 0.05 + 8.7, 4);
      const n2 = noise2(x * 0.25, y * 0.25);
      const idx = (y * size + x) * 4;
      img.data[idx] = THREE.MathUtils.clamp(46 + n1 * 38 + n2 * 14, 20, 128);
      img.data[idx + 1] = THREE.MathUtils.clamp(86 + n1 * 62 + n2 * 18, 42, 178);
      img.data[idx + 2] = THREE.MathUtils.clamp(32 + n1 * 24 + n2 * 8, 14, 90);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftMistTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(235, 246, 255, 0.55)');
  g.addColorStop(0.42, 'rgba(218, 238, 252, 0.28)');
  g.addColorStop(0.75, 'rgba(195, 224, 245, 0.08)');
  g.addColorStop(1.0, 'rgba(195, 224, 245, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkyCubeEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#1e5799');
  grad.addColorStop(0.32, '#62a4da');
  grad.addColorStop(0.5, '#c8e4f5'); // bright coastal horizon
  grad.addColorStop(0.56, '#3a6646'); // green tea hills band
  grad.addColorStop(0.76, '#1c4d66'); // turquoise lagoon
  grad.addColorStop(1.0, '#0f2833');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  // Warm sun highlight disk
  const sg = ctx.createRadialGradient(390, 92, 2, 390, 92, 38);
  sg.addColorStop(0.0, 'rgba(255,250,224,1.0)');
  sg.addColorStop(0.3, 'rgba(255,232,175,0.6)');
  sg.addColorStop(1.0, 'rgba(255,220,150,0.0)');
  ctx.fillStyle = sg;
  ctx.fillRect(340, 42, 100, 100);
  // Soft coastal cumulus puffs
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    ctx.ellipse((i * 41) % 512, 74 + (i % 3) * 14, 34 + (i % 4) * 9, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(tex).texture;
  tex.dispose();
  pmrem.dispose();
  return env;
}

// Custom AgX-inspired Film Grade Shader (warm highlights, cool shadows, +25% saturation, subtle sharpen, vignette & grain)
const AGX_FILM_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uEnabled: { value: 1.0 },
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
    uniform float uTime;
    uniform vec2 uResolution;
    uniform float uEnabled;
    varying vec2 vUv;

    // Lightweight AgX-inspired soft contrast & roll-off curve
    vec3 agxCurve(vec3 x) {
      x = max(x, vec3(0.0));
      vec3 a = x * (x + 0.0245786) - 0.000090537;
      vec3 b = x * (0.983729 * x + 0.4329510) + 0.238081;
      return clamp(a / b, 0.0, 1.0);
    }

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      if (uEnabled < 0.5) {
        gl_FragColor = vec4(col, 1.0);
        return;
      }

      // Gentle unsharp-mask light sharpening
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec3 blur = (
        texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb +
        texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb +
        texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb +
        texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb
      ) * 0.25;
      col = max(vec3(0.0), col + (col - blur) * 0.22);

      // Soft AgX film contrast curve
      col = agxCurve(col * 1.12);

      // Warm highlights & cool shadows split-toning
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.95, 0.99, 1.06);
      vec3 highTint = vec3(1.05, 1.01, 0.94);
      col *= mix(shadowTint, highTint, smoothstep(0.18, 0.82, lum));

      // ~25% richer cinematic saturation
      col = mix(vec3(lum), col, 1.25);

      // Soft optical vignette
      vec2 vigUv = vUv - 0.5;
      float vig = 1.0 - smoothstep(0.36, 0.92, length(vigUv) * 1.32);
      col *= mix(0.76, 1.0, vig);

      // Fine subtle film grain
      float grain = (rand(vUv * uResolution + fract(uTime) * 37.0) - 0.5) * 0.018;
      col = clamp(col + grain, 0.0, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class KeralaVillaEngine {
  private container: HTMLElement;
  private onHud: (s: KeralaVillaHudState) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private gradePass: ShaderPass;

  private sunLight!: THREE.DirectionalLight;
  private envTex!: THREE.Texture;
  private terrainMat!: THREE.ShaderMaterial;
  private waterfallMats: THREE.ShaderMaterial[] = [];
  private waterMat!: THREE.MeshPhysicalMaterial;
  private mistSprites: THREE.Sprite[] = [];
  private wfDroplets!: THREE.Points;
  private wfDropVel!: Float32Array;
  private wfDropBase!: Float32Array;
  private seaplaneGroup!: THREE.Group;
  private planeSpray!: THREE.Points;
  private planeSprayVel!: Float32Array;
  private planeProp!: THREE.Mesh;
  private interiorLights: THREE.PointLight[] = [];
  private kitchenStripMat!: THREE.MeshStandardMaterial;

  private cameraIndex: VillaCameraId = 0;
  private autoOrbit = true;
  private filmGradeOn = true;
  private hazeOn = true;
  private interiorWarmth = 1.0;
  private sunAngleDeg = 28;
  private orbitYaw = 0;
  private orbitPitch = 0;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private camPosTarget = new THREE.Vector3(-56, 36, 138);
  private camLookTarget = new THREE.Vector3(8, 22, -10);
  private currentLook = new THREE.Vector3(8, 22, -10);
  private elapsed = 0;
  private lastTime = performance.now();
  private rafId = 0;
  private destroyed = false;
  private isMobile: boolean;
  private isSoftwareGl: boolean;
  private counts = { tea: 0, trees: 0, palms: 0, droplets: 0 };

  constructor(container: HTMLElement, onHud: (s: KeralaVillaHudState) => void) {
    this.container = container;
    this.onHud = onHud;
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || Math.min(w, h) < 700;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isMobile,
      powerPreference: 'high-performance',
    });
    const gl = this.renderer.getContext();
    const rendererInfo = String(gl.getParameter(gl.RENDERER) || '');
    this.isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(rendererInfo);

    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bc7e6);
    this.envTex = createSkyCubeEnv(this.renderer);
    this.scene.environment = this.envTex;

    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.35, 950);
    this.camera.position.copy(this.camPosTarget);
    this.camera.lookAt(this.camLookTarget);

    // Post-Processing: RenderPass -> Gentle Selective Bloom -> AgX Film Grade ShaderPass
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.55, 0.88);
    this.composer.addPass(this.bloomPass);
    this.gradePass = new ShaderPass(AGX_FILM_GRADE_SHADER);
    this.gradePass.uniforms.uResolution.value.set(w, h);
    this.composer.addPass(this.gradePass);

    this.buildSkyAndLights();
    this.buildDualScaleSlopeTerrainAndCliff();
    this.buildLagoonWater();
    this.buildInstancedVegetation();
    this.buildWaterfallAndDroplets();
    this.buildGlassVillaWithInterior();
    this.buildSeaplaneWithFloatSpray();

    this.setCameraPreset(0, true);
    this.bindEvents();
    this.pushHud();
    this.tick();
  }

  private buildSkyAndLights() {
    // Atmospheric sky dome fading cleanly to pale coastal blue haze near horizon
    const skyGeo = new THREE.SphereGeometry(760, 28, 18);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x1f63aa) },
        uMid: { value: new THREE.Color(0x6db0e0) },
        uHorizon: { value: new THREE.Color(0xd2e9f8) },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        varying vec3 vDir;
        void main() {
          float y = clamp(vDir.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.25, y));
          col = mix(col, uTop, smoothstep(0.25, 0.85, y));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Cool sky fill + warm hill bounce hemisphere
    const hemi = new THREE.HemisphereLight(0xaad5f7, 0x3b4d32, 0.88);
    this.scene.add(hemi);

    // 0.9° angular sun lamp with crisp-near / soft-far PCFSoftShadowMap!
    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.55);
    this.sunLight.castShadow = true;
    const sSize = this.isMobile || this.isSoftwareGl ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(sSize, sSize);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 360;
    this.sunLight.shadow.camera.left = -110;
    this.sunLight.shadow.camera.right = 110;
    this.sunLight.shadow.camera.top = 95;
    this.sunLight.shadow.camera.bottom = -85;
    this.sunLight.shadow.bias = -0.00055;
    this.sunLight.shadow.normalBias = 0.045;
    this.sunLight.shadow.radius = 2.9; // ~0.9 deg sun penumbra softness
    this.updateSunPosition();
    this.scene.add(this.sunLight);
  }

  private updateSunPosition() {
    const rad = THREE.MathUtils.degToRad(this.sunAngleDeg);
    const elev = Math.sin(rad) * 140;
    const dist = Math.cos(rad) * 165;
    this.sunLight.position.set(dist * 0.72, Math.max(24, elev), dist * 0.68);
  }

  private buildDualScaleSlopeTerrainAndCliff() {
    const rockTex = createProceduralRockTexture();
    const grassTex = createProceduralGrassTexture();

    // High-resolution terrain spanning foreground lagoon, cliff wall & distant pale-blue mountains
    const segs = this.isMobile || this.isSoftwareGl ? 120 : 185;
    const geo = new THREE.PlaneGeometry(580, 580, segs, segs);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, -90);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, terrainHeightAt(pos.getX(i), pos.getZ(i)));
    }
    geo.computeVertexNormals();

    // Custom GLSL Material:
    // - Mixes TWO texture scales on the ground so NO pattern ever repeats!
    // - Blends rugged rock on steep slopes vs lush grass on gentle slopes!
    // - Adds light blue distance haze starting gently after 200m (never grey!)
    this.terrainMat = new THREE.ShaderMaterial({
      uniforms: {
        uRockTex: { value: rockTex },
        uGrassTex: { value: grassTex },
        uSunDir: { value: this.sunLight.position.clone().normalize() },
        uHazeOn: { value: 1.0 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform sampler2D uRockTex;
        uniform sampler2D uGrassTex;
        uniform vec3 uSunDir;
        uniform float uHazeOn;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;

        void main() {
          vec2 uvNear = vWorldPos.xz * 0.085;
          vec2 uvFar  = vWorldPos.xz * 0.019 + vec2(0.37, 0.71);

          // Anti-tiling: blend two different scales for both rock and grass!
          vec3 grassA = texture2D(uGrassTex, uvNear).rgb;
          vec3 grassB = texture2D(uGrassTex, uvFar).rgb;
          vec3 grassCol = mix(grassA, grassB, 0.45);

          // Triplanar-style vertical cliff mapping so steep cliff walls never stretch
          vec2 cliffUv = vec2((vWorldPos.x + vWorldPos.z) * 0.07, vWorldPos.y * 0.095);
          vec3 rockA = texture2D(uRockTex, cliffUv).rgb;
          vec3 rockB = texture2D(uRockTex, cliffUv * 0.27 + vec2(0.5, 0.2)).rgb;
          vec3 rockCol = mix(rockA, rockB, 0.42);

          // Steep slopes -> rock, gentle slopes -> grass
          float upDot = clamp(vWorldNormal.y, 0.0, 1.0);
          float rockMask = 1.0 - smoothstep(0.62, 0.86, upDot);
          vec3 baseCol = mix(grassCol, rockCol, rockMask);

          // Warm sandy coastal beach band right near waterline (y < 2.2)
          float sandMask = (1.0 - smoothstep(-0.5, 2.6, vWorldPos.y)) * smoothstep(0.45, 0.85, upDot);
          vec3 sandCol = vec3(0.79, 0.71, 0.56);
          baseCol = mix(baseCol, sandCol, sandMask * 0.85);

          // Wet dark rock band along waterfall plunge zone
          float wfDist = length(vWorldPos.xz - vec2(-22.0, -14.0));
          float wetMask = (1.0 - smoothstep(10.0, 22.0, wfDist)) * (1.0 - smoothstep(2.0, 32.0, vWorldPos.y));
          baseCol *= mix(1.0, 0.52, wetMask * 0.7);

          // Lambert + subtle cool sky ambient lighting
          float diff = max(dot(normalize(vWorldNormal), normalize(uSunDir)), 0.0);
          vec3 lit = baseCol * (vec3(0.32, 0.41, 0.52) + vec3(1.08, 0.98, 0.86) * diff * 0.92);

          // Light blue distance haze: minimal in first 200m, softly paling far mountains!
          if (uHazeOn > 0.5) {
            float dist = length(cameraPosition - vWorldPos);
            float hazeT = smoothstep(45.0, 560.0, dist);
            float nearGuard = mix(0.04, 0.78, smoothstep(160.0, 480.0, dist));
            vec3 hazeCol = vec3(0.74, 0.86, 0.97); // pale sky blue, NEVER grey!
            lit = mix(lit, hazeCol, hazeT * nearGuard);
          }

          gl_FragColor = vec4(lit, 1.0);
        }
      `,
    });

    const terrain = new THREE.Mesh(geo, this.terrainMat);
    terrain.receiveShadow = true;
    this.scene.add(terrain);

    // Overlapping scanned-style sculpted cliff rock slabs at varied sizes & angles (InstancedMesh!)
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 2);
    const rPos = rockGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < rPos.count; i++) {
      const vx = rPos.getX(i);
      const vy = rPos.getY(i);
      const vz = rPos.getZ(i);
      const disp = 0.76 + fbm2(vx * 2.1 + 3.1, vy * 2.1 + vz * 1.4, 3) * 0.48;
      rPos.setXYZ(i, vx * disp * 1.25, vy * disp * 0.92, vz * disp * 1.05);
    }
    rockGeo.computeVertexNormals();
    const rockMat = new THREE.MeshStandardMaterial({
      map: rockTex,
      roughness: 0.9,
      metalness: 0.04,
      color: 0xc2b9ae,
    });
    const cliffRockCount = this.isMobile || this.isSoftwareGl ? 130 : 210;
    const cliffRocks = new THREE.InstancedMesh(rockGeo, rockMat, cliffRockCount);
    cliffRocks.castShadow = true;
    cliffRocks.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < cliffRockCount; i++) {
      const rx = -105 + hash2(i, 1.2) * 200;
      const baseCliffLine = -6 + Math.sin(rx * 0.032) * 14 + Math.cos(rx * 0.014 + 0.8) * 9;
      const rz = baseCliffLine - 14 + hash2(i, 2.7) * 26;
      const ry = terrainHeightAt(rx, rz);
      const s = 2.4 + hash2(i, 3.9) * 6.8;
      dummy.position.set(rx, ry - s * 0.25, rz);
      dummy.rotation.set(hash2(i, 4.1) * Math.PI, hash2(i, 5.3) * Math.PI * 2, hash2(i, 6.2) * Math.PI);
      dummy.scale.set(s * (0.85 + hash2(i, 7.1) * 0.65), s * (0.7 + hash2(i, 8.2) * 0.9), s * (0.8 + hash2(i, 9.4) * 0.5));
      dummy.updateMatrix();
      cliffRocks.setMatrixAt(i, dummy.matrix);
      cliffRocks.setColorAt(i, new THREE.Color().setHSL(0.08, 0.08, 0.62 + hash2(i, 10.1) * 0.28));
    }
    cliffRocks.computeBoundingSphere();
    if (cliffRocks.instanceColor) cliffRocks.instanceColor.needsUpdate = true;
    this.scene.add(cliffRocks);
  }

  private buildLagoonWater() {
    const waterGeo = new THREE.PlaneGeometry(640, 420, 48, 32);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b657d,
      roughness: 0.08,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.92,
      reflectivity: 0.9,
    });
    const water = new THREE.Mesh(waterGeo, this.waterMat);
    water.position.set(0, 0.2, 165);
    water.receiveShadow = true;
    this.scene.add(water);
  }

  private buildInstancedVegetation() {
    const dummy = new THREE.Object3D();

    // 1. THOUSANDS OF CONTOUR TEA BUSHES (1 draw call via InstancedMesh!)
    const teaGeo = new THREE.DodecahedronGeometry(1.0, 1);
    teaGeo.scale(1.55, 0.52, 1.05);
    const teaMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.02,
    });
    const teaMax = this.isMobile || this.isSoftwareGl ? 900 : 1850;
    const teaMatrices: THREE.Matrix4[] = [];
    const teaColors: THREE.Color[] = [];

    for (let ring = 0; ring < 26 && teaMatrices.length < teaMax; ring++) {
      const targetH = 12 + ring * 2.15;
      for (let s = 0; s < 96 && teaMatrices.length < teaMax; s++) {
        const tx = -128 + s * 2.7 + (ring % 2) * 1.1;
        const tz = -112 + hash2(ring, s) * 102;
        const ty = terrainHeightAt(tx, tz);
        if (Math.abs(ty - targetH) > 2.2) continue;
        if (isNearCameraPath(tx, tz)) continue;
        const upCheck =
          Math.abs(terrainHeightAt(tx + 2, tz) - terrainHeightAt(tx - 2, tz)) +
          Math.abs(terrainHeightAt(tx, tz + 2) - terrainHeightAt(tx, tz - 2));
        if (upCheck > 4.2) continue; // gentle contour slopes only

        dummy.position.set(tx, ty + 0.3, tz);
        dummy.rotation.set(0, Math.atan2(0.4, 1) + (hash2(s, ring) - 0.5) * 0.4, 0);
        const sc = 0.85 + hash2(ring * 3.1, s * 2.7) * 0.55;
        dummy.scale.set(sc * 1.1, sc * 0.9, sc);
        dummy.updateMatrix();
        teaMatrices.push(dummy.matrix.clone());
        teaColors.push(new THREE.Color().setHSL(0.25 + (hash2(s, ring) - 0.5) * 0.04, 0.52, 0.28 + hash2(ring, s + 5) * 0.14));
      }
    }
    const teaMesh = new THREE.InstancedMesh(teaGeo, teaMat, teaMatrices.length);
    teaMesh.receiveShadow = true;
    teaMatrices.forEach((m, idx) => {
      teaMesh.setMatrixAt(idx, m);
      teaMesh.setColorAt(idx, teaColors[idx]);
    });
    teaMesh.computeBoundingSphere();
    if (teaMesh.instanceColor) teaMesh.instanceColor.needsUpdate = true;
    this.scene.add(teaMesh);
    this.counts.tea = teaMatrices.length;

    // 2. PATCHES OF INSTANCED TREES (1 mesh trunk + 1 mesh canopy!)
    const treeTrunkGeo = new THREE.CylinderGeometry(0.18, 0.44, 7.6, 6);
    treeTrunkGeo.translate(0, 3.8, 0);
    const treeCrownGeo = new THREE.IcosahedronGeometry(2.85, 1);
    treeCrownGeo.scale(1.15, 0.88, 1.15);
    const treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.94 });
    const treeCrownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });

    const treeMax = this.isMobile || this.isSoftwareGl ? 320 : 620;
    const tMatrices: THREE.Matrix4[] = [];
    const cMatrices: THREE.Matrix4[] = [];
    const cColors: THREE.Color[] = [];
    for (let i = 0; i < 2200 && tMatrices.length < treeMax; i++) {
      const tx = -150 + hash2(i, 12.1) * 300;
      const tz = -165 + hash2(i, 19.3) * 165;
      // Natural cluster patches via noise
      if (fbm2(tx * 0.032 + 4.4, tz * 0.032 + 1.2, 2) < 0.48) continue;
      if (isNearCameraPath(tx, tz)) continue;
      const ty = terrainHeightAt(tx, tz);
      if (ty < 4.5 || ty > 72) continue;
      const sc = 0.85 + hash2(i, 21.7) * 1.15;
      dummy.position.set(tx, ty - 0.5, tz);
      dummy.rotation.set(0, hash2(i, 23.1) * Math.PI * 2, 0);
      dummy.scale.set(sc, sc * (0.9 + hash2(i, 24.4) * 0.4), sc);
      dummy.updateMatrix();
      tMatrices.push(dummy.matrix.clone());

      dummy.position.set(tx, ty + 7.2 * sc, tz);
      dummy.scale.set(sc * 1.05, sc * 0.95, sc * 1.05);
      dummy.updateMatrix();
      cMatrices.push(dummy.matrix.clone());
      cColors.push(new THREE.Color().setHSL(0.28 + (hash2(i, 26.2) - 0.5) * 0.06, 0.42, 0.24 + hash2(i, 27.1) * 0.14));
    }
    const trunkInst = new THREE.InstancedMesh(treeTrunkGeo, treeTrunkMat, tMatrices.length);
    const crownInst = new THREE.InstancedMesh(treeCrownGeo, treeCrownMat, cMatrices.length);
    crownInst.castShadow = !this.isMobile;
    tMatrices.forEach((m, i) => trunkInst.setMatrixAt(i, m));
    cMatrices.forEach((m, i) => {
      crownInst.setMatrixAt(i, m);
      crownInst.setColorAt(i, cColors[i]);
    });
    trunkInst.computeBoundingSphere();
    crownInst.computeBoundingSphere();
    if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
    this.scene.add(trunkInst, crownInst);
    this.counts.trees = tMatrices.length;

    // 3. COCONUT PALMS LINING THE SHORE (Instanced!)
    const palmTrunkGeo = new THREE.CylinderGeometry(0.14, 0.28, 9.8, 6);
    palmTrunkGeo.translate(0, 4.9, 0);
    const palmCrownGeo = new THREE.ConeGeometry(2.6, 1.4, 7);
    palmCrownGeo.rotateX(Math.PI);
    const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x7c6852, roughness: 0.92 });
    const palmCrownMat = new THREE.MeshStandardMaterial({ color: 0x3f7a2d, roughness: 0.78 });

    const palmMax = this.isMobile || this.isSoftwareGl ? 65 : 130;
    const pT: THREE.Matrix4[] = [];
    const pC: THREE.Matrix4[] = [];
    for (let i = 0; i < 650 && pT.length < palmMax; i++) {
      const px = -140 + hash2(i, 31.1) * 280;
      const pz = 2 + hash2(i, 33.4) * 32;
      const py = terrainHeightAt(px, pz);
      if (py < 0.5 || py > 5.8) continue;
      if (isNearCameraPath(px, pz)) continue;
      const leanX = (hash2(i, 35.7) - 0.5) * 0.28;
      const leanZ = 0.14 + hash2(i, 36.2) * 0.2;
      const sc = 0.8 + hash2(i, 37.9) * 0.55;
      dummy.position.set(px, py - 0.3, pz);
      dummy.rotation.set(leanZ, hash2(i, 38.4) * Math.PI * 2, leanX);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      pT.push(dummy.matrix.clone());

      const tip = new THREE.Vector3(0, 9.4 * sc, 0).applyEuler(dummy.rotation).add(dummy.position);
      dummy.position.copy(tip);
      dummy.rotation.set(0, hash2(i, 39.2) * Math.PI * 2, 0);
      dummy.scale.set(sc * 1.15, sc, sc * 1.15);
      dummy.updateMatrix();
      pC.push(dummy.matrix.clone());
    }
    const pTrunkInst = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, pT.length);
    const pCrownInst = new THREE.InstancedMesh(palmCrownGeo, palmCrownMat, pC.length);
    pCrownInst.castShadow = !this.isMobile;
    pT.forEach((m, i) => pTrunkInst.setMatrixAt(i, m));
    pC.forEach((m, i) => pCrownInst.setMatrixAt(i, m));
    pTrunkInst.computeBoundingSphere();
    pCrownInst.computeBoundingSphere();
    this.scene.add(pTrunkInst, pCrownInst);
    this.counts.palms = pT.length;
  }

  private buildWaterfallAndDroplets() {
    // 3 Layered Waterfall Sheets with stretched scrolling procedural noise GLSL!
    const sheetOffsets = [
      { x: -22, y: 15.2, z: -15.5, w: 9.5, h: 31, speed: 1.45, alpha: 0.88 },
      { x: -21.2, y: 15.0, z: -14.2, w: 7.4, h: 30.5, speed: 2.05, alpha: 0.65 },
      { x: -23.1, y: 14.8, z: -13.4, w: 10.6, h: 30.2, speed: 1.15, alpha: 0.42 },
    ];
    sheetOffsets.forEach((s, idx) => {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uSpeed: { value: s.speed },
          uAlpha: { value: s.alpha },
          uSeed: { value: idx * 3.7 },
        },
        vertexShader: `
          varying vec2 vUv;
          uniform float uTime;
          void main() {
            vUv = uv;
            vec3 p = position;
            // Forward arc curve off the cliff edge
            float fall = 1.0 - uv.y;
            p.z += pow(fall, 1.45) * 6.8 + sin(uv.y * 12.0 - uTime * 8.0) * 0.14;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          uniform float uTime;
          uniform float uSpeed;
          uniform float uAlpha;
          uniform float uSeed;

          float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float n(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y);
          }

          void main() {
            // Stretched vertical scrolling noise streaks
            vec2 uv1 = vec2(vUv.x * 16.0 + uSeed, vUv.y * 3.2 + uTime * uSpeed);
            vec2 uv2 = vec2(vUv.x * 32.0 - uSeed, vUv.y * 5.8 + uTime * uSpeed * 1.4);
            float streak = n(uv1) * 0.62 + n(uv2) * 0.38;
            float edge = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
            float foam = smoothstep(0.28, 0.84, streak);
            vec3 col = mix(vec3(0.45, 0.78, 0.94), vec3(0.96, 0.99, 1.0), foam);
            float a = edge * (0.28 + foam * 0.72) * uAlpha;
            gl_FragColor = vec4(col, a);
          }
        `,
      });
      this.waterfallMats.push(mat);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h, 8, 22), mat);
      mesh.position.set(s.x, s.y, s.z);
      this.scene.add(mesh);
    });

    // Thousands of VERY SMALL millimeter-scale droplets bursting where waterfall lands!
    const dropCount = this.isMobile || this.isSoftwareGl ? 1400 : 3200;
    const dropPos = new Float32Array(dropCount * 3);
    this.wfDropVel = new Float32Array(dropCount * 3);
    this.wfDropBase = new Float32Array(dropCount * 3);
    for (let i = 0; i < dropCount; i++) {
      const bx = -22 + (Math.random() - 0.5) * 11.5;
      const by = 0.6 + Math.random() * 2.2;
      const bz = -9.2 + (Math.random() - 0.5) * 5.5;
      dropPos[i * 3] = bx;
      dropPos[i * 3 + 1] = by;
      dropPos[i * 3 + 2] = bz;
      this.wfDropBase[i * 3] = bx;
      this.wfDropBase[i * 3 + 1] = by;
      this.wfDropBase[i * 3 + 2] = bz;
      this.wfDropVel[i * 3] = (Math.random() - 0.5) * 6.2;
      this.wfDropVel[i * 3 + 1] = 2.8 + Math.random() * 6.4;
      this.wfDropVel[i * 3 + 2] = 1.6 + Math.random() * 5.8;
    }
    const dropGeo = new THREE.BufferGeometry();
    dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
    const dropMat = new THREE.PointsMaterial({
      color: 0xeef8ff,
      size: 0.14, // tiny millimeter-feel crisp mist dots, NOT big balls!
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.wfDroplets = new THREE.Points(dropGeo, dropMat);
    this.scene.add(this.wfDroplets);
    this.counts.droplets = dropCount;

    // A few large soft rising mist shapes at plunge pool
    const mistTex = createSoftMistTexture();
    const mistMat = new THREE.SpriteMaterial({ map: mistTex, transparent: true, opacity: 0.34, depthWrite: false });
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Sprite(mistMat);
      sp.position.set(-22 + (i - 2.5) * 3.8, 3.2 + (i % 3) * 1.4, -7.2 + (i % 2) * 3.2);
      const sc = 11 + (i % 3) * 4.5;
      sp.scale.set(sc, sc * 0.72, 1);
      this.mistSprites.push(sp);
      this.scene.add(sp);
    }
  }

  private buildGlassVillaWithInterior() {
    const villa = new THREE.Group();
    villa.position.set(16, 30.8, -9);

    // Rich warm timber floor + ceiling + plaster back walls
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.42, metalness: 0.04 });
    const plasterMat = new THREE.MeshStandardMaterial({ color: 0xf5efe4, roughness: 0.82 });
    const darkFrameMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.28, metalness: 0.86 });
    const sofaMat = new THREE.MeshStandardMaterial({ color: 0xcabca6, roughness: 0.9 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xfff5db,
      emissive: 0xffc86b,
      emissiveIntensity: 3.4,
    });
    this.kitchenStripMat = new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xffb347,
      emissiveIntensity: 3.8,
    });

    // Real Fresnel Glass: crystal clear straight-on (showing warm room inside!), mirror-like sky reflection at grazing angles!
    const fresnelGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdff2ff,
      roughness: 0.04,
      metalness: 0.05,
      transmission: 0.62,
      transparent: true,
      opacity: 0.56,
      ior: 1.52,
      reflectivity: 1.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 1.9,
      side: THREE.DoubleSide,
    });

    // Foundation slab & wood interior floor
    const slab = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.7, 10.6), darkFrameMat);
    slab.position.y = -0.2;
    slab.receiveShadow = true;
    slab.castShadow = true;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.14, 9.8), woodMat);
    floor.position.y = 0.22;
    floor.receiveShadow = true;

    // Warm cantilevered roof slab + glowing ceiling recess
    const roof = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.55, 12.0), darkFrameMat);
    roof.position.y = 4.6;
    roof.castShadow = true;
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.12, 9.8), plasterMat);
    ceiling.position.y = 4.28;

    // Back wall & partial stone-clad left wall
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(14.6, 4.1, 0.35), plasterMat);
    backWall.position.set(0, 2.25, -4.85);
    backWall.receiveShadow = true;

    // Full floor-to-ceiling Fresnel glass front & side walls with dark steel mullions!
    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 4.05), fresnelGlassMat);
    frontGlass.position.set(0, 2.25, 4.82);
    const leftGlass = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 4.05), fresnelGlassMat);
    leftGlass.position.set(-7.18, 2.25, 0);
    leftGlass.rotation.y = Math.PI / 2;
    const rightGlass = leftGlass.clone();
    rightGlass.position.x = 7.18;

    villa.add(slab, floor, roof, ceiling, backWall, frontGlass, leftGlass, rightGlass);

    // Dark metal architectural window frames & mullions
    [-7.18, -3.6, 0, 3.6, 7.18].forEach((mx) => {
      const mull = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.15, 0.18), darkFrameMat);
      mull.position.set(mx, 2.25, 4.84);
      villa.add(mull);
    });
    [-4.8, 0, 4.8].forEach((mz) => {
      [-7.18, 7.18].forEach((sx) => {
        const mull = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.15, 0.14), darkFrameMat);
        mull.position.set(sx, 2.25, mz);
        villa.add(mull);
      });
    });

    // Interior furniture: sofa, coffee table, kitchen island + glowing LED strip, pendant warm ceiling lamps!
    const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.56, 1.35), sofaMat);
    sofaBase.position.set(-2.8, 0.58, -1.6);
    sofaBase.castShadow = true;
    const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 0.34), sofaMat);
    sofaBack.position.set(-2.8, 0.96, -2.18);
    const coffeeTbl = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 1.05), woodMat);
    coffeeTbl.position.set(-2.8, 0.5, 0.25);

    const kitchenCounter = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.95, 1.3), plasterMat);
    kitchenCounter.position.set(3.8, 0.72, -3.4);
    const upperCabinet = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.85, 0.75), woodMat);
    upperCabinet.position.set(3.8, 3.05, -4.15);
    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 0.12), this.kitchenStripMat);
    ledStrip.position.set(3.8, 2.58, -3.95);

    // Warm recessed ceiling pendant lamps
    [-3.2, 3.2].forEach((lx) => {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.22, 12), lampMat);
      lamp.position.set(lx, 3.85, -1.2);
      villa.add(lamp);

      const pLight = new THREE.PointLight(0xffb866, 18, 22, 1.5);
      pLight.position.set(lx, 3.35, -1.0);
      this.interiorLights.push(pLight);
      villa.add(pLight);
    });
    // Warm bounced light from the wood floor onto ceiling & sofa (faking 6-bounce GI!)
    const bounceLight = new THREE.PointLight(0xffc98b, 11, 18, 1.4);
    bounceLight.position.set(-1.5, 1.35, -0.5);
    this.interiorLights.push(bounceLight);
    villa.add(bounceLight);

    const kitchenLight = new THREE.PointLight(0xffb347, 14, 16, 1.6);
    kitchenLight.position.set(3.8, 2.35, -3.2);
    this.interiorLights.push(kitchenLight);
    villa.add(kitchenLight);

    villa.add(sofaBase, sofaBack, coffeeTbl, kitchenCounter, upperCabinet, ledStrip);
    this.scene.add(villa);
  }

  private buildSeaplaneWithFloatSpray() {
    this.seaplaneGroup = new THREE.Group();
    const hullMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.22, clearcoat: 0.9 });
    const redMat = new THREE.MeshPhysicalMaterial({ color: 0xc81e1e, roughness: 0.28, clearcoat: 0.85 });
    const floatMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.65 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.08, clearcoat: 1.0 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 5.4, 8, 14), hullMat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 2.05;
    body.castShadow = true;

    const wing = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.24, 1.75), hullMat);
    wing.position.set(0, 3.05, 0.4);
    wing.castShadow = true;

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.28, 5.6), redMat);
    stripe.position.set(0, 1.95, 0.1);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 1.6), redMat);
    tail.position.set(0, 3.1, -3.1);
    const hTail = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 1.0), hullMat);
    hTail.position.set(0, 2.25, -3.2);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.65, 1.55), glassMat);
    canopy.position.set(0, 2.58, 1.65);

    this.planeProp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.08), floatMat);
    this.planeProp.position.set(0, 2.05, 3.72);

    // Twin aluminium pontoon floats skimming the lagoon water
    [-1.45, 1.45].forEach((fx) => {
      const fl = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 4.9, 6, 10), floatMat);
      fl.rotation.x = Math.PI / 2;
      fl.position.set(fx, 0.42, 0.2);
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.55, 6), floatMat);
      strut.position.set(fx * 0.85, 1.25, 0.4);
      this.seaplaneGroup.add(fl, strut);
    });

    this.seaplaneGroup.add(body, wing, stripe, tail, hTail, canopy, this.planeProp);
    this.seaplaneGroup.position.set(4, 0.2, 62);
    this.seaplaneGroup.rotation.y = Math.PI * 0.48;
    this.scene.add(this.seaplaneGroup);

    // Fine millimeter droplet spray trailing behind both seaplane floats!
    const sprayCount = this.isMobile || this.isSoftwareGl ? 650 : 1400;
    const sPos = new Float32Array(sprayCount * 3);
    this.planeSprayVel = new Float32Array(sprayCount * 3);
    for (let i = 0; i < sprayCount; i++) {
      const side = i % 2 === 0 ? -1.45 : 1.45;
      sPos[i * 3] = side;
      sPos[i * 3 + 1] = 0.2 + Math.random() * 0.5;
      sPos[i * 3 + 2] = -2.2 - Math.random() * 9.5;
      this.planeSprayVel[i * 3] = (side > 0 ? 1 : -1) * (1.2 + Math.random() * 2.4);
      this.planeSprayVel[i * 3 + 1] = 1.4 + Math.random() * 2.6;
      this.planeSprayVel[i * 3 + 2] = -5.5 - Math.random() * 6.0;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    const sMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.12, // fine millimeter droplet spray!
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.planeSpray = new THREE.Points(sGeo, sMat);
    this.seaplaneGroup.add(this.planeSpray);
  }

  public setCameraPreset(idx: VillaCameraId, instant = false) {
    this.cameraIndex = idx;
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    const p = VILLA_CAMERA_PRESETS[idx];
    this.camPosTarget.set(p.pos[0], p.pos[1], p.pos[2]);
    this.camLookTarget.set(p.look[0], p.look[1], p.look[2]);
    if (instant) {
      this.camera.position.copy(this.camPosTarget);
      this.currentLook.copy(this.camLookTarget);
      this.camera.lookAt(this.currentLook);
    }
    this.pushHud();
  }

  public setAutoOrbit(on: boolean) {
    this.autoOrbit = on;
    this.pushHud();
  }

  public setFilmGrade(on: boolean) {
    this.filmGradeOn = on;
    this.gradePass.uniforms.uEnabled.value = on ? 1.0 : 0.0;
    this.bloomPass.strength = on ? 0.22 : 0.0;
    this.pushHud();
  }

  public setHaze(on: boolean) {
    this.hazeOn = on;
    this.terrainMat.uniforms.uHazeOn.value = on ? 1.0 : 0.0;
    this.pushHud();
  }

  public setInteriorWarmth(val: number) {
    this.interiorWarmth = val;
    this.interiorLights.forEach((l, i) => {
      l.intensity = (i < 2 ? 18 : i === 2 ? 11 : 14) * val;
    });
    this.kitchenStripMat.emissiveIntensity = 3.8 * val;
    this.pushHud();
  }

  public setSunAngle(deg: number) {
    this.sunAngleDeg = deg;
    this.updateSunPosition();
    this.terrainMat.uniforms.uSunDir.value.copy(this.sunLight.position).normalize();
    this.pushHud();
  }

  private pushHud() {
    this.onHud({
      cameraIndex: this.cameraIndex,
      autoOrbit: this.autoOrbit,
      filmGradeOn: this.filmGradeOn,
      hazeOn: this.hazeOn,
      interiorWarmth: this.interiorWarmth,
      sunAngleDeg: this.sunAngleDeg,
      instanceCounts: { ...this.counts },
    });
  }

  private tick = () => {
    if (this.destroyed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    // Update scrolling waterfall shaders
    for (const mat of this.waterfallMats) mat.uniforms.uTime.value = this.elapsed;

    // Update tiny millimeter waterfall droplets
    const dAttr = this.wfDroplets.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < dAttr.count; i++) {
      let x = dAttr.getX(i) + this.wfDropVel[i * 3] * dt;
      let y = dAttr.getY(i) + this.wfDropVel[i * 3 + 1] * dt;
      let z = dAttr.getZ(i) + this.wfDropVel[i * 3 + 2] * dt;
      this.wfDropVel[i * 3 + 1] -= 9.8 * dt;
      if (y < 0.25) {
        x = this.wfDropBase[i * 3];
        y = 0.6 + Math.random() * 1.4;
        z = this.wfDropBase[i * 3 + 2];
        this.wfDropVel[i * 3 + 1] = 3.2 + Math.random() * 6.5;
      }
      dAttr.setXYZ(i, x, y, z);
    }
    dAttr.needsUpdate = true;

    // Drift soft mist clouds gently
    this.mistSprites.forEach((sp, i) => {
      sp.position.y = 3.2 + (i % 3) * 1.4 + Math.sin(this.elapsed * 0.7 + i) * 0.9;
    });

    // Glide seaplane smoothly back & forth across lagoon throwing float spray!
    this.planeProp.rotation.z += dt * 42;
    const glide = Math.sin(this.elapsed * 0.22);
    this.seaplaneGroup.position.x = glide * 44;
    this.seaplaneGroup.position.z = 62 + Math.cos(this.elapsed * 0.22) * 14;
    this.seaplaneGroup.rotation.y = Math.cos(this.elapsed * 0.22) >= 0 ? Math.PI * 0.48 : -Math.PI * 0.52;
    this.seaplaneGroup.position.y = 0.24 + Math.sin(this.elapsed * 3.8) * 0.08;

    const pAttr = this.planeSpray.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pAttr.count; i++) {
      let x = pAttr.getX(i) + this.planeSprayVel[i * 3] * dt;
      let y = pAttr.getY(i) + this.planeSprayVel[i * 3 + 1] * dt;
      let z = pAttr.getZ(i) + this.planeSprayVel[i * 3 + 2] * dt;
      if (z < -12 || y > 3.4) {
        const side = i % 2 === 0 ? -1.45 : 1.45;
        x = side + (Math.random() - 0.5) * 0.35;
        y = 0.25;
        z = -1.6 - Math.random() * 1.4;
      }
      pAttr.setXYZ(i, x, y, z);
    }
    pAttr.needsUpdate = true;

    // Gentle camera orbit drift or dragged offset
    const offset = this.camPosTarget.clone().sub(this.camLookTarget);
    const sway = this.autoOrbit && !this.dragging && this.cameraIndex === 0 ? Math.sin(this.elapsed * 0.14) * 0.26 : 0;
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.orbitYaw + sway);
    const desiredPos = this.camLookTarget.clone().add(offset);
    desiredPos.y = Math.max(2.5, desiredPos.y + this.orbitPitch * 18);

    this.camera.position.lerp(desiredPos, Math.min(1, dt * 4.5));
    this.currentLook.lerp(this.camLookTarget, Math.min(1, dt * 5.0));
    this.camera.lookAt(this.currentLook);

    this.gradePass.uniforms.uTime.value = this.elapsed;
    this.composer.render();
    this.rafId = requestAnimationFrame(this.tick);
  };

  private onPtrDown = (e: PointerEvent) => {
    this.dragging = true;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
  };
  private onPtrMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.orbitYaw -= dx * 0.006;
    this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.004, -0.35, 0.55);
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
    this.composer.setSize(w, h);
    this.gradePass.uniforms.uResolution.value.set(w, h);
  };

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('pointerdown', this.onPtrDown);
    window.addEventListener('pointermove', this.onPtrMove);
    window.addEventListener('pointerup', this.onPtrUp);
  }

  public dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPtrMove);
    window.removeEventListener('pointerup', this.onPtrUp);
    this.envTex.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
