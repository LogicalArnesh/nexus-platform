"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity, ArrowUpRight, Bot, CalendarDays, CheckCircle2, Clock3,
  Cpu, KeyRound, Ticket, Users, Sparkles,
} from "lucide-react";
import { LiveStatsBar } from "@/components/dashboard/live-stats";
import { DbStatusPill } from "@/components/landing/db-status";

type UsageMetric = {
  key: string;
  used: number;
  limit: number;
  remaining: number;
  percent: number;
};
type User = {
  id: string;
  email: string;
  fullName: string | null;
  role: string;
  isAdmin: boolean;
  plan: string;
  usage?: { planLabel: string; isUnlimited: boolean; metrics: UsageMetric[] };
};
type EventRow = {
  id: string;
  name: string;
  description?: string | null;
  status: string;
  mode?: string;
  starts_at?: string | null;
  venue?: string | null;
  attendees?: number;
  passes?: number;
  is_paid?: number;
  price_cents?: number;
  currency?: string;
};

function formatLimit(value: number) {
  if (value >= Number.MAX_SAFE_INTEGER / 2) return "Unlimited";
  return value.toLocaleString("en-IN");
}

export default function DashboardPage() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const meResponse = await fetch("/api/auth/me", { cache: "no-store" });
        const meData = await meResponse.json();
        if (!meResponse.ok || !meData.user) throw new Error("Your account session could not be loaded.");
        if (!active) return;
        const currentUser = { ...meData.user, usage: meData.usage } as User;
        setUser(currentUser);

        const eventsResponse = await fetch(currentUser.isAdmin ? "/api/events" : "/api/public/events", { cache: "no-store" });
        const eventData = await eventsResponse.json();
        if (!eventsResponse.ok) throw new Error(eventData.error || "Could not load programs.");
        if (active) setEvents(eventData.events || []);
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Dashboard could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  const published = useMemo(() => events.filter((event) => event.status === "published"), [events]);
  const totalAttendees = events.reduce((sum, event) => sum + (event.attendees || 0), 0);
  const totalPasses = events.reduce((sum, event) => sum + (event.passes || 0), 0);
  const tokenMetric = user?.usage?.metrics.find((metric) => metric.key === "ai_tokens");
  const requestMetric = user?.usage?.metrics.find((metric) => metric.key === "ai_requests");

  if (loading) {
    return <div className="py-20 text-center text-sm text-nexus-muted animate-pulse">Loading your NEXUS workspace…</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-500/20 bg-rose-500/5 p-6 text-center">
        <h1 className="text-lg font-semibold text-white">Sign in to NEXUS</h1>
        <p className="mt-2 text-sm text-slate-400">{error || "Your account could not be verified. Sign in again to load your workspace."}</p>
        <Link href="/auth/login" className="mt-4 inline-flex rounded-xl bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950">Sign in</Link>
      </div>
    );
  }

  if (!user.isAdmin) {
    return (
      <div className="mx-auto max-w-6xl space-y-7 animate-enter">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">Member workspace</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Welcome, {user.fullName || "Member"}</h1>
            <p className="mt-2 text-sm text-slate-400">Your personal AI workspace, usage allowance and public programs.</p>
            <p className="mt-1 text-xs text-slate-500">Account email · <span className="text-cyan-200">{user.email}</span></p>
          </div>
          <DbStatusPill />
        </div>

        {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</p>}

        <section className="rounded-3xl border border-emerald-400/20 bg-gradient-to-br from-emerald-400/10 via-cyan-400/5 to-transparent p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">NEXUS AI</p>
              <h2 className="mt-2 text-2xl font-bold text-white">Your AI chat is ready</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Chat with supported AI providers, use specialist assistants, and keep your own provider keys securely linked to this account.</p>
            </div>
            <div className="rounded-2xl border border-emerald-300/20 bg-slate-950/40 p-3 text-emerald-200"><Bot className="h-7 w-7" /></div>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/workspace/member/ai" className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"><Bot className="h-4 w-4" /> Open AI chat <ArrowUpRight className="h-4 w-4" /></Link>
            <Link href="/settings/api-keys" className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/25 bg-cyan-300/5 px-4 py-2.5 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/10"><KeyRound className="h-4 w-4" /> Configure AI providers</Link>
            <Link href="/usage" className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-sm text-slate-300 transition hover:bg-white/5">Usage details</Link>
            <Link href="/dashboard/apps" className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-sm text-slate-300 transition hover:border-cyan-300/30 hover:bg-white/5"><Sparkles className="h-4 w-4 text-cyan-300" /> Explore mini-apps</Link>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-nexus-border bg-nexus-card/60 p-5">
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-xs uppercase tracking-wider text-nexus-muted">AI token allowance</p><p className="mt-2 text-3xl font-bold tabular-nums">{formatLimit(tokenMetric?.remaining ?? 0)}</p><p className="mt-1 text-xs text-nexus-muted">tokens remaining this period</p></div>
              <Cpu className="h-6 w-6 text-emerald-300" />
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-300 transition-all" style={{ width: `${Math.min(100, tokenMetric?.percent || 0)}%` }} /></div>
            <p className="mt-2 text-xs text-slate-500">{formatLimit(tokenMetric?.used ?? 0)} used of {formatLimit(tokenMetric?.limit ?? 0)}</p>
          </div>
          <div className="rounded-2xl border border-nexus-border bg-nexus-card/60 p-5">
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-xs uppercase tracking-wider text-nexus-muted">AI requests</p><p className="mt-2 text-3xl font-bold tabular-nums">{formatLimit(requestMetric?.remaining ?? 0)}</p><p className="mt-1 text-xs text-nexus-muted">requests remaining this period</p></div>
              <Activity className="h-6 w-6 text-cyan-300" />
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-400 transition-all" style={{ width: `${Math.min(100, requestMetric?.percent || 0)}%` }} /></div>
            <p className="mt-2 text-xs text-slate-500">{formatLimit(requestMetric?.used ?? 0)} used of {formatLimit(requestMetric?.limit ?? 0)} · {user.usage?.planLabel || "Free"} plan</p>
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Public programs</p><h2 className="mt-1 text-xl font-semibold text-white">Currently active events</h2><p className="mt-1 text-sm text-slate-400">Browse published events and register using the email attached to your NEXUS account.</p></div>
            <Link href="/events" className="text-sm font-semibold text-cyan-200 hover:underline">Browse all programs →</Link>
          </div>
          {published.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-nexus-border p-8 text-center">
              <CalendarDays className="mx-auto h-8 w-8 text-cyan-300" />
              <p className="mt-3 font-medium text-white">No active programs right now</p>
              <p className="mt-1 text-sm text-nexus-muted">New published programs will appear here. You cannot create or manage programs from a member account.</p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {published.slice(0, 6).map((event) => (
                <Link key={event.id} href={`/e/${event.id}`} className="group rounded-2xl border border-nexus-border bg-nexus-card/55 p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-cyan-300/35">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-semibold text-white group-hover:text-cyan-100">{event.name}</h3>
                    {event.is_paid ? <span className="rounded-full border border-amber-400/25 bg-amber-400/10 px-2 py-1 text-[10px] font-semibold text-amber-200">PAID</span> : <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 text-[10px] font-semibold text-emerald-200">FREE</span>}
                  </div>
                  {event.description ? <p className="mt-2 line-clamp-2 text-sm text-slate-400">{event.description}</p> : null}
                  <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-500">
                    {event.starts_at ? <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" />{new Date(event.starts_at).toLocaleString()}</span> : null}
                    {event.venue ? <span>{event.venue}</span> : null}
                    <span className="inline-flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />{event.attendees || 0} registered</span>
                  </div>
                  {event.is_paid ? <p className="mt-3 text-sm font-semibold text-amber-200">₹{((event.price_cents || 0) / 100).toFixed(2)}</p> : <p className="mt-3 text-sm font-semibold text-emerald-200">Free registration</p>}
                  <p className="mt-3 text-sm font-semibold text-cyan-200">View details & register →</p>
                </Link>
              ))}
            </div>
          )}
        </section>

        <p className="text-xs text-slate-600">Member access · AI chat, personal provider settings, usage reports and public event registration.</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-enter">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-sm text-nexus-muted">Platform administration</p><h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{user?.fullName || "Arnesh Barik"} <span className="text-base font-normal text-emerald-300">· Administrator</span></h1><p className="mt-1 text-xs text-slate-500">{user?.email}</p></div>
        <DbStatusPill />
      </div>
      <LiveStatsBar />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Programs", value: events.length, href: "/workspace/admin/events" },
          { label: "Published", value: published.length, href: "/events" },
          { label: "Attendees", value: totalAttendees, href: "/workspace/admin/events" },
          { label: "Passes", value: totalPasses, href: "/workspace/admin/passes" },
        ].map((card) => <Link key={card.label} href={card.href} className="rounded-2xl border border-nexus-border bg-nexus-card/60 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300/40 hover:shadow-glow-sm"><div className="text-xs uppercase tracking-wider text-nexus-muted">{card.label}</div><div className="mt-1 text-2xl font-bold tabular-nums">{card.value}</div></Link>)}
      </div>

      <section className="rounded-2xl border border-emerald-400/15 bg-gradient-to-br from-emerald-400/10 via-cyan-400/5 to-transparent p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300">Platform owner console</p><h2 className="mt-1 text-xl font-semibold text-white">NEXUS administration</h2><p className="mt-1 text-xs text-slate-400">Manage programs, paid UPI registration, passes, users and platform telemetry.</p></div><Link href="/workspace/admin/events/new" className="inline-flex items-center gap-2 rounded-xl border border-emerald-300/25 bg-emerald-300/10 px-3.5 py-2.5 text-sm font-semibold text-emerald-100">Create program <ArrowUpRight className="h-4 w-4" /></Link></div>
        <div className="mt-4 flex flex-wrap gap-2"><Link href="/dashboard/control-room" className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/20 bg-cyan-400/5 px-3 py-2 text-xs text-cyan-100"><Activity className="h-3.5 w-3.5" /> AI Control Room</Link><Link href="/dashboard/apps" className="inline-flex items-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-xs text-emerald-100"><Ticket className="h-3.5 w-3.5" /> Mini-app studio</Link><Link href="/workspace/admin/team" className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/20 bg-cyan-400/5 px-3 py-2 text-xs text-cyan-100"><Users className="h-3.5 w-3.5" /> User & gate access</Link></div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-5">
          <h2 className="mb-4 font-semibold">Platform controls</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Link href="/workspace/admin/events/new" className="rounded-xl bg-emerald-400 px-3 py-3 text-center text-sm font-semibold text-slate-950 hover:bg-emerald-300">Create program</Link>
            <Link href="/workspace/admin/events" className="rounded-xl border border-nexus-border px-3 py-3 text-center text-sm hover:bg-white/5">Manage programs</Link>
            <Link href="/events" className="rounded-xl border border-nexus-border px-3 py-3 text-center text-sm hover:bg-white/5">Public programs</Link>
            <Link href="/scan" className="rounded-xl border border-nexus-border px-3 py-3 text-center text-sm hover:bg-white/5">Gate scanner</Link>
            <Link href="/workspace/admin/passes" className="rounded-xl border border-nexus-border px-3 py-3 text-center text-sm hover:bg-white/5">Pass inventory</Link>
            <Link href="/workspace/member/ai" className="rounded-xl border border-nexus-border px-3 py-3 text-center text-sm hover:bg-white/5">AI workspace</Link>
            <Link href="/settings/api-keys" className="rounded-xl border border-nexus-border px-3 py-3 text-center text-sm hover:bg-white/5">Provider keys</Link>
            <Link href="/usage" className="rounded-xl border border-nexus-border px-3 py-3 text-center text-sm hover:bg-white/5">Usage & reports</Link>
            <Link href="/workspace/admin/communications" className="rounded-xl border border-nexus-border px-3 py-3 text-center text-sm hover:bg-white/5">Email tools</Link>
          </div>
          <p className="mt-4 text-[11px] leading-relaxed text-nexus-muted">The platform owner account has unlimited platform quotas. Member accounts are restricted to personal AI tools, usage and public program registration.</p>
        </section>

        <section className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Recent programs</h2><Link href="/workspace/admin/events" className="text-xs text-emerald-300 hover:underline">Manage all</Link></div>
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}
          {events.length === 0 && <p className="text-sm text-nexus-muted">No programs created yet.</p>}
          <ul className="space-y-2">{events.slice(0, 5).map((event) => <li key={event.id}><Link href={`/workspace/admin/events/${event.id}`} className="flex items-center justify-between rounded-xl border border-nexus-border/60 bg-nexus-bg/40 px-3 py-2.5 transition hover:border-emerald-300/30"><div><div className="text-sm font-medium">{event.name}</div><div className="mt-1 text-[11px] text-nexus-muted">{event.attendees ?? 0} attendees · {event.passes ?? 0} passes</div></div><span className={`rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wider ${event.status === "published" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-nexus-border text-nexus-muted"}`}>{event.status}</span></Link></li>)}</ul>
        </section>
      </div>
    </div>
  );
}
