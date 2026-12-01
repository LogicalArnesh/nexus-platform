import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAgent, BUILTIN_AGENTS } from "@/lib/ai/agents";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { consumeUsage } from "@/lib/usage";

/**
 * Multi-provider AI: xAI/Grok, Groq, OpenRouter, OpenAI, Anthropic, Gemini, NVIDIA + BYOK
 */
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
  return { content: data.choices?.[0]?.message?.content ?? "", provider, model, usage: data.usage };
}

async function callAnthropic(apiKey: string, model: string, system: string, messages: Msg[]) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
    body: JSON.stringify({
      model, max_tokens: 2048, system,
      messages: messages.filter((m) => m.role !== "system").map((m) => ({
        role: m.role === "assistant" ? "assistant" : "user", content: m.content,
      })),
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || "Anthropic error");
  const content = Array.isArray(data.content) ? data.content.map((c: { text?: string }) => c.text || "").join("") : "";
  return { content, provider: "anthropic", model, usage: data.usage };
}

async function callGemini(apiKey: string, model: string, system: string, messages: Msg[]) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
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
  const content = data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("") || "";
  return { content, provider: "gemini", model, usage: data.usageMetadata };
}

function resolveProvider(preferred?: string) {
  const order = preferred && preferred !== "auto"
    ? [preferred]
    : ["xai", "groq", "openrouter", "openai", "anthropic", "gemini", "nvidia"];
  for (const p of order) {
    if (p === "xai" && (process.env.XAI_API_KEY || process.env.GROK_API_KEY)) return "xai";
    if (p === "groq" && process.env.GROQ_API_KEY) return "groq";
    if (p === "openrouter" && process.env.OPENROUTER_API_KEY) return "openrouter";
    if (p === "openai" && process.env.OPENAI_API_KEY) return "openai";
    if (p === "anthropic" && process.env.ANTHROPIC_API_KEY) return "anthropic";
    if (p === "gemini" && (process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY)) return "gemini";
    if (p === "nvidia" && process.env.NVIDIA_API_KEY) return "nvidia";
  }
  return null;
}

const COMPAT: Record<string, { base: string; env: string[]; model: string }> = {
  xai: { base: "https://api.x.ai/v1", env: ["XAI_API_KEY", "GROK_API_KEY"], model: "grok-beta" },
  groq: { base: "https://api.groq.com/openai/v1", env: ["GROQ_API_KEY"], model: "llama-3.3-70b-versatile" },
  openrouter: { base: "https://openrouter.ai/api/v1", env: ["OPENROUTER_API_KEY"], model: "openrouter/auto" },
  openai: { base: "https://api.openai.com/v1", env: ["OPENAI_API_KEY"], model: "gpt-4o-mini" },
  nvidia: { base: "https://integrate.api.nvidia.com/v1", env: ["NVIDIA_API_KEY"], model: "meta/llama-3.1-70b-instruct" },
};

function estimateTokens(messages: Msg[], reply: string, usage?: Record<string, number>) {
  if (usage) {
    const t = Number(usage.total_tokens || 0) || (Number(usage.prompt_tokens || usage.input_tokens || 0) + Number(usage.completion_tokens || usage.output_tokens || 0));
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
    const system = agent?.systemPrompt || "You are NEXUS AI, assistant for events, passes, and org operations.";
    const full: Msg[] = [{ role: "system", content: system }, ...messages];
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);

    const run = async (provider: string, key: string) => {
      if (provider === "anthropic") {
        return callAnthropic(key, modelOverride || process.env.ANTHROPIC_MODEL || "claude-3-5-haiku-latest", system, messages);
      }
      if (provider === "gemini") {
        return callGemini(key, modelOverride || process.env.GEMINI_MODEL || "gemini-2.0-flash", system, messages);
      }
      const c = COMPAT[provider];
      return openAICompat(c.base, key, modelOverride || c.model, full, provider);
    };

    const finish = async (result: { content: string; provider: string; model: string; usage?: unknown }) => {
      const tokens = estimateTokens(messages, result.content, result.usage as Record<string, number> | undefined);
      if (user) {
        await consumeUsage(user.id, "ai_requests", 1, user.role);
        await consumeUsage(user.id, "ai_tokens", tokens, user.role);
      }
      return NextResponse.json({
        role: "assistant",
        content: result.content,
        provider: result.provider,
        model: result.model,
        agentId: agent?.id,
        usage: result.usage,
        tokensEstimated: tokens,
      });
    };

    if (byok && preferred && preferred !== "auto") {
      try {
        const result = await run(preferred, byok);
        return await finish(result);
      } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : "Provider error" }, { status: 502 });
      }
    }

    const provider = resolveProvider(preferred);
    if (!provider) {
      const content = demoReply(agent?.name || "NEXUS AI", messages[messages.length - 1]?.content || "");
      const tokens = estimateTokens(messages, content);
      if (user) {
        await consumeUsage(user.id, "ai_requests", 1, user.role);
        await consumeUsage(user.id, "ai_tokens", tokens, user.role);
      }
      return NextResponse.json({
        role: "assistant",
        content,
        provider: "demo",
        agentId: agent?.id,
        tokensEstimated: tokens,
      });
    }

    try {
      let key = "";
      if (provider === "anthropic") key = process.env.ANTHROPIC_API_KEY || "";
      else if (provider === "gemini") key = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY || "";
      else {
        for (const e of COMPAT[provider].env) {
          if (process.env[e]) { key = process.env[e]!; break; }
        }
      }
      const result = await run(provider, key);
      return await finish(result);
    } catch (e) {
      console.error("[ai/chat]", e);
      return NextResponse.json({ error: e instanceof Error ? e.message : "AI request failed" }, { status: 502 });
    }
  } catch (e) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

function demoReply(agentName: string, last: string): string {
  const lower = last.toLowerCase();
  if (lower.includes("pass") || lower.includes("qr")) {
    return `**${agentName}** — Smart Pass: publish event → guests register → unique QR by email → scan at /scan/[eventId] → entry/exit logged, duplicates rejected.`;
  }
  if (lower.includes("invite") || lower.includes("email")) {
    return `**${agentName}** draft: You're invited to **Annual Farewell 2026**. Your digital entry pass follows after registration.`;
  }
  return `**${agentName}** — help with events, passes, gates, invitations. Try: "Organize a farewell for 400 students with QR passes."\n\n*(Demo mode — add XAI/GROQ/OPENAI/ANTHROPIC/GEMINI/NVIDIA keys or BYOK in Settings → API keys.)*`;
}
