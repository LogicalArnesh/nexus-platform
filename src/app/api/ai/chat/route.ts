import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAgent, BUILTIN_AGENTS } from "@/lib/ai/agents";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { consumeUsage } from "@/lib/usage";
import { loadStoredKey } from "@/lib/ai/stored-keys";

const bodySchema = z.object({
  messages: z.array(z.object({
    role: z.enum(["user", "assistant", "system"]),
    content: z.string(),
  })).min(1),
  agentId: z.string().optional(),
  provider: z.enum(["auto", "xai", "groq", "openrouter", "openai", "anthropic", "gemini", "nvidia"]).optional(),
  apiKey: z.string().optional(),
  model: z.string().optional(),
});

type Msg = { role: string; content: string };

const COMPAT: Record<string, { base: string; env: string[]; model: string }> = {
  xai: { base: "https://api.x.ai/v1", env: ["XAI_API_KEY", "GROK_API_KEY"], model: "grok-3" },
  groq: { base: "https://api.groq.com/openai/v1", env: ["GROQ_API_KEY"], model: "llama-3.3-70b-versatile" },
  openrouter: { base: "https://openrouter.ai/api/v1", env: ["OPENROUTER_API_KEY"], model: "google/gemini-2.0-flash-001" },
  openai: { base: "https://api.openai.com/v1", env: ["OPENAI_API_KEY"], model: "gpt-4o-mini" },
  nvidia: { base: "https://integrate.api.nvidia.com/v1", env: ["NVIDIA_API_KEY"], model: "meta/llama-3.1-70b-instruct" },
};

async function openAICompat(baseUrl: string, apiKey: string, model: string, messages: Msg[], provider: string) {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "https://nexusai.vercel.app",
      "X-Title": "NEXUS AI",
    },
    body: JSON.stringify({ model, messages, temperature: 0.6 }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `${provider} error (${res.status})`);
  return { content: data.choices?.[0]?.message?.content ?? "", provider, model, usage: data.usage as Record<string, number> | undefined };
}

async function callAnthropic(apiKey: string, model: string, system: string, messages: Msg[]) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      system,
      messages: messages.filter((m) => m.role !== "system").map((m) => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: m.content,
      })),
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || "Anthropic error");
  const content = Array.isArray(data.content)
    ? data.content.map((c: { text?: string }) => c.text || "").join("")
    : "";
  return { content, provider: "anthropic", model, usage: data.usage as Record<string, number> | undefined };
}

async function callGemini(apiKey: string, model: string, system: string, messages: Msg[]) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const contents = messages.filter((m) => m.role !== "system").map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || "Gemini error");
  const content =
    data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("") || "";
  const usage = data.usageMetadata
    ? {
        prompt_tokens: Number(data.usageMetadata.promptTokenCount || 0),
        completion_tokens: Number(data.usageMetadata.candidatesTokenCount || 0),
        total_tokens: Number(data.usageMetadata.totalTokenCount || 0),
      }
    : undefined;
  return { content, provider: "gemini", model, usage };
}

function envKey(provider: string): string {
  if (provider === "anthropic") return process.env.ANTHROPIC_API_KEY || "";
  if (provider === "gemini") return process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY || "";
  for (const name of COMPAT[provider]?.env || []) {
    if (process.env[name]) return process.env[name] as string;
  }
  return "";
}

function estimateTokens(messages: Msg[], reply: string, usage?: Record<string, number>) {
  if (usage) {
    const t =
      Number(usage.total_tokens || 0) ||
      Number(usage.prompt_tokens || usage.input_tokens || 0) +
        Number(usage.completion_tokens || usage.output_tokens || 0);
    if (t > 0) return t;
  }
  const textLen = messages.reduce((s, m) => s + m.content.length, 0) + (reply?.length || 0);
  return Math.max(1, Math.ceil(textLen / 4));
}

export async function POST(req: NextRequest) {
  try {
    const parsed = bodySchema.safeParse(await req.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    const { messages, agentId, provider: preferred, apiKey: byok, model: modelOverride } = parsed.data;
    const agent = agentId ? getAgent(agentId) : BUILTIN_AGENTS[0];
    const system = agent?.systemPrompt || "You are NEXUS. Answer clearly and briefly.";
    const full: Msg[] = [{ role: "system", content: system }, ...messages];
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);

    const order =
      preferred && preferred !== "auto"
        ? [preferred]
        : ["gemini", "openrouter", "groq", "xai", "openai", "anthropic", "nvidia"];

    let chosen: { provider: string; key: string } | null = null;
    for (const provider of order) {
      let key = "";
      if (byok && (!preferred || preferred === "auto" || preferred === provider)) key = byok;
      if (!key && user) key = (await loadStoredKey(user.id, provider)) || "";
      if (!key) key = envKey(provider);
      if (key) {
        chosen = { provider, key };
        break;
      }
    }

    if (!chosen) {
      return NextResponse.json({
        role: "assistant",
        configured: false,
        provider: "none",
        content:
          "No AI provider is configured. Open Oracle Chamber or Settings \u2192 API keys, save a Google Gemini or OpenRouter key, then ask again. This reply is not from a model.",
      });
    }

    const run = async () => {
      if (chosen!.provider === "anthropic") {
        return callAnthropic(
          chosen!.key,
          modelOverride || process.env.ANTHROPIC_MODEL || "claude-3-5-haiku-latest",
          system,
          messages
        );
      }
      if (chosen!.provider === "gemini") {
        return callGemini(
          chosen!.key,
          modelOverride || process.env.GEMINI_MODEL || "gemini-2.0-flash",
          system,
          messages
        );
      }
      const c = COMPAT[chosen!.provider];
      return openAICompat(c.base, chosen!.key, modelOverride || c.model, full, chosen!.provider);
    };

    try {
      const result = await run();
      const tokens = estimateTokens(messages, result.content, result.usage);
      if (user) {
        try {
          await consumeUsage(user.id, "ai_requests", 1, user.role);
          await consumeUsage(user.id, "ai_tokens", tokens, user.role);
        } catch {
          /* quota bookkeeping must not hide the answer */
        }
      }
      return NextResponse.json({
        role: "assistant",
        configured: true,
        content: result.content,
        provider: result.provider,
        model: result.model,
        agentId: agent?.id,
        usage: result.usage,
        tokensEstimated: tokens,
      });
    } catch (e) {
      return NextResponse.json(
        { error: e instanceof Error ? e.message : "AI request failed", provider: chosen.provider },
        { status: 502 }
      );
    }
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
