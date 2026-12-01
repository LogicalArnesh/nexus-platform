"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

type Msg = { role: "user" | "assistant"; content: string };

const PROVIDERS = [
  { id: "gemini", label: "Google Gemini", hint: "AIza\u2026 from aistudio.google.com" },
  { id: "openrouter", label: "OpenRouter", hint: "sk-or-\u2026 from openrouter.ai/keys" },
  { id: "groq", label: "Groq", hint: "gsk_\u2026" },
  { id: "xai", label: "xAI / Grok", hint: "xai-\u2026" },
  { id: "openai", label: "OpenAI", hint: "sk-\u2026" },
  { id: "anthropic", label: "Anthropic", hint: "sk-ant-\u2026" },
  { id: "nvidia", label: "NVIDIA", hint: "nvapi-\u2026" },
] as const;

export default function ChamberPage() {
  const [provider, setProvider] = useState<(typeof PROVIDERS)[number]["id"]>("gemini");
  const [apiKey, setApiKey] = useState("");
  const [saved, setSaved] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"ask" | "cards">("ask");
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      content:
        "Oracle Chamber is a live model room. Paste a Gemini or OpenRouter key, save it once, then ask any question. Without a key nothing is faked \u2014 you will see exactly that no provider is configured.",
    },
  ]);

  useEffect(() => {
    fetch("/api/user/keys")
      .then(async (r) => {
        if (!r.ok) return;
        const d = await r.json();
        setSaved((d.keys || []).map((k: { provider: string }) => k.provider));
      })
      .catch(() => undefined);
  }, []);

  async function saveKey() {
    setStatus("");
    setError("");
    const res = await fetch("/api/user/keys", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, apiKey }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || "Could not save key. Sign in first.");
      return;
    }
    setSaved((s) => Array.from(new Set([...s, provider])));
    setApiKey("");
    setStatus(`${provider} key saved and will be used automatically.`);
  }

  async function ask() {
    const q = question.trim();
    if (!q || loading) return;
    const prompt =
      mode === "cards"
        ? `Give a short three-card style reflection for this question. Label cards Past, Present, Next. Keep it under 180 words and practical, not mystical filler. Question: ${q}`
        : q;
    setQuestion("");
    setMessages((m) => [...m, { role: "user", content: q }]);
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          apiKey: apiKey || undefined,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setMessages((m) => [...m, { role: "assistant", content: d.error || "Request failed" }]);
      } else {
        const note = d.configured === false ? "\n\nNo live model was called." : `\n\n\u2014 ${d.provider}${d.model ? " \u00b7 " + d.model : ""}${d.tokensEstimated ? " \u00b7 ~" + d.tokensEstimated + " tokens" : ""}`;
        setMessages((m) => [...m, { role: "assistant", content: (d.content || "No answer") + note }]);
      }
    } catch {
      setMessages((m) => [...m, { role: "assistant", content: "Network error." }]);
    } finally {
      setLoading(false);
    }
  }

  const hint = PROVIDERS.find((p) => p.id === provider)?.hint;

  return (
    <div className="min-h-screen bg-[#070b14] text-white">
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-violet-300">NEXUS \u00b7 Chamber</p>
            <h1 className="text-3xl font-semibold mt-1">Oracle Chamber</h1>
            <p className="text-sm text-slate-400 mt-2 max-w-xl">
              Ask a real model. Save Google Gemini or OpenRouter once; later questions reuse that key. Card mode is only a short structured answer, not a separate product.
            </p>
          </div>
          <Link href="/dashboard" className="text-sm text-violet-300 hover:text-white">
            Dashboard
          </Link>
        </div>

        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-3">
          <div className="flex flex-wrap gap-2 text-xs">
            {saved.length === 0 ? (
              <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-amber-200">
                No saved keys yet
              </span>
            ) : (
              saved.map((p) => (
                <span key={p} className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-emerald-200">
                  {p} configured
                </span>
              ))
            )}
          </div>
          <div className="grid sm:grid-cols-[180px_1fr_auto] gap-2">
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as typeof provider)}
              className="rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm"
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
              placeholder={hint}
              className="rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm outline-none focus:border-violet-500"
            />
            <Button type="button" onClick={saveKey} disabled={apiKey.trim().length < 8}>
              Save key
            </Button>
          </div>
          {status && <p className="text-sm text-emerald-300">{status}</p>}
          {error && <p className="text-sm text-red-300">{error}</p>}
        </section>

        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-4">
          <div className="flex gap-2">
            {(["ask", "cards"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-lg px-3 py-1.5 text-xs border ${
                  mode === m ? "border-violet-400 text-violet-200" : "border-white/10 text-slate-400"
                }`}
              >
                {m === "ask" ? "Direct question" : "Three-card brief"}
              </button>
            ))}
          </div>
          <div className="space-y-3 max-h-[420px] overflow-y-auto">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`rounded-xl px-4 py-3 text-sm whitespace-pre-wrap ${
                  m.role === "user" ? "bg-violet-600/20 ml-8" : "bg-black/30 mr-8 border border-white/5"
                }`}
              >
                {m.content}
              </div>
            ))}
            {loading && <p className="text-sm text-slate-400">Calling {provider}\u2026</p>}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              ask();
            }}
          >
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask anything"
              className="flex-1 rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm outline-none focus:border-violet-500"
            />
            <Button type="submit" disabled={loading || !question.trim()}>
              Ask
            </Button>
          </form>
        </section>
      </div>
    </div>
  );
}
