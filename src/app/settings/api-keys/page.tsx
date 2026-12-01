"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

type KeyRow = { id: string; provider: string; label: string | null; configured: boolean };

const PROVIDER_OPTIONS: { id: string; name: string; hint: string }[] = [
  { id: "xai", name: "xAI / Grok", hint: "XAI_API_KEY" },
  { id: "groq", name: "Groq", hint: "GROQ_API_KEY" },
  { id: "openrouter", name: "OpenRouter", hint: "OPENROUTER_API_KEY" },
  { id: "openai", name: "OpenAI", hint: "OPENAI_API_KEY" },
  { id: "anthropic", name: "Anthropic", hint: "ANTHROPIC_API_KEY" },
  { id: "gemini", name: "Google Gemini", hint: "GOOGLE_GENERATIVE_AI_API_KEY" },
  { id: "nvidia", name: "NVIDIA NIM", hint: "NVIDIA_API_KEY" },
];

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [provider, setProvider] = useState("xai");
  const [apiKey, setApiKey] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function load() {
    const res = await fetch("/api/user/keys");
    if (res.status === 401) {
      setErr("Sign in to manage personal API keys");
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setKeys(data.keys || []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    setLoading(true);
    try {
      const res = await fetch("/api/user/keys", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, apiKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Failed to save");
        return;
      }
      setApiKey("");
      setMsg(`Saved ${provider} key securely. It is used for your AI requests.`);
      load();
    } catch {
      setErr("Network error");
    } finally {
      setLoading(false);
    }
  }

  async function remove(p: string) {
    await fetch(`/api/user/keys?provider=${encodeURIComponent(p)}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6 animate-enter">
      <div>
        <p className="text-xs text-nexus-muted mb-1">
          <Link href="/dashboard" className="text-violet-400 hover:underline">
            Dashboard
          </Link>{" "}
          / API keys
        </p>
        <h1 className="text-2xl font-bold text-white">API keys</h1>
        <p className="text-sm text-nexus-muted mt-1">
          Bring your own keys for Grok, Groq, OpenRouter, OpenAI, Anthropic, Gemini, or NVIDIA.
          Keys are encrypted and never shown again. Platform env keys still work as fallback.
        </p>
      </div>

      <form onSubmit={save} className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-5 space-y-4">
        {msg && <div className="text-sm text-emerald-300">{msg}</div>}
        {err && <div className="text-sm text-red-300">{err}</div>}
        <div>
          <label className="text-xs text-nexus-muted">Provider</label>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="mt-1 w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white"
          >
            {PROVIDER_OPTIONS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-nexus-muted">API key</label>
          <input
            type="password"
            required
            minLength={8}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            className="mt-1 w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500"
            placeholder="Paste key…"
          />
        </div>
        <Button type="submit" disabled={loading}>
          {loading ? "Saving…" : "Save key"}
        </Button>
      </form>

      <div className="rounded-2xl border border-nexus-border bg-nexus-card/40 p-5">
        <h2 className="font-semibold text-white mb-3">Configured on your account</h2>
        {keys.length === 0 && <p className="text-sm text-nexus-muted">No personal keys yet.</p>}
        <ul className="space-y-2">
          {keys.map((k) => (
            <li
              key={k.id}
              className="flex items-center justify-between text-sm border border-nexus-border rounded-xl px-3 py-2 hover:border-violet-500/30 transition-colors"
            >
              <span className="text-white capitalize">{k.provider}</span>
              <button
                type="button"
                onClick={() => remove(k.provider)}
                className="text-xs text-red-400 hover:text-red-300"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </div>

      <p className="text-xs text-nexus-muted">
        Server-wide keys can also be set on Vercel as env vars (XAI_API_KEY, GROQ_API_KEY, etc.).
      </p>
    </div>
  );
}
