import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { getDb } from "@/lib/db";
import { encryptSecret } from "@/lib/auth/secrets";
import { generateId } from "@/lib/auth/crypto";
import { ensureKeyTable } from "@/lib/ai/stored-keys";

const PROVIDERS = [
  "xai",
  "groq",
  "openrouter",
  "openai",
  "anthropic",
  "gemini",
  "nvidia",
] as const;

const putSchema = z.object({
  provider: z.enum(PROVIDERS),
  apiKey: z.string().min(8).max(500),
  label: z.string().max(80).optional(),
});

export async function GET(req: NextRequest) {
  const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await ensureKeyTable();
  const db = getDb();
  const rows = await db.execute({
    sql: `SELECT id, provider, label, created_at, last_used_at FROM user_api_keys WHERE user_id = ?`,
    args: [user.id],
  });
  return NextResponse.json({
    keys: rows.rows.map((r) => ({
      id: r.id,
      provider: r.provider,
      label: r.label,
      createdAt: r.created_at,
      lastUsedAt: r.last_used_at,
      configured: true,
    })),
    providers: PROVIDERS,
  });
}

export async function PUT(req: NextRequest) {
  const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = putSchema.safeParse(await req.json());
  if (!body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  await ensureKeyTable();
  const db = getDb();
  const cipher = encryptSecret(body.data.apiKey.trim());
  const id = generateId("key");

  await db.execute({
    sql: `INSERT INTO user_api_keys (id, user_id, provider, label, key_cipher)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(user_id, provider) DO UPDATE SET
            key_cipher = excluded.key_cipher,
            label = excluded.label`,
    args: [id, user.id, body.data.provider, body.data.label || body.data.provider, cipher],
  });

  return NextResponse.json({ ok: true, provider: body.data.provider });
}

export async function DELETE(req: NextRequest) {
  const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const provider = req.nextUrl.searchParams.get("provider");
  if (!provider) return NextResponse.json({ error: "provider required" }, { status: 400 });
  await ensureKeyTable();
  const db = getDb();
  await db.execute({
    sql: `DELETE FROM user_api_keys WHERE user_id = ? AND provider = ?`,
    args: [user.id, provider],
  });
  return NextResponse.json({ ok: true });
}
