"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ScanLine, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type EventRow = {
  id: string;
  name: string;
  status: string;
  mode?: string;
  venue?: string | null;
  starts_at?: string | null;
};

export default function ScanHubPage() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/events")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load events");
        setEvents((d.events || []) as EventRow[]);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-nexus-bg text-white px-4 py-10">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-start gap-3">
          <div className="h-12 w-12 rounded-2xl bg-violet-500/20 border border-violet-500/30 flex items-center justify-center">
            <ScanLine className="h-6 w-6 text-violet-300" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-violet-400/80">Gate · Attendance</p>
            <h1 className="text-2xl font-bold mt-1">Scanner</h1>
            <p className="text-sm text-nexus-muted mt-1">
              Choose a program. Registration can be paused while gate attendance remains active; duplicate scans are rejected.
            </p>
          </div>
        </div>

        {loading && (
          <div className="flex items-center gap-2 text-sm text-nexus-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading programs…
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        <div className="space-y-3">
          {events.map((ev) => (
            <Link
              key={ev.id}
              href={`/scan/${ev.id}`}
              className="block rounded-2xl border border-nexus-border bg-nexus-card/50 p-4 hover:border-violet-500/40 transition-colors"
            >
              <div className="flex justify-between gap-2">
                <h2 className="font-semibold">{ev.name}</h2>
                <span className="text-[10px] uppercase text-violet-300">{ev.status === "published" ? "Registration open" : "Registration paused"} · {ev.mode || "offline"}</span>
              </div>
              <p className="text-xs text-nexus-muted mt-1">
                {[ev.venue, ev.starts_at].filter(Boolean).join(" · ") || "Open gate scanner"}
              </p>
            </Link>
          ))}
          {!loading && !error && events.length === 0 && (
            <div className="rounded-2xl border border-nexus-border bg-nexus-card/40 p-6 text-sm text-nexus-muted">
              No published programs yet. Create and publish an event from the dashboard, then return here.
              <div className="mt-3">
                <Link href="/workspace/demo/events/new">
                  <Button size="sm">Create program</Button>
                </Link>
              </div>
            </div>
          )}
        </div>

        <Link href="/dashboard" className="text-sm text-violet-400 hover:text-violet-300">
          ← Dashboard
        </Link>
      </div>
    </div>
  );
}
