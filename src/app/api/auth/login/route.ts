import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { loginWithPassword } from "@/lib/auth/service";
import { loginSecurityEmailHtml, sendEmail } from "@/lib/email";

const schema = z.object({ email: z.string().min(1), password: z.string().min(1) });

function decodeHeader(value: string | null): string {
  if (!value) return "";
  try { return decodeURIComponent(value); } catch { return value; }
}

export async function POST(req: NextRequest) {
  try {
    const body = schema.safeParse(await req.json());
    if (!body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    const result = await loginWithPassword(body.data.email, body.data.password);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 401 });

    const res = NextResponse.json({ ok: true, user: result.user });
    res.cookies.set("nexus_session", result.token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "lax", path: "/", maxAge: 14 * 24 * 60 * 60,
    });

    const forwardedFor = req.headers.get("x-forwarded-for");
    const ipAddress = forwardedFor?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") || req.headers.get("x-vercel-forwarded-for") || "Unavailable";
    const location = [
      decodeHeader(req.headers.get("x-vercel-ip-city")),
      decodeHeader(req.headers.get("x-vercel-ip-country-region")),
      req.headers.get("x-vercel-ip-country") || "",
    ].filter(Boolean).join(", ") || "Unavailable";
    const userAgent = (req.headers.get("user-agent") || "Unavailable").slice(0, 320);
    const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || "nexusai-three-mauve.vercel.app";
    const appUrl = host.startsWith("http") ? host : "https://" + host;
    const resetUrl = appUrl.replace(/\/+$/, "") + "/auth/forgot";
    const occurredAt = new Date().toISOString();

    const alert = await sendEmail({
      to: result.user.email,
      subject: "New sign-in to your NEXUS account",
      html: loginSecurityEmailHtml({ fullName: result.user.fullName, ipAddress, location, userAgent, occurredAt, resetUrl }),
      text: [
        "A successful sign-in to your NEXUS account was recorded.",
        "Time (UTC): " + occurredAt,
        "IP address: " + ipAddress,
        "Approximate location: " + location,
        "Browser / device: " + userAgent,
        "If this wasn't you, request a password reset at " + resetUrl,
      ].join("\n"),
    });
    if (!alert.ok) console.error("[auth/login] security email was not delivered:", alert.error || alert.provider);
    return res;
  } catch (error) {
    console.error("[auth/login]", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Login failed" }, { status: 500 });
  }
}
