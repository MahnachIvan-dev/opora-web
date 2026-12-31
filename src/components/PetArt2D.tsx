"use client";

import { useId } from "react";

export const PET_COLOR_PRESETS = [
  { name: "Огонь", hex: "#ff8a1f" },
  { name: "Ягода", hex: "#ff4d8d" },
  { name: "Лаванда", hex: "#9d6bff" },
  { name: "Небо", hex: "#38bdf8" },
  { name: "Мята", hex: "#22c55e" },
  { name: "Солнце", hex: "#facc15" },
  { name: "Коралл", hex: "#ff5544" },
  { name: "Жемчуг", hex: "#d4d4d8" },
] as const;

function hexToRgb(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : "ff8a1f";
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
  );
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): string {
  return rgbToHex(
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  );
}

export function buildPetPalette(hex: string) {
  const base = hexToRgb(hex);
  const white: [number, number, number] = [255, 255, 255];
  const warmWhite: [number, number, number] = [255, 247, 224];
  const darkTint: [number, number, number] = [
    Math.max(12, base[0] * 0.42),
    Math.max(8, base[1] * 0.28),
    Math.max(10, base[2] * 0.34),
  ];

  return {
    hex: rgbToHex(base[0], base[1], base[2]),
    coreLight: mixRgb(base, warmWhite, 0.62),
    mid: rgbToHex(base[0], base[1], base[2]),
    deep: mixRgb(base, darkTint, 0.56),
    edge: mixRgb(base, darkTint, 0.72),
    highlight: mixRgb(base, white, 0.85),
    cheek: mixRgb(base, [255, 90, 90], 0.35),
    flameOuter: mixRgb(base, [255, 110, 20], 0.22),
    flameMid: mixRgb(base, warmWhite, 0.48),
    flameCore: "#fff9e6",
    glowRgba: `rgba(${base[0]}, ${base[1]}, ${base[2]}, 0.32)`,
    glowSoftRgba: `rgba(${base[0]}, ${base[1]}, ${base[2]}, 0.14)`,
  };
}

export interface PetArt2DProps {
  color: string;
  level: number;
  hasHeadphones: boolean;
  sadLevel: number; // 0 | 0.6 | 1
  animMode: "idle" | "eat" | "hop" | "nap" | "clean";
  animTrigger: number;
}

export function PetArt2D({
  color,
  level,
  hasHeadphones,
  sadLevel,
  animMode,
  animTrigger,
}: PetArt2DProps) {
  const uid = useId().replace(/:/g, "");
  const pal = buildPetPalette(color);
  const isSad = sadLevel >= 0.5;
  const isSleeping = animMode === "nap";
  const isHappyBoost = animMode === "hop" || animMode === "eat" || animMode === "clean";

  // С ростом уровня огонёк становится чуть крупнее и ярче
  const flameScale = Math.min(1.18, 0.92 + Math.max(0, level - 1) * 0.06);

  const bodyAnimClass =
    animMode === "hop"
      ? "oporysh-jump"
      : animMode === "eat"
      ? "pet-chew"
      : animMode === "clean"
      ? "oporysh-clean"
      : animMode === "nap"
      ? "oporysh-nap"
      : "oporysh-idle";

  return (
    <div className="relative w-full h-full flex items-center justify-center select-none pointer-events-none">
      {/* Падающий пончик при кормлении */}
      {animMode === "eat" && (
        <span
          key={`treat-${animTrigger}`}
          className="oporysh-treat absolute top-8 z-20 text-[28px]"
          aria-hidden="true"
        >
          🍩
        </span>
      )}

      {/* Мыльные пузырьки при мытье */}
      {animMode === "clean" && (
        <div key={`clean-${animTrigger}`} className="absolute inset-0 z-20 flex items-center justify-center">
          <span className="oporysh-bubble absolute left-[30%] top-[48%] text-[20px]">🫧</span>
          <span className="oporysh-bubble absolute right-[28%] top-[42%] text-[24px]" style={{ animationDelay: "140ms" }}>
            🫧
          </span>
          <span className="oporysh-bubble absolute left-[46%] top-[32%] text-[16px]" style={{ animationDelay: "260ms" }}>
            ✨
          </span>
        </div>
      )}

      {/* Искорки радости при игре */}
      {animMode === "hop" && (
        <div key={`hop-${animTrigger}`} className="absolute inset-0 z-20 flex items-center justify-center">
          <span className="oporysh-bubble absolute left-[28%] top-[36%] text-[18px]">✨</span>
          <span className="oporysh-bubble absolute right-[27%] top-[32%] text-[20px]" style={{ animationDelay: "120ms" }}>
            ⭐
          </span>
          <span className="oporysh-bubble absolute left-[52%] top-[24%] text-[16px]" style={{ animationDelay: "220ms" }}>
            ✦
          </span>
        </div>
      )}

      {/* Спящие Zzz */}
      {isSleeping && (
        <div className="absolute right-[24%] top-[24%] z-20 font-black text-[18px] text-[#a78bfa]">
          <span className="oporysh-zzz inline-block">z</span>
          <span className="oporysh-zzz inline-block text-[22px] ml-0.5" style={{ animationDelay: "0.7s" }}>
            Z
          </span>
        </div>
      )}

      <svg
        viewBox="0 0 260 270"
        className="w-60 h-60 overflow-visible"
        role="img"
        aria-label="Персонаж Опорыш"
      >
        <defs>
          {/* Мягкое тёплое свечение за персонажем */}
          <radialGradient id={`aura-${uid}`} cx="50%" cy="54%" r="48%">
            <stop offset="0%" stopColor={pal.hex} stopOpacity={isSleeping ? "0.14" : "0.34"} />
            <stop offset="60%" stopColor={pal.hex} stopOpacity={isSleeping ? "0.04" : "0.12"} />
            <stop offset="100%" stopColor={pal.hex} stopOpacity="0" />
          </radialGradient>

          {/* Основной глянцевый градиент тела Опорыша */}
          <radialGradient id={`body-${uid}`} cx="44%" cy="32%" r="68%" fx="44%" fy="26%">
            <stop offset="0%" stopColor={pal.coreLight} />
            <stop offset="32%" stopColor={pal.mid} />
            <stop offset="76%" stopColor={pal.deep} />
            <stop offset="100%" stopColor={pal.edge} />
          </radialGradient>

          {/* Внутренний светлый блик сверху (эффект желе / глянцевой капли) */}
          <linearGradient id={`topshine-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.68" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          {/* Боковой серповидный стеклянный блик */}
          <linearGradient id={`sidegloss-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.72" />
            <stop offset="65%" stopColor="#ffffff" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          {/* Свечение огонька */}
          <radialGradient id={`flameglow-${uid}`} cx="50%" cy="62%" r="55%">
            <stop offset="0%" stopColor={pal.flameCore} stopOpacity="0.85" />
            <stop offset="45%" stopColor={pal.flameOuter} stopOpacity="0.45" />
            <stop offset="100%" stopColor={pal.flameOuter} stopOpacity="0" />
          </radialGradient>

          {/* Градиент самого пламени */}
          <linearGradient id={`flamegrad-${uid}`} x1="50%" y1="100%" x2="50%" y2="0%">
            <stop offset="0%" stopColor={pal.flameOuter} />
            <stop offset="55%" stopColor={pal.flameMid} />
            <stop offset="100%" stopColor={pal.flameCore} />
          </linearGradient>

          {/* Мягкая тень под лапками */}
          <radialGradient id={`shadow-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#000000" stopOpacity="0.62" />
            <stop offset="65%" stopColor="#000000" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Мягкий фоновый ореол */}
        <circle cx="130" cy="142" r="118" fill={`url(#aura-${uid})`} />

        {/* Тень на полу */}
        <ellipse
          cx="130"
          cy="242"
          rx={animMode === "hop" ? 42 : 62}
          ry="11"
          fill={`url(#shadow-${uid})`}
          className="transition-all duration-300"
        />

        {/* Основная анимируемая группа Опорыша */}
        <g key={`${animMode}-${animTrigger}`} className={bodyAnimClass}>
          {/* Огонёк на макушке */}
          <g transform={`translate(130 68) scale(${flameScale}) translate(-130 -68)`}>
            <circle cx="130" cy="48" r="34" fill={`url(#flameglow-${uid})`} />
            <g className={isSleeping ? "opacity-65" : "oporysh-flame"}>
              {/* Внешний язык пламени */}
              <path
                d="M130 14 C139 27, 151 39, 149 54 C147 65, 139 71, 130 71 C121 71, 113 65, 111 54 C109 41, 120 30, 122 22 C124 27, 127 22, 130 14 Z"
                fill={`url(#flamegrad-${uid})`}
              />
              {/* Средний яркий язык */}
              <path
                d="M130 29 C136 39, 143 47, 141 57 C140 64, 135 68, 130 68 C125 68, 120 64, 119 57 C118 48, 124 40, 130 29 Z"
                fill={pal.flameMid}
              />
              {/* Белое горячее ядро */}
              <path
                d="M130 43 C134 50, 136 56, 135 62 C134 66, 132 68, 130 68 C128 68, 126 66, 125 62 C124 56, 126 50, 130 43 Z"
                fill={pal.flameCore}
              />
            </g>
          </g>

          {/* Наушники за 30 дней огонька */}
          {hasHeadphones && (
            <g>
              <path
                d="M54 148 C54 78, 206 78, 206 148"
                stroke="#18181b"
                strokeWidth="12"
                fill="none"
                strokeLinecap="round"
              />
              <path
                d="M54 148 C54 84, 206 84, 206 148"
                stroke="#3f3f46"
                strokeWidth="3"
                fill="none"
                strokeLinecap="round"
              />
              <rect x="42" y="130" width="22" height="44" rx="10" fill="#18181b" stroke={pal.hex} strokeWidth="3.5" />
              <rect x="196" y="130" width="22" height="44" rx="10" fill="#18181b" stroke={pal.hex} strokeWidth="3.5" />
            </g>
          )}

          {/* Кругленький пухлый силуэт Опорыша с двумя ножками и боковыми капельками-подтёками (1-в-1 со скриншотом!) */}
          <path
            d="M130 72 C172 72, 204 103, 204 147 C204 166, 198 182, 192 194 C194 203, 193 213, 188 214 C182 215, 180 207, 179 201 C174 206, 169 210, 164 213 C165 224, 162 234, 152 235 C143 236, 139 227, 138 220 C133 221, 127 221, 122 220 C121 227, 117 236, 108 235 C98 234, 95 224, 96 213 C91 210, 86 206, 81 201 C80 207, 78 215, 72 214 C67 213, 66 203, 68 194 C62 182, 56 166, 56 147 C56 103, 88 72, 130 72 Z"
            fill={`url(#body-${uid})`}
          />

          {/* Мягкий внутренний контур-отсвет по краю */}
          <path
            d="M130 75 C170 75, 200 105, 200 147 C200 183, 172 216, 130 216 C88 216, 60 183, 60 147 C60 105, 90 75, 130 75 Z"
            fill="none"
            stroke={pal.highlight}
            strokeOpacity="0.24"
            strokeWidth="2.5"
          />

          {/* Верхний мягкий глянцевый блик под огоньком */}
          <ellipse cx="130" cy="92" rx="34" ry="15" fill={`url(#topshine-${uid})`} />

          {/* Левый стеклянный серповидный блик */}
          <path
            d="M72 132 C74 105, 92 88, 112 84 C98 94, 86 112, 83 136 C82 142, 71 140, 72 132 Z"
            fill={`url(#sidegloss-${uid})`}
          />

          {/* Маленькие глянцевые блики на боках и ножках */}
          <circle cx="187" cy="118" r="5" fill="#ffffff" opacity="0.28" />
          <ellipse cx="106" cy="226" rx="5.5" ry="3" fill="#ffffff" opacity="0.24" />
          <ellipse cx="154" cy="226" rx="5.5" ry="3" fill="#ffffff" opacity="0.24" />

          {/* Нежный румянец на щёчках */}
          <ellipse cx="83" cy="162" rx="11" ry="6.5" fill={pal.cheek} opacity="0.35" />
          <ellipse cx="177" cy="162" rx="11" ry="6.5" fill={pal.cheek} opacity="0.35" />

          {/* Глазки */}
          {isSleeping ? (
            <g stroke="#1c110a" strokeWidth="5.5" strokeLinecap="round" fill="none">
              <path d="M88 148 Q98 158 108 148" />
              <path d="M152 148 Q162 158 172 148" />
            </g>
          ) : (
            <g className="pet-eye-blink">
              {/* Левый глазик */}
              <ellipse cx="97" cy="147" rx="10.5" ry={isSad ? 11.5 : 14} fill="#1d1109" />
              <ellipse cx="93.5" cy="141" rx="3.8" ry="4.8" fill="#ffffff" />
              <circle cx="101" cy="153" r="1.9" fill="#ffffff" opacity="0.45" />

              {/* Правый глазик */}
              <ellipse cx="163" cy="147" rx="10.5" ry={isSad ? 11.5 : 14} fill="#1d1109" />
              <ellipse cx="159.5" cy="141" rx="3.8" ry="4.8" fill="#ffffff" />
              <circle cx="167" cy="153" r="1.9" fill="#ffffff" opacity="0.45" />
            </g>
          )}

          {/* Ротик: весёлый / открытый радостный / грустный / сонный */}
          {isSleeping ? (
            <circle cx="130" cy="162" r="4.5" fill="#1d1109" opacity="0.75" />
          ) : isSad ? (
            <path
              d="M119 166 Q130 156 141 166"
              stroke="#1d1109"
              strokeWidth="4.8"
              strokeLinecap="round"
              fill="none"
            />
          ) : isHappyBoost ? (
            <path
              d="M117 154 Q130 173 143 154 Z"
              fill="#1d1109"
              stroke="#1d1109"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          ) : (
            <path
              d="M119 156 Q130 168 141 156"
              stroke="#1d1109"
              strokeWidth="4.8"
              strokeLinecap="round"
              fill="none"
            />
          )}
        </g>
      </svg>
    </div>
  );
}
