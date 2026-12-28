import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool, ensureSettingsRow } from "@/lib/db";
import { emitEvent, logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth?.isOwner) return NextResponse.json({ error: "Доступно только владельцу" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const telegramId = Number(body.telegramId);
  const displayName = String(body.displayName || "").trim().slice(0, 50);
  let tag = String(body.tag || "").trim().slice(0, 50);
  const category = body.category === "tarot" ? "tarot" : "chat";

  if (!telegramId || !displayName || !tag) {
    return NextResponse.json({ error: "Заполните ID, имя и тег админа" }, { status: 400 });
  }
  if (!tag.startsWith("@")) tag = `@${tag}`;

  const pool = getPool();
  const settings = await ensureSettingsRow();

  await pool.query(
    `INSERT INTO admins (telegram_id, display_name, tag, category, max_clients, is_active)
     VALUES ($1, $2, $3, $4, $5, TRUE)
     ON CONFLICT (telegram_id) DO UPDATE
     SET display_name = EXCLUDED.display_name,
         tag = EXCLUDED.tag,
         category = EXCLUDED.category,
         is_active = TRUE,
         fired_at = NULL`,
    [telegramId, displayName, tag, category, settings.default_max_clients]
  );

  await pool.query(`INSERT INTO pets (owner_telegram_id) VALUES ($1) ON CONFLICT (owner_telegram_id) DO NOTHING`, [telegramId]);

  await logAudit(auth.telegramId, "owner", "admin.added", "admin", telegramId, { displayName, tag, category });
  await emitEvent("admin.updated", "all", { adminId: telegramId });

  return NextResponse.json({ ok: true });
}

export async function PUT(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth?.isOwner) return NextResponse.json({ error: "Доступно только владельцу" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const adminId = Number(body.telegramId);
  if (!adminId) return NextResponse.json({ error: "Не указан ID" }, { status: 400 });

  const pool = getPool();
  if (body.category && ["chat", "tarot"].includes(body.category)) {
    await pool.query("UPDATE admins SET category = $2 WHERE telegram_id = $1", [adminId, body.category]);
  }
  if (body.maxClients != null) {
    const mc = Math.min(50, Math.max(1, Number(body.maxClients)));
    await pool.query("UPDATE admins SET max_clients = $2 WHERE telegram_id = $1", [adminId, mc]);
  }
  if (body.displayName) {
    await pool.query("UPDATE admins SET display_name = $2 WHERE telegram_id = $1", [
      adminId,
      String(body.displayName).trim().slice(0, 50),
    ]);
  }

  await logAudit(auth.telegramId, "owner", "admin.edited", "admin", adminId, body);
  await emitEvent("admin.updated", "all", { adminId });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth?.isOwner) return NextResponse.json({ error: "Доступно только владельцу" }, { status: 403 });

  const adminId = Number(req.nextUrl.searchParams.get("id"));
  if (!adminId) return NextResponse.json({ error: "Не указан ID админа" }, { status: 400 });

  const pool = getPool();
  await pool.query("UPDATE admins SET is_active = FALSE, fired_at = NOW() WHERE telegram_id = $1", [adminId]);
  await logAudit(auth.telegramId, "owner", "admin.fired", "admin", adminId);
  await emitEvent("admin.updated", "all", { adminId, fired: true });

  return NextResponse.json({ ok: true });
}
