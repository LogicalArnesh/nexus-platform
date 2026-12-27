import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { registerForEvent } from "@/lib/events/service";

const schema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().email(),
  phone: z.string().trim().max(30).optional(),
  organization: z.string().trim().max(160).optional(),
  designation: z.string().trim().max(120).optional(),
  city: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional(),
  category: z.string().trim().max(60).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = schema.safeParse(await req.json());
    if (!body.success) return NextResponse.json({ error: "Invalid registration data" }, { status: 400 });
    const result = await registerForEvent({ eventId: id, ...body.data });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({
      ok: true,
      passUrl: result.passUrl,
      passDownloadUrl: result.passDownloadUrl,
      publicId: result.publicId,
      attendee: result.attendee,
      message: "Registration confirmed. Your pass is ready to view and download; a copy is also sent by email when delivery is configured."
    });
  } catch (e) {
    console.error("[register]", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Registration failed" }, { status: 500 });
  }
}
