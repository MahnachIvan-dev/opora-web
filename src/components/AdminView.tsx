"use client";

import { useEffect, useState } from "react";
import { MessageSquare, Calendar, Droplet, User, Camera, Star } from "lucide-react";
import { BottomNav } from "./BottomNav";
import { AvatarSmiley } from "./AvatarSmiley";
import { PetView } from "./PetView";

const MONTHS_RU = [
  "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
  "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь",
];

// Преобразует загруженное фото админа в ч/б + оранжевый смайл поверх лица (п. 11 ТЗ)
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

      // Оранжевый смайл-граффити по центру лица
      ctx.strokeStyle = "#ff8a1f";
      ctx.fillStyle = "#ff8a1f";
      ctx.lineWidth = 14;
      ctx.lineCap = "round";

      ctx.beginPath();
      ctx.arc(size / 2, size / 2 - 6, 86, 0, Math.PI * 2);
      ctx.stroke();

      // Глаза
      ctx.beginPath();
      ctx.ellipse(size / 2 - 28, size / 2 - 22, 10, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(size / 2 + 28, size / 2 - 22, 10, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      // Улыбка
      ctx.beginPath();
      ctx.arc(size / 2, size / 2 - 2, 46, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();

      // Потёки краски
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(size / 2 - 12, size / 2 + 80);
      ctx.lineTo(size / 2 - 12, size / 2 + 118);
      ctx.moveTo(size / 2 + 14, size / 2 + 78);
      ctx.lineTo(size / 2 + 14, size / 2 + 106);
      ctx.stroke();

      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export function AdminView({
  data,
  apiFetch,
  onReload,
}: {
  data: any;
  apiFetch: (path: string, init?: RequestInit) => Promise<any>;
  onReload: () => Promise<void>;
}) {
  const [tab, setTab] = useState("chats");
  const [chatsState, setChatsState] = useState<{ chats: any[]; activeCount: number; maxClients: number }>({
    chats: [],
    activeCount: 0,
    maxClients: data.adminData?.profile?.maxClients ?? 2,
  });
  const [monthOffset, setMonthOffset] = useState<0 | 1>(0);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(m: string) {
    setToast(m);
    setTimeout(() => setToast(null), 3000);
  }

  async function loadChats() {
    try {
      const res = await apiFetch("/api/chats");
      setChatsState(res);
    } catch {}
  }

  useEffect(() => {
    loadChats();
  }, [data]);

  async function handleClose(orderId: number, action: "close" | "keep") {
    try {
      await apiFetch("/api/close", { method: "POST", body: JSON.stringify({ orderId, action }) });
      showToast(action === "close" ? "Диалог закрыт" : "Диалог оставлен открытым");
      await loadChats();
      await onReload();
    } catch (e: any) {
      showToast(e.message);
    }
  }

  const now = new Date();
  const viewDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDow = (viewDate.getDay() + 6) % 7; // Пн = 0
  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;

  const existingMonthVac = (data.adminData?.vacations || []).filter((v: any) => v.date.startsWith(monthPrefix));
  const limit =
    monthOffset === 0
      ? data.adminData?.vacationLimits?.currentMonth ?? 7
      : data.adminData?.vacationLimits?.nextMonth ?? 7;

  function toggleDate(dStr: string) {
    setSelectedDates((prev) => (prev.includes(dStr) ? prev.filter((x) => x !== dStr) : [...prev, dStr]));
  }

  async function submitVacation() {
    if (selectedDates.length === 0) return;
    try {
      await apiFetch("/api/vacations", { method: "POST", body: JSON.stringify({ dates: selectedDates }) });
      setSelectedDates([]);
      showToast("Заявка на отпуск отправлена владельцу");
      await onReload();
    } catch (e: any) {
      showToast(e.message);
    }
  }

  async function onAvatarFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await processAvatarToBwSmiley(file);
      await apiFetch("/api/admins/avatar", { method: "POST", body: JSON.stringify({ avatarDataUrl: dataUrl }) });
      showToast("Аватар обновлён!");
      await onReload();
    } catch (err: any) {
      showToast(err.message || "Не удалось загрузить фото");
    }
  }

  const profile = data.adminData?.profile;

  return (
    <div className="relative z-10 max-w-md mx-auto pb-24">
      {toast && (
        <div className="fixed top-14 left-4 right-4 z-50 max-w-md mx-auto bg-[#ff8a1f] text-black font-semibold text-sm px-4 py-2.5 rounded-[8px]">
          {toast}
        </div>
      )}

      {/* ВКЛАДКА 1: ЧАТЫ */}
      {tab === "chats" && (
        <div className="space-y-4">
          <div className="px-4 pt-2">
            <h1 className="text-2xl font-extrabold">
              В работе {chatsState.activeCount} из {chatsState.maxClients}
            </h1>
          </div>

          {chatsState.chats.length === 0 && (
            <div className="px-4 py-10 text-center text-neutral-500 text-sm">
              Активных чатов сейчас нет.
            </div>
          )}

          <div className="space-y-2">
            {chatsState.chats.map((c) => {
              const isReq = c.status === "close_requested";
              return (
                <div
                  key={c.id}
                  className={
                    isReq
                      ? "bg-[#ff8a1f] text-black px-4 py-4 space-y-3"
                      : "bg-black px-4 py-4 border-b border-[#1d1d1d] space-y-3"
                  }
                >
                  <div className="flex items-baseline justify-between">
                    <div className="font-bold text-base">{c.label}</div>
                    <div className={`text-xs ${isReq ? "text-black/75" : "text-neutral-400"}`}>
                      {c.minutesAgo} мин
                    </div>
                  </div>
                  <div className={`text-sm ${isReq ? "text-black/90" : "text-neutral-300"}`}>
                    {c.preview}
                  </div>
                  {isReq && <div className="text-xs font-extrabold">Клиент просит закрыть</div>}

                  <div className="flex gap-2.5">
                    <button
                      onClick={() => handleClose(c.id, "close")}
                      className={
                        isReq
                          ? "bg-black text-white font-bold text-sm px-5 py-2.5 rounded-[8px]"
                          : "bg-[#ff8a1f] text-black font-bold text-sm px-5 py-2.5 rounded-[8px]"
                      }
                    >
                      Закрыть
                    </button>
                    {isReq ? (
                      <button
                        onClick={() => handleClose(c.id, "keep")}
                        className="border border-black text-black font-bold text-sm px-5 py-2.5 rounded-[8px]"
                      >
                        Оставить
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          const tg = (window as any).Telegram?.WebApp;
                          if (tg?.close) tg.close();
                        }}
                        className="bg-[#1c1c1c] text-white font-bold text-sm px-5 py-2.5 rounded-[8px]"
                      >
                        Открыть чат
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="text-center text-xs text-neutral-500 pt-2">
            То же самое в личке бота: команда /chats
          </div>
        </div>
      )}

      {/* ВКЛАДКА 2: ОТДЫХ */}
      {tab === "vacation" && (
        <div className="px-4 pt-2 space-y-5">
          <div>
            <h1 className="text-2xl font-extrabold">Отпуск без созывов</h1>
            <p className="text-sm text-neutral-400 mt-1">
              В выбранные дни бот не тегает вас и не показывает клиентам.
            </p>
          </div>

          <div className="flex items-center justify-between border-b border-[#1f1f1f] pb-2">
            <div className="flex gap-5 text-sm font-semibold">
              {[0, 1].map((off) => {
                const mIdx = (now.getMonth() + off) % 12;
                return (
                  <button
                    key={off}
                    onClick={() => setMonthOffset(off as 0 | 1)}
                    className={`relative pb-2 ${monthOffset === off ? "text-white" : "text-neutral-500"}`}
                  >
                    {MONTHS_RU[mIdx]}
                    {monthOffset === off && (
                      <span className="absolute left-0 right-0 -bottom-[9px] h-[3px] bg-[#ff8a1f] rounded-full" />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="text-sm">
              <span className="text-[#ff8a1f] font-bold">{existingMonthVac.length}</span>{" "}
              <span className="text-neutral-400">из {limit} дней</span>
            </div>
          </div>

          {/* Календарь */}
          <div>
            <div className="grid grid-cols-7 text-center text-xs text-neutral-500 mb-3">
              {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-2 text-center">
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
                    onClick={() => toggleDate(dStr)}
                    className={`h-10 rounded-[6px] font-bold text-sm transition ${
                      isSelected
                        ? "bg-[#ff8a1f] text-black"
                        : existing?.status === "approved"
                        ? "bg-[#ff8a1f]/30 text-[#ff8a1f]"
                        : existing?.status === "pending"
                        ? "border border-[#ff8a1f] text-[#ff8a1f]"
                        : "text-white hover:bg-[#1a1a1a]"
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
            className="w-full bg-[#ff8a1f] disabled:opacity-40 text-black font-extrabold py-3.5 rounded-[8px]"
          >
            Попросить дней: {selectedDates.length}
          </button>
        </div>
      )}

      {/* ВКЛАДКА 3: КАПЛЯ */}
      {tab === "pet" && (
        <PetView
          pet={data.pet}
          canInvite
          onCare={async (petId, action) => {
            await apiFetch("/api/pet", { method: "POST", body: JSON.stringify({ petId, action }) });
            await onReload();
          }}
          onCreateInvite={async () => {
            const res = await apiFetch("/api/pet/invite", { method: "POST" });
            return res.link || null;
          }}
        />
      )}

      {/* ВКЛАДКА 4: ПРОФИЛЬ */}
      {tab === "profile" && profile && (
        <div className="px-4 pt-2 space-y-5">
          <div className="flex items-center gap-4">
            <div className="relative">
              <AvatarSmiley src={profile.avatarUrl} name={profile.name} size="lg" rounded="full" />
              <label className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#ff8a1f] text-black flex items-center justify-center cursor-pointer shadow">
                <Camera className="w-4 h-4" />
                <input type="file" accept="image/*" className="hidden" onChange={onAvatarFile} />
              </label>
            </div>
            <div>
              <h1 className="text-2xl font-extrabold leading-tight">{profile.name}</h1>
              <div className="text-sm text-neutral-400">{profile.tag}</div>
              <div className="flex items-center gap-1 text-sm text-neutral-300 mt-1">
                <Star className="w-3.5 h-3.5 text-[#ff8a1f] fill-[#ff8a1f]" />
                <span>{Number(profile.rating).toFixed(1).replace(".", ",")},</span>
                <span>{profile.category === "tarot" ? "таро" : "общение"}</span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-bold text-base">Приветствие</h2>
            <div className="bg-[#141414] border border-[#222] rounded-[8px] overflow-hidden">
              <AvatarSmiley src={profile.avatarUrl} name={profile.name} size="card" rounded="card" />
              <div className="p-3.5 space-y-1">
                <div className="font-bold text-sm">{profile.name}</div>
                <p className="text-sm text-neutral-200 leading-relaxed">{profile.greetingText}</p>
              </div>
            </div>

            <button
              onClick={() => {
                const botUser = process.env.NEXT_PUBLIC_BOT_USERNAME || "tochka_opory_bot";
                window.open(`https://t.me/${botUser}`, "_blank");
              }}
              className="w-full bg-[#1a1a1a] border border-[#2a2a2a] text-white font-bold py-3 rounded-[8px]"
            >
              Изменить в личке бота
            </button>
            <p className="text-center text-xs text-neutral-500">
              Текст, премиум-эмодзи, картинка или видео. Бот сохраняет пост один в один.
            </p>
          </div>
        </div>
      )}

      <BottomNav
        activeId={tab}
        onChange={setTab}
        items={[
          { id: "chats", label: "Чаты", icon: <MessageSquare className="w-5 h-5" /> },
          { id: "vacation", label: "Отдых", icon: <Calendar className="w-5 h-5" /> },
          { id: "pet", label: "Капля", icon: <Droplet className="w-5 h-5" /> },
          { id: "profile", label: "Профиль", icon: <User className="w-5 h-5" /> },
        ]}
      />
    </div>
  );
}
