"use client";

import React from "react";
import { playBlip } from "@/lib/sound";

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

export function BottomNav({
  items,
  activeId,
  onChange,
}: {
  items: NavItem[];
  activeId: string;
  onChange: (id: string) => void;
}) {
  const isTwoRows = items.length > 5;
  const cols = isTwoRows ? Math.ceil(items.length / 2) : items.length;
  const activeIdx = Math.max(0, items.findIndex((i) => i.id === activeId));
  const stepPct = 100 / items.length;
  const dotLeftPct = stepPct * activeIdx + stepPct / 2;

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-black pb-safe" aria-label="Основная навигация">
      {/* Оранжевая полоса 4px с точкой-ручкой на конце, 0.55s */}
      <div className="relative h-[4px] w-full bg-[#303030]">
        <div
          className="absolute top-0 left-0 h-[4px] bg-[#ff8a1f] transition-[width] duration-[550ms]"
          style={{
            width: `${dotLeftPct}%`,
            transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
        <span
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#ff8a1f] border-2 border-black transition-[left] duration-[550ms]"
          style={{
            left: `${dotLeftPct}%`,
            transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      </div>

      <div
        role="tablist"
        className={`grid max-w-md mx-auto px-2 ${isTwoRows ? "gap-y-2 py-2.5" : "pt-2.5 pb-3"}`}
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                playBlip("tap");
                (window as any).Telegram?.WebApp?.HapticFeedback?.selectionChanged?.();
                onChange(item.id);
                window.scrollTo({ top: 0 });
              }}
              className={`opora-btn relative flex flex-col items-center gap-0.5 transition-colors duration-200 ${
                isActive ? "text-[#ff8a1f]" : "text-[#a6a6a6]"
              }`}
            >
              <span className="relative w-5 h-5 flex items-center justify-center">
                {item.icon}
                {item.badge != null && item.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#ff8a1f] text-black text-[10px] font-black font-mono tabular-nums flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
              </span>
              <span className={`text-[11px] font-medium ${isActive ? "text-white" : "text-[#a6a6a6]"}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
