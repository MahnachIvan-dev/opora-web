"use client";

import { useState } from "react";
import { Moon, Paintbrush, Volleyball, Share2, Check } from "lucide-react";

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
}: {
  pet: { id: number; stage: string; xp: number; paint: number; sleep: number; mood: number; hasHeadphones: boolean } | null;
  canInvite?: boolean;
  onCare: (petId: number, action: "paint" | "sleep" | "play") => Promise<void>;
  onCreateInvite?: () => Promise<string | null>;
}) {
  const [busy, setBusy] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!pet) {
    return (
      <div className="px-4 py-12 text-center text-neutral-400">
        У вас пока нет общей Капли. Пообщайтесь с админом или перейдите по его приглашению.
      </div>
    );
  }

  const stageObj = STAGES.find((s) => s.id === pet.stage) || STAGES[0];
  const minStat = Math.min(pet.paint, pet.sleep, pet.mood);
  const moodStatus = minStat >= 50 ? "Всё хорошо" : minStat >= 25 ? "Нужна забота" : "Скучает";

  async function handleAction(action: "paint" | "sleep" | "play") {
    if (!pet || busy) return;
    setBusy(true);
    try {
      await onCare(pet.id, action);
    } finally {
      setBusy(false);
    }
  }

  async function handleInvite() {
    if (!onCreateInvite) return;
    const link = await onCreateInvite();
    if (link) {
      setInviteLink(link);
      try {
        await navigator.clipboard.writeText(link);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } catch {}
    }
  }

  return (
    <div className="pb-24">
      {/* Белая витрина с персонажем Капли (как на скриншоте) */}
      <div className="bg-white w-full h-80 flex items-center justify-center relative overflow-hidden">
        <svg viewBox="0 0 260 280" className="w-60 h-64 drop-shadow-xl">
          {/* Огонёк над головой */}
          <path d="M135 20 C165 55, 178 90, 145 112 C110 115, 95 80, 135 20 Z" fill="#ff5500" />
          <path d="M136 45 C154 70, 160 92, 142 106 C122 106, 118 85, 136 45 Z" fill="#ff8a1f" />
          <path d="M136 68 C146 82, 148 96, 138 103 C128 103, 127 90, 136 68 Z" fill="#fff2cc" />

          {/* Наушники за 30 дней огонька */}
          {pet.hasHeadphones && (
            <g>
              <path d="M62 175 C62 115, 198 115, 198 175" stroke="#1a1a1a" strokeWidth="10" fill="none" strokeLinecap="round" />
              <rect x="48" y="160" width="22" height="40" rx="8" fill="#1a1a1a" stroke="#ff8a1f" strokeWidth="3" />
              <rect x="190" y="160" width="22" height="40" rx="8" fill="#1a1a1a" stroke="#ff8a1f" strokeWidth="3" />
            </g>
          )}

          {/* Тело Капли/Кляксы */}
          <defs>
            <radialGradient id="dropGrad" cx="38%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#ffad5c" />
              <stop offset="55%" stopColor="#ff7b14" />
              <stop offset="100%" stopColor="#d95800" />
            </radialGradient>
          </defs>
          <ellipse cx="130" cy="252" rx="75" ry="12" fill="rgba(0,0,0,0.12)" />
          <path
            d="M130 95 C148 135, 195 165, 195 200 C195 232, 168 248, 130 248 C92 248, 65 232, 65 200 C65 165, 112 135, 130 95 Z"
            fill="url(#dropGrad)"
          />
          {/* Ручки и ножки */}
          <ellipse cx="66" cy="202" rx="16" ry="13" fill="#eb6d0e" />
          <ellipse cx="194" cy="202" rx="16" ry="13" fill="#eb6d0e" />
          <ellipse cx="104" cy="244" rx="18" ry="12" fill="#d95800" />
          <ellipse cx="156" cy="244" rx="18" ry="12" fill="#d95800" />
          {/* Блик */}
          <ellipse cx="103" cy="170" rx="12" ry="22" transform="rotate(-18 103 170)" fill="rgba(255,255,255,0.28)" />
          {/* Глазки и улыбка */}
          <ellipse cx="107" cy="186" rx="8.5" ry="13" fill="#111" />
          <ellipse cx="153" cy="186" rx="8.5" ry="13" fill="#111" />
          <circle cx="104" cy="181" r="3" fill="#fff" />
          <circle cx="150" cy="181" r="3" fill="#fff" />
          <path d="M113 206 Q130 222 147 206" stroke="#111" strokeWidth="6" fill="none" strokeLinecap="round" />
        </svg>
      </div>

      <div className="px-4 pt-5 space-y-5">
        <div className="flex items-baseline justify-between">
          <h2 className="text-2xl font-extrabold">{stageObj.label}</h2>
          <span className="text-sm text-neutral-400">{moodStatus}</span>
        </div>

        {/* Прогресс стадий */}
        <div>
          <div className="h-1.5 w-full bg-[#242424] rounded-full overflow-hidden">
            <div className="h-full bg-[#ff8a1f] rounded-full transition-all" style={{ width: `${stageObj.pct}%` }} />
          </div>
          <div className="grid grid-cols-4 mt-2 text-xs">
            {STAGES.map((s) => (
              <span
                key={s.id}
                className={s.id === pet.stage || STAGES.findIndex((x) => x.id === s.id) < STAGES.findIndex((x) => x.id === pet.stage) ? "text-white font-semibold" : "text-neutral-500"}
              >
                {s.label}
              </span>
            ))}
          </div>
        </div>

        {/* 3 показателя */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Краска", val: pet.paint },
            { label: "Сон", val: pet.sleep },
            { label: "Настроение", val: pet.mood },
          ].map((stat) => (
            <div key={stat.label} className="space-y-1.5">
              <div className="text-xs font-medium text-neutral-300">{stat.label}</div>
              <div className="h-1.5 bg-[#242424] rounded-full overflow-hidden">
                <div className="h-full bg-white rounded-full transition-all" style={{ width: `${stat.val}%` }} />
              </div>
            </div>
          ))}
        </div>

        {/* 3 кнопки ухода */}
        <div className="grid grid-cols-3 gap-2.5">
          <button
            disabled={busy}
            onClick={() => handleAction("paint")}
            className="bg-[#161616] active:scale-95 transition rounded-[8px] py-4 flex flex-col items-center gap-2 border border-[#242424]"
          >
            <Paintbrush className="w-5 h-5 text-[#ff8a1f]" />
            <span className="text-sm font-semibold">Краска</span>
          </button>
          <button
            disabled={busy}
            onClick={() => handleAction("sleep")}
            className="bg-[#161616] active:scale-95 transition rounded-[8px] py-4 flex flex-col items-center gap-2 border border-[#242424]"
          >
            <Moon className="w-5 h-5 text-[#ff8a1f]" />
            <span className="text-sm font-semibold">Спать</span>
          </button>
          <button
            disabled={busy}
            onClick={() => handleAction("play")}
            className="bg-[#161616] active:scale-95 transition rounded-[8px] py-4 flex flex-col items-center gap-2 border border-[#242424]"
          >
            <Volleyball className="w-5 h-5 text-[#ff8a1f]" />
            <span className="text-sm font-semibold">Играть</span>
          </button>
        </div>

        {/* Приглашение клиента на 2 часа (для админа и владельца) */}
        {canInvite && (
          <div className="pt-2 space-y-2">
            <button
              onClick={handleInvite}
              className="w-full bg-[#ff8a1f] text-black font-bold py-3 rounded-[8px] flex items-center justify-center gap-2 active:scale-[0.99] transition"
            >
              {copied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
              {copied ? "Ссылка скопирована (действует 2 ч)" : "Пригласить клиента к Капле на 2 часа"}
            </button>
            {inviteLink && (
              <div className="text-xs text-neutral-400 break-all bg-[#141414] p-2.5 rounded-[6px] border border-[#242424]">
                {inviteLink}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
