/**
 * NEXUS Connect — email delivery
 * Resend (RESEND_API_KEY) or Gmail SMTP (SMTP_USER + SMTP_APP_PASSWORD)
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

const DEFAULT_FROM = process.env.EMAIL_FROM || "NEXUS <nexusai.production@gmail.com>";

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
          from,
          to,
          subject: input.subject,
          html: input.html,
          text: input.text,
          reply_to: input.replyTo,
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
        auth: {
          user: process.env.SMTP_USER,
          pass: String(process.env.SMTP_APP_PASSWORD).replace(/\s+/g, ""),
        },
      });
      const info = await transporter.sendMail({
        from,
        to: to.join(", "),
        subject: input.subject,
        html: input.html,
        text: input.text,
        replyTo: input.replyTo,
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
  attendeeName: string;
  eventName: string;
  verifyUrl: string;
  orgName?: string;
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
  attendeeName: string;
  eventName: string;
  eventDate?: string;
  venue?: string;
}) {
  return `<!DOCTYPE html><html><body style="font-family:system-ui;background:#070B14;color:#f1f5f9;padding:32px;">
  <div style="max-width:480px;margin:0 auto;background:#121A2F;border-radius:16px;padding:32px;border:1px solid #1E2A45;">
    <h1 style="font-size:20px;">Registration confirmed</h1>
    <p style="color:#94A3B8;font-size:14px;">Hi ${opts.attendeeName}, you are confirmed for <strong style="color:#fff;">${opts.eventName}</strong>${opts.eventDate ? ` on ${opts.eventDate}` : ""}${opts.venue ? ` at ${opts.venue}` : ""}.</p>
    <p style="color:#64748B;font-size:12px;margin-top:24px;">Sent via NEXUS Connect</p>
  </div></body></html>`;
}

export function otpEmailHtml(opts: { code: string; fullName?: string; purpose?: string }) {
  const hi = opts.fullName ? `Hi ${opts.fullName},` : "Hi,";
  const purpose = opts.purpose || "verify your email";
  return `<!DOCTYPE html><html><body style="margin:0;background:#070B14;font-family:system-ui,sans-serif;color:#E2E8F0;padding:32px;">
  <div style="max-width:480px;margin:0 auto;background:#0F1629;border-radius:16px;border:1px solid #1E2A45;overflow:hidden;">
  <div style="height:3px;background:linear-gradient(90deg,#8B5CF6,#3B82F6,#22D3EE);"></div>
  <div style="padding:28px 32px;">
  <div style="text-align:center;font-weight:700;letter-spacing:0.16em;margin-bottom:16px;">NEXUS</div>
  <p style="margin:0 0 8px;font-size:14px;color:#CBD5E1;">${hi}</p>
  <p style="margin:0 0 18px;font-size:14px;color:#94A3B8;">Your code to <strong style="color:#F1F5F9;">${purpose}</strong> expires in 10 minutes.</p>
  <div style="background:#070B14;border:1px solid #2A3A5C;border-radius:12px;padding:18px;text-align:center;margin-bottom:16px;">
  <span style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:28px;font-weight:700;letter-spacing:0.28em;color:#A78BFA;">${opts.code}</span>
  </div>
  <p style="margin:0;font-size:12px;color:#64748B;">If you did not request this, ignore this email.</p>
  </div></div></body></html>`;
}

export function passwordResetEmailHtml(opts: { fullName?: string; resetUrl: string }) {
  const hi = opts.fullName ? `Hi ${opts.fullName},` : "Hi,";
  return `<!DOCTYPE html><html><body style="margin:0;background:#070B14;font-family:system-ui,sans-serif;color:#E2E8F0;padding:32px;">
  <div style="max-width:480px;margin:0 auto;background:#0F1629;border-radius:16px;border:1px solid #1E2A45;overflow:hidden;">
  <div style="height:3px;background:linear-gradient(90deg,#8B5CF6,#3B82F6,#22D3EE);"></div>
  <div style="padding:28px 32px;">
  <div style="text-align:center;font-weight:700;letter-spacing:0.16em;margin-bottom:16px;">NEXUS</div>
  <p style="margin:0 0 8px;font-size:14px;color:#CBD5E1;">${hi}</p>
  <p style="margin:0 0 20px;font-size:14px;color:#94A3B8;">Reset your NEXUS password. This link expires in 1 hour.</p>
  <p style="text-align:center;margin:0 0 16px;"><a href="${opts.resetUrl}" style="display:inline-block;background:linear-gradient(90deg,#8B5CF6,#6366F1);color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600;font-size:13px;">Reset password</a></p>
  <p style="margin:0;font-size:11px;color:#64748B;word-break:break-all;">${opts.resetUrl}</p>
  </div></div></body></html>`;
}

export function quotaExceededEmailHtml(opts: {
  fullName?: string;
  planLabel: string;
  metricLabel: string;
  used: number;
  limit: number;
  rows: Array<{ label: string; used: string; limit: string; percent: string }>;
  upgradeUrl: string;
}) {
  const hi = opts.fullName ? `Hi ${opts.fullName},` : "Hi,";
  const rows = opts.rows
    .map(
      (r) =>
        `<tr><td style="padding:10px 12px;border-bottom:1px solid #1E2A45;font-size:12px;color:#94A3B8;">${r.label}</td><td style="padding:10px 12px;border-bottom:1px solid #1E2A45;font-size:12px;color:#F1F5F9;text-align:right;">${r.used} / ${r.limit}</td><td style="padding:10px 12px;border-bottom:1px solid #1E2A45;font-size:12px;color:#A78BFA;text-align:right;">${r.percent}</td></tr>`
    )
    .join("");
  return `<!DOCTYPE html><html><body style="margin:0;background:#070B14;font-family:system-ui,sans-serif;color:#E2E8F0;padding:32px;">
  <div style="max-width:480px;margin:0 auto;background:#0F1629;border-radius:16px;border:1px solid #1E2A45;overflow:hidden;">
  <div style="height:3px;background:linear-gradient(90deg,#8B5CF6,#3B82F6,#22D3EE);"></div>
  <div style="padding:28px 32px;">
  <div style="text-align:center;font-weight:700;letter-spacing:0.16em;margin-bottom:16px;">NEXUS</div>
  <p style="margin:0 0 8px;font-size:14px;color:#CBD5E1;">${hi}</p>
  <p style="margin:0 0 16px;font-size:14px;color:#94A3B8;">You reached the <strong style="color:#F1F5F9;">${opts.metricLabel}</strong> limit on the <strong style="color:#F1F5F9;">${opts.planLabel}</strong> plan (${opts.used} / ${opts.limit}).</p>
  <table width="100%" style="background:#070B14;border:1px solid #1E2A45;border-radius:12px;margin:0 0 18px;">${rows}</table>
  <p style="text-align:center;margin:0 0 12px;"><a href="${opts.upgradeUrl}" style="display:inline-block;background:linear-gradient(90deg,#8B5CF6,#6366F1);color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600;font-size:13px;">View usage</a></p>
  <p style="margin:0;font-size:12px;color:#64748B;">Automated notice from NEXUS.</p>
  </div></div></body></html>`;
}
