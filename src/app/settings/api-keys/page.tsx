"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type KeyRow = { id: string; provider: string; label: string | null; configured: boolean };

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [provider, setProvider] = useState<"openai" | "anthropic" | "google">("openai");
  const [apiKey, setApiKey] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    const res = await fetch("/api/user/keys");
    if (res.ok) {
      const data = await res.json();
      setKeys(data.keys || []);
    }
  }

  useEffect(() => { load(); }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    const res = await fetch("/api/user/keys", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, apiKey }),
    });
    const data = await res.json();
    if (!res.ok) { setErr(data.error || "Failed"); return; }
    setApiKey("");
    setMsg("Key saved securely. It will be used for your AI requests.");
    load();
  }

  async function remove(p: string) {
    await fetch(`/api/user/keys?provider=${p}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="max-w-xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">API keys</h1>
        <p className="text-sm text-nexus-muted mt-1">
          Bring your own OpenAI or Anthropic key. Keys are encrypted at rest and never shown again.
        </p>
      </div>
      <form onSubmit={save} className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-5 space-y-4">
        {msg && <div className="text-sm text-emerald-300">{msg}</div>}
        {err && <div className="text-sm text-red-300">{err}</div>}
        <div>
          <label className="text-xs text-nexus-muted">Provider</label>
          <select value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)}
            className="mt-1 w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white">
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic</option>
            <option value="google">Google</option>
          </select>
        </div>
        <div>
          <label className="text-xs text-nexus-muted">API key</label>
          <input type="password" required value={apiKey} onChange={(e) => setApiKey(e.target.value)}
            className="mt-1 w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500"
            placeholder="sk-…" />
        </div>
        <Button type="submit">Save key</Button>
      </form>
      <div className="rounded-2xl border border-nexus-border bg-nexus-card/40 p-5">
        <h2 className="font-semibold text-white mb-3">Configured</h2>
        {keys.length === 0 && <p className="text-sm text-nexus-muted">No personal keys yet.</p>}
        <ul className="space-y-2">
          {keys.map((k) => (
            <li key={k.id} className="flex items-center justify-between text-sm border border-nexus-border rounded-xl px-3 py-2">
              <span className="text-white capitalize">{k.provider}</span>
              <button type="button" onClick={() => remove(k.provider)} className="text-xs text-red-400 hover:text-red-300">Remove</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
