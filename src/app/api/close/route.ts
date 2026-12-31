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
  const action =
    body.action === "keep"
      ? "keep"
      : body.action === "return"
      ? "return"
      : body.action === "approve_change"
      ? "approve_change"
      : "close";
  if (!orderId) return NextResponse.json({ error: "Не указан номер заказа" }, { status: 400 });

  const pool = getPool();

  if (action === "keep") {
    await pool.query(
      `UPDATE orders SET status = 'active' WHERE id = $1 AND status IN ('close_requested', 'change_requested')`,
      [orderId]
    );
    await logAudit(auth.telegramId, auth.isOwner ? "owner" : "admin", "order.keep", "order", orderId);
    await emitEvent("order.updated", "all", { orderId, status: "active" });
    return NextResponse.json({ ok: true, status: "active" });
  }

  if (action === "approve_change") {
    try {
      const botRes = await callBotInternal("/internal/approve-change", { orderId, adminId: auth.telegramId });
      if (botRes) return NextResponse.json({ ok: true, status: "changed" });
    } catch {}
    await emitEvent("order.approve_change_web", "all", { orderId, adminId: auth.telegramId });
    return NextResponse.json({ ok: true, status: "changed" });
  }

  if (action === "return") {
    try {
      const botRes = await callBotInternal("/internal/return-order", { orderId, adminId: auth.telegramId });
      if (botRes) return NextResponse.json({ ok: true, status: "calling" });
    } catch {}
    await emitEvent("order.return_web", "all", { orderId, adminId: auth.telegramId });
    return NextResponse.json({ ok: true, status: "calling" });
  }

  try {
    const botRes = await callBotInternal("/internal/close", { orderId, adminId: auth.telegramId });
    if (botRes) return NextResponse.json({ ok: true, status: "closed" });
  } catch {}

  await pool.query(
    `UPDATE orders SET status = 'closed', closed_at = NOW(), closed_by = $2, awaiting_review = TRUE WHERE id = $1`,
    [orderId, auth.telegramId]
  );
  await emitEvent("order.close_web", "all", { orderId, adminId: auth.telegramId });
  await emitEvent("order.closed", "all", { orderId });
  return NextResponse.json({ ok: true, status: "closed" });
}
