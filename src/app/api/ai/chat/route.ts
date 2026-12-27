import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAgent, BUILTIN_AGENTS } from "@/lib/ai/agents";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { consumeUsage } from "@/lib/usage";
import { loadStoredKey } from "@/lib/ai/stored-keys";
import { generateId } from "@/lib/auth/crypto";
import { recordAiRequest } from "@/lib/ai/observability";
import { NEXUS_MODULES } from "@/lib/nexus/modules";

const providerSchema = z.enum(["auto", "xai", "groq", "openrouter", "openai", "anthropic", "gemini", "nvidia"]);
const bodySchema = z.object({
  messages: z.array(z.object({
    role: z.enum(["user", "assistant", "system"]),
    content: z.string().max(20_000),
  })).min(1).max(32),
  agentId: z.string().max(80).optional(),
  provider: providerSchema.optional(),
  // One-time BYOK remains supported for older clients. It is never stored or logged.
  apiKey: z.string().min(8).max(500).optional(),
  model: z.string().trim().max(120).optional(),
  useCase: z.string().trim().max(80).optional(),
});

type Msg = { role: "user" | "assistant" | "system"; content: string };
type Usage = Record<string, unknown>;
type AiResult = { content: string; provider: string; model: string; usage?: Usage; httpStatus: number; providerRequestId?: string };

const COMPAT: Record<string, { base: string; env: string[]; model: string }> = {
  xai: { base: "https://api.x.ai/v1", env: ["XAI_API_KEY", "GROK_API_KEY"], model: "grok-3" },
  groq: { base: "https://api.groq.com/openai/v1", env: ["GROQ_API_KEY"], model: "llama-3.3-70b-versatile" },
  openrouter: { base: "https://openrouter.ai/api/v1", env: ["OPENROUTER_API_KEY"], model: "google/gemini-3.8-flash" },
  openai: { base: "https://api.openai.com/v1", env: ["OPENAI_API_KEY"], model: "gpt-4o-mini" },
  nvidia: { base: "https://integrate.api.nvidia.com/v1", env: ["NVIDIA_API_KEY"], model: "meta/llama-3.1-70b-instruct" },
};

class ProviderCallError extends Error {
  constructor(message: string, readonly status: number, readonly provider: string) {
    super(message);
    this.name = "ProviderCallError";
  }
}

async function responseJson(res: Response): Promise<Record<string, unknown>> {
  return await res.json().catch(() => ({})) as Record<string, unknown>;
}

function safeError(value: unknown): string {
  const raw = value instanceof Error ? value.message : "AI provider request failed.";
  return raw
    .replace(/Bearer\s+[^\s]+/gi, "Bearer [redacted]")
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, "[redacted]")
    .replace(/xai-[A-Za-z0-9_-]{8,}/gi, "[redacted]")
    .replace(/gsk_[A-Za-z0-9_-]{8,}/g, "[redacted]")
    .replace(/AIza[A-Za-z0-9_-]{20,}/g, "[redacted]")
    .slice(0, 220);
}

async function openAICompat(baseUrl: string, apiKey: string, model: string, messages: Msg[], provider: string): Promise<AiResult> {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "https://nexusai.vercel.app",
      "X-Title": "NEXUS AI",
    },
    body: JSON.stringify({ model, messages, temperature: 0.6 }),
    cache: "no-store",
    signal: AbortSignal.timeout(60_000),
  });
  const data = await responseJson(res);
  if (!res.ok) {
    const error = data.error as Record<string, unknown> | undefined;
    const message = typeof error?.message === "string" ? error.message : `${provider} returned HTTP ${res.status}.`;
    throw new ProviderCallError(message, res.status, provider);
  }
  const choices = Array.isArray(data.choices) ? data.choices as Array<Record<string, unknown>> : [];
  const first = choices[0] || {};
  const message = (first.message || {}) as Record<string, unknown>;
  const content = typeof message.content === "string" ? message.content : "";
  return {
    content, provider, model, usage: data.usage as Usage | undefined, httpStatus: res.status,
    providerRequestId: provider === "openrouter" && typeof data.id === "string" ? data.id : undefined,
  };
}

async function callAnthropic(apiKey: string, model: string, system: string, messages: Msg[]): Promise<AiResult> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      system,
      messages: messages.filter((item) => item.role !== "system").map((item) => ({
        role: item.role === "assistant" ? "assistant" : "user",
        content: item.content,
      })),
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(60_000),
  });
  const data = await responseJson(res);
  if (!res.ok) {
    const error = data.error as Record<string, unknown> | undefined;
    throw new ProviderCallError(typeof error?.message === "string" ? error.message : `Anthropic returned HTTP ${res.status}.`, res.status, "anthropic");
  }
  const content = Array.isArray(data.content)
    ? data.content.map((part) => typeof (part as Record<string, unknown>).text === "string" ? String((part as Record<string, unknown>).text) : "").join("")
    : "";
  return { content, provider: "anthropic", model, usage: data.usage as Usage | undefined, httpStatus: res.status };
}

function normalizeGeminiModel(value: string) {
  const normalized = value.trim().replace(/^models\//, "");
  // Gemini 2.0 Flash is retired. Treat stale saved overrides as the current stable model.
  return /^gemini-2\.0-flash(?:-|$)/i.test(normalized) ? "gemini-3.8-flash" : (normalized || "gemini-3.8-flash");
}

async function callGemini(apiKey: string, model: string, system: string, messages: Msg[]): Promise<AiResult> {
  // Interactions API stateless history: user_input and model_output steps.
  // No conversation state is persisted by Google for this request.
  // This router receives role/content chat messages, not raw Interactions API steps.
  // Flatten the transcript into one user_input instead of fabricating model_output
  // steps: Gemini requires exact model-generated steps when continuing stateless history.
  const transcript = messages
    .filter((item) => item.role !== "system")
    .map((item) => (item.role === "assistant" ? "Assistant:" : "User:") + "\\n" + item.content)
    .join("\\n\\n");
  const input = [{ type: "user_input", content: transcript }];
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
      "Api-Revision": "2026-05-20",
    },
    body: JSON.stringify({
      model: normalizeGeminiModel(model),
      system_instruction: system,
      input,
      store: false,
      generation_config: { max_output_tokens: 2048 },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(60_000),
  });
  const data = await responseJson(res);
  if (!res.ok) {
    const error = data.error as Record<string, unknown> | undefined;
    throw new ProviderCallError(typeof error?.message === "string" ? error.message : "Gemini Interactions API returned HTTP " + res.status + ".", res.status, "gemini");
  }

  const outputText = typeof data.output_text === "string" ? data.output_text : "";
  const steps = Array.isArray(data.steps) ? data.steps as Array<Record<string, unknown>> : [];
  const content = outputText || steps
    .filter((step) => step.type === "model_output")
    .flatMap((step) => Array.isArray(step.content) ? step.content as Array<Record<string, unknown>> : [])
    .map((part) => typeof part.text === "string" ? part.text : "")
    .join("");
  if (!content.trim()) {
    throw new ProviderCallError("Gemini completed the request but returned no text output.", 502, "gemini");
  }
  const usageMeta = data.usage as Record<string, unknown> | undefined;
  const usage = usageMeta ? {
    prompt_tokens: Number(usageMeta.total_input_tokens || usageMeta.input_tokens || 0),
    completion_tokens: Number(usageMeta.total_output_tokens || usageMeta.output_tokens || 0),
    total_tokens: Number(usageMeta.total_tokens || 0),
  } : undefined;
  return { content, provider: "gemini", model: normalizeGeminiModel(model), usage, httpStatus: res.status };
}
function envKey(provider: string): string {
  if (provider === "anthropic") return process.env.ANTHROPIC_API_KEY || "";
  if (provider === "gemini") return process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY || "";
  for (const name of COMPAT[provider]?.env || []) if (process.env[name]) return process.env[name] as string;
  return "";
}

function tokenCount(value: unknown): number {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

function providerReportedUsage(usage?: Usage): boolean {
  if (!usage) return false;
  return tokenCount(usage.total_tokens) > 0 ||
    tokenCount(usage.prompt_tokens ?? usage.input_tokens) + tokenCount(usage.completion_tokens ?? usage.output_tokens) > 0;
}

function estimateTextTokens(text: string): number {
  return Math.max(0, Math.ceil(text.length / 4));
}

async function enrichOpenRouterUsage(apiKey: string, result: AiResult): Promise<AiResult> {
  if (result.provider !== "openrouter" || !result.providerRequestId) return result;
  const currentUsage = result.usage || {};
  // The synchronous chat response is the primary source. The generation endpoint is
  // a best-effort reconciliation path when OpenRouter has not returned its cost yet.
  if (typeof currentUsage.cost === "number") return result;
  try {
    const url = new URL("https://openrouter.ai/api/v1/generation");
    url.searchParams.set("id", result.providerRequestId);
    const response = await fetch(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return result;
    const body = await responseJson(response);
    const generation = (body.data || {}) as Record<string, unknown>;
    const nextUsage: Usage = { ...currentUsage };
    if (typeof generation.total_cost === "number" && Number.isFinite(generation.total_cost)) {
      nextUsage.cost = generation.total_cost;
    }
    const promptTokens = tokenCount(generation.native_tokens_prompt ?? generation.tokens_prompt);
    const completionTokens = tokenCount(generation.native_tokens_completion ?? generation.tokens_completion);
    if (promptTokens > 0 && tokenCount(nextUsage.prompt_tokens ?? nextUsage.input_tokens) === 0) {
      nextUsage.prompt_tokens = promptTokens;
    }
    if (completionTokens > 0 && tokenCount(nextUsage.completion_tokens ?? nextUsage.output_tokens) === 0) {
      nextUsage.completion_tokens = completionTokens;
    }
    if (tokenCount(nextUsage.total_tokens) === 0 && promptTokens + completionTokens > 0) {
      nextUsage.total_tokens = promptTokens + completionTokens;
    }
    return { ...result, usage: nextUsage };
  } catch {
    return result;
  }
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const requestId = generateId("req");
  let userId: string | null = null;
  let selectedProvider = "none";
  let selectedModel = "none";
  let selectedAgent: string | null = null;
  let feature = "AI workspace";

  try {
    const parsed = bodySchema.safeParse(await req.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid AI request body." }, { status: 400 });

    const { messages, agentId, provider: preferred, apiKey: oneTimeKey, model: modelOverride, useCase } = parsed.data;
    const featureKey = useCase?.trim().toLowerCase() || "";
    feature = NEXUS_MODULES.find((item) => item.id.toLowerCase() === featureKey || item.name.toLowerCase() === featureKey)?.name || "AI workspace";
    const agent = agentId ? getAgent(agentId) : BUILTIN_AGENTS[0];
    selectedAgent = agent?.id || null;
    const system = agent?.systemPrompt || "You are NEXUS. Answer clearly, accurately and briefly.";
    const full: Msg[] = [{ role: "system", content: system }, ...messages];
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) {
      return NextResponse.json({ error: "Sign in to use NEXUS AI. Your chat usage is tracked against your account." }, { status: 401 });
    }
    userId = user.id;

    const order = preferred && preferred !== "auto"
      ? [preferred]
      : ["gemini", "openrouter", "groq", "xai", "openai", "anthropic", "nvidia"];

    let chosen: { provider: string; key: string } | null = null;
    for (const candidate of order) {
      let key = "";
      if (oneTimeKey && (!preferred || preferred === "auto" || preferred === candidate)) key = oneTimeKey;
      if (!key && user) key = (await loadStoredKey(user.id, candidate)) || "";
      if (!key) key = envKey(candidate);
      if (key) { chosen = { provider: candidate, key }; break; }
    }

    if (!chosen) {
      if (userId) {
        await recordAiRequest({
          userId, provider: "none", model: "none", agentId: selectedAgent, feature,
          taskLabel: feature, status: "unconfigured", latencyMs: Date.now() - startedAt,
          requestId,
        });
      }
      return NextResponse.json({
        role: "assistant", configured: false, provider: "none", model: "none", requestId,
        content: "No AI provider is configured. Open Settings → API keys, verify and save a provider key, then retry. This message is not from a model.",
      });
    }

    const requestAllowance = await consumeUsage(user.id, "ai_requests", 1, user.role);
    if (!requestAllowance.ok) {
      return NextResponse.json({ error: requestAllowance.error, quotaExceeded: true }, { status: 429 });
    }

    selectedProvider = chosen.provider;
    const compatible = COMPAT[chosen.provider];
    selectedModel = chosen.provider === "gemini"
      ? normalizeGeminiModel(modelOverride || process.env.GEMINI_MODEL || "gemini-3.8-flash")
      : modelOverride || (chosen.provider === "anthropic"
        ? process.env.ANTHROPIC_MODEL || "claude-3-5-haiku-latest"
        : compatible?.model || "unknown");

    try {
      const result = chosen.provider === "anthropic"
        ? await callAnthropic(chosen.key, selectedModel, system, messages)
        : chosen.provider === "gemini"
          ? await callGemini(chosen.key, selectedModel, system, messages)
          : compatible
            ? await openAICompat(compatible.base, chosen.key, selectedModel, full, chosen.provider)
            : null;

      if (!result) throw new Error("This provider is not available in the current router.");
      const enrichedResult = await enrichOpenRouterUsage(chosen.key, result);
      const usageSource = providerReportedUsage(enrichedResult.usage) ? "provider" : "estimated";
      const inputTokens = usageSource === "provider"
        ? tokenCount(enrichedResult.usage?.prompt_tokens ?? enrichedResult.usage?.input_tokens)
        : estimateTextTokens(messages.filter((item) => item.role !== "system").map((item) => item.content).join("\n"));
      const outputTokens = usageSource === "provider"
        ? tokenCount(enrichedResult.usage?.completion_tokens ?? enrichedResult.usage?.output_tokens)
        : estimateTextTokens(enrichedResult.content);
      const totalTokens = usageSource === "provider"
        ? tokenCount(enrichedResult.usage?.total_tokens) || inputTokens + outputTokens
        : Math.max(1, inputTokens + outputTokens);
      const providerCost = typeof enrichedResult.usage?.cost === "number" && Number.isFinite(enrichedResult.usage.cost)
        ? Number(enrichedResult.usage.cost)
        : null;
      const costSource = providerCost === null ? "none" : result.provider === "openrouter" && result.providerRequestId && typeof result.usage?.cost !== "number"
        ? "generation_api"
        : "provider_response";

      const tokenAllowance = await consumeUsage(user.id, "ai_tokens", totalTokens, user.role);
      if (!tokenAllowance.ok) {
        await recordAiRequest({
          userId: user.id, provider: enrichedResult.provider, model: enrichedResult.model, agentId: selectedAgent,
          feature, taskLabel: feature, status: "error", httpStatus: enrichedResult.httpStatus,
          latencyMs: Date.now() - startedAt, inputTokens, outputTokens, totalTokens,
          usageSource, costUsd: providerCost, costSource, requestId,
          errorMessage: "AI token quota reached before the response could be delivered.",
        });
        return NextResponse.json({ error: tokenAllowance.error, quotaExceeded: true }, { status: 429 });
      }
      await recordAiRequest({
        userId: user.id, provider: enrichedResult.provider, model: enrichedResult.model, agentId: selectedAgent,
        feature, taskLabel: feature, status: "success", httpStatus: enrichedResult.httpStatus,
        latencyMs: Date.now() - startedAt, inputTokens, outputTokens, totalTokens,
        usageSource, costUsd: providerCost, costSource,
        providerRequestId: enrichedResult.providerRequestId, requestId,
      });

      return NextResponse.json({
        role: "assistant", configured: true, content: enrichedResult.content,
        provider: enrichedResult.provider, model: enrichedResult.model, agentId: selectedAgent,
        usage: enrichedResult.usage, tokensEstimated: usageSource === "estimated" ? totalTokens : null,
        usageSource, tokensObserved: totalTokens, costUsd: providerCost, costSource,
        providerRequestId: enrichedResult.providerRequestId || null, requestId,
      });
    } catch (error) {
      const status = error instanceof ProviderCallError ? error.status : 502;
      const errorProvider = error instanceof ProviderCallError ? error.provider : chosen.provider;
      const message = safeError(error);
      if (userId) {
        await recordAiRequest({
          userId, provider: errorProvider, model: selectedModel, agentId: selectedAgent,
          feature, taskLabel: feature, status: "error", httpStatus: status,
          latencyMs: Date.now() - startedAt, requestId,
          errorMessage: error instanceof ProviderCallError ? `${error.provider} request failed (HTTP ${error.status}).` : "Provider request could not be completed.",
        });
      }
      return NextResponse.json({ error: message, provider: errorProvider, model: selectedModel, requestId }, { status: 502 });
    }
  } catch (error) {
    const message = safeError(error);
    if (userId) {
      await recordAiRequest({
        userId, provider: selectedProvider, model: selectedModel, agentId: selectedAgent,
        feature, taskLabel: feature, status: "error", latencyMs: Date.now() - startedAt,
        requestId, errorMessage: "AI request could not be completed.",
      });
    }
    return NextResponse.json({ error: message, requestId }, { status: 400 });
  }
}
