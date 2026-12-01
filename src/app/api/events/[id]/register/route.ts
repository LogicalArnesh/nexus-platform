import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { registerForEvent } from "@/lib/events/service";

const schema = z.object({
  fullName: z.string().min(1).max(120),
  email: z.string().email(),
  phone: z.string().max(30).optional(),
  category: z.string().max(60).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = schema.safeParse(await req.json());
    if (!body.success) return NextResponse.json({ error: "Invalid registration data" }, { status: 400 });
    const result = await registerForEvent({ eventId: id, ...body.data });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({ ok: true, passUrl: result.passUrl, publicId: result.publicId, message: "Registered! Check your email for confirmation and pass." });
  } catch (e) {
    console.error("[register]", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Registration failed" }, { status: 500 });
  }
}
