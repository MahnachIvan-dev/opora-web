import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool, ensureSettingsRow } from "@/lib/db";
import { emitEvent, logAudit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Нет авторизации" }, { status: 401 });
  if (!auth.isOwner) return NextResponse.json({ error: "Доступно только владельцу" }, { status: 403 });

  const settings = await ensureSettingsRow();
  return NextResponse.json({ settings });
}

export async function PUT(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Нет авторизации" }, { status: 401 });
  if (!auth.isOwner) return NextResponse.json({ error: "Доступно только владельцу" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const current = await ensureSettingsRow();

  const callMode = body.call_mode === "choose" ? "choose" : body.call_mode === "all" ? "all" : current.call_mode;
  const callCount = body.call_count != null ? Math.min(20, Math.max(1, Number(body.call_count))) : current.call_count;
  const defaultMaxClients =
    body.default_max_clients != null ? Math.min(50, Math.max(1, Number(body.default_max_clients))) : current.default_max_clients;
  const quietHours = body.quiet_hours != null ? Math.min(168, Math.max(1, Number(body.quiet_hours))) : current.quiet_hours;
  const fallbackMode =
    body.fallback_mode === "call" ? "call" : body.fallback_mode === "offer" ? "offer" : current.fallback_mode;
  const vacCurr =
    body.vacation_days_current_month != null
      ? Math.min(31, Math.max(0, Number(body.vacation_days_current_month)))
      : current.vacation_days_current_month;
  const vacNext =
    body.vacation_days_next_month != null
      ? Math.min(31, Math.max(0, Number(body.vacation_days_next_month)))
      : current.vacation_days_next_month;

  const pool = getPool();
  const { rows } = await pool.query(
    `UPDATE app_settings
     SET call_mode = $1,
         call_count = $2,
         default_max_clients = $3,
         quiet_hours = $4,
         fallback_mode = $5,
         vacation_days_current_month = $6,
         vacation_days_next_month = $7
     WHERE id = 1
     RETURNING *`,
    [callMode, callCount, defaultMaxClients, quietHours, fallbackMode, vacCurr, vacNext]
  );

  // Обновляем лимит клиентов у активных админов при изменении правила
  if (body.default_max_clients != null) {
    await pool.query("UPDATE admins SET max_clients = $1 WHERE is_active = TRUE", [defaultMaxClients]);
  }

  await logAudit(auth.telegramId, "owner", "settings.updated", "settings", 1, body);
  await emitEvent("settings.updated", "all", { settings: rows[0] });

  return NextResponse.json({ ok: true, settings: rows[0] });
}
