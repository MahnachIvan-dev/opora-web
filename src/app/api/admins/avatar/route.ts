import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { emitEvent, logAudit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth?.isAdmin && !auth?.isOwner) {
    return NextResponse.json({ error: "Только админ может менять свой аватар" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const dataUrl = String(body.avatarDataUrl || "");
  if (!dataUrl.startsWith("data:image/") || dataUrl.length > 500_000) {
    return NextResponse.json({ error: "Некорректный формат или слишком большой размер изображения (макс. 350 КБ)" }, { status: 400 });
  }

  const pool = getPool();
  await pool.query("UPDATE admins SET avatar_data_url = $2 WHERE telegram_id = $1", [auth.telegramId, dataUrl]);
  await logAudit(auth.telegramId, "admin", "admin.avatar_updated", "admin", auth.telegramId);
  await emitEvent("admin.updated", "all", { adminId: auth.telegramId });

  return NextResponse.json({ ok: true });
}
