import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth?.isAdmin && !auth?.isOwner) {
    return NextResponse.json({ error: "Приглашения может создавать только админ или владелец" }, { status: 403 });
  }

  const pool = getPool();
  await pool.query(`INSERT INTO pets (owner_telegram_id) VALUES ($1) ON CONFLICT (owner_telegram_id) DO NOTHING`, [
    auth.telegramId,
  ]);
  const { rows: petRows } = await pool.query("SELECT id FROM pets WHERE owner_telegram_id = $1", [auth.telegramId]);
  const token = crypto.randomBytes(6).toString("hex");

  const { rows } = await pool.query(
    `INSERT INTO pet_invites (pet_id, token, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '2 hours')
     RETURNING token, expires_at`,
    [petRows[0].id, token]
  );

  const botUsername = process.env.NEXT_PUBLIC_BOT_USERNAME || "tochka_opory_bot";
  const link = `https://t.me/${botUsername}?startapp=pet_${rows[0].token}`;

  return NextResponse.json({ ok: true, link, expiresAt: rows[0].expires_at });
}
