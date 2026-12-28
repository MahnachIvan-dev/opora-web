import { NextRequest } from "next/server";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const encoder = new TextEncoder();
  let lastId = Number(req.headers.get("last-event-id") || req.nextUrl.searchParams.get("lastEventId") || 0);

  const stream = new ReadableStream({
    async start(controller) {
      const pool = getPool();
      if (lastId === 0) {
        const { rows } = await pool.query<{ max_id: string }>(
          "SELECT COALESCE(MAX(id), 0)::text AS max_id FROM realtime_events"
        );
        lastId = Number(rows[0]?.max_id || 0);
      }

      controller.enqueue(encoder.encode(`: connected\n\n`));

      let closed = false;
      req.signal.addEventListener("abort", () => {
        closed = true;
      });

      const started = Date.now();
      // На Vercel держим поток до 25 сек, после чего EventSource автоматически переподключается с Last-Event-ID
      while (!closed && Date.now() - started < 25_000) {
        try {
          const { rows } = await pool.query(
            `SELECT id, event_type, target_role, target_telegram_id, payload, created_at
             FROM realtime_events
             WHERE id > $1
             ORDER BY id ASC
             LIMIT 30`,
            [lastId]
          );

          for (const r of rows) {
            lastId = Number(r.id);
            const data = {
              id: lastId,
              eventType: r.event_type,
              targetRole: r.target_role,
              targetTelegramId: r.target_telegram_id ? String(r.target_telegram_id) : null,
              payload: r.payload,
              createdAt: r.created_at,
            };
            controller.enqueue(
              encoder.encode(`id: ${lastId}\nevent: ${r.event_type}\ndata: ${JSON.stringify(data)}\n\n`)
            );
          }
        } catch {
          // Игнорируем разовые сетевые сбои
        }
        await new Promise((r) => setTimeout(r, 1500));
      }

      try {
        controller.close();
      } catch {}
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
