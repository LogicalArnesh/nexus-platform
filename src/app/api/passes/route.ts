import { NextRequest, NextResponse } from "next/server";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { isPlatformAdmin } from "@/lib/auth/roles";
import { getDb, ensureSchema } from "@/lib/db";
import { listEvents } from "@/lib/events/service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isPlatformAdmin(user)) return NextResponse.json({ error: "Pass inventory is restricted to the platform administrator." }, { status: 403 });

  try {
    // Runs compatibility migrations for old event, attendee and pass databases.
    await listEvents();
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
            ORDER BY p.created_at DESC
            LIMIT 500`,
      args: [],
    });
    return NextResponse.json({ passes: rows.rows }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("[passes GET]", error);
    return NextResponse.json({
      passes: [],
      error: error instanceof Error ? error.message : "Failed to load passes",
    }, { status: 500 });
  }
}
