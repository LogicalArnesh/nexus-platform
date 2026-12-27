import { getDb, ensureSchema } from "@/lib/db";
import {
  generateId,
  generateOtpCode,
  generateSessionToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from "@/lib/auth/crypto";
import { sendEmail, otpEmailHtml, passwordResetEmailHtml } from "@/lib/email";
import { ensureUsageRow, type PlanId } from "@/lib/usage";
import { isPlatformAdmin, PLATFORM_ADMIN_EMAIL, PLATFORM_ADMIN_NAME } from "@/lib/auth/roles";

export type PublicUser = {
  id: string;
  email: string;
  fullName: string | null;
  role: string;
  emailVerified: boolean;
  plan: PlanId;
  isAdmin: boolean;
};

function rowToUser(row: Record<string, unknown>): PublicUser {
  const email = String(row.email || "").trim().toLowerCase();
  const isAdmin = isPlatformAdmin({ email });
  return {
    id: String(row.id),
    email,
    fullName: isAdmin ? PLATFORM_ADMIN_NAME : row.full_name != null ? String(row.full_name) : null,
    role: isAdmin ? "platform_owner" : "member",
    emailVerified: Boolean(row.email_verified),
    plan: isAdmin ? "enterprise" : "free",
    isAdmin,
  };
}

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";

/** Normalize every account on authentication so legacy role/plan values cannot grant privileges. */
async function syncAccountEntitlements(userId: string, emailValue: string) {
  const db = getDb();
  const admin = isPlatformAdmin({ email: emailValue });
  const plan: PlanId = admin ? "enterprise" : "free";
  if (admin) {
    await db.execute({
      sql: "UPDATE users SET full_name = ?, role = 'platform_owner', plan = 'enterprise', email_verified = 1, updated_at = datetime('now') WHERE id = ?",
      args: [PLATFORM_ADMIN_NAME, userId],
    });
  } else {
    await db.execute({
      sql: "UPDATE users SET role = 'member', plan = 'free', updated_at = datetime('now') WHERE id = ?",
      args: [userId],
    });
  }
  await ensureUsageRow(userId, plan);
  await db.execute({
    sql: "UPDATE usage_counters SET plan = ? WHERE user_id = ?",
    args: [plan, userId],
  });
}

export async function bootstrapAdmin() {
  await ensureSchema();
  const db = getDb();
  const existing = await db.execute({
    sql: "SELECT id FROM users WHERE email = ? LIMIT 1",
    args: [PLATFORM_ADMIN_EMAIL],
  });
  if (existing.rows[0]) {
    await syncAccountEntitlements(String(existing.rows[0].id), PLATFORM_ADMIN_EMAIL);
    return;
  }
  if (!ADMIN_PASSWORD) return;

  const id = generateId("usr");
  const passwordHash = hashPassword(ADMIN_PASSWORD);
  await db.execute({
    sql: `INSERT INTO users (id, email, password_hash, full_name, role, email_verified, plan, created_at, updated_at)
          VALUES (?, ?, ?, ?, 'platform_owner', 1, 'enterprise', datetime('now'), datetime('now'))`,
    args: [id, PLATFORM_ADMIN_EMAIL, passwordHash, PLATFORM_ADMIN_NAME],
  });
  await ensureUsageRow(id, "enterprise");
  await db.execute({ sql: "UPDATE usage_counters SET plan = 'enterprise' WHERE user_id = ?", args: [id] });
}

export async function registerUser(input: {
  email: string;
  password: string;
  fullName: string;
}): Promise<{ ok: true; verificationEmailSent: boolean } | { ok: false; error: string }> {
  await ensureSchema();
  const db = getDb();
  const email = input.email.trim().toLowerCase();

  const exists = await db.execute({
    sql: "SELECT id FROM users WHERE email = ?",
    args: [email],
  });
  if (exists.rows.length > 0) {
    return { ok: false, error: "An account with this email already exists." };
  }

  const admin = isPlatformAdmin({ email });
  const id = generateId("usr");
  const passwordHash = hashPassword(input.password);
  const fullName = admin ? PLATFORM_ADMIN_NAME : input.fullName.trim();
  const plan: PlanId = admin ? "enterprise" : "free";
  const role = admin ? "platform_owner" : "member";
  await db.execute({
    sql: `INSERT INTO users (id, email, password_hash, full_name, role, email_verified, plan, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, 0, ?, datetime('now'), datetime('now'))`,
    args: [id, email, passwordHash, fullName, role, plan],
  });
  await ensureUsageRow(id, plan);
  await db.execute({ sql: "UPDATE usage_counters SET plan = ? WHERE user_id = ?", args: [plan, id] });

  const code = generateOtpCode();
  const otpId = generateId("otp");
  const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await db.execute({
    sql: `INSERT INTO otps (id, email, code_hash, purpose, expires_at)
          VALUES (?, ?, ?, 'verify_email', ?)`,
    args: [otpId, email, hashToken(code), expires],
  });

  const mail = await sendEmail({
    to: email,
    subject: `${code} is your NEXUS verification code`,
    html: otpEmailHtml({
      code,
      fullName,
      purpose: "verify your email",
    }),
    text: `Your NEXUS verification code is ${code}. It expires in 10 minutes.`,
  });

  if (!mail.ok) console.error("[register] verification email was not delivered:", mail.error || mail.provider);
  return { ok: true, verificationEmailSent: mail.ok };
}

export async function requestEmailVerification(email: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await ensureSchema();
  const db = getDb();
  const normalized = email.trim().toLowerCase();
  const rows = await db.execute({
    sql: "SELECT full_name FROM users WHERE email = ? AND email_verified = 0 LIMIT 1",
    args: [normalized],
  });
  if (rows.rows.length === 0) return { ok: true };

  const fullName = rows.rows[0].full_name ? String(rows.rows[0].full_name) : undefined;
  const code = generateOtpCode();
  const otpId = generateId("otp");
  const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await db.execute({
    sql: `INSERT INTO otps (id, email, code_hash, purpose, expires_at)
          VALUES (?, ?, ?, 'verify_email', ?)`,
    args: [otpId, normalized, hashToken(code), expires],
  });
  const mail = await sendEmail({
    to: normalized,
    subject: "Your NEXUS email verification code",
    html: otpEmailHtml({ code, fullName, purpose: "verify your email address" }),
    text: `Your NEXUS verification code is ${code}. It expires in 10 minutes.`,
  });
  if (!mail.ok) return { ok: false, error: mail.error || "The verification email could not be delivered." };
  return { ok: true };
}

export async function verifyOtp(input: {
  email: string;
  code: string;
  purpose: "verify_email" | "login" | "reset_password";
}): Promise<{ ok: true; userId?: string } | { ok: false; error: string }> {
  await ensureSchema();
  const db = getDb();
  const email = input.email.trim().toLowerCase();
  const codeHash = hashToken(input.code.trim());

  const rows = await db.execute({
    sql: `SELECT id, expires_at, consumed_at FROM otps
          WHERE email = ? AND purpose = ? AND code_hash = ?
          ORDER BY created_at DESC LIMIT 1`,
    args: [email, input.purpose, codeHash],
  });
  const otp = rows.rows[0];
  if (!otp) return { ok: false, error: "Invalid or expired code." };
  if (otp.consumed_at) return { ok: false, error: "Code already used." };
  if (new Date(String(otp.expires_at)).getTime() < Date.now()) {
    return { ok: false, error: "Code expired. Request a new one." };
  }

  await db.execute({
    sql: "UPDATE otps SET consumed_at = datetime('now') WHERE id = ?",
    args: [otp.id],
  });

  if (input.purpose === "verify_email") {
    await db.execute({
      sql: "UPDATE users SET email_verified = 1, updated_at = datetime('now') WHERE email = ?",
      args: [email],
    });
  }

  const userRows = await db.execute({
    sql: "SELECT id FROM users WHERE email = ?",
    args: [email],
  });
  return { ok: true, userId: userRows.rows[0]?.id as string | undefined };
}

export async function createSession(userId: string): Promise<{ token: string }> {
  const db = getDb();
  const token = generateSessionToken();
  const id = generateId("ses");
  const expires = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  await db.execute({
    sql: `INSERT INTO sessions (id, user_id, token_hash, expires_at)
          VALUES (?, ?, ?, ?)`,
    args: [id, userId, hashToken(token), expires],
  });
  return { token };
}

export async function loginWithPassword(
  emailOrAdmin: string,
  password: string
): Promise<
  | { ok: true; token: string; user: PublicUser }
  | { ok: false; error: string }
> {
  await bootstrapAdmin();
  const db = getDb();
  let email = emailOrAdmin.trim().toLowerCase();

  if (email === "admin") email = PLATFORM_ADMIN_EMAIL;

  let rows = await db.execute({
    sql: "SELECT * FROM users WHERE email = ?",
    args: [email],
  });
  let row = rows.rows[0] as Record<string, unknown> | undefined;
  if (!row || !row.password_hash) {
    return { ok: false, error: "Invalid email or password." };
  }
  await syncAccountEntitlements(String(row.id), String(row.email));
  rows = await db.execute({
    sql: "SELECT * FROM users WHERE id = ?",
    args: [String(row.id)],
  });
  row = rows.rows[0] as Record<string, unknown> | undefined;
  if (!row) return { ok: false, error: "Invalid email or password." };

  if (!verifyPassword(password, String(row.password_hash))) {
    if (isPlatformAdmin({ email: String(row.email) }) && ADMIN_PASSWORD && password === ADMIN_PASSWORD) {
      // Optional deployment bootstrap password for the one canonical admin account.
    } else {
      return { ok: false, error: "Invalid email or password." };
    }
  }

  if (!row.email_verified) {
    return { ok: false, error: "Email not verified. Check your inbox for the code." };
  }

  const user = rowToUser(row);
  const session = await createSession(user.id);
  return { ok: true, token: session.token, user };
}

export async function getUserFromSessionToken(
  token: string | undefined
): Promise<PublicUser | null> {
  if (!token) return null;
  try {
    await ensureSchema();
    const db = getDb();
    const rows = await db.execute({
      sql: `SELECT u.* FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ? AND s.expires_at > datetime('now')`,
      args: [hashToken(token)],
    });
    let row = rows.rows[0] as Record<string, unknown> | undefined;
    if (!row) return null;
    await syncAccountEntitlements(String(row.id), String(row.email));
    const refreshed = await db.execute({
      sql: "SELECT * FROM users WHERE id = ?",
      args: [String(row.id)],
    });
    row = refreshed.rows[0] as Record<string, unknown> | undefined;
    if (!row) return null;
    return rowToUser(row);
  } catch {
    return null;
  }
}

export async function requestPasswordReset(
  email: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  await ensureSchema();
  const db = getDb();
  const normalized = email.trim().toLowerCase();
  const rows = await db.execute({
    sql: "SELECT id, full_name FROM users WHERE email = ?",
    args: [normalized],
  });
  if (rows.rows.length === 0) return { ok: true };

  const userId = String(rows.rows[0].id);
  const fullName = rows.rows[0].full_name
    ? String(rows.rows[0].full_name)
    : undefined;
  const raw = generateSessionToken();
  const id = generateId("pwr");
  const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  await db.execute({
    sql: `INSERT INTO password_resets (id, user_id, token_hash, expires_at)
          VALUES (?, ?, ?, ?)`,
    args: [id, userId, hashToken(raw), expires],
  });

  const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.NEXT_PUBLIC_APP_URL || "nexusai-three-mauve.vercel.app";
  const base = productionHost.startsWith("http") ? productionHost : `https://${productionHost}`;
  const cleanBase = base.endsWith("/") ? base.slice(0, -1) : base;
  const resetUrl = `${cleanBase}/auth/reset-password?token=${encodeURIComponent(raw)}`;
  const delivery = await sendEmail({
    to: normalized,
    subject: "Reset your NEXUS password",
    html: passwordResetEmailHtml({ fullName, resetUrl }),
    text: `Reset your password: ${resetUrl}`,
  });
  if (!delivery.ok) throw new Error(delivery.error || "Password reset email could not be delivered.");
  return { ok: true };
}

export async function resetPasswordWithToken(
  token: string,
  newPassword: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  await ensureSchema();
  const db = getDb();
  const rows = await db.execute({
    sql: `SELECT id, user_id, expires_at, used_at FROM password_resets
          WHERE token_hash = ? LIMIT 1`,
    args: [hashToken(token)],
  });
  const row = rows.rows[0];
  if (!row) return { ok: false, error: "Invalid or expired reset link." };
  if (row.used_at) return { ok: false, error: "Reset link already used." };
  if (new Date(String(row.expires_at)).getTime() < Date.now()) {
    return { ok: false, error: "Reset link expired." };
  }

  const hash = hashPassword(newPassword);
  await db.execute({
    sql: "UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?",
    args: [hash, row.user_id],
  });
  await db.execute({
    sql: "UPDATE password_resets SET used_at = datetime('now') WHERE id = ?",
    args: [row.id],
  });
  return { ok: true };
}
