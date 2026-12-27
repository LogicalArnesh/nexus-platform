"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  CalendarDays, CheckCircle2, Loader2, Mail, MapPin, Phone,
  Search, ShieldCheck, Ticket, Users,
} from "lucide-react";

type PassRow = {
  id: string;
  public_id: string;
  status: string;
  category: string;
  entry_at: string | null;
  exit_at: string | null;
  scanned_at: string | null;
  created_at: string;
  attendee_id: string;
  attendee_name: string;
  attendee_email: string | null;
  attendee_phone: string | null;
  organization: string | null;
  designation: string | null;
  city: string | null;
  notes: string | null;
  event_title: string;
  event_id: string;
  event_venue: string | null;
  event_mode: string | null;
  event_starts_at: string | null;
  event_ends_at: string | null;
};

function formatDate(value: string | null) {
  if (!value) return "Date not set";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function PassesPage() {
  const params = useParams();
  const slug = String(params.slug || "demo");
  const [passes, setPasses] = useState<PassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/passes", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load pass inventory.");
      setPasses((data.passes || []) as PassRow[]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load pass inventory.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return passes.filter((pass) => {
      if (status !== "all" && pass.status !== status) return false;
      if (!q) return true;
      return [
        pass.public_id, pass.attendee_name, pass.attendee_email, pass.attendee_phone,
        pass.organization, pass.designation, pass.city, pass.event_title,
      ].some((item) => String(item || "").toLowerCase().includes(q));
    });
  }, [passes, query, status]);

  const active = passes.filter((pass) => pass.status === "active").length;
  const inside = passes.filter((pass) => !!pass.entry_at && !pass.exit_at).length;
  const revoked = passes.filter((pass) => pass.status === "revoked").length;
  const used = passes.filter((pass) => pass.status === "used").length;

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-400">Event operations</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Pass inventory</h1>
          <p className="mt-1 max-w-2xl text-sm text-nexus-muted">
            A live register of attendees, ticket references and gate activity across the events you manage.
          </p>
        </div>
        <button onClick={() => void load()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl border border-nexus-border px-3 py-2 text-sm hover:bg-white/5 disabled:opacity-60">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
          Refresh inventory
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          { label: "Issued passes", value: passes.length, icon: Ticket },
          { label: "Active", value: active, icon: CheckCircle2 },
          { label: "Currently checked in", value: inside, icon: Users },
          { label: "Revoked", value: revoked, icon: ShieldCheck },
          { label: "Used / checked out", value: used, icon: CheckCircle2 },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-nexus-border bg-nexus-card/60 p-4">
            <div className="flex items-center justify-between text-nexus-muted">
              <span className="text-xs">{item.label}</span>
              <item.icon className="h-4 w-4 text-violet-400" />
            </div>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-nexus-muted" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search attendee, email, event or pass ID…" className="w-full rounded-xl border border-nexus-border bg-nexus-card/50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-violet-500" />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl border border-nexus-border bg-nexus-card/50 px-3 py-2.5 text-sm outline-none focus:border-violet-500">
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="used">Used / checked out</option>
          <option value="revoked">Revoked</option>
          <option value="expired">Expired</option>
        </select>
      </div>

      {error && <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</div>}
      {loading && passes.length === 0 && <div className="flex items-center justify-center gap-2 py-16 text-sm text-nexus-muted"><Loader2 className="h-5 w-5 animate-spin" /> Loading secure pass records…</div>}
      {!loading && !error && filtered.length === 0 && (
        <div className="rounded-2xl border border-dashed border-nexus-border p-10 text-center">
          <Ticket className="mx-auto h-8 w-8 text-violet-400" />
          <p className="mt-3 font-medium">{passes.length ? "No matching passes" : "No passes issued yet"}</p>
          <p className="mt-1 text-sm text-nexus-muted">Publish an event and share its registration page. Each confirmed attendee receives a unique pass record.</p>
          <a href={`/workspace/${slug}/events`} className="mt-4 inline-flex rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium hover:bg-violet-500">Manage events</a>
        </div>
      )}

      <div className="space-y-3">
        {filtered.map((pass) => (
          <article key={pass.id} className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-4 sm:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-cyan-300">{pass.public_id}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${pass.status === "revoked" ? "bg-rose-500/10 text-rose-300" : pass.status === "used" ? "bg-slate-500/10 text-slate-300" : "bg-emerald-500/10 text-emerald-300"}`}>{pass.status}</span>
                  {pass.entry_at && <span className="rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] text-violet-300">{pass.exit_at ? "Checked out" : "Inside venue"}</span>}
                </div>
                <h2 className="mt-2 text-base font-semibold">{pass.attendee_name}</h2>
                <p className="mt-0.5 text-sm text-nexus-muted">{[pass.designation, pass.organization, pass.city].filter(Boolean).join(" · ") || "Attendee details not provided"}</p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-nexus-muted">
                  {pass.attendee_email && <span className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" />{pass.attendee_email}</span>}
                  {pass.attendee_phone && <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" />{pass.attendee_phone}</span>}
                  <span className="rounded-md border border-nexus-border px-2 py-0.5">{pass.category || "General"}</span>
                </div>
                {pass.notes && <p className="mt-2 text-xs text-nexus-muted">Note: {pass.notes}</p>}
              </div>
              <div className="min-w-0 rounded-xl border border-nexus-border bg-black/10 p-3 text-sm lg:w-72">
                <p className="font-medium">{pass.event_title}</p>
                {pass.event_venue && <p className="mt-1 flex items-start gap-1.5 text-xs text-nexus-muted"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />{pass.event_venue}</p>}
                <p className="mt-1 flex items-start gap-1.5 text-xs text-nexus-muted"><CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0" />{formatDate(pass.event_starts_at)}</p>
                <div className="mt-3 border-t border-nexus-border pt-2 text-[11px] text-nexus-muted">
                  Registered {formatDate(pass.created_at)}
                  {pass.entry_at && <p className="mt-1">Entry: {formatDate(pass.entry_at)}</p>}
                  {pass.exit_at && <p className="mt-1">Exit: {formatDate(pass.exit_at)}</p>}
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
      <p className="text-xs text-nexus-muted">
        Attendee QR credentials are never exposed in this organizer list. Guests can open their private pass link to view, print or download the PDF copy.
      </p>
    </div>
  );
}
