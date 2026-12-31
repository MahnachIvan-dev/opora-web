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

type RoleMode = "client" | "admin" | "owner";

export function AppShell() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<RoleMode>("owner");
  const [roleInitialized, setRoleInitialized] = useState<boolean>(false);

  // Сохраняем выбранную вкладку отдельно для каждой роли — переключение ролей никогда не сбрасывает вкладку!
  const [ownerTab, setOwnerTab] = useState<string>("summary");
  const [adminTab, setAdminTab] = useState<string>("chats");
  const [clientTab, setClientTab] = useState<string>("admins");

  const [soundOn, setSoundOn] = useState<boolean>(false);
  const [minDelayDone, setMinDelayDone] = useState<boolean>(false);
  const [loaderPhase, setLoaderPhase] = useState<"shown" | "exiting" | "hidden">("shown");
  const [loaderProgress, setLoaderProgress] = useState<number>(25);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastLeaving, setToastLeaving] = useState<boolean>(false);
  const toastTimers = useRef<number[]>([]);

  const initDataRef = useRef<string>("");
  const viewModeRef = useRef<RoleMode>("owner");
  const abortCtrlRef = useRef<AbortController | null>(null);
  const reqSeqRef = useRef<number>(0);
  const mutationEpochRef = useRef<number>(0);
  const pendingMutationsRef = useRef<number>(0);
  const lastMutationAtRef = useRef<number>(0);
  const lastBootstrapAtRef = useRef<number>(0);
  const sseConnectedRef = useRef<boolean>(false);
  const debounceTimerRef = useRef<number | null>(null);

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

  // Стабильный apiFetch (НЕ пересоздаётся при переключении ролей -> SSE и эффекты не перезапускаются!)
  const apiFetch = useCallback(async (path: string, init?: RequestInit) => {
    const method = (init?.method || "GET").toUpperCase();
    const isMutation = method !== "GET" && method !== "HEAD";

    if (isMutation) {
      mutationEpochRef.current += 1;
      pendingMutationsRef.current += 1;
      lastMutationAtRef.current = Date.now();
      // Прерываем любые устаревшие фоновые запросы bootstrap, чтобы они не перезаписали экран!
      abortCtrlRef.current?.abort();
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "x-telegram-init-data": initDataRef.current,
      "x-view-mode": viewModeRef.current,
      "x-dev-role": viewModeRef.current,
    };

    try {
      const res = await fetch(path, {
        ...init,
        cache: "no-store",
        headers: { ...headers, ...(init?.headers as any) },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Не удалось выполнить запрос");
      return json;
    } finally {
      if (isMutation) {
        pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
        lastMutationAtRef.current = Date.now();
      }
    }
  }, []);

  // Безопасная загрузка bootstrap с защитой от гонок (AbortController + reqSeq + mutationEpoch)
  const loadBootstrap = useCallback(async (silent = false) => {
    // Не перебиваем активные нажатия кнопок фоновыми опросами!
    if (silent && (pendingMutationsRef.current > 0 || Date.now() - lastMutationAtRef.current < 1200)) {
      return;
    }

    abortCtrlRef.current?.abort();
    const controller = new AbortController();
    abortCtrlRef.current = controller;

    const mySeq = ++reqSeqRef.current;
    const startEpoch = mutationEpochRef.current;

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "x-telegram-init-data": initDataRef.current,
        "x-view-mode": viewModeRef.current,
        "x-dev-role": viewModeRef.current,
      };

      const res = await fetch("/api/bootstrap", {
        cache: "no-store",
        headers,
        signal: controller.signal,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Не удалось загрузить данные");

      // Если за время запроса пользователь нажал кнопку или ушёл более свежий запрос — ОТБРАСЫВАЕМ старый ответ!
      if (mySeq !== reqSeqRef.current || startEpoch !== mutationEpochRef.current) {
        return;
      }

      lastBootstrapAtRef.current = Date.now();

      setRoleInitialized((inited) => {
        if (!inited && json?.me?.role) {
          const initialRole = json.me.role as RoleMode;
          viewModeRef.current = initialRole;
          setViewMode(initialRole);
          return true;
        }
        return inited;
      });

      setData(json);
      setLoaderProgress(100);
      setError(null);
    } catch (e: any) {
      if (e?.name === "AbortError") return;
      if (!silent) {
        setError(e.message || "Не удалось загрузить данные");
        setLoaderPhase("hidden");
      }
    }
  }, []);

  const scheduleFastSync = useCallback(() => {
    if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = window.setTimeout(() => {
      loadBootstrap(true);
    }, 350);
  }, [loadBootstrap]);

  // Оптимистичное обновление состояния тоже поднимает mutationEpoch и отменяет старые фоновые опросы!
  const mutateData = useCallback((updater: (prev: any) => any) => {
    mutationEpochRef.current += 1;
    lastMutationAtRef.current = Date.now();
    abortCtrlRef.current?.abort();
    setData((prev: any) => (prev ? updater(prev) : prev));
  }, []);

  // Однократная инициализация Telegram WebApp, URL-параметров и лоадера
  useEffect(() => {
    setSoundOn(initSoundPreference());

    const tg = (window as any).Telegram?.WebApp;
    if (tg) {
      tg.ready();
      tg.expand();
      tg.setHeaderColor?.("#000000");
      tg.setBackgroundColor?.("#000000");
      initDataRef.current = tg.initData || "";
    }

    const params = new URLSearchParams(window.location.search);
    const startParam = tg?.initDataUnsafe?.start_param || "";
    const urlTab = params.get("tab") || (startParam.startsWith("pet_") ? "pet" : "");
    if (urlTab) {
      setClientTab(urlTab);
    }

    loadBootstrap(false);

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
  }, [loadBootstrap]);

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

  // Единая долгоживущая подписка на SSE (НЕ переподключается при смене ролей!) + бережный фоновый синк
  useEffect(() => {
    const sseBase = process.env.NEXT_PUBLIC_SSE_URL?.replace(/\/$/, "") || "";
    let es: EventSource | null = null;
    try {
      es = new EventSource(`${sseBase}/api/stream`);
      es.onopen = () => {
        sseConnectedRef.current = true;
      };
      es.onerror = () => {
        sseConnectedRef.current = false;
      };
      const refreshEvents = [
        "order.created",
        "order.created_web",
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
        "broadcast.updated",
      ];
      for (const ev of refreshEvents) {
        es.addEventListener(ev, scheduleFastSync);
      }
    } catch {}

    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastBootstrapAtRef.current > 4000) {
        loadBootstrap(true);
      }
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);

    // Бережный фоллбэк: 25с если SSE живой, 9с если SSE отвалился (не забивает БД и не тормозит кнопки!)
    const safetyPoll = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const intervalNeeded = sseConnectedRef.current ? 25_000 : 9_000;
      if (Date.now() - lastBootstrapAtRef.current >= intervalNeeded) {
        loadBootstrap(true);
      }
    }, 5_000);

    return () => {
      es?.close();
      sseConnectedRef.current = false;
      window.clearInterval(safetyPoll);
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadBootstrap, scheduleFastSync]);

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

  const canSwitchRole = Boolean(data?.me?.isOwner || data?.devBypass);
  // КРИТИЧНО: если пользователь владелец (или dev), роль ВСЕГДА берётся из viewMode — никакой фоновый ответ не переключит её обратно!
  const role: RoleMode = canSwitchRole
    ? viewMode
    : ((data?.me?.role || "client") as RoleMode);
  const roleLabel = role === "owner" ? "Владелец" : role === "admin" ? "Админ" : "Клиент";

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
              if (r === viewModeRef.current) return;
              playBlip("toggle");
              (window as any).Telegram?.WebApp?.HapticFeedback?.selectionChanged?.();
              // Мгновенное переключение 0мс без сетевых запросов и без перезапуска SSE!
              viewModeRef.current = r;
              setViewMode(r);
              window.scrollTo({ top: 0 });
            }}
          />

          {role === "owner" && (
            <OwnerView
              data={data}
              tab={ownerTab}
              onTabChange={setOwnerTab}
              apiFetch={apiFetch}
              onMutateData={mutateData}
              onReload={loadBootstrap}
              onNotify={notify}
            />
          )}
          {role === "admin" && (
            <AdminView
              data={data}
              tab={adminTab}
              onTabChange={setAdminTab}
              apiFetch={apiFetch}
              onMutateData={mutateData}
              onReload={loadBootstrap}
              onNotify={notify}
            />
          )}
          {role === "client" && (
            <ClientView
              data={data}
              tab={clientTab}
              onTabChange={setClientTab}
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
