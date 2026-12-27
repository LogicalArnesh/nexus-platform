import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyOtp, createSession } from "@/lib/auth/service";
import { getDb } from "@/lib/db";
import { sendEmail, accountWelcomeHtml } from "@/lib/email";

const schema = z.object({
  email: z.string().email(),
  code: z.string().min(4).max(8),
  purpose: z.enum(["verify_email", "login", "reset_password"]).default("verify_email"),
});

export async function POST(req: NextRequest) {
  try {
    const body = schema.safeParse(await req.json());
    if (!body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    const result = await verifyOtp(body.data);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

    if (body.data.purpose === "verify_email") {
      const db = getDb();
      const rows = await db.execute({
        sql: "SELECT id, email, full_name, plan FROM users WHERE email = ?",
        args: [body.data.email.trim().toLowerCase()],
      });
      const account = rows.rows[0];
      const userId = account?.id as string | undefined;
      if (userId) {
        const session = await createSession(userId);
        const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.NEXT_PUBLIC_APP_URL || "nexusai-three-mauve.vercel.app";
        const baseUrl = productionHost.startsWith("http") ? productionHost : `https://${productionHost}`;
        const cleanBaseUrl = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
        const welcomeEmail = await sendEmail({
          to: String(account.email),
          subject: "Your NEXUS account is verified and ready",
          html: accountWelcomeHtml({
            fullName: account.full_name ? String(account.full_name) : undefined,
            email: String(account.email),
            planLabel: String(account.plan || "free").toLowerCase() === "enterprise" ? "Enterprise" : "Free",
            dashboardUrl: `${cleanBaseUrl}/dashboard`,
          }),
          text: `Your NEXUS account is verified. Sign in at ${cleanBaseUrl}/dashboard using ${String(account.email)}.`,
        });
        if (!welcomeEmail.ok) console.error("[auth/verify-otp] welcome email was not delivered:", welcomeEmail.error || welcomeEmail.provider);
        const res = NextResponse.json({ ok: true, verified: true, welcomeEmailSent: welcomeEmail.ok });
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
    return NextResponse.json({ ok: true, verified: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed" },
      { status: 500 }
    );
  }
}
