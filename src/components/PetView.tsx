"use client";

import { useState } from "react";
import { Moon, Paintbrush, Volleyball, Share2, Check } from "lucide-react";
import { PetCanvas3D } from "./PetCanvas3D";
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
  const [animTrigger, setAnimTrigger] = useState(0);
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
  const sadLevel = minStat < 30 ? 1 : minStat < 55 ? 0.6 : 0;
  const moodStatus =
    animMode === "nap" ? "Спит" : minStat >= 55 ? "Всё хорошо" : minStat >= 30 ? "Нужна забота" : "Скучает";
  const progressPct = Math.min(100, Math.max(8, Number(pet.xp || 0)));

  async function handleAction(action: "paint" | "sleep" | "play") {
    if (!pet || busy) return;
    playBlip("pet");
    (window as any).Telegram?.WebApp?.HapticFeedback?.impactOccurred?.("medium");
    setBusy(true);
    setAnimTrigger((n) => n + 1);

    if (action === "paint") {
      setAnimMode("eat");
      setTimeout(() => setAnimMode("idle"), 2000);
    } else if (action === "play") {
      setAnimMode("hop");
      setTimeout(() => setAnimMode("idle"), 1350);
    } else if (action === "sleep") {
      setAnimMode("nap");
      setTimeout(() => setAnimMode("idle"), 2800);
    }

    try {
      await onCare(pet.id, action);
      onNotify?.(
        action === "paint" ? "Покормили Каплю краской (+2)" : action === "sleep" ? "Капля отдыхает" : "Поиграли с Каплей (+3)"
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
    <div className="pb-28 m-in">
      {/* Белая 3D-сцена Капли; при сне комната #2b2b2b (раздел 14 PDF) */}
      <div
        className={`surface-white w-full h-80 flex items-center justify-center relative overflow-hidden transition-colors duration-500 ${
          animMode === "nap" ? "bg-[#2b2b2b]" : "bg-white"
        }`}
      >
        <PetCanvas3D
          stage={pet.stage}
          xp={pet.xp}
          hasHeadphones={pet.hasHeadphones}
          sadLevel={sadLevel}
          animMode={animMode}
          animTrigger={animTrigger}
        />
      </div>

      <div className="px-4 pt-5 space-y-5">
        <div className="flex items-baseline justify-between">
          <h2 className="opora-h1 text-[26px]">{stageObj.label}</h2>
          <span className="text-[14px] text-[#a6a6a6] font-mono tabular-nums">
            {moodStatus} · {Math.min(100, pet.xp)}/100
          </span>
        </div>

        <div>
          <div className="h-1.5 w-full bg-[#303030] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#ff8a1f] rounded-full transition-[width] duration-[600ms]"
              style={{ width: `${progressPct}%` }}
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
