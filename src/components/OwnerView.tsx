"use client";

import { useState } from "react";
import {
  BarChart2, Users, MessagesSquare, Heart, SlidersHorizontal,
  UserPlus, ChevronDown, Star, Check, Plus, Minus, Database, AlertTriangle, Trash2, Copy
} from "lucide-react";
import { BottomNav } from "./BottomNav";
import { AvatarSmiley } from "./AvatarSmiley";

function formatDuration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function OwnerView({
  data,
  apiFetch,
  onReload,
}: {
  data: any;
  apiFetch: (path: string, init?: RequestInit) => Promise<any>;
  onReload: () => Promise<void>;
}) {
  const [tab, setTab] = useState("summary");
  const [expandedAdmin, setExpandedAdmin] = useState<number | null>(null);
  const [showAddAdmin, setShowAddAdmin] = useState(false);
  const [newAdm, setNewAdm] = useState({ telegramId: "", displayName: "", tag: "", category: "chat" });
  const [pendingCode, setPendingCode] = useState<{ connect_code: string; code_expires_at: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const owner = data.ownerData;
  const settings = owner?.settings;

  function showToast(m: string) {
    setToast(m);
    setTimeout(() => setToast(null), 3200);
  }

  async function updateSettings(patch: Record<string, unknown>) {
    try {
      await apiFetch("/api/settings", { method: "PUT", body: JSON.stringify(patch) });
      await onReload();
    } catch (e: any) {
      showToast(e.message);
    }
  }

  async function addAdmin() {
    try {
      await apiFetch("/api/admins", { method: "POST", body: JSON.stringify(newAdm) });
      setShowAddAdmin(false);
      setNewAdm({ telegramId: "", displayName: "", tag: "", category: "chat" });
      showToast("Админ добавлен в команду");
      await onReload();
    } catch (e: any) {
      showToast(e.message);
    }
  }

  async function fireAdmin(id: number) {
    try {
      await apiFetch(`/api/admins?id=${id}`, { method: "DELETE" });
      showToast("Админ удалён из команды");
      await onReload();
    } catch (e: any) {
      showToast(e.message);
    }
  }

  async function reviewVacation(adminId: number, status: "approved" | "rejected") {
    try {
      await apiFetch("/api/vacations", { method: "PUT", body: JSON.stringify({ adminId, status }) });
      showToast(status === "approved" ? "Отпуск одобрен" : "Заявка отклонена");
      await onReload();
    } catch (e: any) {
      showToast(e.message);
    }
  }

  async function generateGroupCode(category: "all" | "chat" | "tarot") {
    try {
      const res = await apiFetch("/api/groups", { method: "POST", body: JSON.stringify({ category }) });
      setPendingCode(res.pendingGroup);
      showToast("Код создан на 5 минут");
      await onReload();
    } catch (e: any) {
      showToast(e.message);
    }
  }

  async function disconnectGroup(id: number) {
    await apiFetch(`/api/groups?id=${id}`, { method: "DELETE" });
    showToast("Группа отключена");
    await onReload();
  }

  async function runManualBackup() {
    try {
      await apiFetch("/api/backup", { method: "POST" });
      showToast("Бэкап отправлен в канал-склад");
      await onReload();
    } catch (e: any) {
      showToast(e.message);
    }
  }

  // Данные графика (Общение оранжевым, Таро белым)
  const daily = owner?.daily || [];
  const latestDay = daily[daily.length - 1] || { chat_count: 0, tarot_count: 0, day: "" };
  const todayTotal = Number(latestDay.chat_count) + Number(latestDay.tarot_count);
  const maxVal = Math.max(1, ...daily.map((d: any) => Number(d.chat_count) + Number(d.tarot_count)));

  function buildAreaPath(getValue: (d: any) => number) {
    if (daily.length === 0) return "";
    const w = 320;
    const h = 110;
    const pts = daily.map((d: any, i: number) => {
      const x = (i / Math.max(1, daily.length - 1)) * w;
      const y = h - (getValue(d) / maxVal) * (h - 14);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `M0,${h} L${pts.join(" L")} L${w},${h} Z`;
  }

  return (
    <div className="relative z-10 max-w-md mx-auto pb-24">
      {toast && (
        <div className="fixed top-14 left-4 right-4 z-50 max-w-md mx-auto bg-[#ff8a1f] text-black font-semibold text-sm px-4 py-2.5 rounded-[8px]">
          {toast}
        </div>
      )}

      {/* ВКЛАДКА 1: СВОДКА */}
      {tab === "summary" && owner && (
        <div className="px-4 pt-1 space-y-5">
          {!settings?.owner_has_premium && (
            <div className="bg-[#1a130b] border border-[#ff8a1f]/50 rounded-[8px] p-3 flex items-start gap-2.5 text-xs text-neutral-200">
              <AlertTriangle className="w-4 h-4 text-[#ff8a1f] shrink-0 mt-0.5" />
              <span>
                У владельца не обнаружен Telegram Premium — премиум-эмодзи в приветствиях и у оператора могут не отображаться.
              </span>
            </div>
          )}

          <div className="flex items-end gap-3">
            <span className="text-6xl font-black leading-none">{todayTotal}</span>
            <div className="pb-1">
              <div className="text-sm font-bold">заказов</div>
              <div className="text-xs text-neutral-400">сегодня</div>
            </div>
          </div>

          {/* График Общение / Таро */}
          <div className="space-y-2.5">
            <svg viewBox="0 0 320 110" className="w-full h-28 overflow-visible">
              <path d={buildAreaPath((d) => Number(d.chat_count) + Number(d.tarot_count))} fill="#ff8a1f" />
              <path d={buildAreaPath((d) => Number(d.tarot_count))} fill="#ffffff" />
              <line x1="316" y1="0" x2="316" y2="112" stroke="#ffffff" strokeWidth="2" />
            </svg>
            <div className="flex items-center gap-5 text-xs font-semibold">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[3px] bg-[#ff8a1f]" />
                Общение {latestDay.chat_count}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[3px] bg-white" />
                Таро {latestDay.tarot_count}
              </span>
            </div>
          </div>

          <div className="divide-y divide-[#1f1f1f] border-y border-[#1f1f1f]">
            <div className="py-3 flex justify-between text-sm">
              <span className="text-neutral-300">Сейчас в работе</span>
              <span className="font-extrabold">{owner.activeNow}</span>
            </div>
            <div className="py-3 flex justify-between text-sm">
              <span className="text-neutral-300">Средний отклик</span>
              <span className="font-extrabold">{formatDuration(owner.avgResponseSec)}</span>
            </div>
            <div className="py-3 flex justify-between text-sm">
              <span className="text-neutral-300">Средняя оценка</span>
              <span className="font-extrabold">{Number(owner.avgRating).toFixed(1).replace(".", ",")}</span>
            </div>
          </div>

          {/* Последние отзывы */}
          <div className="space-y-3">
            <h2 className="font-extrabold text-base">Последние отзывы</h2>
            {owner.recentReviews.length === 0 ? (
              <div className="text-xs text-neutral-500">Отзывов пока нет</div>
            ) : (
              owner.recentReviews.map((rev: any) => (
                <div key={rev.id} className="flex items-start gap-3">
                  <AvatarSmiley src={rev.avatar_data_url} name={rev.admin_name} size="sm" />
                  <div className="text-sm">
                    <div className="flex items-center gap-1.5 font-bold">
                      <span>{rev.admin_name}</span>
                      <span className="text-[#ff8a1f] flex items-center gap-0.5 text-xs">
                        {rev.stars} <Star className="w-3 h-3 fill-[#ff8a1f]" />
                      </span>
                    </div>
                    <p className="text-neutral-300 text-xs mt-0.5 leading-relaxed">{rev.review_text}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ВКЛАДКА 2: КОМАНДА */}
      {tab === "team" && (
        <div className="px-4 pt-2 space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-extrabold">Команда, {data.catalog.length}</h1>
            <button
              onClick={() => setShowAddAdmin((v) => !v)}
              className="bg-[#1b1b1b] border border-[#2a2a2a] text-white text-sm font-bold px-3.5 py-2 rounded-[8px] flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" /> Добавить
            </button>
          </div>

          {showAddAdmin && (
            <div className="bg-[#141414] border border-[#2a2a2a] rounded-[8px] p-3.5 space-y-2.5">
              <input
                placeholder="Telegram ID (число)"
                value={newAdm.telegramId}
                onChange={(e) => setNewAdm({ ...newAdm, telegramId: e.target.value })}
                className="w-full bg-black border border-[#2c2c2c] rounded-[6px] px-3 py-2 text-sm outline-none focus:border-[#ff8a1f]"
              />
              <input
                placeholder="Имя (например, Рина)"
                value={newAdm.displayName}
                onChange={(e) => setNewAdm({ ...newAdm, displayName: e.target.value })}
                className="w-full bg-black border border-[#2c2c2c] rounded-[6px] px-3 py-2 text-sm outline-none focus:border-[#ff8a1f]"
              />
              <input
                placeholder="Тег (например, @opora_rina)"
                value={newAdm.tag}
                onChange={(e) => setNewAdm({ ...newAdm, tag: e.target.value })}
                className="w-full bg-black border border-[#2c2c2c] rounded-[6px] px-3 py-2 text-sm outline-none focus:border-[#ff8a1f]"
              />
              <div className="grid grid-cols-2 gap-2">
                {(["chat", "tarot"] as const).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setNewAdm({ ...newAdm, category: cat })}
                    className={`py-2 rounded-[6px] text-sm font-bold ${
                      newAdm.category === cat ? "bg-[#ff8a1f] text-black" : "bg-black border border-[#2c2c2c] text-neutral-400"
                    }`}
                  >
                    {cat === "tarot" ? "Таро" : "Общение"}
                  </button>
                ))}
              </div>
              <button onClick={addAdmin} className="w-full bg-[#ff8a1f] text-black font-extrabold py-2.5 rounded-[8px] text-sm">
                Сохранить админа
              </button>
            </div>
          )}

          {/* Заявки на отпуск */}
          {owner?.pendingVacations?.length > 0 && (
            <div className="bg-[#1a130b] border border-[#ff8a1f]/40 rounded-[8px] p-3 space-y-2">
              <div className="text-xs font-bold text-[#ff8a1f]">Заявки на отпуск</div>
              {owner.pendingVacations.map((v: any) => (
                <div key={v.admin_id} className="flex items-center justify-between text-sm">
                  <span>{v.display_name} ({v.days_count} дн.)</span>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => reviewVacation(Number(v.admin_id), "approved")}
                      className="bg-[#ff8a1f] text-black text-xs font-bold px-2.5 py-1 rounded-[6px]"
                    >
                      Одобрить
                    </button>
                    <button
                      onClick={() => reviewVacation(Number(v.admin_id), "rejected")}
                      className="bg-[#242424] text-neutral-300 text-xs px-2.5 py-1 rounded-[6px]"
                    >
                      Нет
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="divide-y divide-[#1a1a1a]">
            {data.catalog.map((adm: any) => {
              const isOpen = expandedAdmin === adm.id;
              return (
                <div key={adm.id} className="py-3">
                  <button
                    onClick={() => setExpandedAdmin(isOpen ? null : adm.id)}
                    className="w-full flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3 text-left">
                      <AvatarSmiley src={adm.avatarUrl} name={adm.name} size="md" />
                      <div>
                        <div className="font-bold text-base">{adm.name}</div>
                        <div className="text-xs text-neutral-400">{adm.tag}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-right">
                      <div>
                        <div className="font-bold text-sm">
                          {adm.onVacation ? "Отдыхает" : `${adm.load} из ${adm.maxClients}`}
                        </div>
                        <div className="text-xs text-neutral-400">
                          {adm.category === "tarot" ? "Таро" : "Общение"}
                        </div>
                      </div>
                      <ChevronDown className={`w-4 h-4 text-neutral-500 transition ${isOpen ? "rotate-180" : ""}`} />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="flex gap-2 mt-3 pl-15">
                      <button
                        onClick={async () => {
                          const today = new Date().toISOString().slice(0, 10);
                          await apiFetch("/api/vacations", {
                            method: "POST",
                            body: JSON.stringify({ adminId: adm.id, dates: [today] }),
                          });
                          showToast(`${adm.name} отправлен(а) на выходной сегодня`);
                          await onReload();
                        }}
                        className="flex-1 bg-[#1d1d1d] text-white text-xs font-bold py-2 rounded-[6px]"
                      >
                        Выходной сегодня
                      </button>
                      <button
                        onClick={() => fireAdmin(adm.id)}
                        className="bg-[#291515] text-[#ff8a1f] text-xs font-bold px-3.5 py-2 rounded-[6px]"
                      >
                        Уволить
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ВКЛАДКА 3: ГРУППЫ */}
      {tab === "groups" && owner && (
        <div className="px-4 pt-2 space-y-4">
          <div>
            <h1 className="text-2xl font-extrabold">Рабочие группы</h1>
            <p className="text-sm text-neutral-400 mt-1">
              Добавьте бота админом с правом управления темами и отправьте туда код за 5 минут.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { id: "all", label: "+ Общая" },
              { id: "chat", label: "+ Общение" },
              { id: "tarot", label: "+ Таро" },
            ].map((g) => (
              <button
                key={g.id}
                onClick={() => generateGroupCode(g.id as any)}
                className="bg-[#ff8a1f] text-black font-bold text-xs py-2.5 rounded-[8px]"
              >
                {g.label}
              </button>
            ))}
          </div>

          {pendingCode && (
            <div className="bg-[#141414] border border-[#ff8a1f] rounded-[8px] p-4 space-y-2">
              <div className="text-xs text-neutral-400">Отправьте этот код в группу (действует 5 мин):</div>
              <div className="flex items-center justify-between">
                <span className="text-xl font-black tracking-wider text-[#ff8a1f]">{pendingCode.connect_code}</span>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(pendingCode.connect_code);
                    showToast("Код скопирован");
                  }}
                  className="bg-[#222] px-3 py-1.5 rounded-[6px] text-xs font-bold flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" /> Копировать
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {owner.groups.map((gr: any) => (
              <div key={gr.id} className="bg-[#141414] border border-[#222] rounded-[8px] p-3.5 flex items-center justify-between">
                <div>
                  <div className="font-bold text-sm">{gr.title || "Ожидает код в группе..."}</div>
                  <div className="text-xs text-neutral-400">
                    Категория: {gr.category === "tarot" ? "Таро" : gr.category === "chat" ? "Общение" : "Все"} ·{" "}
                    <span className={gr.status === "active" ? "text-[#ff8a1f]" : "text-neutral-500"}>
                      {gr.status === "active" ? "Подключена" : `Код: ${gr.connect_code}`}
                    </span>
                  </div>
                </div>
                <button onClick={() => disconnectGroup(gr.id)} className="text-neutral-500 hover:text-white p-1.5">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ВКЛАДКА 4: КЛИЕНТЫ (Постоянные + настройки quiet_hours и fallback_mode) */}
      {tab === "clients" && owner && settings && (
        <div className="px-4 pt-2 space-y-5">
          <div>
            <h1 className="text-2xl font-extrabold">Постоянные клиенты</h1>
            <p className="text-sm text-neutral-400 mt-1">
              У каждого свой админ и, если нужно, временный на подмену.
            </p>
          </div>

          <div className="divide-y divide-[#1f1f1f] border-y border-[#1f1f1f]">
            {owner.regularClients.length === 0 ? (
              <div className="py-6 text-xs text-neutral-500">Пока нет закреплённых клиентов.</div>
            ) : (
              owner.regularClients.map((cl: any) => (
                <div key={cl.client_id} className="py-3.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm">{cl.client_name}</div>
                    <div className="text-xs text-neutral-500">с нами {cl.months_with_us} мес</div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right space-y-1">
                      <div className="flex items-center justify-end gap-1.5 text-sm font-semibold">
                        <AvatarSmiley src={cl.main_avatar} name={cl.main_admin_name} size="sm" />
                        <span>{cl.main_admin_name}</span>
                      </div>
                      {cl.temp_admin_name ? (
                        <div className="text-xs font-bold text-[#ff8a1f]">{cl.temp_admin_name} врем.</div>
                      ) : cl.silent_hours >= settings.quiet_hours ? (
                        <div className="text-xs font-bold text-[#ff8a1f]">молчит {cl.silent_hours} ч</div>
                      ) : null}
                    </div>

                    {cl.temp_admin_name && (
                      <button
                        onClick={async () => {
                          await apiFetch("/api/fallback", {
                            method: "POST",
                            body: JSON.stringify({ action: "clear", clientId: cl.client_id }),
                          });
                          showToast("Подмена снята");
                          await onReload();
                        }}
                        className="bg-[#1f1f1f] text-white text-xs font-bold px-3 py-2 rounded-[6px]"
                      >
                        Снять подмену
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Подмена, если админ молчит */}
          <div className="space-y-3">
            <h2 className="font-extrabold text-base">Подмена, если админ молчит</h2>

            <div className="flex items-center justify-between">
              <span className="text-sm text-neutral-300">Часов тишины до предложения</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => updateSettings({ quiet_hours: Math.max(1, Number(settings.quiet_hours) - 1) })}
                  className="w-9 h-9 rounded-[6px] bg-[#1a1a1a] flex items-center justify-center"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="font-extrabold w-12 text-center">{settings.quiet_hours} ч</span>
                <button
                  onClick={() => updateSettings({ quiet_hours: Number(settings.quiet_hours) + 1 })}
                  className="w-9 h-9 rounded-[6px] bg-[#1a1a1a] flex items-center justify-center"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <button
              onClick={() => updateSettings({ fallback_mode: "call" })}
              className={`w-full text-left p-4 rounded-[8px] flex items-center justify-between transition ${
                settings.fallback_mode === "call"
                  ? "bg-[#ff8a1f] text-black"
                  : "bg-[#141414] border border-[#242424] text-white"
              }`}
            >
              <div>
                <div className="font-extrabold text-sm">Созывать смену</div>
                <div className={`text-xs mt-0.5 ${settings.fallback_mode === "call" ? "text-black/80" : "text-neutral-400"}`}>
                  Бот сам зовёт свободного админа, клиенту ничего не предлагает
                </div>
              </div>
              {settings.fallback_mode === "call" && <Check className="w-5 h-5 shrink-0" />}
            </button>

            <button
              onClick={() => updateSettings({ fallback_mode: "offer" })}
              className={`w-full text-left p-4 rounded-[8px] flex items-center justify-between transition ${
                settings.fallback_mode === "offer"
                  ? "bg-[#ff8a1f] text-black"
                  : "bg-[#141414] border border-[#242424] text-white"
              }`}
            >
              <div>
                <div className="font-extrabold text-sm">Предложить клиенту</div>
                <div className={`text-xs mt-0.5 ${settings.fallback_mode === "offer" ? "text-black/80" : "text-neutral-400"}`}>
                  Клиент выбирает подмену в мини-приложении и не теряет своего админа
                </div>
              </div>
              {settings.fallback_mode === "offer" && <Check className="w-5 h-5 shrink-0" />}
            </button>

            <p className="text-xs text-neutral-500 leading-relaxed">
              Временный админ ведёт один заказ и пропадает, как только основной вернулся. Оценку клиент ставит обоим.
            </p>
          </div>
        </div>
      )}

      {/* ВКЛАДКА 5: ПРАВИЛА */}
      {tab === "rules" && settings && (
        <div className="px-4 pt-2 space-y-5">
          <h1 className="text-2xl font-extrabold">Правила</h1>

          {/* Режим созыва */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-neutral-400 uppercase">Режим созыва</div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: "all", title: "Вся смена", desc: "Берёт первый" },
                { id: "choose", title: "Выбор клиента", desc: "Зовёт одного" },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => updateSettings({ call_mode: m.id })}
                  className={`p-3.5 rounded-[8px] text-left transition ${
                    settings.call_mode === m.id
                      ? "bg-[#ff8a1f] text-black"
                      : "bg-[#141414] border border-[#242424] text-white"
                  }`}
                >
                  <div className="font-extrabold text-sm">{m.title}</div>
                  <div className={`text-xs ${settings.call_mode === m.id ? "text-black/75" : "text-neutral-400"}`}>
                    {m.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Числовые лимиты */}
          <div className="divide-y divide-[#1f1f1f] border-y border-[#1f1f1f]">
            {[
              { key: "call_count", label: "Число созывов в General", val: settings.call_count, min: 1, max: 20 },
              { key: "default_max_clients", label: "Лимит клиентов на админа", val: settings.default_max_clients, min: 1, max: 50 },
              { key: "vacation_days_current_month", label: "Дни отдыха (текущий мес.)", val: settings.vacation_days_current_month, min: 0, max: 31 },
              { key: "vacation_days_next_month", label: "Дни отдыха (следующий мес.)", val: settings.vacation_days_next_month, min: 0, max: 31 },
            ].map((item) => (
              <div key={item.key} className="py-3.5 flex items-center justify-between">
                <span className="text-sm text-neutral-200">{item.label}</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateSettings({ [item.key]: Math.max(item.min, Number(item.val) - 1) })}
                    className="w-8 h-8 rounded-[6px] bg-[#1a1a1a] flex items-center justify-center"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="font-extrabold w-8 text-center">{item.val}</span>
                  <button
                    onClick={() => updateSettings({ [item.key]: Math.min(item.max, Number(item.val) + 1) })}
                    className="w-8 h-8 rounded-[6px] bg-[#1a1a1a] flex items-center justify-center"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Ручной бэкап */}
          <div className="bg-[#141414] border border-[#242424] rounded-[8px] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm">Бэкапы в канал-склад</div>
              <Database className="w-4 h-4 text-[#ff8a1f]" />
            </div>
            <div className="text-xs text-neutral-400">
              {owner?.lastBackup
                ? `Последний (${owner.lastBackup.kind}): ${new Date(owner.lastBackup.created_at).toLocaleString("ru-RU")}`
                : "Ещё не создавались"}
            </div>
            <button
              onClick={runManualBackup}
              className="w-full bg-[#ff8a1f] text-black font-extrabold py-3 rounded-[8px] text-sm"
            >
              Сделать бэкап сейчас
            </button>
          </div>
        </div>
      )}

      <BottomNav
        activeId={tab}
        onChange={setTab}
        items={[
          { id: "summary", label: "Сводка", icon: <BarChart2 className="w-5 h-5" /> },
          { id: "team", label: "Команда", icon: <Users className="w-5 h-5" /> },
          { id: "groups", label: "Группы", icon: <MessagesSquare className="w-5 h-5" /> },
          { id: "clients", label: "Клиенты", icon: <Heart className="w-5 h-5" /> },
          { id: "rules", label: "Правила", icon: <SlidersHorizontal className="w-5 h-5" /> },
        ]}
      />
    </div>
  );
}
