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
  label: z.string().trim().min(1).max(80),
  makeDefault: z.boolean().optional(),
});
const defaultSchema = z.object({ id: z.string().min(4).max(100) });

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
    const rows = await getDb().execute({
      sql: `SELECT id, provider, label, created_at, last_used_at, is_default
            FROM user_api_keys WHERE user_id = ?
            ORDER BY provider ASC, is_default DESC, created_at ASC`,
      args: [user.id],
    });
    return noStore({
      keys: rows.rows.map((row) => ({
        id: String(row.id),
        provider: String(row.provider),
        label: row.label == null ? String(row.provider) : String(row.label),
        createdAt: row.created_at == null ? undefined : String(row.created_at),
        lastUsedAt: row.last_used_at == null ? null : String(row.last_used_at),
        isDefault: Number(row.is_default) === 1,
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
    if (!parsed.success) {
      return noStore({ error: "Choose a provider, add a label, and enter a valid API key." }, 400);
    }

    const { provider, apiKey, label, makeDefault } = parsed.data;
    const health = await validateProviderKey(provider as ProviderId, apiKey);
    await recordProviderCheck({
      userId: user.id,
      provider,
      ok: health.ok,
      latencyMs: health.latencyMs,
      message: health.message,
      metadata: { modelCount: health.modelCount, quota: health.quota },
    });
    if (!health.ok) return noStore({ error: health.message, health }, 422);

    await ensureKeyTable();
    const db = getDb();
    const existingDefault = await db.execute({
      sql: "SELECT id FROM user_api_keys WHERE user_id = ? AND provider = ? AND is_default = 1 LIMIT 1",
      args: [user.id, provider],
    });
    const shouldBeDefault = makeDefault === true || existingDefault.rows.length === 0;
    if (shouldBeDefault) {
      await db.execute({
        sql: "UPDATE user_api_keys SET is_default = 0 WHERE user_id = ? AND provider = ?",
        args: [user.id, provider],
      });
    }

    const id = generateId("key");
    await db.execute({
      sql: `INSERT INTO user_api_keys (id, user_id, provider, label, key_cipher, is_default)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [id, user.id, provider, label, encryptSecret(apiKey), shouldBeDefault ? 1 : 0],
    });
    return noStore({ ok: true, id, provider, label, isDefault: shouldBeDefault, health });
  } catch (error) {
    console.error("[api/user/keys PUT]", error);
    return noStore({ error: error instanceof Error ? error.message : "Could not save provider key." }, 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await signedIn(req);
    if (!user) return noStore({ error: "Unauthorized" }, 401);
    const parsed = defaultSchema.safeParse(await req.json());
    if (!parsed.success) return noStore({ error: "Choose a valid saved key." }, 400);

    await ensureKeyTable();
    const db = getDb();
    const selected = await db.execute({
      sql: "SELECT id, provider FROM user_api_keys WHERE id = ? AND user_id = ? LIMIT 1",
      args: [parsed.data.id, user.id],
    });
    const row = selected.rows[0];
    if (!row) return noStore({ error: "That saved key was not found." }, 404);

    await db.execute({
      sql: "UPDATE user_api_keys SET is_default = 0 WHERE user_id = ? AND provider = ?",
      args: [user.id, String(row.provider)],
    });
    await db.execute({
      sql: "UPDATE user_api_keys SET is_default = 1 WHERE user_id = ? AND id = ?",
      args: [user.id, String(row.id)],
    });
    return noStore({ ok: true, id: String(row.id), provider: String(row.provider) });
  } catch (error) {
    console.error("[api/user/keys PATCH]", error);
    return noStore({ error: "Could not change the active provider key." }, 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await signedIn(req);
    if (!user) return noStore({ error: "Unauthorized" }, 401);
    await ensureKeyTable();
    const db = getDb();
    const id = req.nextUrl.searchParams.get("id");

    if (id) {
      const found = await db.execute({
        sql: "SELECT provider, is_default FROM user_api_keys WHERE id = ? AND user_id = ? LIMIT 1",
        args: [id, user.id],
      });
      const row = found.rows[0];
      if (!row) return noStore({ error: "Saved key not found." }, 404);
      const provider = String(row.provider);
      await db.execute({
        sql: "DELETE FROM user_api_keys WHERE id = ? AND user_id = ?",
        args: [id, user.id],
      });
      if (Number(row.is_default) === 1) {
        await db.execute({
          sql: `UPDATE user_api_keys SET is_default = 1
                WHERE id = (
                  SELECT id FROM user_api_keys WHERE user_id = ? AND provider = ?
                  ORDER BY created_at DESC, id DESC LIMIT 1
                )`,
          args: [user.id, provider],
        });
      }
      return noStore({ ok: true, id, provider });
    }

    const parsed = providerSchema.safeParse(req.nextUrl.searchParams.get("provider"));
    if (!parsed.success) return noStore({ error: "Choose a saved key to remove." }, 400);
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
