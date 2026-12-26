import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { ensureKeyTable } from "@/lib/ai/stored-keys";
import { getDb } from "@/lib/db";
import { decryptSecret } from "@/lib/auth/secrets";
import { recordProviderCheck } from "@/lib/ai/observability";
import { validateProviderKey, type ProviderId } from "@/lib/ai/provider-health";

const providers = ["xai", "groq", "openrouter", "openai", "anthropic", "gemini", "nvidia"] as const;
const schema = z.object({
  provider: z.enum(providers),
  apiKey: z.string().trim().min(8).max(500).optional(),
  keyId: z.string().min(4).max(100).optional(),
});
const envNames: Record<(typeof providers)[number], string[]> = {
  xai: ["XAI_API_KEY", "GROK_API_KEY"],
  groq: ["GROQ_API_KEY"],
  openrouter: ["OPENROUTER_API_KEY"],
  openai: ["OPENAI_API_KEY"],
  anthropic: ["ANTHROPIC_API_KEY"],
  gemini: ["GEMINI_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY"],
  nvidia: ["NVIDIA_API_KEY"],
};

function noStore(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, private" } });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return noStore({ error: "Unauthorized" }, 401);
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return noStore({ error: "Choose a provider and enter a valid API key." }, 400);
    const { provider, keyId } = parsed.data;
    let apiKey = parsed.data.apiKey;

    if (!apiKey) {
      await ensureKeyTable();
      const stored = keyId
        ? await getDb().execute({
            sql: "SELECT key_cipher FROM user_api_keys WHERE user_id = ? AND provider = ? AND id = ? LIMIT 1",
            args: [user.id, provider, keyId],
          })
        : await getDb().execute({
            sql: `SELECT key_cipher FROM user_api_keys
                  WHERE user_id = ? AND provider = ?
                  ORDER BY is_default DESC, created_at DESC LIMIT 1`,
            args: [user.id, provider],
          });
      const cipher = stored.rows[0]?.key_cipher;
      if (keyId && !cipher) return noStore({ error: "Saved key not found." }, 404);
      if (cipher) {
        try { apiKey = decryptSecret(String(cipher)); }
        catch { return noStore({ error: "Could not decrypt this saved key. Remove it and add it again." }, 500); }
      }
    }

    if (!apiKey) {
      for (const name of envNames[provider]) {
        if (process.env[name]?.trim()) { apiKey = process.env[name]!.trim(); break; }
      }
    }
    if (!apiKey) return noStore({ error: `No ${provider} key is configured for this account or server.` }, 404);

    const health = await validateProviderKey(provider as ProviderId, apiKey);
    await recordProviderCheck({
      userId: user.id,
      provider,
      ok: health.ok,
      latencyMs: health.latencyMs,
      message: health.message,
      metadata: { modelCount: health.modelCount, quota: health.quota },
    });
    return noStore({ ok: health.ok, health }, health.ok ? 200 : 422);
  } catch (error) {
    console.error("[api/user/keys/check]", error);
    return noStore({ error: "Could not complete provider health check." }, 500);
  }
}
