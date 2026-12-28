"use client";

import { useState } from "react";
import { Moon, Paintbrush, Volleyball, Share2, Check } from "lucide-react";
import { playBlip } from "@/lib/sound";

const STAGES = [
  { id: "drop", label: "Капля", pct: 25 },
  { id: "blot", label: "Клякса", pct: 50 },
  { id: "stroke", label: "Мазок", pct: 75 },
  { id: "smile", label: "Смайл", pct: 100 },
];

export function PetView({
  pet,
  canInvite,
  onCare,
  onCreateInvite,
  onNotify,
}: {
  pet: { id: number; stage: string; xp: number; paint: number; sleep: number; mood: number; hasHeadphones: boolean } | null;
  canInvite?: boolean;
  onCare: (petId: number, action: "paint" | "sleep" | "play") => Promise<void>;
  onCreateInvite?: () => Promise<string | null>;
  onNotify?: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [animMode, setAnimMode] = useState<"idle" | "eat" | "hop" | "nap">("idle");
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!pet) {
    return (
      <div className="px-4 py-12 text-center text-[#a6a6a6] m-in">
        У вас пока нет общей Капли. Пообщайтесь с админом или перейдите по его приглашению.
      </div>
    );
  }

  const stageObj = STAGES.find((s) => s.id === pet.stage) || STAGES[0];
  const minStat = Math.min(pet.paint, pet.sleep, pet.mood);
  const isSad = minStat < 25;
  const moodStatus = animMode === "nap" ? "Спит" : minStat >= 50 ? "Всё хорошо" : minStat >= 25 ? "Нужна забота" : "Скучает";

  async function handleAction(action: "paint" | "sleep" | "play") {
    if (!pet || busy) return;
    playBlip("pet");
    (window as any).Telegram?.WebApp?.HapticFeedback?.impactOccurred?.("medium");
    setBusy(true);

    if (action === "paint") {
      setAnimMode("eat");
      setTimeout(() => setAnimMode("idle"), 1150);
    } else if (action === "play") {
      setAnimMode("hop");
      setTimeout(() => setAnimMode("idle"), 650);
    } else if (action === "sleep") {
      setAnimMode("nap");
      setTimeout(() => setAnimMode("idle"), 2400);
    }

    try {
      await onCare(pet.id, action);
      onNotify?.(
        action === "paint" ? "Покормили Каплю краской" : action === "sleep" ? "Капля отдыхает" : "Поиграли с Каплей"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleInvite() {
    if (!onCreateInvite) return;
    playBlip("success");
    const link = await onCreateInvite();
    if (link) {
      setInviteLink(link);
      try {
        await navigator.clipboard.writeText(link);
        setCopied(true);
        onNotify?.("Ссылка-приглашение скопирована на 2 часа");
        setTimeout(() => setCopied(false), 2500);
      } catch {}
    }
  }

  return (
    <div className="pb-24 m-in">
      {/* Белый кадр с Каплей; при «Уложить» комната темнеет (раздел 09) */}
      <div
        className={`surface-white w-full h-80 flex items-center justify-center relative overflow-hidden transition-colors duration-500 ${
          animMode === "nap" ? "bg-[#232323]" : "bg-white"
        }`}
      >
        {/* Падающая капля краски при кормлении */}
        {animMode === "eat" && (
          <svg viewBox="0 0 40 50" className="w-8 h-10 absolute top-8 z-20 pet-food-drop">
            <path d="M20 4 C28 18, 34 26, 34 34 C34 42, 28 46, 20 46 C12 46, 6 42, 6 34 C6 26, 12 18, 20 4 Z" fill="#ff8a1f" />
          </svg>
        )}

        <svg viewBox="0 0 260 280" className="w-60 h-64">
          {/* Тень под Каплей */}
          <ellipse
            cx="130"
            cy="254"
            rx={animMode === "hop" ? 50 : 72}
            ry="10"
            fill={animMode === "nap" ? "rgba(0,0,0,0.45)" : "rgba(0,0,0,0.12)"}
            className="transition-all duration-300"
          />

          <g
            className={
              animMode === "hop" ? "pet-hop-spin" : animMode === "eat" ? "pet-chew" : ""
            }
            style={{
              transform: animMode === "nap" ? "rotate(-8deg) translateY(6px)" : undefined,
              transformOrigin: "130px 245px",
              transition: "transform 0.35s cubic-bezier(0.22,1,0.36,1)",
            }}
          >
            {/* 3-слойный огонёк-линогравюра над головой (1.1s / 0.8s / 0.6s) */}
            <g>
              <path
                d="M135 18 C166 54, 178 90, 145 112 C110 115, 95 80, 135 18 Z"
                fill="#d95800"
                className="flame-layer-1"
              />
              <path
                d="M136 44 C155 70, 160 92, 142 106 C122 106, 118 85, 136 44 Z"
                fill="#ff8a1f"
                className="flame-layer-2"
              />
              <path
                d="M136 68 C146 82, 148 96, 138 103 C128 103, 127 90, 136 68 Z"
                fill="#fff2cc"
                className="flame-layer-3"
              />
            </g>

            {/* Наушники за 30 дней огонька */}
            {pet.hasHeadphones && (
              <g>
                <path d="M62 175 C62 115, 198 115, 198 175" stroke="#161616" strokeWidth="10" fill="none" strokeLinecap="round" />
                <rect x="48" y="160" width="22" height="40" rx="8" fill="#161616" stroke="#ff8a1f" strokeWidth="3" />
                <rect x="190" y="160" width="22" height="40" rx="8" fill="#161616" stroke="#ff8a1f" strokeWidth="3" />
              </g>
            )}

            {/* Плоское тело Капли (без декоративных градиентов) */}
            <path
              d="M130 95 C148 135, 195 165, 195 200 C195 232, 168 248, 130 248 C92 248, 65 232, 65 200 C65 165, 112 135, 130 95 Z"
              fill="#ff8a1f"
            />
            <ellipse cx="66" cy="202" rx="15" ry="12" fill="#e0720f" />
            <ellipse cx="194" cy="202" rx="15" ry="12" fill="#e0720f" />
            <ellipse cx="104" cy="244" rx="17" ry="11" fill="#e0720f" />
            <ellipse cx="156" cy="244" rx="17" ry="11" fill="#e0720f" />
            {/* Чёткий блик */}
            <ellipse cx="102" cy="170" rx="10" ry="20" transform="rotate(-18 102 170)" fill="#ffffff" opacity="0.28" />

            {/* Глаза: моргание раз в 4.4s или закрытые веки во сне (scaleY 0.09) */}
            <g className={animMode === "nap" ? "pet-eye-closed" : "pet-eye-blink"}>
              <ellipse cx="107" cy="186" rx="8.5" ry="13" fill="#000000" />
              <ellipse cx="153" cy="186" rx="8.5" ry="13" fill="#000000" />
              <circle cx="104" cy="181" r="3" fill="#ffffff" />
              <circle cx="150" cy="181" r="3" fill="#ffffff" />
            </g>

            {/* Рот: весёлый или грустный морф (раздел 03) */}
            {isSad ? (
              <path d="M114 216 Q130 202 146 216" stroke="#000000" strokeWidth="6" fill="none" strokeLinecap="round" />
            ) : (
              <path d="M113 206 Q130 222 147 206" stroke="#000000" strokeWidth="6" fill="none" strokeLinecap="round" />
            )}
          </g>
        </svg>
      </div>

      <div className="px-4 pt-5 space-y-5">
        <div className="flex items-baseline justify-between">
          <h2 className="opora-h1 text-[26px]">{stageObj.label}</h2>
          <span className="text-[14px] text-[#a6a6a6] font-mono tabular-nums">
            {moodStatus} · {pet.xp} XP
          </span>
        </div>

        <div>
          <div className="h-1.5 w-full bg-[#303030] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#ff8a1f] rounded-full transition-[width] duration-[600ms]"
              style={{ width: `${stageObj.pct}%` }}
            />
          </div>
          <div className="grid grid-cols-4 mt-2 text-[13px]">
            {STAGES.map((s) => (
              <span
                key={s.id}
                className={
                  STAGES.findIndex((x) => x.id === s.id) <= STAGES.findIndex((x) => x.id === pet.stage)
                    ? "text-white font-bold"
                    : "text-[#a6a6a6]"
                }
              >
                {s.label}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Краска", val: pet.paint },
            { label: "Сон", val: pet.sleep },
            { label: "Настроение", val: pet.mood },
          ].map((stat) => (
            <div key={stat.label} className="space-y-1.5">
              <div className="flex justify-between text-[13px] font-medium text-white">
                <span>{stat.label}</span>
                <span className="text-[#a6a6a6] font-mono tabular-nums">{stat.val}%</span>
              </div>
              <div className="h-1.5 bg-[#303030] rounded-full overflow-hidden">
                <div
                  className="h-full bg-white rounded-full transition-[width] duration-[600ms]"
                  style={{ width: `${stat.val}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <button
            disabled={busy}
            onClick={() => handleAction("paint")}
            className="opora-btn bg-[#161616] border border-[#303030] min-h-[76px] rounded-[8px] flex flex-col items-center justify-center gap-2"
          >
            <Paintbrush className="w-5 h-5 text-[#ff8a1f]" />
            <span className="text-[14px] font-bold">Краска</span>
          </button>
          <button
            disabled={busy}
            onClick={() => handleAction("sleep")}
            className="opora-btn bg-[#161616] border border-[#303030] min-h-[76px] rounded-[8px] flex flex-col items-center justify-center gap-2"
          >
            <Moon className="w-5 h-5 text-[#ff8a1f]" />
            <span className="text-[14px] font-bold">Спать</span>
          </button>
          <button
            disabled={busy}
            onClick={() => handleAction("play")}
            className="opora-btn bg-[#161616] border border-[#303030] min-h-[76px] rounded-[8px] flex flex-col items-center justify-center gap-2"
          >
            <Volleyball className="w-5 h-5 text-[#ff8a1f]" />
            <span className="text-[14px] font-bold">Играть</span>
          </button>
        </div>

        {canInvite && (
          <div className="pt-1 space-y-2">
            <button
              onClick={handleInvite}
              className="opora-btn surface-orange w-full bg-[#ff8a1f] text-black font-extrabold min-h-[52px] rounded-[8px] flex items-center justify-center gap-2"
            >
              {copied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
              {copied ? "Ссылка скопирована (2 ч)" : "Пригласить клиента на 2 часа"}
            </button>
            {inviteLink && (
              <div className="text-[13px] font-mono text-[#a6a6a6] break-all bg-[#161616] p-3 rounded-[8px] border border-[#303030]">
                {inviteLink}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
