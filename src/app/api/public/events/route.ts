import { NextResponse } from "next/server";
import { listEvents, countAttendees } from "@/lib/events/service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const events = await listEvents("published");
    const enriched = await Promise.all(events.map(async (event) => ({
      id: event.id,
      name: event.name,
      description: event.description,
      venue: event.venue,
      mode: event.mode,
      starts_at: event.starts_at,
      ends_at: event.ends_at,
      capacity: event.capacity,
      status: event.status,
      is_paid: event.is_paid,
      price_cents: event.price_cents,
      currency: event.currency,
      cover_url: event.cover_url,
      attendees: await countAttendees(event.id),
    })));
    return NextResponse.json({ events: enriched }, { headers: { "Cache-Control": "no-store, public, max-age=30" } });
  } catch (error) {
    console.error("[public/events]", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed", events: [] }, { status: 500 });
  }
}
