import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { emitEvent, logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth?.isOwner) return NextResponse.json({ error: "Доступно только владельцу" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const category = ["chat", "tarot", "all"].includes(body.category) ? body.category : "all";
  const code = `OPORA-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  const pool = getPool();
  const { rows } = await pool.query(
    `INSERT INTO work_groups (category, connect_code, code_expires_at, status)
     VALUES ($1, $2, NOW() + INTERVAL '5 minutes', 'pending')
     RETURNING id, connect_code, code_expires_at, category, status`,
    [category, code]
  );

  await logAudit(auth.telegramId, "owner", "group.code_generated", "group", rows[0].id, { category });
  return NextResponse.json({ ok: true, pendingGroup: rows[0] });
}

export async function DELETE(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth?.isOwner) return NextResponse.json({ error: "Доступно только владельцу" }, { status: 403 });

  const groupId = Number(req.nextUrl.searchParams.get("id"));
  if (!groupId) return NextResponse.json({ error: "Не указан ID группы" }, { status: 400 });

  const pool = getPool();
  await pool.query("UPDATE work_groups SET status = 'disconnected' WHERE id = $1", [groupId]);
  await logAudit(auth.telegramId, "owner", "group.disconnected", "group", groupId);
  await emitEvent("group.updated", "owner", { groupId, status: "disconnected" });
  return NextResponse.json({ ok: true });
}
