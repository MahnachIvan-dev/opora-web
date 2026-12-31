import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { emitEvent } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Нет авторизации" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const code = String(body.code || "").trim().toUpperCase();
  if (!code) return NextResponse.json({ error: "Введите код приглашения" }, { status: 400 });

  const pool = getPool();
  const { rows: invRows } = await pool.query(
    `SELECT i.*, p.owner_telegram_id, p.name AS pet_name
     FROM pet_invites i
     JOIN pets p ON p.id = i.pet_id
     WHERE UPPER(i.token) = $1
       AND i.revoked_at IS NULL
       AND i.used_at IS NULL
       AND i.expires_at > NOW()
     LIMIT 1`,
    [code]
  );

  const inv = invRows[0];
  if (!inv) {
    return NextResponse.json({ error: "Код неверный, уже использован или истёк" }, { status: 404 });
  }

  if (Number(inv.owner_telegram_id) === auth.telegramId) {
    return NextResponse.json({ error: "Это ваш собственный Опорыш" }, { status: 400 });
  }

  const { rows: already } = await pool.query(
    "SELECT 1 FROM pet_members WHERE pet_id = $1 AND user_id = $2",
    [inv.pet_id, auth.telegramId]
  );
  if (already[0]) {
    return NextResponse.json({ ok: true, alreadyJoined: true, petId: Number(inv.pet_id) });
  }

  const { rows: cntRows } = await pool.query<{ cnt: number }>(
    "SELECT COUNT(*)::int AS cnt FROM pet_members WHERE pet_id = $1",
    [inv.pet_id]
  );
  if (Number(cntRows[0]?.cnt ?? 0) >= 3) {
    return NextResponse.json({ error: "У этого Опорыша уже максимум со-родителей (3 из 3)" }, { status: 409 });
  }

  await pool.query(
    `INSERT INTO pet_members (pet_id, user_id, role) VALUES ($1, $2, 'co_parent') ON CONFLICT DO NOTHING`,
    [inv.pet_id, auth.telegramId]
  );
  await pool.query(
    `UPDATE pet_invites SET used_by = $2, used_at = NOW(), client_id = $2 WHERE id = $1`,
    [inv.id, auth.telegramId]
  );

  await emitEvent("pet.updated", "all", { petId: Number(inv.pet_id), joinedUserId: auth.telegramId });
  return NextResponse.json({ ok: true, petId: Number(inv.pet_id), petName: inv.pet_name || "Опорыш" });
}
