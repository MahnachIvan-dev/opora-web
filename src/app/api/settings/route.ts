import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool, ensureSettingsRow } from "@/lib/db";
import { emitEvent, logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Нет авторизации" }, { status: 401 });
  if (!auth.isOwner) return NextResponse.json({ error: "Доступно только владельцу" }, { status: 403 });

  const settings = await ensureSettingsRow();
  return NextResponse.json({ settings }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Нет авторизации" }, { status: 401 });
  if (!auth.isOwner) return NextResponse.json({ error: "Доступно только владельцу" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const current = await ensureSettingsRow();

  const callMode = body.call_mode === "choose" ? "choose" : body.call_mode === "all" ? "all" : current.call_mode;
  const callCount = body.call_count != null ? Math.min(20, Math.max(1, Number(body.call_count))) : current.call_count;
  const callIntervalSec =
    body.call_interval_sec != null
      ? Math.min(1800, Math.max(15, Number(body.call_interval_sec)))
      : Number(current.call_interval_sec ?? 60);
  const defaultMaxClients =
    body.default_max_clients != null
      ? Math.min(50, Math.max(1, Number(body.default_max_clients)))
      : current.default_max_clients;
  const quietHours = body.quiet_hours != null ? Math.min(168, Math.max(1, Number(body.quiet_hours))) : current.quiet_hours;
  const fallbackMode =
    body.fallback_mode === "call" ? "call" : body.fallback_mode === "offer" ? "offer" : current.fallback_mode;
  const ownerTakesOrders =
    body.owner_takes_orders != null ? Boolean(body.owner_takes_orders) : Boolean(current.owner_takes_orders ?? true);
  const snowEnabled =
    body.snow_enabled != null ? Boolean(body.snow_enabled) : Boolean(current.snow_enabled ?? true);
  const vacCurr =
    body.vacation_days_current_month != null
      ? Math.min(31, Math.max(0, Number(body.vacation_days_current_month)))
      : current.vacation_days_current_month;
  const vacNext =
    body.vacation_days_next_month != null
      ? Math.min(31, Math.max(0, Number(body.vacation_days_next_month)))
      : current.vacation_days_next_month;
  const streakPauses =
    body.streak_pauses_default != null
      ? Math.min(10, Math.max(0, Number(body.streak_pauses_default)))
      : Number(current.streak_pauses_default ?? 1);

  const operatorName =
    body.operator_name != null ? String(body.operator_name).trim().slice(0, 40) || "Weriti" : current.operator_name || "Weriti";
  const operatorCustomEmojiId =
    body.operator_custom_emoji_id !== undefined
      ? String(body.operator_custom_emoji_id || "").trim().slice(0, 40) || null
      : current.operator_custom_emoji_id;
  const operatorEmojiFallback =
    body.operator_emoji_fallback != null
      ? String(body.operator_emoji_fallback).trim().slice(0, 8) || "✨"
      : current.operator_emoji_fallback || "✨";

  const botWelcomeText =
    body.bot_welcome_text !== undefined ? String(body.bot_welcome_text).slice(0, 2000) : current.bot_welcome_text;
  const weritiWaitText =
    body.weriti_wait_text !== undefined ? String(body.weriti_wait_text).slice(0, 1000) : current.weriti_wait_text;
  const weritiConnectedText =
    body.weriti_connected_text !== undefined ? String(body.weriti_connected_text).slice(0, 1000) : current.weriti_connected_text;
  const byeTemplateText =
    body.bye_template_text !== undefined ? String(body.bye_template_text).slice(0, 1000) : current.bye_template_text;
  const weritiRatedText =
    body.weriti_rated_text !== undefined ? String(body.weriti_rated_text).slice(0, 1000) : current.weriti_rated_text;
  const weritiThanksText =
    body.weriti_thanks_text !== undefined ? String(body.weriti_thanks_text).slice(0, 1000) : current.weriti_thanks_text;
  const crisisHelpText =
    body.crisis_help_text !== undefined ? String(body.crisis_help_text).slice(0, 2000) : current.crisis_help_text;

  const pool = getPool();
  const { rows } = await pool.query(
    `UPDATE app_settings
     SET call_mode = $1,
         call_count = $2,
         call_interval_sec = $3,
         default_max_clients = $4,
         quiet_hours = $5,
         fallback_mode = $6,
         owner_takes_orders = $7,
         snow_enabled = $8,
         vacation_days_current_month = $9,
         vacation_days_next_month = $10,
         streak_pauses_default = $11,
         operator_name = $12,
         operator_custom_emoji_id = $13,
         operator_emoji_fallback = $14,
         bot_welcome_text = $15,
         weriti_wait_text = $16,
         weriti_connected_text = $17,
         bye_template_text = $18,
         weriti_rated_text = $19,
         weriti_thanks_text = $20,
         crisis_help_text = $21
     WHERE id = 1
     RETURNING *`,
    [
      callMode,
      callCount,
      callIntervalSec,
      defaultMaxClients,
      quietHours,
      fallbackMode,
      ownerTakesOrders,
      snowEnabled,
      vacCurr,
      vacNext,
      streakPauses,
      operatorName,
      operatorCustomEmojiId,
      operatorEmojiFallback,
      botWelcomeText,
      weritiWaitText,
      weritiConnectedText,
      byeTemplateText,
      weritiRatedText,
      weritiThanksText,
      crisisHelpText,
    ]
  );

  if (body.default_max_clients != null) {
    await pool.query("UPDATE admins SET max_clients = $1 WHERE is_active = TRUE", [defaultMaxClients]);
  }
  if (body.owner_takes_orders != null) {
    await pool.query("UPDATE admins SET is_active = $2 WHERE telegram_id = $1", [current.owner_id, ownerTakesOrders]);
  }

  await logAudit(auth.telegramId, "owner", "settings.updated", "settings", 1, body);
  await emitEvent("settings.updated", "all", { settings: rows[0] });

  return NextResponse.json({ ok: true, settings: rows[0] });
}
