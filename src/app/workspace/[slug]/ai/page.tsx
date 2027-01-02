"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { Bot, Send, Sparkles, Shield, Loader2, Key, Mic } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Msg = { role: "user" | "assistant"; content: string };

const AGENTS = [
  { id: "event-manager", name: "Event Manager", blurb: "Events, passes, gates" },
  { id: "writer", name: "Writer", blurb: "Invites & copy" },
  { id: "researcher", name: "Researcher", blurb: "Planning research" },
  { id: "analyst", name: "Analyst", blurb: "Metrics insights" },
  { id: "support", name: "Support", blurb: "Guest replies" },
  { id: "manager", name: "Manager", blurb: "Orchestrate" },
];

const PROVIDERS = [
  { id: "auto", name: "Auto" },
  { id: "xai", name: "Grok" },
  { id: "groq", name: "Groq" },
  { id: "openrouter", name: "OpenRouter" },
  { id: "openai", name: "OpenAI" },
  { id: "anthropic", name: "Anthropic" },
  { id: "gemini", name: "Gemini" },
  { id: "nvidia", name: "NVIDIA" },
];

const SUGGESTIONS = [
  "Organize a farewell for 400 students with QR passes and two gates",
  "Draft invitation email wording for a college fest",
  "Suggest pass categories for a conference with VIP",
];

export default function AIWorkspacePage() {
  const [agentId, setAgentId] = useState("event-manager");
  const [providerChoice, setProviderChoice] = useState("auto");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [provider, setProvider] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    function receiveTinyAsr(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      if (!event.data || event.data.type !== "nexus-tinyasr-transcript" || typeof event.data.text !== "string") return;
      const transcript = event.data.text.trim();
      if (!transcript) return;
      setInput((current) => current ? `${current} ${transcript}` : transcript);
    }
    window.addEventListener("message", receiveTinyAsr);
    return () => window.removeEventListener("message", receiveTinyAsr);
  }, []);

  function openVoiceInput() {
    const popup = window.open("/tinyasr/index.html", "nexus-tinyasr-voice", "popup,width=980,height=820");
    if (popup) popup.focus();
  }

  async function send(text?: string) {
    const content = (text ?? input).trim();
    if (!content || loading) return;
    const next: Msg[] = [...messages, { role: "user", content }];
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId,
          provider: providerChoice,
          messages: next.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((m) => [
          ...m,
          {
            role: "assistant",
            content:
              data.error ||
              "AI request failed. Add a key under Settings → API keys or set provider env vars on Vercel.",
          },
        ]);
      } else {
        setProvider(data.provider);
        setMessages((m) => [...m, { role: "assistant", content: data.content || "…" }]);
      }
    } catch {
      setMessages((m) => [...m, { role: "assistant", content: "Network error." }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem-3rem)] max-h-[900px] -m-4 lg:-m-6 animate-enter">
      <div className="border-b border-nexus-border px-4 lg:px-6 py-3 flex flex-col gap-3 bg-nexus-surface/50">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-nexus-primary" />
              AI Workspace
            </h1>
            <p className="text-xs text-nexus-muted mt-0.5">
              Multi-provider agents
              {provider && <span className="ml-2 text-nexus-accent">· answered by {provider}</span>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={providerChoice}
              onChange={(e) => setProviderChoice(e.target.value)}
              className="rounded-lg border border-nexus-border bg-nexus-bg px-2.5 py-1.5 text-xs text-white"
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <Link
              href="/settings/api-keys"
              className="inline-flex items-center gap-1 rounded-lg border border-nexus-border px-2.5 py-1.5 text-xs text-nexus-muted hover:text-white hover:border-violet-500/40"
            >
              <Key className="h-3.5 w-3.5" /> API keys
            </Link>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {AGENTS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setAgentId(a.id)}
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs border transition-colors",
                agentId === a.id
                  ? "border-nexus-primary bg-nexus-primary/15 text-nexus-primary"
                  : "border-nexus-border text-nexus-muted hover:text-white"
              )}
            >
              {a.name}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 lg:px-6 py-4 space-y-4">
        {messages.length === 0 && (
          <div className="max-w-2xl mx-auto pt-8 text-center space-y-6">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-gradient-to-br from-nexus-primary to-nexus-secondary flex items-center justify-center shadow-glow-sm">
              <Bot className="h-7 w-7 text-white" />
            </div>
            <h2 className="text-xl font-semibold">{AGENTS.find((a) => a.id === agentId)?.name}</h2>
            <div className="flex flex-col gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="text-left text-sm rounded-xl border border-nexus-border bg-nexus-card/40 px-4 py-3 hover:border-nexus-primary/40 hover:-translate-y-0.5 transition-all text-nexus-muted hover:text-white"
                >
                  {s}
                </button>
              ))}
            </div>
            <p className="flex items-center justify-center gap-1.5 text-[11px] text-nexus-muted">
              <Shield className="h-3.5 w-3.5" /> Agents cannot publish without permission
            </p>
          </div>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={cn("max-w-3xl mx-auto flex gap-3", m.role === "user" ? "justify-end" : "justify-start")}
          >
            {m.role === "assistant" && (
              <div className="h-8 w-8 rounded-lg bg-nexus-primary/20 flex items-center justify-center shrink-0">
                <Bot className="h-4 w-4 text-nexus-primary" />
              </div>
            )}
            <div
              className={cn(
                "rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap",
                m.role === "user"
                  ? "bg-nexus-primary text-white max-w-[85%]"
                  : "bg-nexus-card border border-nexus-border max-w-[90%]"
              )}
            >
              {m.content}
            </div>
          </div>
        ))}
        {loading && (
          <div className="max-w-3xl mx-auto flex gap-2 text-nexus-muted text-sm items-center">
            <Loader2 className="h-4 w-4 animate-spin text-nexus-primary" /> Thinking…
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-nexus-border p-4 bg-nexus-surface/80">
        <form
          className="max-w-3xl mx-auto flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <Button type="button" variant="outline" onClick={openVoiceInput} disabled={loading} aria-label="Open offline TinyASR voice typing">
            <Mic className="h-4 w-4" />
            <span className="hidden sm:inline">Voice</span>
          </Button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about events, passes, invites…"
            className="min-w-0 flex-1 rounded-xl border border-nexus-border bg-nexus-bg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-nexus-primary"
            disabled={loading}
          />
          <Button type="submit" disabled={loading || !input.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
