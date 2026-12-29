import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { callBotInternal } from "@/lib/botClient";
import { emitEvent } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Нет авторизации" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const orderId = Number(body.orderId);
  const ratings: Array<{ adminRole: "main" | "temp"; stars: number }> = Array.isArray(body.ratings)
    ? body.ratings
    : [{ adminRole: body.adminRole === "temp" ? "temp" : "main", stars: Number(body.stars) }];

  if (!orderId || ratings.length === 0) {
    return NextResponse.json({ error: "Укажите заказ и оценку от 1 до 5" }, { status: 400 });
  }

  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT id, client_id, main_admin_id, temp_admin_id FROM orders WHERE id = $1 AND client_id = $2`,
    [orderId, auth.telegramId]
  );
  const order = rows[0];
  if (!order) return NextResponse.json({ error: "Заказ не найден" }, { status: 404 });

  for (const r of ratings) {
    const stars = Math.round(Number(r.stars));
    if (stars < 1 || stars > 5) {
      return NextResponse.json({ error: "Оценка должна быть от 1 до 5" }, { status: 400 });
    }
    const targetAdminId = r.adminRole === "temp" ? order.temp_admin_id : order.main_admin_id;
    if (!targetAdminId) continue;

    await pool.query(
      `INSERT INTO order_ratings (order_id, client_id, admin_id, admin_role, stars)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (order_id, admin_id) DO UPDATE SET stars = EXCLUDED.stars`,
      [orderId, auth.telegramId, targetAdminId, r.adminRole, stars]
    );
  }

  await emitEvent("order.rated", "owner", { orderId });
  const botRes = await callBotInternal("/internal/rated", { clientId: auth.telegramId, orderId }).catch(() => null);
  if (!botRes) {
    await emitEvent("order.rated_web", "client", { clientId: auth.telegramId, orderId }, auth.telegramId);
  }

  return NextResponse.json({ ok: true });
}
