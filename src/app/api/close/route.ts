import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { callBotInternal } from "@/lib/botClient";
import { emitEvent, logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Нет авторизации" }, { status: 401 });
  if (!auth.isAdmin && !auth.isOwner) {
    return NextResponse.json({ error: "Закрывать диалог может только админ или владелец" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const orderId = Number(body.orderId);
  const action = body.action === "keep" ? "keep" : body.action === "return" ? "return" : "close";
  if (!orderId) return NextResponse.json({ error: "Не указан номер заказа" }, { status: 400 });

  const pool = getPool();

  if (action === "keep") {
    await pool.query(`UPDATE orders SET status = 'active' WHERE id = $1 AND status = 'close_requested'`, [orderId]);
    await logAudit(auth.telegramId, auth.isOwner ? "owner" : "admin", "order.keep", "order", orderId);
    await emitEvent("order.updated", "all", { orderId, status: "active" });
    return NextResponse.json({ ok: true, status: "active" });
  }

  if (action === "return") {
    try {
      await callBotInternal("/internal/return-order", { orderId, adminId: auth.telegramId });
      return NextResponse.json({ ok: true, status: "calling" });
    } catch {
      await pool.query(`UPDATE orders SET status = 'calling', calls_sent = 0 WHERE id = $1`, [orderId]);
      await emitEvent("order.updated", "all", { orderId, status: "calling" });
      return NextResponse.json({ ok: true, status: "calling" });
    }
  }

  try {
    const botRes = await callBotInternal("/internal/close", { orderId, adminId: auth.telegramId });
    if (!botRes) {
      await pool.query(
        `UPDATE orders SET status = 'closed', closed_at = NOW(), closed_by = $2, awaiting_review = TRUE WHERE id = $1`,
        [orderId, auth.telegramId]
      );
      await logAudit(auth.telegramId, auth.isOwner ? "owner" : "admin", "order.close", "order", orderId);
      await emitEvent("order.closed", "all", { orderId });
    }
    return NextResponse.json({ ok: true, status: "closed" });
  } catch (err: any) {
    // Даже если бот недоступен по внутреннему URL, закрываем в базе, чтобы UI не зависал
    await pool.query(
      `UPDATE orders SET status = 'closed', closed_at = NOW(), closed_by = $2, awaiting_review = TRUE WHERE id = $1`,
      [orderId, auth.telegramId]
    );
    await emitEvent("order.closed", "all", { orderId });
    return NextResponse.json({ ok: true, status: "closed", warning: err?.message });
  }
}
