"use client";

import { Volume2, VolumeX } from "lucide-react";

export function TopBar({
  roleLabel,
  canSwitchRole,
  activeRole,
  soundOn,
  onToggleSound,
  onSwitchRole,
}: {
  roleLabel: string;
  canSwitchRole?: boolean;
  activeRole: "client" | "admin" | "owner";
  soundOn: boolean;
  onToggleSound: () => void;
  onSwitchRole?: (r: "client" | "admin" | "owner") => void;
}) {
  return (
    <header className="sticky top-0 z-30 h-[58px] flex items-center justify-between bg-black px-4 border-b border-[#161616]">
      <div className="flex items-center gap-1 opora-h1 text-[18px]">
        <span className="text-white">Точка</span>
        <span
          className="bg-[#ff8a1f] text-black inline-block transition-colors duration-300"
          style={{ padding: "0.1em 0.16em 0.17em", borderRadius: "0.17em" }}
        >
          опоры
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleSound}
          aria-pressed={soundOn}
          aria-label={soundOn ? "Выключить звук" : "Включить звук"}
          className={`opora-btn w-8 h-8 rounded-[6px] flex items-center justify-center transition-colors duration-200 ${
            soundOn ? "bg-[#ff8a1f] text-black" : "bg-[#161616] text-[#a6a6a6]"
          }`}
        >
          {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>

        {canSwitchRole && onSwitchRole ? (
          <div
            role="radiogroup"
            aria-label="Режим просмотра"
            className="flex items-center bg-[#161616] border border-[#303030] rounded-[8px] p-0.5 text-[12px] font-bold"
          >
            {(
              [
                { id: "owner", label: "Владелец" },
                { id: "admin", label: "Смена" },
                { id: "client", label: "Клиент" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                role="radio"
                aria-checked={activeRole === opt.id}
                onClick={() => onSwitchRole(opt.id)}
                className={`px-2 py-1 rounded-[6px] transition-colors duration-200 ${
                  activeRole === opt.id ? "bg-[#ff8a1f] text-black" : "text-[#a6a6a6]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-[14px] text-[#a6a6a6] font-medium">{roleLabel}</span>
        )}
      </div>
    </header>
  );
}
