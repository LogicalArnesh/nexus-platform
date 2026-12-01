/**
 * NEXUS Connect — email delivery
 */

export type EmailAttachment = {
  filename: string;
  content: Buffer | Uint8Array;
  contentType?: string;
};

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
};

export type SendEmailResult = {
  ok: boolean;
  id?: string;
  error?: string;
  provider: "resend" | "smtp" | "console";
};

const DEFAULT_FROM =
  process.env.EMAIL_FROM || "NEXUS <nexusai.production@gmail.com>";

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
          attachments: (input.attachments || []).map((a) => ({
            filename: a.filename,
            content: Buffer.from(a.content).toString("base64"),
          })),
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
        attachments: (input.attachments || []).map((a) => ({
          filename: a.filename,
          content: Buffer.from(a.content),
          contentType: a.contentType || "application/pdf",
        })),
      });
      return { ok: true, id: info.messageId, provider: "smtp" };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "SMTP failed", provider: "smtp" };
    }
  }

  console.log("[email:console]", { to, subject: input.subject, attachments: input.attachments?.length || 0 });
  return { ok: true, id: `console-${Date.now()}`, provider: "console" };
}

export function otpEmailHtml(opts: { code: string; fullName?: string; purpose?: string }) {
  const hi = opts.fullName ? `Hi ${opts.fullName},` : "Hi,";
  const purpose = opts.purpose || "verify your email";
  return `<!DOCTYPE html><html><body style="margin:0;background:#070B14;font-family:system-ui,sans-serif;color:#E2E8F0;padding:28px;">
  <div style="max-width:480px;margin:0 auto;background:#0F1629;border-radius:14px;border:1px solid #1E2A45;overflow:hidden;">
  <div style="height:3px;background:linear-gradient(90deg,#8B5CF6,#3B82F6,#22D3EE);"></div>
  <div style="padding:24px 28px;">
  <div style="text-align:center;font-weight:700;letter-spacing:0.14em;margin-bottom:14px;font-size:13px;">NEXUS</div>
  <p style="margin:0 0 8px;font-size:14px;color:#CBD5E1;">${hi}</p>
  <p style="margin:0 0 16px;font-size:13px;color:#94A3B8;">Code to <strong style="color:#F1F5F9;">${purpose}</strong> (10 min).</p>
  <div style="background:#070B14;border:1px solid #2A3A5C;border-radius:10px;padding:16px;text-align:center;margin-bottom:14px;">
  <span style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:26px;font-weight:700;letter-spacing:0.28em;color:#A78BFA;">${opts.code}</span>
  </div>
  <p style="margin:0;font-size:11px;color:#64748B;">If you did not request this, ignore this email.</p>
  </div></div></body></html>`;
}

export function passwordResetEmailHtml(opts: { fullName?: string; resetUrl: string }) {
  const hi = opts.fullName ? `Hi ${opts.fullName},` : "Hi,";
  return `<!DOCTYPE html><html><body style="margin:0;background:#070B14;font-family:system-ui,sans-serif;color:#E2E8F0;padding:28px;">
  <div style="max-width:480px;margin:0 auto;background:#0F1629;border-radius:14px;border:1px solid #1E2A45;overflow:hidden;">
  <div style="height:3px;background:linear-gradient(90deg,#8B5CF6,#3B82F6,#22D3EE);"></div>
  <div style="padding:24px 28px;">
  <div style="text-align:center;font-weight:700;letter-spacing:0.14em;margin-bottom:14px;font-size:13px;">NEXUS</div>
  <p style="margin:0 0 8px;font-size:14px;color:#CBD5E1;">${hi}</p>
  <p style="margin:0 0 18px;font-size:13px;color:#94A3B8;">Reset your password. Link expires in 1 hour.</p>
  <p style="text-align:center;margin:0 0 12px;"><a href="${opts.resetUrl}" style="display:inline-block;background:linear-gradient(90deg,#8B5CF6,#6366F1);color:#fff;text-decoration:none;padding:11px 20px;border-radius:9px;font-weight:600;font-size:12px;">Reset password</a></p>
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
        `<tr><td style="padding:8px 10px;border-bottom:1px solid #1E2A45;font-size:12px;color:#94A3B8;">${r.label}</td><td style="padding:8px 10px;border-bottom:1px solid #1E2A45;font-size:12px;color:#F1F5F9;text-align:right;">${r.used} / ${r.limit}</td><td style="padding:8px 10px;border-bottom:1px solid #1E2A45;font-size:12px;color:#A78BFA;text-align:right;">${r.percent}</td></tr>`
    )
    .join("");
  return `<!DOCTYPE html><html><body style="margin:0;background:#070B14;font-family:system-ui,sans-serif;color:#E2E8F0;padding:28px;">
  <div style="max-width:480px;margin:0 auto;background:#0F1629;border-radius:14px;border:1px solid #1E2A45;overflow:hidden;">
  <div style="height:3px;background:linear-gradient(90deg,#8B5CF6,#3B82F6,#22D3EE);"></div>
  <div style="padding:24px 28px;">
  <div style="text-align:center;font-weight:700;letter-spacing:0.14em;margin-bottom:14px;font-size:13px;">NEXUS</div>
  <p style="margin:0 0 8px;font-size:14px;color:#CBD5E1;">${hi}</p>
  <p style="margin:0 0 14px;font-size:13px;color:#94A3B8;line-height:1.5;">You reached the <strong style="color:#F1F5F9;">${opts.metricLabel}</strong> limit on <strong style="color:#F1F5F9;">${opts.planLabel}</strong> (${opts.used}/${opts.limit}). A one-page PDF is attached.</p>
  <table width="100%" style="background:#070B14;border:1px solid #1E2A45;border-radius:10px;margin:0 0 16px;">${rows}</table>
  <p style="text-align:center;margin:0 0 10px;"><a href="${opts.upgradeUrl}" style="display:inline-block;background:linear-gradient(90deg,#8B5CF6,#6366F1);color:#fff;text-decoration:none;padding:10px 18px;border-radius:9px;font-weight:600;font-size:12px;">View usage</a></p>
  <p style="margin:0;font-size:11px;color:#64748B;">Brief automated notice from NEXUS.</p>
  </div></div></body></html>`;
}

export function registrationConfirmationHtml(opts: {
  attendeeName: string;
  eventName: string;
  eventDate?: string;
  venue?: string;
}) {
  return `<!DOCTYPE html><html><body style="margin:0;background:#070B14;font-family:system-ui,sans-serif;color:#E2E8F0;padding:28px;">
  <div style="max-width:480px;margin:0 auto;background:#0F1629;border-radius:14px;border:1px solid #1E2A45;padding:24px 28px;">
  <div style="text-align:center;font-weight:700;letter-spacing:0.14em;margin-bottom:12px;font-size:13px;">NEXUS</div>
  <h1 style="margin:0 0 10px;font-size:17px;color:#F8FAFC;">Registration confirmed</h1>
  <p style="margin:0;font-size:13px;color:#94A3B8;">Hi ${opts.attendeeName}, confirmed for <strong style="color:#F1F5F9;">${opts.eventName}</strong>${opts.eventDate ? ` \u00b7 ${opts.eventDate}` : ""}${opts.venue ? ` \u00b7 ${opts.venue}` : ""}.</p>
  </div></body></html>`;
}

export function passDeliveryHtml(opts: {
  attendeeName: string;
  eventName: string;
  verifyUrl: string;
  orgName?: string;
}) {
  return `<!DOCTYPE html><html><body style="margin:0;background:#070B14;font-family:system-ui,sans-serif;color:#E2E8F0;padding:28px;">
  <div style="max-width:480px;margin:0 auto;background:#0F1629;border-radius:14px;border:1px solid #1E2A45;padding:24px 28px;">
  <div style="text-align:center;font-weight:700;letter-spacing:0.14em;margin-bottom:12px;font-size:13px;">NEXUS</div>
  <p style="margin:0 0 4px;font-size:11px;color:#8B5CF6;font-weight:600;">${opts.orgName || "NEXUS"}</p>
  <h1 style="margin:0 0 10px;font-size:17px;color:#F8FAFC;">Your pass is ready</h1>
  <p style="margin:0 0 16px;font-size:13px;color:#94A3B8;">Hi ${opts.attendeeName} \u2014 pass for <strong style="color:#F1F5F9;">${opts.eventName}</strong>.</p>
  <p style="text-align:center;margin:0;"><a href="${opts.verifyUrl}" style="display:inline-block;background:linear-gradient(90deg,#8B5CF6,#6366F1);color:#fff;text-decoration:none;padding:11px 20px;border-radius:9px;font-weight:600;font-size:12px;">View pass</a></p>
  </div></body></html>`;
}
