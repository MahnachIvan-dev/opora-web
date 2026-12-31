"use client";

import { useState } from "react";
import { MessageSquare, Calendar, Droplet, User, Camera, Star, RotateCcw } from "lucide-react";
import { BottomNav } from "./BottomNav";
import { AvatarSmiley } from "./AvatarSmiley";
import { PetView } from "./PetView";
import { playBlip } from "@/lib/sound";
import { pluralRu } from "@/lib/plural";

const MONTHS_RU = [
  "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
  "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь",
];

function processAvatarToBwSmiley(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const size = 320;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d")!;

      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.filter = "grayscale(100%) contrast(120%)";
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      ctx.filter = "none";

      ctx.strokeStyle = "#ff8a1f";
      ctx.fillStyle = "#ff8a1f";
      ctx.lineWidth = 14;
      ctx.lineCap = "round";

      ctx.beginPath();
      ctx.arc(size / 2, size / 2 - 6, 86, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(size / 2 - 28, size / 2 - 22, 10, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(size / 2 + 28, size / 2 - 22, 10, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(size / 2, size / 2 - 2, 46, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();

      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(size / 2 - 16, size / 2 + 78);
      ctx.lineTo(size / 2 - 16, size / 2 + 122);
      ctx.moveTo(size / 2 + 4, size / 2 + 80);
      ctx.lineTo(size / 2 + 4, size / 2 + 108);
      ctx.moveTo(size / 2 + 26, size / 2 + 74);
      ctx.lineTo(size / 2 + 26, size / 2 + 114);
      ctx.stroke();

      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export function AdminView({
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
  const [monthOffset, setMonthOffset] = useState<0 | 1>(0);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);

  const chats = data.adminData?.chats || [];
  const profile = data.adminData?.profile;
  const maxClients = profile?.maxClients ?? 2;
  const urgentCount = chats.filter((c: any) => c.status === "close_requested" || c.status === "change_requested").length;

  async function handleChatAction(orderId: number, action: "close" | "keep" | "return" | "approve_change") {
    playBlip(action === "close" || action === "approve_change" ? "success" : "tap");
    (window as any).Telegram?.WebApp?.HapticFeedback?.impactOccurred?.("medium");
    onMutateData((prev) => {
      if (!prev.adminData) return prev;
      const nextChats =
        action === "keep"
          ? prev.adminData.chats.map((c: any) => (c.id === orderId ? { ...c, status: "active" } : c))
          : prev.adminData.chats.filter((c: any) => c.id !== orderId);
      return { ...prev, adminData: { ...prev.adminData, chats: nextChats } };
    });

    try {
      await apiFetch("/api/close", { method: "POST", body: JSON.stringify({ orderId, action }) });
      onNotify(
        action === "close"
          ? "Диалог закрыт"
          : action === "approve_change"
          ? "Смена админа одобрена — заказ ушёл в созыв"
          : action === "return"
          ? "Заказ возвращён в созыв"
          : "Диалог оставлен открытым"
      );
      await onReload(true);
    } catch (e: any) {
      onNotify(e.message);
      await onReload(true);
    }
  }

  const now = new Date();
  const viewDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDow = (viewDate.getDay() + 6) % 7;
  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;

  const existingMonthVac = (data.adminData?.vacations || []).filter((v: any) => v.date.startsWith(monthPrefix));
  const limit =
    monthOffset === 0
      ? data.adminData?.vacationLimits?.currentMonth ?? 7
      : data.adminData?.vacationLimits?.nextMonth ?? 7;

  function toggleDate(dStr: string) {
    playBlip("tap");
    (window as any).Telegram?.WebApp?.HapticFeedback?.selectionChanged?.();
    setSelectedDates((prev) => (prev.includes(dStr) ? prev.filter((x) => x !== dStr) : [...prev, dStr]));
  }

  async function submitVacation() {
    if (selectedDates.length === 0) return;
    playBlip("success");
    const datesToSend = [...selectedDates];
    setSelectedDates([]);

    onMutateData((prev) => {
      if (!prev.adminData) return prev;
      const added = datesToSend.map((d) => ({ date: d, status: prev.me?.isOwner ? "approved" : "pending" }));
      return { ...prev, adminData: { ...prev.adminData, vacations: [...prev.adminData.vacations, ...added] } };
    });

    try {
      await apiFetch("/api/vacations", { method: "POST", body: JSON.stringify({ dates: datesToSend }) });
      onNotify(data.me?.isOwner ? "Выходные сохранены" : "Заявка на отпуск отправлена владельцу");
      await onReload(true);
    } catch (e: any) {
      onNotify(e.message);
      await onReload(true);
    }
  }

  async function onAvatarFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await processAvatarToBwSmiley(file);
      onMutateData((prev) =>
        prev.adminData?.profile
          ? { ...prev, adminData: { ...prev.adminData, profile: { ...prev.adminData.profile, avatarUrl: dataUrl } } }
          : prev
      );
      await apiFetch("/api/admins/avatar", { method: "POST", body: JSON.stringify({ avatarDataUrl: dataUrl }) });
      playBlip("success");
      onNotify("Аватар обновлён");
      await onReload(true);
    } catch (err: any) {
      onNotify(err.message || "Не удалось загрузить фото");
    }
  }

  return (
    <div className="relative z-10 max-w-md mx-auto pb-24">
      {tab === "chats" && (
        <div key="admin-chats" className="space-y-4 m-in">
          <div className="px-4 pt-3">
            <h1 className="opora-h1 text-[26px]">
              В работе <span className="font-mono tabular-nums">{chats.length}</span> из{" "}
              <span className="font-mono tabular-nums">{maxClients}</span>
            </h1>
          </div>

          {chats.length === 0 && (
            <div className="px-4 py-12 text-center text-[#a6a6a6] text-[14px]">
              Активных чатов сейчас нет. Берите заказы кнопкой «Взять заказ» в рабочей группе.
            </div>
          )}

          <div className="space-y-2">
            {chats.map((c: any) => {
              const isCloseReq = c.status === "close_requested";
              const isChangeReq = c.status === "change_requested";
              const isHighlight = isCloseReq || isChangeReq;
              return (
                <div
                  key={c.id}
                  className={
                    isHighlight
                      ? "surface-orange bg-[#ff8a1f] text-black px-4 py-4 space-y-3"
                      : "bg-black px-4 py-4 border-b border-[#303030] space-y-3"
                  }
                >
                  <div className="flex items-baseline justify-between">
                    <div className="font-bold text-[16px]">{c.label}</div>
                    <div className={`text-[13px] font-mono tabular-nums ${isHighlight ? "text-black" : "text-[#a6a6a6]"}`}>
                      {c.minutesAgo} мин
                    </div>
                  </div>
                  <div className={`text-[15px] ${isHighlight ? "text-black" : "text-white"}`}>{c.preview}</div>
                  {isCloseReq && <div className="text-[13px] font-black">Клиент просит закрыть диалог</div>}
                  {isChangeReq && <div className="text-[13px] font-black">🔄 Клиент просит поменять админа</div>}

                  <div className="flex gap-2">
                    {isChangeReq ? (
                      <>
                        <button
                          onClick={() => handleChatAction(c.id, "approve_change")}
                          className="opora-btn min-h-[48px] bg-black text-white font-bold text-[14px] px-4 rounded-[8px]"
                        >
                          Одобрить смену
                        </button>
                        <button
                          onClick={() => handleChatAction(c.id, "keep")}
                          className="opora-btn min-h-[48px] border-2 border-black text-black font-bold text-[14px] px-4 rounded-[8px]"
                        >
                          Оставить
                        </button>
                      </>
                    ) : isCloseReq ? (
                      <>
                        <button
                          onClick={() => handleChatAction(c.id, "close")}
                          className="opora-btn min-h-[48px] bg-black text-white font-bold text-[14px] px-5 rounded-[8px]"
                        >
                          Закрыть
                        </button>
                        <button
                          onClick={() => handleChatAction(c.id, "keep")}
                          className="opora-btn min-h-[48px] border-2 border-black text-black font-bold text-[14px] px-5 rounded-[8px]"
                        >
                          Оставить
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => handleChatAction(c.id, "close")}
                          className="opora-btn surface-orange bg-[#ff8a1f] text-black min-h-[48px] font-bold text-[14px] px-5 rounded-[8px]"
                        >
                          Закрыть
                        </button>
                        <button
                          onClick={() => handleChatAction(c.id, "return")}
                          className="opora-btn min-h-[48px] bg-[#232323] text-white font-bold text-[14px] px-4 rounded-[8px] flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-4 h-4" /> В созыв
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="text-center text-[13px] text-[#a6a6a6] pt-2">
            То же самое в личке бота: <span className="font-mono">/chats</span> и <span className="font-mono">/panel</span>
          </div>
        </div>
      )}

      {tab === "vacation" && (
        <div key="admin-vac" className="px-4 pt-3 space-y-5 m-in">
          <div>
            <h1 className="opora-h1 text-[26px]">Отпуск без созывов</h1>
            <p className="text-[14px] text-[#a6a6a6] mt-1.5">
              В выбранные дни бот не тегает вас и не показывает клиентам.
            </p>
          </div>

          <div className="flex items-center justify-between border-b border-[#303030] pb-2">
            <div className="flex gap-5 text-[15px] font-bold">
              {[0, 1].map((off) => {
                const mIdx = (now.getMonth() + off) % 12;
                return (
                  <button
                    key={off}
                    onClick={() => {
                      playBlip("tap");
                      setMonthOffset(off as 0 | 1);
                    }}
                    className={`relative pb-2 ${monthOffset === off ? "text-white" : "text-[#a6a6a6]"}`}
                  >
                    {MONTHS_RU[mIdx]}
                    {monthOffset === off && (
                      <span className="absolute left-0 right-0 -bottom-[9px] h-[3px] bg-[#ff8a1f] rounded-[2px]" />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="text-[14px] font-mono tabular-nums">
              <span className="text-[#ff8a1f] font-bold">{existingMonthVac.length}</span>{" "}
              <span className="text-[#a6a6a6]">
                из {limit} {pluralRu(limit, "дня", "дней", "дней")}
              </span>
            </div>
          </div>

          <div>
            <div className="grid grid-cols-7 text-center text-[13px] text-[#a6a6a6] mb-3">
              {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1 text-center font-mono tabular-nums">
              {Array.from({ length: firstDow }).map((_, i) => (
                <div key={`e-${i}`} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const dStr = `${monthPrefix}-${String(day).padStart(2, "0")}`;
                const isSelected = selectedDates.includes(dStr);
                const existing = existingMonthVac.find((v: any) => v.date === dStr);
                return (
                  <button
                    key={dStr}
                    aria-pressed={isSelected}
                    onClick={() => toggleDate(dStr)}
                    className={`opora-btn h-11 rounded-[6px] font-bold text-[14px] transition-colors duration-200 ${
                      isSelected
                        ? "bg-[#ff8a1f] text-black"
                        : existing?.status === "approved"
                        ? "bg-[#232323] text-[#ff8a1f] border border-[#ff8a1f]"
                        : existing?.status === "pending"
                        ? "border border-[#ff8a1f] text-white"
                        : "text-white hover:bg-[#161616]"
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            disabled={selectedDates.length === 0}
            onClick={submitVacation}
            className="opora-btn surface-orange w-full bg-[#ff8a1f] disabled:opacity-40 text-black font-black min-h-[52px] rounded-[8px]"
          >
            {data.me?.isOwner
              ? `Взять: ${selectedDates.length} ${pluralRu(selectedDates.length, "день", "дня", "дней")}`
              : `Попросить: ${selectedDates.length} ${pluralRu(selectedDates.length, "день", "дня", "дней")}`}
          </button>
        </div>
      )}

      {tab === "pet" && (
        <PetView
          pets={data.staffPets ?? data.pets ?? []}
          streakDays={data.streak?.currentDays ?? 0}
          canCreateCode
          onNotify={onNotify}
          onCustomize={async (petId, patch) => {
            onMutateData((prev) => ({
              ...prev,
              pets: (prev.pets || []).map((p: any) => (p.id === petId ? { ...p, ...patch } : p)),
              staffPets: (prev.staffPets || []).map((p: any) => (p.id === petId ? { ...p, ...patch } : p)),
              clientPets: (prev.clientPets || []).map((p: any) => (p.id === petId ? { ...p, ...patch } : p)),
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
                  staffPets: (prev.staffPets || []).map((p: any) => (p.id === petId ? { ...p, ...res.pet } : p)),
                  clientPets: (prev.clientPets || []).map((p: any) => (p.id === petId ? { ...p, ...res.pet } : p)),
                }));
              }
            } catch (e: any) {
              onNotify(e.message);
            }
          }}
          onCreateInvite={async () => {
            const res = await apiFetch("/api/pet/invite", { method: "POST" });
            return res.code ? { code: res.code, expiresAt: res.expiresAt } : null;
          }}
        />
      )}

      {tab === "profile" && profile && (
        <div key="admin-profile" className="px-4 pt-3 space-y-5 m-in">
          <div className="flex items-center gap-4">
            <div className="relative">
              <AvatarSmiley src={profile.avatarUrl} name={profile.name} size="lg" rounded="full" />
              <label
                aria-label="Загрузить новый аватар"
                className="opora-btn absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#ff8a1f] text-black flex items-center justify-center cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <input type="file" accept="image/*" className="hidden" onChange={onAvatarFile} />
              </label>
            </div>
            <div>
              <h1 className="opora-h1 text-[26px]">{profile.name}</h1>
              <div className="text-[14px] text-[#a6a6a6]">{profile.tag}</div>
              <div className="flex items-center gap-1 text-[14px] text-white mt-1 font-mono tabular-nums">
                <Star className="w-3.5 h-3.5 text-[#ff8a1f] fill-[#ff8a1f]" />
                <span>{Number(profile.rating).toFixed(1).replace(".", ",")},</span>
                <span className="font-sans text-[#a6a6a6]">{profile.category === "tarot" ? "таро" : "общение"}</span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-bold text-[16px]">Приветствие</h2>
            <div className="bg-[#161616] border border-[#303030] rounded-[8px] overflow-hidden">
              <AvatarSmiley src={profile.avatarUrl} name={profile.name} size="card" rounded="card" />
              <div className="p-3.5 space-y-1">
                <div className="font-bold text-[15px]">{profile.name}</div>
                <p className="text-[15px] text-white leading-relaxed">{profile.greetingText}</p>
              </div>
            </div>

            <button
              onClick={() => {
                playBlip("tap");
                const botUser = process.env.NEXT_PUBLIC_BOT_USERNAME || "tochka_opory_bot";
                window.open(`https://t.me/${botUser}`, "_blank");
              }}
              className="opora-btn w-full bg-[#232323] border border-[#303030] text-white font-bold min-h-[50px] rounded-[8px]"
            >
              Изменить в личке бота (/greeting)
            </button>
            <p className="text-center text-[13px] text-[#a6a6a6]">
              Текст, премиум-эмодзи, картинка или видео. Бот сохраняет пост один в один.
            </p>
          </div>
        </div>
      )}

      <BottomNav
        activeId={tab}
        onChange={onTabChange}
        items={[
          { id: "chats", label: "Чаты", icon: <MessageSquare className="w-5 h-5" />, badge: urgentCount },
          { id: "vacation", label: "Отдых", icon: <Calendar className="w-5 h-5" /> },
          { id: "pet", label: "Опорыш", icon: <Droplet className="w-5 h-5" /> },
          { id: "profile", label: "Профиль", icon: <User className="w-5 h-5" /> },
        ]}
      />
    </div>
  );
}
