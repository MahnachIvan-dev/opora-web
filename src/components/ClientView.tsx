"use client";

import { useState } from "react";
import { Home, Star, Flame, Droplet, BadgeCheck, Snowflake, Check } from "lucide-react";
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
  tab,
  onTabChange,
  apiFetch,
  onMutateData,
  onReload,
  onNotify,
}: {
  data: any;
  tab: string;
  onTabChange: (t: string) => void;
  apiFetch: (path: string, init?: RequestInit) => Promise<any>;
  onMutateData: (updater: (prev: any) => any) => void;
  onReload: (silent?: boolean) => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [filter, setFilter] = useState<"all" | "chat" | "tarot">("all");
  const [starsMain, setStarsMain] = useState<number>(5);
  const [starsTemp, setStarsTemp] = useState<number>(5);
  const [waveKey, setWaveKey] = useState<number>(1);
  const [submitting, setSubmitting] = useState<boolean>(false);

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
      onNotify(res.switched ? "Активный чат переключён на этого админа" : "Вызов отправлен — переходите в чат с ботом");
      await onReload(true);
    } catch (e: any) {
      onNotify(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function switchActiveOrder(orderId: number, adminName: string) {
    playBlip("toggle");
    onMutateData((prev) => ({ ...prev, activeOrderId: orderId }));
    try {
      await apiFetch("/api/chats/switch", {
        method: "POST",
        body: JSON.stringify({ orderId }),
      });
      onNotify(`Активный чат в боте: ${adminName}`);
      await onReload(true);
    } catch (e: any) {
      onNotify(e.message);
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

  const pinnedAdmins: any[] = data.pinnedAdmins || [];
  const activeOrders: any[] = data.activeOrders || (data.activeOrder ? [data.activeOrder] : []);
  const activeOrderId: number | null = data.activeOrderId ?? activeOrders[0]?.id ?? null;

  const today = new Date();
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - today.getDay());
  const streakMap = new Map<string, string>((data.streak?.days || []).map((d: any) => [d.day_date, d.status]));
  const streakCount = Number(data.streak?.currentDays ?? 0);

  return (
    <div className="relative z-10 max-w-md mx-auto pb-24">
      {/* ВКЛАДКА 1: АДМИНЫ (без переключателя анонимности!) */}
      {tab === "admins" && (
        <div key="tab-admins" className="px-4 pt-3 space-y-4 m-in">
          <div className="flex items-center justify-between border-b border-[#303030] pb-2">
            <div role="tablist" aria-label="Категории" className="flex items-center gap-5 text-[15px]">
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

            {data.callMode === "choose" && (
              <span className="text-[12px] font-bold text-[#ff8a1f]">Выбор по тегу</span>
            )}
          </div>

          {/* Все активные диалоги ПЗ (можно общаться с несколькими админами одновременно!) */}
          {activeOrders.length > 0 && (
            <div className="bg-[#161616] border border-[#ff8a1f] rounded-[10px] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-extrabold text-[#ff8a1f] uppercase tracking-wider">
                  Активные диалоги ({activeOrders.length})
                </span>
                <button
                  onClick={() => (window as any).Telegram?.WebApp?.close?.()}
                  className="opora-btn text-[12px] font-bold text-white bg-[#232323] px-2.5 py-1 rounded-[6px]"
                >
                  В чат бота
                </button>
              </div>

              <div className="space-y-2">
                {activeOrders.map((ord: any) => {
                  const isCurrent = Number(ord.id) === Number(activeOrderId);
                  const name = ord.temp_name || ord.main_name || "Поиск админа...";
                  return (
                    <div
                      key={ord.id}
                      className={`flex items-center justify-between gap-2 p-2.5 rounded-[8px] border ${
                        isCurrent ? "bg-black border-[#ff8a1f]" : "bg-[#1d1d1d] border-[#303030]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[14px] font-bold truncate flex items-center gap-1.5">
                          {isCurrent && <span className="w-2 h-2 rounded-full bg-[#ff8a1f] shrink-0" />}
                          <span>{name}</span>
                          <span className="text-[12px] font-normal text-[#a6a6a6]">
                            · {ord.category === "tarot" ? "Таро" : "Общение"}
                          </span>
                        </div>
                        <div className="text-[12px] text-[#a6a6a6]">
                          {ord.status === "calling" || ord.status === "queued"
                            ? "Зовём админа..."
                            : ord.status === "change_requested"
                            ? "Запрошена смена админа"
                            : ord.status === "close_requested"
                            ? "Запрошено закрытие"
                            : isCurrent
                            ? "Пишете сейчас сюда"
                            : "Открыт параллельно"}
                        </div>
                      </div>

                      {!isCurrent && (
                        <button
                          onClick={() => switchActiveOrder(Number(ord.id), name)}
                          className="opora-btn surface-orange bg-[#ff8a1f] text-black font-extrabold text-[12px] px-3 py-1.5 rounded-[6px] shrink-0"
                        >
                          Писать
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Блок «Ваши админы» — все закреплённые админы ПЗ (можно писать любому, не отказываясь от других!) */}
          {pinnedAdmins.length > 0 && (
            <div className="bg-[#161616] border border-[#303030] rounded-[10px] p-3.5 space-y-3">
              <div className="text-[13px] text-[#a6a6a6]">
                Ваши админы ({pinnedAdmins.length}) — можно общаться с каждым
              </div>

              <div className="divide-y divide-[#262626]">
                {pinnedAdmins.map((pin: any) => (
                  <div key={pin.admin_id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <AvatarSmiley src={pin.avatar_data_url} name={pin.name} size="md" rounded="card" />
                      <div>
                        <div className="font-bold text-[15px] leading-tight">{pin.name}</div>
                        <div className="text-[12px] text-[#a6a6a6]">
                          {pin.role === "temp" ? "временный" : "ваш админ"} ·{" "}
                          {pin.category === "tarot" ? "Таро" : "Общение"}
                          {pin.tag && data.callMode === "choose" ? ` · ${pin.tag}` : ""}
                        </div>
                      </div>
                    </div>

                    <button
                      disabled={submitting}
                      onClick={() => startOrder(pin.category, Number(pin.admin_id), true)}
                      className="opora-btn surface-orange bg-[#ff8a1f] text-black text-[13px] font-extrabold px-3.5 py-2 rounded-[8px] shrink-0"
                    >
                      Написать
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Карточка подмены */}
          {data.silentOffer && (
            <div className="surface-orange -mx-4 bg-[#ff8a1f] text-black px-4 py-4 space-y-3">
              <div>
                <div className="opora-h1 text-[20px]">
                  {data.silentOffer.adminName} молчит {data.silentOffer.hoursSilent} ч
                </div>
                <p className="text-[14px] mt-1.5 leading-snug text-black">
                  Можно подождать или взять временного админа: ваши текущие админы останутся закреплёнными.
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
                    {adm.tag && (
                      <div className="text-[12px] font-mono text-[#ff8a1f] truncate">{adm.tag}</div>
                    )}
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
            name={data.unratedOrder?.main_name || pinnedAdmins[0]?.name || "Админ"}
            size="hero"
            rounded="card"
          />

          <div className="space-y-1.5">
            <div className="text-[14px] font-bold text-[#a6a6a6]">
              {data.unratedOrder?.main_name || pinnedAdmins[0]?.name || "Ваш собеседник"}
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
              { days: 30, title: "Наушники для Опорыша", desc: "Редкая вещь питомцу и золотая тема в группе" },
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
            onClick={() =>
              startOrder(
                pinnedAdmins[0]?.category || "chat",
                pinnedAdmins[0] ? Number(pinnedAdmins[0].admin_id) : undefined,
                Boolean(pinnedAdmins[0])
              )
            }
            className="opora-btn surface-orange w-full bg-[#ff8a1f] text-black font-black min-h-[52px] rounded-[8px]"
          >
            Написать и продлить
          </button>

          <div className="text-center text-[13px] text-[#a6a6a6] font-mono tabular-nums">
            Пауз в запасе: {data.streak?.pausesLeft ?? 1}
          </div>
        </div>
      )}

      {/* ВКЛАДКА 4: ОПОРЫШ (совместный с админом по коду!) */}
      {tab === "pet" && (
        <PetView
          pets={data.clientPets ?? data.pets ?? []}
          streakDays={streakCount}
          onNotify={onNotify}
          onCustomize={async (petId, patch) => {
            onMutateData((prev) => ({
              ...prev,
              pets: (prev.pets || []).map((p: any) => (p.id === petId ? { ...p, ...patch } : p)),
              clientPets: (prev.clientPets || []).map((p: any) => (p.id === petId ? { ...p, ...patch } : p)),
              staffPets: (prev.staffPets || []).map((p: any) => (p.id === petId ? { ...p, ...patch } : p)),
            }));
            try {
              await apiFetch("/api/pet", {
                method: "PATCH",
                body: JSON.stringify({ petId, ...patch }),
              });
              onNotify("Имя и цвет Опорыша сохранены");
            } catch (e: any) {
              onNotify(e.message);
              await onReload(true);
            }
          }}
          onCare={async (petId, action) => {
            try {
              const res = await apiFetch("/api/pet", { method: "POST", body: JSON.stringify({ petId, action }) });
              if (res.pet) {
                onMutateData((prev) => ({
                  ...prev,
                  pets: (prev.pets || []).map((p: any) => (p.id === petId ? { ...p, ...res.pet } : p)),
                  clientPets: (prev.clientPets || []).map((p: any) => (p.id === petId ? { ...p, ...res.pet } : p)),
                  staffPets: (prev.staffPets || []).map((p: any) => (p.id === petId ? { ...p, ...res.pet } : p)),
                }));
              }
            } catch (e: any) {
              onNotify(e.message);
            }
          }}
          onJoinByCode={async (code) => {
            try {
              await apiFetch("/api/pet/join", { method: "POST", body: JSON.stringify({ code }) });
              onNotify("Вы стали со-родителем Опорыша!");
              await onReload(true);
              return true;
            } catch (e: any) {
              onNotify(e.message);
              return false;
            }
          }}
        />
      )}

      <BottomNav
        activeId={tab}
        onChange={onTabChange}
        items={[
          { id: "admins", label: "Админы", icon: <Home className="w-5 h-5" /> },
          { id: "rate", label: "Оценка", icon: <Star className="w-5 h-5" />, badge: data.unratedOrder ? 1 : 0 },
          { id: "streak", label: "Огонёк", icon: <Flame className="w-5 h-5" /> },
          { id: "pet", label: "Опорыш", icon: <Droplet className="w-5 h-5" /> },
        ]}
      />
    </div>
  );
}
