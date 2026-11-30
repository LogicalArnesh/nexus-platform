import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requestPasswordReset } from "@/lib/auth/service";

const schema = z.object({ email: z.string().email() });

export async function POST(req: NextRequest) {
  try {
    const body = schema.safeParse(await req.json());
    if (!body.success) {
      return NextResponse.json({ error: "Invalid email" }, { status: 400 });
    }
    await requestPasswordReset(body.data.email);
    return NextResponse.json({
      ok: true,
      message: "If an account exists, a reset link was sent.",
    });
  } catch (e) {
    console.error("[auth/forgot]", e);
    return NextResponse.json({ error: "Request failed" }, { status: 500 });
  }
}
