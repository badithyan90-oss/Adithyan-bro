import { useRef, useState } from 'react';
import type React from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';

interface DPadControlsProps {
  onMove: (forward: number, right: number) => void;
}

type DirKey = 'up' | 'down' | 'left' | 'right';

export function DPadControls({ onMove }: DPadControlsProps) {
  const heldRef = useRef<Set<DirKey>>(new Set());
  const [active, setActive] = useState<Set<DirKey>>(new Set());

  const emit = () => {
    const h = heldRef.current;
    const f = (h.has('up') ? 1 : 0) - (h.has('down') ? 1 : 0);
    const r = (h.has('right') ? 1 : 0) - (h.has('left') ? 1 : 0);
    onMove(f, r);
    setActive(new Set(h));
  };

  const press = (dir: DirKey) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    heldRef.current.add(dir);
    emit();
  };

  const release = (dir: DirKey) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    heldRef.current.delete(dir);
    emit();
  };

  const btnClass = (dir: DirKey) =>
    `w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center touch-none cursor-pointer transition-colors ${
      active.has(dir)
        ? 'bg-emerald-600 border border-emerald-200 text-white'
        : 'bg-[#0b1812]/80 border border-emerald-300/35 text-emerald-100 hover:bg-[#143022]'
    }`;

  return (
    <div
      className="grid grid-cols-3 grid-rows-3 gap-1.5 select-none"
      aria-label="ദിശാ നിയന്ത്രണ ബട്ടണുകൾ"
    >
      <div />
      <button
        type="button"
        onPointerDown={press('up')}
        onPointerUp={release('up')}
        onPointerCancel={release('up')}
        onPointerLeave={release('up')}
        aria-label="മുന്നോട്ട്"
        className={btnClass('up')}
      >
        <ArrowUp className="w-5 h-5" />
      </button>
      <div />

      <button
        type="button"
        onPointerDown={press('left')}
        onPointerUp={release('left')}
        onPointerCancel={release('left')}
        onPointerLeave={release('left')}
        aria-label="ഇടത്"
        className={btnClass('left')}
      >
        <ArrowLeft className="w-5 h-5" />
      </button>
      <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#0b1812]/45 border border-emerald-300/15" />
      <button
        type="button"
        onPointerDown={press('right')}
        onPointerUp={release('right')}
        onPointerCancel={release('right')}
        onPointerLeave={release('right')}
        aria-label="വലത്"
        className={btnClass('right')}
      >
        <ArrowRight className="w-5 h-5" />
      </button>

      <div />
      <button
        type="button"
        onPointerDown={press('down')}
        onPointerUp={release('down')}
        onPointerCancel={release('down')}
        onPointerLeave={release('down')}
        aria-label="പിന്നോട്ട്"
        className={btnClass('down')}
      >
        <ArrowDown className="w-5 h-5" />
      </button>
      <div />
    </div>
  );
}
