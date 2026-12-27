import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { isPlatformAdmin } from "@/lib/auth/roles";
import { getEvent, sendEventAnnouncement } from "@/lib/events/service";
export const dynamic = "force-dynamic";
const schema = z.object({ subject: z.string().trim().min(3).max(160), message: z.string().trim().min(5).max(3000) });
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isPlatformAdmin(user)) return NextResponse.json({ error: "Only the platform administrator can email event attendees." }, { status: 403 });
    if (!req.headers.get("content-type")?.toLowerCase().includes("application/json")) return NextResponse.json({ error: "Send a valid JSON message." }, { status: 415 });
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return NextResponse.json({ error: "Enter a subject and a message (up to 3,000 characters)." }, { status: 400 });
    const { id } = await params;
    const event = await getEvent(id);
    if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 });
    const result = await sendEventAnnouncement({ eventId: id, actorId: user.id, ...parsed.data });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 429 });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("[event announcement POST]", error);
    return NextResponse.json({ error: "Could not send the event announcement." }, { status: 500 });
  }
}
