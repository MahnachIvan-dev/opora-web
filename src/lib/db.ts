import pg from "pg";

const { Pool } = pg;

declare global {
  var __oporaWebPool: pg.Pool | undefined;
}

export function getPool(): pg.Pool {
  if (!globalThis.__oporaWebPool) {
    const cs = process.env.DATABASE_URL;
    if (!cs) {
      throw new Error("Не задана переменная DATABASE_URL");
    }
    globalThis.__oporaWebPool = new Pool({
      connectionString: cs,
      max: 5,
      idleTimeoutMillis: 20_000,
      ssl: cs.includes("supabase") || cs.includes("neon") ? { rejectUnauthorized: false } : undefined,
    });
  }
  return globalThis.__oporaWebPool;
}

export async function ensureSettingsRow() {
  const pool = getPool();
  const ownerId = Number(process.env.OWNER_TELEGRAM_ID || 100000001);
  await pool.query(
    `INSERT INTO app_settings (id, owner_id) VALUES (1, $1) ON CONFLICT (id) DO NOTHING`,
    [ownerId]
  );
  const { rows } = await pool.query("SELECT * FROM app_settings WHERE id = 1");
  return rows[0];
}
