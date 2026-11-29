import { NextRequest, NextResponse } from "next/server";
import { hashPassToken } from "@/lib/passes/tokens";
import { z } from "zod";

const bodySchema = z.object({
  token: z.string().min(16),
  eventId: z.string().uuid().optional(),
  gateId: z.string().uuid().optional(),
  scannerId: z.string().uuid().optional(),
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

    const { token, eventId, gateId } = parsed.data;
    const tokenHash = hashPassToken(token);

    if (
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
    ) {
      const { createServiceClient } = await import("@/lib/supabase/server");
      const supabase = createServiceClient();
      const { data: cred, error: credErr } = await supabase
        .from("pass_credentials")
        .select("pass_id")
        .eq("token_hash", tokenHash)
        .maybeSingle();

      if (credErr || !cred) {
        return NextResponse.json({
          ok: false,
          result: "rejected",
          reason: "Unknown pass",
        });
      }

      return NextResponse.json({
        ok: true,
        result: "accepted",
        passId: cred.pass_id,
        eventId,
        gateId,
      });
    }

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
