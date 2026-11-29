import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAgent, BUILTIN_AGENTS } from "@/lib/ai/agents";

const bodySchema = z.object({
  messages: z.array(z.object({
    role: z.enum(["user", "assistant", "system"]),
    content: z.string(),
  })).min(1),
  agentId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    }

    const { messages, agentId } = parsed.data;
    const agent = agentId ? getAgent(agentId) : BUILTIN_AGENTS[0];
    const system = agent?.systemPrompt || "You are NEXUS AI, a helpful assistant for event and organization operations.";

    const openaiKey = process.env.OPENAI_API_KEY;
    const anthropicKey = process.env.ANTHROPIC_API_KEY;

    if (openaiKey) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || "gpt-4o-mini",
          messages: [{ role: "system", content: system }, ...messages],
          temperature: 0.6,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return NextResponse.json({ error: data?.error?.message || "OpenAI error" }, { status: 502 });
      }
      return NextResponse.json({
        role: "assistant",
        content: data.choices?.[0]?.message?.content ?? "",
        provider: "openai",
        agentId: agent?.id,
      });
    }

    if (anthropicKey) {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": anthropicKey,
          "anthropic-version": "2023-06-01",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: process.env.ANTHROPIC_MODEL || "claude-3-5-haiku-20241022",
          max_tokens: 1024,
          system,
          messages: messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return NextResponse.json({ error: data?.error?.message || "Anthropic error" }, { status: 502 });
      }
      const content = data.content?.map((c: { text?: string }) => c.text).join("") || "";
      return NextResponse.json({ role: "assistant", content, provider: "anthropic", agentId: agent?.id });
    }

    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    const content = demoReply(lastUser?.content || "", agent?.name || "NEXUS AI");
    return NextResponse.json({
      role: "assistant",
      content,
      provider: "demo",
      agentId: agent?.id,
      note: "Add OPENAI_API_KEY or ANTHROPIC_API_KEY for live models",
    });
  } catch (e) {
    console.error("[ai/chat]", e);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

function demoReply(user: string, agentName: string): string {
  const q = user.toLowerCase();
  if (q.includes("farewell") || q.includes("400") || q.includes("pass")) {
    return `**${agentName}** — plan for ~400 students:\n\n### Event setup\n- Capacity 400 + staff buffer\n- Gate A General · Gate B VIP\n\n### Passes\nGenerate opaque QR passes, email via NEXUS Connect, scan at gates.\n\n### Next\nImport CSV → generate passes → send emails → live attendance.\n\n*(Demo mode — set OPENAI_API_KEY for full AI.)*`;
  }
  if (q.includes("invite") || q.includes("email")) {
    return `**${agentName}** draft:\n\n> You're invited to **Annual Farewell 2026**.\n> Your digital pass follows after registration.\n\nSubjects: You're invited — Annual Farewell 2026`;
  }
  return `**${agentName}** — ask about events, passes, or invitations.\n\nTry: Organize a farewell for 400 students with QR passes and two gates.\n\n*(Demo mode.)*`;
}
