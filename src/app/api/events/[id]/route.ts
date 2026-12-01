import { NextRequest, NextResponse } from "next/server";
import { getEvent, updateEventStatus, countAttendees, countPasses, listAttendees } from "@/lib/events/service";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const event = await getEvent(id);
    if (!event) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const [attendees, attendeeCount, passes] = await Promise.all([
      listAttendees(id), countAttendees(id), countPasses(id),
    ]);
    return NextResponse.json({ event, attendees, stats: { attendees: attendeeCount, passes } });
  } catch (e) {
    console.error("[events/:id GET]", e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await req.json();
    if (body.status) {
      const event = await updateEventStatus(id, body.status);
      return NextResponse.json({ ok: true, event });
    }
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}
