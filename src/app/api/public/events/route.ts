import { NextResponse } from "next/server";
import { listEvents, countAttendees } from "@/lib/events/service";

export async function GET() {
  try {
    const events = await listEvents("published");
    const enriched = await Promise.all(
      events.map(async (e) => ({
        id: e.id, name: e.name, description: e.description, venue: e.venue,
        starts_at: e.starts_at, capacity: e.capacity, registered: await countAttendees(e.id),
      }))
    );
    return NextResponse.json({ events: enriched });
  } catch (e) {
    console.error("[public/events]", e);
    return NextResponse.json({ events: [], error: String(e) }, { status: 500 });
  }
}
