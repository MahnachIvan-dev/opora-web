"use client";

import { useState } from "react";
import { Home, Star, Flame, Droplet, EyeOff, Eye, BadgeCheck, Snowflake, Check } from "lucide-react";
import { BottomNav } from "./BottomNav";
import { AvatarSmiley } from "./AvatarSmiley";
import { PetView } from "./PetView";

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
  onReload,
}: {
  data: any;
  initialTab?: string;
  apiFetch: (path: string, init?: RequestInit) => Promise<any>;
  onReload: () => Promise<void>;
}) {
  const [tab, setTab] = useState(initialTab || "admins");
  const [filter, setFilter] = useState<"all" | "chat" | "tarot">("all");
  const [anon, setAnon] = useState<boolean>(Boolean(data.anonymous));
  const [starsMain, setStarsMain] = useState<number>(5);
  const [starsTemp, setStarsTemp] = useState<number>(5);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

  async function toggleAnon() {
    const next = !anon;
    setAnon(next);
    await apiFetch("/api/client/preferences", {
      method: "POST",
      body: JSON.stringify({ anonymous: next }),
    });
  }

  async function startOrder(category: "chat" | "tarot", adminId?: number, isDirect?: boolean) {
    try {
      await apiFetch("/api/order", {
        method: "POST",
        body: JSON.stringify({ category, adminId, isDirect }),
      });
      showToast("Заказ открыт! Перейдите в чат с ботом.");
      await onReload();
    } catch (e: any) {
      showToast(e.message);
    }
  }

  async function handleFallback(action: "temp" | "wait") {
    if (!data.silentOffer) return;
    try {
      const res = await apiFetch("/api/fallback", {
        method: "POST",
        body: JSON.stringify({ action, orderId: data.silentOffer.orderId }),
      });
      showToast(action === "temp" ? `Подключён временный админ: ${res.tempAdminName}` : res.message);
      await onReload();
    } catch (e: any) {
      showToast(e.message);
    }
  }

  async function submitRating() {
    const order = data.unratedOrder;
    if (!order) {
      showToast("Нет завершённого диалога для оценки");
      return;
    }
    const ratings: Array<{ adminRole: "main" | "temp"; stars: number }> = [
      { adminRole: "main", stars: starsMain },
    ];
    if (order.temp_name) {
      ratings.push({ adminRole: "temp", stars: starsTemp });
    }
    try {
      await apiFetch("/api/rate", {
        method: "POST",
        body: JSON.stringify({ orderId: order.id, ratings }),
      });
      showToast("Спасибо за оценку!");
      const tg = (window as any).Telegram?.WebApp;
      if (tg?.close) {
        setTimeout(() => tg.close(), 400);
      } else {
        await onReload();
      }
    } catch (e: any) {
      showToast(e.message);
    }
  }

  const filteredCatalog = (data.catalog || []).filter((a: any) => {
    if (a.onVacation) return false;
    if (filter === "all") return true;
    return a.category === filter;
  });

  const mainPin = (data.pinnedAdmins || []).find((p: any) => p.role === "main");
  const tempPins = (data.pinnedAdmins || []).filter((p: any) => p.role === "temp");

  return (
    <div className="relative z-10 max-w-md mx-auto pb-24">
      {toast && (
        <div className="fixed top-14 left-4 right-4 z-50 max-w-md mx-auto bg-[#ff8a1f] text-black font-semibold text-sm px-4 py-2.5 rounded-[8px] shadow-lg">
          {toast}
        </div>
      )}

      {/* ВКЛАДКА 1: АДМИНЫ */}
      {tab === "admins" && (
        <div className="px-4 space-y-4">
          {/* Фильтры + Анонимно */}
          <div className="flex items-center justify-between border-b border-[#1f1f1f] pb-2">
            <div className="flex items-center gap-5 text-[15px]">
              {[
                { id: "all", label: "Все" },
                { id: "chat", label: "Общение" },
                { id: "tarot", label: "Таро" },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id as any)}
                  className={`relative pb-2 font-semibold transition-colors ${
                    filter === f.id ? "text-white" : "text-neutral-500"
                  }`}
                >
                  {f.label}
                  {filter === f.id && (
                    <span className="absolute left-0 right-0 -bottom-[9px] h-[3px] bg-[#ff8a1f] rounded-full" />
                  )}
                </button>
              ))}
            </div>

            <button
              onClick={toggleAnon}
              className="flex items-center gap-1.5 text-sm font-medium text-white"
            >
              {anon ? (
                <EyeOff className="w-4 h-4 text-[#ff8a1f]" />
              ) : (
                <Eye className="w-4 h-4 text-neutral-500" />
              )}
              <span>Анонимно</span>
            </button>
          </div>

          {/* Блок «Ваши админы» (основной + до двух временных) */}
          {mainPin && (
            <div className="bg-[#141414] border border-[#222] rounded-[8px] p-3.5 space-y-3">
              <div className="text-xs text-neutral-400">Ваши админы</div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <AvatarSmiley src={mainPin.avatar_data_url} name={mainPin.name} size="md" rounded="card" />
                  <div>
                    <div className="font-bold text-base leading-tight">{mainPin.name}</div>
                    <div className="text-xs text-neutral-400">
                      ваш админ · {mainPin.category === "tarot" ? "Таро" : "Общение"}
                    </div>
                  </div>
                </div>

                {data.silentOffer ? (
                  <span className="text-xs font-semibold text-[#ff8a1f]">
                    молчит {data.silentOffer.hoursSilent} ч
                  </span>
                ) : (
                  <button
                    onClick={() => startOrder(mainPin.category, Number(mainPin.admin_id), true)}
                    className="bg-[#ff8a1f] text-black text-xs font-bold px-3.5 py-2 rounded-[6px]"
                  >
                    Написать
                  </button>
                )}
              </div>

              {tempPins.map((tp: any) => (
                <div key={tp.admin_id} className="flex items-center justify-between gap-3 pt-2 border-t border-[#222]">
                  <div className="flex items-center gap-3">
                    <AvatarSmiley src={tp.avatar_data_url} name={tp.name} size="sm" rounded="card" />
                    <div>
                      <div className="font-semibold text-sm">{tp.name}</div>
                      <div className="text-xs text-[#ff8a1f]">временный · {tp.category === "tarot" ? "Таро" : "Общение"}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => startOrder(tp.category, Number(tp.admin_id), true)}
                    className="bg-[#222] text-white text-xs font-semibold px-3 py-1.5 rounded-[6px]"
                  >
                    Написать
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Оранжевая карточка подмены (как на скриншоте) */}
          {data.silentOffer && (
            <div className="-mx-4 bg-[#ff8a1f] text-black px-4 py-4 space-y-3">
              <div>
                <div className="font-extrabold text-lg leading-tight">
                  {data.silentOffer.adminName} молчит {data.silentOffer.hoursSilent} ч
                </div>
                <p className="text-sm mt-1 leading-snug text-black/85">
                  Можно подождать или взять временного админа: ваш основной останется закреплённым.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => handleFallback("temp")}
                  className="bg-black text-white font-bold text-sm py-3 rounded-[8px]"
                >
                  Дать временного
                </button>
                <button
                  onClick={() => handleFallback("wait")}
                  className="border border-black text-black font-bold text-sm py-3 rounded-[8px]"
                >
                  Подождать {data.silentOffer.adminName}
                </button>
              </div>
            </div>
          )}

          {/* Витрина админов (2 колонки) */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            {filteredCatalog.map((adm: any) => (
              <button
                key={adm.id}
                onClick={() => startOrder(adm.category, adm.id, false)}
                className="text-left group space-y-2"
              >
                <div className="relative">
                  <AvatarSmiley src={adm.avatarUrl} name={adm.name} size="card" rounded="card" />
                  <span className="absolute bottom-2 right-2 bg-black/80 text-white text-xs font-semibold px-2 py-0.5 rounded-[6px]">
                    {adm.load} из {adm.maxClients}
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-1 font-bold text-[15px]">
                    <span>{adm.name}</span>
                    <BadgeCheck className="w-4 h-4 text-[#ff8a1f] fill-[#ff8a1f] stroke-black" />
                  </div>
                  <div className="flex items-center justify-between text-xs text-neutral-400 mt-0.5">
                    <span>{adm.category === "tarot" ? "Таро" : "Общение"}</span>
                    <span className="flex items-center gap-0.5 text-neutral-200 font-semibold">
                      <Star className="w-3.5 h-3.5 text-[#ff8a1f] fill-[#ff8a1f]" />
                      {Number(adm.rating).toFixed(1).replace(".", ",")}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ВКЛАДКА 2: ОЦЕНКА */}
      {tab === "rate" && (
        <div className="px-4 pt-2 text-center space-y-5">
          <AvatarSmiley
            src={data.unratedOrder?.main_avatar}
            name={data.unratedOrder?.main_name || mainPin?.name || "Админ"}
            size="hero"
            rounded="card"
          />

          <div className="space-y-1">
            <div className="text-sm font-bold text-neutral-300">
              {data.unratedOrder?.main_name || mainPin?.name || "Ваш собеседник"}
            </div>
            <h1 className="text-3xl font-extrabold leading-tight">
              Как прошло
              <br />
              общение?
            </h1>
          </div>

          {/* 5 звёзд для основного */}
          <div className="flex items-center justify-center gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} onClick={() => setStarsMain(n)} className="active:scale-90 transition">
                <Star
                  className={`w-12 h-12 ${
                    n <= starsMain ? "text-[#ff8a1f] fill-[#ff8a1f]" : "text-neutral-700"
                  }`}
                />
              </button>
            ))}
          </div>

          <div className="text-base font-bold">{STAR_CAPTIONS[starsMain]}</div>

          {/* Если вели вдвоём — отдельный блок оценки временного админа */}
          {data.unratedOrder?.temp_name && (
            <div className="bg-[#141414] border border-[#242424] rounded-[8px] p-4 space-y-2">
              <div className="text-xs text-neutral-400">
                Временный админ на подмене: <strong className="text-white">{data.unratedOrder.temp_name}</strong>
              </div>
              <div className="flex items-center justify-center gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} onClick={() => setStarsTemp(n)}>
                    <Star
                      className={`w-8 h-8 ${
                        n <= starsTemp ? "text-[#ff8a1f] fill-[#ff8a1f]" : "text-neutral-700"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={submitRating}
            className="w-full bg-[#ff8a1f] text-black font-extrabold text-base py-3.5 rounded-[8px] active:scale-[0.99] transition"
          >
            ОК
          </button>
        </div>
      )}

      {/* ВКЛАДКА 3: ОГОНЁК */}
      {tab === "streak" && (
        <div className="px-4 pt-4 space-y-6">
          <div className="flex flex-col items-center text-center">
            <svg viewBox="0 0 120 140" className="w-24 h-28">
              <path d="M64 6 C100 45, 115 88, 86 122 C60 142, 22 126, 20 88 C18 62, 38 44, 42 26 C46 44, 58 28, 64 6 Z" fill="#ff5e00" />
              <path d="M62 42 C82 68, 90 95, 74 118 C58 132, 38 120, 38 96 C38 76, 52 60, 62 42 Z" fill="#ff991f" />
              <path d="M60 76 C70 90, 72 108, 60 120 C48 112, 48 94, 60 76 Z" fill="#fff4d2" />
            </svg>

            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-5xl font-black tracking-tight">{data.streak?.currentDays ?? 0}</span>
              <span className="text-xl font-extrabold">дней подряд</span>
            </div>
            <div className="text-sm text-neutral-400 mt-1">
              {data.streak ? `Вы и ${data.streak.adminName}` : "Начните диалог, чтобы зажечь огонёк"}
            </div>
          </div>

          {/* 7 дней недели */}
          <div className="grid grid-cols-7 gap-1.5">
            {WEEK_DAYS.map((day, idx) => {
              const record = data.streak?.days?.[idx];
              const isToday = idx === new Date().getDay();
              return (
                <div key={day} className="flex flex-col items-center gap-1.5">
                  <div
                    className={`w-10 h-10 rounded-[8px] flex items-center justify-center ${
                      isToday
                        ? "border-2 border-[#ff8a1f] bg-black"
                        : "bg-[#161616]"
                    }`}
                  >
                    {record?.status === "paused" ? (
                      <Snowflake className="w-4 h-4 text-neutral-300" />
                    ) : record?.status === "active" ? (
                      <Flame className="w-5 h-5 text-[#ff8a1f] fill-[#ff8a1f]" />
                    ) : null}
                  </div>
                  <span className="text-xs text-neutral-400">{day}</span>
                </div>
              );
            })}
          </div>

          {/* Награды */}
          <div className="divide-y divide-[#1d1d1d]">
            {[
              { days: 3, title: "Ранний созыв", desc: "Заказ уходит админам первым в очереди" },
              { days: 7, title: "Свой админ", desc: "Можно выбрать собеседника, даже когда включён общий созыв" },
              { days: 14, title: "Карта дня", desc: "Одна карта от админа таро бесплатно" },
              { days: 30, title: "Наушники для Капли", desc: "Редкая вещь питомцу и золотая тема в группе" },
            ].map((reward) => {
              const unlocked = (data.streak?.currentDays ?? 0) >= reward.days;
              return (
                <div key={reward.days} className="py-3 flex items-start gap-3">
                  <div
                    className={`w-8 h-8 rounded-[6px] shrink-0 flex items-center justify-center font-bold text-xs ${
                      unlocked ? "bg-[#ff8a1f] text-black" : "bg-[#1d1d1d] text-neutral-400"
                    }`}
                  >
                    {unlocked ? <Check className="w-4 h-4 stroke-[3]" /> : reward.days}
                  </div>
                  <div>
                    <div className="font-bold text-sm">{reward.title}</div>
                    <div className="text-xs text-neutral-400 mt-0.5">{reward.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            onClick={() => startOrder(mainPin?.category || "chat", mainPin ? Number(mainPin.admin_id) : undefined, Boolean(mainPin))}
            className="w-full bg-[#ff8a1f] text-black font-extrabold py-3.5 rounded-[8px]"
          >
            Написать и продлить
          </button>

          <div className="text-center text-xs text-neutral-400">
            Пауз в запасе: {data.streak?.pausesLeft ?? 1}
          </div>
        </div>
      )}

      {/* ВКЛАДКА 4: КАПЛЯ */}
      {tab === "pet" && (
        <PetView
          pet={data.pet}
          onCare={async (petId, action) => {
            await apiFetch("/api/pet", { method: "POST", body: JSON.stringify({ petId, action }) });
            await onReload();
          }}
        />
      )}

      <BottomNav
        activeId={tab}
        onChange={setTab}
        items={[
          { id: "admins", label: "Админы", icon: <Home className="w-5 h-5" /> },
          { id: "rate", label: "Оценка", icon: <Star className="w-5 h-5" /> },
          { id: "streak", label: "Огонёк", icon: <Flame className="w-5 h-5" /> },
          { id: "pet", label: "Капля", icon: <Droplet className="w-5 h-5" /> },
        ]}
      />
    </div>
  );
}
