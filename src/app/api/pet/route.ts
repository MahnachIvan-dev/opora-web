import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { applyDecay, computeStageByLevel, xpForNextLevel } from "@/lib/pet";
import { emitEvent } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Нет авторизации" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const rawAction = String(body.action || "");
  const action = rawAction === "paint" ? "food" : (rawAction as "food" | "sleep" | "play" | "clean");
  const petId = Number(body.petId);
  if (!["food", "sleep", "play", "clean"].includes(action) || !petId) {
    return NextResponse.json({ error: "Некорректное действие для Опорыша" }, { status: 400 });
  }

  const pool = getPool();
  const { rows } = await pool.query("SELECT * FROM pets WHERE id = $1", [petId]);
  const pet = rows[0];
  if (!pet) return NextResponse.json({ error: "Опорыш не найден" }, { status: 404 });

  const isOwnerOfPet = Number(pet.owner_telegram_id) === auth.telegramId || auth.isOwner;
  if (!isOwnerOfPet) {
    const { rows: member } = await pool.query(
      `SELECT 1 FROM pet_members WHERE pet_id = $1 AND user_id = $2 LIMIT 1`,
      [petId, auth.telegramId]
    );
    if (!member[0]) {
      return NextResponse.json({ error: "Сначала присоединитесь к этому Опорышу по коду от админа" }, { status: 403 });
    }
  }

  const decayed = applyDecay(pet);
  let { food, sleep, mood, clean } = decayed;
  let sparks = Number(pet.sparks ?? 18);
  let level = Math.max(1, Number(pet.level ?? 1));
  let xp = Math.max(0, Number(pet.xp ?? 0));

  if (action === "food") {
    if (sparks < 2) {
      return NextResponse.json({ error: "Недостаточно искр (нужно ✦ 2). Поиграйте с Опорышем бесплатно!" }, { status: 400 });
    }
    sparks -= 2;
    food = Math.min(100, food + 25);
    xp += 20;
  } else if (action === "clean") {
    if (sparks < 1) {
      return NextResponse.json({ error: "Недостаточно искр (нужно ✦ 1). Поиграйте с Опорышем бесплатно!" }, { status: 400 });
    }
    sparks -= 1;
    clean = Math.min(100, clean + 30);
    xp += 15;
  } else if (action === "sleep") {
    sleep = Math.min(100, sleep + 30);
    xp += 10;
  } else if (action === "play") {
    mood = Math.min(100, mood + 25);
    sleep = Math.max(0, sleep - 5);
    clean = Math.max(0, clean - 5);
    sparks = Math.min(999, sparks + 1);
    xp += 20;
  }

  let xpNext = xpForNextLevel(level);
  while (xp >= xpNext) {
    xp -= xpNext;
    level += 1;
    sparks = Math.min(999, sparks + 3);
    xpNext = xpForNextLevel(level);
  }

  const stage = computeStageByLevel(level);
  const { rows: updated } = await pool.query(
    `UPDATE pets
     SET food = $2, paint = $2, sleep = $3, mood = $4, clean = $5,
         sparks = $6, level = $7, xp = $8, stage = $9, last_decay_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [petId, food, sleep, mood, clean, sparks, level, xp, stage]
  );

  await emitEvent("pet.updated", "all", { petId, level, xp, sparks });
  return NextResponse.json({
    ok: true,
    pet: {
      id: Number(updated[0].id),
      name: updated[0].name || "Опорыш",
      level: Number(updated[0].level),
      xp: Number(updated[0].xp),
      xpToNext: xpForNextLevel(Number(updated[0].level)),
      sparks: Number(updated[0].sparks),
      stage: updated[0].stage,
      food: Number(updated[0].food),
      sleep: Number(updated[0].sleep),
      mood: Number(updated[0].mood),
      clean: Number(updated[0].clean),
      hasHeadphones: Boolean(updated[0].has_headphones),
    },
  });
}
