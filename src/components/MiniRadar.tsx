import { useEffect, useRef } from 'react';
import {
  BRIDGE_Z,
  CAMPFIRE_POS,
  CRASH_BLAST_RADIUS,
  CRASH_SITE,
  CREEK_DEFS,
  creekZAt,
  RIVER_HALF_WIDTH,
  riverCenterXAt,
  WATERFALL_Z,
} from '../game/worldBuilder.ts';
import {
  BUNGALOW_POS,
  CHAYAKADA_POS,
  CITY_START_Z,
  EXIT_GATE_POS,
  JUNGLE_EXIT_X,
  THUNIKADA_POS,
} from '../game/cityBuilder.ts';
import type { HudSnapshot } from '../game/types.ts';

interface MiniRadarProps {
  hud: HudSnapshot;
}

export function MiniRadar({ hud }: MiniRadarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 128;
    const half = size / 2;
    const inCityView = hud.playerZ >= CITY_START_Z - 12;
    const centerX = 0;
    const centerZ = inCityView ? 270 : 0;
    const worldRange = inCityView ? 152 : 182;
    const toX = (wx: number) => half + ((wx - centerX) / worldRange) * (half - 6);
    const toY = (wz: number) => half + ((wz - centerZ) / worldRange) * (half - 6);

    ctx.clearRect(0, 0, size, size);

    // Subtle deep forest or urban asphalt radar backing
    ctx.fillStyle = inCityView ? 'rgba(15, 23, 42, 0.92)' : 'rgba(10, 24, 17, 0.9)';
    ctx.beginPath();
    ctx.arc(half, half, half - 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    if (inCityView) {
      // City Road Network
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.lineWidth = 4;
      // North-South Avenues
      [JUNGLE_EXIT_X, -46].forEach((rx) => {
        ctx.beginPath();
        ctx.moveTo(toX(rx), toY(180));
        ctx.lineTo(toX(rx), toY(362));
        ctx.stroke();
      });
      // East-West Streets
      [248, 308].forEach((rz) => {
        ctx.beginPath();
        ctx.moveTo(toX(-140), toY(rz));
        ctx.lineTo(toX(140), toY(rz));
        ctx.stroke();
      });

      // City River
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.72)';
      ctx.lineWidth = (RIVER_HALF_WIDTH * 2 * (half - 6)) / worldRange;
      ctx.beginPath();
      for (let z = 170; z <= 370; z += 10) {
        const rx = riverCenterXAt(z);
        if (z === 170) ctx.moveTo(toX(rx), toY(z));
        else ctx.lineTo(toX(rx), toY(z));
      }
      ctx.stroke();

      // River Bridges
      [248, 308].forEach((bz) => {
        const brx = riverCenterXAt(bz);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(toX(brx - 18), toY(bz));
        ctx.lineTo(toX(brx + 18), toY(bz));
        ctx.stroke();
      });

      // Flats / Apartment Blocks
      ctx.fillStyle = 'rgba(100, 116, 139, 0.85)';
      [
        [56, 200], [92, 204], [58, 286], [92, 286], [58, 334], [92, 334],
        [-72, 210], [-102, 212], [-74, 276], [-104, 276], [-74, 334], [-104, 334],
        [4, 218], [4, 282],
      ].forEach(([fx, fz]) => {
        ctx.fillRect(toX(fx) - 4, toY(fz) - 4, 8, 8);
      });

      // Our Hero's Bungalow (gold/amber home icon)
      const bgx = toX(BUNGALOW_POS.x);
      const bgy = toY(BUNGALOW_POS.z);
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.4;
      ctx.fillRect(bgx - 5.5, bgy - 4.5, 11, 9);
      ctx.strokeRect(bgx - 5.5, bgy - 4.5, 11, 9);

      // Chayakada (Tea Shop - warm orange dot)
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(toX(CHAYAKADA_POS.x), toY(CHAYAKADA_POS.z), 3.4, 0, Math.PI * 2);
      ctx.fill();

      // Thunikada (Clothing Shop - magenta dot)
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(toX(THUNIKADA_POS.x), toY(THUNIKADA_POS.z), 3.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Jungle Exit Dirt Road & Exit Signboard Gate
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.72)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(toX(JUNGLE_EXIT_X), toY(46));
      ctx.lineTo(toX(JUNGLE_EXIT_X), toY(182));
      ctx.stroke();

      // City Exit Gate Arrow marker at South edge
      const gx = toX(EXIT_GATE_POS.x);
      const gy = toY(EXIT_GATE_POS.z);
      ctx.fillStyle = '#10b981';
      ctx.strokeStyle = '#ecfdf5';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx, gy + 4.5);
      ctx.lineTo(gx - 4, gy - 2.5);
      ctx.lineTo(gx + 4, gy - 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Small winding jungle creeks feeding the river
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.58)';
      ctx.lineWidth = 2.2;
      CREEK_DEFS.forEach((c) => {
        ctx.beginPath();
        const startX = c.side === 1 ? 176 : -176;
        const endX = c.side === 1 ? riverCenterXAt(c.baseZ) + RIVER_HALF_WIDTH - 2 : riverCenterXAt(c.baseZ) - RIVER_HALF_WIDTH + 2;
        const step = c.side === 1 ? -8 : 8;
        let started = false;
        for (let x = startX; c.side === 1 ? x >= endX : x <= endX; x += step) {
          const z = creekZAt(c, x);
          if (!started) {
            ctx.moveTo(toX(x), toY(z));
            started = true;
          } else {
            ctx.lineTo(toX(x), toY(z));
          }
        }
        ctx.stroke();
      });

      // Flowing river ribbon
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.72)';
      ctx.lineWidth = (RIVER_HALF_WIDTH * 2 * (half - 6)) / worldRange;
      ctx.beginPath();
      for (let z = WATERFALL_Z; z <= 182; z += 8) {
        const rx = riverCenterXAt(z);
        if (z === WATERFALL_Z) ctx.moveTo(toX(rx), toY(z));
        else ctx.lineTo(toX(rx), toY(z));
      }
      ctx.stroke();

      // Crash site danger blast radius during countdown
      if (hud.crashPhase === 'falling' || hud.crashPhase === 'countdown') {
        const rPx = (CRASH_BLAST_RADIUS * (half - 6)) / worldRange;
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.9)';
        ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(toX(CRASH_SITE.x), toY(CRASH_SITE.z), rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Waterfall marker (north)
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(toX(riverCenterXAt(WATERFALL_Z)) - 8, toY(WATERFALL_Z) - 2, 16, 4);

      // Wooden footbridge
      const bx = riverCenterXAt(BRIDGE_Z);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(toX(bx - RIVER_HALF_WIDTH - 4), toY(BRIDGE_Z));
      ctx.lineTo(toX(bx + RIVER_HALF_WIDTH + 4), toY(BRIDGE_Z));
      ctx.stroke();

      // Campfire safe zone
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(toX(CAMPFIRE_POS.x), toY(CAMPFIRE_POS.z), 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Erumaadam treehouses
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1;
      hud.treehouses.forEach((th) => {
        const tx = toX(th.x);
        const ty = toY(th.z);
        ctx.fillRect(tx - 3, ty - 3, 6, 6);
        ctx.strokeRect(tx - 3, ty - 3, 6, 6);
      });

      // Small thatched grass huts (പുല്ല് വീടുകൾ)
      ctx.fillStyle = '#a16207';
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1;
      hud.grassHuts.forEach((h) => {
        const hx = toX(h.x);
        const hy = toY(h.z);
        ctx.beginPath();
        ctx.arc(hx, hy, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      // Tribal Territory & 20 Armed Warriors Zone
      if (hud.tribalZone) {
        const tzx = toX(hud.tribalZone.x);
        const tzy = toY(hud.tribalZone.z);
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.72)';
        ctx.fillStyle = 'rgba(225, 29, 72, 0.14)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(tzx, tzy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(tzx - 2, tzy - 2, 4, 4);
      }

      // Canoes
      ctx.fillStyle = '#92400e';
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1;
      hud.boats.forEach((b) => {
        ctx.fillRect(toX(b.x) - 2.2, toY(b.z) - 3.5, 4.4, 7);
        ctx.strokeRect(toX(b.x) - 2.2, toY(b.z) - 3.5, 4.4, 7);
      });

      // Nearby wildlife (predators in coral red, peaceful in muted green)
      hud.radarAnimals.forEach((a) => {
        const d = Math.hypot(a.x - hud.playerX, a.z - hud.playerZ);
        if (d > 58) return;
        ctx.fillStyle = a.isPredator ? '#f87171' : '#86efac';
        ctx.beginPath();
        ctx.arc(toX(a.x), toY(a.z), a.isPredator ? 2.5 : 1.9, 0, Math.PI * 2);
        ctx.fill();
      });

      // Trapped friends (bright amber diamonds)
      hud.friends.forEach((f) => {
        if (f.found) return;
        const fx = toX(f.x);
        const fy = toY(f.z);
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(fx, fy - 5);
        ctx.lineTo(fx + 4.5, fy);
        ctx.lineTo(fx, fy + 5);
        ctx.lineTo(fx - 4.5, fy);
        ctx.closePath();
        ctx.fill();
      });

      // Giant Man stalker marker
      if (hud.giantPos) {
        const gx = toX(hud.giantPos.x);
        const gy = toY(hud.giantPos.z);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(gx, gy, 5.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(gx, gy, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Remote teammates (cyan if alive, glowing pale halo if Ghost)
    hud.players.forEach((p) => {
      if (p.id === hud.playerId) return;
      const rx = toX(p.x);
      const ry = toY(p.z);
      if (p.isGhost) {
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(rx, ry, 4.8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(165, 243, 252, 0.72)';
      } else {
        ctx.fillStyle = '#38bdf8';
      }
      ctx.beginPath();
      ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });

    // Local player directional chevron
    const px = toX(hud.playerX);
    const py = toY(hud.playerZ);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-hud.playerRotY + Math.PI);
    ctx.fillStyle = hud.isGhost ? '#67e8f9' : '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.8, 4);
    ctx.lineTo(0, 2);
    ctx.lineTo(-3.8, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // Outer hairline ring
    ctx.strokeStyle = inCityView ? 'rgba(125, 211, 252, 0.42)' : 'rgba(167, 243, 208, 0.36)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(half, half, half - 1, 0, Math.PI * 2);
    ctx.stroke();

    // North / City label
    ctx.fillStyle = inCityView ? '#7dd3fc' : '#a7f3d0';
    ctx.font = 'bold 9px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(inCityView ? 'CITY' : 'N', half, 11);
  }, [hud]);

  return (
    <div className="pointer-events-none select-none flex flex-col items-end">
      <canvas
        ref={canvasRef}
        width={128}
        height={128}
        className="w-28 h-28 sm:w-32 sm:h-32 rounded-full shadow-lg"
      />
    </div>
  );
}
