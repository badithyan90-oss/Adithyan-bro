import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Compass,
  Gauge,
  Play,
  Square,
  Sun,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import {
  MunnarJeepEngine,
  type MunnarCameraMode,
  type MunnarHudState,
} from '../game/munnarJeepScene.ts';

interface MunnarJeepViewProps {
  onBack: () => void;
  initialName?: string;
}

const CAMERA_ORDER: MunnarCameraMode[] = ['chase', 'side', 'wheel', 'hood'];

const CAMERA_LABELS: Record<MunnarCameraMode, string> = {
  chase: 'പിന്നിൽ',
  side: 'വശം',
  wheel: 'ടയർ',
  hood: 'ബോണറ്റ്',
};

const INITIAL_MUNNAR_HUD: MunnarHudState = {
  speedKmh: 0,
  rainOn: true,
  wipersOn: true,
  autoCruise: true,
  cameraMode: 'chase',
  jeepName: 'ADITHYAN',
  potholesHit: 0,
  suspensionBounceMm: 0,
  distanceM: 0,
  muted: false,
};

function sanitizeStripName(raw: string): string {
  const cleaned = raw.trim().toUpperCase().slice(0, 14);
  return cleaned || 'ADITHYAN';
}

export function MunnarJeepView({ onBack, initialName }: MunnarJeepViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MunnarJeepEngine | null>(null);
  const touchRef = useRef({ gas: 0, brake: 0, steer: 0 });

  const [hud, setHud] = useState<MunnarHudState>(() => ({
    ...INITIAL_MUNNAR_HUD,
    jeepName: sanitizeStripName(initialName || 'ADITHYAN'),
  }));
  const [nameInput, setNameInput] = useState(() => sanitizeStripName(initialName || 'ADITHYAN'));

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new MunnarJeepEngine(container, (state) => {
      setHud(state);
    });
    engine.setJeepName(sanitizeStripName(initialName || 'ADITHYAN'));
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [initialName]);

  const applyTouch = (patch: Partial<{ gas: number; brake: number; steer: number }>) => {
    const next = { ...touchRef.current, ...patch };
    touchRef.current = next;
    engineRef.current?.setTouchControls(next.gas, next.brake, next.steer);
  };

  const cycleCamera = () => {
    const idx = CAMERA_ORDER.indexOf(hud.cameraMode);
    const next = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    engineRef.current?.setCameraMode(next);
  };

  const handleNameChange = (value: string) => {
    const trimmed = value.slice(0, 14);
    setNameInput(trimmed);
    engineRef.current?.setJeepName(trimmed.trim() || 'ADITHYAN');
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#1e2624] select-none">
      {/* Isolated Full-Viewport WebGL Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full z-0 touch-none" />

      {/* Top HUD Bar */}
      <div className="fixed top-0 left-0 right-0 z-20 p-2.5 sm:p-3.5 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
        {/* Back + Telemetry Strip */}
        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/85 border border-emerald-400/40 text-emerald-100 text-xs font-bold hover:bg-slate-900 cursor-pointer shadow-lg"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>തിരികെ</span>
          </button>

          <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-950/82 border border-white/15 text-xs text-slate-100 shadow-lg">
            <span className="flex items-center gap-1 font-mono-tabular font-extrabold text-amber-300 whitespace-nowrap">
              <Gauge className="w-3.5 h-3.5" />
              <span>{hud.speedKmh} km/h</span>
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono-tabular whitespace-nowrap text-sky-200">
              കുഴികൾ: <strong className="text-white">{hud.potholesHit}</strong>
            </span>
            <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
            <span className="hidden sm:inline font-mono-tabular whitespace-nowrap text-emerald-200">
              {hud.distanceM}m
            </span>
            <span className="text-slate-600 hidden md:inline" aria-hidden="true">·</span>
            <span className="hidden md:inline font-mono-tabular whitespace-nowrap text-rose-200">
              സസ്പെൻഷൻ: {hud.suspensionBounceMm}mm
            </span>
          </div>
        </div>

        {/* Right: Windscreen Name Strip Input */}
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-950/82 border border-red-400/40 shadow-lg pointer-events-auto">
          <span className="text-[10px] font-bold text-red-200 whitespace-nowrap">ഗ്ലാസ് പേര്</span>
          <input
            type="text"
            value={nameInput}
            onChange={(e) => handleNameChange(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
            maxLength={14}
            placeholder="ADITHYAN"
            aria-label="ജീപ്പിന്റെ ഗ്ലാസിൽ കാണിക്കേണ്ട പേര്"
            className="w-24 sm:w-28 px-2 py-0.5 rounded-lg bg-black/60 border border-white/15 text-xs font-bold text-amber-200 uppercase tracking-wider focus:outline-none focus:border-amber-400"
          />
        </div>
      </div>

      {/* Compact Control Strip */}
      <div className="fixed top-14 sm:top-16 left-2.5 sm:left-3.5 z-20 flex flex-wrap items-center gap-1.5 pointer-events-auto">
        <button
          type="button"
          onClick={() => engineRef.current?.setRain(!hud.rainOn)}
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border shadow-md cursor-pointer transition-colors ${
            hud.rainOn
              ? 'bg-sky-800/92 border-sky-300/70 text-sky-50'
              : 'bg-amber-700/92 border-amber-300/70 text-amber-50'
          }`}
        >
          {hud.rainOn ? <CloudRain className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          <span>{hud.rainOn ? 'മഴ' : 'വെയിൽ'}</span>
        </button>

        <button
          type="button"
          onClick={() => engineRef.current?.setWipers(!hud.wipersOn)}
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border shadow-md cursor-pointer transition-colors ${
            hud.wipersOn
              ? 'bg-emerald-800/92 border-emerald-300/60 text-emerald-50'
              : 'bg-slate-950/82 border-white/20 text-slate-300'
          }`}
        >
          <Wind className="w-3.5 h-3.5" />
          <span>വൈപ്പർ</span>
        </button>

        <button
          type="button"
          onClick={() => engineRef.current?.setAutoCruise(!hud.autoCruise)}
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border shadow-md cursor-pointer transition-colors ${
            hud.autoCruise
              ? 'bg-red-800/92 border-red-300/65 text-red-50'
              : 'bg-slate-950/82 border-white/20 text-slate-300'
          }`}
        >
          {hud.autoCruise ? <Play className="w-3 h-3 fill-current" /> : <Square className="w-3 h-3" />}
          <span>ഓട്ടോ</span>
        </button>

        <button
          type="button"
          onClick={cycleCamera}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-950/85 border border-white/20 text-slate-100 text-xs font-bold shadow-md hover:bg-slate-900 cursor-pointer"
        >
          <Camera className="w-3.5 h-3.5 text-amber-300" />
          <span>{CAMERA_LABELS[hud.cameraMode]}</span>
        </button>

        <button
          type="button"
          onClick={() => engineRef.current?.setMuted(!hud.muted)}
          className="p-1.5 rounded-xl bg-slate-950/85 border border-white/20 text-emerald-200 shadow-md hover:bg-slate-900 cursor-pointer"
          aria-label="ശബ്ദം"
          title="ശബ്ദം"
        >
          {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Subtle Bottom Center Info Tag */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-10 pointer-events-none hidden sm:flex items-center gap-2 px-3 py-1 rounded-xl bg-slate-950/75 border border-white/15 text-[11px] font-semibold text-slate-200">
        <Compass className="w-3.5 h-3.5 text-red-400" />
        <span>മൂന്നാർ തേയിലത്തോട്ടം · KL 06 M 2025 · ഡ്രാഗ് ചെയ്തു ക്യാമറ തിരിക്കാം</span>
      </div>

      {/* Bottom Multi-Touch Controls for Android / Mobile */}
      <div className="fixed bottom-4 left-3.5 sm:bottom-5 sm:left-5 z-20 flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            applyTouch({ steer: 1 });
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            applyTouch({ steer: 0 });
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            applyTouch({ steer: 0 });
          }}
          className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-slate-950/82 border-2 border-white/25 text-white flex items-center justify-center active:bg-emerald-700/90 active:border-emerald-300 shadow-xl touch-none cursor-pointer"
          aria-label="ഇടത്തേക്ക് തിരിക്കുക"
        >
          <ChevronLeft className="w-8 h-8" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            applyTouch({ steer: -1 });
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            applyTouch({ steer: 0 });
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            applyTouch({ steer: 0 });
          }}
          className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-slate-950/82 border-2 border-white/25 text-white flex items-center justify-center active:bg-emerald-700/90 active:border-emerald-300 shadow-xl touch-none cursor-pointer"
          aria-label="വലത്തേക്ക് തിരിക്കുക"
        >
          <ChevronRight className="w-8 h-8" />
        </button>
      </div>

      <div className="fixed bottom-4 right-3.5 sm:bottom-5 sm:right-5 z-20 flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            applyTouch({ brake: 1 });
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            applyTouch({ brake: 0 });
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            applyTouch({ brake: 0 });
          }}
          className="w-16 h-14 sm:w-20 sm:h-16 rounded-2xl bg-amber-950/88 border-2 border-amber-400/60 text-amber-100 text-xs font-extrabold flex items-center justify-center active:bg-amber-600 shadow-xl touch-none cursor-pointer"
        >
          ബ്രേക്ക്
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            applyTouch({ gas: 1 });
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            applyTouch({ gas: 0 });
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            applyTouch({ gas: 0 });
          }}
          className="w-16 h-14 sm:w-20 sm:h-16 rounded-2xl bg-red-900/90 border-2 border-red-400/75 text-white text-xs font-extrabold flex items-center justify-center active:bg-red-600 shadow-xl touch-none cursor-pointer"
        >
          വേഗത
        </button>
      </div>
    </div>
  );
}
