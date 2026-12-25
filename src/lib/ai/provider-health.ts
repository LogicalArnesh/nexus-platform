export type ProviderId = "xai" | "groq" | "openrouter" | "openai" | "anthropic" | "gemini" | "nvidia";

export type ProviderHealth = {
  ok: boolean;
  provider: ProviderId;
  message: string;
  latencyMs: number;
  checkedAt: string;
  modelCount: number | null;
  quota: {
    available: boolean;
    source: string;
    unit?: string;
    used?: number | null;
    limit?: number | null;
    remaining?: number | null;
    accountCredits?: number | null;
    accountUsage?: number | null;
    accountRemaining?: number | null;
    reset?: string | null;
    usageDaily?: number | null;
    usageWeekly?: number | null;
    usageMonthly?: number | null;
    byokUsage?: number | null;
    byokUsageDaily?: number | null;
    byokUsageWeekly?: number | null;
    byokUsageMonthly?: number | null;
    includeByokInLimit?: boolean | null;
    effectiveBudget?: unknown;
    budgets?: unknown;
    freeModelDailyRequests?: { used: number | null; limit: number | null; remaining: number | null } | null;
    note?: string;
  };
};

const COMPAT: Record<Exclude<ProviderId, "anthropic" | "gemini" | "openrouter">, string> = {
  xai: "https://api.x.ai/v1/models",
  groq: "https://api.groq.com/openai/v1/models",
  openai: "https://api.openai.com/v1/models",
  nvidia: "https://integrate.api.nvidia.com/v1/models",
};

async function readJson(res: Response): Promise<Record<string, any>> {
  return await res.json().catch(() => ({})) as Record<string, any>;
}

function providerMessage(status: number, data: Record<string, any>): string {
  if (status === 401) return "The provider rejected this key. Check that it is active and copied correctly.";
  if (status === 403) return "The key is recognized but does not have permission for this endpoint.";
  if (status === 429) return "The key is valid, but the provider is rate-limiting this health check. Try again later.";
  if (status >= 500) return "The provider is temporarily unavailable.";
  const message = data?.error?.message || data?.message;
  return typeof message === "string" ? message.replace(/Bearer\s+[^\s]+/gi, "Bearer [redacted]").slice(0, 160) : `Provider returned HTTP ${status}.`;
}

export async function validateProviderKey(provider: ProviderId, apiKey: string): Promise<ProviderHealth> {
  const started = Date.now();
  const checkedAt = new Date().toISOString();
  const headers: Record<string, string> = { Accept: "application/json" };
  let endpoint = "";
  let init: RequestInit = { method: "GET", headers, cache: "no-store", signal: AbortSignal.timeout(9000) };
  const reportingNotes: Record<ProviderId, string> = {
    openrouter: "OpenRouter key metadata reports issuer-side spend windows and key caps. Account credits are a separate management-permission endpoint. Per-call cost is taken from usage.cost or reconciled from the generation record.",
    openai: "This inference key can return exact per-response token counts. Organization-wide usage and cost reports require a separate OpenAI Admin API key; NEXUS does not infer account billing from token estimates.",
    anthropic: "This inference key can return exact per-response token usage. Organization-wide usage and cost analytics require an Anthropic organization Admin/Analytics credential; standard inference keys cannot access those reports.",
    gemini: "Gemini returns per-response usageMetadata when available. An account-wide remaining-quota value is not exposed by the standard Generative Language API key endpoint.",
    groq: "Groq request responses may report exact per-call token usage. This key's model-list endpoint does not expose account-wide spend or remaining balance.",
    xai: "xAI request responses may report exact per-call token usage. This key's model-list endpoint does not expose account-wide spend or remaining balance.",
    nvidia: "NVIDIA NIM request responses may report exact per-call token usage. This key's model-list endpoint does not expose account-wide spend or remaining balance.",
  };
  let quota: ProviderHealth["quota"] = {
    available: false,
    source: "Provider issuer API",
    note: reportingNotes[provider],
  };

  if (provider === "openrouter") {
    endpoint = "https://openrouter.ai/api/v1/key";
    headers.Authorization = `Bearer ${apiKey}`;
  } else if (provider === "anthropic") {
    endpoint = "https://api.anthropic.com/v1/models?limit=1";
    headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
  } else if (provider === "gemini") {
    endpoint = `https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=${encodeURIComponent(apiKey)}`;
  } else {
    endpoint = COMPAT[provider];
    headers.Authorization = `Bearer ${apiKey}`;
  }

  try {
    const res = await fetch(endpoint, init);
    const body = await readJson(res);
    const latencyMs = Date.now() - started;
    if (!res.ok) {
      return {
        ok: false, provider, message: providerMessage(res.status, body), latencyMs, checkedAt,
        modelCount: null, quota,
      };
    }

    let modelCount: number | null = null;
    if (provider === "openrouter") {
      const data = body.data || {};
      const numeric = (value: unknown): number | null =>
        typeof value === "number" && Number.isFinite(value) ? value : null;
      const freeRequests = data.free_model_daily_requests && typeof data.free_model_daily_requests === "object"
        ? data.free_model_daily_requests as Record<string, unknown>
        : null;
      const used = numeric(data.usage);
      const limit = numeric(data.limit);
      const remaining = numeric(data.limit_remaining);
      const usageDaily = numeric(data.usage_daily);
      const usageWeekly = numeric(data.usage_weekly);
      const usageMonthly = numeric(data.usage_monthly);
      const byokUsage = numeric(data.byok_usage);
      const byokUsageDaily = numeric(data.byok_usage_daily);
      const byokUsageWeekly = numeric(data.byok_usage_weekly);
      const byokUsageMonthly = numeric(data.byok_usage_monthly);
      const freeModelDailyRequests = freeRequests ? {
        used: numeric(freeRequests.used),
        limit: numeric(freeRequests.limit),
        remaining: numeric(freeRequests.remaining),
      } : null;
      quota = {
        available: [used, limit, remaining, usageDaily, usageWeekly, usageMonthly].some((value) => value !== null),
        source: "OpenRouter key metadata API",
        unit: "USD",
        used, limit, remaining,
        reset: typeof data.limit_reset === "string" ? data.limit_reset : null,
        usageDaily, usageWeekly, usageMonthly,
        byokUsage, byokUsageDaily, byokUsageWeekly, byokUsageMonthly,
        includeByokInLimit: typeof data.include_byok_in_limit === "boolean" ? data.include_byok_in_limit : null,
        effectiveBudget: data.effective_budget ?? null,
        budgets: data.budgets ?? null,
        freeModelDailyRequests,
        note: "OpenRouter reports key-scoped spend windows, key cap, configured budgets and free-model request counters. The key cap is not the account credit balance.",
      };
      // The account-wide credits endpoint requires an account-level management credential.
      const creditRes = await fetch("https://openrouter.ai/api/v1/credits", {
        headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
        cache: "no-store", signal: AbortSignal.timeout(5000),
      }).catch(() => null);
      if (creditRes?.ok) {
        const creditBody = await readJson(creditRes);
        const credits = creditBody.data || {};
        const totalCredits = typeof credits.total_credits === "number" ? credits.total_credits : null;
        const totalUsage = typeof credits.total_usage === "number" ? credits.total_usage : null;
        quota = {
          ...quota,
          available: quota.available || totalCredits !== null || totalUsage !== null,
          accountCredits: totalCredits,
          accountUsage: totalUsage,
          accountRemaining: totalCredits !== null && totalUsage !== null ? Math.max(0, totalCredits - totalUsage) : null,
          note: "Includes account-wide credit totals because this key has permission. Key-scoped spend and account balance are separate measurements.",
        };
      }
    } else if (provider === "gemini") {
      modelCount = Array.isArray(body.models) ? body.models.length : null;
    } else {
      modelCount = Array.isArray(body.data) ? body.data.length : Array.isArray(body.models) ? body.models.length : null;
    }

    return {
      ok: true, provider,
      message: provider === "openrouter" ? "Key authenticated. Key metadata was retrieved." : "Key authenticated. The provider model endpoint responded successfully.",
      latencyMs, checkedAt, modelCount, quota,
    };
  } catch (error) {
    const latencyMs = Date.now() - started;
    const timeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return {
      ok: false, provider,
      message: timeout ? "The provider health check timed out." : "Could not reach the provider. Check connectivity and retry.",
      latencyMs, checkedAt, modelCount: null, quota,
    };
  }
}
