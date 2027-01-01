import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CloudFog,
  Film,
  Info,
  Lamp,
  Sun,
  X,
} from 'lucide-react';
import {
  KeralaVillaEngine,
  VILLA_CAMERA_PRESETS,
  type KeralaVillaHudState,
  type VillaCameraId,
} from '../game/keralaVillaScene.ts';

interface KeralaVillaViewProps {
  onBack: () => void;
}

const INITIAL_HUD: KeralaVillaHudState = {
  cameraIndex: 0,
  autoOrbit: true,
  filmGradeOn: true,
  hazeOn: true,
  interiorWarmth: 1.0,
  sunAngleDeg: 28,
  instanceCounts: { tea: 0, trees: 0, palms: 0, droplets: 0 },
};

export function KeralaVillaView({ onBack }: KeralaVillaViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<KeralaVillaEngine | null>(null);
  const [hud, setHud] = useState<KeralaVillaHudState>(INITIAL_HUD);
  const [infoOpen, setInfoOpen] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const engine = new KeralaVillaEngine(container, (state) => setHud(state));
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#1a2c38] select-none">
      {/* Isolated Full-Viewport WebGL Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full z-0 touch-none" />

      {/* Top Bar: Back + Toggles + Render Plan Info */}
      <div className="fixed top-0 left-0 right-0 z-20 p-2.5 sm:p-3.5 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/85 border border-emerald-400/40 text-emerald-100 text-xs font-bold hover:bg-slate-900 cursor-pointer shadow-lg"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>തിരികെ</span>
          </button>
          <span className="px-2.5 py-1.5 rounded-xl bg-slate-950/80 border border-white/15 text-[11px] font-bold text-sky-100 shadow-md">
            കേരള ക്ലിഫ് · വെള്ളച്ചാട്ടം · ഗ്ലാസ് വില്ല
          </span>
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={() => engineRef.current?.setFilmGrade(!hud.filmGradeOn)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer shadow-md ${
              hud.filmGradeOn
                ? 'bg-amber-700/92 border-amber-300/70 text-amber-50'
                : 'bg-slate-950/82 border-white/20 text-slate-300'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>AgX ഗ്രേഡ്</span>
          </button>
          <button
            type="button"
            onClick={() => engineRef.current?.setHaze(!hud.hazeOn)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer shadow-md ${
              hud.hazeOn
                ? 'bg-sky-800/92 border-sky-300/70 text-sky-50'
                : 'bg-slate-950/82 border-white/20 text-slate-300'
            }`}
          >
            <CloudFog className="w-3.5 h-3.5" />
            <span>നീല മൂടൽ</span>
          </button>
          <button
            type="button"
            onClick={() => setInfoOpen((v) => !v)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-slate-950/85 border border-white/20 text-slate-100 hover:bg-slate-900 cursor-pointer shadow-md"
          >
            <Info className="w-3.5 h-3.5 text-amber-300" />
            <span>റെൻഡർ പ്ലാൻ</span>
          </button>
        </div>
      </div>

      {/* Slim Left-Side 9-Angle Storyboard Camera Rail */}
      <div className="fixed top-14 left-2.5 sm:left-3.5 z-20 flex flex-col gap-1 pointer-events-auto max-h-[65vh] overflow-y-auto">
        <div className="px-2 py-0.5 text-[10px] font-bold text-sky-200 bg-slate-950/75 rounded-lg border border-white/15 flex items-center gap-1 w-fit">
          <Camera className="w-3 h-3" />
          <span>9 സ്റ്റിൽ ആംഗിളുകൾ</span>
        </div>
        {VILLA_CAMERA_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => engineRef.current?.setCameraPreset(p.id as VillaCameraId)}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold text-left border cursor-pointer transition-colors shadow-sm ${
              hud.cameraIndex === p.id
                ? 'bg-emerald-700/95 border-emerald-300 text-white'
                : 'bg-slate-950/78 border-white/15 text-slate-200 hover:bg-slate-900'
            }`}
          >
            {p.id + 1}. {p.label}
          </button>
        ))}
      </div>

      {/* Collapsible Render Cost & Pipeline Info Card */}
      {infoOpen && (
        <div className="fixed top-14 right-2.5 sm:right-3.5 z-30 w-72 sm:w-80 rounded-2xl bg-slate-950/92 border border-amber-400/40 p-3.5 text-xs text-slate-100 shadow-2xl">
          <div className="flex items-center justify-between mb-2">
            <span className="font-extrabold text-amber-300">റെൻഡർ സമയവും ചെലവും</span>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              className="p-1 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
              aria-label="അടയ്ക്കുക"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-2 text-[11px] leading-relaxed text-slate-200">
            <p>
              <strong>ഇപ്പോഴത്തെ റിയൽ-ടൈം WebGL വ്യൂ:</strong> നിങ്ങളുടെ ഫോണിൽ/കമ്പ്യൂട്ടറിൽ തന്നെ തത്സമയം ഓടുന്നതിനാൽ <strong>ചെലവ് ₹0</strong>, ~16–33ms/ഫ്രെയിം.
            </p>
            <p>
              <strong>ഓഫ്‌ലൈൻ പാത്ത് ട്രേസിംഗ് (Cycles / OIDN):</strong> 864×1536, 24fps, 48 samples, 6 light bounces-ൽ ഒരു ഫ്രെയിമിന് ഏകദേശം:
            </p>
            <ul className="list-disc pl-4 space-y-1 text-sky-100">
              <li>RTX 4090 / A10G ക്ലൗഡ് GPU: ~10–25 സെക്കൻഡ് (~₹0.5–₹2 / ഫ്രെയിം)</li>
              <li>270×480 ടെസ്റ്റ് സ്റ്റിൽ (9 എണ്ണം): ~15–40 സെക്കൻഡ് മൊത്തം</li>
              <li>10 സെക്കൻഡ് വീഡിയോ (240 ഫ്രെയിം): ~45–95 മിനിറ്റ് (~₹120–₹480)</li>
            </ul>
            <p className="text-[10px] text-amber-200/90">
              ഇവിടെ ഇപ്പോൾ തേയില: {hud.instanceCounts.tea} · മരങ്ങൾ: {hud.instanceCounts.trees} · തെങ്ങുകൾ: {hud.instanceCounts.palms} · തുള്ളികൾ: {hud.instanceCounts.droplets} (ഒറ്റ മെഷ് ഇൻസ്റ്റൻസിംഗ്).
            </p>
          </div>
        </div>
      )}

      {/* Bottom Compact Lighting & Grade Bar */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-3 px-3.5 py-2 rounded-2xl bg-slate-950/84 border border-white/15 text-[11px] text-slate-100 shadow-xl max-w-[94vw] pointer-events-auto">
        <label className="flex items-center gap-2 whitespace-nowrap">
          <Sun className="w-3.5 h-3.5 text-amber-300" />
          <span>സൂര്യൻ</span>
          <input
            type="range"
            min={12}
            max={65}
            step={1}
            value={hud.sunAngleDeg}
            onChange={(e) => engineRef.current?.setSunAngle(Number(e.target.value))}
            className="w-20 sm:w-24 accent-amber-400 cursor-pointer"
          />
        </label>
        <label className="flex items-center gap-2 whitespace-nowrap">
          <Lamp className="w-3.5 h-3.5 text-orange-300" />
          <span>മുറി വെളിച്ചം</span>
          <input
            type="range"
            min={0.2}
            max={2.0}
            step={0.05}
            value={hud.interiorWarmth}
            onChange={(e) => engineRef.current?.setInteriorWarmth(Number(e.target.value))}
            className="w-20 sm:w-24 accent-orange-400 cursor-pointer"
          />
        </label>
        <span className="hidden md:inline text-[10px] text-emerald-200/90 font-mono-tabular">
          Tea {hud.instanceCounts.tea} · Trees {hud.instanceCounts.trees} · Palms {hud.instanceCounts.palms} · Drops {hud.instanceCounts.droplets}
        </span>
      </div>
    </div>
  );
}
