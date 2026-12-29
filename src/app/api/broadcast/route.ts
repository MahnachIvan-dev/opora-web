import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool, ensureWebSchema } from "@/lib/db";
import { callBotInternal } from "@/lib/botClient";
import { emitEvent } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth?.isOwner) {
    return NextResponse.json({ error: "Рассылка доступна только владельцу" }, { status: 403 });
  }

  await ensureWebSchema();
  const body = await req.json().catch(() => ({}));
  const audience = ["all", "streak", "admins"].includes(body.audience) ? body.audience : "all";
  const text = String(body.text || "").trim().slice(0, 3500);
  const pinMessage = Boolean(body.pinMessage);
  const ratePerSec = Math.min(30, Math.max(1, Number(body.ratePerSec || 20)));
  const scheduledAtRaw = body.scheduledAt ? new Date(String(body.scheduledAt)) : null;
  const scheduledAt =
    scheduledAtRaw && !Number.isNaN(scheduledAtRaw.getTime()) && scheduledAtRaw.getTime() > Date.now() + 15_000
      ? scheduledAtRaw.toISOString()
      : null;

  const imageDataUrl =
    typeof body.imageDataUrl === "string" && body.imageDataUrl.startsWith("data:image/") && body.imageDataUrl.length < 700_000
      ? body.imageDataUrl
      : null;

  if (!text) {
    return NextResponse.json({ error: "Введите текст рассылки" }, { status: 400 });
  }

  const pool = getPool();
  const { rows } = await pool.query(
    `INSERT INTO broadcasts (audience, text, image_data_url, pin_message, rate_per_sec, scheduled_at, status, created_by)
     VALUES ($1, $2, $3, $4, $5, $6::timestamptz, 'pending', $7)
     RETURNING id, audience, text, pin_message, rate_per_sec, scheduled_at, status, sent_count, failed_count, created_at`,
    [audience, text, imageDataUrl, pinMessage, ratePerSec, scheduledAt, auth.telegramId]
  );

  const broadcast = rows[0];

  if (!scheduledAt) {
    const botRes = await callBotInternal("/internal/broadcast", { broadcastId: broadcast.id }).catch(() => null);
    if (!botRes) {
      await emitEvent("broadcast.requested", "owner", { broadcastId: broadcast.id });
    }
  } else {
    await emitEvent("broadcast.updated", "owner", { id: broadcast.id, status: "pending" });
  }

  return NextResponse.json({ ok: true, broadcast });
}
