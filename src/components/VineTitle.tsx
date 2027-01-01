interface LeafSpec {
  x: number;
  y: number;
  rot: number;
  scale?: number;
  tint?: string;
}

const VINE_LEAVES: LeafSpec[] = [
  { x: 42, y: 66, rot: -38, scale: 1.05, tint: '#4ade80' },
  { x: 98, y: 36, rot: 22, scale: 0.9, tint: '#22c55e' },
  { x: 156, y: 68, rot: -25, scale: 1.0, tint: '#86efac' },
  { x: 194, y: 24, rot: 35, scale: 0.85, tint: '#4ade80' },
  { x: 244, y: 64, rot: -40, scale: 0.95, tint: '#22c55e' },
  { x: 300, y: 28, rot: 20, scale: 1.0, tint: '#4ade80' },
  { x: 355, y: 74, rot: -30, scale: 0.9, tint: '#86efac' },
  { x: 416, y: 34, rot: 30, scale: 1.0, tint: '#22c55e' },
  { x: 482, y: 66, rot: -20, scale: 0.95, tint: '#4ade80' },
  { x: 540, y: 32, rot: 26, scale: 1.0, tint: '#86efac' },
  { x: 598, y: 72, rot: -36, scale: 0.95, tint: '#4ade80' },
  { x: 645, y: 40, rot: 28, scale: 0.9, tint: '#22c55e' },
  // Second row ("game")
  { x: 198, y: 128, rot: -34, scale: 0.95, tint: '#4ade80' },
  { x: 264, y: 168, rot: 24, scale: 1.0, tint: '#86efac' },
  { x: 330, y: 126, rot: -22, scale: 0.9, tint: '#22c55e' },
  { x: 405, y: 164, rot: 30, scale: 1.05, tint: '#4ade80' },
  { x: 482, y: 128, rot: -28, scale: 0.95, tint: '#86efac' },
  { x: 536, y: 154, rot: 32, scale: 0.9, tint: '#22c55e' },
];

export function VineTitle() {
  return (
    <div className="w-full max-w-2xl mx-auto px-2 pt-1 select-none pointer-events-none">
      <svg
        viewBox="0 0 700 198"
        className="w-full h-auto drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)]"
        role="img"
        aria-label="adithyans game"
      >
        <defs>
          <linearGradient id="vineBark" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#14532d" />
            <stop offset="50%" stopColor="#16a34a" />
            <stop offset="100%" stopColor="#4ade80" />
          </linearGradient>
          <linearGradient id="vineHighlight" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#bef264" />
            <stop offset="100%" stopColor="#15803d" />
          </linearGradient>
          <filter id="vineShadow" x="-10%" y="-10%" width="120%" height="125%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.5" floodColor="#02120a" floodOpacity="0.9" />
          </filter>
        </defs>

        {/* Hanging Top Creeper Vine Runners & Spiral Tendrils */}
        <g fill="none" strokeLinecap="round" strokeLinejoin="round" opacity="0.9">
          <path
            d="M 18 14 C 120 4, 240 22, 352 12 C 470 4, 580 20, 682 10"
            stroke="#14532d"
            strokeWidth="5"
          />
          <path
            d="M 18 14 C 120 4, 240 22, 352 12 C 470 4, 580 20, 682 10"
            stroke="#4ade80"
            strokeWidth="1.8"
            strokeDasharray="10 14"
          />
          {/* Spiral Tendrils */}
          <path d="M 88 12 C 82 26, 98 30, 92 18" stroke="#86efac" strokeWidth="1.8" />
          <path d="M 272 15 C 266 31, 286 33, 279 20" stroke="#4ade80" strokeWidth="1.8" />
          <path d="M 468 11 C 462 28, 482 30, 475 18" stroke="#86efac" strokeWidth="1.8" />
          <path d="M 624 14 C 618 30, 636 32, 629 20" stroke="#4ade80" strokeWidth="1.8" />
          <path d="M 176 168 C 165 184, 185 188, 178 175" stroke="#4ade80" strokeWidth="2" />
          <path d="M 526 166 C 538 182, 518 188, 524 174" stroke="#86efac" strokeWidth="2" />
        </g>

        {/* Row 1: "adithyans" sculpted from intertwined jungle vines */}
        <g
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#vineShadow)"
        >
          {/* Base thick dark stem + bright vine highlight */}
          {[
            { stroke: '#052e16', width: 10.5 },
            { stroke: 'url(#vineBark)', width: 7 },
            { stroke: 'url(#vineHighlight)', width: 2.3 },
          ].map((layer, idx) => (
            <g key={idx} stroke={layer.stroke} strokeWidth={layer.width}>
              {/* a */}
              <path d="M 76 52 C 56 36, 36 52, 42 74 C 48 92, 74 88, 78 68 L 78 44 L 82 88" />
              {/* d */}
              <path d="M 134 52 C 114 38, 96 54, 102 74 C 108 92, 132 88, 136 68 M 136 22 C 134 48, 136 72, 140 88" />
              {/* i */}
              <path d="M 164 46 C 162 62, 165 76, 168 88" />
              {/* t */}
              <path d="M 196 24 C 194 52, 196 74, 206 86 C 212 90, 218 86, 220 82 M 182 46 C 196 44, 210 44, 220 46" />
              {/* h */}
              <path d="M 240 22 C 238 50, 240 72, 242 88 M 242 58 C 254 42, 274 44, 276 62 L 278 88" />
              {/* y */}
              <path d="M 300 46 C 304 68, 316 84, 326 84 M 336 46 C 330 72, 322 98, 306 106 C 296 110, 290 104, 292 98" />
              {/* a */}
              <path d="M 392 52 C 372 36, 354 52, 360 74 C 366 92, 390 88, 394 68 L 394 46 L 398 88" />
              {/* n */}
              <path d="M 422 46 L 424 88 M 424 58 C 436 42, 458 44, 460 62 L 462 88" />
              {/* s */}
              <path d="M 522 50 C 504 40, 486 48, 492 60 C 498 70, 526 68, 524 80 C 522 92, 494 90, 486 80" />

              {/* Row 2: "game" */}
              {/* g */}
              <path d="M 248 134 C 228 118, 206 134, 212 154 C 218 172, 244 168, 248 148 L 248 128 L 246 176 C 244 192, 220 194, 212 182" />
              {/* a */}
              <path d="M 314 134 C 294 118, 274 134, 280 154 C 286 172, 312 168, 316 148 L 316 128 L 320 168" />
              {/* m */}
              <path d="M 346 128 L 348 168 M 348 140 C 358 124, 376 126, 378 144 L 380 168 M 378 140 C 390 124, 410 126, 412 144 L 414 168" />
              {/* e */}
              <path d="M 442 150 L 484 146 C 482 126, 452 122, 442 140 C 434 158, 452 174, 482 166" />
            </g>
          ))}

          {/* Dot on vine 'i' shaped as glowing berry/bud */}
          <circle cx="164" cy="30" r="6" fill="#22c55e" stroke="#052e16" strokeWidth="2.5" />
          <circle cx="163" cy="28" r="2.2" fill="#bef264" />

          {/* Connecting horizontal vine runner binding "adithyans" & "game" */}
          <path
            d="M 552 68 C 594 64, 628 76, 658 58"
            stroke="#16a34a"
            strokeWidth="4.5"
          />
          <path
            d="M 122 152 C 154 144, 178 158, 200 148"
            stroke="#15803d"
            strokeWidth="3.5"
          />
          <path
            d="M 494 152 C 528 146, 558 160, 588 142"
            stroke="#16a34a"
            strokeWidth="3.5"
          />
        </g>

        {/* Sprouting Tropical Vine Leaves along the letters */}
        {VINE_LEAVES.map((lf, idx) => (
          <g
            key={idx}
            transform={`translate(${lf.x}, ${lf.y}) rotate(${lf.rot}) scale(${lf.scale ?? 1})`}
          >
            <path
              d="M 0 0 C 8 -10, 20 -8, 24 0 C 18 8, 8 10, 0 0 Z"
              fill={lf.tint ?? '#4ade80'}
              stroke="#052e16"
              strokeWidth="1.6"
            />
            <path d="M 2 0 L 18 0" stroke="#14532d" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        ))}
      </svg>
    </div>
  );
}
