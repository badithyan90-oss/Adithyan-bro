/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import {
  Anchor,
  Apple,
  Armchair,
  ArrowDown,
  ArrowUp,
  BedDouble,
  Building2,
  Car,
  ChevronDown,
  ChevronUp,
  Coffee,
  Compass,
  Copy,
  Crosshair,
  Eye,
  FileText,
  Flame,
  Flashlight,
  Footprints,
  Ghost,
  Globe,
  Home,
  KeyRound,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  Navigation,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ScanEye,
  Send,
  Settings,
  ShieldAlert,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  HeartPulse,
  Sun,
  Trees,
  Tv,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import { JungleEngine } from './game/JungleEngine.ts';
import type { AtmosphereMode, CameraViewMode, ControlMode, GraphicsQuality, HudSnapshot, LanguageCode } from './game/types.ts';
import { MiniRadar } from './components/MiniRadar.tsx';
import { TouchJoystick } from './components/TouchJoystick.tsx';
import { DPadControls } from './components/DPadControls.tsx';
import { VineTitle } from './components/VineTitle.tsx';
import { MunnarJeepView } from './components/MunnarJeepView.tsx';
import { KeralaVillaView } from './components/KeralaVillaView.tsx';
import { GoogleDocsView } from './components/GoogleDocsView.tsx';

function makeRoomCode(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const a = letters[Math.floor(Math.random() * letters.length)];
  const b = letters[Math.floor(Math.random() * letters.length)];
  const num = Math.floor(100 + Math.random() * 899);
  return `K${a}${b}-${num}`;
}

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const QUICK_SIGNALS = ['ഇങ്ങോട്ട് വരൂ!', 'സഹായം!', 'കണ്ടെത്തി!', 'തോണിയിൽ!'];

const ATMOSPHERE_OPTIONS: { id: AtmosphereMode; label: string }[] = [
  { id: 'misty', label: 'മൂടൽമഞ്ഞ്' },
  { id: 'dusk', label: 'സന്ധ്യ' },
  { id: 'morning', label: 'പ്രഭാതം' },
];

const CONTROL_MODE_OPTIONS: { id: ControlMode; label: string }[] = [
  { id: 'joystick', label: 'ജോയ്സ്റ്റിക്ക്' },
  { id: 'dpad', label: 'ബട്ടണുകൾ' },
  { id: 'keyboard', label: 'കീബോർഡ്' },
];

const CAMERA_VIEW_OPTIONS: { id: CameraViewMode; label: string }[] = [
  { id: 'third', label: 'പിന്നിൽ (3P)' },
  { id: 'first', label: 'ആദ്യ കാഴ്ച' },
  { id: 'top', label: 'മുകളിൽ' },
];

const GRAPHICS_OPTIONS: { id: GraphicsQuality; ml: string; en: string; manglish: string }[] = [
  { id: 'low', ml: 'ലോ (Fast)', en: 'Low (Fast)', manglish: 'Low (Fast)' },
  { id: 'medium', ml: 'മീഡിയം', en: 'Medium', manglish: 'Medium' },
  { id: 'high', ml: 'ഹൈ (HD)', en: 'High (HD)', manglish: 'High (HD)' },
];

const LANG_OPTIONS: { id: LanguageCode; label: string }[] = [
  { id: 'ml', label: 'മലയാളം' },
  { id: 'en', label: 'English' },
  { id: 'manglish', label: 'Manglish' },
];

const UI_TEXT: Record<LanguageCode, Record<string, string>> = {
  ml: {
    settings: 'സെറ്റിംഗ്സ്',
    controls: 'നിയന്ത്രണ രീതി',
    camera: 'ക്യാമറ കാഴ്ച',
    speed: 'നടത്ത വേഗത',
    sens: 'ക്യാമറ സെൻസിറ്റിവിറ്റി',
    graphics: 'ഗ്രാഫിക്സ് ക്വാളിറ്റി',
    light: 'ലൈറ്റ് & വെളിച്ചം',
    brightness: 'വെളിച്ചം',
    torchOn: 'ടോർച്ച് ഓൺ',
    torchOff: 'ടോർച്ച് ഓഫ്',
    language: 'ഭാഷ (Language)',
    resetCam: 'ക്യാമറ നേരെയാക്കുക (R)',
    camp: 'ക്യാമ്പിലേക്ക് മടങ്ങുക',
    scream: 'അയ്യോ അമ്മേ!',
    radar: 'റഡാർ',
    sound: 'ശബ്ദം',
  },
  en: {
    settings: 'Settings',
    controls: 'Controls',
    camera: 'Camera View',
    speed: 'Walk Speed',
    sens: 'Look Sensitivity',
    graphics: 'Graphics Quality',
    light: 'Lighting & Brightness',
    brightness: 'Brightness',
    torchOn: 'Torch On',
    torchOff: 'Torch Off',
    language: 'Language',
    resetCam: 'Reset Camera (R)',
    camp: 'Return to Camp',
    scream: 'Ayyo Amme!',
    radar: 'Radar',
    sound: 'Sound',
  },
  manglish: {
    settings: 'Settings',
    controls: 'Control Reethi',
    camera: 'Camera Kazhcha',
    speed: 'Nadatha Vegatha',
    sens: 'Camera Sensitivity',
    graphics: 'Graphics Quality',
    light: 'Light & Velicham',
    brightness: 'Velicham',
    torchOn: 'Torch On',
    torchOff: 'Torch Off',
    language: 'Bhasha (Language)',
    resetCam: 'Camera Reset (R)',
    camp: 'Camp-il Madanguka',
    scream: 'Ayyo Amme!',
    radar: 'Radar',
    sound: 'Shabdam',
  },
};

const INITIAL_HUD: HudSnapshot = {
  connected: false,
  roomCode: 'JNG-849',
  playerId: 'local',
  playerCount: 1,
  players: [],
  friends: [],
  boats: [],
  foundCount: 0,
  totalFriends: 3,
  nearestFriend: null,
  playerX: 20,
  playerZ: 22,
  playerRotY: Math.PI,
  cameraYaw: 0,
  inBoat: false,
  nearBoatId: null,
  health: 100,
  stamina: 100,
  isSprinting: false,
  predatorAlert: null,
  radarAnimals: [],
  victory: false,
  knockedOut: false,
  elapsedSeconds: 0,
  atmosphere: 'misty',
  muted: false,
  signals: [],
  nearCampfire: true,
  nearbyWildlife: null,
  cameraView: 'third',
  moveSpeedScale: 1.0,
  lookSensitivity: 1.0,
  autoWalk: false,
  isCrouching: false,
  posture: 'stand',
  isScoped: false,
  isGhost: false,
  isSwimming: false,
  inCreek: false,
  nearTreeClimb: false,
  isClimbing: false,
  nearErumaadam: false,
  inErumaadam: false,
  nearChair: false,
  nearBed: false,
  treehouses: [],
  grassHuts: [],
  inGrassHut: false,
  nearFruit: null,
  nearMeat: null,
  giantAlert: null,
  giantPos: null,
  tribalAlert: null,
  tribalZone: { x: -108, z: -12 },
  isCaptured: false,
  cageProgress: 0,
  nearCapturedFriend: false,
  crashPhase: 'idle',
  crashCountdown: 0,
  crashDistance: 100,
  crashBlastRadius: 26,
  micEnabled: false,
  voicePeers: 0,
  inCity: false,
  inBungalow: false,
  bungalowRoom: null,
  nearBungalowTv: false,
  tvOn: true,
  nearChayakada: false,
  nearThunikada: false,
  nearExitSign: false,
  graphicsQuality: 'medium',
  lightLevel: 0.78,
  torchOn: false,
  bloodIntensity: 0,
  nearVehicle: null,
  drivingVehicle: null,
  tribalsDancing: false,
  tribalRaidPhase: 'idle',
  tribalRaidCount: 0,
  tsunamiPhase: 'countdown',
  tsunamiCountdown: 300,
  onRescueLog: false,
  nearRescueLog: false,
  nearChildId: null,
  nearTrappedResidentId: null,
  childrenRescued: 0,
  childrenTotal: 4,
  residentsRescued: 0,
  residentsTotal: 4,
  inHospital: false,
  isDoctor: false,
  nearDoctorStation: false,
  nearPatientId: null,
  patientsHealed: 0,
  patientsTotal: 8,
  waterDepth: 0,
  activeSpeech: null,
  policeActive: false,
  policeCount: 0,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<JungleEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [started, setStarted] = useState(false);
  const [munnarMode, setMunnarMode] = useState(false);
  const [villaMode, setVillaMode] = useState(false);
  const [docsMode, setDocsMode] = useState(false);
  const [playerName, setPlayerName] = useState('സർവേയർ');
  const [roomCode, setRoomCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || 'JNG-849').toUpperCase().slice(0, 12);
  });
  const sessionInfoRef = useRef({ started: false, playerName: 'സർവേയർ', roomCode: 'JNG-849' });
  sessionInfoRef.current = { started, playerName, roomCode };
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [toast, setToast] = useState<string | null>(null);
  const [dockOpen, setDockOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [controlMode, setControlMode] = useState<ControlMode>(() => {
    try {
      const saved = window.localStorage.getItem('jungle_control_mode');
      if (saved === 'joystick' || saved === 'dpad' || saved === 'keyboard') return saved;
    } catch {
      // ignore
    }
    return 'joystick';
  });
  const [showRadar, setShowRadar] = useState(true);
  const [language, setLanguage] = useState<LanguageCode>(() => {
    try {
      const saved = window.localStorage.getItem('jungle_language');
      if (saved === 'ml' || saved === 'en' || saved === 'manglish') return saved;
    } catch {
      // ignore
    }
    return 'ml';
  });
  const t = (key: string) => UI_TEXT[language][key] ?? UI_TEXT.ml[key] ?? key;
  const changeLanguage = (lang: LanguageCode) => {
    setLanguage(lang);
    try {
      window.localStorage.setItem('jungle_language', lang);
    } catch {
      // ignore
    }
  };
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [openRooms, setOpenRooms] = useState<{ roomCode: string; playerCount: number; foundCount: number; totalFriends: number }[]>([]);

  useEffect(() => {
    if (started) return;
    let active = true;
    const loadRooms = () => {
      fetch('/api/rooms')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (active && data && Array.isArray(data.rooms)) {
            setOpenRooms(data.rooms);
          }
        })
        .catch(() => {});
    };
    loadRooms();
    const timer = window.setInterval(loadRooms, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [started]);

  const handleSendChat = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = chatInput.trim();
    if (!clean) return;
    engineRef.current?.sendQuickSignal(clean);
    setChatInput('');
  };

  const changeControlMode = (mode: ControlMode) => {
    setControlMode(mode);
    engineRef.current?.setJoystickInput(0, 0);
    try {
      window.localStorage.setItem('jungle_control_mode', mode);
    } catch {
      // ignore
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    if (munnarMode || villaMode || docsMode) return;
    const container = mountRef.current;
    if (!container) return;

    const engine = new JungleEngine(container, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onToast: (message) => showToast(message),
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false),
    });
    engineRef.current = engine;

    if (sessionInfoRef.current.started) {
      engine.startSession(sessionInfoRef.current.playerName, sessionInfoRef.current.roomCode);
    }

    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);

    const onDockKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyH') setDockOpen((v) => !v);
    };
    window.addEventListener('keydown', onDockKey);

    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onDockKey);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, [munnarMode, villaMode, docsMode]);

  const handleStart = () => {
    const cleanCode = roomCode.trim().toUpperCase() || 'JNG-849';
    setRoomCode(cleanCode);
    setStarted(true);
    engineRef.current?.startSession(playerName, cleanCode);
  };

  const handleCopyRoom = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(hud.roomCode)}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        () => showToast(`റൂം ലിങ്ക് പകർത്തി: ${hud.roomCode}`),
        () => showToast(`റൂം കോഡ്: ${hud.roomCode}`),
      );
    } else {
      showToast(`റൂം കോഡ്: ${hud.roomCode}`);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  if (munnarMode) {
    const asciiName = /^[A-Za-z0-9 ]+$/.test(playerName.trim()) ? playerName.trim() : 'ADITHYAN';
    return <MunnarJeepView onBack={() => setMunnarMode(false)} initialName={asciiName} />;
  }

  if (villaMode) {
    return <KeralaVillaView onBack={() => setVillaMode(false)} />;
  }

  if (docsMode) {
    return (
      <GoogleDocsView
        onBack={() => setDocsMode(false)}
        gameReport={{
          playerName,
          roomCode: hud.roomCode || roomCode,
          health: hud.health,
          foundCount: hud.foundCount,
          totalFriends: hud.totalFriends,
          childrenRescued: hud.childrenRescued,
          childrenTotal: hud.childrenTotal,
          residentsRescued: hud.residentsRescued,
          residentsTotal: hud.residentsTotal,
          patientsHealed: hud.patientsHealed,
          patientsTotal: hud.patientsTotal,
          tsunamiPhase: hud.tsunamiPhase,
          elapsedSeconds: hud.elapsedSeconds,
        }}
      />
    );
  }

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b1912]">
      {/* Isolated Full-Viewport WebGL Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full z-0 touch-none select-none" />

      {/* Subtle Cinematic Lens Vignette */}
      <div
        className="pointer-events-none fixed inset-0 z-10"
        style={{
          background:
            'radial-gradient(circle at center, transparent 58%, rgba(4, 10, 7, 0.42) 100%)',
        }}
      />

      {/* WebGL Context Loss Fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09140f] p-6 text-center">
          <div className="hud-surface-strong rounded-2xl p-6 max-w-sm">
            <h2 className="text-lg font-bold text-emerald-200 mb-2">ഗ്രാഫിക്സ് പുനഃസ്ഥാപിക്കുന്നു...</h2>
            <p className="text-sm text-slate-300">ദയവായി ഒരു നിമിഷം കാത്തിരിക്കുക അല്ലെങ്കിൽ പേജ് റീലോഡ് ചെയ്യുക.</p>
          </div>
        </div>
      )}

      {/* Minimal Full-Screen Lobby Overlay floating softly over live 3D jungle */}
      {!started && (
        <div className="fixed inset-0 z-40 flex flex-col justify-between p-4 sm:p-6 pointer-events-none">
          {/* Top bar: fullscreen button + bespoke vine-written "adithyans game" */}
          <div className="relative flex flex-col items-center">
            <div className="w-full flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-bold text-emerald-200/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
                കാട് റെസ്ക്യൂ 3D
              </span>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="hud-btn p-2.5 rounded-xl text-emerald-100 pointer-events-auto cursor-pointer"
                title="ഫുൾ സ്ക്രീൻ"
                aria-label="ഫുൾ സ്ക്രീൻ"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
            <VineTitle />
          </div>

          {/* Bottom compact translucent launch strip */}
          <div className="mx-auto w-full max-w-xl hud-surface-strong rounded-2xl p-3 sm:p-4 pointer-events-auto shadow-2xl">
            <div className="flex flex-wrap items-center gap-2 mb-2.5">
              <div className="flex flex-1 min-w-[170px] gap-1 p-1 rounded-xl bg-black/40">
                {ATMOSPHERE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => engineRef.current?.applyAtmosphere(opt.id)}
                    className={`flex-1 py-1.5 px-2 text-[11px] font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      hud.atmosphere === opt.id
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-1 min-w-[180px] gap-1 p-1 rounded-xl bg-black/40">
                {CONTROL_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => changeControlMode(opt.id)}
                    className={`flex-1 py-1.5 px-2 text-[11px] font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      controlMode === opt.id
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                maxLength={20}
                placeholder="പേര്"
                className="flex-1 px-3 py-2 rounded-xl bg-black/45 border border-emerald-400/30 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-400"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12))}
                  placeholder="റൂം"
                  className="w-24 px-2.5 py-2 rounded-xl bg-black/45 border border-emerald-400/30 text-sm text-white font-mono-tabular uppercase focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={() => setRoomCode(makeRoomCode())}
                  className="hud-btn px-2.5 rounded-xl text-emerald-200 whitespace-nowrap shrink-0 cursor-pointer"
                  title="പുതിയ റൂം കോഡ്"
                  aria-label="പുതിയ റൂം കോഡ്"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const clean = roomCode.trim().toUpperCase() || 'JNG-849';
                    const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(clean)}`;
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                      navigator.clipboard.writeText(url).then(
                        () => showToast(`കൂട്ടുകാരന് അയക്കാൻ ലിങ്ക് പകർത്തി (${clean})`),
                        () => showToast(`റൂം കോഡ്: ${clean}`),
                      );
                    } else {
                      showToast(`റൂം കോഡ്: ${clean}`);
                    }
                  }}
                  className="hud-btn px-2.5 rounded-xl text-sky-200 whitespace-nowrap shrink-0 cursor-pointer"
                  title="കൂട്ടുകാരെ ക്ഷണിക്കാൻ ലിങ്ക് പകർത്തുക"
                  aria-label="കൂട്ടുകാരെ ക്ഷണിക്കുക"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={handleStart}
                className="primary-cta px-6 py-2 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>കളിക്കാം</span>
              </button>
            </div>

            <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setMunnarMode(true)}
                className="w-full py-2 px-3 rounded-xl bg-red-800/92 hover:bg-red-700 border border-red-300/60 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-lg transition-colors"
              >
                <Car className="w-4 h-4 text-amber-200 shrink-0" />
                <span>മൂന്നാർ ജീപ്പ് യാത്ര</span>
              </button>
              <button
                type="button"
                onClick={() => setVillaMode(true)}
                className="w-full py-2 px-3 rounded-xl bg-sky-800/92 hover:bg-sky-700 border border-sky-300/60 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-lg transition-colors"
              >
                <Sparkles className="w-4 h-4 text-amber-200 shrink-0" />
                <span>കേരള ഗ്ലാസ് വില്ല (AgX)</span>
              </button>
              <button
                type="button"
                onClick={() => setDocsMode(true)}
                className="w-full py-2 px-3 rounded-xl bg-indigo-800/92 hover:bg-indigo-700 border border-indigo-300/60 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-lg transition-colors"
              >
                <FileText className="w-4 h-4 text-sky-200 shrink-0" />
                <span>Google Docs</span>
              </button>
            </div>

            {openRooms.length > 0 && (
              <div className="mt-2.5 pt-2 border-t border-emerald-400/20 flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-emerald-200/90 font-semibold flex items-center gap-1 mr-1">
                  <Users className="w-3.5 h-3.5 text-sky-300" />
                  <span>ഓൺലൈൻ റൂമുകൾ:</span>
                </span>
                {openRooms.map((rm) => (
                  <button
                    key={rm.roomCode}
                    type="button"
                    onClick={() => {
                      setRoomCode(rm.roomCode);
                      setStarted(true);
                      engineRef.current?.startSession(playerName, rm.roomCode);
                    }}
                    className="hud-btn px-2.5 py-1 rounded-lg text-sky-100 font-mono-tabular flex items-center gap-1.5 cursor-pointer hover:bg-emerald-700/70"
                  >
                    <span className="font-bold">{rm.roomCode}</span>
                    <span className="text-emerald-300">({rm.playerCount} പേർ)</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Active Gameplay Full-Screen Minimal HUD */}
      {started && (
        <>
          {/* Top Bar: Compact Counters · Minimal Compass Arrow · Radar + Fullscreen */}
          <div className="fixed top-0 left-0 right-0 p-2.5 sm:p-3.5 flex items-start justify-between gap-2 z-20 pointer-events-none">
            {/* Top-Left Ultra-Minimal Strip */}
            <div className="hud-surface rounded-xl px-2.5 py-1.5 pointer-events-auto flex items-center gap-2 text-xs text-slate-200">
              <span className="font-mono-tabular font-bold text-amber-300 whitespace-nowrap">
                {hud.foundCount}/{hud.totalFriends}
              </span>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={handleCopyRoom}
                className="inline-flex items-center gap-1 hover:text-emerald-200 font-mono-tabular cursor-pointer whitespace-nowrap shrink-0"
                title="റൂം ലിങ്ക് പകർത്തുക"
              >
                <span>{hud.roomCode}</span>
                <Copy className="w-3 h-3" />
              </button>
              <span className="text-slate-500 hidden sm:inline" aria-hidden="true">·</span>
              <span className="hidden sm:inline-flex items-center gap-1 tabular-nums whitespace-nowrap">
                <Users className="w-3 h-3 text-sky-300" />
                <span>{hud.playerCount}</span>
              </span>
              <span className="text-slate-500 hidden sm:inline" aria-hidden="true">·</span>
              <span className="hidden sm:inline font-mono-tabular whitespace-nowrap">{formatTime(hud.elapsedSeconds)}</span>
            </div>

            {/* Slim Compact Left-Side Alerts, Status & Speech Rail (keeps center view 100% clear!) */}
            <div className="fixed top-12 left-2 sm:left-3 z-20 flex flex-col items-start gap-1 max-w-[188px] sm:max-w-[235px] pointer-events-none [&>*]:!text-[10px] [&>*]:!leading-tight [&>*]:!whitespace-normal [&>*]:!px-2 [&>*]:!py-1 [&>*]:!rounded-lg">
              {hud.nearestFriend && (
                <div className="hud-surface rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 text-xs text-slate-100 whitespace-nowrap">
                  <Navigation
                    className="w-3.5 h-3.5 text-amber-300 shrink-0"
                    style={{ transform: `rotate(${(-hud.nearestFriend.angleDiff * 180) / Math.PI}deg)` }}
                  />
                  <span className="font-mono-tabular text-amber-300 font-semibold">{hud.nearestFriend.distance}m</span>
                </div>
              )}

              {(hud.isSwimming || hud.inCreek) && (
                <div className="rounded-xl px-2 py-1 bg-sky-900/85 border border-sky-400/60 text-sky-100 flex items-center gap-1 text-xs">
                  <Waves className="w-3.5 h-3.5 shrink-0" />
                  {hud.inCreek && !hud.isSwimming && <span>തോട്</span>}
                </div>
              )}

              {(hud.crashPhase === 'falling' || hud.crashPhase === 'countdown') && (
                <div
                  className={`rounded-xl px-3 py-1.5 flex items-center gap-2 text-xs font-extrabold whitespace-nowrap shadow-xl ${
                    hud.crashPhase === 'falling' || hud.crashDistance < hud.crashBlastRadius
                      ? 'bg-red-950/95 border border-red-400 text-red-100 animate-pulse'
                      : 'bg-emerald-950/90 border border-emerald-400 text-emerald-200'
                  }`}
                >
                  <Flame className="w-4 h-4 shrink-0 text-orange-400" />
                  {hud.crashPhase === 'falling' ? (
                    <span>വിമാനം താഴെ വീഴുന്നു! ഓടി മാറാൻ തയ്യാറാകൂ!</span>
                  ) : hud.crashDistance < hud.crashBlastRadius ? (
                    <span className="font-mono-tabular">
                      വിമാനം പൊട്ടിത്തെറിക്കും: {hud.crashCountdown.toFixed(1)}s · ദൂരേക്ക് ഓടൂ! ({hud.crashDistance}m / {hud.crashBlastRadius}m)
                    </span>
                  ) : (
                    <span className="font-mono-tabular">
                      സുരക്ഷിത ദൂരം ({hud.crashDistance}m) · പൊട്ടിത്തെറി: {hud.crashCountdown.toFixed(1)}s
                    </span>
                  )}
                </div>
              )}

              {hud.isClimbing && (
                <div className="rounded-xl px-2 py-1 bg-emerald-900/85 border border-emerald-400/60 text-emerald-100 flex items-center gap-1 text-xs">
                  <Trees className="w-3.5 h-3.5 shrink-0" />
                </div>
              )}

              {hud.inErumaadam && (
                <div className="rounded-xl px-2.5 py-1 bg-amber-950/90 border border-amber-400/70 text-amber-100 flex items-center gap-1 text-xs font-semibold whitespace-nowrap">
                  <Home className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                  <span>ഏറുമാടം</span>
                </div>
              )}

              {hud.inGrassHut && (
                <div className="rounded-xl px-2.5 py-1 bg-amber-950/90 border border-amber-300/70 text-amber-100 flex items-center gap-1 text-xs font-semibold whitespace-nowrap">
                  <Home className="w-3.5 h-3.5 shrink-0 text-amber-200" />
                  <span>പുല്ല് വീട് · സുരക്ഷിതം</span>
                </div>
              )}

              {hud.inBungalow && (
                <div className="rounded-xl px-3 py-1 bg-amber-950/90 border border-amber-400/80 text-amber-100 flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shadow-lg">
                  <Home className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                  <span>നമ്മുടെ ബംഗ്ലാവ് · {hud.bungalowRoom || 'ഹോൾ'}</span>
                </div>
              )}

              {hud.inCity && !hud.inBungalow && !hud.drivingVehicle && (
                <div className="rounded-xl px-3 py-1 bg-slate-900/90 border border-sky-400/70 text-sky-100 flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shadow-lg">
                  <Building2 className="w-3.5 h-3.5 shrink-0 text-sky-300" />
                  <span>നഗരം · CITY</span>
                </div>
              )}

              {hud.drivingVehicle && (
                <div className="rounded-xl px-3 py-1.5 bg-amber-950/92 border border-amber-400/85 text-amber-100 flex items-center gap-2 text-xs font-bold whitespace-nowrap shadow-lg">
                  <Car className="w-4 h-4 shrink-0 text-amber-300" />
                  <span>{hud.drivingVehicle.label}</span>
                  <span className="text-amber-400/60" aria-hidden="true">·</span>
                  <span className="font-mono-tabular text-emerald-300">{hud.drivingVehicle.speedKmh} km/h</span>
                </div>
              )}

              {hud.nearExitSign && !hud.inCity && (
                <div className="rounded-xl px-3 py-1 bg-emerald-950/95 border border-emerald-400/80 text-emerald-100 flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shadow-lg">
                  <Navigation className="w-3.5 h-3.5 shrink-0 text-emerald-300 rotate-180" />
                  <span>പുറത്തേക്കുള്ള വഴി → നഗരം (തെക്കോട്ട് നടക്കൂ)</span>
                </div>
              )}

              {hud.tribalAlert && !hud.isCaptured && (
                <div
                  className={`rounded-xl px-3 py-1.5 flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shadow-lg ${
                    hud.tribalAlert.isHidingSafe
                      ? 'bg-emerald-950/90 border border-emerald-400/70 text-emerald-200'
                      : 'bg-rose-950/95 border border-rose-400 text-rose-100'
                  }`}
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 text-rose-300" />
                  <span>
                    ആദിവാസികൾ ({hud.tribalAlert.count}) · {hud.tribalAlert.distance}m ·{' '}
                    {hud.tribalAlert.isHidingSafe ? 'സുരക്ഷിതം' : 'വില്ലും അമ്പുമായി വരുന്നു! ഓടൂ!'}
                  </span>
                </div>
              )}

              {hud.tribalRaidPhase !== 'idle' && !hud.isCaptured && (
                <div
                  className={`rounded-xl px-3 py-1.5 flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shadow-lg ${
                    hud.tribalRaidPhase === 'retreating'
                      ? 'bg-amber-950/90 border border-amber-400/70 text-amber-100'
                      : 'bg-orange-950/95 border border-orange-400 text-orange-100'
                  }`}
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 text-orange-300" />
                  <span>
                    {hud.tribalRaidPhase === 'retreating'
                      ? `ആദിവാസികൾ (${hud.tribalRaidCount}) കാട്ടിലേക്ക് മടങ്ങുന്നു`
                      : `ആദിവാസികൾ (${hud.tribalRaidCount}) നഗരത്തിലേക്ക് വരിവരിയായി വേട്ടയ്ക്കിറങ്ങി!`}
                  </span>
                </div>
              )}

              {hud.policeActive && (
                <div className="rounded-xl px-3 py-1.5 bg-blue-950/95 border border-blue-400 text-blue-50 flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shadow-lg">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-red-400 animate-pulse" />
                  <span>പോലീസ് സേന ({hud.policeCount}) · ആദിവാസികളെ കാട്ടിലേക്ക് ഓടിക്കുന്നു!</span>
                </div>
              )}

              {/* Live Tsunami (5m) -> Flood & Log Rescue -> Mud (10m) -> Hospital Doctor Banner */}
              <div
                className={`rounded-xl px-3 py-1.5 flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shadow-lg border ${
                  hud.tsunamiPhase === 'tsunami_warning'
                    ? 'bg-sky-950/95 border-cyan-300 text-cyan-100'
                    : hud.tsunamiPhase === 'flooding'
                      ? 'bg-blue-950/95 border-sky-400 text-sky-100'
                      : hud.tsunamiPhase === 'receding' || hud.tsunamiPhase === 'mud_hospital'
                        ? 'bg-amber-950/95 border-amber-400 text-amber-100'
                        : hud.tsunamiPhase === 'completed'
                          ? 'bg-emerald-950/95 border-emerald-400 text-emerald-100'
                          : 'bg-slate-950/80 border-sky-500/40 text-sky-100'
                }`}
              >
                {hud.tsunamiPhase === 'mud_hospital' || hud.tsunamiPhase === 'completed' ? (
                  <Stethoscope className="w-4 h-4 shrink-0 text-teal-300" />
                ) : (
                  <Waves className="w-4 h-4 shrink-0 text-cyan-300" />
                )}
                <span className="font-mono-tabular">
                  {hud.tsunamiPhase === 'countdown' && `സുനാമി: ${formatTime(hud.tsunamiCountdown)}`}
                  {hud.tsunamiPhase === 'tsunami_warning' && 'സുനാമി മുന്നറിയിപ്പ്! തടിയിൽ പിടിച്ചു കയറൂ!'}
                  {hud.tsunamiPhase === 'flooding' &&
                    `വെള്ളപ്പൊക്കം · കുട്ടികൾ ${hud.childrenRescued}/${hud.childrenTotal} · വീടുകൾ ${hud.residentsRescued}/${hud.residentsTotal} · ചെളി: ${formatTime(hud.tsunamiCountdown)}`}
                  {hud.tsunamiPhase === 'receding' && 'വെള്ളം ഇറങ്ങി എല്ലായിടവും ചെളിയാകുന്നു!'}
                  {hud.tsunamiPhase === 'mud_hospital' &&
                    `ചെളിയും ആശുപത്രിയും · ചികിത്സിച്ചു ${hud.patientsHealed}/${hud.patientsTotal}`}
                  {hud.tsunamiPhase === 'completed' && 'എല്ലാവരെയും രക്ഷിച്ചു! മഹാനായ ഡോക്ടർ!'}
                </span>
              </div>

              {hud.activeSpeech && (
                <div
                  className={`rounded-2xl px-4 py-2 max-w-[88vw] text-center shadow-2xl border ${
                    hud.activeSpeech.role === 'child'
                      ? 'bg-pink-950/95 border-pink-400/80 text-pink-50'
                      : hud.activeSpeech.role === 'doctor'
                        ? 'bg-teal-950/95 border-teal-400/80 text-teal-50'
                        : hud.activeSpeech.role === 'resident'
                          ? 'bg-amber-950/95 border-amber-400/80 text-amber-50'
                          : 'bg-sky-950/95 border-cyan-400/80 text-sky-50'
                  }`}
                >
                  <div className="text-[11px] font-extrabold text-amber-300 mb-0.5">{hud.activeSpeech.speaker}</div>
                  <div className="text-xs sm:text-sm font-semibold leading-snug">“{hud.activeSpeech.text}”</div>
                </div>
              )}

              {hud.isCaptured && (
                <div className="pointer-events-auto rounded-2xl px-4 py-2.5 bg-rose-950/95 border-2 border-rose-400 text-rose-50 flex flex-col items-center gap-2 shadow-2xl">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <KeyRound className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>ആദിവാസിക്കൂട്ടിൽ കുടുങ്ങി! ({hud.cageProgress}%)</span>
                  </div>
                  {hud.tribalsDancing && (
                    <div className="text-[11px] font-bold text-amber-300 animate-pulse">
                      ആദിവാസികൾ ചുറ്റും വട്ടത്തിൽ ഡാൻസ് കളിക്കുന്നു!
                    </div>
                  )}
                  <div className="w-44 h-2 rounded-full bg-black/50 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-100"
                      style={{ width: `${hud.cageProgress}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.struggleBreakCage()}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs cursor-pointer hover:bg-amber-300"
                  >
                    കൂട് പൊളിച്ചു രക്ഷപ്പെടൂ (Space / E)
                  </button>
                </div>
              )}

              {hud.giantAlert && (
                <div
                  className={`rounded-xl px-3 py-1.5 flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shadow-lg ${
                    hud.giantAlert.isHidingSafe
                      ? 'bg-emerald-950/90 border border-emerald-400/70 text-emerald-200'
                      : 'bg-red-950/95 border border-red-400 text-red-100 animate-pulse'
                  }`}
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 text-red-300" />
                  <span>
                    വലിയ മനുഷ്യൻ · {hud.giantAlert.distance}m ·{' '}
                    {hud.giantAlert.isHidingSafe ? 'ഒളിച്ചിരിക്കുന്നു' : 'കിടന്ന്/ഇരുന്ന് ഒളിക്കൂ!'}
                  </span>
                </div>
              )}

              {hud.predatorAlert && (
                <div
                  className={`rounded-xl px-2.5 py-1 flex items-center gap-1.5 text-xs font-bold whitespace-nowrap ${
                    hud.predatorAlert.level === 'danger'
                      ? 'bg-red-900/90 border border-red-400 text-red-100'
                      : 'bg-amber-900/88 border border-amber-400/70 text-amber-100'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-mono-tabular">
                    {hud.predatorAlert.animalName} · {hud.predatorAlert.distance}m
                  </span>
                </div>
              )}

              {hud.isGhost && (
                <div className="pointer-events-auto rounded-xl px-3 py-1.5 bg-cyan-950/90 border border-cyan-300/70 text-cyan-100 flex items-center gap-2 text-xs font-bold shadow-lg whitespace-nowrap">
                  <Ghost className="w-4 h-4 text-cyan-300 shrink-0" />
                  <span>നിങ്ങൾ ഇപ്പോൾ പ്രേതമാണ്</span>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.respawnAtCampfire()}
                    className="px-2 py-0.5 rounded-lg bg-cyan-500 text-slate-950 font-bold text-[11px] cursor-pointer hover:bg-cyan-400"
                  >
                    പുനർജനിക്കുക
                  </button>
                </div>
              )}
            </div>

            {/* Top-Right Compact Utility Icons (Voice Mic, Friend Chat, Radar, Audio, Fullscreen) */}
            <div className="flex flex-col items-end gap-1.5 pointer-events-auto">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMic()}
                  className={`p-1.5 rounded-lg flex items-center gap-1 text-[11px] font-bold cursor-pointer ${
                    hud.micEnabled
                      ? 'bg-emerald-600 text-white border border-emerald-300'
                      : 'hud-btn text-emerald-200'
                  }`}
                  title={hud.micEnabled ? 'മൈക്ക് ഓഫ് ചെയ്യുക' : 'മൈക്ക് ഓൺ ചെയ്തു സംസാരിക്കുക'}
                  aria-label="മൈക്ക് വോയ്‌സ്"
                >
                  {hud.micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                  {hud.voicePeers > 0 && <span className="font-mono-tabular">{hud.voicePeers}</span>}
                </button>
                <button
                  type="button"
                  onClick={() => setChatOpen((v) => !v)}
                  className={`p-1.5 rounded-lg flex items-center gap-1 text-[11px] font-bold cursor-pointer ${
                    chatOpen ? 'bg-sky-700 text-white' : 'hud-btn text-sky-200'
                  }`}
                  title="കൂട്ടുകാരോട് സംസാരിക്കാം (ചാറ്റ്)"
                  aria-label="ചാറ്റ്"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowRadar((v) => !v)}
                  className={`p-1.5 rounded-lg cursor-pointer ${showRadar ? 'bg-emerald-700/85 text-white' : 'hud-btn text-emerald-200'}`}
                  title="റഡാർ"
                  aria-label="റഡാർ"
                >
                  <Compass className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.setMuted(!hud.muted)}
                  className="hud-btn p-1.5 rounded-lg text-emerald-200 cursor-pointer"
                  title="ശബ്ദം"
                  aria-label="ശബ്ദം"
                >
                  {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setControlsOpen((v) => !v)}
                  className={`p-1.5 rounded-lg flex items-center gap-1 text-[11px] font-bold cursor-pointer ${
                    controlsOpen ? 'bg-amber-600 text-white border border-amber-300' : 'hud-btn text-amber-200'
                  }`}
                  title={t('settings')}
                  aria-label={t('settings')}
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="hud-btn p-1.5 rounded-lg text-emerald-200 cursor-pointer"
                  title="ഫുൾ സ്ക്രീൻ"
                  aria-label="ഫുൾ സ്ക്രീൻ"
                >
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              </div>
              {showRadar && <MiniRadar hud={hud} />}
            </div>
          </div>

          {/* Blood Splatter Vignette & "അയ്യോ അമ്മേ!" Scream Overlay on Bite/Arrow Hit */}
          {hud.bloodIntensity > 0.02 && (
            <div
              className="fixed inset-0 z-10 pointer-events-none flex items-start justify-center pt-20 transition-opacity duration-75"
              style={{
                opacity: Math.min(1, hud.bloodIntensity),
                background:
                  'radial-gradient(ellipse at center, rgba(127, 29, 29, 0) 34%, rgba(153, 27, 27, 0.56) 76%, rgba(88, 12, 12, 0.85) 100%)',
              }}
            >
              {hud.bloodIntensity > 0.35 && (
                <div className="px-4 py-1.5 rounded-xl bg-red-950/90 border border-red-400/80 text-red-100 text-lg font-extrabold tracking-wide shadow-xl">
                  {t('scream')}
                </div>
              )}
            </div>
          )}

          {/* 4x Optical Sniper Scope Vignette + Precision Crosshair Overlay */}
          {hud.isScoped && !hud.victory && !hud.knockedOut && !hud.isGhost && (
            <div
              className="fixed inset-0 z-10 pointer-events-none flex items-center justify-center"
              style={{
                background:
                  'radial-gradient(circle at center, transparent 27%, rgba(3, 10, 8, 0.94) 38%, rgba(2, 6, 5, 0.98) 100%)',
              }}
            >
              <div className="relative w-[min(64vw,64vh)] h-[min(64vw,64vh)] rounded-full border-2 border-emerald-400/50 flex items-center justify-center">
                <div className="absolute inset-x-0 top-1/2 h-[1px] bg-emerald-300/65" />
                <div className="absolute inset-y-0 left-1/2 w-[1px] bg-emerald-300/65" />
                <div className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.95)]" />
                <span className="absolute bottom-4 px-2 py-0.5 rounded bg-black/75 text-[11px] font-mono-tabular font-bold text-emerald-300 border border-emerald-500/40">
                  4x SCOPE
                </span>
              </div>
            </div>
          )}

          {/* Subtle Center Crosshair for First-Person Aiming (when not scoped) */}
          {hud.cameraView === 'first' && !hud.isScoped && !hud.victory && !hud.knockedOut && (
            <div className="fixed inset-0 z-10 flex items-center justify-center pointer-events-none">
              <div className="relative w-5 h-5 flex items-center justify-center opacity-80">
                <div className="w-1.5 h-1.5 rounded-full bg-amber-300 shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
              </div>
            </div>
          )}

          {/* Compact Side Toast Feedback Banner */}
          {toast && (
            <div className="fixed bottom-32 sm:bottom-36 left-2.5 sm:left-3.5 z-30 pointer-events-none max-w-[205px]">
              <div className="hud-surface-strong rounded-lg px-2.5 py-1 text-[10px] font-semibold text-emerald-100 shadow-md leading-snug">
                {toast}
              </div>
            </div>
          )}

          {/* Left Movement Controls (Clean: Joystick, D-Pad, or empty in Keyboard mode) */}
          <div className="fixed bottom-4 left-3.5 sm:bottom-5 sm:left-5 z-20 flex flex-col items-start gap-2">
            {controlMode === 'joystick' && (
              <TouchJoystick onMove={(f, r) => engineRef.current?.setJoystickInput(f, r)} />
            )}
            {controlMode === 'dpad' && (
              <DPadControls onMove={(f, r) => engineRef.current?.setJoystickInput(f, r)} />
            )}
          </div>

          {/* Right Icon-First Camera Turn & Action Buttons */}
          <div className="fixed bottom-4 right-3.5 sm:bottom-5 sm:right-5 z-20 flex flex-col items-end gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  engineRef.current?.setTurnInput(-1);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  engineRef.current?.setTurnInput(0);
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  engineRef.current?.setTurnInput(0);
                }}
                className="hud-btn w-9 h-9 rounded-xl text-emerald-100 flex items-center justify-center cursor-pointer touch-none"
                title="ഇടത്തേക്ക് തിരിയുക"
                aria-label="ഇടത്തേക്ക് തിരിയുക"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.cycleCameraView()}
                className="hud-btn h-9 px-2.5 rounded-xl text-[11px] font-semibold text-emerald-100 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="ക്യാമറ കാഴ്ച മാറ്റുക (V)"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{hud.cameraView === 'third' ? '3P' : hud.cameraView === 'first' ? '1P' : 'TOP'}</span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  engineRef.current?.setTurnInput(1);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  engineRef.current?.setTurnInput(0);
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  engineRef.current?.setTurnInput(0);
                }}
                className="hud-btn w-9 h-9 rounded-xl text-emerald-100 flex items-center justify-center cursor-pointer touch-none"
                title="വലത്തേക്ക് തിരിയുക"
                aria-label="വലത്തേക്ക് തിരിയുക"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </div>

            {(hud.nearBoatId || hud.inBoat) && !hud.drivingVehicle && (
              <button
                type="button"
                onClick={() => engineRef.current?.toggleBoat()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  backgroundColor: '#0284c7',
                  border: '1px solid #bae6fd',
                }}
                title={hud.inBoat ? 'തോണിയിൽ നിന്ന് ഇറങ്ങുക' : 'തോണിയിൽ കയറുക'}
              >
                <Anchor className="w-4 h-4" />
                <span>{hud.inBoat ? 'ഇറങ്ങുക' : 'കയറുക'}</span>
              </button>
            )}

            {(hud.drivingVehicle || (hud.nearVehicle && !hud.inBoat && !hud.isGhost)) && (
              <button
                type="button"
                onClick={() => engineRef.current?.toggleDriveVehicle()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
                style={{
                  backgroundColor: hud.drivingVehicle ? '#dc2626' : '#0f766e',
                  border: hud.drivingVehicle ? '1.5px solid #fecaca' : '1.5px solid #99f6e4',
                }}
                title={hud.drivingVehicle ? 'വാഹനത്തിൽ നിന്ന് ഇറങ്ങുക (E)' : 'വാഹനം ഓടിക്കുക (E)'}
              >
                <Car className="w-4 h-4" />
                <span>
                  {hud.drivingVehicle
                    ? `${hud.drivingVehicle.label} നിർത്തി ഇറങ്ങുക (E)`
                    : `${hud.nearVehicle!.label} ഓടിക്കുക (E)`}
                </span>
              </button>
            )}

            {/* Tsunami Rescue Log, Children Hand-Pull, House Rescue, Doctor Coat & Treatment Buttons */}
            {(hud.nearRescueLog || hud.onRescueLog) && (
              <button
                type="button"
                onClick={() => engineRef.current?.performTsunamiInteraction()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
                style={{
                  backgroundColor: hud.onRescueLog ? '#b45309' : '#0369a1',
                  border: '1.5px solid #fde047',
                }}
              >
                <Waves className="w-4 h-4" />
                <span>{hud.onRescueLog ? 'തടിയിൽ നിന്ന് ഇറങ്ങുക (E)' : 'തടിയിൽ പിടിച്ചു കയറുക (E)'}</span>
              </button>
            )}

            {hud.nearChildId && (
              <button
                type="button"
                onClick={() => engineRef.current?.performTsunamiInteraction()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer shadow-lg animate-pulse"
                style={{ backgroundColor: '#db2777', border: '1.5px solid #fbcfe8' }}
              >
                <HeartPulse className="w-4 h-4" />
                <span>കുട്ടിയെ കൈ പിടിച്ചു കയറ്റുക (E)</span>
              </button>
            )}

            {hud.nearTrappedResidentId && (
              <button
                type="button"
                onClick={() => engineRef.current?.performTsunamiInteraction()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer shadow-lg animate-pulse"
                style={{ backgroundColor: '#ea580c', border: '1.5px solid #fed7aa' }}
              >
                <Home className="w-4 h-4" />
                <span>വീട്ടിൽ നിന്ന് രക്ഷിക്കുക (E)</span>
              </button>
            )}

            {hud.nearDoctorStation && !hud.isDoctor && (
              <button
                type="button"
                onClick={() => engineRef.current?.performTsunamiInteraction()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
                style={{ backgroundColor: '#0f766e', border: '1.5px solid #99f6e4' }}
              >
                <Stethoscope className="w-4 h-4" />
                <span>ഡോക്ടർ കോട്ട് ധരിക്കുക (E)</span>
              </button>
            )}

            {hud.nearPatientId && (
              <button
                type="button"
                onClick={() => engineRef.current?.performTsunamiInteraction()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
                style={{ backgroundColor: '#059669', border: '1.5px solid #a7f3d0' }}
              >
                <HeartPulse className="w-4 h-4" />
                <span>രോഗിയെ ചികിത്സിക്കുക (E)</span>
              </button>
            )}

            {!hud.inBoat && !hud.isGhost && hud.nearErumaadam && (
              <button
                type="button"
                onClick={() => engineRef.current?.toggleErumaadamClimb()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
                style={{
                  backgroundColor: hud.inErumaadam || hud.isClimbing ? '#b45309' : '#15803d',
                  border: '1px solid #fde68a',
                }}
                title="ഏറുമാടത്തിൽ കയറുക / ഇറങ്ങുക (T / E)"
              >
                <Home className="w-4 h-4" />
                <span>{hud.isClimbing ? 'ഇറങ്ങുക' : hud.inErumaadam ? 'ഏണി വഴി ഇറങ്ങുക' : 'ഏറുമാടത്തിൽ കയറുക'}</span>
              </button>
            )}

            {!hud.inBoat && !hud.isGhost && !hud.nearErumaadam && (hud.nearTreeClimb || hud.isClimbing) && (
              <button
                type="button"
                onClick={() => engineRef.current?.toggleTreeClimb()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  backgroundColor: hud.isClimbing ? '#b45309' : '#15803d',
                  border: '1px solid #bbf7d0',
                }}
                title="മരത്തിൽ കയറുക / ഇറങ്ങുക (T)"
              >
                <Trees className="w-4 h-4" />
                <span>{hud.isClimbing ? 'ഇറങ്ങുക' : 'മരത്തിൽ കയറുക'}</span>
              </button>
            )}

            {!hud.inBoat && !hud.isGhost && (hud.nearChair || hud.nearBed) && (
              <div className="flex items-center gap-1.5">
                {hud.nearChair && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.sitOnNearestChair()}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
                    style={{
                      backgroundColor: '#7c2d12',
                      border: '1px solid #fdba74',
                    }}
                    title="കസേരയിൽ ഇരിക്കുക (B)"
                  >
                    <Armchair className="w-4 h-4" />
                    <span>കസേരയിൽ ഇരിക്കുക</span>
                  </button>
                )}
                {hud.nearBed && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.lieOnNearestBed()}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
                    style={{
                      backgroundColor: '#0f766e',
                      border: '1px solid #99f6e4',
                    }}
                    title="കട്ടിലിൽ കിടക്കുക (Z)"
                  >
                    <BedDouble className="w-4 h-4" />
                    <span>കട്ടിലിൽ കിടക്കുക</span>
                  </button>
                )}
              </div>
            )}

            {!hud.inBoat && !hud.isGhost && hud.nearBungalowTv && (
              <button
                type="button"
                onClick={() => engineRef.current?.toggleBungalowTv()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
                style={{
                  backgroundColor: hud.tvOn ? '#1d4ed8' : '#334155',
                  border: '1px solid #93c5fd',
                }}
                title="ടിവി ഓൺ / ഓഫ് ചെയ്യുക (E)"
              >
                <Tv className="w-4 h-4" />
                <span>{hud.tvOn ? 'ടിവി ഓഫ് ചെയ്യുക' : 'ടിവി ഓൺ ചെയ്യുക'}</span>
              </button>
            )}

            {!hud.inBoat && !hud.isGhost && hud.nearChayakada && (
              <button
                type="button"
                onClick={() => engineRef.current?.drinkTeaAtChayakada()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
                style={{
                  backgroundColor: '#c2410c',
                  border: '1px solid #fed7aa',
                }}
                title="ചായക്കടയിൽ നിന്ന് ചൂടു ചായ കുടിക്കുക (E)"
              >
                <Coffee className="w-4 h-4" />
                <span>ചായ കുടിക്കുക (+35)</span>
              </button>
            )}

            {!hud.inBoat && !hud.isGhost && hud.nearThunikada && (
              <button
                type="button"
                onClick={() => engineRef.current?.changeClothesAtThunikada()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
                style={{
                  backgroundColor: '#be185d',
                  border: '1px solid #fbcfe8',
                }}
                title="തുണിക്കടയിൽ നിന്ന് പുതിയ വസ്ത്രം ധരിക്കുക (E)"
              >
                <Shirt className="w-4 h-4" />
                <span>വസ്ത്രം മാറ്റുക</span>
              </button>
            )}

            {hud.nearCapturedFriend && !hud.isGhost && !hud.isCaptured && (
              <button
                type="button"
                onClick={() => engineRef.current?.rescueCapturedFriend()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
                style={{
                  backgroundColor: '#e11d48',
                  border: '1.5px solid #fda4af',
                }}
                title="കൂട്ടുകാരനെ കൂട്ടിൽ നിന്ന് രക്ഷിക്കുക (E)"
              >
                <KeyRound className="w-4 h-4" />
                <span>കൂട്ടുകാരനെ രക്ഷിക്കുക</span>
              </button>
            )}

            {hud.nearMeat && !hud.isGhost && (
              <button
                type="button"
                onClick={() => engineRef.current?.eatNearestMeat()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-white whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
                style={{
                  backgroundColor: '#b91c1c',
                  border: '1.5px solid #fca5a5',
                }}
                title="മൃഗത്തിന്റെ ഇറച്ചി കഴിക്കുക (E / U)"
              >
                <Utensils className="w-4 h-4" />
                <span>കഴിക്കുക · {hud.nearMeat.label} (+38)</span>
              </button>
            )}

            {hud.nearFruit && !hud.isGhost && (
              <button
                type="button"
                onClick={() => engineRef.current?.eatNearestFruit()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-slate-950 whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
                style={{
                  backgroundColor: '#facc15',
                  border: '1.5px solid #fef08a',
                }}
                title="കഴിക്കുക (U)"
              >
                <Apple className="w-4 h-4" />
                <span>കഴിക്കുക · {hud.nearFruit.label}</span>
              </button>
            )}

            {hud.isGhost && (
              <button
                type="button"
                onClick={() => engineRef.current?.respawnAtCampfire()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-slate-950 whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
                style={{
                  backgroundColor: '#67e8f9',
                  border: '1.5px solid #cffafe',
                }}
              >
                <Sparkles className="w-4 h-4" />
                <span>ക്യാമ്പിൽ പുനർജനിക്കുക</span>
              </button>
            )}

            {/* Sit, Lie, Crouch, Run Posture Row */}
            {!hud.inBoat && !hud.drivingVehicle && !hud.isGhost && !hud.isClimbing && !hud.isSwimming && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleSit()}
                  className={`h-9 px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                    hud.posture === 'sit'
                      ? 'bg-emerald-600 border border-emerald-300 text-white'
                      : 'hud-btn text-emerald-100'
                  }`}
                  title="ഇരിക്കുക (B)"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>ഇരിക്കുക</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleLie()}
                  className={`h-9 px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                    hud.posture === 'lie'
                      ? 'bg-emerald-600 border border-emerald-300 text-white'
                      : 'hud-btn text-emerald-100'
                  }`}
                  title="കിടക്കുക (Z)"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                  <span>കിടക്കുക</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleCrouch()}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                    hud.posture === 'crouch'
                      ? 'bg-amber-700 border border-amber-300 text-white'
                      : 'hud-btn text-amber-200'
                  }`}
                  title="പതുങ്ങി നടക്കുക (C)"
                  aria-label="പതുങ്ങി നടക്കുക"
                >
                  <Footprints className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    engineRef.current?.setSprintHeld(true);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    engineRef.current?.setSprintHeld(false);
                  }}
                  onPointerCancel={(e) => {
                    e.stopPropagation();
                    engineRef.current?.setSprintHeld(false);
                  }}
                  className={`h-9 px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap touch-none ${
                    hud.isSprinting
                      ? 'bg-amber-600 border border-amber-300 text-white'
                      : 'hud-btn text-amber-200'
                  }`}
                  title="ഓടുക (Shift)"
                  aria-label="ഓടുക"
                >
                  <Wind className="w-3.5 h-3.5" />
                  <span>ഓടുക</span>
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => engineRef.current?.toggleAutoWalk()}
                className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                  hud.autoWalk
                    ? 'bg-sky-700 border border-sky-300 text-white'
                    : 'hud-btn text-sky-200'
                }`}
                title="ഓട്ടോ നടത്തം (F)"
                aria-label="ഓട്ടോ നടത്തം"
              >
                <Play className="w-4 h-4" />
              </button>
              {!hud.drivingVehicle && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    engineRef.current?.jump();
                  }}
                  className="hud-btn w-10 h-10 rounded-xl text-emerald-100 flex items-center justify-center cursor-pointer touch-none"
                  title={hud.isGhost ? 'മുകളിലേക്ക് പറക്കുക (Space)' : 'ചാടുക / ഓടിക്കൊണ്ട് ചാടുക (Space)'}
                  aria-label="ചാടുക"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              )}
              {!hud.isGhost && !hud.drivingVehicle && (
                <>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleScope()}
                    className={`h-10 px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                      hud.isScoped
                        ? 'bg-emerald-600 border border-emerald-200 text-white shadow-lg'
                        : 'hud-btn text-emerald-200'
                    }`}
                    title="ഗൺ സ്കോപ്പ് (Right Click / O)"
                  >
                    <ScanEye className="w-4 h-4" />
                    <span>സ്കോപ്പ്</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.fireGun()}
                    className="relative w-12 h-12 rounded-2xl flex items-center justify-center cursor-pointer text-white shadow-lg transition-transform active:scale-95"
                    style={{
                      backgroundColor: hud.isScoped ? '#dc2626' : '#b45309',
                      border: '1.5px solid #fde68a',
                    }}
                    title="വെടിവയ്ക്കുക (G / Click) · അൺലിമിറ്റഡ് ബുള്ളറ്റ്"
                    aria-label="വെടിവയ്ക്കുക"
                  >
                    <Crosshair className="w-5 h-5" />
                    <span className="absolute -top-1.5 -right-1 px-1 rounded bg-black/80 text-[10px] font-bold text-amber-300 leading-tight font-mono-tabular">
                      ∞
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Live Friend Voice & Text Chat Drawer */}
          {chatOpen && (
            <div className="fixed top-14 left-3 z-30 w-[min(90vw,310px)] hud-surface-strong rounded-2xl p-3 shadow-2xl border border-emerald-400/35">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-200">
                  <MessageCircle className="w-4 h-4 text-sky-300" />
                  <span>കൂട്ടുകാരുമായി സംസാരിക്കാം</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleMic()}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                      hud.micEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'hud-btn text-emerald-200'
                    }`}
                  >
                    {hud.micEnabled ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
                    <span>{hud.micEnabled ? 'മൈക്ക് ഓൺ' : 'മൈക്ക്'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatOpen(false)}
                    className="hud-btn p-1 rounded-lg text-slate-300 cursor-pointer"
                    aria-label="അടയ്ക്കുക"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="max-h-36 overflow-y-auto space-y-1.5 mb-2 pr-1">
                {hud.signals.length === 0 ? (
                  <p className="text-[11px] text-slate-400 py-2 text-center">
                    സന്ദേശങ്ങളൊന്നുമില്ല. കൂട്ടുകാർക്ക് സന്ദേശം അയക്കൂ!
                  </p>
                ) : (
                  hud.signals.map((sig) => (
                    <div key={sig.id} className="rounded-lg bg-black/45 px-2.5 py-1.5 text-xs text-slate-100">
                      <span className="font-bold text-amber-300 mr-1.5">{sig.senderName}:</span>
                      <span className="break-words">{sig.text}</span>
                    </div>
                  ))
                )}
              </div>

              <div className="flex flex-wrap gap-1 mb-2">
                {QUICK_SIGNALS.map((sig) => (
                  <button
                    key={sig}
                    type="button"
                    onClick={() => engineRef.current?.sendQuickSignal(sig)}
                    className="hud-btn px-2 py-0.5 rounded-md text-[10px] font-medium text-emerald-100 cursor-pointer"
                  >
                    {sig}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSendChat} className="flex gap-1.5">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  maxLength={140}
                  placeholder="സന്ദേശം ടൈപ്പ് ചെയ്യൂ..."
                  className="flex-1 px-2.5 py-1.5 rounded-xl bg-black/50 border border-emerald-400/30 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="submit"
                  className="primary-cta px-3 py-1.5 rounded-xl flex items-center justify-center cursor-pointer"
                  aria-label="അയക്കുക"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}

          {/* Unified Settings Panel (Controls, Graphics Quality, Light/Torch, Language) */}
          {controlsOpen && (
            <div className="fixed top-14 right-3 sm:right-5 z-30 w-[min(92vw,360px)] max-h-[78vh] overflow-y-auto hud-surface-strong rounded-2xl p-4 shadow-2xl border border-emerald-400/25">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-amber-200 flex items-center gap-2">
                  <Settings className="w-4 h-4" />
                  <span>{t('settings')}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setControlsOpen(false)}
                  className="hud-btn p-1 rounded-lg text-slate-300 cursor-pointer"
                  aria-label="അടയ്ക്കുക"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Language */}
              <div className="mb-3">
                <div className="text-[11px] text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-sky-300" />
                  <span>{t('language')}</span>
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/45">
                  {LANG_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => changeLanguage(opt.id)}
                      className={`py-1.5 px-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        language === opt.id
                          ? 'bg-sky-700 text-white'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Graphics Quality */}
              <div className="mb-3">
                <div className="text-[11px] text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
                  <span>{t('graphics')}</span>
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/45">
                  {GRAPHICS_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => engineRef.current?.setGraphicsQuality(opt.id)}
                      className={`py-1.5 px-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        hud.graphicsQuality === opt.id
                          ? 'bg-emerald-700 text-white'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {opt[language]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Light & Brightness + Torch */}
              <div className="mb-3">
                <div className="text-[11px] text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5 text-amber-300" />
                  <span>{t('light')}</span>
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/45 mb-2">
                  {ATMOSPHERE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => engineRef.current?.applyAtmosphere(opt.id)}
                      className={`py-1.5 px-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        hud.atmosphere === opt.id
                          ? 'bg-amber-700 text-white'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="mb-2">
                  <div className="flex justify-between text-[11px] text-slate-300 mb-1 tabular-nums">
                    <span>{t('brightness')}</span>
                    <span>{Math.round(hud.lightLevel * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.35}
                    max={1.5}
                    step={0.05}
                    value={hud.lightLevel}
                    onChange={(e) => engineRef.current?.setLightLevel(Number(e.target.value))}
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleTorch()}
                  className={`w-full py-1.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    hud.torchOn
                      ? 'bg-amber-500 text-slate-950 border border-amber-200'
                      : 'hud-btn text-amber-200'
                  }`}
                >
                  <Flashlight className="w-3.5 h-3.5" />
                  <span>{hud.torchOn ? t('torchOff') : t('torchOn')}</span>
                </button>
              </div>

              {/* Control Style */}
              <div className="mb-3">
                <div className="text-[11px] text-slate-300 mb-1.5">{t('controls')}</div>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/45">
                  {CONTROL_MODE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => changeControlMode(opt.id)}
                      className={`py-1.5 px-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        controlMode === opt.id
                          ? 'bg-emerald-700 text-white'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Camera Angle */}
              <div className="mb-3">
                <div className="text-[11px] text-slate-300 mb-1.5">{t('camera')}</div>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/45">
                  {CAMERA_VIEW_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => engineRef.current?.setCameraView(opt.id)}
                      className={`py-1.5 px-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        hud.cameraView === opt.id
                          ? 'bg-sky-700 text-white'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Move Speed & Look Sensitivity Sliders */}
              <div className="space-y-2.5 mb-3">
                <div>
                  <div className="flex justify-between text-[11px] text-slate-300 mb-1 tabular-nums">
                    <span>{t('speed')}</span>
                    <span>{Math.round(hud.moveSpeedScale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.6}
                    step={0.05}
                    value={hud.moveSpeedScale}
                    onChange={(e) => engineRef.current?.setMoveSpeedScale(Number(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-300 mb-1 tabular-nums">
                    <span>{t('sens')}</span>
                    <span>{Math.round(hud.lookSensitivity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    value={hud.lookSensitivity}
                    onChange={(e) => engineRef.current?.setLookSensitivity(Number(e.target.value))}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex gap-2 mb-2">
                <button
                  type="button"
                  onClick={() => engineRef.current?.resetCameraBehindPlayer()}
                  className="hud-btn flex-1 py-2 rounded-xl text-xs font-semibold text-emerald-100 cursor-pointer"
                >
                  {t('resetCam')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.respawnAtCampfire();
                    setControlsOpen(false);
                  }}
                  className="hud-btn flex-1 py-2 rounded-xl text-xs font-semibold text-amber-200 cursor-pointer"
                >
                  {t('camp')}
                </button>
              </div>
              <div className="flex gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.jumpToTsunamiPhase('tsunami_warning');
                    setControlsOpen(false);
                  }}
                  className="flex-1 py-2 rounded-xl text-[11px] font-bold bg-sky-800/90 hover:bg-sky-700 text-sky-50 border border-cyan-400/50 cursor-pointer flex items-center justify-center gap-1"
                >
                  <Waves className="w-3.5 h-3.5" />
                  <span>സുനാമി (5m)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.jumpToTsunamiPhase('mud_hospital');
                    setControlsOpen(false);
                  }}
                  className="flex-1 py-2 rounded-xl text-[11px] font-bold bg-teal-800/90 hover:bg-teal-700 text-teal-50 border border-teal-400/50 cursor-pointer flex items-center justify-center gap-1"
                >
                  <Stethoscope className="w-3.5 h-3.5" />
                  <span>ആശുപത്രി (10m)</span>
                </button>
              </div>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setControlsOpen(false);
                    setMunnarMode(true);
                  }}
                  className="flex-1 py-2 rounded-xl text-[11px] font-bold bg-red-800/92 hover:bg-red-700 text-white border border-red-300/60 cursor-pointer flex items-center justify-center gap-1"
                >
                  <Car className="w-3.5 h-3.5 text-amber-200" />
                  <span>മൂന്നാർ ജീപ്പ്</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setControlsOpen(false);
                    setVillaMode(true);
                  }}
                  className="flex-1 py-2 rounded-xl text-[11px] font-bold bg-sky-800/92 hover:bg-sky-700 text-white border border-sky-300/60 cursor-pointer flex items-center justify-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-200" />
                  <span>ഗ്ലാസ് വില്ല</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setControlsOpen(false);
                    setDocsMode(true);
                  }}
                  className="flex-1 py-2 rounded-xl text-[11px] font-bold bg-indigo-800/92 hover:bg-indigo-700 text-white border border-indigo-300/60 cursor-pointer flex items-center justify-center gap-1"
                >
                  <FileText className="w-3.5 h-3.5 text-sky-200" />
                  <span>Docs</span>
                </button>
              </div>
            </div>
          )}

          {/* Bottom-Center Collapsed Icon Handle (Clean Full-Screen View) */}
          <div
            className="fixed bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center transition-transform duration-200 max-w-[92vw]"
            style={{ transform: dockOpen ? 'translate(-50%, 0)' : 'translate(-50%, calc(100% - 26px))' }}
          >
            <button
              type="button"
              onClick={() => setDockOpen((v) => !v)}
              className="hud-surface px-3 py-1 rounded-t-lg text-emerald-200 flex items-center gap-1 border-b-0 cursor-pointer"
              title={dockOpen ? 'മറയ്ക്കുക (H)' : 'ക്രമീകരണങ്ങൾ (H)'}
              aria-label={dockOpen ? 'മറയ്ക്കുക' : 'ക്രമീകരണങ്ങൾ'}
            >
              {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              <SlidersHorizontal className="w-3 h-3" />
            </button>

            <div className="hud-surface-strong rounded-xl px-3 py-2 flex flex-wrap items-center justify-center gap-3 shadow-xl">
              {/* Health & Stamina */}
              <div className="flex items-center gap-2.5">
                <div className="w-20 sm:w-24">
                  <div className="flex justify-between text-[10px] text-slate-300 mb-0.5 tabular-nums">
                    <span>ആരോഗ്യം</span>
                    <span>{hud.health}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full transition-all duration-150"
                      style={{
                        width: `${hud.health}%`,
                        backgroundColor: hud.health < 35 ? '#ef4444' : '#22c55e',
                      }}
                    />
                  </div>
                </div>
                <div className="w-16 sm:w-20 hidden sm:block">
                  <div className="flex justify-between text-[10px] text-slate-300 mb-0.5 tabular-nums">
                    <span>ഊർജ്ജം</span>
                    <span>{hud.stamina}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-150"
                      style={{ width: `${hud.stamina}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Quick Multiplayer Signals */}
              <div className="hidden md:flex items-center gap-1">
                {QUICK_SIGNALS.map((sig) => (
                  <button
                    key={sig}
                    type="button"
                    onClick={() => engineRef.current?.sendQuickSignal(sig)}
                    className="hud-btn px-2 py-1 rounded-lg text-[11px] font-medium text-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {sig}
                  </button>
                ))}
              </div>

              {/* Atmosphere & Utility Icons */}
              <div className="flex items-center gap-1">
                {ATMOSPHERE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => engineRef.current?.applyAtmosphere(opt.id)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      hud.atmosphere === opt.id
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setControlsOpen((v) => !v)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                    controlsOpen
                      ? 'bg-amber-600 text-white'
                      : 'hud-btn text-amber-200'
                  }`}
                  title={t('settings')}
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>{t('settings')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowRadar((v) => !v)}
                  className="hud-btn p-1.5 rounded-lg text-emerald-200 cursor-pointer"
                  title="റഡാർ"
                >
                  <Compass className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.setMuted(!hud.muted)}
                  className="hud-btn p-1.5 rounded-lg text-emerald-200 cursor-pointer"
                  title="ശബ്ദം"
                >
                  {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="hud-btn p-1.5 rounded-lg text-emerald-200 cursor-pointer"
                  title="ഫുൾ സ്ക്രീൻ"
                >
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {/* Victory Modal */}
          {hud.victory && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
              <div className="hud-surface-strong rounded-2xl p-6 sm:p-7 max-w-sm w-full text-center border border-amber-400/70">
                <h2 className="text-2xl font-extrabold text-amber-300 mb-2">അഭിനന്ദനങ്ങൾ!</h2>
                <p className="text-sm text-slate-200 mb-4">
                  കാട്ടിൽ പെട്ടുപോയ 3 കൂട്ടുകാരെയും നിങ്ങൾ സുരക്ഷിതമായി കണ്ടെത്തി!
                </p>
                <div className="text-xs text-emerald-200 font-mono-tabular mb-5">
                  സമയം: {formatTime(hud.elapsedSeconds)} · റൂം: {hud.roomCode}
                </div>
                <button
                  type="button"
                  onClick={() => engineRef.current?.resetRoom()}
                  className="primary-cta px-6 py-2.5 rounded-xl font-bold text-sm cursor-pointer whitespace-nowrap"
                >
                  വീണ്ടും കളിക്കുക
                </button>
              </div>
            </div>
          )}

          {/* Knocked Out Modal */}
          {hud.knockedOut && !hud.victory && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <div className="hud-surface-strong rounded-2xl p-6 max-w-sm w-full text-center border border-red-400/70">
                <h2 className="text-xl font-extrabold text-red-300 mb-2">നിങ്ങൾക്ക് പരിക്കേറ്റു!</h2>
                <p className="text-sm text-slate-200 mb-5">
                  ക്യാമ്പ് ഫയറിൽ തിരിച്ചെത്തി ആരോഗ്യം വീണ്ടെടുത്ത് കൂട്ടുകാരെ തിരയാൻ തുടരൂ.
                </p>
                <button
                  type="button"
                  onClick={() => engineRef.current?.respawnAtCampfire()}
                  className="primary-cta px-6 py-2.5 rounded-xl font-bold text-sm cursor-pointer whitespace-nowrap"
                >
                  ക്യാമ്പിൽ തിരിച്ചെത്തുക
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
