import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { applyDecay, computeStage } from "@/lib/pet";
import { emitEvent } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Нет авторизации" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const action = body.action as "paint" | "sleep" | "play";
  const petId = Number(body.petId);
  if (!["paint", "sleep", "play"].includes(action) || !petId) {
    return NextResponse.json({ error: "Некорректное действие для Капли" }, { status: 400 });
  }

  const pool = getPool();
  const { rows } = await pool.query("SELECT * FROM pets WHERE id = $1", [petId]);
  const pet = rows[0];
  if (!pet) return NextResponse.json({ error: "Питомец не найден" }, { status: 404 });

  const isOwnerOfPet = Number(pet.owner_telegram_id) === auth.telegramId || auth.isOwner;
  if (!isOwnerOfPet) {
    const { rows: inv } = await pool.query(
      `SELECT 1 FROM pet_invites WHERE pet_id = $1 AND expires_at > NOW() LIMIT 1`,
      [petId]
    );
    const { rows: pin } = await pool.query(
      `SELECT 1 FROM client_admins WHERE client_id = $1 AND admin_id = $2 AND active = TRUE LIMIT 1`,
      [auth.telegramId, pet.owner_telegram_id]
    );
    if (!inv[0] && !pin[0]) {
      return NextResponse.json({ error: "Приглашение истекло или нет доступа к этому питомцу" }, { status: 403 });
    }
  }

  const decayed = applyDecay(pet);
  let { paint, sleep, mood } = decayed;
  let xp = Math.min(100, Number(pet.xp));

  if (action === "paint") {
    paint = Math.min(100, paint + 25);
    xp = Math.min(100, xp + 2);
  } else if (action === "sleep") {
    sleep = Math.min(100, sleep + 30);
  } else if (action === "play") {
    mood = Math.min(100, mood + 25);
    sleep = Math.max(0, sleep - 5);
    xp = Math.min(100, xp + 3);
  }

  const stage = computeStage(xp);
  const { rows: updated } = await pool.query(
    `UPDATE pets SET paint = $2, sleep = $3, mood = $4, xp = $5, stage = $6, last_decay_at = NOW()
     WHERE id = $1 RETURNING *`,
    [petId, paint, sleep, mood, xp, stage]
  );

  await emitEvent("pet.updated", "all", { petId, stage, paint, sleep, mood, xp });
  return NextResponse.json({
    ok: true,
    pet: {
      id: Number(updated[0].id),
      stage: updated[0].stage,
      xp: Number(updated[0].xp),
      paint: Number(updated[0].paint),
      sleep: Number(updated[0].sleep),
      mood: Number(updated[0].mood),
      hasHeadphones: Boolean(updated[0].has_headphones),
    },
  });
}
