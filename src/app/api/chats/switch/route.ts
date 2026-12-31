import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { emitEvent } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Нет авторизации" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const orderId = Number(body.orderId);
  if (!orderId) return NextResponse.json({ error: "Не указан диалог" }, { status: 400 });

  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT id FROM orders
     WHERE id = $1 AND client_id = $2
       AND status IN ('active', 'close_requested', 'change_requested', 'calling', 'queued')`,
    [orderId, auth.telegramId]
  );
  if (!rows[0]) {
    return NextResponse.json({ error: "Диалог не найден или уже закрыт" }, { status: 404 });
  }

  await pool.query("UPDATE users SET active_order_id = $2 WHERE telegram_id = $1", [auth.telegramId, orderId]);
  await emitEvent("order.updated", "client", { activeOrderId: orderId }, auth.telegramId);
  return NextResponse.json({ ok: true, activeOrderId: orderId });
}
