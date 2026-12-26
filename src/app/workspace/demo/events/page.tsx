"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Calendar, MapPin, Users, Plus, Ticket } from "lucide-react";

type EventRow = {
  id: string;
  name: string;
  venue?: string | null;
  mode?: string;
  status?: string;
  starts_at?: string | null;
  capacity?: number;
};

export default function DemoEventsPage() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/events")
      .then(async (r) => {
        if (r.status === 401) {
          setError("Sign in to manage events.");
          return null;
        }
        if (!r.ok) {
          const d = await r.json().catch(() => ({}));
          setError(d.error || "Failed to load");
          return null;
        }
        return r.json();
      })
      .then((d) => {
        if (d?.events) setEvents(d.events);
        else if (Array.isArray(d)) setEvents(d);
      })
      .catch(() => setError("Network error"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-nexus-bg text-white px-4 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-violet-400/80">Programs</p>
            <h1 className="text-2xl font-bold mt-1">Events</h1>
            <p className="text-sm text-nexus-muted">Offline, online, and hybrid programs with passes.</p>
          </div>
          <Link href="/workspace/demo/events/new">
            <Button size="sm">
              <Plus className="h-4 w-4 mr-1" /> New event
            </Button>
          </Link>
        </div>

        {loading && <p className="text-sm text-nexus-muted">Loading\u2026</p>}
        {error && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
            {error}{" "}
            {error.includes("Sign in") && (
              <Link href="/auth/login" className="underline text-violet-300">
                Sign in
              </Link>
            )}
          </div>
        )}

        <div className="space-y-3">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-4 hover:border-violet-500/40 transition-colors"
            >
              <div className="flex justify-between gap-2">
                <h2 className="font-semibold">{ev.name}</h2>
                <span className="text-[10px] uppercase tracking-wide text-violet-300">
                  {ev.mode || "offline"}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-nexus-muted">
                {ev.starts_at && (
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3 w-3" /> {String(ev.starts_at).slice(0, 16)}
                  </span>
                )}
                {ev.venue && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> {ev.venue}
                  </span>
                )}
                {ev.capacity != null && (
                  <span className="flex items-center gap-1">
                    <Users className="h-3 w-3" /> {ev.capacity}
                  </span>
                )}
              </div>
              <div className="mt-3 flex gap-2">
                <Link href={`/workspace/demo/events/${ev.id}`}>
                  <Button size="sm">Manage</Button>
                </Link>
                <Link href={`/scan/${ev.id}`}>
                  <Button size="sm" variant="outline">
                    <Ticket className="h-3 w-3 mr-1" /> Scanner
                  </Button>
                </Link>
              </div>
            </div>
          ))}
          {!loading && !error && events.length === 0 && (
            <p className="text-sm text-nexus-muted">No events yet. Create your first program.</p>
          )}
        </div>
        <Link href="/dashboard" className="text-sm text-violet-400">
          \u2190 Dashboard
        </Link>
      </div>
    </div>
  );
}
