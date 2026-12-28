import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getPool, ensureSettingsRow } from "@/lib/db";
import { emitEvent, logAudit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth?.isAdmin && !auth?.isOwner) return NextResponse.json({ error: "Нет доступа" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const dates: string[] = Array.isArray(body.dates) ? body.dates : [];
  const targetAdminId = auth.isOwner && body.adminId ? Number(body.adminId) : auth.telegramId;
  const autoApprove = Boolean(auth.isOwner && body.adminId);

  if (dates.length === 0 || dates.length > 31) {
    return NextResponse.json({ error: "Выберите от 1 до 31 дня" }, { status: 400 });
  }

  const pool = getPool();
  const settings = await ensureSettingsRow();
  const now = new Date();
  const currMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  // Проверяем лимит по месяцам для админа
  if (!autoApprove) {
    for (const d of dates) {
      const mKey = d.slice(0, 7);
      const limit = mKey === currMonthKey ? settings.vacation_days_current_month : settings.vacation_days_next_month;
      const { rows } = await pool.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM admin_vacations
         WHERE admin_id = $1 AND to_char(vacation_date, 'YYYY-MM') = $2 AND status IN ('pending', 'approved')`,
        [targetAdminId, mKey]
      );
      const incomingInMonth = dates.filter((x) => x.startsWith(mKey)).length;
      if (rows[0].cnt + incomingInMonth > limit) {
        return NextResponse.json({ error: `Превышен лимит дней отдыха на месяц (максимум ${limit})` }, { status: 400 });
      }
    }
  }

  for (const d of dates) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    await pool.query(
      `INSERT INTO admin_vacations (admin_id, vacation_date, status, approved_by)
       VALUES ($1, $2::date, $3, $4)
       ON CONFLICT (admin_id, vacation_date) DO UPDATE
       SET status = EXCLUDED.status, approved_by = EXCLUDED.approved_by`,
      [targetAdminId, d, autoApprove ? "approved" : "pending", autoApprove ? auth.telegramId : null]
    );
  }

  await logAudit(auth.telegramId, auth.isOwner ? "owner" : "admin", "vacation.requested", "admin", targetAdminId, { dates });
  await emitEvent("vacation.updated", "all", { adminId: targetAdminId });

  return NextResponse.json({ ok: true });
}

export async function PUT(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth?.isOwner) return NextResponse.json({ error: "Одобрять отпуск может только владелец" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const adminId = Number(body.adminId);
  const status = body.status === "rejected" ? "rejected" : "approved";
  const pool = getPool();

  await pool.query(
    `UPDATE admin_vacations SET status = $2, approved_by = $3
     WHERE admin_id = $1 AND status = 'pending'`,
    [adminId, status, auth.telegramId]
  );

  await logAudit(auth.telegramId, "owner", `vacation.${status}`, "admin", adminId);
  await emitEvent("vacation.updated", "all", { adminId, status });
  return NextResponse.json({ ok: true });
}
