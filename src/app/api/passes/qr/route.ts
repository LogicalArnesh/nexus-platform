import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getPassByToken } from "@/lib/events/service";
import { createLivePassQr } from "@/lib/events/qr";

export const dynamic = "force-dynamic";

const querySchema = z.string().regex(/^[A-Za-z0-9_-]{32,80}$/);

export async function GET(req: NextRequest) {
  const parsed = querySchema.safeParse(req.nextUrl.searchParams.get("token") || "");
  if (!parsed.success) return NextResponse.json({ error: "Invalid pass link." }, { status: 400 });
  try {
    const pass = await getPassByToken(parsed.data);
    if (!pass) return NextResponse.json({ error: "Pass not found." }, { status: 404 });
    if (String(pass.status) === "revoked") return NextResponse.json({ error: "This pass has been revoked." }, { status: 410 });
    if (String(pass.status) === "used" || pass.exit_at) return NextResponse.json({ error: "This pass has already been used." }, { status: 410 });
    const action = pass.entry_at ? "exit" : "entry";
    return NextResponse.json(
      { payload: createLivePassQr(parsed.data, action), action, refreshAfterMs: 20000 },
      { headers: { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" } }
    );
  } catch (error) {
    console.error("[pass live QR]", error);
    return NextResponse.json({ error: "Live QR is unavailable. Configure a stable pass signing secret." }, { status: 503 });
  }
}
