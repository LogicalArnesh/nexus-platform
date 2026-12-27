import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyPassToken } from "@/lib/events/service";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { isPlatformAdmin } from "@/lib/auth/roles";

const schema = z.object({
  token: z.string().min(8),
  action: z.enum(["entry", "exit", "check"]).optional(),
  eventId: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ ok: false, reason: "Sign in with an authorized account to scan passes." }, { status: 401 });
    if (!isPlatformAdmin(user)) return NextResponse.json({ ok: false, reason: "Gate scanning is restricted to platform administration." }, { status: 403 });

    const body = schema.safeParse(await req.json());
    if (!body.success) {
      return NextResponse.json({ ok: false, reason: "Invalid scan request." }, { status: 400 });
    }
    let token = body.data.token.trim();
    const match = token.match(/\/v\/([A-Za-z0-9_-]+)/);
    if (match) token = match[1];

    const result = await verifyPassToken(
      token,
      body.data.action || "entry",
      user.id,
      body.data.eventId
    );
    return NextResponse.json(result, { status: result.ok ? 200 : 409 });
  } catch (error) {
    console.error("[passes/verify]", error);
    return NextResponse.json(
      { ok: false, reason: error instanceof Error ? error.message : "Could not verify this pass." },
      { status: 500 }
    );
  }
}
