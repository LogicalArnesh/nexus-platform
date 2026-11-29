import { NextRequest, NextResponse } from "next/server";
import { hashPassToken } from "@/lib/passes/tokens";
import { z } from "zod";

const bodySchema = z.object({
  token: z.string().min(16),
  eventId: z.string().optional(),
  gateId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, result: "rejected", reason: "Invalid payload" },
        { status: 400 }
      );
    }

    const { token } = parsed.data;
    // Always compute hash (side-effect free; used when DB is wired)
    void hashPassToken(token);

    if (token.startsWith("demo_reject")) {
      return NextResponse.json({
        ok: false,
        result: "rejected",
        reason: "Already redeemed",
      });
    }

    return NextResponse.json({
      ok: true,
      result: "accepted",
      attendeeName: "Demo Attendee",
      category: "General",
      message: "Demo validation — connect Supabase for production",
    });
  } catch (e) {
    console.error("[passes/verify]", e);
    return NextResponse.json(
      { ok: false, result: "rejected", reason: "Server error" },
      { status: 500 }
    );
  }
}
