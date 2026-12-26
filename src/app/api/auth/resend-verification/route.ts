import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requestEmailVerification } from "@/lib/auth/service";

const schema = z.object({ email: z.string().email() });

export async function POST(req: NextRequest) {
  try {
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    const result = await requestEmailVerification(parsed.data.email);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 502 });
    return NextResponse.json({ ok: true, message: "If the account still needs verification, a fresh code has been sent." });
  } catch (error) {
    console.error("[auth/resend-verification]", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not resend the verification code." }, { status: 500 });
  }
}
