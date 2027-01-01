import { useRef, useState } from 'react';
import type React from 'react';

interface TouchJoystickProps {
  onMove: (forward: number, right: number) => void;
}

export function TouchJoystick({ onMove }: TouchJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const activePointer = useRef<number | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const maxDist = 34;

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const dist = Math.min(maxDist, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * dist;
    const oy = Math.sin(angle) * dist;
    setOffset({ x: ox, y: oy });
    onMove(-(oy / maxDist), ox / maxDist);
  };

  const reset = () => {
    activePointer.current = null;
    setOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointer.current = e.pointerId;
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointer.current !== e.pointerId) return;
    e.stopPropagation();
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointer.current !== e.pointerId) return;
    e.stopPropagation();
    reset();
  };

  return (
    <div
      ref={baseRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      aria-label="നീക്കാനുള്ള ജോയ്സ്റ്റിക്ക്"
      className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
      style={{
        backgroundColor: 'rgba(11, 24, 18, 0.58)',
        border: '1.5px solid rgba(167, 243, 208, 0.35)',
      }}
    >
      <div
        className="w-11 h-11 sm:w-12 sm:h-12 rounded-full pointer-events-none"
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px)`,
          background: 'linear-gradient(145deg, #22c55e, #15803d)',
          border: '1.5px solid #bbf7d0',
          boxShadow: '0 4px 12px rgba(0,0,0,0.45)',
        }}
      />
    </div>
  );
}
