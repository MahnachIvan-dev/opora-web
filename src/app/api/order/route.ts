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
  const { rows: uRows } = await pool.query("SELECT is_banned FROM users WHERE telegram_id = $1", [auth.telegramId]);
  if (uRows[0]?.is_banned) {
    return NextResponse.json({ error: "Ваш аккаунт заблокирован" }, { status: 403 });
  }

  // Если уже есть открытый диалог именно с этим админом — просто переключаем активный чат на него!
  if (requestedAdminId) {
    const { rows: sameAdm } = await pool.query(
      `SELECT id, category, status FROM orders
       WHERE client_id = $1
         AND status IN ('queued', 'calling', 'active', 'close_requested', 'change_requested')
         AND ($2 IN (main_admin_id, temp_admin_id, requested_admin_id))
       ORDER BY id DESC LIMIT 1`,
      [auth.telegramId, requestedAdminId]
    );
    if (sameAdm[0]) {
      await pool.query("UPDATE users SET active_order_id = $2 WHERE telegram_id = $1", [auth.telegramId, sameAdm[0].id]);
      await emitEvent("order.updated", "client", { activeOrderId: sameAdm[0].id }, auth.telegramId);
      return NextResponse.json({ ok: true, order: sameAdm[0], switched: true });
    }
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
    const msg = String(err?.message || "");
    if (msg.includes("группы") || msg.includes("заблокирован")) {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
  }

  const { rows: grRows } = await pool.query(
    `SELECT chat_id FROM work_groups
     WHERE status = 'active' AND chat_id IS NOT NULL AND (category = $1 OR category = 'all')
     ORDER BY CASE WHEN category = $1 THEN 0 ELSE 1 END, connected_at DESC NULLS LAST
     LIMIT 1`,
    [category]
  );
  if (!grRows[0]) {
    return NextResponse.json(
      { error: "Нет подключённой рабочей группы. Владельцу нужно подключить группу командой /connect КОД." },
      { status: 400 }
    );
  }

  const { rows } = await pool.query(
    `INSERT INTO orders (client_id, category, is_anonymous, status, main_admin_id, requested_admin_id, is_direct, group_chat_id, claimed_at)
     VALUES ($1, $2, TRUE, $3, $4, $5, $6, $7, $8)
     RETURNING id, category, status, created_at`,
    [
      auth.telegramId,
      category,
      isDirect && requestedAdminId ? "active" : "calling",
      isDirect && requestedAdminId ? requestedAdminId : null,
      requestedAdminId,
      isDirect,
      grRows[0].chat_id,
      isDirect && requestedAdminId ? new Date() : null,
    ]
  );

  await pool.query("UPDATE users SET active_order_id = $2 WHERE telegram_id = $1", [auth.telegramId, rows[0].id]);
  await emitEvent("order.created_web", "all", { orderId: rows[0].id, category });
  await emitEvent("order.created", "all", { orderId: rows[0].id, category });
  return NextResponse.json({ ok: true, order: rows[0] });
}
