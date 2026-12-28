import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Нет авторизации" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const anonymous = Boolean(body.anonymous);
  const pool = getPool();
  await pool.query("UPDATE users SET anonymous_mode = $2 WHERE telegram_id = $1", [auth.telegramId, anonymous]);
  return NextResponse.json({ ok: true, anonymous });
}
