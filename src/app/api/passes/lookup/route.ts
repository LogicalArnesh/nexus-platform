import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getPassByToken } from "@/lib/events/service";

export const dynamic = "force-dynamic";

const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{32,80}$/);

export async function GET(req: NextRequest) {
  try {
    const parsed = tokenSchema.safeParse(req.nextUrl.searchParams.get("token") || "");
    if (!parsed.success) return NextResponse.json({ error: "Invalid pass link." }, { status: 400 });
    const pass = await getPassByToken(parsed.data);
    if (!pass) return NextResponse.json({ error: "Pass not found." }, { status: 404 });
    if (String(pass.status) === "revoked") return NextResponse.json({ error: "This pass has been revoked." }, { status: 410 });
    return NextResponse.json({ pass }, {
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[passes/lookup]", error);
    return NextResponse.json({ error: "Lookup failed." }, { status: 500 });
  }
}
