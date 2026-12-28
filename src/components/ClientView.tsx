"use client";

import { useState } from "react";
import { Home, Star, Flame, Droplet, EyeOff, Eye, BadgeCheck, Snowflake, Check } from "lucide-react";
import { BottomNav } from "./BottomNav";
import { AvatarSmiley } from "./AvatarSmiley";
import { DrippingStar } from "./DrippingStar";
import { PetView } from "./PetView";
import { playBlip } from "@/lib/sound";
import { pluralRu } from "@/lib/plural";

const STAR_CAPTIONS: Record<number, string> = {
  1: "Было тяжело",
  2: "Не совсем подошло",
  3: "Нормально",
  4: "Хорошо поговорили",
  5: "Стало легче",
};

const WEEK_DAYS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

export function ClientView({
  data,
  initialTab,
  apiFetch,
  onMutateData,
  onReload,
  onNotify,
}: {
  data: any;
  initialTab?: string;
  apiFetch: (path: string, init?: RequestInit) => Promise<any>;
  onMutateData: (updater: (prev: any) => any) => void;
  onReload: (silent?: boolean) => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [tab, setTab] = useState(initialTab || "admins");
  const [filter, setFilter] = useState<"all" | "chat" | "tarot">("all");
  const [starsMain, setStarsMain] = useState<number>(5);
  const [starsTemp, setStarsTemp] = useState<number>(5);
  const [waveKey, setWaveKey] = useState<number>(1);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const anon = Boolean(data.anonymous);

  async function toggleAnon() {
    const next = !anon;
    playBlip("toggle");
    (window as any).Telegram?.WebApp?.HapticFeedback?.impactOccurred?.("light");
    onMutateData((prev) => ({ ...prev, anonymous: next }));
    onNotify(next ? "Анонимный режим включён" : "Анонимный режим выключен");
    try {
      await apiFetch("/api/client/preferences", {
        method: "POST",
        body: JSON.stringify({ anonymous: next }),
      });
    } catch (e: any) {
      onMutateData((prev) => ({ ...prev, anonymous: !next }));
      onNotify(e.message);
    }
  }

  async function startOrder(category: "chat" | "tarot", adminId?: number, isDirect?: boolean) {
    if (submitting) return;
    setSubmitting(true);
    playBlip("success");
    (window as any).Telegram?.WebApp?.HapticFeedback?.impactOccurred?.("medium");
    try {
      const res = await apiFetch("/api/order", {
        method: "POST",
        body: JSON.stringify({ category, adminId, isDirect }),
      });
      onMutateData((prev) => ({ ...prev, activeOrder: res.order || prev.activeOrder }));
      onNotify("Заказ открыт — переходите в чат с ботом");
      await onReload(true);
    } catch (e: any) {
      onNotify(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFallback(action: "temp" | "wait") {
    if (!data.silentOffer || submitting) return;
    setSubmitting(true);
    playBlip("success");
    try {
      const res = await apiFetch("/api/fallback", {
        method: "POST",
        body: JSON.stringify({ action, orderId: data.silentOffer.orderId }),
      });
      onMutateData((prev) => ({ ...prev, silentOffer: null }));
      onNotify(action === "temp" ? `Подключён временный админ: ${res.tempAdminName}` : res.message);
      await onReload(true);
    } catch (e: any) {
      onNotify(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function submitRating() {
    const order = data.unratedOrder;
    if (!order) {
      onNotify("Сейчас нет завершённого диалога для оценки");
      return;
    }
    setSubmitting(true);
    playBlip("success");
    const ratings: Array<{ adminRole: "main" | "temp"; stars: number }> = [{ adminRole: "main", stars: starsMain }];
    if (order.temp_name) {
      ratings.push({ adminRole: "temp", stars: starsTemp });
    }
    try {
      await apiFetch("/api/rate", {
        method: "POST",
        body: JSON.stringify({ orderId: order.id, ratings }),
      });
      onMutateData((prev) => ({ ...prev, unratedOrder: null }));
      onNotify("Спасибо за оценку");
      const tg = (window as any).Telegram?.WebApp;
      if (tg?.close) {
        setTimeout(() => tg.close(), 450);
      } else {
        await onReload(true);
      }
    } catch (e: any) {
      onNotify(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  const filteredCatalog = (data.catalog || []).filter((a: any) => {
    if (a.onVacation) return false;
    if (filter === "all") return true;
    return a.category === filter;
  });

  const mainPin = (data.pinnedAdmins || []).find((p: any) => p.role === "main");
  const tempPins = (data.pinnedAdmins || []).filter((p: any) => p.role === "temp");

  const today = new Date();
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - today.getDay());
  const streakMap = new Map<string, string>((data.streak?.days || []).map((d: any) => [d.day_date, d.status]));
  const streakCount = Number(data.streak?.currentDays ?? 0);

  return (
    <div className="relative z-10 max-w-md mx-auto pb-24">
      {/* ВКЛАДКА 1: АДМИНЫ */}
      {tab === "admins" && (
        <div key="tab-admins" className="px-4 pt-3 space-y-4 m-in">
          <div className="flex items-center justify-between border-b border-[#303030] pb-2">
            <div role="tablist" aria-label="Категории" className="flex items-center gap-4 text-[15px]">
              {[
                { id: "all", label: "Все" },
                { id: "chat", label: "Общение" },
                { id: "tarot", label: "Таро" },
              ].map((f) => (
                <button
                  key={f.id}
                  role="tab"
                  aria-selected={filter === f.id}
                  onClick={() => {
                    playBlip("tap");
                    setFilter(f.id as any);
                  }}
                  className={`relative pb-2 font-bold transition-colors duration-200 ${
                    filter === f.id ? "text-white" : "text-[#a6a6a6]"
                  }`}
                >
                  {f.label}
                  {filter === f.id && (
                    <span className="absolute left-0 right-0 -bottom-[9px] h-[3px] bg-[#ff8a1f] rounded-[2px]" />
                  )}
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-pressed={anon}
              onClick={toggleAnon}
              className="opora-btn flex items-center gap-1.5 text-[14px] font-semibold text-white"
            >
              {anon ? <EyeOff className="w-4 h-4 text-[#ff8a1f]" /> : <Eye className="w-4 h-4 text-[#a6a6a6]" />}
              <span>Анонимно</span>
            </button>
          </div>

          {/* Активный диалог */}
          {data.activeOrder && (
            <div className="bg-[#161616] border border-[#ff8a1f] rounded-[8px] p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-[13px] font-bold text-[#ff8a1f]">
                  {data.activeOrder.status === "calling" || data.activeOrder.status === "queued"
                    ? "Ищем свободного админа..."
                    : data.activeOrder.status === "close_requested"
                    ? "Ожидаем закрытия диалога"
                    : `Идёт диалог${data.activeOrder.temp_name || data.activeOrder.main_name ? ` · ${data.activeOrder.temp_name || data.activeOrder.main_name}` : ""}`}
                </div>
                <div className="text-[13px] text-[#a6a6a6] mt-0.5">
                  Пишите в личку бота — сообщения уходят анонимно.
                </div>
              </div>
              <button
                onClick={() => (window as any).Telegram?.WebApp?.close?.()}
                className="opora-btn surface-orange bg-[#ff8a1f] text-black font-bold text-[13px] px-3.5 py-2.5 rounded-[8px] shrink-0"
              >
                В чат
              </button>
            </div>
          )}

          {/* Блок «Ваши админы» */}
          {mainPin && (
            <div className="bg-[#161616] border border-[#303030] rounded-[8px] p-3.5 space-y-3">
              <div className="text-[13px] text-[#a6a6a6]">Ваши админы</div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <AvatarSmiley src={mainPin.avatar_data_url} name={mainPin.name} size="md" rounded="card" />
                  <div>
                    <div className="font-bold text-[16px] leading-tight">{mainPin.name}</div>
                    <div className="text-[13px] text-[#a6a6a6]">
                      ваш админ · {mainPin.category === "tarot" ? "Таро" : "Общение"}
                    </div>
                  </div>
                </div>

                {data.silentOffer ? (
                  <span className="text-[13px] font-bold font-mono text-[#ff8a1f]">
                    молчит {data.silentOffer.hoursSilent} ч
                  </span>
                ) : (
                  <button
                    disabled={submitting}
                    onClick={() => startOrder(mainPin.category, Number(mainPin.admin_id), true)}
                    className="opora-btn surface-orange bg-[#ff8a1f] text-black text-[13px] font-extrabold px-4 py-2.5 rounded-[8px]"
                  >
                    Написать
                  </button>
                )}
              </div>

              {tempPins.map((tp: any) => (
                <div key={tp.admin_id} className="flex items-center justify-between gap-3 pt-2.5 border-t border-[#303030]">
                  <div className="flex items-center gap-3">
                    <AvatarSmiley src={tp.avatar_data_url} name={tp.name} size="sm" rounded="card" />
                    <div>
                      <div className="font-bold text-[14px]">{tp.name}</div>
                      <div className="text-[13px] text-[#ff8a1f]">
                        временный · {tp.category === "tarot" ? "Таро" : "Общение"}
                      </div>
                    </div>
                  </div>
                  <button
                    disabled={submitting}
                    onClick={() => startOrder(tp.category, Number(tp.admin_id), true)}
                    className="opora-btn bg-[#232323] text-white text-[13px] font-bold px-3.5 py-2 rounded-[8px]"
                  >
                    Написать
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Плоская оранжевая карточка подмены */}
          {data.silentOffer && (
            <div className="surface-orange -mx-4 bg-[#ff8a1f] text-black px-4 py-4 space-y-3">
              <div>
                <div className="opora-h1 text-[20px]">
                  {data.silentOffer.adminName} молчит {data.silentOffer.hoursSilent} ч
                </div>
                <p className="text-[14px] mt-1.5 leading-snug text-black">
                  Можно подождать или взять временного админа: ваш основной останется закреплённым.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  disabled={submitting}
                  onClick={() => handleFallback("temp")}
                  className="opora-btn bg-black text-white font-bold text-[14px] min-h-[50px] rounded-[8px]"
                >
                  Дать временного
                </button>
                <button
                  disabled={submitting}
                  onClick={() => handleFallback("wait")}
                  className="opora-btn border-2 border-black text-black font-bold text-[14px] min-h-[50px] rounded-[8px]"
                >
                  Подождать {data.silentOffer.adminName}
                </button>
              </div>
            </div>
          )}

          {/* Витрина админов */}
          {filteredCatalog.length === 0 ? (
            <div className="py-10 text-center text-[14px] text-[#a6a6a6]">
              Сейчас в этой категории нет свободных админов.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 pt-1">
              {filteredCatalog.map((adm: any) => (
                <button
                  key={adm.id}
                  disabled={submitting}
                  onClick={() => startOrder(adm.category, adm.id, false)}
                  className="opora-btn text-left space-y-2"
                >
                  <div className="relative">
                    <AvatarSmiley src={adm.avatarUrl} name={adm.name} size="card" rounded="card" />
                    <span className="absolute bottom-2 right-2 bg-black text-white font-mono tabular-nums text-[12px] font-bold px-2 py-0.5 rounded-[6px] border border-[#303030]">
                      {adm.load} из {adm.maxClients}
                    </span>
                  </div>
                  <div>
                    <div className="flex items-center gap-1 font-bold text-[15px]">
                      <span>{adm.name}</span>
                      <BadgeCheck className="w-4 h-4 text-[#ff8a1f] fill-[#ff8a1f] stroke-black" />
                    </div>
                    <div className="flex items-center justify-between text-[13px] text-[#a6a6a6] mt-0.5">
                      <span>{adm.category === "tarot" ? "Таро" : "Общение"}</span>
                      <span className="flex items-center gap-0.5 text-white font-mono tabular-nums font-bold">
                        <Star className="w-3.5 h-3.5 text-[#ff8a1f] fill-[#ff8a1f]" />
                        {Number(adm.rating).toFixed(1).replace(".", ",")}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ВКЛАДКА 2: ОЦЕНКА */}
      {tab === "rate" && (
        <div key="tab-rate" className="px-4 pt-3 text-center space-y-4 m-in">
          <AvatarSmiley
            src={data.unratedOrder?.main_avatar}
            name={data.unratedOrder?.main_name || mainPin?.name || "Админ"}
            size="hero"
            rounded="card"
          />

          <div className="space-y-1.5">
            <div className="text-[14px] font-bold text-[#a6a6a6]">
              {data.unratedOrder?.main_name || mainPin?.name || "Ваш собеседник"}
            </div>
            <h1 className="opora-h1 text-[30px]">
              Как прошло
              <br />
              общение?
            </h1>
          </div>

          <div role="radiogroup" aria-label="Оценка общения" className="flex items-start justify-center gap-1.5 pt-1">
            {[1, 2, 3, 4, 5].map((n, idx) => (
              <DrippingStar
                key={n}
                index={idx}
                filled={n <= starsMain}
                waveKey={waveKey}
                size="lg"
                onClick={() => {
                  playBlip("star");
                  (window as any).Telegram?.WebApp?.HapticFeedback?.impactOccurred?.("medium");
                  setStarsMain(n);
                  setWaveKey((k) => k + 1);
                }}
              />
            ))}
          </div>

          <div key={starsMain} aria-live="polite" className="text-[16px] font-bold m-in-fast">
            {STAR_CAPTIONS[starsMain]}
          </div>

          {data.unratedOrder?.temp_name && (
            <div className="bg-[#161616] border border-[#303030] rounded-[8px] p-4 space-y-2">
              <div className="text-[13px] text-[#a6a6a6]">
                Временный админ на подмене: <strong className="text-white">{data.unratedOrder.temp_name}</strong>
              </div>
              <div className="flex items-start justify-center gap-1">
                {[1, 2, 3, 4, 5].map((n, idx) => (
                  <DrippingStar
                    key={n}
                    index={idx}
                    filled={n <= starsTemp}
                    waveKey={waveKey}
                    size="md"
                    onClick={() => {
                      playBlip("star");
                      setStarsTemp(n);
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          <button
            disabled={submitting}
            onClick={submitRating}
            className="opora-btn surface-orange w-full bg-[#ff8a1f] text-black font-black text-[16px] min-h-[52px] rounded-[8px]"
          >
            {submitting ? "Отправляем..." : "ОК"}
          </button>
        </div>
      )}

      {/* ВКЛАДКА 3: ОГОНЁК */}
      {tab === "streak" && (
        <div key="tab-streak" className="px-4 pt-4 space-y-6 m-in">
          <div className="flex flex-col items-center text-center">
            {/* 3 плоских слоя пламени; при 0 дней — погашенный (grayscale + brightness 0.5, без анимации) */}
            <svg
              viewBox="0 0 120 140"
              className={`w-24 h-28 overflow-visible ${streakCount === 0 ? "flame-extinguished" : ""}`}
            >
              <path
                d="M64 6 C100 45, 115 88, 86 122 C60 142, 22 126, 20 88 C18 62, 38 44, 42 26 C46 44, 58 28, 64 6 Z"
                fill="#d95800"
                className="flame-layer-1"
              />
              <path
                d="M62 42 C82 68, 90 95, 74 118 C58 132, 38 120, 38 96 C38 76, 52 60, 62 42 Z"
                fill="#ff8a1f"
                className="flame-layer-2"
              />
              <path
                d="M60 76 C70 90, 72 108, 60 120 C48 112, 48 94, 60 76 Z"
                fill="#fff2cc"
                className="flame-layer-3"
              />
            </svg>

            <div className="flex items-baseline gap-2 mt-2">
              <span className="opora-h1 text-[52px] font-mono tabular-nums">{streakCount}</span>
              <span className="opora-h1 text-[22px]">
                {pluralRu(streakCount, "день", "дня", "дней")} подряд
              </span>
            </div>
            <div className="text-[14px] text-[#a6a6a6] mt-1">
              {data.streak ? `Вы и ${data.streak.adminName}` : "Начните диалог, чтобы зажечь огонёк"}
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {WEEK_DAYS.map((day, idx) => {
              const d = new Date(weekStart);
              d.setDate(weekStart.getDate() + idx);
              const dateKey = d.toISOString().slice(0, 10);
              const st = streakMap.get(dateKey);
              const isToday = idx === today.getDay();
              return (
                <div key={day} className="flex flex-col items-center gap-1.5">
                  <div
                    className={`w-10 h-10 rounded-[8px] flex items-center justify-center ${
                      isToday ? "border-2 border-[#ff8a1f] bg-black" : "bg-[#161616]"
                    }`}
                  >
                    {st === "paused" ? (
                      <Snowflake className="w-4 h-4 text-white" />
                    ) : st === "active" ? (
                      <Flame className="w-5 h-5 text-[#ff8a1f] fill-[#ff8a1f]" />
                    ) : null}
                  </div>
                  <span className="text-[13px] text-[#a6a6a6]">{day}</span>
                </div>
              );
            })}
          </div>

          <div className="divide-y divide-[#303030]">
            {[
              { days: 3, title: "Ранний созыв", desc: "Заказ уходит админам первым в очереди" },
              { days: 7, title: "Свой админ", desc: "Можно выбрать собеседника, даже когда включён общий созыв" },
              { days: 14, title: "Карта дня", desc: "Одна карта от админа таро бесплатно" },
              { days: 30, title: "Наушники для Капли", desc: "Редкая вещь питомцу и золотая тема в группе" },
            ].map((reward) => {
              const unlocked = streakCount >= reward.days;
              return (
                <div key={reward.days} className="py-3 flex items-start gap-3">
                  <div
                    className={`w-8 h-8 rounded-[6px] shrink-0 flex items-center justify-center font-bold font-mono text-[13px] ${
                      unlocked ? "bg-[#ff8a1f] text-black reward-badge-on" : "bg-[#232323] text-[#a6a6a6]"
                    }`}
                  >
                    {unlocked ? <Check className="w-4 h-4 stroke-[3]" /> : reward.days}
                  </div>
                  <div>
                    <div className="font-bold text-[15px]">{reward.title}</div>
                    <div className="text-[13px] text-[#a6a6a6] mt-0.5">{reward.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            disabled={submitting}
            onClick={() => startOrder(mainPin?.category || "chat", mainPin ? Number(mainPin.admin_id) : undefined, Boolean(mainPin))}
            className="opora-btn surface-orange w-full bg-[#ff8a1f] text-black font-black min-h-[52px] rounded-[8px]"
          >
            Написать и продлить
          </button>

          <div className="text-center text-[13px] text-[#a6a6a6] font-mono tabular-nums">
            Пауз в запасе: {data.streak?.pausesLeft ?? 1}
          </div>
        </div>
      )}

      {/* ВКЛАДКА 4: КАПЛЯ */}
      {tab === "pet" && (
        <PetView
          pet={data.pet}
          onNotify={onNotify}
          onCare={async (petId, action) => {
            const res = await apiFetch("/api/pet", { method: "POST", body: JSON.stringify({ petId, action }) });
            if (res.pet) onMutateData((prev) => ({ ...prev, pet: res.pet }));
          }}
        />
      )}

      <BottomNav
        activeId={tab}
        onChange={setTab}
        items={[
          { id: "admins", label: "Админы", icon: <Home className="w-5 h-5" /> },
          { id: "rate", label: "Оценка", icon: <Star className="w-5 h-5" />, badge: data.unratedOrder ? 1 : 0 },
          { id: "streak", label: "Огонёк", icon: <Flame className="w-5 h-5" /> },
          { id: "pet", label: "Капля", icon: <Droplet className="w-5 h-5" /> },
        ]}
      />
    </div>
  );
}
