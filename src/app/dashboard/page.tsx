"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LiveStatsBar } from "@/components/dashboard/live-stats";
import { DbStatusPill } from "@/components/landing/db-status";
import { Button } from "@/components/ui/button";

type EventRow = {
  id: string;
  name: string;
  status: string;
  starts_at?: string | null;
  attendees?: number;
  passes?: number;
};

export default function DashboardPage() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<{ fullName?: string; email?: string; role?: string } | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setUser(d.user || null))
      .catch(() => setUser(null));
    fetch("/api/events")
      .then((r) => r.json())
      .then((d) => {
        setEvents(d.events || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const published = events.filter((e) => e.status === "published").length;
  const totalAttendees = events.reduce((s, e) => s + (e.attendees || 0), 0);
  const totalPasses = events.reduce((s, e) => s + (e.passes || 0), 0);

  return (
    <div className="space-y-8 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-sm text-nexus-muted">Welcome back</p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            {user?.fullName || "Operator"}{" "}
            <span className="text-nexus-muted text-base font-normal">
              {user?.role ? `· ${user.role}` : ""}
            </span>
          </h1>
        </div>
        <DbStatusPill />
      </div>

      <LiveStatsBar />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Programs", value: events.length, href: "/workspace/default/events" },
          { label: "Published", value: published, href: "/events" },
          { label: "Attendees", value: totalAttendees, href: "/workspace/default/events" },
          { label: "Passes", value: totalPasses, href: "/workspace/default/passes" },
        ].map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className="rounded-2xl border border-nexus-border bg-nexus-card/60 p-4 hover:border-nexus-primary/50 hover:shadow-glow-sm transition-all duration-300 hover:-translate-y-0.5"
          >
            <div className="text-xs uppercase tracking-wider text-nexus-muted">{c.label}</div>
            <div className="mt-1 text-2xl font-bold tabular-nums">
              {loading ? "—" : c.value}
            </div>
          </Link>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold">Quick actions</h2>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Link href="/workspace/default/events/new">
              <Button className="w-full hover-lift">Create program</Button>
            </Link>
            <Link href="/events">
              <Button variant="outline" className="w-full hover-lift">
                Public programs
              </Button>
            </Link>
            <Link href="/workspace/default/ai">
              <Button variant="outline" className="w-full hover-lift">
                AI workspace
              </Button>
            </Link>
            <Link href="/settings/api-keys">
              <Button variant="outline" className="w-full hover-lift">
                API keys
              </Button>
            </Link>
          </div>
        </section>

        <section className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold">Recent programs</h2>
            <Link href="/workspace/default/events" className="text-xs text-nexus-primary hover:underline">
              View all
            </Link>
          </div>
          {loading && <p className="text-sm text-nexus-muted animate-pulse">Loading…</p>}
          {!loading && events.length === 0 && (
            <p className="text-sm text-nexus-muted">
              No programs yet. Create your first event to generate passes and track attendance.
            </p>
          )}
          <ul className="space-y-2">
            {events.slice(0, 5).map((e) => (
              <li key={e.id}>
                <Link
                  href={`/workspace/default/events/${e.id}`}
                  className="flex items-center justify-between rounded-xl border border-nexus-border/60 bg-nexus-bg/40 px-3 py-2.5 hover:border-nexus-primary/40 transition"
                >
                  <div>
                    <div className="text-sm font-medium">{e.name}</div>
                    <div className="text-[11px] text-nexus-muted">
                      {e.attendees ?? 0} attendees · {e.passes ?? 0} passes
                    </div>
                  </div>
                  <span
                    className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                      e.status === "published"
                        ? "border-emerald-500/30 text-emerald-400 bg-emerald-500/10"
                        : "border-nexus-border text-nexus-muted"
                    }`}
                  >
                    {e.status}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
