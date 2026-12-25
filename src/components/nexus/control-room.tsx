"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity, AlertTriangle, ArrowDownRight, CheckCircle2,
  HelpCircle, Clock, Cpu, Gauge, KeyRound, RefreshCw, ShieldCheck, Zap,
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";

type Log = {
  id: string; provider: string; model: string; agent_id: string | null; feature: string;
  task_label: string; status: string; http_status: number | null; latency_ms: number;
  input_tokens: number; output_tokens: number; total_tokens: number; usage_source: "provider" | "estimated" | "none"; cost_usd: number | null;
  cost_source: "provider_response" | "generation_api" | "none"; provider_request_id: string | null;
  request_id: string | null; error_message: string | null; created_at: string;
};
type ProviderSummary = { provider: string; requests: number; tokens: number; errors: number; latency: number; reported_cost: number | null; cost_samples: number };
type Quota = {
  available: boolean; source: string; unit?: string; used?: number | null; limit?: number | null; remaining?: number | null;
  accountCredits?: number | null; accountUsage?: number | null; accountRemaining?: number | null; reset?: string | null;
  usageDaily?: number | null; usageWeekly?: number | null; usageMonthly?: number | null;
  byokUsage?: number | null; byokUsageDaily?: number | null; byokUsageWeekly?: number | null; byokUsageMonthly?: number | null;
  includeByokInLimit?: boolean | null; effectiveBudget?: unknown; budgets?: unknown;
  freeModelDailyRequests?: { used: number | null; limit: number | null; remaining: number | null } | null; note?: string;
};
type Health = { provider: string; ok: boolean; latency_ms: number; message: string; checked_at: string; metadata: { modelCount?: number | null; quota?: Quota } };
type Data = { logs: Log[]; daily: Array<{ day: string; requests: number; tokens: number; errors: number; latency: number }>; providers: ProviderSummary[]; checks: Health[]; keys: Array<{ provider: string; label: string; last_used_at: string | null }> };

const formatNumber = (value: number) => new Intl.NumberFormat("en-IN", { notation: value > 9999 ? "compact" : "standard", maximumFractionDigits: 1 }).format(value || 0);
const money = (value: number | null | undefined) => value == null ? "Not reported" : `$${value.toFixed(4)}`;

export function ControlRoom() {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/ai/observability", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not load AI telemetry.");
      setData(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load AI telemetry.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const totals = useMemo(() => {
    const logs = data?.logs || [];
    return {
      requests: data?.providers.reduce((sum, item) => sum + Number(item.requests), 0) || 0,
      tokens: data?.providers.reduce((sum, item) => sum + Number(item.tokens), 0) || 0,
      errors: data?.providers.reduce((sum, item) => sum + Number(item.errors), 0) || 0,
      latency: logs.length ? Math.round(logs.reduce((sum, item) => sum + Number(item.latency_ms || 0), 0) / logs.length) : 0,
      reportedCost: data?.providers.some((item) => Number(item.cost_samples || 0) > 0) ? data.providers.reduce((sum, item) => sum + Number(item.reported_cost || 0), 0) : null,
    };
  }, [data]);

  const latestChecks = data?.checks || [];
  const healthy = latestChecks.filter((item) => item.ok).length;

  return (
    <div className="mx-auto max-w-7xl space-y-6 animate-enter">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-300">NEXUS observability</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">AI Control Room</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">A traceable view of which provider and model NEXUS used, when it ran, which workbench triggered it, and what usage the provider returned.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/settings/api-keys" className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/25 bg-cyan-400/10 px-3.5 py-2.5 text-sm font-semibold text-cyan-100 hover:bg-cyan-400/15"><KeyRound className="h-4 w-4" /> Manage keys</Link>
          <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-slate-300 hover:border-emerald-300/30 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh</button>
        </div>
      </div>

      {error && <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">{error}</div>}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        {[
          { label: "AI requests · 30d", value: formatNumber(totals.requests), icon: Activity, color: "text-emerald-300" },
          { label: "NEXUS tokens", value: formatNumber(totals.tokens), icon: Zap, color: "text-cyan-300" },
          { label: "Failed requests", value: formatNumber(totals.errors), icon: AlertTriangle, color: "text-amber-300" },
          { label: "Avg. latency", value: `${totals.latency} ms`, icon: Gauge, color: "text-sky-300" },
          { label: "Reported cost", value: money(totals.reportedCost), icon: Cpu, color: "text-teal-300" },
        ].map((item) => <div key={item.label} className="rounded-2xl border border-slate-700/70 bg-slate-900/65 p-4"><item.icon className={`h-4 w-4 ${item.color}`} /><p className="mt-3 text-[10px] uppercase tracking-[0.14em] text-slate-500">{item.label}</p><p className="mt-1 text-xl font-semibold tabular-nums text-white">{loading ? "—" : item.value}</p></div>)}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.25fr_.75fr]">
        <section className="rounded-2xl border border-slate-700/70 bg-slate-900/65 p-5">
          <div className="mb-4 flex items-center justify-between"><div><h2 className="font-semibold text-white">Request volume</h2><p className="mt-1 text-xs text-slate-500">Daily AI calls over the last 14 days</p></div><span className="rounded-full border border-emerald-400/20 bg-emerald-400/5 px-2.5 py-1 text-[10px] text-emerald-200">RECENT DATA</span></div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%"><AreaChart data={data?.daily || []} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
              <defs><linearGradient id="nexusRequests" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#34d399" stopOpacity={0.32} /><stop offset="100%" stopColor="#34d399" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke="#243644" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="day" tick={{ fill: "#8295a1", fontSize: 10 }} tickFormatter={(value) => String(value).slice(5)} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: "#8295a1", fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={{ background: "#08141d", border: "1px solid #23434a", borderRadius: 12, color: "#e5f7f5", fontSize: 12 }} /><Area type="monotone" dataKey="requests" stroke="#34d399" strokeWidth={2} fill="url(#nexusRequests)" activeDot={{ r: 4, fill: "#67e8f9" }} />
            </AreaChart></ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-700/70 bg-slate-900/65 p-5">
          <div className="mb-4 flex items-center justify-between"><div><h2 className="font-semibold text-white">Provider health</h2><p className="mt-1 text-xs text-slate-500">Latest key checks</p></div><span className="text-sm font-semibold text-emerald-200">{healthy}/{latestChecks.length} healthy</span></div>
          {latestChecks.length === 0 && <div className="rounded-xl border border-dashed border-slate-700 p-5 text-center"><HelpCircle className="mx-auto h-5 w-5 text-slate-500" /><p className="mt-2 text-xs text-slate-400">No health checks recorded yet.</p><Link href="/settings/api-keys" className="mt-2 inline-block text-xs text-cyan-200">Test an API key →</Link></div>}
          <div className="space-y-2">{latestChecks.map((check) => <div key={check.provider} className="flex items-center justify-between gap-3 rounded-xl border border-slate-700/60 bg-slate-950/35 px-3 py-2.5"><div className="min-w-0"><div className="flex items-center gap-2"><span className={`h-1.5 w-1.5 rounded-full ${check.ok ? "bg-emerald-400" : "bg-rose-400"}`} /><span className="text-sm font-medium capitalize text-slate-200">{check.provider}</span></div><p className="mt-1 truncate text-[10px] text-slate-500">{check.message}</p>{check.metadata.quota?.available && <div className="mt-1 space-y-1 text-[10px] leading-4 text-cyan-200">
              <p>{check.metadata.quota.remaining == null ? "No key-cap remaining value" : `$${check.metadata.quota.remaining.toFixed(4)} key cap remaining`}{check.metadata.quota.used == null ? "" : ` · lifetime spend $${check.metadata.quota.used.toFixed(4)}`}{check.metadata.quota.accountRemaining == null ? "" : ` · account credits $${check.metadata.quota.accountRemaining.toFixed(2)} remaining`}{check.metadata.quota.reset ? ` · cap resets ${check.metadata.quota.reset}` : ""}</p>
              {(check.metadata.quota.usageDaily != null || check.metadata.quota.usageWeekly != null || check.metadata.quota.usageMonthly != null) && <p className="text-slate-500">OpenRouter spend windows: today {check.metadata.quota.usageDaily == null ? "—" : `$${check.metadata.quota.usageDaily.toFixed(4)}`} · 7d {check.metadata.quota.usageWeekly == null ? "—" : `$${check.metadata.quota.usageWeekly.toFixed(4)}`} · month {check.metadata.quota.usageMonthly == null ? "—" : `$${check.metadata.quota.usageMonthly.toFixed(4)}`}</p>}
              {check.metadata.quota.freeModelDailyRequests && <p className="text-slate-500">Free models today: {check.metadata.quota.freeModelDailyRequests.used ?? "—"} used / {check.metadata.quota.freeModelDailyRequests.limit ?? "—"} · {check.metadata.quota.freeModelDailyRequests.remaining ?? "—"} left</p>}
            </div>}</div><div className="shrink-0 text-right"><p className={`text-xs font-semibold ${check.ok ? "text-emerald-300" : "text-rose-300"}`}>{check.ok ? "Healthy" : "Issue"}</p><p className="text-[10px] text-slate-500">{check.latency_ms} ms</p></div></div>)}</div>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-700/70 bg-slate-900/65 p-5">
          <div className="mb-4"><h2 className="font-semibold text-white">Provider usage mix</h2><p className="mt-1 text-xs text-slate-500">Tokens observed inside NEXUS in the last 30 days</p></div>
          <div className="h-64 w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={data?.providers || []} margin={{ top: 8, right: 8, left: -16, bottom: 8 }}><CartesianGrid stroke="#243644" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="provider" tick={{ fill: "#8295a1", fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: "#8295a1", fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={{ background: "#08141d", border: "1px solid #23434a", borderRadius: 12, color: "#e5f7f5", fontSize: 12 }} /><Bar dataKey="tokens" fill="#22d3ee" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </section>

        <section className="rounded-2xl border border-slate-700/70 bg-slate-900/65 p-5">
          <div className="mb-4"><h2 className="font-semibold text-white">Provider breakdown</h2><p className="mt-1 text-xs text-slate-500">Observed activity and measured cost, when available</p></div>
          <div className="space-y-2">{(data?.providers || []).map((provider) => <div key={provider.provider} className="grid grid-cols-[1fr_auto_auto] items-center gap-4 rounded-xl border border-slate-700/60 bg-slate-950/35 px-3 py-3"><div><p className="text-sm font-semibold capitalize text-slate-200">{provider.provider}</p><p className="mt-1 text-[10px] text-slate-500">{formatNumber(provider.requests)} requests · {formatNumber(provider.tokens)} tokens</p></div><div className="text-right"><p className="text-xs text-slate-300">{Math.round(provider.latency)} ms</p><p className="text-[10px] text-slate-500">avg. latency</p></div><div className="text-right"><p className="text-xs text-cyan-200">{money(provider.reported_cost)}</p><p className="text-[10px] text-slate-500">reported cost</p></div></div>)}{(!data?.providers || data.providers.length === 0) && <p className="py-10 text-center text-sm text-slate-500">No provider requests recorded yet.</p>}</div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-700/70 bg-slate-900/65 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold text-white">Credential inventory</h2><p className="mt-1 text-xs text-slate-500">Saved provider labels and last-used activity — never the key material</p></div><Link href="/settings/api-keys" className="text-xs font-semibold text-cyan-200 hover:underline">Manage credentials →</Link></div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{(data?.keys || []).map((key) => <div key={key.provider} className="rounded-xl border border-slate-700/60 bg-slate-950/35 px-3 py-3"><div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold capitalize text-slate-200">{key.provider}</p><span className="rounded-full border border-emerald-400/15 bg-emerald-400/5 px-2 py-0.5 text-[9px] text-emerald-200">encrypted</span></div><p className="mt-1 truncate text-[11px] text-slate-500">{key.label || key.provider}</p><p className="mt-2 text-[10px] text-slate-500">Last used: {key.last_used_at ? new Date(key.last_used_at).toLocaleString() : "Not used yet"}</p></div>)}{(!data?.keys || data.keys.length === 0) && <div className="rounded-xl border border-dashed border-slate-700 px-4 py-5 text-center sm:col-span-2 xl:col-span-3"><p className="text-sm text-slate-400">No personal provider keys stored on this account.</p><p className="mt-1 text-xs text-slate-600">Server environment keys may still be selected as fallback for AI requests.</p></div>}</div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-900/65">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4"><div><h2 className="font-semibold text-white">Recent request traces</h2><p className="mt-1 text-xs text-slate-500">Model · feature · agent · timestamp · observed usage · result</p></div><span className="text-xs text-slate-500">Last {data?.logs.length || 0} requests</span></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-xs"><thead className="bg-slate-950/50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3">Request</th><th className="px-3 py-3">Feature / agent</th><th className="px-3 py-3">Usage</th><th className="px-3 py-3">Latency</th><th className="px-3 py-3">When</th><th className="px-5 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-800/80">{(data?.logs || []).map((log) => <tr key={log.id} className="hover:bg-slate-800/20"><td className="px-5 py-3"><p className="font-semibold capitalize text-slate-200">{log.provider} <span className="font-normal text-slate-600">/</span> {log.model}</p><p className="mt-1 font-mono text-[10px] text-slate-600">NEXUS trace · {log.request_id || log.id}</p>{log.provider_request_id && <p className="mt-1 font-mono text-[10px] text-cyan-300/70">Provider generation · {log.provider_request_id}</p>}</td><td className="px-3 py-3"><p className="text-slate-300">{log.feature}</p><p className="mt-1 text-[10px] text-slate-600">Agent: {log.agent_id || "general"}</p></td><td className="px-3 py-3 text-slate-300">{formatNumber(Number(log.total_tokens))} tokens<p className="mt-1 text-[10px] text-slate-600">in {formatNumber(Number(log.input_tokens))} · out {formatNumber(Number(log.output_tokens))}</p><p className="mt-1 text-[9px] uppercase tracking-wider text-slate-600">{log.usage_source === "provider" ? "provider-reported" : log.usage_source === "estimated" ? "NEXUS estimate" : "no token data"}</p></td><td className="px-3 py-3 tabular-nums text-slate-300">{log.latency_ms} ms</td><td className="px-3 py-3 text-slate-400">{new Date(log.created_at).toLocaleString()}</td><td className="px-5 py-3"><span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] ${log.status === "success" ? "bg-emerald-400/10 text-emerald-200" : log.status === "unconfigured" ? "bg-amber-400/10 text-amber-200" : "bg-rose-400/10 text-rose-200"}`}>{log.status === "success" ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}{log.status}</span><p className="mt-1 text-[10px] text-slate-500">HTTP {log.http_status ?? "—"}{log.cost_usd == null ? " · cost not reported" : ` · ${money(log.cost_usd)}`}</p>{log.cost_usd != null && <p className="mt-1 text-[9px] uppercase tracking-wider text-cyan-300/60">{log.cost_source === "generation_api" ? "generation lookup" : "provider response"}</p>}{log.error_message && <p className="mt-1 max-w-40 truncate text-[10px] text-rose-300" title={log.error_message}>{log.error_message}</p>}</td></tr>)}</tbody></table></div>
        {(data?.logs || []).length === 0 && <p className="p-8 text-center text-sm text-slate-500">Your AI request traces will appear here after a request is made through NEXUS.</p>}
      </section>

      <div className="grid gap-3 md:grid-cols-3"><div className="rounded-xl border border-emerald-400/15 bg-emerald-400/5 p-4"><ShieldCheck className="h-4 w-4 text-emerald-300" /><p className="mt-2 text-xs font-semibold text-emerald-100">Privacy-aware traces</p><p className="mt-1 text-[11px] leading-5 text-slate-500">Prompts and API secrets are not written into this log. Feature labels and token metadata are stored.</p></div><div className="rounded-xl border border-cyan-400/15 bg-cyan-400/5 p-4"><ArrowDownRight className="h-4 w-4 text-cyan-300" /><p className="mt-2 text-xs font-semibold text-cyan-100">Provider-reported values</p><p className="mt-1 text-[11px] leading-5 text-slate-500">Per-call usage and costs are labelled by source. Issuer account totals are shown only when the provider makes an authorized reporting endpoint available.</p></div><div className="rounded-xl border border-sky-400/15 bg-sky-400/5 p-4"><Clock className="h-4 w-4 text-sky-300" /><p className="mt-2 text-xs font-semibold text-sky-100">Local request history</p><p className="mt-1 text-[11px] leading-5 text-slate-500">History reflects calls made through this NEXUS account, not all activity in the provider's external account.</p></div></div>
    </div>
  );
}
