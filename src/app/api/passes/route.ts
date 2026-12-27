import { NextRequest, NextResponse } from "next/server";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { getDb } from "@/lib/db";
import { ensureSchema } from "@/lib/db";
import { listEvents } from "@/lib/events/service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    // The event service also runs compatibility migrations for older Turso schemas.
    await listEvents(undefined, user.id);
    await ensureSchema();
    const db = getDb();
    const rows = await db.execute({
      sql: `SELECT p.id, p.public_id, p.status, p.category, p.entry_at, p.exit_at, p.scanned_at, p.created_at,
                   a.id AS attendee_id, a.full_name AS attendee_name, a.email AS attendee_email,
                   a.phone AS attendee_phone, a.organization, a.designation, a.city, a.notes,
                   e.name AS event_title, e.id AS event_id, e.venue AS event_venue,
                   e.mode AS event_mode, e.starts_at AS event_starts_at, e.ends_at AS event_ends_at
            FROM passes p
            JOIN attendees a ON a.id = p.attendee_id
            JOIN events e ON e.id = p.event_id
            WHERE e.created_by = ? OR e.created_by IS NULL
            ORDER BY p.created_at DESC
            LIMIT 250`,
      args: [user.id],
    });
    return NextResponse.json({ passes: rows.rows }, {
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch (e) {
    console.error("[passes GET]", e);
    return NextResponse.json({
      passes: [],
      error: e instanceof Error ? e.message : "Failed to load passes",
    }, { status: 500 });
  }
}
