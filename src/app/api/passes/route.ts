import { NextRequest, NextResponse } from "next/server";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { getDb, ensureSchema } from "@/lib/db";

export async function GET(req: NextRequest) {
  const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    await ensureSchema();
    const db = getDb();
    const rows = await db.execute({
      sql: `SELECT p.id, p.public_id, p.status, p.category, p.entry_at, p.exit_at,
                   a.full_name AS attendee_name, a.email AS attendee_email,
                   e.name AS event_title, e.id AS event_id
            FROM passes p
            JOIN attendees a ON a.id = p.attendee_id
            JOIN events e ON e.id = p.event_id
            ORDER BY p.created_at DESC
            LIMIT 100`,
      args: [],
    });
    return NextResponse.json({ passes: rows.rows });
  } catch (e) {
    return NextResponse.json({
      passes: [],
      error: e instanceof Error ? e.message : "Failed to load passes",
    });
  }
}
