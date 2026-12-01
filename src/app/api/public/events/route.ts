import { NextResponse } from "next/server";
import { listEvents, countAttendees, countPasses } from "@/lib/events/service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const events = await listEvents("published");
    const enriched = await Promise.all(
      events.map(async (e) => ({
        ...e,
        attendees: await countAttendees(e.id),
        passes: await countPasses(e.id),
      }))
    );
    return NextResponse.json({ events: enriched });
  } catch (e) {
    console.error("[public/events]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed", events: [] },
      { status: 500 }
    );
  }
}
