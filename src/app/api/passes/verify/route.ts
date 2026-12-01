import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyPassToken } from "@/lib/events/service";

const schema = z.object({
  token: z.string().min(8),
  action: z.enum(["entry", "exit", "check"]).optional(),
  eventId: z.string().optional(),
  scannedBy: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = schema.safeParse(await req.json());
    if (!body.success) {
      return NextResponse.json({ ok: false, reason: "Invalid input" }, { status: 400 });
    }
    let token = body.data.token.trim();
    const m = token.match(/\/v\/([A-Za-z0-9_-]+)/);
    if (m) token = m[1];

    const result = await verifyPassToken(
      token,
      body.data.action || "entry",
      body.data.scannedBy
    );
    return NextResponse.json(result, { status: result.ok ? 200 : 409 });
  } catch (e) {
    console.error("[passes/verify]", e);
    return NextResponse.json(
      { ok: false, reason: e instanceof Error ? e.message : "Verify failed" },
      { status: 500 }
    );
  }
}
