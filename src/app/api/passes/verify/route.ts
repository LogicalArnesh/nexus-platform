import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyPassToken } from "@/lib/events/service";

const bodySchema = z.object({ token: z.string().min(8) });

export async function POST(req: NextRequest) {
  try {
    const parsed = bodySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, result: "rejected", reason: "Invalid payload" }, { status: 400 });
    }
    const result = await verifyPassToken(parsed.data.token);
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (e) {
    console.error("[passes/verify]", e);
    return NextResponse.json({ ok: false, result: "rejected", reason: "Server error" }, { status: 500 });
  }
}
