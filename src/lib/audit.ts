import { getPool } from "./db";

export async function emitEvent(
  eventType: string,
  targetRole: "all" | "client" | "admin" | "owner",
  payload: Record<string, unknown>,
  targetTelegramId?: number | null
) {
  const pool = getPool();
  await pool.query(
    `INSERT INTO realtime_events (event_type, target_role, target_telegram_id, payload)
     VALUES ($1, $2, $3, $4::jsonb)`,
    [eventType, targetRole, targetTelegramId ?? null, JSON.stringify(payload)]
  );
}

export async function logAudit(
  actorId: number,
  actorRole: "admin" | "owner" | "system",
  action: string,
  targetType?: string,
  targetId?: string | number,
  payload: Record<string, unknown> = {}
) {
  const pool = getPool();
  await pool.query(
    `INSERT INTO audit_logs (actor_id, actor_role, action, target_type, target_id, payload)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [actorId, actorRole, action, targetType ?? null, targetId != null ? String(targetId) : null, JSON.stringify(payload)]
  );
}
