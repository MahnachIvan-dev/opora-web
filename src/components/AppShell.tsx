"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { StarDust } from "./StarDust";
import { TopBar } from "./TopBar";
import { ClientView } from "./ClientView";
import { AdminView } from "./AdminView";
import { OwnerView } from "./OwnerView";

export function AppShell() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [devRole, setDevRole] = useState<"client" | "admin" | "owner">("owner");
  const [initialTab, setInitialTab] = useState<string | undefined>(undefined);
  const initDataRef = useRef<string>("");

  const apiFetch = useCallback(
    async (path: string, init?: RequestInit) => {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "x-telegram-init-data": initDataRef.current,
        "x-dev-role": devRole,
      };
      const res = await fetch(path, { ...init, headers: { ...headers, ...(init?.headers as any) } });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Ошибка запроса");
      return json;
    },
    [devRole]
  );

  const loadBootstrap = useCallback(async () => {
    try {
      const params = new URLSearchParams(window.location.search);
      const startParam = (window as any).Telegram?.WebApp?.initDataUnsafe?.start_param || "";
      const petToken = startParam.startsWith("pet_") ? startParam.slice(4) : params.get("petToken") || "";
      const urlTab = params.get("tab") || (petToken ? "pet" : undefined);
      if (urlTab) setInitialTab(urlTab);

      const query = petToken ? `?petToken=${encodeURIComponent(petToken)}` : "";
      const res = await apiFetch(`/api/bootstrap${query}`);
      setData(res);
      setError(null);
    } catch (e: any) {
      setError(e.message || "Не удалось загрузить данные");
    }
  }, [apiFetch]);

  useEffect(() => {
    const tg = (window as any).Telegram?.WebApp;
    if (tg) {
      tg.ready();
      tg.expand();
      tg.setHeaderColor?.("#000000");
      tg.setBackgroundColor?.("#000000");
      initDataRef.current = tg.initData || "";
    }
    loadBootstrap();
  }, [loadBootstrap]);

  // Живая подписка на SSE (/api/stream)
  useEffect(() => {
    const sseBase = process.env.NEXT_PUBLIC_SSE_URL?.replace(/\/$/, "") || "";
    const es = new EventSource(`${sseBase}/api/stream`);
    const refreshEvents = [
      "order.created",
      "order.updated",
      "order.close_requested",
      "order.closed",
      "order.rated",
      "fallback.offered",
      "fallback.assigned",
      "fallback.cleared",
      "admin.updated",
      "vacation.updated",
      "group.updated",
      "settings.updated",
      "pet.updated",
      "streak.updated",
      "backup.created",
    ];
    for (const ev of refreshEvents) {
      es.addEventListener(ev, () => {
        loadBootstrap();
      });
    }
    return () => es.close();
  }, [loadBootstrap]);

  if (error) {
    return (
      <main className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-6 text-center space-y-3">
        <div className="font-extrabold text-xl">
          Точка <span className="bg-[#ff8a1f] text-black px-1.5 py-0.5 rounded-[6px]">опоры</span>
        </div>
        <p className="text-sm text-neutral-400 max-w-xs">{error}</p>
        <button onClick={loadBootstrap} className="bg-[#ff8a1f] text-black font-bold px-5 py-2.5 rounded-[8px] text-sm">
          Повторить
        </button>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="min-h-screen bg-black flex items-center justify-center">
        <div className="w-7 h-7 border-2 border-[#ff8a1f] border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  const role = data.me.role as "client" | "admin" | "owner";
  const roleLabel = role === "owner" ? "Владелец" : role === "admin" ? "Админ" : "Клиент";

  return (
    <main className="min-h-screen bg-black text-white relative">
      <StarDust />
      <TopBar
        roleLabel={roleLabel}
        devBypass={data.devBypass}
        currentDevRole={devRole}
        onSwitchDevRole={(r) => setDevRole(r)}
      />

      {role === "owner" && <OwnerView data={data} apiFetch={apiFetch} onReload={loadBootstrap} />}
      {role === "admin" && <AdminView data={data} apiFetch={apiFetch} onReload={loadBootstrap} />}
      {role === "client" && (
        <ClientView data={data} initialTab={initialTab} apiFetch={apiFetch} onReload={loadBootstrap} />
      )}
    </main>
  );
}
