import { NextRequest, NextResponse } from "next/server";
import { countAttendees, getEvent } from "@/lib/events/service";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const event = await getEvent(id);
    if (!event || event.status !== "published") {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }
    const attendees = await countAttendees(id);
    return NextResponse.json({
      event: {
        id: event.id,
        name: event.name,
        description: event.description,
        venue: event.venue,
        starts_at: event.starts_at,
        ends_at: event.ends_at,
        capacity: event.capacity,
        status: event.status,
        mode: event.mode,
        meeting_url: event.meeting_url,
        is_paid: event.is_paid,
        price_cents: event.price_cents,
        currency: event.currency,
      },
      stats: { attendees },
    }, { headers: { "Cache-Control": "no-store, public, max-age=30" } });
  } catch (error) {
    console.error("[public event detail]", error);
    return NextResponse.json({ error: "Could not load this event." }, { status: 500 });
  }
}
