import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool, ensureSettingsRow } from "@/lib/db";
import { applyDecay, xpForNextLevel } from "@/lib/pet";

export const dynamic = "force-dynamic";

async function hydratePet(pool: any, petRow: any, viewerId: number) {
  const decayed = applyDecay(petRow);
  const level = Math.max(1, Number(petRow.level ?? 1));

  // Владелец питомца (админ) + со-родители (ПЗ)
  const { rows: ownerInfo } = await pool.query(
    `SELECT COALESCE(a.display_name, u.first_name, 'Админ') AS name
     FROM users u
     LEFT JOIN admins a ON a.telegram_id = u.telegram_id
     WHERE u.telegram_id = $1`,
    [petRow.owner_telegram_id]
  );
  const ownerName = ownerInfo[0]?.name || "Админ";

  const { rows: memberRows } = await pool.query(
    `SELECT m.user_id, COALESCE(a.display_name, u.first_name, 'ПЗ') AS name
     FROM pet_members m
     JOIN users u ON u.telegram_id = m.user_id
     LEFT JOIN admins a ON a.telegram_id = m.user_id
     WHERE m.pet_id = $1
     ORDER BY m.joined_at ASC`,
    [petRow.id]
  );

  const members = [
    { id: Number(petRow.owner_telegram_id), name: ownerName, initial: ownerName.slice(0, 1).toUpperCase(), isOwner: true },
    ...memberRows.map((m: any) => ({
      id: Number(m.user_id),
      name: m.name,
      initial: String(m.name || "П").slice(0, 1).toUpperCase(),
      isOwner: false,
    })),
  ];

  // Активный одноразовый код (если viewer — владелец питомца)
  let activeInvite: { code: string; expiresAt: string } | null = null;
  if (Number(petRow.owner_telegram_id) === viewerId) {
    const { rows: inv } = await pool.query(
      `SELECT token, expires_at FROM pet_invites
       WHERE pet_id = $1 AND used_at IS NULL AND revoked_at IS NULL AND expires_at > NOW()
       ORDER BY id DESC LIMIT 1`,
      [petRow.id]
    );
    if (inv[0]) {
      activeInvite = { code: inv[0].token, expiresAt: inv[0].expires_at };
    }
  }

  return {
    id: Number(petRow.id),
    name: petRow.name || "Опорыш",
    ownerName,
    isOwnerOfPet: Number(petRow.owner_telegram_id) === viewerId,
    level,
    xp: Math.max(0, Number(petRow.xp ?? 0)),
    xpToNext: xpForNextLevel(level),
    sparks: Number(petRow.sparks ?? 18),
    stage: petRow.stage || "drop",
    hasHeadphones: Boolean(petRow.has_headphones),
    members,
    activeInvite,
    ...decayed,
  };
}

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) {
    return NextResponse.json({ error: "Откройте мини-приложение через Telegram" }, { status: 401 });
  }

  const pool = getPool();
  const settings = await ensureSettingsRow();

  const { rows: adminsRaw } = await pool.query(
    `
    SELECT a.telegram_id, a.display_name, a.tag, a.category, a.max_clients,
           a.avatar_data_url, a.greeting_text,
           (
             SELECT COUNT(*)::int FROM orders o
             WHERE o.status IN ('active', 'close_requested', 'change_requested')
               AND (o.main_admin_id = a.telegram_id OR o.temp_admin_id = a.telegram_id)
           ) AS current_load,
           (
             SELECT ROUND(AVG(r.stars)::numeric, 1) FROM order_ratings r
             WHERE r.admin_id = a.telegram_id AND r.admin_role = 'main'
           ) AS rating,
           EXISTS (
             SELECT 1 FROM admin_vacations v
             WHERE v.admin_id = a.telegram_id AND v.vacation_date = CURRENT_DATE AND v.status = 'approved'
           ) AS on_vacation
    FROM admins a
    WHERE a.is_active = TRUE
    ORDER BY a.created_at ASC
    `
  );

  // В режиме choose отдаём тег и клиентам тоже, чтобы ПЗ мог вызывать конкретного админа по тегу!
  const exposeTagsToClient = settings.call_mode === "choose";

  const catalog = adminsRaw.map((a) => ({
    id: Number(a.telegram_id),
    name: a.display_name,
    category: a.category,
    load: Number(a.current_load),
    maxClients: Number(a.max_clients),
    rating: a.rating ? Number(a.rating) : 5.0,
    onVacation: Boolean(a.on_vacation),
    avatarUrl: a.avatar_data_url || null,
    isOwnerAccount: Number(a.telegram_id) === Number(settings.owner_id),
    tag: auth.role !== "client" || exposeTagsToClient ? a.tag : undefined,
  }));

  const { rows: userRow } = await pool.query(
    "SELECT active_order_id, created_at FROM users WHERE telegram_id = $1",
    [auth.telegramId]
  );
  const activeOrderId = userRow[0]?.active_order_id ? Number(userRow[0].active_order_id) : null;

  const { rows: pinnedAdmins } = await pool.query(
    `SELECT ca.role, ca.created_at, a.telegram_id AS admin_id, a.display_name AS name,
            a.tag, a.category, a.avatar_data_url
     FROM client_admins ca
     JOIN admins a ON a.telegram_id = ca.admin_id AND a.is_active = TRUE
     WHERE ca.client_id = $1 AND ca.active = TRUE
     ORDER BY CASE WHEN ca.role = 'main' THEN 0 ELSE 1 END, ca.created_at ASC`,
    [auth.telegramId]
  );

  // ВСЕ активные диалоги ПЗ (мульти-админы!)
  const { rows: activeOrders } = await pool.query(
    `SELECT o.id, o.status, o.category, o.main_admin_id, o.temp_admin_id, o.requested_admin_id,
            o.last_client_message_at, o.last_admin_message_at, o.quiet_notified_at, o.wait_until,
            am.display_name AS main_name, am.tag AS main_tag, am.avatar_data_url AS main_avatar,
            atemp.display_name AS temp_name, atemp.avatar_data_url AS temp_avatar
     FROM orders o
     LEFT JOIN admins am ON am.telegram_id = COALESCE(o.main_admin_id, o.requested_admin_id)
     LEFT JOIN admins atemp ON atemp.telegram_id = o.temp_admin_id
     WHERE o.client_id = $1 AND o.status IN ('queued', 'calling', 'active', 'close_requested', 'change_requested')
     ORDER BY CASE WHEN o.id = $2 THEN 0 ELSE 1 END, o.updated_at DESC`,
    [auth.telegramId, activeOrderId ?? 0]
  );
  const activeOrder = activeOrders[0] || null;

  let silentOffer: { orderId: number; adminName: string; hoursSilent: number } | null = null;
  for (const ord of activeOrders) {
    if (
      !ord.temp_admin_id &&
      ord.last_client_message_at &&
      (!ord.last_admin_message_at || new Date(ord.last_admin_message_at) < new Date(ord.last_client_message_at))
    ) {
      const hrs = Math.floor((Date.now() - new Date(ord.last_client_message_at).getTime()) / 3_600_000);
      if (hrs >= Number(settings.quiet_hours) && (!ord.wait_until || new Date(ord.wait_until) < new Date())) {
        silentOffer = {
          orderId: Number(ord.id),
          adminName: ord.main_name || "Админ",
          hoursSilent: hrs,
        };
        break;
      }
    }
  }

  const { rows: unratedRows } = await pool.query(
    `SELECT o.id, am.display_name AS main_name, am.avatar_data_url AS main_avatar,
            atemp.display_name AS temp_name, atemp.avatar_data_url AS temp_avatar
     FROM orders o
     LEFT JOIN admins am ON am.telegram_id = o.main_admin_id
     LEFT JOIN admins atemp ON atemp.telegram_id = o.temp_admin_id
     WHERE o.client_id = $1 AND o.status = 'closed'
       AND NOT EXISTS (SELECT 1 FROM order_ratings r WHERE r.order_id = o.id)
     ORDER BY o.closed_at DESC LIMIT 1`,
    [auth.telegramId]
  );

  const { rows: streakRows } = await pool.query(
    `SELECT s.*, a.display_name AS admin_name
     FROM streaks s
     JOIN admins a ON a.telegram_id = s.admin_id
     WHERE s.client_id = $1
     ORDER BY s.current_days DESC LIMIT 1`,
    [auth.telegramId]
  );
  let streakDays: Array<{ day_date: string; status: string }> = [];
  if (streakRows[0]) {
    const { rows: sd } = await pool.query(
      `SELECT to_char(day_date, 'YYYY-MM-DD') AS day_date, status
       FROM streak_days WHERE streak_id = $1 AND day_date >= CURRENT_DATE - INTERVAL '10 days'`,
      [streakRows[0].id]
    );
    streakDays = sd;
  }

  // Совместные «Опорыши»:
  // - Для Админа/Владельца: его собственный питомец (+ все питомцы, где он со-родитель)
  // - Для ПЗ: ТОЛЬКО те питомцы, к которым он присоединился по одноразовому коду (pet_members)!
  const petsList: any[] = [];
  if (auth.role !== "client") {
    await pool.query("INSERT INTO pets (owner_telegram_id) VALUES ($1) ON CONFLICT DO NOTHING", [auth.telegramId]);
    const { rows: ownPets } = await pool.query("SELECT * FROM pets WHERE owner_telegram_id = $1", [auth.telegramId]);
    for (const pr of ownPets) {
      petsList.push(await hydratePet(pool, pr, auth.telegramId));
    }
  } else {
    const { rows: sharedPets } = await pool.query(
      `SELECT p.* FROM pet_members m
       JOIN pets p ON p.id = m.pet_id
       WHERE m.user_id = $1
       ORDER BY m.joined_at DESC`,
      [auth.telegramId]
    );
    for (const pr of sharedPets) {
      petsList.push(await hydratePet(pool, pr, auth.telegramId));
    }
  }

  let adminData: any = null;
  if (auth.isAdmin || auth.isOwner) {
    const { rows: meRows } = await pool.query(
      `SELECT a.*,
         (SELECT ROUND(AVG(r.stars)::numeric, 1) FROM order_ratings r WHERE r.admin_id = a.telegram_id AND r.admin_role = 'main') AS rating
       FROM admins a WHERE a.telegram_id = $1`,
      [auth.telegramId]
    );
    const { rows: vacRows } = await pool.query(
      `SELECT to_char(vacation_date, 'YYYY-MM-DD') AS date, status
       FROM admin_vacations WHERE admin_id = $1 AND vacation_date >= date_trunc('month', CURRENT_DATE)`,
      [auth.telegramId]
    );
    const { rows: chatRows } = await pool.query(
      `
      SELECT o.id, o.status, o.category, o.last_message_preview,
             o.created_at, o.updated_at, o.topic_id, o.group_chat_id
      FROM orders o
      WHERE (o.main_admin_id = $1 OR o.temp_admin_id = $1)
        AND o.status IN ('active', 'close_requested', 'change_requested')
      ORDER BY CASE WHEN o.status IN ('close_requested', 'change_requested') THEN 0 ELSE 1 END, o.updated_at DESC
      `,
      [auth.telegramId]
    );

    adminData = {
      profile: meRows[0]
        ? {
            name: meRows[0].display_name,
            tag: meRows[0].tag,
            category: meRows[0].category,
            rating: meRows[0].rating ? Number(meRows[0].rating) : 5.0,
            maxClients: Number(meRows[0].max_clients),
            avatarUrl: meRows[0].avatar_data_url || null,
            greetingText: meRows[0].greeting_text || "Приветствие ещё не задано. Отправьте /greeting в личке бота.",
          }
        : null,
      chats: chatRows.map((r) => ({
        id: Number(r.id),
        status: r.status,
        category: r.category,
        label: `Аноним ${r.id}`,
        preview: r.last_message_preview || "Диалог открыт",
        minutesAgo: Math.max(1, Math.floor((Date.now() - new Date(r.updated_at).getTime()) / 60_000)),
      })),
      vacations: vacRows,
      vacationLimits: {
        currentMonth: Number(settings.vacation_days_current_month),
        nextMonth: Number(settings.vacation_days_next_month),
      },
    };
  }

  let ownerData: any = null;
  if (auth.isOwner) {
    const { rows: daily } = await pool.query(
      `SELECT to_char(d::date, 'YYYY-MM-DD') AS day,
              COUNT(o.id) FILTER (WHERE o.category = 'chat')::int AS chat_count,
              COUNT(o.id) FILTER (WHERE o.category = 'tarot')::int AS tarot_count
       FROM generate_series(CURRENT_DATE - INTERVAL '13 days', CURRENT_DATE, INTERVAL '1 day') d
       LEFT JOIN orders o ON o.created_at::date = d::date
       GROUP BY d::date
       ORDER BY d::date ASC`
    );

    const { rows: summary } = await pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE status IN ('active', 'close_requested', 'change_requested'))::int AS active_now,
         COALESCE(AVG(EXTRACT(EPOCH FROM (claimed_at - created_at))) FILTER (WHERE claimed_at IS NOT NULL), 0)::int AS avg_response_sec
       FROM orders`
    );

    const { rows: avgRatingRow } = await pool.query(
      `SELECT COALESCE(ROUND(AVG(stars)::numeric, 1), 5.0) AS avg_rating FROM order_ratings`
    );

    const { rows: recentReviews } = await pool.query(
      `SELECT r.id, r.stars, r.review_text, a.display_name AS admin_name, a.avatar_data_url
       FROM order_ratings r
       JOIN admins a ON a.telegram_id = r.admin_id
       WHERE r.review_text IS NOT NULL AND r.review_text <> ''
       ORDER BY r.created_at DESC LIMIT 8`
    );

    const { rows: regularClients } = await pool.query(
      `SELECT u.telegram_id AS client_id, COALESCE(u.first_name, 'Клиент') AS client_name,
              GREATEST(1, EXTRACT(MONTH FROM age(NOW(), u.created_at))::int) AS months_with_us,
              am.display_name AS main_admin_name, am.avatar_data_url AS main_avatar,
              atemp.display_name AS temp_admin_name, atemp.avatar_data_url AS temp_avatar,
              (
                SELECT EXTRACT(EPOCH FROM (NOW() - o.last_client_message_at))::int / 3600
                FROM orders o
                WHERE o.client_id = u.telegram_id AND o.status = 'active' AND o.temp_admin_id IS NULL
                  AND o.last_client_message_at IS NOT NULL
                  AND (o.last_admin_message_at IS NULL OR o.last_admin_message_at < o.last_client_message_at)
                ORDER BY o.id DESC LIMIT 1
              ) AS silent_hours
       FROM client_admins ca_main
       JOIN users u ON u.telegram_id = ca_main.client_id
       JOIN admins am ON am.telegram_id = ca_main.admin_id
       LEFT JOIN client_admins ca_temp
         ON ca_temp.client_id = u.telegram_id AND ca_temp.role = 'temp' AND ca_temp.active = TRUE
       LEFT JOIN admins atemp ON atemp.telegram_id = ca_temp.admin_id
       WHERE ca_main.role = 'main' AND ca_main.active = TRUE
       ORDER BY silent_hours DESC NULLS LAST, ca_main.created_at ASC`
    );

    const { rows: pendingVacations } = await pool.query(
      `SELECT v.admin_id, a.display_name, COUNT(*)::int AS days_count
       FROM admin_vacations v
       JOIN admins a ON a.telegram_id = v.admin_id
       WHERE v.status = 'pending'
       GROUP BY v.admin_id, a.display_name`
    );

    const { rows: groups } = await pool.query(
      `SELECT id, chat_id, title, category, status, connect_code, code_expires_at, connected_at
       FROM work_groups
       WHERE status <> 'disconnected'
       ORDER BY created_at DESC`
    );

    const { rows: lastBackup } = await pool.query(
      `SELECT kind, created_at, file_size_bytes FROM backups ORDER BY created_at DESC LIMIT 1`
    );

    const { rows: broadcasts } = await pool.query(
      `SELECT id, audience, text, status, sent_count, failed_count, created_at
       FROM broadcasts ORDER BY id DESC LIMIT 10`
    ).catch(() => ({ rows: [] }));

    const { rows: audCounts } = await pool.query(
      `SELECT
         (SELECT COUNT(*)::int FROM users WHERE is_banned = FALSE) AS all_cnt,
         (SELECT COUNT(DISTINCT client_id)::int FROM streaks WHERE current_days > 0) AS streak_cnt,
         (SELECT COUNT(*)::int FROM admins WHERE is_active = TRUE) AS admins_cnt`
    );

    ownerData = {
      broadcasts,
      audienceCounts: audCounts[0] || { all_cnt: 0, streak_cnt: 0, admins_cnt: 0 },
      settings,
      daily,
      activeNow: summary[0]?.active_now ?? 0,
      avgResponseSec: summary[0]?.avg_response_sec ?? 0,
      avgRating: Number(avgRatingRow[0]?.avg_rating ?? 5.0),
      recentReviews,
      regularClients,
      pendingVacations,
      groups,
      lastBackup: lastBackup[0] || null,
    };
  }

  return NextResponse.json(
    {
      me: auth,
      snowEnabled: Boolean(settings.snow_enabled ?? true),
      callMode: settings.call_mode,
      catalog,
      pinnedAdmins,
      activeOrder,
      activeOrders,
      activeOrderId,
      silentOffer,
      unratedOrder: unratedRows[0] || null,
      streak: streakRows[0]
        ? {
            currentDays: Number(streakRows[0].current_days),
            pausesLeft: Number(streakRows[0].pauses_left),
            adminName: streakRows[0].admin_name,
            days: streakDays,
          }
        : null,
      pets: petsList,
      pet: petsList[0] || null,
      adminData,
      ownerData,
      devBypass: process.env.DEV_AUTH_BYPASS === "true" && process.env.NODE_ENV !== "production",
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
