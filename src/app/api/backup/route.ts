import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { callBotInternal } from "@/lib/botClient";
import { emitEvent } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Нет авторизации" }, { status: 401 });
  if (!auth.isOwner) return NextResponse.json({ error: "Бэкапы доступны только владельцу" }, { status: 403 });

  try {
    const res = await callBotInternal("/internal/backup", { ownerId: auth.telegramId });
    if (res) return NextResponse.json({ ok: true, ...res });
  } catch {}

  await emitEvent("backup.requested_web", "owner", { ownerId: auth.telegramId });
  return NextResponse.json({ ok: true, queued: true });
}
