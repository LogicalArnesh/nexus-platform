"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, Loader2, Users, Ticket, Globe, ScanLine, PauseCircle, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function EventManagePage() {
  const params = useParams();
  const id = params.id as string;
  const slug = params.slug as string;
  const [data, setData] = useState<{ event: Record<string, unknown>; attendees: Record<string, unknown>[]; stats: { attendees: number; passes: number } } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch(`/api/events/${id}`);
      const json = await res.json();
      if (res.ok) setData(json);
    } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [id]);

  async function changeStatus(status: "published" | "draft") {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch(`/api/events/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not update event status.");
      setMsg(status === "published"
        ? "Event published. Public registration is open."
        : "Registration paused. Previously issued passes remain valid.");
      await load();
    } catch (error) {
      setMsg(error instanceof Error ? error.message : "Could not update event status.");
    } finally { setBusy(false); }
  }

  async function issuePasses() {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch(`/api/events/${id}/passes`, { method: "POST" });
      const json = await res.json();
      if (res.ok) { setMsg(`Issued ${json.created} pass(es)`); load(); }
      else setMsg(json.error || "Failed");
    } finally { setBusy(false); }
  }

  if (loading) return <div className="flex items-center gap-2 py-20 justify-center text-slate-400"><Loader2 className="h-5 w-5 animate-spin text-violet-400" /> Loading…</div>;
  if (!data?.event) return <p className="text-slate-400">Event not found</p>;
  const e = data.event;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <Link href={`/workspace/${slug}/events`} className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Events</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{String(e.name)}</h1>
          <p className="text-sm text-slate-400 mt-1">
            {String(e.venue || "Venue not set")} · {e.starts_at ? new Date(String(e.starts_at)).toLocaleString() : "Date TBD"}
            {e.ends_at ? ` · Ends ${new Date(String(e.ends_at)).toLocaleString()}` : ""}
            · <span className="capitalize text-violet-400">{String(e.status)}</span>
          </p>
          {e.description ? <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">{String(e.description)}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {e.status === "published"
            ? <Button onClick={() => changeStatus("draft")} disabled={busy} variant="outline" size="sm"><PauseCircle className="h-4 w-4" /> Pause registration</Button>
            : <Button onClick={() => changeStatus("published")} disabled={busy || Boolean(e.is_paid)} size="sm">Publish</Button>}
          <Button onClick={issuePasses} disabled={busy} variant="outline" size="sm">Issue / email passes</Button>
          <Link href={`/workspace/${slug}/passes`}><Button variant="outline" size="sm"><ClipboardList className="h-4 w-4" /> Pass inventory</Button></Link>
          <Link href={`/e/${id}`}><Button variant="outline" size="sm"><Globe className="h-4 w-4" /> Public</Button></Link>
          <Link href={`/scan/${id}`}><Button variant="outline" size="sm"><ScanLine className="h-4 w-4" /> Scanner</Button></Link>
        </div>
      </div>
      {msg && <p className="text-sm rounded-xl border border-slate-800 bg-slate-900/50 px-4 py-3">{msg}</p>}
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5"><Users className="h-5 w-5 text-violet-400 mb-2" /><p className="text-2xl font-bold">{data.stats.attendees}</p><p className="text-sm text-slate-400">Registered</p></div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5"><Ticket className="h-5 w-5 text-violet-400 mb-2" /><p className="text-2xl font-bold">{data.stats.passes}</p><p className="text-sm text-slate-400">Passes</p></div>
      </div>
      <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
        <h2 className="font-semibold mb-3">Attendees</h2>
        {data.attendees.length === 0 ? (
          <p className="text-sm text-slate-400">None yet. Share <code className="text-cyan-400">/e/{id}</code></p>
        ) : (
          <ul className="divide-y divide-slate-800">
            {data.attendees.map((a) => (
              <li key={String(a.id)} className="py-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-start">
                <div className="min-w-0">
                  <p className="font-semibold">{String(a.full_name)}</p>
                  <p className="mt-1 break-all text-xs text-slate-400">{String(a.email || "No email")}{a.phone ? ` · ${String(a.phone)}` : ""}</p>
                  <p className="mt-1 text-xs text-slate-400">{[a.designation, a.organization, a.city, a.category].filter(Boolean).map(String).join(" · ") || "No additional registration details"}</p>
                  {Boolean(a.notes) ? <p className="mt-1 text-xs text-slate-500">Note: {String(a.notes)}</p> : null}
                </div>
                <div className="rounded-lg border border-slate-800 bg-black/10 px-3 py-2 sm:min-w-44">
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">Pass</p>
                  <p className="mt-1 font-mono text-xs text-cyan-300">{String(a.pass_public_id || "Pending issue")}</p>
                  <p className="mt-1 text-[11px] capitalize text-slate-400">{String(a.pass_status || "not issued")}</p>
                  <p className="mt-1 text-[10px] text-slate-500">Registered {String(a.created_at || "")}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </motion.div>
  );
}
