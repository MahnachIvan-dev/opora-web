import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { callBotInternal } from "@/lib/botClient";
import { emitEvent } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Не удалось подтвердить сессию Telegram" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const category = body.category === "tarot" ? "tarot" : "chat";
  const requestedAdminId = body.adminId ? Number(body.adminId) : null;
  const isDirect = Boolean(body.isDirect);

  const pool = getPool();
  const { rows: uRows } = await pool.query("SELECT is_banned, anonymous_mode FROM users WHERE telegram_id = $1", [auth.telegramId]);
  if (uRows[0]?.is_banned) {
    return NextResponse.json({ error: "Ваш аккаунт заблокирован" }, { status: 403 });
  }

  try {
    const botRes = await callBotInternal("/internal/order", {
      clientId: auth.telegramId,
      category,
      requestedAdminId,
      isDirect,
    });
    if (botRes) {
      return NextResponse.json({ ok: true, order: botRes.order });
    }
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Не удалось связаться с ботом для создания заказа" }, { status: 400 });
  }

  // Fallback если BOT_INTERNAL_URL не задан
  const { rows } = await pool.query(
    `INSERT INTO orders (client_id, category, is_anonymous, status, main_admin_id, requested_admin_id, is_direct)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, category, status, created_at`,
    [
      auth.telegramId,
      category,
      uRows[0]?.anonymous_mode ?? true,
      isDirect ? "active" : "calling",
      isDirect ? requestedAdminId : null,
      requestedAdminId,
      isDirect,
    ]
  );
  await emitEvent("order.created", "all", { orderId: rows[0].id, category });
  return NextResponse.json({ ok: true, order: rows[0] });
}
