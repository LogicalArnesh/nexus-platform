"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Ticket } from "lucide-react";

type PassRow = {
  id: string;
  token?: string;
  attendee_name?: string;
  attendee_email?: string;
  status?: string;
  event_title?: string;
};

export default function DemoPassesPage() {
  const [passes, setPasses] = useState<PassRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/passes")
      .then(async (r) => {
        if (r.status === 401) {
          setError("Sign in to view passes.");
          return null;
        }
        if (!r.ok) {
          const d = await r.json().catch(() => ({}));
          setError(d.error || "Failed to load passes");
          return null;
        }
        return r.json();
      })
      .then((d) => {
        if (d?.passes) setPasses(d.passes);
        else if (Array.isArray(d)) setPasses(d);
      })
      .catch(() => setError("Network error"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-nexus-bg text-white px-4 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-violet-400/80">Access</p>
          <h1 className="text-2xl font-bold mt-1">Passes</h1>
          <p className="text-sm text-nexus-muted">
            Unique QR tokens for offline scan or online join confirmation.
          </p>
        </div>
        {loading && <p className="text-sm text-nexus-muted">Loading\u2026</p>}
        {error && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
            {error}{" "}
            {error.includes("Sign in") && (
              <Link href="/auth/login" className="text-violet-300 underline">
                Sign in
              </Link>
            )}
          </div>
        )}
        <div className="space-y-2">
          {passes.map((p) => (
            <div
              key={p.id}
              className="rounded-xl border border-nexus-border bg-nexus-card/40 px-4 py-3 flex flex-wrap items-center gap-3 text-sm"
            >
              <Ticket className="h-4 w-4 text-violet-400" />
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{p.attendee_name || "Guest"}</p>
                <p className="text-xs text-nexus-muted truncate">
                  {p.attendee_email} · {p.event_title || "Event"}
                </p>
              </div>
              <span className="text-[10px] uppercase text-nexus-muted">{p.status || "issued"}</span>
              {p.token && (
                <Link href={`/v/${p.token}`} className="text-xs text-violet-400">
                  Open
                </Link>
              )}
            </div>
          ))}
          {!loading && !error && passes.length === 0 && (
            <p className="text-sm text-nexus-muted">No passes yet. Create an event and register attendees.</p>
          )}
        </div>
        <Link href="/dashboard" className="text-sm text-violet-400">
          \u2190 Dashboard
        </Link>
      </div>
    </div>
  );
}
