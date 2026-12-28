import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { getPool, ensureSettingsRow } from "./db";

export type UserRole = "client" | "admin" | "owner";

export interface AuthContext {
  telegramId: number;
  firstName: string;
  username: string | null;
  role: UserRole;
  isAdmin: boolean;
  isOwner: boolean;
}

function verifyTelegramInitData(
  initData: string,
  botToken: string
): { id: number; first_name?: string; username?: string } | null {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;

  const pairs: string[] = [];
  params.forEach((value, key) => {
    if (key !== "hash") pairs.push(`${key}=${value}`);
  });
  pairs.sort();
  const dataCheckString = pairs.join("\n");

  const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const computedHash = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

  const a = Buffer.from(computedHash, "hex");
  const b = Buffer.from(hash, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  const authDate = Number(params.get("auth_date") || 0);
  if (authDate > 0 && Math.floor(Date.now() / 1000) - authDate > 86400) {
    return null;
  }

  const userRaw = params.get("user");
  if (!userRaw) return null;
  try {
    return JSON.parse(userRaw);
  } catch {
    return null;
  }
}

export async function authenticateRequest(req: NextRequest): Promise<AuthContext | null> {
  const initData = req.headers.get("x-telegram-init-data") || req.nextUrl.searchParams.get("initData") || "";
  const botToken = process.env.BOT_TOKEN || "";

  let tgUser = verifyTelegramInitData(initData, botToken);

  if (!tgUser && process.env.DEV_AUTH_BYPASS === "true" && process.env.NODE_ENV !== "production") {
    const devRole = req.headers.get("x-dev-role") || req.nextUrl.searchParams.get("devRole");
    let mockId = Number(process.env.DEV_MOCK_USER_ID || 100000001);
    if (devRole === "admin") mockId = 200000001;
    if (devRole === "client") mockId = 300000001;
    tgUser = { id: mockId, first_name: devRole === "client" ? "Кирилл" : "Владелец", username: "dev_user" };
  }

  if (!tgUser?.id) return null;

  const pool = getPool();
  const settings = await ensureSettingsRow();

  await pool.query(
    `INSERT INTO users (telegram_id, first_name, username)
     VALUES ($1, $2, $3)
     ON CONFLICT (telegram_id) DO UPDATE
     SET first_name = COALESCE(EXCLUDED.first_name, users.first_name),
         username = COALESCE(EXCLUDED.username, users.username)`,
    [tgUser.id, tgUser.first_name ?? "Пользователь", tgUser.username ?? null]
  );

  const isOwner = Number(settings.owner_id) === Number(tgUser.id);

  // Если владелец зашёл в мини-приложение — гарантируем, что у него есть админ-запись (он тоже может принимать заказы!)
  if (isOwner) {
    const ownerTag = tgUser.username ? `@${tgUser.username}` : `@owner_${tgUser.id}`;
    await pool.query(
      `INSERT INTO admins (telegram_id, display_name, tag, category, max_clients, is_active)
       VALUES ($1, $2, $3, 'chat', $4, $5)
       ON CONFLICT (telegram_id) DO NOTHING`,
      [tgUser.id, tgUser.first_name || "Владелец", ownerTag, settings.default_max_clients ?? 2, settings.owner_takes_orders ?? true]
    );
    await pool.query(
      `INSERT INTO pets (owner_telegram_id) VALUES ($1) ON CONFLICT (owner_telegram_id) DO NOTHING`,
      [tgUser.id]
    );
  }

  const { rows: admRows } = await pool.query(
    "SELECT 1 FROM admins WHERE telegram_id = $1 AND is_active = TRUE",
    [tgUser.id]
  );
  const isAdmin = admRows.length > 0 || isOwner;

  let role: UserRole = "client";
  if (isOwner) role = "owner";
  else if (isAdmin) role = "admin";

  // Владелец может переключать вид между Владелец / Админ / Клиент (чтобы принимать заказы и проверять витрину)
  const requestedView = req.headers.get("x-view-mode") as UserRole | null;
  if (isOwner && requestedView && ["owner", "admin", "client"].includes(requestedView)) {
    role = requestedView;
  } else if (process.env.DEV_AUTH_BYPASS === "true" && process.env.NODE_ENV !== "production") {
    const devOverride = req.headers.get("x-dev-role") as UserRole | null;
    if (devOverride && ["client", "admin", "owner"].includes(devOverride)) {
      role = devOverride;
    }
  }

  return {
    telegramId: Number(tgUser.id),
    firstName: tgUser.first_name ?? "Пользователь",
    username: tgUser.username ?? null,
    role,
    isAdmin,
    isOwner,
  };
}
