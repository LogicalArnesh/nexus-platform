import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { encryptSecret } from "@/lib/auth/secrets";
import { generateId } from "@/lib/auth/crypto";
import { ensureKeyTable } from "@/lib/ai/stored-keys";
import { getDb } from "@/lib/db";
import { recordProviderCheck } from "@/lib/ai/observability";
import { validateProviderKey, type ProviderId } from "@/lib/ai/provider-health";

const PROVIDERS = ["xai", "groq", "openrouter", "openai", "anthropic", "gemini", "nvidia"] as const;
const providerSchema = z.enum(PROVIDERS);
const putSchema = z.object({
  provider: providerSchema,
  apiKey: z.string().trim().min(8).max(500),
  label: z.string().trim().max(80).optional(),
});

function noStore(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, private" } });
}

async function signedIn(req: NextRequest) {
  return getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
}

export async function GET(req: NextRequest) {
  try {
    const user = await signedIn(req);
    if (!user) return noStore({ error: "Unauthorized" }, 401);
    await ensureKeyTable();
    const db = getDb();
    const rows = await db.execute({
      sql: `SELECT id, provider, label, created_at, last_used_at
            FROM user_api_keys WHERE user_id = ? ORDER BY provider ASC`,
      args: [user.id],
    });
    return noStore({
      keys: rows.rows.map((row) => ({
        id: String(row.id),
        provider: String(row.provider),
        label: row.label == null ? null : String(row.label),
        createdAt: row.created_at == null ? undefined : String(row.created_at),
        lastUsedAt: row.last_used_at == null ? null : String(row.last_used_at),
        configured: true,
      })),
      providers: PROVIDERS,
    });
  } catch (error) {
    console.error("[api/user/keys GET]", error);
    return noStore({ error: "Could not load provider keys." }, 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await signedIn(req);
    if (!user) return noStore({ error: "Unauthorized" }, 401);
    const parsed = putSchema.safeParse(await req.json());
    if (!parsed.success) return noStore({ error: "Choose a provider and enter a valid API key." }, 400);

    const { provider, apiKey, label } = parsed.data;
    const health = await validateProviderKey(provider as ProviderId, apiKey);
    await recordProviderCheck({
      userId: user.id,
      provider,
      ok: health.ok,
      latencyMs: health.latencyMs,
      message: health.message,
      metadata: { modelCount: health.modelCount, quota: health.quota },
    });

    // Never persist a credential that failed its provider metadata check.
    if (!health.ok) return noStore({ error: health.message, health }, 422);

    await ensureKeyTable();
    const db = getDb();
    const cipher = encryptSecret(apiKey);
    const id = generateId("key");
    await db.execute({
      sql: `INSERT INTO user_api_keys (id, user_id, provider, label, key_cipher)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(user_id, provider) DO UPDATE SET
              label = excluded.label,
              key_cipher = excluded.key_cipher`,
      args: [id, user.id, provider, label || provider, cipher],
    });

    return noStore({ ok: true, provider, health });
  } catch (error) {
    console.error("[api/user/keys PUT]", error);
    return noStore({ error: error instanceof Error ? error.message : "Could not save provider key." }, 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await signedIn(req);
    if (!user) return noStore({ error: "Unauthorized" }, 401);
    const parsed = providerSchema.safeParse(req.nextUrl.searchParams.get("provider"));
    if (!parsed.success) return noStore({ error: "Choose a valid provider." }, 400);
    await ensureKeyTable();
    const db = getDb();
    await db.execute({
      sql: "DELETE FROM user_api_keys WHERE user_id = ? AND provider = ?",
      args: [user.id, parsed.data],
    });
    return noStore({ ok: true, provider: parsed.data });
  } catch (error) {
    console.error("[api/user/keys DELETE]", error);
    return noStore({ error: "Could not remove provider key." }, 500);
  }
}
