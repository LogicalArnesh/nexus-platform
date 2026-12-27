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

  console.warn("[email] delivery unavailable: configure RESEND_API_KEY or SMTP_USER/SMTP_APP_PASSWORD.");
  return { ok: false, error: "Email delivery is not configured. Configure Resend or SMTP credentials and try again.", provider: "console" };
}

export function otpEmailHtml(opts: { code: string; fullName?: string; purpose?: string }) {
  const hi = opts.fullName ? `Hello ${escapeEmailHtml(opts.fullName)},` : "Hello,";
  const purpose = escapeEmailHtml(opts.purpose || "verify your email address");
  const code = escapeEmailHtml(opts.code);
  return `<!doctype html><html><body style="margin:0;padding:32px 16px;background:#07111f;font-family:Arial,Helvetica,sans-serif;color:#e6edf7;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#0e1a2c;border:1px solid #263a56;border-radius:16px;overflow:hidden;">
    <tr><td style="padding:22px 28px;background:#091322;border-bottom:1px solid #263a56;">
      <div style="font-size:13px;font-weight:800;letter-spacing:3px;color:#8be9f4;">NEXUS <span style="color:#6ee7b7;">AI</span></div>
      <div style="margin-top:6px;color:#91a5bd;font-size:11px;letter-spacing:1px;">ACCOUNT SECURITY & VERIFICATION</div>
    </td></tr>
    <tr><td style="padding:30px 28px;">
      <p style="margin:0 0 12px;font-size:14px;color:#d9e4f2;">${hi}</p>
      <h1 style="margin:0 0 10px;font-size:22px;line-height:1.3;color:#fff;">Verify your email address</h1>
      <p style="margin:0 0 24px;font-size:13px;line-height:1.7;color:#a7b7ca;">Use this one-time code to ${purpose}. This code expires in <strong style="color:#fff;">10 minutes</strong>.</p>
      <div style="padding:20px 14px;border:1px solid #2b4966;border-radius:12px;background:#07111f;text-align:center;">
        <div style="font-size:10px;font-weight:700;letter-spacing:2px;color:#7f97b2;">YOUR VERIFICATION CODE</div>
        <div style="margin-top:10px;font-family:Consolas,Monaco,monospace;font-size:32px;font-weight:800;letter-spacing:9px;color:#a5f3fc;">${code}</div>
      </div>
      <div style="margin-top:22px;padding:14px 16px;border-left:3px solid #eabf65;background:#201d18;border-radius:7px;">
        <p style="margin:0;font-size:12px;line-height:1.6;color:#e9d6ac;">Security notice: NEXUS support will never ask for your password, this code, or a UPI PIN. If you did not start this action, ignore this message and secure your account.</p>
      </div>
    </td></tr>
    <tr><td style="padding:18px 28px;border-top:1px solid #263a56;color:#70849d;font-size:10px;line-height:1.6;">NEXUS AI · Automated account email<br/>This message was sent to the email address used for your NEXUS account.</td></tr>
  </table></td></tr></table></body></html>`;
}

export function accountWelcomeHtml(opts: { fullName?: string; email: string; planLabel: string; dashboardUrl: string }) {
  const name = escapeEmailHtml(opts.fullName || "there");
  const email = escapeEmailHtml(opts.email);
  const plan = escapeEmailHtml(opts.planLabel);
  const dashboardUrl = escapeEmailHtml(opts.dashboardUrl);
  return `<!doctype html><html><body style="margin:0;padding:32px 16px;background:#07111f;font-family:Arial,Helvetica,sans-serif;color:#e6edf7;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#0e1a2c;border:1px solid #263a56;border-radius:16px;overflow:hidden;">
    <tr><td style="padding:22px 28px;background:#091322;border-bottom:1px solid #263a56;">
      <div style="font-size:13px;font-weight:800;letter-spacing:3px;color:#8be9f4;">NEXUS <span style="color:#6ee7b7;">AI</span></div>
      <div style="margin-top:6px;color:#91a5bd;font-size:11px;letter-spacing:1px;">YOUR ACCOUNT IS VERIFIED</div>
    </td></tr>
    <tr><td style="padding:30px 28px;">
      <div style="display:inline-block;padding:6px 10px;border:1px solid #1c7359;border-radius:999px;background:#0c2b24;color:#86efc0;font-size:10px;font-weight:700;letter-spacing:1px;">EMAIL VERIFIED</div>
      <h1 style="margin:18px 0 10px;font-size:24px;line-height:1.3;color:#fff;">Welcome to NEXUS, ${name}.</h1>
      <p style="margin:0 0 20px;font-size:13px;line-height:1.7;color:#a7b7ca;">Your email is verified and your account is ready. Account notifications, sign-in alerts, usage summaries and account-related confirmations will be sent to this registered address.</p>
      <div style="padding:15px 17px;border:1px solid #2b4966;border-radius:10px;background:#07111f;">
        <div style="font-size:10px;letter-spacing:1.5px;color:#7f97b2;">ACCOUNT DETAILS</div>
        <p style="margin:9px 0 4px;font-size:13px;color:#fff;">${email}</p>
        <p style="margin:0;font-size:12px;color:#a7b7ca;">Plan · ${plan}</p>
      </div>
      <p style="text-align:center;margin:24px 0 6px;"><a href="${dashboardUrl}" style="display:inline-block;padding:12px 22px;border-radius:9px;background:linear-gradient(90deg,#0d9488,#0891b2);color:#04131a;font-size:13px;font-weight:700;text-decoration:none;">Open your NEXUS workspace</a></p>
    </td></tr>
    <tr><td style="padding:18px 28px;border-top:1px solid #263a56;color:#70849d;font-size:10px;line-height:1.6;">NEXUS AI · Account confirmation<br/>Keep your login details private. You can review usage and update provider settings from your account.</td></tr>
  </table></td></tr></table></body></html>`;
}

export function passwordResetEmailHtml(opts: { fullName?: string; resetUrl: string }) {
  const hi = opts.fullName ? `Hello ${escapeEmailHtml(opts.fullName)},` : "Hello,";
  const resetUrl = escapeEmailHtml(opts.resetUrl);
  return `<!DOCTYPE html><html><body style="margin:0;background:#070B14;font-family:system-ui,sans-serif;color:#E2E8F0;padding:28px;">
  <div style="max-width:480px;margin:0 auto;background:#0F1629;border-radius:14px;border:1px solid #1E2A45;overflow:hidden;">
  <div style="height:3px;background:linear-gradient(90deg,#8B5CF6,#3B82F6,#22D3EE);"></div>
  <div style="padding:24px 28px;">
  <div style="text-align:center;font-weight:700;letter-spacing:0.14em;margin-bottom:14px;font-size:13px;">NEXUS</div>
  <p style="margin:0 0 8px;font-size:14px;color:#CBD5E1;">${hi}</p>
  <p style="margin:0 0 18px;font-size:13px;color:#94A3B8;">Reset your password. Link expires in 1 hour.</p>
  <p style="text-align:center;margin:0 0 12px;"><a href="${resetUrl}" style="display:inline-block;background:linear-gradient(90deg,#8B5CF6,#6366F1);color:#fff;text-decoration:none;padding:11px 20px;border-radius:9px;font-weight:600;font-size:12px;">Reset password</a></p>
  <p style="margin:0;font-size:11px;color:#64748B;word-break:break-all;">${resetUrl}</p>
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
  const attendeeName = escapeEmailHtml(opts.attendeeName);
  const eventName = escapeEmailHtml(opts.eventName);
  const eventDate = opts.eventDate ? escapeEmailHtml(opts.eventDate) : "";
  const venue = opts.venue ? escapeEmailHtml(opts.venue) : "";
  return `<!DOCTYPE html><html><body style="margin:0;background:#070B14;font-family:system-ui,sans-serif;color:#E2E8F0;padding:28px;">
  <div style="max-width:480px;margin:0 auto;background:#0F1629;border-radius:14px;border:1px solid #1E2A45;padding:24px 28px;">
  <div style="text-align:center;font-weight:700;letter-spacing:0.14em;margin-bottom:12px;font-size:13px;">NEXUS</div>
  <h1 style="margin:0 0 10px;font-size:17px;color:#F8FAFC;">Registration confirmed</h1>
  <p style="margin:0;font-size:13px;color:#94A3B8;">Hi ${attendeeName}, confirmed for <strong style="color:#F1F5F9;">${eventName}</strong>${eventDate ? ` · ${eventDate}` : ""}${venue ? ` · ${venue}` : ""}.</p>
  </div></body></html>`;
}

export function passDeliveryHtml(opts: {
  attendeeName: string;
  eventName: string;
  verifyUrl: string;
  orgName?: string;
}) {
  const attendeeName = escapeEmailHtml(opts.attendeeName);
  const eventName = escapeEmailHtml(opts.eventName);
  const orgName = escapeEmailHtml(opts.orgName || "NEXUS");
  const verifyUrl = escapeEmailHtml(opts.verifyUrl);
  return `<!DOCTYPE html><html><body style="margin:0;background:#070B14;font-family:system-ui,sans-serif;color:#E2E8F0;padding:28px;">
  <div style="max-width:480px;margin:0 auto;background:#0F1629;border-radius:14px;border:1px solid #1E2A45;padding:24px 28px;">
  <div style="text-align:center;font-weight:700;letter-spacing:0.14em;margin-bottom:12px;font-size:13px;">NEXUS</div>
  <p style="margin:0 0 4px;font-size:11px;color:#8B5CF6;font-weight:600;">${orgName}</p>
  <h1 style="margin:0 0 10px;font-size:17px;color:#F8FAFC;">Your pass is ready</h1>
  <p style="margin:0 0 16px;font-size:13px;color:#94A3B8;">Hi ${attendeeName} — pass for <strong style="color:#F1F5F9;">${eventName}</strong>.</p>
  <p style="text-align:center;margin:0;"><a href="${verifyUrl}" style="display:inline-block;background:linear-gradient(90deg,#8B5CF6,#6366F1);color:#fff;text-decoration:none;padding:11px 20px;border-radius:9px;font-weight:600;font-size:12px;">View pass</a></p>
  </div></body></html>`;
}

export function paidRegistrationPendingHtml(opts: {
  attendeeName: string; eventName: string; payeeName: string; upiVpa: string;
  amount: string; reference: string; upiUri: string; continueUrl: string;
}) {
  const name = escapeEmailHtml(opts.attendeeName);
  const eventName = escapeEmailHtml(opts.eventName);
  const payee = escapeEmailHtml(opts.payeeName);
  const vpa = escapeEmailHtml(opts.upiVpa);
  const reference = escapeEmailHtml(opts.reference);
  const amount = escapeEmailHtml(opts.amount);
  const uri = escapeEmailHtml(opts.upiUri);
  const continueUrl = escapeEmailHtml(opts.continueUrl);
  return `<!doctype html><html><body style="margin:0;padding:28px;background:#07111f;color:#e5edf8;font-family:Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#101b2d;border:1px solid #263a56;border-radius:16px;overflow:hidden;">
  <tr><td style="padding:22px 26px;background:#0b1423;border-bottom:1px solid #263a56;"><div style="font-weight:800;letter-spacing:3px;color:#8be9f4;">NEXUS EVENTS</div><div style="margin-top:7px;font-size:12px;color:#9db0c8;">Payment instructions · ${eventName}</div></td></tr>
  <tr><td style="padding:26px;"><p style="font-size:14px;color:#d6e2f1;">Hello ${name}, your registration has been reserved pending payment.</p>
  <div style="margin:20px 0;padding:18px;border-radius:12px;background:#07111f;border:1px solid #304765;"><div style="font-size:11px;color:#93a8c2;text-transform:uppercase;letter-spacing:1.5px;">Amount to pay</div><div style="font-size:30px;font-weight:800;color:#fff;margin:5px 0;">₹${amount}</div><div style="font-size:12px;color:#a9bbd2;">Pay to <strong style="color:#fff;">${payee}</strong></div><div style="font-family:monospace;color:#65d9e8;margin-top:6px;">${vpa}</div></div>
  <p style="font-size:12px;color:#9db0c8;">Use the attached QR or open your UPI app. Include this payment reference:</p><div style="padding:12px;border:1px dashed #52708f;border-radius:8px;text-align:center;font-family:monospace;font-weight:700;color:#fff;">${reference}</div>
  <p style="text-align:center;margin:22px 0;"><a href="${uri}" style="display:inline-block;padding:12px 20px;border-radius:9px;background:#16a6b8;color:#04121b;font-weight:700;text-decoration:none;">Open UPI app</a></p>
  <p style="font-size:12px;line-height:1.6;color:#f6cb78;"><strong>Important:</strong> Your pass is not active yet. After paying, submit the UTR / transaction reference on the event page. The organizer will match it with the credit in their bank or UPI history before activating your pass.</p>
  <p style="text-align:center;margin:20px 0 8px;"><a href="${continueUrl}" style="color:#8be9f4;font-size:12px;font-weight:700;">Return to this payment page / submit UTR</a></p>
  <p style="font-size:11px;color:#71849e;margin-top:22px;">Never share your UPI PIN or OTP. NEXUS will never ask for either.</p></td></tr></table></td></tr></table></body></html>`;
}

export function paidRegistrationRejectedHtml(opts: {
  attendeeName: string; eventName: string; reference: string; reason: string;
}) {
  return `<!doctype html><html><body style="margin:0;padding:28px;background:#07111f;color:#e5edf8;font-family:Arial,sans-serif;">
  <div style="max-width:520px;margin:auto;padding:26px;border-radius:14px;background:#101b2d;border:1px solid #263a56;">
  <div style="font-weight:800;letter-spacing:3px;color:#8be9f4;">NEXUS EVENTS</div>
  <h2 style="color:#fff;">Payment needs attention</h2>
  <p style="font-size:14px;color:#c3d0e1;">Hello ${escapeEmailHtml(opts.attendeeName)}, the payment reference for <strong>${escapeEmailHtml(opts.eventName)}</strong> could not be verified yet.</p>
  <p style="font-size:13px;color:#9db0c8;">Reference: <strong style="color:#fff;">${escapeEmailHtml(opts.reference)}</strong></p>
  <div style="padding:14px;border-radius:9px;background:#07111f;color:#f5c978;font-size:13px;">${escapeEmailHtml(opts.reason)}</div>
  <p style="font-size:12px;line-height:1.6;color:#9db0c8;">Please contact the event organizer before making another payment. Do not pay a second time until the first transaction has been checked.</p></div></body></html>`;
}

export function paidRegistrationVerifiedHtml(opts: {
  attendeeName: string; eventName: string; amount: string; reference: string;
  utr: string; passUrl: string;
}) {
  return `<!doctype html><html><body style="margin:0;padding:28px;background:#07111f;color:#e5edf8;font-family:Arial,sans-serif;">
  <div style="max-width:520px;margin:auto;padding:26px;border-radius:14px;background:#101b2d;border:1px solid #263a56;">
  <div style="font-weight:800;letter-spacing:3px;color:#8be9f4;">NEXUS EVENTS</div>
  <div style="margin:22px 0;padding:14px;border-radius:10px;background:#0d3029;border:1px solid #1b6b56;color:#86efc0;font-size:12px;font-weight:700;">PAYMENT VERIFIED</div>
  <h2 style="color:#fff;">Your pass is ready, ${escapeEmailHtml(opts.attendeeName)}.</h2>
  <p style="font-size:14px;color:#c3d0e1;">Your payment for <strong>${escapeEmailHtml(opts.eventName)}</strong> has been matched and approved by the organizer.</p>
  <table role="presentation" width="100%" style="font-size:12px;color:#a9bbd2;"><tr><td style="padding:7px 0;">Amount</td><td align="right" style="color:#fff;font-weight:700;">₹${escapeEmailHtml(opts.amount)}</td></tr>
  <tr><td style="padding:7px 0;">Payment reference</td><td align="right" style="color:#fff;">${escapeEmailHtml(opts.reference)}</td></tr>
  <tr><td style="padding:7px 0;">UTR submitted</td><td align="right" style="color:#fff;">${escapeEmailHtml(opts.utr)}</td></tr></table>
  <p style="text-align:center;margin:24px 0 8px;"><a href="${escapeEmailHtml(opts.passUrl)}" style="display:inline-block;padding:12px 20px;border-radius:9px;background:#16a6b8;color:#04121b;font-weight:700;text-decoration:none;">View digital pass</a></p>
  <p style="font-size:11px;color:#71849e;">Your PDF pass is attached. Keep the QR code private and present it at the entrance.</p></div></body></html>`;
}

function escapeEmailHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return entities[character] || character;
  });
}

export function loginSecurityEmailHtml(opts: {
  fullName?: string | null;
  ipAddress: string;
  location: string;
  userAgent: string;
  occurredAt: string;
  resetUrl: string;
}) {
  const name = opts.fullName ? escapeEmailHtml(opts.fullName) : "there";
  const rows = [
    ["Time (UTC)", opts.occurredAt],
    ["IP address", opts.ipAddress],
    ["Approximate location", opts.location],
    ["Browser / device", opts.userAgent],
  ].map(([label, value]) =>
    `<tr><td style="padding:11px 12px;border-bottom:1px solid #d8dee4;color:#59636e;font-size:12px;width:38%;">${escapeEmailHtml(label)}</td><td style="padding:11px 12px;border-bottom:1px solid #d8dee4;color:#1f2328;font-size:12px;word-break:break-word;">${escapeEmailHtml(value)}</td></tr>`
  ).join("");
  const resetUrl = escapeEmailHtml(opts.resetUrl);
  return `<!doctype html><html><body style="margin:0;padding:32px 16px;background:#f6f8fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1f2328;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border:1px solid #d1d9e0;border-radius:12px;overflow:hidden;">
  <tr><td style="padding:22px 28px;background:#0d1117;color:#fff;"><div style="font-size:13px;font-weight:700;letter-spacing:2px;">NEXUS <span style="color:#3fb950;">SECURITY</span></div><div style="margin-top:6px;color:#adbac7;font-size:12px;">Account activity notification</div></td></tr>
  <tr><td style="padding:30px 28px;"><div style="display:inline-block;padding:4px 9px;border:1px solid #1a7f37;border-radius:999px;background:#dafbe1;color:#116329;font-size:11px;font-weight:700;">NEW SIGN-IN</div>
  <h1 style="margin:16px 0 10px;font-size:22px;line-height:1.3;color:#1f2328;">A sign-in to your account was successful</h1>
  <p style="margin:0 0 20px;color:#59636e;font-size:14px;line-height:1.6;">Hi ${name}, a successful sign-in to your NEXUS account was recorded. Details from the request are below.</p>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #d8dee4;border-radius:8px;border-collapse:separate;border-spacing:0;overflow:hidden;">${rows}</table>
  <p style="margin:20px 0 0;color:#59636e;font-size:12px;line-height:1.6;">Location is estimated from network information and may be imprecise. The IP and browser details help you recognize the sign-in.</p>
  <div style="margin-top:22px;padding:16px;border:1px solid #d8dee4;border-radius:8px;background:#f6f8fa;"><p style="margin:0 0 8px;font-size:13px;font-weight:600;color:#1f2328;">Wasn't you?</p><p style="margin:0 0 12px;color:#59636e;font-size:12px;line-height:1.5;">Reset your password and review your account activity.</p><a href="${resetUrl}" style="color:#0969da;font-size:13px;font-weight:600;">Secure your account</a></div></td></tr>
  <tr><td style="padding:18px 28px;border-top:1px solid #d8dee4;color:#6e7781;font-size:11px;">NEXUS Account Security · Automated notification. Do not reply to this email.</td></tr>
  </table></td></tr></table></body></html>`;
}


export function attendanceUpdateHtml(opts: {
  attendeeName: string;
  eventName: string;
  action: "entry" | "exit";
  recordedAt: string;
  venue?: string;
  passReference?: string;
}) {
  const name = escapeEmailHtml(opts.attendeeName);
  const event = escapeEmailHtml(opts.eventName);
  const venue = opts.venue ? escapeEmailHtml(opts.venue) : "";
  const reference = opts.passReference ? escapeEmailHtml(opts.passReference) : "";
  const actionLabel = opts.action === "entry" ? "ENTRY CONFIRMED" : "EXIT RECORDED";
  const headline = opts.action === "entry" ? "You are checked in" : "Your exit has been recorded";
  const detail = opts.action === "entry"
    ? "The event gate has successfully recorded your arrival. Keep your pass available for event staff."
    : "The event gate has recorded your departure. This single-admission pass is now marked as used.";
  return `<!doctype html><html><body style="margin:0;padding:28px 16px;background:#07111f;font-family:Arial,Helvetica,sans-serif;color:#e6edf7;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#0e1a2c;border:1px solid #263a56;border-radius:16px;overflow:hidden;">
  <tr><td style="padding:22px 28px;background:#091322;border-bottom:1px solid #263a56;"><div style="font-size:13px;font-weight:800;letter-spacing:3px;color:#8be9f4;">NEXUS <span style="color:#6ee7b7;">EVENTS</span></div><div style="margin-top:6px;color:#91a5bd;font-size:11px;letter-spacing:1px;">ATTENDANCE CONFIRMATION</div></td></tr>
  <tr><td style="padding:30px 28px;">
    <div style="display:inline-block;padding:6px 10px;border:1px solid #1c7359;border-radius:999px;background:#0c2b24;color:#86efc0;font-size:10px;font-weight:700;letter-spacing:1px;">${actionLabel}</div>
    <h1 style="margin:18px 0 10px;font-size:24px;line-height:1.3;color:#fff;">${headline}, ${name}.</h1>
    <p style="margin:0 0 20px;font-size:13px;line-height:1.7;color:#a7b7ca;">${detail}</p>
    <div style="padding:16px 18px;border:1px solid #2b4966;border-radius:10px;background:#07111f;">
      <div style="font-size:10px;letter-spacing:1.5px;color:#7f97b2;">EVENT</div>
      <p style="margin:8px 0 12px;font-size:16px;font-weight:700;color:#fff;">${event}</p>
      <div style="font-size:12px;color:#a7b7ca;">Recorded at</div><p style="margin:4px 0 10px;font-size:13px;color:#e6edf7;">${escapeEmailHtml(opts.recordedAt)}</p>
      ${venue ? `<div style="font-size:12px;color:#a7b7ca;">Venue</div><p style="margin:4px 0 10px;font-size:13px;color:#e6edf7;">${venue}</p>` : ""}
      ${reference ? `<div style="font-size:12px;color:#a7b7ca;">Pass reference</div><p style="margin:4px 0 0;font-size:12px;font-family:Consolas,monospace;color:#8be9f4;">${reference}</p>` : ""}
    </div>
  </td></tr>
  <tr><td style="padding:18px 28px;border-top:1px solid #263a56;color:#70849d;font-size:10px;line-height:1.6;">NEXUS Events · Automated attendance notice<br/>This message was sent to the registered attendee email address.</td></tr>
  </table></td></tr></table></body></html>`;
}

export function eventAnnouncementHtml(opts: {
  attendeeName: string;
  eventName: string;
  eventDate?: string;
  venue?: string;
  message: string;
}) {
  const name = escapeEmailHtml(opts.attendeeName);
  const event = escapeEmailHtml(opts.eventName);
  const date = opts.eventDate ? escapeEmailHtml(opts.eventDate) : "";
  const venue = opts.venue ? escapeEmailHtml(opts.venue) : "";
  const message = escapeEmailHtml(opts.message);
  return `<!doctype html><html><body style="margin:0;padding:28px 16px;background:#07111f;font-family:Arial,Helvetica,sans-serif;color:#e6edf7;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#0e1a2c;border:1px solid #263a56;border-radius:16px;overflow:hidden;">
  <tr><td style="padding:22px 28px;background:#091322;border-bottom:1px solid #263a56;"><div style="font-size:13px;font-weight:800;letter-spacing:3px;color:#8be9f4;">NEXUS <span style="color:#6ee7b7;">EVENTS</span></div><div style="margin-top:6px;color:#91a5bd;font-size:11px;letter-spacing:1px;">OFFICIAL EVENT UPDATE</div></td></tr>
  <tr><td style="padding:30px 28px;">
    <p style="margin:0 0 8px;color:#a7b7ca;font-size:13px;">Hello ${name},</p>
    <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#fff;">An update about ${event}</h1>
    <div style="padding:18px;border:1px solid #2b4966;border-radius:10px;background:#07111f;font-size:14px;line-height:1.8;color:#e6edf7;white-space:pre-wrap;overflow-wrap:anywhere;">${message}</div>
    ${date || venue ? `<div style="margin-top:18px;padding:14px 16px;border-radius:10px;background:#102238;border:1px solid #2b4966;"><div style="font-size:10px;letter-spacing:1.4px;color:#7f97b2;">EVENT DETAILS</div>${date ? `<p style="margin:8px 0 4px;font-size:12px;color:#e6edf7;">${date}</p>` : ""}${venue ? `<p style="margin:4px 0;font-size:12px;color:#e6edf7;">${venue}</p>` : ""}</div>` : ""}
  </td></tr>
  <tr><td style="padding:18px 28px;border-top:1px solid #263a56;color:#70849d;font-size:10px;line-height:1.6;">NEXUS Events · Sent individually to registered attendees<br/>This is an event-service email, not a mailing-list reply.</td></tr>
  </table></td></tr></table></body></html>`;
}
