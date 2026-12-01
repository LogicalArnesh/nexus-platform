import { NextRequest, NextResponse } from "next/server";
import { issuePassesForEvent } from "@/lib/events/service";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const result = await issuePassesForEvent(id);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({ ok: true, created: result.created });
  } catch (e) {
    console.error("[passes issue]", e);
    return NextResponse.json({ error: "Failed to issue passes" }, { status: 500 });
  }
}
