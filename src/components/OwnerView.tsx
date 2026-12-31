"use client";

import { useEffect, useRef, useState } from "react";
import {
  BarChart2, Users, MessagesSquare, Heart, SlidersHorizontal, Sparkles, Send, Droplet,
  UserPlus, ChevronDown, Star, Check, Plus, Minus, Database, AlertTriangle, Trash2, Copy, ImagePlus, X
} from "lucide-react";
import { BottomNav } from "./BottomNav";
import { AvatarSmiley } from "./AvatarSmiley";
import { PetView } from "./PetView";
import { playBlip } from "@/lib/sound";
import { pluralRu } from "@/lib/plural";

const DEFAULT_WELCOME =
  "Добро пожаловать в Точку опоры 🧡\n\nЗдесь можно позвать живого собеседника или расклад таро. Профили друг друга скрыты, а мини-приложение всегда доступно по кнопке «Точка опоры» слева от поля ввода.";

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

function compressBroadcastImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxW = 900;
      const scale = Math.min(1, maxW / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

const CALL_INTERVAL_STEPS = [15, 30, 60, 90, 120, 180, 300, 600];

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
  const settingsReqRef = useRef(0);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);
  const [expandedAdmin, setExpandedAdmin] = useState<number | null>(null);
  const [showAddAdmin, setShowAddAdmin] = useState(false);
  const [newAdm, setNewAdm] = useState({ telegramId: "", displayName: "", tag: "", category: "chat" });
  const [pendingCode, setPendingCode] = useState<{ connect_code: string; code_expires_at: string } | null>(null);
  const [countdownSec, setCountdownSec] = useState<number>(0);
  const [busyBackup, setBusyBackup] = useState(false);

  const owner = data.ownerData;
  const settings = owner?.settings;

  // Форма рассылки + правил рассылки
  const [castAudience, setCastAudience] = useState<"all" | "streak" | "admins">("all");
  const [castText, setCastText] = useState("");
  const [castImage, setCastImage] = useState<string | null>(null);
  const [castPin, setCastPin] = useState<boolean>(Boolean(settings?.cast_default_pin ?? false));
  const [castRate, setCastRate] = useState<number>(Number(settings?.cast_default_rate ?? 20));
  const [castScheduled, setCastScheduled] = useState<string>("");
  const [sendingCast, setSendingCast] = useState(false);

  // Форма главного приветствия + 5 текстов оператора Weriti
  const [textsForm, setTextsForm] = useState({
    operator_name: settings?.operator_name || "Weriti",
    operator_custom_emoji_id: settings?.operator_custom_emoji_id || "",
    operator_emoji_fallback: settings?.operator_emoji_fallback || "✨",
    bot_welcome_text: settings?.bot_welcome_text || DEFAULT_WELCOME,
    weriti_wait_text: settings?.weriti_wait_text || "Здравствуйте! Ожидайте, сейчас мы подберём вам админа.",
    weriti_connected_text:
      settings?.weriti_connected_text || "Приятного общения! Если захотите закрыть обращение, отправьте команду /close.",
    bye_template_text:
      settings?.bye_template_text ||
      "Обращение закрыто. С вами был(а) {admin_name}. Оцените админа в мини-приложении по кнопке ниже.",
    weriti_rated_text:
      settings?.weriti_rated_text || "Спасибо за оценку! Напишите короткий отзыв одним сообщением — он поможет нам стать лучше.",
    weriti_thanks_text: settings?.weriti_thanks_text || "Спасибо за ваш отзыв! Будем рады видеть вас снова.",
    weriti_off_hours_text:
      settings?.weriti_off_hours_text ||
      "Сейчас смена отдыхает. Мы получили ваше обращение и ответим, как только откроется смена.",
    crisis_help_text:
      settings?.crisis_help_text ||
      "Если вам сейчас тяжело — обратитесь за срочной помощью: 112 или круглосуточная линия психологической помощи. Мы уже позвали всю свободную смену.",
  });
  const [savingTexts, setSavingTexts] = useState(false);

  // Конструктор дополнительных инлайн-кнопок главного приветствия (/start)
  const [welcomeButtons, setWelcomeButtons] = useState<
    Array<{
      id: string;
      text: string;
      kind: "url" | "text";
      value: string;
      icon_custom_emoji_id?: string;
      style?: "" | "primary" | "success" | "danger";
      row?: number;
    }>
  >(() => (Array.isArray(settings?.welcome_buttons) ? settings.welcome_buttons : []));

  const [newBtn, setNewBtn] = useState({
    text: "",
    kind: "url" as "url" | "text",
    value: "",
    icon_custom_emoji_id: "",
    style: "" as "" | "primary" | "success" | "danger",
    sameRow: false,
  });

  async function addWelcomeButton() {
    if (!newBtn.text.trim() || !newBtn.value.trim()) {
      onNotify("Заполните текст и ссылку/ответ для кнопки");
      return;
    }
    const valLow = newBtn.value.trim().toLowerCase();
    if (newBtn.kind === "url" && !valLow.startsWith("https://") && !valLow.startsWith("http://") && !valLow.startsWith("tg://")) {
      onNotify("Ссылка должна начинаться с https:// или tg://");
      return;
    }
    const lastRow = welcomeButtons.length > 0 ? Number(welcomeButtons[welcomeButtons.length - 1].row ?? 0) : 0;
    const row = welcomeButtons.length === 0 ? 0 : newBtn.sameRow ? lastRow : lastRow + 1;
    const created = {
      id: `wb_${Date.now().toString(36)}`,
      text: newBtn.text.trim(),
      kind: newBtn.kind,
      value: newBtn.value.trim(),
      icon_custom_emoji_id: newBtn.icon_custom_emoji_id.trim(),
      style: newBtn.style,
      row,
    };
    const nextList = [...welcomeButtons, created];
    setWelcomeButtons(nextList);
    setNewBtn({ text: "", kind: "url", value: "", icon_custom_emoji_id: "", style: "", sameRow: false });
    await updateSettings({ welcome_buttons: nextList }, "Кнопка добавлена в главное приветствие");
    playBlip("success");
  }

  async function removeWelcomeButton(id: string) {
    const nextList = welcomeButtons.filter((b) => b.id !== id);
    setWelcomeButtons(nextList);
    await updateSettings({ welcome_buttons: nextList }, "Кнопка удалена");
  }

  useEffect(() => {
    if (!settings) return;
    setTextsForm((prev) => ({
      ...prev,
      operator_name: settings.operator_name || prev.operator_name,
      operator_custom_emoji_id: settings.operator_custom_emoji_id || "",
      operator_emoji_fallback: settings.operator_emoji_fallback || "✨",
    }));
  }, [settings?.operator_custom_emoji_id, settings?.operator_emoji_fallback, settings?.operator_name]);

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
    const myReq = ++settingsReqRef.current;
    onMutateData((prev) => ({
      ...prev,
      callMode: patch.call_mode != null ? String(patch.call_mode) : prev.callMode,
      snowEnabled: patch.snow_enabled != null ? Boolean(patch.snow_enabled) : prev.snowEnabled,
      ownerData: prev.ownerData
        ? { ...prev.ownerData, settings: { ...prev.ownerData.settings, ...patch } }
        : prev.ownerData,
    }));
    if (notice) onNotify(notice);
    try {
      const res = await apiFetch("/api/settings", { method: "PUT", body: JSON.stringify(patch) });
      // Применяем ответ сервера только если это ПОСЛЕДНИЙ клик (защита от прыжков при быстрых нажатиях!)
      if (res.settings && myReq === settingsReqRef.current) {
        onMutateData((prev) => ({
          ...prev,
          callMode: res.settings.call_mode ?? prev.callMode,
          snowEnabled: Boolean(res.settings.snow_enabled ?? true),
          ownerData: prev.ownerData ? { ...prev.ownerData, settings: res.settings } : prev.ownerData,
        }));
      }
    } catch (e: any) {
      if (myReq === settingsReqRef.current) {
        onNotify(e.message);
        await onReload(true);
      }
    }
  }

  async function saveTextsForm() {
    if (savingTexts) return;
    setSavingTexts(true);
    try {
      await updateSettings(textsForm, "Приветствие бота и сообщения Weriti сохранены");
      playBlip("success");
    } finally {
      setSavingTexts(false);
    }
  }

  async function sendBroadcast() {
    if (!castText.trim() || sendingCast) {
      onNotify("Введите текст рассылки");
      return;
    }
    setSendingCast(true);
    try {
      await updateSettings({ cast_default_rate: castRate, cast_default_pin: castPin });
      const res = await apiFetch("/api/broadcast", {
        method: "POST",
        body: JSON.stringify({
          audience: castAudience,
          text: castText.trim(),
          imageDataUrl: castImage,
          pinMessage: castPin,
          ratePerSec: castRate,
          scheduledAt: castScheduled ? new Date(castScheduled).toISOString() : null,
        }),
      });
      playBlip("success");
      setCastText("");
      setCastImage(null);
      setCastScheduled("");
      if (res.broadcast) {
        onMutateData((prev) =>
          prev.ownerData
            ? { ...prev, ownerData: { ...prev.ownerData, broadcasts: [res.broadcast, ...(prev.ownerData.broadcasts || [])] } }
            : prev
        );
      }
      onNotify(castScheduled ? "Рассылка запланирована" : "Рассылка запущена");
      setTimeout(() => onReload(true), 2000);
    } catch (e: any) {
      onNotify(e.message);
    } finally {
      setSendingCast(false);
    }
  }

  async function onBroadcastFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressBroadcastImage(file);
      setCastImage(url);
      playBlip("tap");
    } catch {
      onNotify("Не удалось загрузить картинку");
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
      setTimeout(() => onReload(true), 2000);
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

  const botUsername = process.env.NEXT_PUBLIC_BOT_USERNAME || "tochka_opory_bot";
  const audCounts = owner?.audienceCounts || { all_cnt: 0, streak_cnt: 0, admins_cnt: 0 };

  return (
    <div className="relative z-10 max-w-md mx-auto pb-32">
      {/* 1. СВОДКА */}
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

      {/* 2. КОМАНДА */}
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
                          onClick={() => updateSettings({ owner_takes_orders: false }, "Вы скрыты с витрины")}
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

      {/* 3. ГРУППЫ */}
      {tab === "groups" && owner && (
        <div key="owner-groups" className="px-4 pt-3 space-y-4 m-in">
          <div>
            <h1 className="opora-h1 text-[26px]">Рабочие группы</h1>
            <p className="text-[14px] text-[#a6a6a6] mt-1.5">
              Включите «Темы» в группе, выдайте боту права админа («Управление темами») и отправьте команду{" "}
              <span className="font-mono text-white">/connect КОД</span> за 5 минут.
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
            <div className="bg-[#161616] border border-[#ff8a1f] rounded-[8px] p-4 space-y-2.5 m-in-fast">
              <div className="flex items-center justify-between text-[13px] text-[#a6a6a6]">
                <span>Отправьте в рабочую группу:</span>
                <span className="font-bold font-mono tabular-nums text-[#ff8a1f]">{formatDuration(countdownSec)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[17px] font-black font-mono text-[#ff8a1f] break-all">
                  /connect {pendingCode.connect_code}
                </span>
                <button
                  onClick={() => {
                    playBlip("tap");
                    navigator.clipboard?.writeText(`/connect ${pendingCode.connect_code}`);
                    onNotify("Команда /connect скопирована");
                  }}
                  className="opora-btn bg-[#232323] px-3 py-2 rounded-[6px] text-[13px] font-bold flex items-center gap-1 shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" /> Копировать
                </button>
              </div>
              <div className="text-[12px] text-[#a6a6a6]">
                Команда <span className="font-mono text-white">/connect</span> работает даже при включённом Privacy Mode Telegram.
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
                    <div className="font-bold text-[15px]">{gr.title || "Ожидает команду /connect в группе..."}</div>
                    <div className="text-[13px] text-[#a6a6a6]">
                      Категория: {gr.category === "tarot" ? "Таро" : gr.category === "chat" ? "Общение" : "Все"} ·{" "}
                      <span className={gr.status === "active" ? "text-[#ff8a1f] font-bold" : "text-[#a6a6a6] font-mono"}>
                        {gr.status === "active" ? "Подключена" : `/connect ${gr.connect_code}`}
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

      {/* 4. КЛИЕНТЫ И ПОДМЕНЫ */}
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
          </div>
        </div>
      )}

      {/* 5. ОПЕРАТОР WERITI + ГЛАВНОЕ ПРИВЕТСТВИЕ БОТА + ПРЕДПРОСМОТР (раздел 17 PDF) */}
      {tab === "operator" && settings && (
        <div key="owner-operator" className="px-4 pt-3 space-y-4 m-in">
          <div>
            <h1 className="opora-h1 text-[26px]">Оператор и тексты</h1>
            <p className="text-[14px] text-[#a6a6a6] mt-1">
              Главное приветствие на /start, премиум-эмодзи и все реплики оператора Weriti.
            </p>
          </div>

          <div className="bg-[#161616] border border-[#ff8a1f] rounded-[8px] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="font-bold text-[15px] flex items-center gap-1.5">
                <span>Оператор</span>
                <span className="op-emoji-wiggle">{textsForm.operator_emoji_fallback}</span>
                <span>{textsForm.operator_name}</span>
              </div>
              <span className="text-[12px] font-mono text-[#ff8a1f]">
                {textsForm.operator_custom_emoji_id ? "Премиум ВКЛ" : "Обычный"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Имя (Weriti)"
                value={textsForm.operator_name}
                onChange={(e) => setTextsForm({ ...textsForm, operator_name: e.target.value })}
                className="bg-black border border-[#303030] rounded-[6px] px-3 py-2 text-[14px]"
              />
              <input
                placeholder="Custom Emoji ID"
                value={textsForm.operator_custom_emoji_id}
                onChange={(e) => setTextsForm({ ...textsForm, operator_custom_emoji_id: e.target.value })}
                className="bg-black border border-[#303030] rounded-[6px] px-3 py-2 text-[14px] font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => window.open(`https://t.me/${botUsername}`, "_blank")}
                className="opora-btn bg-[#232323] text-white text-[13px] font-bold py-2.5 rounded-[6px]"
              >
                Эмодзи в боте (/weriti)
              </button>
              <button
                onClick={() => window.open(`https://t.me/${botUsername}`, "_blank")}
                className="opora-btn bg-[#232323] text-white text-[13px] font-bold py-2.5 rounded-[6px]"
              >
                Медиа-пост (/welcome)
              </button>
            </div>
          </div>

          {[
            { key: "bot_welcome_text", label: "Главное приветствие бота (/start)", rows: 4 },
            { key: "weriti_wait_text", label: "1. Weriti: клиент нажал «Позвать» (ожидание)", rows: 2 },
            { key: "weriti_connected_text", label: "2. Weriti: админ подключился (приятного общения + /close)", rows: 2 },
            { key: "bye_template_text", label: "3. Weriti: диалог закрыт ({admin_name} + кнопка оценки)", rows: 2 },
            { key: "weriti_rated_text", label: "4. Weriti: после оценки (просьба об отзыве)", rows: 2 },
            { key: "weriti_thanks_text", label: "5. Weriti: благодарность после отзыва", rows: 2 },
            { key: "weriti_off_hours_text", label: "6. Weriti: вне часов смены", rows: 2 },
          ].map((field) => (
            <div key={field.key} className="space-y-1">
              <label className="block text-[13px] font-bold text-[#a6a6a6]">{field.label}</label>
              <textarea
                rows={field.rows}
                value={(textsForm as any)[field.key]}
                onChange={(e) => setTextsForm({ ...textsForm, [field.key]: e.target.value })}
                className="w-full bg-[#161616] border border-[#303030] rounded-[8px] p-3 text-[14px] text-white leading-relaxed"
              />
            </div>
          ))}

          {settings.bot_welcome_file_id && (
            <button
              onClick={() => updateSettings({ clear_welcome_media: true }, "Медиа главного приветствия сброшено")}
              className="opora-btn w-full bg-[#232323] text-[#a6a6a6] text-[13px] font-bold py-2.5 rounded-[8px]"
            >
              Убрать прикреплённое медиа из /start
            </button>
          )}

          {/* Конструктор дополнительных инлайн-кнопок главного приветствия (/start) */}
          <div className="bg-[#161616] border border-[#303030] rounded-[10px] p-3.5 space-y-3">
            <div>
              <div className="font-bold text-[15px] text-white">Дополнительные кнопки приветствия</div>
              <div className="text-[12px] text-[#a6a6a6] mt-0.5">
                Добавляются под кнопками «Позвать админа / таро». Можно выбрать ссылку или текст, цвет и премиум-эмодзи (ID через <span className="font-mono text-white">/wemoji</span>).
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-black p-1 rounded-[8px] border border-[#303030]">
              {[
                { id: "url", label: "🔗 Ссылка URL" },
                { id: "text", label: "💬 Ответить текстом" },
              ].map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setNewBtn({ ...newBtn, kind: k.id as any })}
                  className={`py-2 rounded-[6px] text-[13px] font-bold ${
                    newBtn.kind === k.id ? "bg-[#ff8a1f] text-black" : "text-[#a6a6a6]"
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>

            <input
              placeholder="Текст кнопки (например, Наш канал)"
              value={newBtn.text}
              onChange={(e) => setNewBtn({ ...newBtn, text: e.target.value })}
              className="w-full bg-black border border-[#303030] rounded-[6px] px-3 py-2 text-[14px]"
            />

            <input
              placeholder={newBtn.kind === "url" ? "https://t.me/..." : "Текст, который бот пришлёт при нажатии"}
              value={newBtn.value}
              onChange={(e) => setNewBtn({ ...newBtn, value: e.target.value })}
              className="w-full bg-black border border-[#303030] rounded-[6px] px-3 py-2 text-[14px]"
            />

            <input
              placeholder="ID премиум-эмодзи на кнопке (необязательно, /wemoji)"
              value={newBtn.icon_custom_emoji_id}
              onChange={(e) => setNewBtn({ ...newBtn, icon_custom_emoji_id: e.target.value })}
              className="w-full bg-black border border-[#303030] rounded-[6px] px-3 py-2 text-[13px] font-mono"
            />

            <div className="space-y-1">
              <div className="text-[12px] text-[#a6a6a6]">Цвет кнопки в Telegram</div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: "", label: "Обычный", cls: "bg-[#232323] text-white" },
                  { id: "primary", label: "Синий", cls: "bg-[#2563eb] text-white" },
                  { id: "success", label: "Зелёный", cls: "bg-[#16a34a] text-white" },
                  { id: "danger", label: "Красный", cls: "bg-[#dc2626] text-white" },
                ].map((c) => (
                  <button
                    key={c.id || "default"}
                    type="button"
                    onClick={() => setNewBtn({ ...newBtn, style: c.id as any })}
                    className={`py-2 rounded-[6px] text-[12px] font-bold border-2 ${c.cls} ${
                      newBtn.style === c.id ? "border-[#ff8a1f]" : "border-transparent opacity-75"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {welcomeButtons.length > 0 && (
              <label className="flex items-center gap-2 text-[13px] text-[#a6a6a6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newBtn.sameRow}
                  onChange={(e) => setNewBtn({ ...newBtn, sameRow: e.target.checked })}
                  className="accent-[#ff8a1f]"
                />
                Поставить в один ряд с предыдущей кнопкой
              </label>
            )}

            <button
              type="button"
              onClick={addWelcomeButton}
              className="opora-btn w-full bg-[#232323] border border-[#ff8a1f] text-[#ff8a1f] font-extrabold py-2.5 rounded-[8px] text-[14px]"
            >
              + Добавить кнопку в приветствие
            </button>

            {welcomeButtons.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-[#262626]">
                <div className="text-[12px] text-[#a6a6a6]">Активные кнопки ({welcomeButtons.length}):</div>
                {welcomeButtons.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 bg-black border border-[#303030] rounded-[8px] px-3 py-2 text-[13px]"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white flex items-center gap-1.5 truncate">
                        {b.style === "primary" && <span className="w-2.5 h-2.5 rounded-full bg-[#2563eb] shrink-0" />}
                        {b.style === "success" && <span className="w-2.5 h-2.5 rounded-full bg-[#16a34a] shrink-0" />}
                        {b.style === "danger" && <span className="w-2.5 h-2.5 rounded-full bg-[#dc2626] shrink-0" />}
                        <span>{b.text}</span>
                        {b.icon_custom_emoji_id && <span className="text-[11px] text-[#ff8a1f]">✨</span>}
                      </div>
                      <div className="text-[11px] text-[#a6a6a6] truncate font-mono">
                        {b.kind === "url" ? `URL: ${b.value}` : `Текст: ${b.value}`}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Удалить кнопку"
                      onClick={() => removeWelcomeButton(b.id)}
                      className="text-[#a6a6a6] hover:text-white p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Живой предпросмотр сообщений Telegram внизу (раздел 17 PDF) */}
          <div className="space-y-2 pt-1">
            <div className="text-[12px] font-bold text-[#a6a6a6] uppercase">Предпросмотр в Telegram</div>
            <div className="bg-[#161616] border border-[#303030] rounded-[8px] p-3 space-y-2.5">
              <div className="space-y-1.5">
                <div className="bg-[#232323] rounded-[8px] p-3 text-[13px] whitespace-pre-wrap leading-relaxed">
                  {textsForm.bot_welcome_text}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <div className="bg-[#232323] text-center py-2 rounded-[6px] text-[12px] font-bold">💬 Позвать админа</div>
                  <div className="bg-[#232323] text-center py-2 rounded-[6px] text-[12px] font-bold">🃏 Позвать таро</div>
                </div>
                {welcomeButtons.length > 0 && (
                  <div className="space-y-1">
                    {welcomeButtons.map((b) => (
                      <div
                        key={b.id}
                        className={`text-center py-2 rounded-[6px] text-[12px] font-bold ${
                          b.style === "primary"
                            ? "bg-[#2563eb] text-white"
                            : b.style === "success"
                            ? "bg-[#16a34a] text-white"
                            : b.style === "danger"
                            ? "bg-[#dc2626] text-white"
                            : "bg-[#232323] text-white"
                        }`}
                      >
                        {b.icon_custom_emoji_id ? "✨ " : ""}
                        {b.text}
                        {b.kind === "url" ? " ↗" : ""}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="bg-[#232323] rounded-[8px] p-3 text-[13px] space-y-1 leading-relaxed">
                <div className="font-extrabold text-white flex items-center gap-1">
                  <span>Оператор</span>
                  <span className="op-emoji-wiggle">{textsForm.operator_emoji_fallback}</span>
                  <span>{textsForm.operator_name}</span>
                </div>
                <div className="whitespace-pre-wrap text-white">{textsForm.weriti_wait_text}</div>
              </div>
            </div>
          </div>

          <button
            disabled={savingTexts}
            onClick={saveTextsForm}
            className="opora-btn surface-orange w-full bg-[#ff8a1f] disabled:opacity-40 text-black font-black min-h-[52px] rounded-[8px] text-[15px]"
          >
            {savingTexts ? "Сохраняем..." : "Сохранить тексты"}
          </button>
        </div>
      )}

      {/* 6. РАССЫЛКА И ПРАВИЛА РАССЫЛКИ (раздел 17 и 18 PDF) */}
      {tab === "broadcast" && owner && (
        <div key="owner-broadcast" className="px-4 pt-3 space-y-4 m-in">
          <div>
            <h1 className="opora-h1 text-[26px]">Рассылка</h1>
            <p className="text-[14px] text-[#a6a6a6] mt-1">
              Аудитория, картинка, закрепление, время и скорость (действуют и для команды /cast).
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { id: "all", label: "Всем", cnt: audCounts.all_cnt },
              { id: "streak", label: "С огоньком", cnt: audCounts.streak_cnt },
              { id: "admins", label: "Админам", cnt: audCounts.admins_cnt },
            ].map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  playBlip("tap");
                  setCastAudience(a.id as any);
                }}
                className={`opora-btn p-2.5 rounded-[8px] text-left transition-colors duration-[250ms] ${
                  castAudience === a.id
                    ? "surface-orange bg-[#ff8a1f] text-black"
                    : "bg-[#161616] border border-[#303030] text-white"
                }`}
              >
                <div className="font-bold text-[13px]">{a.label}</div>
                <div className={`text-[12px] font-mono tabular-nums ${castAudience === a.id ? "text-black" : "text-[#a6a6a6]"}`}>
                  {a.cnt} чел.
                </div>
              </button>
            ))}
          </div>

          <textarea
            rows={4}
            placeholder="Напишите текст рассылки..."
            value={castText}
            onChange={(e) => setCastText(e.target.value)}
            className="w-full bg-[#161616] border border-[#303030] rounded-[8px] p-3 text-[15px] text-white placeholder:text-[#a6a6a6]"
          />

          <div className="flex items-center gap-2">
            <label className="opora-btn flex-1 bg-[#232323] border border-[#303030] text-white font-bold text-[14px] min-h-[46px] rounded-[8px] flex items-center justify-center gap-2 cursor-pointer">
              <ImagePlus className="w-4 h-4 text-[#ff8a1f]" />
              {castImage ? "Заменить картинку" : "Прикрепить картинку"}
              <input type="file" accept="image/*" className="hidden" onChange={onBroadcastFile} />
            </label>
            {castImage && (
              <button
                aria-label="Убрать картинку"
                onClick={() => setCastImage(null)}
                className="opora-btn w-11 h-[46px] bg-[#161616] border border-[#303030] rounded-[8px] flex items-center justify-center text-[#a6a6a6]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Правила рассылки: закрепление, скорость до 30/сек, отложенное время */}
          <SpecSwitch
            checked={castPin}
            label="Закрепить сообщение"
            desc="Тихо закреплять сообщение у получателя"
            onToggle={() => {
              const next = !castPin;
              setCastPin(next);
              updateSettings({ cast_default_pin: next });
            }}
          />

          <div className="bg-[#161616] border border-[#303030] rounded-[8px] p-3.5 flex items-center justify-between">
            <div>
              <div className="text-[14px] font-bold text-white">Скорость отправки</div>
              <div className="text-[12px] text-[#a6a6a6]">Сообщений в секунду (лимит Telegram 30)</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                aria-label="Снизить скорость"
                onClick={() => {
                  const next = Math.max(1, castRate - 2);
                  setCastRate(next);
                  updateSettings({ cast_default_rate: next });
                }}
                className="opora-btn w-9 h-9 rounded-[6px] bg-[#232323] flex items-center justify-center"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="font-extrabold font-mono tabular-nums w-10 text-center">{castRate}/с</span>
              <button
                aria-label="Увеличить скорость"
                onClick={() => {
                  const next = Math.min(30, castRate + 2);
                  setCastRate(next);
                  updateSettings({ cast_default_rate: next });
                }}
                className="opora-btn w-9 h-9 rounded-[6px] bg-[#232323] flex items-center justify-center"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-[13px] font-bold text-[#a6a6a6]">
              Время отправки (оставьте пустым для немедленной)
            </label>
            <input
              type="datetime-local"
              value={castScheduled}
              onChange={(e) => setCastScheduled(e.target.value)}
              className="w-full bg-[#161616] border border-[#303030] rounded-[8px] px-3 py-2.5 text-[14px] font-mono text-white"
            />
          </div>

          {(castText.trim() || castImage) && (
            <div className="space-y-1.5">
              <div className="text-[12px] font-bold text-[#a6a6a6] uppercase">Предпросмотр</div>
              <div className="bg-[#232323] border border-[#303030] rounded-[8px] overflow-hidden max-w-[88%]">
                {castImage && <img src={castImage} alt="Превью" className="w-full max-h-48 object-cover" />}
                <div className="p-3 text-[14px] whitespace-pre-wrap leading-relaxed">
                  {castText.trim() || "Текст сообщения..."}
                </div>
              </div>
            </div>
          )}

          <button
            disabled={sendingCast || !castText.trim()}
            onClick={sendBroadcast}
            className="opora-btn surface-orange w-full bg-[#ff8a1f] disabled:opacity-40 text-black font-black min-h-[52px] rounded-[8px] flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            {sendingCast ? "Запускаем..." : castScheduled ? "Запланировать рассылку" : "Отправить сейчас"}
          </button>

          {owner.broadcasts?.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="text-[13px] font-bold text-[#a6a6a6]">История рассылок</div>
              {owner.broadcasts.map((b: any) => (
                <div key={b.id} className="bg-[#161616] border border-[#303030] rounded-[8px] p-3 text-[13px] space-y-1">
                  <div className="flex justify-between">
                    <span className="font-bold text-[#ff8a1f]">
                      {b.audience === "admins" ? "Админам" : b.audience === "streak" ? "С огоньком" : "Всем"}
                    </span>
                    <span className="font-mono text-[#a6a6a6]">
                      {b.status === "sent"
                        ? `Отправлено: ${b.sent_count}`
                        : b.status === "sending"
                        ? "Отправляется..."
                        : "Запланирована"}
                    </span>
                  </div>
                  <div className="text-white line-clamp-2">{b.text}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 7. ПРАВИЛА: СМЕНА, ВЛАДЕЛЕЦ В СОЗЫВЕ, ЧАСЫ СМЕНЫ, ЭКСТРЕННАЯ ПОМОЩЬ, СНЕГ, БЭКАПЫ */}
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
              label="Владелец в созыве"
              desc="Показывать вас на витрине и тегать в созывах смены"
              onToggle={() =>
                updateSettings(
                  { owner_takes_orders: !Boolean(settings.owner_takes_orders ?? true) },
                  !Boolean(settings.owner_takes_orders ?? true) ? "Вы участвуете в созыве" : "Вы скрыты из созыва"
                )
              }
            />

            <SpecSwitch
              checked={Boolean(settings.shift_hours_enabled ?? false)}
              label="Часы работы смены"
              desc="Вне часов смены админов не тегаем — клиенту отвечает Weriti"
              onToggle={() =>
                updateSettings(
                  { shift_hours_enabled: !Boolean(settings.shift_hours_enabled ?? false) },
                  !Boolean(settings.shift_hours_enabled ?? false) ? "Часы смены включены" : "Смена работает 24/7"
                )
              }
            />

            {Boolean(settings.shift_hours_enabled) && (
              <div className="bg-[#161616] border border-[#303030] rounded-[8px] p-3.5 grid grid-cols-3 gap-2 text-center m-in-fast">
                <div>
                  <div className="text-[12px] text-[#a6a6a6] mb-1">Начало</div>
                  <div className="flex items-center justify-center gap-1">
                    <button
                      onClick={() => updateSettings({ shift_start_hour: (Number(settings.shift_start_hour ?? 9) + 23) % 24 })}
                      className="w-7 h-7 bg-[#232323] rounded-[6px] flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono font-bold text-[14px] w-11">
                      {String(settings.shift_start_hour ?? 9).padStart(2, "0")}:00
                    </span>
                    <button
                      onClick={() => updateSettings({ shift_start_hour: (Number(settings.shift_start_hour ?? 9) + 1) % 24 })}
                      className="w-7 h-7 bg-[#232323] rounded-[6px] flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[#a6a6a6] mb-1">Конец</div>
                  <div className="flex items-center justify-center gap-1">
                    <button
                      onClick={() => updateSettings({ shift_end_hour: (Number(settings.shift_end_hour ?? 23) + 23) % 24 })}
                      className="w-7 h-7 bg-[#232323] rounded-[6px] flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono font-bold text-[14px] w-11">
                      {String(settings.shift_end_hour ?? 23).padStart(2, "0")}:00
                    </span>
                    <button
                      onClick={() => updateSettings({ shift_end_hour: (Number(settings.shift_end_hour ?? 23) + 1) % 24 })}
                      className="w-7 h-7 bg-[#232323] rounded-[6px] flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[#a6a6a6] mb-1">Час. пояс</div>
                  <div className="flex items-center justify-center gap-1">
                    <button
                      onClick={() => updateSettings({ shift_tz_offset: Math.max(-12, Number(settings.shift_tz_offset ?? 3) - 1) })}
                      className="w-7 h-7 bg-[#232323] rounded-[6px] flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono font-bold text-[13px] w-11">
                      UTC{Number(settings.shift_tz_offset ?? 3) >= 0 ? "+" : ""}
                      {settings.shift_tz_offset ?? 3}
                    </span>
                    <button
                      onClick={() => updateSettings({ shift_tz_offset: Math.min(12, Number(settings.shift_tz_offset ?? 3) + 1) })}
                      className="w-7 h-7 bg-[#232323] rounded-[6px] flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            <SpecSwitch
              checked={Boolean(settings.crisis_help_enabled ?? true)}
              label="Экстренная помощь"
              desc="Автоматически слать контакты помощи и звать всю смену при тревожных словах"
              onToggle={() =>
                updateSettings(
                  { crisis_help_enabled: !Boolean(settings.crisis_help_enabled ?? true) },
                  !Boolean(settings.crisis_help_enabled ?? true) ? "Экстренная помощь включена" : "Экстренная помощь выключена"
                )
              }
            />

            {Boolean(settings.crisis_help_enabled ?? true) && (
              <div className="space-y-2 m-in-fast">
                <textarea
                  rows={3}
                  value={textsForm.crisis_help_text}
                  onChange={(e) => setTextsForm({ ...textsForm, crisis_help_text: e.target.value })}
                  className="w-full bg-[#161616] border border-[#303030] rounded-[8px] p-3 text-[13px] text-white"
                />
                <button
                  onClick={() => updateSettings({ crisis_help_text: textsForm.crisis_help_text }, "Текст экстренной помощи сохранён")}
                  className="opora-btn w-full bg-[#232323] text-white font-bold text-[13px] py-2.5 rounded-[8px]"
                >
                  Сохранить текст экстренной помощи
                </button>
              </div>
            )}

            <SpecSwitch
              checked={Boolean(settings.snow_enabled ?? true)}
              label="Новогодний снег"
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
                <div className="text-[13px] text-[#a6a6a6]">Пауза между пингами в General</div>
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
              { key: "streak_pauses_default", label: "Пауз в запасе у Огонька", val: settings.streak_pauses_default ?? 1, min: 0, max: 10 },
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

      {/* 8. ОПОРЫШ ВЛАДЕЛЬЦА */}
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

      {/* 8 вкладок в 2 ряда по 4 (точно по разделам 02, 14, 17 PDF) */}
      <BottomNav
        activeId={tab}
        onChange={onTabChange}
        items={[
          { id: "summary", label: "Сводка", icon: <BarChart2 className="w-5 h-5" /> },
          { id: "team", label: "Команда", icon: <Users className="w-5 h-5" />, badge: owner?.pendingVacations?.length || 0 },
          { id: "groups", label: "Группы", icon: <MessagesSquare className="w-5 h-5" /> },
          { id: "clients", label: "Клиенты", icon: <Heart className="w-5 h-5" /> },
          { id: "operator", label: "Оператор", icon: <Sparkles className="w-5 h-5" /> },
          { id: "broadcast", label: "Рассылка", icon: <Send className="w-5 h-5" /> },
          { id: "rules", label: "Правила", icon: <SlidersHorizontal className="w-5 h-5" /> },
          { id: "pet", label: "Опорыш", icon: <Droplet className="w-5 h-5" /> },
        ]}
      />
    </div>
  );
}
