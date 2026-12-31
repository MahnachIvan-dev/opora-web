import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { emitEvent } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth?.isAdmin && !auth?.isOwner) {
    return NextResponse.json({ error: "Создавать код может только админ или владелец" }, { status: 403 });
  }

  const pool = getPool();
  await pool.query(`INSERT INTO pets (owner_telegram_id) VALUES ($1) ON CONFLICT (owner_telegram_id) DO NOTHING`, [
    auth.telegramId,
  ]);
  const { rows: petRows } = await pool.query("SELECT id FROM pets WHERE owner_telegram_id = $1", [auth.telegramId]);
  const petId = Number(petRows[0].id);

  // Новый код отменяет предыдущий неиспользованный
  await pool.query(
    `UPDATE pet_invites SET revoked_at = NOW()
     WHERE pet_id = $1 AND used_at IS NULL AND revoked_at IS NULL`,
    [petId]
  );

  const code = `OPR-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

  const { rows } = await pool.query(
    `INSERT INTO pet_invites (pet_id, token, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '2 hours')
     RETURNING token, expires_at`,
    [petId, code]
  );

  const botUsername = process.env.NEXT_PUBLIC_BOT_USERNAME || "tochka_opory_bot";
  const link = `https://t.me/${botUsername}?start=pet_${rows[0].token}`;

  await emitEvent("pet.updated", "all", { petId });
  return NextResponse.json({ ok: true, code: rows[0].token, link, expiresAt: rows[0].expires_at });
}
