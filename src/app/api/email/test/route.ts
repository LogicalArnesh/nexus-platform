import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  sendEmail,
  registrationConfirmationHtml,
  passDeliveryHtml,
  otpEmailHtml,
} from "@/lib/email";
import { getUserFromSessionToken } from "@/lib/auth/service";

const schema = z.object({
  to: z.string().email(),
  type: z.enum(["pass", "registration", "reminder", "otp"]).default("registration"),
});

function appBaseUrl() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "nexusai-three-mauve.vercel.app";
  const base = host.startsWith("http") ? host : "https://" + host;
  return base.endsWith("/") ? base.slice(0, -1) : base;
}

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Sign in to send a communications test." }, { status: 401 });

    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return NextResponse.json({ error: "Enter a valid email and choose a test template." }, { status: 400 });
    const to = parsed.data.to;
    const type = parsed.data.type;
    const eventName = "NEXUS Communications Preview";
    let html: string;
    let text: string;

    if (type === "pass") {
      html = passDeliveryHtml({
        attendeeName: "Test User",
        eventName,
        verifyUrl: appBaseUrl() + "/events",
      });
      text = "NEXUS pass email template preview. No pass has been issued.";
    } else if (type === "otp") {
      html = otpEmailHtml({
        code: "123456",
        fullName: "Test User",
        purpose: "preview the verification email layout",
      });
      text = "NEXUS verification email template preview. Code 123456 is a sample only and cannot be used to sign in.";
    } else if (type === "reminder") {
      html = "<!doctype html><html><body style=\"margin:0;padding:32px 16px;background:#f6f8fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1f2328;\"><table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\"><tr><td align=\"center\"><table role=\"presentation\" width=\"100%\" style=\"max-width:560px;background:#fff;border:1px solid #d1d9e0;border-radius:12px;overflow:hidden\"><tr><td style=\"padding:22px 28px;background:#0d1117;color:#fff;font-weight:700;letter-spacing:2px\">NEXUS <span style=\"color:#3fb950\">EVENTS</span></td></tr><tr><td style=\"padding:30px 28px\"><p style=\"font-size:12px;color:#59636e\">Hello Test User,</p><h1 style=\"font-size:22px\">A friendly event reminder</h1><p style=\"font-size:14px;line-height:1.6;color:#59636e\">This is a preview of the NEXUS reminder email for NEXUS Communications Preview. Event-specific time, venue and joining instructions appear when a real reminder is scheduled.</p></td></tr><tr><td style=\"padding:18px 28px;border-top:1px solid #d8dee4;color:#6e7781;font-size:11px\">NEXUS · Automated event communication preview</td></tr></table></td></tr></table></body></html>";
      text = "NEXUS event reminder template preview. No reminder was scheduled.";
    } else {
      html = registrationConfirmationHtml({
        attendeeName: "Test User",
        eventName,
        eventDate: "Sample date",
        venue: "Sample venue",
      });
      text = "NEXUS registration confirmation template preview. No registration was created.";
    }

    const subjects: Record<typeof type, string> = {
      pass: "NEXUS · Digital pass preview",
      registration: "NEXUS · Registration confirmation preview",
      reminder: "NEXUS · Event reminder preview",
      otp: "NEXUS · Verification code preview",
    };
    const result = await sendEmail({ to, subject: subjects[type], html, text });
    if (!result.ok) {
      return NextResponse.json({
        ok: false,
        error: result.error || "The email provider did not accept the message.",
        provider: result.provider,
      }, { status: 502 });
    }
    return NextResponse.json({
      ok: true,
      provider: result.provider,
      id: result.id,
      type,
      message: "Email accepted by " + result.provider + ".",
    });
  } catch (error) {
    console.error("[email test]", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Email test failed." }, { status: 500 });
  }
}
