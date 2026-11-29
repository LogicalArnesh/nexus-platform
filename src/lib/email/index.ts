/**
 * NEXUS Connect — email delivery
 * Supports Resend (RESEND_API_KEY) or Gmail SMTP (SMTP_USER + SMTP_APP_PASSWORD)
 */

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
};

export type SendEmailResult = {
  ok: boolean;
  id?: string;
  error?: string;
  provider: "resend" | "smtp" | "console";
};

const DEFAULT_FROM = process.env.EMAIL_FROM || "NEXUS <noreply@nexus.local>";

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const to = Array.isArray(input.to) ? input.to : [input.to];
  const from = input.from || DEFAULT_FROM;

  if (process.env.RESEND_API_KEY) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from, to, subject: input.subject, html: input.html, text: input.text, reply_to: input.replyTo,
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data?.message || res.statusText, provider: "resend" };
      return { ok: true, id: data.id, provider: "resend" };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Resend failed", provider: "resend" };
    }
  }

  if (process.env.SMTP_USER && process.env.SMTP_APP_PASSWORD) {
    try {
      const nodemailer = await import("nodemailer");
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || "smtp.gmail.com",
        port: Number(process.env.SMTP_PORT || 465),
        secure: process.env.SMTP_SECURE !== "false",
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_APP_PASSWORD },
      });
      const info = await transporter.sendMail({
        from, to: to.join(", "), subject: input.subject, html: input.html, text: input.text, replyTo: input.replyTo,
      });
      return { ok: true, id: info.messageId, provider: "smtp" };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "SMTP failed", provider: "smtp" };
    }
  }

  console.log("[email:console]", { from, to, subject: input.subject });
  return { ok: true, id: `console-${Date.now()}`, provider: "console" };
}

export function passDeliveryHtml(opts: {
  attendeeName: string; eventName: string; verifyUrl: string; orgName?: string;
}) {
  const org = opts.orgName || "NEXUS";
  return `<!DOCTYPE html><html><body style="font-family:system-ui;background:#070B14;color:#f1f5f9;padding:32px;">
  <div style="max-width:480px;margin:0 auto;background:#121A2F;border-radius:16px;padding:32px;border:1px solid #1E2A45;">
    <p style="color:#8B5CF6;font-weight:700;">${org}</p>
    <h1 style="font-size:20px;">Your event pass is ready</h1>
    <p style="color:#94A3B8;font-size:14px;">Hi ${opts.attendeeName}, you are registered for <strong style="color:#fff;">${opts.eventName}</strong>.</p>
    <p style="margin:24px 0;"><a href="${opts.verifyUrl}" style="background:#8B5CF6;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600;">View / download pass</a></p>
    <p style="color:#64748B;font-size:12px;">Present the QR at the entrance. Do not share publicly.</p>
  </div></body></html>`;
}

export function registrationConfirmationHtml(opts: {
  attendeeName: string; eventName: string; eventDate?: string; venue?: string;
}) {
  return `<!DOCTYPE html><html><body style="font-family:system-ui;background:#070B14;color:#f1f5f9;padding:32px;">
  <div style="max-width:480px;margin:0 auto;background:#121A2F;border-radius:16px;padding:32px;border:1px solid #1E2A45;">
    <h1 style="font-size:20px;">Registration confirmed</h1>
    <p style="color:#94A3B8;font-size:14px;">Hi ${opts.attendeeName}, you are confirmed for <strong style="color:#fff;">${opts.eventName}</strong>${opts.eventDate ? ` on ${opts.eventDate}` : ""}${opts.venue ? ` at ${opts.venue}` : ""}.</p>
    <p style="color:#64748B;font-size:12px;margin-top:24px;">Sent via NEXUS Connect</p>
  </div></body></html>`;
}
