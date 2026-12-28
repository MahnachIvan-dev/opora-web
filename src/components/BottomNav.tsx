"use client";

import React from "react";

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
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
  const activeIdx = Math.max(0, items.findIndex((i) => i.id === activeId));
  const stepPct = 100 / items.length;
  const dotLeftPct = stepPct * activeIdx + stepPct / 2;

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-black/95 backdrop-blur pb-safe">
      {/* Ветвистая оранжевая дорожка-индикатор как на скриншотах */}
      <div className="relative h-[2px] w-full bg-[#262626]">
        <div
          className="absolute top-0 left-0 h-[2px] bg-[#ff8a1f] transition-all duration-300"
          style={{ width: `${dotLeftPct}%` }}
        />
        <span
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#ff8a1f] shadow-[0_0_10px_#ff8a1f] transition-all duration-300"
          style={{ left: `${dotLeftPct}%` }}
        />
      </div>

      <div className="grid max-w-md mx-auto pt-2.5 pb-3 px-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => {
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              onClick={() => onChange(item.id)}
              className={`flex flex-col items-center gap-1 transition-colors ${
                isActive ? "text-[#ff8a1f]" : "text-neutral-500 hover:text-neutral-300"
              }`}
            >
              <span className="w-5 h-5 flex items-center justify-center">{item.icon}</span>
              <span className={`text-[11px] font-medium ${isActive ? "text-white" : "text-neutral-500"}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
