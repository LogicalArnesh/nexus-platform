import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { getDb, ensureSchema } from "@/lib/db";
import { generateId } from "@/lib/auth/crypto";

export async function GET(req: NextRequest) {
  const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await ensureSchema();
  const db = getDb();
  try {
    const rows = await db.execute({
      sql: `SELECT u.id, u.email, u.full_name, COALESCE(m.role, u.role) as role
            FROM users u
            LEFT JOIN memberships m ON m.user_id = u.id
            ORDER BY u.created_at DESC LIMIT 100`,
      args: [],
    });
    return NextResponse.json({ members: rows.rows });
  } catch (e) {
    return NextResponse.json({ members: [], error: e instanceof Error ? e.message : "Failed" });
  }
}

const postSchema = z.object({
  email: z.string().email(),
  role: z.enum(["admin", "manager", "gate_staff", "member", "viewer"]),
});

export async function POST(req: NextRequest) {
  const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = postSchema.safeParse(await req.json());
  if (!body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  await ensureSchema();
  const db = getDb();
  const email = body.data.email.trim().toLowerCase();
  let userId: string;
  const existing = await db.execute({ sql: "SELECT id FROM users WHERE email = ?", args: [email] });
  if (existing.rows[0]) {
    userId = String(existing.rows[0].id);
    await db.execute({
      sql: "UPDATE users SET role = ?, updated_at = datetime('now') WHERE id = ?",
      args: [body.data.role, userId],
    });
  } else {
    userId = generateId("usr");
    await db.execute({
      sql: `INSERT INTO users (id, email, full_name, role, email_verified, plan)
            VALUES (?, ?, ?, ?, 0, 'free')`,
      args: [userId, email, email.split("@")[0], body.data.role],
    });
  }
  return NextResponse.json({ ok: true, userId, role: body.data.role });
}
