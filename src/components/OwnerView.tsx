"use client";

import { useEffect, useState } from "react";
import {
  BarChart2, Users, MessagesSquare, Heart, SlidersHorizontal,
  UserPlus, ChevronDown, Star, Check, Plus, Minus, Database, AlertTriangle, Trash2, Copy
} from "lucide-react";
import { BottomNav } from "./BottomNav";
import { AvatarSmiley } from "./AvatarSmiley";
import { playBlip } from "@/lib/sound";
import { pluralRu } from "@/lib/plural";

function formatDuration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatInterval(sec: number) {
  if (sec < 60) return `${sec} сек`;
  const m = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem === 0 ? `${m} мин` : `${m}м ${rem}с`;
}

function formatDateRu(iso: string) {
  if (!iso) return "сегодня";
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
}

const CALL_INTERVAL_STEPS = [15, 30, 60, 90, 120, 180, 300, 600];

// Переключатель точно по таблице раздела 10: дорожка 50x29, ползунок 23px, translateX(21px) за 0.3s
function SpecSwitch({
  checked,
  label,
  desc,
  onToggle,
}: {
  checked: boolean;
  label: string;
  desc: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="opora-btn w-full bg-[#161616] border border-[#303030] rounded-[8px] p-3.5 flex items-center justify-between gap-3"
    >
      <div className="text-left">
        <div className="font-bold text-[15px]">{label}</div>
        <div className="text-[13px] text-[#a6a6a6]">{desc}</div>
      </div>
      <span
        className={`relative shrink-0 w-[50px] h-[29px] rounded-full transition-colors duration-[250ms] ${
          checked ? "bg-[#ff8a1f]" : "bg-[#303030]"
        }`}
      >
        <span
          className="absolute top-[3px] left-[3px] w-[23px] h-[23px] rounded-full bg-black transition-transform duration-300"
          style={{
            transform: checked ? "translateX(21px)" : "translateX(0px)",
            transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      </span>
    </button>
  );
}

export function OwnerView({
  data,
  apiFetch,
  onMutateData,
  onReload,
  onNotify,
}: {
  data: any;
  apiFetch: (path: string, init?: RequestInit) => Promise<any>;
  onMutateData: (updater: (prev: any) => any) => void;
  onReload: (silent?: boolean) => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [tab, setTab] = useState("summary");
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);
  const [expandedAdmin, setExpandedAdmin] = useState<number | null>(null);
  const [showAddAdmin, setShowAddAdmin] = useState(false);
  const [newAdm, setNewAdm] = useState({ telegramId: "", displayName: "", tag: "", category: "chat" });
  const [pendingCode, setPendingCode] = useState<{ connect_code: string; code_expires_at: string } | null>(null);
  const [countdownSec, setCountdownSec] = useState<number>(0);
  const [busyBackup, setBusyBackup] = useState(false);

  const owner = data.ownerData;
  const settings = owner?.settings;

  useEffect(() => {
    if (!pendingCode?.code_expires_at) return;
    const tick = () => {
      const left = Math.max(0, Math.floor((new Date(pendingCode.code_expires_at).getTime() - Date.now()) / 1000));
      setCountdownSec(left);
      if (left === 0) setPendingCode(null);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [pendingCode]);

  async function updateSettings(patch: Record<string, unknown>, notice?: string) {
    playBlip("toggle");
    (window as any).Telegram?.WebApp?.HapticFeedback?.selectionChanged?.();
    onMutateData((prev) => ({
      ...prev,
      snowEnabled: patch.snow_enabled != null ? Boolean(patch.snow_enabled) : prev.snowEnabled,
      ownerData: prev.ownerData
        ? { ...prev.ownerData, settings: { ...prev.ownerData.settings, ...patch } }
        : prev.ownerData,
    }));
    if (notice) onNotify(notice);
    try {
      const res = await apiFetch("/api/settings", { method: "PUT", body: JSON.stringify(patch) });
      if (res.settings) {
        onMutateData((prev) => ({
          ...prev,
          snowEnabled: Boolean(res.settings.snow_enabled ?? true),
          ownerData: prev.ownerData ? { ...prev.ownerData, settings: res.settings } : prev.ownerData,
        }));
      }
    } catch (e: any) {
      onNotify(e.message);
      await onReload(true);
    }
  }

  async function addAdmin() {
    if (!newAdm.telegramId || !newAdm.displayName || !newAdm.tag) {
      onNotify("Заполните ID, имя и тег админа");
      return;
    }
    try {
      await apiFetch("/api/admins", { method: "POST", body: JSON.stringify(newAdm) });
      playBlip("success");
      setShowAddAdmin(false);
      setNewAdm({ telegramId: "", displayName: "", tag: "", category: "chat" });
      onNotify("Админ добавлен в команду");
      await onReload(true);
    } catch (e: any) {
      onNotify(e.message);
    }
  }

  async function toggleAdminCategory(adm: any) {
    playBlip("toggle");
    const nextCat = adm.category === "tarot" ? "chat" : "tarot";
    onMutateData((prev) => ({
      ...prev,
      catalog: prev.catalog.map((a: any) => (a.id === adm.id ? { ...a, category: nextCat } : a)),
    }));
    await apiFetch("/api/admins", { method: "PUT", body: JSON.stringify({ telegramId: adm.id, category: nextCat }) });
    onNotify(`${adm.name}: категория «${nextCat === "tarot" ? "Таро" : "Общение"}»`);
  }

  async function fireAdmin(id: number) {
    playBlip("tap");
    onMutateData((prev) => ({ ...prev, catalog: prev.catalog.filter((a: any) => a.id !== id) }));
    try {
      await apiFetch(`/api/admins?id=${id}`, { method: "DELETE" });
      onNotify("Админ удалён из команды");
      await onReload(true);
    } catch (e: any) {
      onNotify(e.message);
      await onReload(true);
    }
  }

  async function reviewVacation(adminId: number, status: "approved" | "rejected") {
    playBlip("success");
    onMutateData((prev) =>
      prev.ownerData
        ? {
            ...prev,
            ownerData: {
              ...prev.ownerData,
              pendingVacations: prev.ownerData.pendingVacations.filter((v: any) => Number(v.admin_id) !== adminId),
            },
          }
        : prev
    );
    try {
      await apiFetch("/api/vacations", { method: "PUT", body: JSON.stringify({ adminId, status }) });
      onNotify(status === "approved" ? "Отпуск одобрен" : "Заявка отклонена");
      await onReload(true);
    } catch (e: any) {
      onNotify(e.message);
      await onReload(true);
    }
  }

  async function generateGroupCode(category: "all" | "chat" | "tarot") {
    try {
      const res = await apiFetch("/api/groups", { method: "POST", body: JSON.stringify({ category }) });
      playBlip("success");
      setPendingCode(res.pendingGroup);
      onMutateData((prev) =>
        prev.ownerData
          ? { ...prev, ownerData: { ...prev.ownerData, groups: [res.pendingGroup, ...prev.ownerData.groups] } }
          : prev
      );
      onNotify("Код создан на 5 минут");
    } catch (e: any) {
      onNotify(e.message);
    }
  }

  async function disconnectGroup(id: number) {
    playBlip("tap");
    onMutateData((prev) =>
      prev.ownerData
        ? { ...prev, ownerData: { ...prev.ownerData, groups: prev.ownerData.groups.filter((g: any) => g.id !== id) } }
        : prev
    );
    await apiFetch(`/api/groups?id=${id}`, { method: "DELETE" });
    onNotify("Группа отключена");
  }

  async function runManualBackup() {
    if (busyBackup) return;
    setBusyBackup(true);
    try {
      await apiFetch("/api/backup", { method: "POST" });
      playBlip("success");
      onNotify("Бэкап отправлен в канал-склад");
      await onReload(true);
    } catch (e: any) {
      onNotify(e.message);
    } finally {
      setBusyBackup(false);
    }
  }

  const daily = owner?.daily || [];
  const activeDayIdx = selectedDayIdx != null && daily[selectedDayIdx] ? selectedDayIdx : Math.max(0, daily.length - 1);
  const inspectedDay = daily[activeDayIdx] || { chat_count: 0, tarot_count: 0, day: "" };
  const dayTotal = Number(inspectedDay.chat_count) + Number(inspectedDay.tarot_count);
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

  const scrubX = daily.length > 1 ? (activeDayIdx / (daily.length - 1)) * 320 : 316;

  function stepCallInterval(dir: -1 | 1) {
    const cur = Number(settings?.call_interval_sec ?? 60);
    const idx = CALL_INTERVAL_STEPS.findIndex((s) => s >= cur);
    const baseIdx = idx === -1 ? CALL_INTERVAL_STEPS.length - 1 : idx;
    const nextIdx = Math.min(CALL_INTERVAL_STEPS.length - 1, Math.max(0, baseIdx + dir));
    updateSettings({ call_interval_sec: CALL_INTERVAL_STEPS[nextIdx] });
  }

  return (
    <div className="relative z-10 max-w-md mx-auto pb-24">
      {/* ВКЛАДКА 1: СВОДКА */}
      {tab === "summary" && owner && (
        <div key="owner-summary" className="px-4 pt-3 space-y-5 m-in">
          {!settings?.owner_has_premium && (
            <div className="bg-[#161616] border border-[#ff8a1f] rounded-[8px] p-3 flex items-start gap-2.5 text-[13px] text-white">
              <AlertTriangle className="w-4 h-4 text-[#ff8a1f] shrink-0 mt-0.5" />
              <span>
                У владельца не обнаружен Telegram Premium — премиум-эмодзи в приветствиях и у оператора могут не отображаться.
              </span>
            </div>
          )}

          <div className="flex items-end gap-3">
            <span className="opora-h1 text-[60px] font-mono tabular-nums">{dayTotal}</span>
            <div className="pb-1">
              <div className="text-[15px] font-bold">{pluralRu(dayTotal, "заказ", "заказа", "заказов")}</div>
              <div className="text-[13px] text-[#a6a6a6]">{formatDateRu(inspectedDay.day)}</div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="relative">
              <svg viewBox="0 0 320 110" className="w-full h-28 overflow-visible">
                <path d={buildAreaPath((d) => Number(d.chat_count) + Number(d.tarot_count))} fill="#ff8a1f" />
                <path d={buildAreaPath((d) => Number(d.tarot_count))} fill="#ffffff" />
                <line x1={scrubX} y1="0" x2={scrubX} y2="112" stroke="#ffffff" strokeWidth="2.5" />
              </svg>
              <div
                className="absolute inset-0 grid"
                style={{ gridTemplateColumns: `repeat(${Math.max(1, daily.length)}, minmax(0, 1fr))` }}
              >
                {daily.map((d: any, i: number) => (
                  <button
                    key={d.day}
                    aria-label={`Статистика за ${d.day}`}
                    onClick={() => {
                      playBlip("tap");
                      setSelectedDayIdx(i);
                    }}
                    className="h-full w-full"
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-5 text-[13px] font-bold font-mono tabular-nums">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[#ff8a1f]" />
                <span className="font-sans">Общение</span> {inspectedDay.chat_count}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-white" />
                <span className="font-sans">Таро</span> {inspectedDay.tarot_count}
              </span>
            </div>
          </div>

          <div className="divide-y divide-[#303030] border-y border-[#303030]">
            <div className="py-3 flex justify-between text-[15px]">
              <span className="text-[#a6a6a6]">Сейчас в работе</span>
              <span className="font-extrabold font-mono tabular-nums">{owner.activeNow}</span>
            </div>
            <div className="py-3 flex justify-between text-[15px]">
              <span className="text-[#a6a6a6]">Средний отклик</span>
              <span className="font-extrabold font-mono tabular-nums">{formatDuration(owner.avgResponseSec)}</span>
            </div>
            <div className="py-3 flex justify-between text-[15px]">
              <span className="text-[#a6a6a6]">Средняя оценка</span>
              <span className="font-extrabold font-mono tabular-nums">
                {Number(owner.avgRating).toFixed(1).replace(".", ",")}
              </span>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-extrabold text-[16px]">Последние отзывы</h2>
            {owner.recentReviews.length === 0 ? (
              <div className="text-[13px] text-[#a6a6a6]">Отзывов пока нет</div>
            ) : (
              owner.recentReviews.map((rev: any) => (
                <div key={rev.id} className="flex items-start gap-3">
                  <AvatarSmiley src={rev.avatar_data_url} name={rev.admin_name} size="sm" />
                  <div className="text-[14px]">
                    <div className="flex items-center gap-1.5 font-bold">
                      <span>{rev.admin_name}</span>
                      <span className="text-[#ff8a1f] font-mono tabular-nums flex items-center gap-0.5 text-[13px]">
                        {rev.stars} <Star className="w-3 h-3 fill-[#ff8a1f]" />
                      </span>
                    </div>
                    <p className="text-[#a6a6a6] text-[13px] mt-0.5 leading-relaxed">{rev.review_text}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ВКЛАДКА 2: КОМАНДА */}
      {tab === "team" && (
        <div key="owner-team" className="px-4 pt-3 space-y-4 m-in">
          <div className="flex items-center justify-between">
            <h1 className="opora-h1 text-[26px]">Команда, {data.catalog.length}</h1>
            <button
              onClick={() => {
                playBlip("tap");
                setShowAddAdmin((v) => !v);
              }}
              className="opora-btn bg-[#232323] border border-[#303030] text-white text-[14px] font-bold px-3.5 py-2.5 rounded-[8px] flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" /> Добавить
            </button>
          </div>

          {showAddAdmin && (
            <div className="bg-[#161616] border border-[#303030] rounded-[8px] p-3.5 space-y-2.5 m-in-fast">
              <input
                placeholder="Telegram ID (число)"
                value={newAdm.telegramId}
                onChange={(e) => setNewAdm({ ...newAdm, telegramId: e.target.value })}
                className="w-full bg-black border border-[#303030] rounded-[6px] px-3 py-2.5 text-[15px] font-mono"
              />
              <input
                placeholder="Имя (например, Рина)"
                value={newAdm.displayName}
                onChange={(e) => setNewAdm({ ...newAdm, displayName: e.target.value })}
                className="w-full bg-black border border-[#303030] rounded-[6px] px-3 py-2.5 text-[15px]"
              />
              <input
                placeholder="Тег (например, @opora_rina)"
                value={newAdm.tag}
                onChange={(e) => setNewAdm({ ...newAdm, tag: e.target.value })}
                className="w-full bg-black border border-[#303030] rounded-[6px] px-3 py-2.5 text-[15px]"
              />
              <div className="grid grid-cols-2 gap-2">
                {(["chat", "tarot"] as const).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setNewAdm({ ...newAdm, category: cat })}
                    className={`opora-btn min-h-[44px] rounded-[6px] text-[14px] font-bold transition-colors duration-[250ms] ${
                      newAdm.category === cat
                        ? "bg-[#ff8a1f] text-black"
                        : "bg-black border border-[#303030] text-[#a6a6a6]"
                    }`}
                  >
                    {cat === "tarot" ? "Таро" : "Общение"}
                  </button>
                ))}
              </div>
              <button
                onClick={addAdmin}
                className="opora-btn surface-orange w-full bg-[#ff8a1f] text-black font-black min-h-[50px] rounded-[8px] text-[15px]"
              >
                Сохранить админа
              </button>
            </div>
          )}

          {owner?.pendingVacations?.length > 0 && (
            <div className="bg-[#161616] border border-[#ff8a1f] rounded-[8px] p-3.5 space-y-2.5">
              <div className="text-[13px] font-bold text-[#ff8a1f]">Заявки на отпуск</div>
              {owner.pendingVacations.map((v: any) => (
                <div key={v.admin_id} className="flex items-center justify-between text-[14px]">
                  <span>
                    {v.display_name} ({v.days_count} {pluralRu(v.days_count, "день", "дня", "дней")})
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => reviewVacation(Number(v.admin_id), "approved")}
                      className="opora-btn surface-orange bg-[#ff8a1f] text-black text-[13px] font-bold px-3 py-1.5 rounded-[6px]"
                    >
                      Одобрить
                    </button>
                    <button
                      onClick={() => reviewVacation(Number(v.admin_id), "rejected")}
                      className="opora-btn bg-[#232323] text-white text-[13px] px-3 py-1.5 rounded-[6px]"
                    >
                      Нет
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="divide-y divide-[#303030]">
            {data.catalog.map((adm: any) => {
              const isOpen = expandedAdmin === adm.id;
              return (
                <div key={adm.id} className="py-3">
                  <button
                    aria-expanded={isOpen}
                    onClick={() => {
                      playBlip("tap");
                      setExpandedAdmin(isOpen ? null : adm.id);
                    }}
                    className="w-full flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3 text-left">
                      <AvatarSmiley src={adm.avatarUrl} name={adm.name} size="md" />
                      <div>
                        <div className="font-bold text-[16px] flex items-center gap-1.5">
                          <span>{adm.name}</span>
                          {adm.isOwnerAccount && (
                            <span className="text-[11px] bg-[#ff8a1f] text-black font-black px-1.5 py-0.5 rounded-[4px]">
                              ВЫ
                            </span>
                          )}
                        </div>
                        <div className="text-[13px] text-[#a6a6a6]">{adm.tag}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-right">
                      <div>
                        <div className="font-bold font-mono tabular-nums text-[14px]">
                          {adm.onVacation ? "Отдыхает" : `${adm.load} из ${adm.maxClients}`}
                        </div>
                        <div className="text-[13px] text-[#a6a6a6]">
                          {adm.category === "tarot" ? "Таро" : "Общение"}
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#a6a6a6] transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`}
                      />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="grid grid-cols-3 gap-2 mt-3 m-in-fast">
                      <button
                        onClick={() => toggleAdminCategory(adm)}
                        className="opora-btn bg-[#232323] text-white text-[13px] font-bold min-h-[42px] rounded-[6px]"
                      >
                        Сменить тип
                      </button>
                      <button
                        onClick={async () => {
                          playBlip("toggle");
                          const today = new Date().toISOString().slice(0, 10);
                          onMutateData((prev) => ({
                            ...prev,
                            catalog: prev.catalog.map((a: any) => (a.id === adm.id ? { ...a, onVacation: true } : a)),
                          }));
                          await apiFetch("/api/vacations", {
                            method: "POST",
                            body: JSON.stringify({ adminId: adm.id, dates: [today] }),
                          });
                          onNotify(`${adm.name} отправлен(а) на выходной сегодня`);
                        }}
                        className="opora-btn bg-[#232323] text-white text-[13px] font-bold min-h-[42px] rounded-[6px]"
                      >
                        Выходной
                      </button>
                      {!adm.isOwnerAccount ? (
                        <button
                          onClick={() => fireAdmin(adm.id)}
                          className="opora-btn bg-[#161616] border border-[#ff8a1f] text-[#ff8a1f] text-[13px] font-bold min-h-[42px] rounded-[6px]"
                        >
                          Уволить
                        </button>
                      ) : (
                        <button
                          onClick={() => updateSettings({ owner_takes_orders: false }, "Вы скрыты из витрины")}
                          className="opora-btn bg-[#232323] text-[#a6a6a6] text-[13px] font-bold min-h-[42px] rounded-[6px]"
                        >
                          Скрыть себя
                        </button>
                      )}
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
        <div key="owner-groups" className="px-4 pt-3 space-y-4 m-in">
          <div>
            <h1 className="opora-h1 text-[26px]">Рабочие группы</h1>
            <p className="text-[14px] text-[#a6a6a6] mt-1.5">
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
                className="opora-btn surface-orange bg-[#ff8a1f] text-black font-black text-[13px] min-h-[50px] rounded-[8px]"
              >
                {g.label}
              </button>
            ))}
          </div>

          {pendingCode && (
            <div className="bg-[#161616] border border-[#ff8a1f] rounded-[8px] p-4 space-y-2 m-in-fast">
              <div className="flex items-center justify-between text-[13px] text-[#a6a6a6]">
                <span>Отправьте этот код в группу:</span>
                <span className="font-bold font-mono tabular-nums text-[#ff8a1f]">{formatDuration(countdownSec)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[20px] font-black font-mono tracking-wider text-[#ff8a1f]">
                  {pendingCode.connect_code}
                </span>
                <button
                  onClick={() => {
                    playBlip("tap");
                    navigator.clipboard?.writeText(pendingCode.connect_code);
                    onNotify("Код скопирован");
                  }}
                  className="opora-btn bg-[#232323] px-3 py-2 rounded-[6px] text-[13px] font-bold flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" /> Копировать
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {owner.groups.length === 0 ? (
              <div className="py-8 text-center text-[14px] text-[#a6a6a6]">
                Подключённых групп пока нет. Нажмите «+ Общая» выше.
              </div>
            ) : (
              owner.groups.map((gr: any) => (
                <div key={gr.id} className="bg-[#161616] border border-[#303030] rounded-[8px] p-3.5 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-[15px]">{gr.title || "Ожидает код в группе..."}</div>
                    <div className="text-[13px] text-[#a6a6a6]">
                      Категория: {gr.category === "tarot" ? "Таро" : gr.category === "chat" ? "Общение" : "Все"} ·{" "}
                      <span className={gr.status === "active" ? "text-[#ff8a1f] font-bold" : "text-[#a6a6a6] font-mono"}>
                        {gr.status === "active" ? "Подключена" : `Код: ${gr.connect_code}`}
                      </span>
                    </div>
                  </div>
                  <button
                    aria-label="Отключить группу"
                    onClick={() => disconnectGroup(gr.id)}
                    className="opora-btn text-[#a6a6a6] hover:text-white p-2"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ВКЛАДКА 4: КЛИЕНТЫ */}
      {tab === "clients" && owner && settings && (
        <div key="owner-clients" className="px-4 pt-3 space-y-5 m-in">
          <div>
            <h1 className="opora-h1 text-[26px]">Постоянные клиенты</h1>
            <p className="text-[14px] text-[#a6a6a6] mt-1.5">
              У каждого свой админ и, если нужно, временный на подмену.
            </p>
          </div>

          <div className="divide-y divide-[#303030] border-y border-[#303030]">
            {owner.regularClients.length === 0 ? (
              <div className="py-6 text-[14px] text-[#a6a6a6]">Пока нет закреплённых клиентов.</div>
            ) : (
              owner.regularClients.map((cl: any) => (
                <div key={cl.client_id} className="py-3.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-[15px]">{cl.client_name}</div>
                    <div className="text-[13px] text-[#a6a6a6]">с нами {cl.months_with_us} мес</div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right space-y-1">
                      <div className="flex items-center justify-end gap-1.5 text-[14px] font-bold">
                        <AvatarSmiley src={cl.main_avatar} name={cl.main_admin_name} size="sm" />
                        <span>{cl.main_admin_name}</span>
                      </div>
                      {cl.temp_admin_name ? (
                        <div className="text-[13px] font-bold text-[#ff8a1f]">{cl.temp_admin_name} врем.</div>
                      ) : cl.silent_hours >= settings.quiet_hours ? (
                        <div className="text-[13px] font-bold font-mono text-[#ff8a1f]">молчит {cl.silent_hours} ч</div>
                      ) : null}
                    </div>

                    {cl.temp_admin_name && (
                      <button
                        onClick={async () => {
                          playBlip("tap");
                          onMutateData((prev) =>
                            prev.ownerData
                              ? {
                                  ...prev,
                                  ownerData: {
                                    ...prev.ownerData,
                                    regularClients: prev.ownerData.regularClients.map((c: any) =>
                                      c.client_id === cl.client_id ? { ...c, temp_admin_name: null } : c
                                    ),
                                  },
                                }
                              : prev
                          );
                          await apiFetch("/api/fallback", {
                            method: "POST",
                            body: JSON.stringify({ action: "clear", clientId: cl.client_id }),
                          });
                          onNotify("Подмена снята");
                        }}
                        className="opora-btn bg-[#232323] text-white text-[13px] font-bold px-3 py-2 rounded-[6px]"
                      >
                        Снять подмену
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3">
            <h2 className="font-extrabold text-[16px]">Подмена, если админ молчит</h2>

            <div className="flex items-center justify-between">
              <span className="text-[15px] text-white">Часов тишины до предложения</span>
              <div className="flex items-center gap-2">
                <button
                  aria-label="Уменьшить часы тишины"
                  onClick={() => updateSettings({ quiet_hours: Math.max(1, Number(settings.quiet_hours) - 1) })}
                  className="opora-btn w-10 h-10 rounded-[6px] bg-[#232323] flex items-center justify-center"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="font-extrabold font-mono tabular-nums w-12 text-center">{settings.quiet_hours} ч</span>
                <button
                  aria-label="Увеличить часы тишины"
                  onClick={() => updateSettings({ quiet_hours: Number(settings.quiet_hours) + 1 })}
                  className="opora-btn w-10 h-10 rounded-[6px] bg-[#232323] flex items-center justify-center"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div role="radiogroup" aria-label="Режим подмены" className="space-y-2.5">
              <button
                role="radio"
                aria-checked={settings.fallback_mode === "call"}
                onClick={() => updateSettings({ fallback_mode: "call" }, "Режим: созывать смену автоматически")}
                className={`opora-btn w-full text-left p-4 rounded-[8px] flex items-center justify-between transition-colors duration-[250ms] ${
                  settings.fallback_mode === "call"
                    ? "surface-orange bg-[#ff8a1f] text-black"
                    : "bg-[#161616] border border-[#303030] text-white"
                }`}
              >
                <div>
                  <div className="font-extrabold text-[15px]">Созывать смену</div>
                  <div className={`text-[13px] mt-0.5 ${settings.fallback_mode === "call" ? "text-black" : "text-[#a6a6a6]"}`}>
                    Бот сам зовёт свободного админа, клиенту ничего не предлагает
                  </div>
                </div>
                {settings.fallback_mode === "call" && <Check className="w-5 h-5 shrink-0" />}
              </button>

              <button
                role="radio"
                aria-checked={settings.fallback_mode === "offer"}
                onClick={() => updateSettings({ fallback_mode: "offer" }, "Режим: предлагать подмену клиенту")}
                className={`opora-btn w-full text-left p-4 rounded-[8px] flex items-center justify-between transition-colors duration-[250ms] ${
                  settings.fallback_mode === "offer"
                    ? "surface-orange bg-[#ff8a1f] text-black"
                    : "bg-[#161616] border border-[#303030] text-white"
                }`}
              >
                <div>
                  <div className="font-extrabold text-[15px]">Предложить клиенту</div>
                  <div className={`text-[13px] mt-0.5 ${settings.fallback_mode === "offer" ? "text-black" : "text-[#a6a6a6]"}`}>
                    Клиент выбирает подмену в мини-приложении и не теряет своего админа
                  </div>
                </div>
                {settings.fallback_mode === "offer" && <Check className="w-5 h-5 shrink-0" />}
              </button>
            </div>

            <p className="text-[13px] text-[#a6a6a6] leading-relaxed">
              Временный админ ведёт один заказ и пропадает, как только основной вернулся. Оценку клиент ставит обоим.
            </p>
          </div>
        </div>
      )}

      {/* ВКЛАДКА 5: ПРАВИЛА */}
      {tab === "rules" && settings && (
        <div key="owner-rules" className="px-4 pt-3 space-y-5 m-in">
          <h1 className="opora-h1 text-[26px]">Правила</h1>

          <div className="space-y-2">
            <div className="text-[13px] font-bold text-[#a6a6a6] uppercase">Режим созыва</div>
            <div role="radiogroup" aria-label="Режим созыва" className="grid grid-cols-2 gap-2">
              {[
                { id: "all", title: "Вся смена", desc: "Берёт первый" },
                { id: "choose", title: "Выбор клиента", desc: "Зовёт одного" },
              ].map((m) => (
                <button
                  key={m.id}
                  role="radio"
                  aria-checked={settings.call_mode === m.id}
                  onClick={() => updateSettings({ call_mode: m.id }, `Режим созыва: ${m.title}`)}
                  className={`opora-btn p-3.5 rounded-[8px] text-left transition-colors duration-[250ms] ${
                    settings.call_mode === m.id
                      ? "surface-orange bg-[#ff8a1f] text-black"
                      : "bg-[#161616] border border-[#303030] text-white"
                  }`}
                >
                  <div className="font-extrabold text-[15px]">{m.title}</div>
                  <div className={`text-[13px] ${settings.call_mode === m.id ? "text-black" : "text-[#a6a6a6]"}`}>
                    {m.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <SpecSwitch
              checked={Boolean(settings.owner_takes_orders ?? true)}
              label="Владелец принимает заказы"
              desc="Показывать вас в витрине и созывах смены"
              onToggle={() =>
                updateSettings(
                  { owner_takes_orders: !Boolean(settings.owner_takes_orders ?? true) },
                  !Boolean(settings.owner_takes_orders ?? true) ? "Вы участвуете в смене" : "Вы скрыты из витрины"
                )
              }
            />
            <SpecSwitch
              checked={Boolean(settings.snow_enabled ?? true)}
              label="Фоновый снег"
              desc="Падающие точки на тёмном фоне (выключается для всех)"
              onToggle={() =>
                updateSettings(
                  { snow_enabled: !Boolean(settings.snow_enabled ?? true) },
                  !Boolean(settings.snow_enabled ?? true) ? "Снег включён" : "Снег выключен"
                )
              }
            />
          </div>

          <div className="divide-y divide-[#303030] border-y border-[#303030]">
            <div className="py-3.5 flex items-center justify-between">
              <div>
                <div className="text-[15px] text-white">Интервал между созывами</div>
                <div className="text-[13px] text-[#a6a6a6]">Как часто пинговать смену в General</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  aria-label="Уменьшить интервал"
                  onClick={() => stepCallInterval(-1)}
                  className="opora-btn w-9 h-9 rounded-[6px] bg-[#232323] flex items-center justify-center"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="font-extrabold font-mono tabular-nums w-16 text-center text-[14px]">
                  {formatInterval(Number(settings.call_interval_sec ?? 60))}
                </span>
                <button
                  aria-label="Увеличить интервал"
                  onClick={() => stepCallInterval(1)}
                  className="opora-btn w-9 h-9 rounded-[6px] bg-[#232323] flex items-center justify-center"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {[
              { key: "call_count", label: "Число созывов в General", val: settings.call_count, min: 1, max: 20 },
              { key: "default_max_clients", label: "Лимит клиентов на админа", val: settings.default_max_clients, min: 1, max: 50 },
              { key: "vacation_days_current_month", label: "Дни отдыха (текущий мес.)", val: settings.vacation_days_current_month, min: 0, max: 31 },
              { key: "vacation_days_next_month", label: "Дни отдыха (следующий мес.)", val: settings.vacation_days_next_month, min: 0, max: 31 },
            ].map((item) => (
              <div key={item.key} className="py-3.5 flex items-center justify-between">
                <span className="text-[15px] text-white">{item.label}</span>
                <div className="flex items-center gap-2">
                  <button
                    aria-label={`Уменьшить: ${item.label}`}
                    onClick={() => updateSettings({ [item.key]: Math.max(item.min, Number(item.val) - 1) })}
                    className="opora-btn w-9 h-9 rounded-[6px] bg-[#232323] flex items-center justify-center"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="font-extrabold font-mono tabular-nums w-9 text-center">{item.val}</span>
                  <button
                    aria-label={`Увеличить: ${item.label}`}
                    onClick={() => updateSettings({ [item.key]: Math.min(item.max, Number(item.val) + 1) })}
                    className="opora-btn w-9 h-9 rounded-[6px] bg-[#232323] flex items-center justify-center"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-[#161616] border border-[#303030] rounded-[8px] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-bold text-[15px]">Бэкапы в канал-склад</div>
              <Database className="w-4 h-4 text-[#ff8a1f]" />
            </div>
            <div className="text-[13px] text-[#a6a6a6] font-mono tabular-nums">
              {owner?.lastBackup
                ? `Последний (${owner.lastBackup.kind}): ${new Date(owner.lastBackup.created_at).toLocaleString("ru-RU")}`
                : "Ещё не создавались"}
            </div>
            <button
              disabled={busyBackup}
              onClick={runManualBackup}
              className="opora-btn surface-orange w-full bg-[#ff8a1f] disabled:opacity-50 text-black font-black min-h-[50px] rounded-[8px] text-[15px]"
            >
              {busyBackup ? "Отправляем дамп..." : "Сделать бэкап сейчас"}
            </button>
          </div>
        </div>
      )}

      <BottomNav
        activeId={tab}
        onChange={setTab}
        items={[
          { id: "summary", label: "Сводка", icon: <BarChart2 className="w-5 h-5" /> },
          { id: "team", label: "Команда", icon: <Users className="w-5 h-5" />, badge: owner?.pendingVacations?.length || 0 },
          { id: "groups", label: "Группы", icon: <MessagesSquare className="w-5 h-5" /> },
          { id: "clients", label: "Клиенты", icon: <Heart className="w-5 h-5" /> },
          { id: "rules", label: "Правила", icon: <SlidersHorizontal className="w-5 h-5" /> },
        ]}
      />
    </div>
  );
}
