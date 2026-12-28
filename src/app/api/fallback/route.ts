import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { emitEvent, logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Нет авторизации" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const action = body.action as "temp" | "wait" | "clear";
  const pool = getPool();

  if (action === "wait") {
    const orderId = Number(body.orderId);
    await pool.query(
      `UPDATE orders SET wait_until = NOW() + INTERVAL '24 hours', wait_reminded = FALSE
       WHERE id = $1 AND client_id = $2`,
      [orderId, auth.telegramId]
    );
    return NextResponse.json({ ok: true, message: "Хорошо, напомним через сутки и больше не будем торопить." });
  }

  if (action === "temp") {
    const orderId = Number(body.orderId);
    const { rows: ord } = await pool.query(`SELECT * FROM orders WHERE id = $1 AND client_id = $2`, [
      orderId,
      auth.telegramId,
    ]);
    const order = ord[0];
    if (!order) return NextResponse.json({ error: "Заказ не найден" }, { status: 404 });

    const { rows: free } = await pool.query(
      `SELECT a.telegram_id, a.display_name
       FROM admins a
       WHERE a.is_active = TRUE
         AND a.category = $1
         AND a.telegram_id <> COALESCE($2, 0)
         AND NOT EXISTS (
           SELECT 1 FROM admin_vacations v
           WHERE v.admin_id = a.telegram_id AND v.vacation_date = CURRENT_DATE AND v.status = 'approved'
         )
         AND (
           SELECT COUNT(*)::int FROM orders o
           WHERE o.status IN ('active', 'close_requested')
             AND (o.main_admin_id = a.telegram_id OR o.temp_admin_id = a.telegram_id)
         ) < a.max_clients
       LIMIT 1`,
      [order.category, order.main_admin_id]
    );

    if (!free[0]) {
      return NextResponse.json({ error: "Сейчас все свободные админы заняты, попробуйте чуть позже" }, { status: 409 });
    }

    await pool.query(`UPDATE orders SET temp_admin_id = $2 WHERE id = $1`, [orderId, free[0].telegram_id]);
    await pool.query(
      `INSERT INTO client_admins (client_id, admin_id, role, active)
       VALUES ($1, $2, 'temp', TRUE)
       ON CONFLICT DO NOTHING`,
      [auth.telegramId, free[0].telegram_id]
    );

    await emitEvent("fallback.assigned", "all", { orderId, tempAdminName: free[0].display_name });
    return NextResponse.json({ ok: true, tempAdminName: free[0].display_name });
  }

  if (action === "clear") {
    if (!auth.isOwner) return NextResponse.json({ error: "Только владелец может снять подмену вручную" }, { status: 403 });
    const clientId = Number(body.clientId);
    await pool.query(
      `UPDATE client_admins SET active = FALSE, deactivated_at = NOW()
       WHERE client_id = $1 AND role = 'temp' AND active = TRUE`,
      [clientId]
    );
    await pool.query(
      `UPDATE orders SET temp_admin_id = NULL WHERE client_id = $1 AND status IN ('active', 'close_requested')`,
      [clientId]
    );
    await logAudit(auth.telegramId, "owner", "fallback.cleared", "user", clientId);
    await emitEvent("fallback.cleared", "all", { clientId });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Неизвестное действие" }, { status: 400 });
}
