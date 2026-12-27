import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromSessionToken, requestPasswordReset } from "@/lib/auth/service";
import { getDb, ensureSchema } from "@/lib/db";
import { generateId } from "@/lib/auth/crypto";
import { ensureUsageRow } from "@/lib/usage";
import { isPlatformAdmin } from "@/lib/auth/roles";

const postSchema = z.object({
  email: z.string().email(),
  role: z.enum(["admin", "manager", "gate_staff", "member", "viewer"]),
});

function canManageTeam(user: { email: string }) {
  return isPlatformAdmin(user);
}

export async function GET(req: NextRequest) {
  const actor = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageTeam(actor)) {
    return NextResponse.json({ error: "Only platform owners and admins can view team records." }, { status: 403 });
  }

  try {
    await ensureSchema();
    const rows = await getDb().execute({
      sql: "SELECT id, email, full_name, role, email_verified, created_at FROM users ORDER BY created_at DESC LIMIT 100",
      args: [],
    });
    return NextResponse.json({ members: rows.rows }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("[team GET]", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load team." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const actor = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageTeam(actor)) {
    return NextResponse.json({ error: "Only platform owners and admins can manage team roles." }, { status: 403 });
  }

  const parsed = postSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email and team role." }, { status: 400 });
  if (parsed.data.role === "admin") {
    return NextResponse.json({ error: "Global administrator access is reserved for the configured platform owner account." }, { status: 403 });
  }

  try {
    await ensureSchema();
    const db = getDb();
    const email = parsed.data.email.trim().toLowerCase();
    const existing = await db.execute({
      sql: "SELECT id, password_hash FROM users WHERE email = ? LIMIT 1",
      args: [email],
    });

    let userId: string;
    let invitationSent = false;
    if (existing.rows[0]) {
      userId = String(existing.rows[0].id);
      const needsPasswordSetup = !existing.rows[0].password_hash;
      await db.execute({
        sql: "UPDATE users SET role = ?, email_verified = CASE WHEN ? = 1 THEN 1 ELSE email_verified END, updated_at = datetime('now') WHERE id = ?",
        args: [parsed.data.role, needsPasswordSetup ? 1 : 0, userId],
      });
      if (needsPasswordSetup) {
        await ensureUsageRow(userId, "free");
        const mail = await requestPasswordReset(email);
        if (!mail.ok) {
          return NextResponse.json({ error: "The role was saved, but the password-setup email was not accepted. Retry the invite." }, { status: 502 });
        }
        invitationSent = true;
      }
    } else {
      userId = generateId("usr");
      await db.execute({
        sql: "INSERT INTO users (id, email, full_name, role, email_verified, plan, created_at, updated_at) VALUES (?, ?, ?, ?, 1, 'free', datetime('now'), datetime('now'))",
        args: [userId, email, email.split("@")[0], parsed.data.role],
      });
      await ensureUsageRow(userId, "free");
      const mail = await requestPasswordReset(email);
      if (!mail.ok) {
        return NextResponse.json({ error: "The team account was created, but its password-setup email was not accepted. Retry the invite." }, { status: 502 });
      }
      invitationSent = true;
    }

    return NextResponse.json({
      ok: true,
      userId,
      role: parsed.data.role,
      invitationSent,
      message: invitationSent ? "Team account created. A secure password-setup email was accepted by the mail provider." : "Existing account role updated.",
    });
  } catch (error) {
    console.error("[team POST]", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not add team member." }, { status: 500 });
  }
}
