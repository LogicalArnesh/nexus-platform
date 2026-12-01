"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

type Metric = {
  key: string;
  used: number;
  limit: number;
  percent: number;
  remaining: number;
};

type Usage = {
  plan: string;
  planLabel: string;
  isUnlimited: boolean;
  periodStart: string;
  metrics: Metric[];
};

const LABELS: Record<string, string> = {
  ai_tokens: "AI tokens",
  ai_requests: "AI requests",
  passes: "Passes",
  emails: "Emails sent",
  events: "Events",
  storage_mb: "Storage (MB)",
};

function fmt(n: number) {
  if (n >= Number.MAX_SAFE_INTEGER / 2) return "\u221e";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export default function UsagePage() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [emailing, setEmailing] = useState(false);
  const [emailMsg, setEmailMsg] = useState("");

  useEffect(() => {
    fetch("/api/usage")
      .then(async (r) => {
        if (r.status === 401) {
          setError("Sign in to view usage.");
          return null;
        }
        if (!r.ok) {
          const d = await r.json().catch(() => ({}));
          setError(d.error || "Failed to load usage");
          return null;
        }
        return r.json();
      })
      .then((d) => d && setUsage(d.usage))
      .catch(() => setError("Network error"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-nexus-bg text-white">
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-violet-400/80">Billing \u00b7 Quotas</p>
            <h1 className="text-3xl font-bold mt-1">Usage</h1>
            <p className="text-sm text-nexus-muted mt-1">
              Current period limits, consumption, and remaining capacity.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={emailing || !!error}
              onClick={async () => {
                setEmailMsg("");
                setEmailing(true);
                try {
                  const res = await fetch("/api/usage/email", { method: "POST" });
                  const d = await res.json();
                  if (!res.ok) setEmailMsg(d.error || "Failed to email");
                  else setEmailMsg("Report sent to your email (PDF + text).");
                } catch {
                  setEmailMsg("Network error");
                } finally {
                  setEmailing(false);
                }
              }}
            >
              {emailing ? "Sending\u2026" : "Email me report"}
            </Button>
            <Link href="/dashboard"><Button variant="outline" size="sm">Dashboard</Button></Link>
            <Link href="/settings/api-keys"><Button size="sm">API keys</Button></Link>
          </div>
        </div>

        {emailMsg && (
          <div className={`text-sm rounded-xl px-4 py-2 border ${
            emailMsg.includes("sent") ? "border-emerald-500/30 text-emerald-300" : "border-red-500/30 text-red-300"
          }`}>
            {emailMsg}
          </div>
        )}

        {loading && (
          <div className="rounded-2xl border border-nexus-border bg-nexus-card/40 p-8 text-sm text-nexus-muted">
            Loading usage\u2026
          </div>
        )}

        {error && !loading && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-sm text-amber-100">
            {error}{" "}
            {error.includes("Sign in") && (
              <Link href="/auth/login" className="text-violet-300 underline ml-1">Sign in</Link>
            )}
          </div>
        )}

        {usage && (
          <>
            <div className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-6">
              <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
                <div>
                  <p className="text-xs text-nexus-muted">Active plan</p>
                  <p className="text-2xl font-semibold text-white">{usage.planLabel}</p>
                  {usage.isUnlimited && (
                    <p className="text-xs text-emerald-400 mt-1">Unlimited \u00b7 platform admin</p>
                  )}
                </div>
                {usage.periodStart && (
                  <p className="text-xs text-nexus-muted">Period started {usage.periodStart.slice(0, 10)}</p>
                )}
              </div>
              <div className="space-y-5">
                {usage.metrics.map((m) => (
                  <div key={m.key}>
                    <div className="flex justify-between text-sm mb-1.5">
                      <span className="text-nexus-muted">{LABELS[m.key] || m.key}</span>
                      <span className="text-white/90 tabular-nums">
                        {fmt(m.used)} / {fmt(m.limit)}
                        <span className="text-nexus-muted ml-2">
                          {usage.isUnlimited ? "\u2014" : `${m.percent}%`}
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-nexus-bg overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-500 via-indigo-500 to-cyan-400 transition-all"
                        style={{
                          width: `${usage.isUnlimited ? 3 : Math.min(100, Math.max(2, m.percent))}%`,
                        }}
                      />
                    </div>
                    {!usage.isUnlimited && (
                      <p className="text-[11px] text-nexus-muted mt-1">{fmt(m.remaining)} remaining</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <p className="text-xs text-nexus-muted leading-relaxed">
              When a limit is reached, NEXUS blocks that action and emails a usage notice with PDF breakdown.
              Use <strong>Email me report</strong> anytime for a professional summary. Admin accounts are never limited.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
