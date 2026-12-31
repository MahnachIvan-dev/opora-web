"use client";

import { useEffect, useState } from "react";
import { Sparkles, Flame, Copy, Check, KeyRound, Pencil, X } from "lucide-react";
import { PetArt2D, PET_COLOR_PRESETS, buildPetPalette } from "./PetArt2D";
import { playBlip } from "@/lib/sound";

export interface SharedPet {
  id: number;
  name: string;
  color: string;
  ownerName: string;
  isOwnerOfPet: boolean;
  level: number;
  xp: number;
  xpToNext: number;
  sparks: number;
  stage: string;
  food: number;
  sleep: number;
  mood: number;
  clean: number;
  hasHeadphones: boolean;
  members: Array<{ id: number; name: string; initial: string; isOwner: boolean }>;
  activeInvite?: { code: string; expiresAt: string } | null;
}

function StatRing({
  label,
  value,
  color,
  emoji,
}: {
  label: string;
  value: number;
  color: string;
  emoji: string;
}) {
  const r = 24;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, value));
  const offset = c * (1 - clamped / 100);

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative w-14 h-14 flex items-center justify-center">
        <svg viewBox="0 0 60 60" className="w-14 h-14 -rotate-90">
          <circle cx="30" cy="30" r={r} fill="none" stroke="#262626" strokeWidth="4.5" />
          <circle
            cx="30"
            cy="30"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-500"
          />
        </svg>
        <span className="absolute text-[18px]" aria-hidden="true">
          {emoji}
        </span>
      </div>
      <div className="text-[11px] font-semibold text-[#a6a6a6] font-mono tabular-nums whitespace-nowrap">
        {label} · {clamped}%
      </div>
    </div>
  );
}

export function PetView({
  pets,
  streakDays = 0,
  canCreateCode,
  onCare,
  onCustomize,
  onCreateInvite,
  onJoinByCode,
  onNotify,
}: {
  pets: SharedPet[];
  streakDays?: number;
  canCreateCode?: boolean;
  onCare: (petId: number, action: "food" | "sleep" | "play" | "clean") => Promise<void>;
  onCustomize?: (petId: number, patch: { name: string; color: string }) => Promise<void>;
  onCreateInvite?: () => Promise<{ code: string; expiresAt: string } | null>;
  onJoinByCode?: (code: string) => Promise<boolean>;
  onNotify?: (msg: string) => void;
}) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [animMode, setAnimMode] = useState<"idle" | "eat" | "hop" | "nap" | "clean">("idle");
  const [animTrigger, setAnimTrigger] = useState(0);

  // Редактор имени и цвета Опорыша (с живым предпросмотром!)
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftColor, setDraftColor] = useState("#ff8a1f");
  const [savingCustom, setSavingCustom] = useState(false);

  const [generatedCode, setGeneratedCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);

  const pet = pets[selectedIdx] || pets[0] || null;
  const activeCodeObj = generatedCode || pet?.activeInvite || null;

  useEffect(() => {
    if (selectedIdx >= pets.length && pets.length > 0) {
      setSelectedIdx(0);
    }
  }, [pets.length, selectedIdx]);

  useEffect(() => {
    if (pet && !editing) {
      setDraftName(pet.name || "Опорыш");
      setDraftColor(pet.color || "#ff8a1f");
    }
  }, [pet?.id, pet?.name, pet?.color, editing]);

  async function handleJoin() {
    if (!onJoinByCode || !joinCode.trim() || joining) return;
    setJoining(true);
    try {
      const ok = await onJoinByCode(joinCode.trim().toUpperCase());
      if (ok) {
        setJoinCode("");
        playBlip("success");
      }
    } finally {
      setJoining(false);
    }
  }

  async function handleSaveCustom() {
    if (!pet || !onCustomize || savingCustom) return;
    const cleanName = draftName.trim() || "Опорыш";
    setSavingCustom(true);
    try {
      await onCustomize(pet.id, { name: cleanName, color: draftColor });
      playBlip("success");
      setEditing(false);
    } finally {
      setSavingCustom(false);
    }
  }

  if (!pet) {
    return (
      <div className="px-4 pt-4 pb-28 space-y-5 m-in">
        <div className="bg-[#161616] border border-[#303030] rounded-[16px] p-5 space-y-4">
          <div>
            <div className="text-[11px] font-extrabold tracking-widest text-[#ff8a1f] uppercase">ТАМАГОЧИ</div>
            <h1 className="opora-h1 text-[28px] mt-1">Опорыш</h1>
            <p className="text-[14px] text-[#a6a6a6] mt-2 leading-relaxed">
              Опорыша растят вместе с админом. Попросите у своего админа одноразовый код на 2 часа и введите его ниже — вы станете со-родителем и сможете кормить, играть, давать имя и менять цвет вместе.
            </p>
          </div>

          <div className="space-y-2.5">
            <input
              placeholder="Введите код (например, OPR-4A9F)"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              className="w-full bg-black border border-[#303030] rounded-[10px] px-4 py-3 text-[16px] font-mono tracking-wider text-white uppercase"
            />
            <button
              disabled={joining || !joinCode.trim()}
              onClick={handleJoin}
              className="opora-btn surface-orange w-full bg-[#ff8a1f] disabled:opacity-40 text-black font-black min-h-[52px] rounded-[10px] text-[15px] flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4" />
              {joining ? "Подключаемся..." : "Растить вместе"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const shownColor = editing ? draftColor : pet.color || "#ff8a1f";
  const shownName = editing ? draftName.trim() || "Опорыш" : pet.name || "Опорыш";
  const pal = buildPetPalette(shownColor);

  const minStat = Math.min(pet.food, pet.sleep, pet.mood, pet.clean);
  const sadLevel = minStat < 30 ? 1 : minStat < 55 ? 0.6 : 0;
  const moodLabel =
    animMode === "nap"
      ? "спит"
      : pet.food < 35
      ? "голоден"
      : pet.clean < 35
      ? "грязный"
      : minStat < 55
      ? "скучает"
      : "счастлив";

  const xpPct = Math.min(100, Math.max(4, Math.round((pet.xp / Math.max(1, pet.xpToNext)) * 100)));

  async function handleAction(action: "food" | "sleep" | "play" | "clean") {
    if (!pet || busy) return;
    playBlip("pet");
    (window as any).Telegram?.WebApp?.HapticFeedback?.impactOccurred?.("medium");
    setBusy(true);
    setAnimTrigger((n) => n + 1);

    if (action === "food") {
      setAnimMode("eat");
      setTimeout(() => setAnimMode("idle"), 1150);
    } else if (action === "play") {
      setAnimMode("hop");
      setTimeout(() => setAnimMode("idle"), 900);
    } else if (action === "clean") {
      setAnimMode("clean");
      setTimeout(() => setAnimMode("idle"), 1100);
    } else if (action === "sleep") {
      setAnimMode("nap");
      setTimeout(() => setAnimMode("idle"), 2600);
    }

    try {
      await onCare(pet.id, action);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCode() {
    if (!onCreateInvite) return;
    playBlip("success");
    const res = await onCreateInvite();
    if (res) {
      setGeneratedCode(res);
      try {
        await navigator.clipboard.writeText(res.code);
        setCopied(true);
        onNotify?.(`Одноразовый код ${res.code} скопирован (на 2 часа)`);
        setTimeout(() => setCopied(false), 2500);
      } catch {
        onNotify?.(`Код создан: ${res.code}`);
      }
    }
  }

  return (
    <div className="px-4 pt-3 pb-32 space-y-3.5 m-in">
      {/* Переключатель, если у ПЗ несколько разноцветных Опорышей с разными админами */}
      {pets.length > 1 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {pets.map((p, i) => (
            <button
              key={p.id}
              onClick={() => {
                playBlip("tap");
                setEditing(false);
                setSelectedIdx(i);
              }}
              className={`opora-btn shrink-0 px-3.5 py-2 rounded-[8px] text-[13px] font-bold flex items-center gap-2 transition-colors ${
                i === selectedIdx
                  ? "bg-[#ff8a1f] text-black"
                  : "bg-[#161616] border border-[#303030] text-[#a6a6a6]"
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/30"
                style={{ backgroundColor: p.color || "#ff8a1f" }}
              />
              <span>
                {p.name} ({p.ownerName})
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Главная карточка Опорыша (1-в-1 со скриншотом) */}
      <div className="bg-[#121212] border border-[#262626] rounded-[18px] p-4 space-y-3 overflow-hidden relative">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold tracking-widest uppercase" style={{ color: pal.hex }}>
              ТАМАГОЧИ
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <h1 className="opora-h1 text-[30px] truncate">{shownName}</h1>
              {onCustomize && (
                <button
                  type="button"
                  aria-label="Изменить имя и цвет Опорыша"
                  onClick={() => {
                    playBlip("tap");
                    setEditing((v) => !v);
                  }}
                  className={`opora-btn w-7 h-7 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                    editing
                      ? "bg-[#ff8a1f] text-black border-[#ff8a1f]"
                      : "bg-[#1d1d1d] text-[#a6a6a6] border-[#2d2d2d] hover:text-white"
                  }`}
                >
                  {editing ? <X className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
            <div className="text-[13px] text-[#a6a6a6] mt-1 flex items-center gap-1.5 font-medium">
              <span>ур. {pet.level}</span>
              <span>·</span>
              <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: pal.hex }} />
              <span>{moodLabel}</span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <div className="bg-[#1d1d1d] border border-[#2d2d2d] rounded-full px-3 py-1 flex items-center gap-1 text-[13px] font-extrabold font-mono tabular-nums">
              <Sparkles className="w-3.5 h-3.5 text-white" />
              <span>{pet.sparks}</span>
            </div>
            <div className="bg-[#1d1d1d] border border-[#2d2d2d] rounded-full px-3 py-1 flex items-center gap-1 text-[13px] font-extrabold font-mono tabular-nums">
              <Flame className="w-3.5 h-3.5 text-[#ff8a1f] fill-[#ff8a1f]" />
              <span>{streakDays}</span>
            </div>
          </div>
        </div>

        {/* 2D-иллюстрация Опорыша (глянцевый, с огоньком, в выбранном цвете!) */}
        <div
          className="relative w-full h-60 flex items-center justify-center rounded-[12px] overflow-hidden transition-colors duration-500"
          style={{
            background:
              animMode === "nap"
                ? `radial-gradient(circle at 50% 60%, ${pal.glowSoftRgba} 0%, rgba(12,12,12,0) 70%)`
                : `radial-gradient(circle at 50% 58%, ${pal.glowRgba} 0%, rgba(18,18,18,0) 70%)`,
          }}
        >
          <PetArt2D
            color={shownColor}
            level={pet.level}
            hasHeadphones={pet.hasHeadphones}
            sadLevel={sadLevel}
            animMode={animMode}
            animTrigger={animTrigger}
          />
        </div>

        {/* Панель настройки имени и цвета (открывается по карандашу, живое превью прямо на Опорыше!) */}
        {editing && onCustomize && (
          <div className="bg-black border border-[#303030] rounded-[12px] p-3.5 space-y-3 m-in-fast">
            <div className="space-y-1">
              <label className="text-[12px] font-bold text-[#a6a6a6]">Имя Опорыша</label>
              <input
                maxLength={24}
                placeholder="Например, Опорыш"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="w-full bg-[#161616] border border-[#303030] rounded-[8px] px-3 py-2 text-[15px] font-bold text-white"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[12px] font-bold text-[#a6a6a6]">
                <span>Цвет Опорыша</span>
                <span className="font-mono text-white uppercase">{draftColor}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {PET_COLOR_PRESETS.map((preset) => {
                  const selected = draftColor.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      title={preset.name}
                      aria-label={`Цвет: ${preset.name}`}
                      onClick={() => {
                        playBlip("tap");
                        setDraftColor(preset.hex);
                      }}
                      className={`opora-btn w-8 h-8 rounded-full border-2 transition-transform ${
                        selected ? "border-white scale-110" : "border-transparent"
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    />
                  );
                })}

                {/* Произвольный цвет из палитры */}
                <label
                  title="Выбрать любой цвет"
                  className="opora-btn h-8 px-2.5 rounded-full bg-[#1d1d1d] border border-[#303030] text-[11px] font-bold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Свой</span>
                  <input
                    type="color"
                    value={draftColor}
                    onChange={(e) => setDraftColor(e.target.value)}
                    className="w-4 h-4 rounded-full bg-transparent border-0 p-0 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            <button
              type="button"
              disabled={savingCustom}
              onClick={handleSaveCustom}
              className="opora-btn surface-orange w-full bg-[#ff8a1f] disabled:opacity-40 text-black font-black min-h-[44px] rounded-[8px] text-[14px]"
            >
              {savingCustom ? "Сохраняем..." : "Сохранить имя и цвет"}
            </button>
          </div>
        )}

        {/* Шкала XP */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px] font-mono tabular-nums text-[#a6a6a6]">
            <span>
              XP {pet.xp}/{pet.xpToNext}
            </span>
            <span>до ур. {pet.level + 1}</span>
          </div>
          <div className="h-[5px] w-full bg-[#262626] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${xpPct}%`, backgroundColor: pal.hex }}
            />
          </div>
        </div>
      </div>

      {/* 4 круговых индикатора: Еда / Сон / Радость / Чистота */}
      <div className="bg-[#121212] border border-[#262626] rounded-[16px] px-2 py-4 grid grid-cols-4 gap-1">
        <StatRing label="Еда" value={pet.food} color="#ff8a1f" emoji="🍩" />
        <StatRing label="Сон" value={pet.sleep} color="#a78bfa" emoji="💤" />
        <StatRing label="Радость" value={pet.mood} color="#f472b6" emoji="🎾" />
        <StatRing label="Чистота" value={pet.clean} color="#38bdf8" emoji="🫧" />
      </div>

      {/* 4 кнопки действий */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { id: "food" as const, emoji: "🍩", title: "Покормить", cost: "✦ 2", disabled: pet.sparks < 2 },
          { id: "play" as const, emoji: "🎾", title: "Поиграть", cost: "бесплатно", disabled: false },
          { id: "sleep" as const, emoji: "💤", title: "Уложить", cost: "бесплатно", disabled: false },
          { id: "clean" as const, emoji: "🫧", title: "Помыть", cost: "✦ 1", disabled: pet.sparks < 1 },
        ].map((btn) => (
          <button
            key={btn.id}
            disabled={busy || btn.disabled}
            onClick={() => handleAction(btn.id)}
            className="opora-btn bg-[#161616] border border-[#282828] disabled:opacity-40 rounded-[14px] py-3.5 px-1 flex flex-col items-center justify-center gap-1.5"
          >
            <span className="text-[22px] leading-none" aria-hidden="true">
              {btn.emoji}
            </span>
            <span className="text-[12px] font-extrabold text-white leading-tight">{btn.title}</span>
            <span className="text-[11px] text-[#a6a6a6] font-mono">{btn.cost}</span>
          </button>
        ))}
      </div>

      {/* Блок «РАСТИТЬ ВМЕСТЕ» */}
      <div className="pt-2 space-y-3">
        <div>
          <div className="text-[11px] font-extrabold tracking-widest text-[#ff8a1f] uppercase">РАСТИТЬ ВМЕСТЕ</div>
          <h2 className="opora-h1 text-[24px] mt-0.5">
            {canCreateCode && pet.isOwnerOfPet ? "Позови ПЗ" : "Общий Опорыш"}
          </h2>
        </div>

        <div className="bg-[#121212] border border-[#262626] rounded-[16px] p-4 space-y-3.5">
          {canCreateCode && pet.isOwnerOfPet ? (
            <>
              <p className="text-[13px] text-[#a6a6a6] leading-relaxed">
                Создай одноразовый код на 2 часа и отправь ПЗ после разговора. После ввода код сгорает, новый — отменяет старый. Вместе — до 3 со-родителей.
              </p>

              <button
                onClick={handleCreateCode}
                className="opora-btn surface-orange w-full bg-[#ff8a1f] text-black font-black text-[15px] min-h-[52px] rounded-[12px]"
              >
                Создать код на 2 часа
              </button>

              {activeCodeObj && (
                <div className="bg-black border border-[#ff8a1f] rounded-[10px] p-3 flex items-center justify-between gap-2 m-in-fast">
                  <div>
                    <div className="text-[11px] text-[#a6a6a6]">Активный одноразовый код</div>
                    <div className="text-[18px] font-black font-mono tracking-wider text-[#ff8a1f]">
                      {activeCodeObj.code}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      playBlip("tap");
                      navigator.clipboard?.writeText(activeCodeObj.code);
                      setCopied(true);
                      onNotify?.("Код скопирован");
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="opora-btn bg-[#232323] text-white px-3 py-2 rounded-[8px] text-[13px] font-bold flex items-center gap-1"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "Скопирован" : "Копировать"}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-2.5">
              <p className="text-[13px] text-[#a6a6a6] leading-relaxed">
                Вы растите «<strong className="text-white">{pet.name}</strong>» вместе с{" "}
                <strong className="text-white">{pet.ownerName}</strong>. Есть код от другого админа? Введите его ниже:
              </p>
              <div className="flex gap-2">
                <input
                  placeholder="OPR-XXXX"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  className="flex-1 bg-black border border-[#303030] rounded-[10px] px-3 py-2.5 text-[14px] font-mono uppercase"
                />
                <button
                  disabled={joining || !joinCode.trim()}
                  onClick={handleJoin}
                  className="opora-btn surface-orange bg-[#ff8a1f] disabled:opacity-40 text-black font-extrabold px-4 rounded-[10px] text-[13px]"
                >
                  Войти
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2.5 pt-1 border-t border-[#222]">
            <span className="text-[13px] text-[#a6a6a6]">Растят:</span>
            <div className="flex items-center -space-x-1.5">
              {pet.members.map((m, idx) => (
                <span
                  key={m.id}
                  title={m.name}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-black text-black border-2 border-[#121212]"
                  style={{
                    backgroundColor: idx === 0 ? "#ff8a1f" : idx === 1 ? "#ff6b4a" : idx === 2 ? "#f472b6" : "#38bdf8",
                  }}
                >
                  {m.initial}
                </span>
              ))}
            </div>
            <span className="text-[13px] font-mono tabular-nums text-[#a6a6a6]">{pet.members.length} из 4</span>
          </div>
        </div>
      </div>
    </div>
  );
}
