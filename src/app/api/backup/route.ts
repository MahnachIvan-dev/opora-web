import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { callBotInternal } from "@/lib/botClient";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Нет авторизации" }, { status: 401 });
  if (!auth.isOwner) return NextResponse.json({ error: "Бэкапы доступны только владельцу" }, { status: 403 });

  try {
    const res = await callBotInternal("/internal/backup", { ownerId: auth.telegramId });
    if (!res) {
      return NextResponse.json(
        { error: "На Vercel не задан BOT_INTERNAL_URL — укажите https://домен-бота.bothost.tech" },
        { status: 503 }
      );
    }
    return NextResponse.json({ ok: true, ...res });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Ошибка создания бэкапа" }, { status: 500 });
  }
}
