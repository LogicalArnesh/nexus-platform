import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getEvent, updateEventStatus, countAttendees, countPasses, listAttendees, listEventAttendanceLogs } from "@/lib/events/service";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { isPlatformAdmin } from "@/lib/auth/roles";

const updateSchema = z.object({ status: z.enum(["draft", "published"]) });

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isPlatformAdmin(user)) return NextResponse.json({ error: "Only the platform administrator can manage programs." }, { status: 403 });
    const { id } = await params;
    const event = await getEvent(id);
    if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
    const [attendees, attendeeCount, passes, attendanceLogs] = await Promise.all([
      listAttendees(id), countAttendees(id), countPasses(id), listEventAttendanceLogs(id),
    ]);
    const inside = attendees.filter((a) => Boolean(a.entry_at) && !a.exit_at).length;
    const checkIns = attendanceLogs.filter((log) => String(log.action) === "entry").length;
    const checkOuts = attendanceLogs.filter((log) => String(log.action) === "exit").length;
    return NextResponse.json(
      { event, attendees, attendanceLogs, stats: { attendees: attendeeCount, passes, inside, checkIns, checkOuts } },
      { headers: { "Cache-Control": "no-store, private" } }
    );
  } catch (error) {
    console.error("[events/:id GET]", error);
    return NextResponse.json({ error: "Could not load this event." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isPlatformAdmin(user)) return NextResponse.json({ error: "Only the platform administrator can manage programs." }, { status: 403 });
    const { id } = await params;
    const current = await getEvent(id);
    if (!current) return NextResponse.json({ error: "Event not found" }, { status: 404 });
    const parsed = updateSchema.safeParse(await req.json());
    if (!parsed.success) return NextResponse.json({ error: "Choose a valid event status." }, { status: 400 });
    if (current.is_paid && parsed.data.status === "published") {
      const validVpa = /^[A-Za-z0-9._-]{2,}@[A-Za-z0-9.-]{2,}$/.test(String(current.payment_vpa || ""));
      if (!validVpa || Number(current.price_cents || 0) < 1 || String(current.currency || "INR").toUpperCase() !== "INR") {
        return NextResponse.json({
          error: "Complete the event's INR price and valid UPI ID before opening paid registration."
        }, { status: 400 });
      }
    }
    const event = await updateEventStatus(id, parsed.data.status);
    if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
    return NextResponse.json({ ok: true, event });
  } catch (error) {
    console.error("[events/:id PATCH]", error);
    return NextResponse.json({ error: "Could not update this event." }, { status: 500 });
  }
}
