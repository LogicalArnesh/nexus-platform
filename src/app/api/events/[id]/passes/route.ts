import { NextRequest, NextResponse } from "next/server";
import { issuePassesForEvent } from "@/lib/events/service";
import { getUserFromSessionToken } from "@/lib/auth/service";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id } = await params;
    const { getEvent } = await import("@/lib/events/service");
    const event = await getEvent(id);
    if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 });
    if (event.created_by && event.created_by !== user.id) {
      return NextResponse.json({ error: "You do not have access to this event." }, { status: 403 });
    }
    const result = await issuePassesForEvent(id);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({ ok: true, created: result.created });
  } catch (error) {
    console.error("[passes issue]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not issue passes." },
      { status: 500 }
    );
  }
}
