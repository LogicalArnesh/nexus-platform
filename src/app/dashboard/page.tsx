"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, ArrowUpRight, Dumbbell, Grid3X3 } from "lucide-react";
import { LiveStatsBar } from "@/components/dashboard/live-stats";
import { DbStatusPill } from "@/components/landing/db-status";
import { Button } from "@/components/ui/button";

type EventRow = { id: string; name: string; status: string; starts_at?: string | null; attendees?: number; passes?: number };

export default function DashboardPage() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<{ fullName?: string; email?: string; role?: string } | null>(null);

  useEffect(() => {
    fetch("/api/auth/me").then((r) => r.json()).then((d) => setUser(d.user || null)).catch(() => setUser(null));
    fetch("/api/events").then((r) => r.json()).then((d) => { setEvents(d.events || []); setLoading(false); }).catch(() => setLoading(false));
  }, []);

  const published = events.filter((event) => event.status === "published").length;
  const totalAttendees = events.reduce((sum, event) => sum + (event.attendees || 0), 0);
  const totalPasses = events.reduce((sum, event) => sum + (event.passes || 0), 0);

  return (
    <div className="space-y-8 animate-enter">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-sm text-nexus-muted">Welcome back</p><h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{user?.fullName || "Operator"} <span className="text-base font-normal text-nexus-muted">{user?.role ? `· ${user.role}` : ""}</span></h1></div>
        <DbStatusPill />
      </div>
      <LiveStatsBar />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Programs", value: events.length, href: "/workspace/demo/events" },
          { label: "Published", value: published, href: "/events" },
          { label: "Attendees", value: totalAttendees, href: "/workspace/demo/events" },
          { label: "Passes", value: totalPasses, href: "/workspace/demo/passes" },
        ].map((card) => <Link key={card.label} href={card.href} className="rounded-2xl border border-nexus-border bg-nexus-card/60 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300/40 hover:shadow-glow-sm"><div className="text-xs uppercase tracking-wider text-nexus-muted">{card.label}</div><div className="mt-1 text-2xl font-bold tabular-nums">{loading ? "—" : card.value}</div></Link>)}
      </div>

      <section className="rounded-2xl border border-emerald-400/15 bg-gradient-to-br from-emerald-400/10 via-cyan-400/5 to-transparent p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300">NEXUS workbench suite</p><h2 className="mt-1 text-xl font-semibold text-white">Thirteen focused apps. One workspace.</h2><p className="mt-1 text-xs text-slate-400">Operations, AI research, design, data, developer tools and productivity.</p></div><Link href="/dashboard/apps" className="inline-flex items-center gap-2 rounded-xl border border-emerald-300/25 bg-emerald-300/10 px-3.5 py-2.5 text-sm font-semibold text-emerald-100">Open mini-app studio <ArrowUpRight className="h-4 w-4" /></Link></div>
        <div className="mt-4 flex flex-wrap gap-2"><Link href="/dashboard/control-room" className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/20 bg-cyan-400/5 px-3 py-2 text-xs text-cyan-100"><Activity className="h-3.5 w-3.5" /> AI Control Room</Link><Link href="/dashboard/apps" className="inline-flex items-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-xs text-emerald-100"><Grid3X3 className="h-3.5 w-3.5" /> Module directory</Link><Link href="/dashboard/apps/forge" className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/20 bg-cyan-400/5 px-3 py-2 text-xs text-cyan-100"><Dumbbell className="h-3.5 w-3.5" /> Forge Fitness</Link></div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-5">
          <h2 className="mb-4 font-semibold">Core modules</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Link href="/workspace/demo/events/new"><Button className="w-full">Create program</Button></Link>
            <Link href="/events"><Button variant="outline" className="w-full">Public programs</Button></Link>
            <Link href="/scan"><Button variant="outline" className="w-full">Gate scanner</Button></Link>
            <Link href="/workspace/demo/ai"><Button variant="outline" className="w-full">AI workspace</Button></Link>
            <Link href="/workspace/demo/communications"><Button variant="outline" className="w-full">Email / communications</Button></Link>
            <Link href="/settings/api-keys"><Button variant="outline" className="w-full">Provider keys</Button></Link>
            <Link href="/dashboard/apps/forge"><Button variant="outline" className="w-full">Forge Fitness</Button></Link>
            <Link href="/usage"><Button variant="outline" className="w-full">Usage & PDF report</Button></Link>
            <Link href="/workspace/demo/team"><Button variant="outline" className="w-full">Team / gate staff</Button></Link>
          </div>
          <p className="mt-4 text-[11px] leading-relaxed text-nexus-muted">Add and verify provider keys before using AI. Provider usage and model-level traces are available from the Control Room.</p>
        </section>

        <section className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Recent programs</h2><Link href="/workspace/demo/events" className="text-xs text-emerald-300 hover:underline">View all</Link></div>
          {loading && <p className="animate-pulse text-sm text-nexus-muted">Loading…</p>}
          {!loading && events.length === 0 && <p className="text-sm text-nexus-muted">No programs yet. Create a program, publish it, share the registration link and open the scanner at the gate.</p>}
          <ul className="space-y-2">{events.slice(0, 5).map((event) => <li key={event.id}><Link href="/workspace/demo/events" className="flex items-center justify-between rounded-xl border border-nexus-border/60 bg-nexus-bg/40 px-3 py-2.5 transition hover:border-emerald-300/30"><div><div className="text-sm font-medium">{event.name}</div><div className="mt-1 text-[11px] text-nexus-muted">{event.attendees ?? 0} attendees · {event.passes ?? 0} passes</div></div><span className={`rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wider ${event.status === "published" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-nexus-border text-nexus-muted"}`}>{event.status}</span></Link></li>)}</ul>
        </section>
      </div>
    </div>
  );
}
