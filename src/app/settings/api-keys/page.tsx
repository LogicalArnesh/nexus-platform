"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, CheckCircle2, HelpCircle, Key, Loader2, ShieldCheck, Trash2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

type KeyRow = { id: string; provider: string; label: string; isDefault: boolean; configured: boolean; createdAt?: string; lastUsedAt?: string | null };
type Quota = {
  available: boolean; source: string; unit?: string;
  used?: number | null; limit?: number | null; remaining?: number | null;
  accountCredits?: number | null; accountUsage?: number | null; accountRemaining?: number | null;
  reset?: string | null; usageDaily?: number | null; usageWeekly?: number | null; usageMonthly?: number | null;
  byokUsage?: number | null; byokUsageDaily?: number | null; byokUsageWeekly?: number | null; byokUsageMonthly?: number | null;
  includeByokInLimit?: boolean | null; effectiveBudget?: unknown; budgets?: unknown;
  freeModelDailyRequests?: { used: number | null; limit: number | null; remaining: number | null } | null;
  note?: string;
};
type Health = {
  ok: boolean; provider: string; message: string; latencyMs: number; checkedAt: string;
  modelCount: number | null; quota: Quota;
};

const PROVIDER_OPTIONS = [
  { id: "xai", name: "xAI / Grok" }, { id: "groq", name: "Groq" },
  { id: "openrouter", name: "OpenRouter" }, { id: "openai", name: "OpenAI" },
  { id: "anthropic", name: "Anthropic" }, { id: "gemini", name: "Google Gemini" },
  { id: "nvidia", name: "NVIDIA NIM" },
];

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [provider, setProvider] = useState("openrouter");
  const [label, setLabel] = useState("Primary");
  const [makeDefault, setMakeDefault] = useState(true);
  const [apiKey, setApiKey] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState<string | null>(null);
  const [health, setHealth] = useState<Record<string, Health>>({});

  async function load() {
    const res = await fetch("/api/user/keys", { cache: "no-store" });
    if (res.status === 401) { setErr("Sign in to manage personal API keys."); return; }
    if (res.ok) { const data = await res.json(); setKeys(data.keys || []); }
  }
  useEffect(() => { void load(); }, []);

  async function test(providerId: string, secret?: string, keyId?: string) {
    const checkId = keyId || providerId;
    setChecking(checkId); setErr(""); setMsg("");
    try {
      const res = await fetch("/api/user/keys/check", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: providerId, ...(secret ? { apiKey: secret } : {}), ...(keyId ? { keyId } : {}) }),
      });
      const data = await res.json();
      if (data.health) setHealth((current) => ({ ...current, [checkId]: data.health }));
      if (!res.ok) setErr(data.error || "Provider health check failed.");
      else setMsg(`${providerId} responded successfully. The check is recorded in AI Control Room.`);
    } catch { setErr("Network error while checking the provider."); }
    finally { setChecking(null); }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg(""); setErr(""); setLoading(true);
    try {
      const res = await fetch("/api/user/keys", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, apiKey, label: label.trim(), makeDefault }),
      });
      const data = await res.json();
      if (data.health) setHealth((current) => ({ ...current, [data.id || provider]: data.health }));
      if (!res.ok) { setErr(data.error || "Key validation failed. The key was not saved."); return; }
      setApiKey(""); setLabel("Additional key"); setMakeDefault(false);
      setMsg(`Verified and securely saved “${data.label || label}” for ${provider}.`); await load();
    } catch { setErr("Network error while saving the key."); }
    finally { setLoading(false); }
  }

  async function remove(keyId: string) {
    const res = await fetch(`/api/user/keys?id=${encodeURIComponent(keyId)}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setErr(data.error || "Could not remove this key."); return; }
    setHealth((current) => { const next = { ...current }; delete next[keyId]; return next; });
    await load();
    setMsg("Saved key removed.");
  }

  async function setActive(keyId: string) {
    const res = await fetch("/api/user/keys", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: keyId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setErr(data.error || "Could not change the active key."); return; }
    await load();
    setMsg("This key is now the default for its provider.");
  }

  const money = (value?: number | null, digits = 4) => value == null ? "Not reported" : `$${value.toFixed(digits)}`;

  function quotaLabel(item: Health) {
    const quota = item.quota;
    if (!quota?.available) return "No issuer-wide quota endpoint available to this key";
    const amount = quota.remaining == null ? "No key-cap remaining value" : `${money(quota.remaining)} cap remaining`;
    const account = quota.accountRemaining != null ? ` · account balance ${money(quota.accountRemaining, 2)}` : "";
    const reset = quota.reset ? ` · key cap resets ${quota.reset}` : "";
    return `${amount}${account}${reset}`;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6 animate-enter">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 text-xs uppercase tracking-[0.2em] text-emerald-300/80"><Link href="/dashboard" className="hover:underline">Dashboard</Link> / AI settings</p>
          <h1 className="text-3xl font-bold text-white">Provider credentials</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Verify a key before NEXUS stores it. Keys are encrypted on the server and never returned to the browser. Health checks use metadata endpoints, not billable model prompts.</p>
        </div>
        <Link href="/dashboard/control-room" className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/25 bg-cyan-400/10 px-3.5 py-2.5 text-sm font-semibold text-cyan-100"><Activity className="h-4 w-4" /> AI Control Room</Link>
      </div>

      {msg && <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-4 py-3 text-sm text-emerald-200">{msg}</div>}
      {err && <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/5 px-4 py-3 text-sm text-rose-200">{err}</div>}

      <form onSubmit={save} className="space-y-4 rounded-2xl border border-slate-700/70 bg-slate-900/65 p-5 sm:p-6">
        <div className="flex items-center gap-2"><Key className="h-4 w-4 text-emerald-300" /><h2 className="font-semibold text-white">Add a provider key</h2></div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div><label className="mb-1.5 block text-xs text-slate-400">Provider</label><select value={provider} onChange={(e) => setProvider(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white">{PROVIDER_OPTIONS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
          <div><label className="mb-1.5 block text-xs text-slate-400">Key label</label><input type="text" required maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-400/60" placeholder="e.g. Personal, Work, Backup" /></div>
          <div><label className="mb-1.5 block text-xs text-slate-400">API key</label><input type="password" required minLength={8} autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-400/60" placeholder="Paste provider key — never shown again" /></div>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} className="accent-emerald-400" />
          Make this the active key for this provider
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={loading || apiKey.length < 8}>{loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Testing & saving…</> : <><ShieldCheck className="mr-2 h-4 w-4" />Verify & save key</>}</Button>
          <button type="button" disabled={!apiKey || checking === provider} onClick={() => void test(provider, apiKey)} className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:border-cyan-300/30 hover:text-cyan-100 disabled:opacity-50">{checking === provider ? "Checking…" : "Test only"}</button>
          <span className="text-[11px] text-slate-500">Tests metadata endpoints; it does not generate a model response.</span>
        </div>
      </form>

      <section className="rounded-2xl border border-slate-700/70 bg-slate-900/65 p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="font-semibold text-white">Your configured providers</h2><p className="mt-1 text-xs text-slate-500">Last-used timestamps and latest health results</p></div><span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-400">{keys.length} saved keys</span></div>
        {keys.length === 0 && <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center"><HelpCircle className="mx-auto h-6 w-6 text-slate-500" /><p className="mt-2 text-sm text-slate-400">No personal provider keys saved.</p></div>}
        <div className="space-y-3">{keys.map((item) => {
          const latest = health[item.id];
          return <div key={item.id} className="rounded-xl border border-slate-700/70 bg-slate-950/35 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><div className="flex items-center gap-2"><span className="text-sm font-semibold text-white">{item.label}</span><span className="text-xs capitalize text-slate-400">{item.provider}</span><span className="rounded-full border border-emerald-400/20 bg-emerald-400/5 px-2 py-0.5 text-[10px] text-emerald-200">encrypted</span>{item.isDefault && <span className="rounded-full border border-cyan-400/20 bg-cyan-400/5 px-2 py-0.5 text-[10px] text-cyan-200">active</span>}{latest && <span className={`rounded-full px-2 py-0.5 text-[10px] ${latest.ok ? "bg-emerald-400/10 text-emerald-200" : "bg-rose-400/10 text-rose-200"}`}>{latest.ok ? "healthy" : "check failed"}</span>}</div><p className="mt-1 text-[10px] text-slate-500">Last used: {item.lastUsedAt ? new Date(item.lastUsedAt).toLocaleString() : "Not used yet"}</p></div>
              <div className="flex flex-wrap gap-2"><button type="button" disabled={checking === item.id} onClick={() => void test(item.provider, undefined, item.id)} className="rounded-lg border border-cyan-400/20 px-3 py-2 text-xs text-cyan-200 hover:bg-cyan-400/5 disabled:opacity-50">{checking === item.id ? "Checking…" : "Check health"}</button>{!item.isDefault && <button type="button" onClick={() => void setActive(item.id)} className="rounded-lg border border-emerald-400/20 px-3 py-2 text-xs text-emerald-200 hover:bg-emerald-400/5">Set active</button>}<button type="button" onClick={() => void remove(item.id)} className="rounded-lg border border-rose-400/15 px-3 py-2 text-xs text-rose-300 hover:bg-rose-400/5"><Trash2 className="mr-1 inline h-3.5 w-3.5" />Remove</button></div>
            </div>
            {latest && <div className="mt-3 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1"><span className="inline-flex items-center gap-1.5">{latest.ok ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> : <XCircle className="h-3.5 w-3.5 text-rose-300" />}{latest.message}</span><span>{latest.latencyMs} ms</span>{latest.modelCount != null && <span>{latest.modelCount} models returned</span>}<span className="text-cyan-200">{quotaLabel(latest)}</span></div>
              {latest.quota?.available && <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {latest.quota.used != null && <div className="rounded-lg border border-slate-800 bg-black/20 p-2.5"><p className="text-[9px] uppercase tracking-wider text-slate-500">Key spend · all time</p><p className="mt-1 text-sm font-semibold text-slate-100">{money(latest.quota.used)}</p></div>}
                {latest.quota.usageDaily != null && <div className="rounded-lg border border-slate-800 bg-black/20 p-2.5"><p className="text-[9px] uppercase tracking-wider text-slate-500">Key spend · today (UTC)</p><p className="mt-1 text-sm font-semibold text-slate-100">{money(latest.quota.usageDaily)}</p></div>}
                {latest.quota.usageWeekly != null && <div className="rounded-lg border border-slate-800 bg-black/20 p-2.5"><p className="text-[9px] uppercase tracking-wider text-slate-500">Key spend · 7 days</p><p className="mt-1 text-sm font-semibold text-slate-100">{money(latest.quota.usageWeekly)}</p></div>}
                {latest.quota.usageMonthly != null && <div className="rounded-lg border border-slate-800 bg-black/20 p-2.5"><p className="text-[9px] uppercase tracking-wider text-slate-500">Key spend · month</p><p className="mt-1 text-sm font-semibold text-slate-100">{money(latest.quota.usageMonthly)}</p></div>}
                {latest.quota.byokUsage != null && <div className="rounded-lg border border-slate-800 bg-black/20 p-2.5"><p className="text-[9px] uppercase tracking-wider text-slate-500">BYOK upstream usage</p><p className="mt-1 text-sm font-semibold text-slate-100">{money(latest.quota.byokUsage)}</p></div>}
                {latest.quota.accountRemaining != null && <div className="rounded-lg border border-emerald-500/15 bg-emerald-500/5 p-2.5"><p className="text-[9px] uppercase tracking-wider text-emerald-200/70">Account credits remaining</p><p className="mt-1 text-sm font-semibold text-emerald-100">{money(latest.quota.accountRemaining, 2)}</p></div>}
              </div>}
              {latest.quota?.freeModelDailyRequests && <p className="mt-2 text-[10px] text-cyan-200">Free-model requests today (UTC): {latest.quota.freeModelDailyRequests.used ?? "—"} used / {latest.quota.freeModelDailyRequests.limit ?? "—"} · {latest.quota.freeModelDailyRequests.remaining ?? "—"} remaining.</p>}
              {latest.quota?.note && <p className="mt-2 text-[10px] leading-5 text-slate-500">{latest.quota.note}</p>}
            </div>}
          </div>;
        })}</div>
      </section>

      <div className="rounded-xl border border-cyan-400/15 bg-cyan-400/5 p-4 text-xs leading-5 text-slate-400"><p className="font-semibold text-cyan-100">How quota and billing data works</p><p className="mt-1">OpenRouter exposes key-level lifetime, daily, weekly and monthly spend, key caps, budgets and free-model request counters. Account-wide credits are a separate endpoint and require account-management permission. For other providers, NEXUS records their actual per-response token usage; account-wide quota or billing totals are shown only where the provider exposes an authorized endpoint. An unavailable issuer metric is never replaced with an estimate.</p><p className="mt-2">Server-side environment keys remain available as a fallback; a saved personal key takes priority for that provider. Environment secrets are never returned to this page.</p><p className="mt-2"><Link href="/dashboard/control-room" className="font-semibold text-cyan-200 hover:underline">View model-by-model activity in AI Control Room →</Link></p></div>
    </div>
  );
}
