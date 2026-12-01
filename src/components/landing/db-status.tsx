"use client";

import { useEffect, useState } from "react";

type Health = {
  ok: boolean;
  database?: { ok: boolean; provider: string; latencyMs: number; error?: string };
};

export function DbStatusPill() {
  const [h, setH] = useState<Health | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setH(d);
      })
      .catch(() => {
        if (!cancelled) setH({ ok: false });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!h) {
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-nexus-border/60 bg-nexus-card/50 px-3 py-1 text-xs text-nexus-muted">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
        Checking database…
      </span>
    );
  }

  const dbOk = h.database?.ok;
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${
        dbOk
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          : "border-red-500/30 bg-red-500/10 text-red-300"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dbOk ? "bg-emerald-400" : "bg-red-400"}`} />
      {dbOk
        ? `Live · Turso connected · ${h.database?.latencyMs ?? 0}ms`
        : `Database offline${h.database?.error ? ` · ${h.database.error}` : ""}`}
    </span>
  );
}
