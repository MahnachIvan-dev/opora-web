import pg from "pg";

const { Pool } = pg;

declare global {
  var __oporaWebPool: pg.Pool | undefined;
  var __oporaWebSchemaReady: boolean | undefined;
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
      connectionTimeoutMillis: 8_000,
      ssl: cs.includes("supabase") || cs.includes("neon") ? { rejectUnauthorized: false } : undefined,
    });
  }
  return globalThis.__oporaWebPool;
}

export async function ensureWebSchema() {
  if (globalThis.__oporaWebSchemaReady) return;
  const pool = getPool();
  await pool.query(`
    DROP INDEX IF EXISTS uq_client_admins_one_active_main;

    ALTER TABLE users ADD COLUMN IF NOT EXISTS active_order_id BIGINT;
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS awaiting_review BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS change_requested_at TIMESTAMPTZ;
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS excluded_admin_id BIGINT;

    DO $$
    DECLARE
      cname TEXT;
    BEGIN
      SELECT conname INTO cname
      FROM pg_constraint
      WHERE conrelid = 'orders'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%close_requested%';
      IF cname IS NOT NULL THEN
        EXECUTE format('ALTER TABLE orders DROP CONSTRAINT %I', cname);
      END IF;
      ALTER TABLE orders ADD CONSTRAINT orders_status_check
        CHECK (status IN ('queued', 'calling', 'active', 'close_requested', 'change_requested', 'closed', 'cancelled'));
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS call_interval_sec INT NOT NULL DEFAULT 60;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS owner_takes_orders BOOLEAN NOT NULL DEFAULT TRUE;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS snow_enabled BOOLEAN NOT NULL DEFAULT TRUE;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS operator_name TEXT NOT NULL DEFAULT 'Weriti';
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS operator_custom_emoji_id TEXT;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS operator_emoji_fallback TEXT NOT NULL DEFAULT '✨';
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS bot_welcome_message_id BIGINT;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS bot_welcome_text TEXT;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS bot_welcome_entities JSONB;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS bot_welcome_media_type TEXT;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS bot_welcome_file_id TEXT;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS welcome_buttons JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS weriti_wait_text TEXT;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS weriti_connected_text TEXT;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS weriti_rated_text TEXT;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS weriti_thanks_text TEXT;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS weriti_off_hours_text TEXT;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS crisis_help_enabled BOOLEAN NOT NULL DEFAULT TRUE;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS crisis_help_text TEXT;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS shift_hours_enabled BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS shift_start_hour SMALLINT NOT NULL DEFAULT 9;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS shift_end_hour SMALLINT NOT NULL DEFAULT 23;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS shift_tz_offset SMALLINT NOT NULL DEFAULT 3;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS cast_default_rate SMALLINT NOT NULL DEFAULT 20;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS cast_default_pin BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS streak_pauses_default INT NOT NULL DEFAULT 1;
    ALTER TABLE admins ADD COLUMN IF NOT EXISTS avatar_data_url TEXT;

    ALTER TABLE pets ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT 'Опорыш';
    ALTER TABLE pets ADD COLUMN IF NOT EXISTS color TEXT NOT NULL DEFAULT '#ff8a1f';
    ALTER TABLE pets ADD COLUMN IF NOT EXISTS level INT NOT NULL DEFAULT 1;
    ALTER TABLE pets ADD COLUMN IF NOT EXISTS sparks INT NOT NULL DEFAULT 18;
    ALTER TABLE pets ADD COLUMN IF NOT EXISTS food SMALLINT NOT NULL DEFAULT 80;
    ALTER TABLE pets ADD COLUMN IF NOT EXISTS clean SMALLINT NOT NULL DEFAULT 80;

    ALTER TABLE pet_invites ADD COLUMN IF NOT EXISTS used_by BIGINT;
    ALTER TABLE pet_invites ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ;
    ALTER TABLE pet_invites ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;

    CREATE TABLE IF NOT EXISTS pet_members (
      id        BIGSERIAL PRIMARY KEY,
      pet_id    BIGINT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
      user_id   BIGINT NOT NULL REFERENCES users(telegram_id) ON DELETE CASCADE,
      role      TEXT NOT NULL DEFAULT 'co_parent' CHECK (role IN ('owner', 'co_parent')),
      joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (pet_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_pet_members_user ON pet_members (user_id);

    CREATE TABLE IF NOT EXISTS broadcasts (
      id             BIGSERIAL PRIMARY KEY,
      audience       TEXT NOT NULL CHECK (audience IN ('all', 'streak', 'admins')),
      text           TEXT NOT NULL,
      image_data_url TEXT,
      pin_message    BOOLEAN NOT NULL DEFAULT FALSE,
      rate_per_sec   SMALLINT NOT NULL DEFAULT 20,
      scheduled_at   TIMESTAMPTZ,
      status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
      sent_count     INT NOT NULL DEFAULT 0,
      failed_count   INT NOT NULL DEFAULT 0,
      created_by     BIGINT NOT NULL,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      finished_at    TIMESTAMPTZ
    );

    ALTER TABLE broadcasts ADD COLUMN IF NOT EXISTS pin_message BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE broadcasts ADD COLUMN IF NOT EXISTS rate_per_sec SMALLINT NOT NULL DEFAULT 20;
    ALTER TABLE broadcasts ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;
  `).catch(() => {});
  globalThis.__oporaWebSchemaReady = true;
}

export async function ensureSettingsRow() {
  await ensureWebSchema();
  const pool = getPool();
  const ownerId = Number(process.env.OWNER_TELEGRAM_ID || 100000001);
  await pool.query(
    `INSERT INTO app_settings (id, owner_id, call_interval_sec, owner_takes_orders, snow_enabled)
     VALUES (1, $1, 60, TRUE, TRUE)
     ON CONFLICT (id) DO NOTHING`,
    [ownerId]
  );
  const { rows } = await pool.query("SELECT * FROM app_settings WHERE id = 1");
  return rows[0];
}
