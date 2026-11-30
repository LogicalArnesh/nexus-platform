import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyOtp, createSession } from "@/lib/auth/service";
import { getDb } from "@/lib/db";

const schema = z.object({
  email: z.string().email(),
  code: z.string().min(4).max(8),
  purpose: z.enum(["verify_email", "login", "reset_password"]).default("verify_email"),
});

export async function POST(req: NextRequest) {
  try {
    const body = schema.safeParse(await req.json());
    if (!body.success) {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }
    const result = await verifyOtp(body.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    if (body.data.purpose === "verify_email") {
      const db = getDb();
      const rows = await db.execute({
        sql: "SELECT id FROM users WHERE email = ?",
        args: [body.data.email.trim().toLowerCase()],
      });
      const userId = rows.rows[0]?.id as string | undefined;
      if (userId) {
        const session = await createSession(userId);
        const res = NextResponse.json({ ok: true, verified: true });
        res.cookies.set("nexus_session", session.token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: 14 * 24 * 60 * 60,
        });
        return res;
      }
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[auth/verify-otp]", e);
    return NextResponse.json({ error: "Verification failed" }, { status: 500 });
  }
}
