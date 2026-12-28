"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { StarDust } from "./StarDust";
import { TopBar } from "./TopBar";
import { SmileyLoader } from "./SmileyLoader";
import { Toast } from "./Toast";
import { ClientView } from "./ClientView";
import { AdminView } from "./AdminView";
import { OwnerView } from "./OwnerView";
import { initSoundPreference, playBlip, setSoundEnabled } from "@/lib/sound";

export function AppShell() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"client" | "admin" | "owner">("owner");
  const [initialTab, setInitialTab] = useState<string | undefined>(undefined);
  const [soundOn, setSoundOn] = useState<boolean>(false);

  // Логика Сцены 1: держим лоадер минимум 1.7с (кроме prefers-reduced-motion), затем выход 0.7с
  const [minDelayDone, setMinDelayDone] = useState<boolean>(false);
  const [loaderPhase, setLoaderPhase] = useState<"shown" | "exiting" | "hidden">("shown");
  const [loaderProgress, setLoaderProgress] = useState<number>(25);

  // Единый белый тост 2.6с сверху (раздел 10)
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastLeaving, setToastLeaving] = useState<boolean>(false);
  const toastTimers = useRef<number[]>([]);

  const initDataRef = useRef<string>("");
  const loadingRef = useRef<boolean>(false);

  const notify = useCallback((msg: string) => {
    toastTimers.current.forEach((t) => window.clearTimeout(t));
    toastTimers.current = [];
    setToastLeaving(false);
    setToastMsg(msg);
    const t1 = window.setTimeout(() => setToastLeaving(true), 2600);
    const t2 = window.setTimeout(() => {
      setToastMsg(null);
      setToastLeaving(false);
    }, 3050);
    toastTimers.current = [t1, t2];
  }, []);

  const apiFetch = useCallback(
    async (path: string, init?: RequestInit) => {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "x-telegram-init-data": initDataRef.current,
        "x-view-mode": viewMode,
        "x-dev-role": viewMode,
      };
      const res = await fetch(path, {
        ...init,
        cache: "no-store",
        headers: { ...headers, ...(init?.headers as any) },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Не удалось выполнить запрос");
      return json;
    },
    [viewMode]
  );

  const loadBootstrap = useCallback(
    async (silent = false) => {
      if (loadingRef.current && silent) return;
      loadingRef.current = true;
      try {
        const params = new URLSearchParams(window.location.search);
        const startParam = (window as any).Telegram?.WebApp?.initDataUnsafe?.start_param || "";
        const petToken = startParam.startsWith("pet_") ? startParam.slice(4) : params.get("petToken") || "";
        const urlTab = params.get("tab") || (petToken ? "pet" : undefined);
        if (urlTab) setInitialTab(urlTab);

        const query = petToken ? `?petToken=${encodeURIComponent(petToken)}` : "";
        const res = await apiFetch(`/api/bootstrap${query}`);
        setData(res);
        setLoaderProgress(100);
        setError(null);
      } catch (e: any) {
        if (!silent) {
          setError(e.message || "Не удалось загрузить данные");
          setLoaderPhase("hidden");
        }
      } finally {
        loadingRef.current = false;
      }
    },
    [apiFetch]
  );

  const mutateData = useCallback((updater: (prev: any) => any) => {
    setData((prev: any) => (prev ? updater(prev) : prev));
  }, []);

  // Таймер минимального показа смайлика 1.7с (раздел 05)
  useEffect(() => {
    setSoundOn(initSoundPreference());
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduced) {
      setLoaderProgress(100);
      setMinDelayDone(true);
      return;
    }
    const p1 = window.setTimeout(() => setLoaderProgress(60), 450);
    const p2 = window.setTimeout(() => setLoaderProgress(92), 1150);
    const done = window.setTimeout(() => setMinDelayDone(true), 1700);
    return () => {
      window.clearTimeout(p1);
      window.clearTimeout(p2);
      window.clearTimeout(done);
    };
  }, []);

  // Плавный выход лоадера (0.7s, scale 1 -> 1.35) когда данные и минимум 1.7с готовы
  useEffect(() => {
    if (data && minDelayDone && loaderPhase === "shown") {
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      if (reduced) {
        setLoaderPhase("hidden");
        return;
      }
      setLoaderPhase("exiting");
      const t = window.setTimeout(() => setLoaderPhase("hidden"), 720);
      return () => window.clearTimeout(t);
    }
  }, [data, minDelayDone, loaderPhase]);

  useEffect(() => {
    const tg = (window as any).Telegram?.WebApp;
    if (tg) {
      tg.ready();
      tg.expand();
      tg.setHeaderColor?.("#000000");
      tg.setBackgroundColor?.("#000000");
      initDataRef.current = tg.initData || "";
    }
    loadBootstrap(false);
  }, [loadBootstrap]);

  // Живая подписка на SSE + резервный синк
  useEffect(() => {
    const sseBase = process.env.NEXT_PUBLIC_SSE_URL?.replace(/\/$/, "") || "";
    let es: EventSource | null = null;
    try {
      es = new EventSource(`${sseBase}/api/stream`);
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
        es.addEventListener(ev, () => loadBootstrap(true));
      }
    } catch {}

    const fallbackPoll = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadBootstrap(true);
      }
    }, 12_000);

    return () => {
      es?.close();
      clearInterval(fallbackPoll);
    };
  }, [loadBootstrap]);

  if (error) {
    return (
      <main className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="opora-h1 text-[22px]">
          Точка{" "}
          <span
            className="bg-[#ff8a1f] text-black inline-block"
            style={{ padding: "0.1em 0.16em 0.17em", borderRadius: "0.17em" }}
          >
            опоры
          </span>
        </div>
        <p className="text-[14px] text-[#a6a6a6] max-w-xs">{error}</p>
        <button
          onClick={() => loadBootstrap(false)}
          className="opora-btn surface-orange bg-[#ff8a1f] text-black font-black px-6 min-h-[50px] rounded-[8px] text-[15px]"
        >
          Повторить
        </button>
      </main>
    );
  }

  const role = (data?.me?.role || "client") as "client" | "admin" | "owner";
  const roleLabel = role === "owner" ? "Владелец" : role === "admin" ? "Админ" : "Клиент";
  const canSwitchRole = Boolean(data?.me?.isOwner || data?.devBypass);

  return (
    <main className="min-h-screen bg-black text-white relative">
      {loaderPhase !== "hidden" && (
        <SmileyLoader progress={loaderProgress} exiting={loaderPhase === "exiting"} />
      )}

      {data && (
        <>
          <StarDust enabled={Boolean(data.snowEnabled ?? true)} />
          <Toast message={toastMsg} leaving={toastLeaving} />
          <TopBar
            roleLabel={roleLabel}
            canSwitchRole={canSwitchRole}
            activeRole={role}
            soundOn={soundOn}
            onToggleSound={() => {
              const next = !soundOn;
              setSoundOn(next);
              setSoundEnabled(next);
              if (next) playBlip("toggle");
              notify(next ? "Звук включён" : "Звук выключен");
            }}
            onSwitchRole={(r) => {
              playBlip("toggle");
              setViewMode(r);
              mutateData((prev) => ({ ...prev, me: { ...prev.me, role: r } }));
              window.scrollTo({ top: 0 });
            }}
          />

          {role === "owner" && (
            <OwnerView
              data={data}
              apiFetch={apiFetch}
              onMutateData={mutateData}
              onReload={loadBootstrap}
              onNotify={notify}
            />
          )}
          {role === "admin" && (
            <AdminView
              data={data}
              apiFetch={apiFetch}
              onMutateData={mutateData}
              onReload={loadBootstrap}
              onNotify={notify}
            />
          )}
          {role === "client" && (
            <ClientView
              data={data}
              initialTab={initialTab}
              apiFetch={apiFetch}
              onMutateData={mutateData}
              onReload={loadBootstrap}
              onNotify={notify}
            />
          )}
        </>
      )}
    </main>
  );
}
