import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) return NextResponse.json({ error: "Нет авторизации" }, { status: 401 });

  const pool = getPool();

  if (auth.role === "admin" || auth.role === "owner") {
    const { rows: adm } = await pool.query("SELECT max_clients FROM admins WHERE telegram_id = $1", [auth.telegramId]);
    const maxClients = adm[0]?.max_clients ?? 2;

    const { rows } = await pool.query(
      `
      SELECT o.id, o.status, o.category, o.is_anonymous, o.last_message_preview,
             o.created_at, o.updated_at, o.topic_id, o.group_chat_id,
             u.first_name
      FROM orders o
      JOIN users u ON u.telegram_id = o.client_id
      WHERE (o.main_admin_id = $1 OR o.temp_admin_id = $1)
        AND o.status IN ('active', 'close_requested')
      ORDER BY CASE WHEN o.status = 'close_requested' THEN 0 ELSE 1 END, o.updated_at DESC
      `,
      [auth.telegramId]
    );

    const chats = rows.map((r) => ({
      id: Number(r.id),
      status: r.status,
      category: r.category,
      label: r.is_anonymous ? `Аноним ${r.id}` : `${r.first_name || "Клиент"} ${r.id}`,
      preview: r.last_message_preview || "Диалог открыт",
      minutesAgo: Math.max(1, Math.floor((Date.now() - new Date(r.updated_at).getTime()) / 60_000)),
      topicId: r.topic_id ? Number(r.topic_id) : null,
      groupChatId: r.group_chat_id ? String(r.group_chat_id) : null,
    }));

    return NextResponse.json(
      { chats, activeCount: chats.length, maxClients },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const { rows } = await pool.query(
    `SELECT o.id, o.status, o.category, a.display_name AS admin_name
     FROM orders o
     LEFT JOIN admins a ON a.telegram_id = COALESCE(o.temp_admin_id, o.main_admin_id)
     WHERE o.client_id = $1 AND o.status IN ('queued', 'calling', 'active', 'close_requested')
     ORDER BY o.id DESC LIMIT 1`,
    [auth.telegramId]
  );

  return NextResponse.json({ activeOrder: rows[0] ?? null }, { headers: { "Cache-Control": "no-store" } });
}
