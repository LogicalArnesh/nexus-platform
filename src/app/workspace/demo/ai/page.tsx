"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { Bot, Send, Sparkles, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

const PROVIDERS = [
  { id: "auto", label: "Auto" },
  { id: "xai", label: "xAI / Grok" },
  { id: "groq", label: "Groq" },
  { id: "openrouter", label: "OpenRouter" },
  { id: "openai", label: "OpenAI" },
  { id: "anthropic", label: "Anthropic" },
  { id: "gemini", label: "Gemini" },
  { id: "nvidia", label: "NVIDIA" },
];

type Msg = { role: "user" | "assistant"; content: string };

export default function DemoAiPage() {
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      content:
        "NEXUS AI ready. Ask about events, QR passes, attendance, or team gates. Configure keys in Settings \u2192 API keys.",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [provider, setProvider] = useState("auto");
  const [apiKey, setApiKey] = useState("");
  const [lastProvider, setLastProvider] = useState<string | null>(null);
  const [lastTokens, setLastTokens] = useState<number | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send() {
    if (!input.trim() || loading) return;
    const text = input.trim();
    setInput("");
    setMessages((m) => [...m, { role: "user", content: text }]);
    setLoading(true);
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [...messages, { role: "user", content: text }].map((m) => ({
            role: m.role,
            content: m.content,
          })),
          provider,
          apiKey: apiKey || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((m) => [
          ...m,
          { role: "assistant", content: data.error || "Request failed" },
        ]);
      } else {
        setLastProvider(data.provider || null);
        if (typeof data.tokensEstimated === "number") setLastTokens(data.tokensEstimated);
        else if (data.usage?.total_tokens) setLastTokens(Number(data.usage.total_tokens));
        setMessages((m) => [
          ...m,
          { role: "assistant", content: data.content || "\u2026" },
        ]);
      }
    } catch {
      setMessages((m) => [...m, { role: "assistant", content: "Network error" }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-nexus-bg text-white flex flex-col">
      <header className="border-b border-nexus-border px-4 py-3 flex flex-wrap items-center gap-3">
        <Link href="/dashboard" className="text-sm text-nexus-muted hover:text-white">
          \u2190 Dashboard
        </Link>
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-violet-400" />
          <h1 className="font-semibold">NEXUS AI</h1>
        </div>
        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
          className="ml-auto rounded-lg border border-nexus-border bg-nexus-card px-2 py-1.5 text-xs"
        >
          {PROVIDERS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="BYOK (optional)"
          className="rounded-lg border border-nexus-border bg-nexus-card px-2 py-1.5 text-xs w-36"
        />
        <Link href="/settings/api-keys" className="text-xs text-violet-400">
          Saved keys
        </Link>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4 max-w-3xl w-full mx-auto">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`flex gap-3 ${m.role === "user" ? "justify-end" : ""}`}
          >
            {m.role === "assistant" && (
              <div className="h-8 w-8 rounded-lg bg-violet-500/20 flex items-center justify-center shrink-0">
                <Bot className="h-4 w-4 text-violet-300" />
              </div>
            )}
            <div
              className={`rounded-2xl px-4 py-3 text-sm max-w-[85%] whitespace-pre-wrap ${
                m.role === "user"
                  ? "bg-violet-600/30 border border-violet-500/30"
                  : "bg-nexus-card border border-nexus-border"
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2 text-nexus-muted text-sm">
            <Loader2 className="h-4 w-4 animate-spin" /> Thinking\u2026
          </div>
        )}
        <div ref={bottom} />
      </div>

      <div className="border-t border-nexus-border p-4 max-w-3xl w-full mx-auto">
        {(lastProvider || lastTokens != null) && (
          <p className="text-[11px] text-nexus-muted mb-2">
            {lastProvider && <span>via {lastProvider}</span>}
            {lastTokens != null && <span> · ~{lastTokens} tokens</span>}
          </p>
        )}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about events, passes, attendance\u2026"
            className="flex-1 rounded-xl border border-nexus-border bg-nexus-card px-4 py-2.5 text-sm outline-none focus:border-violet-500"
          />
          <Button type="submit" disabled={loading || !input.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
