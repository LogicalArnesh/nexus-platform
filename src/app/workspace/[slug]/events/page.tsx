"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { Plus, Calendar, MapPin, Users, Loader2, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";

type EventItem = { id: string; name: string; venue: string | null; starts_at: string | null; status: string; capacity: number; attendees: number; passes: number };

export default function EventsPage() {
  const params = useParams();
  const slug = String(params.slug || "demo");
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  async function load() {
    setLoading(true); setError(null);
    try {
      const res = await fetch("/api/events");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load");
      setEvents(data.events || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div><h1 className="text-2xl font-bold tracking-tight">Events</h1>
          <p className="text-sm text-slate-400 mt-1">Create, publish, issue smart passes</p></div>
        <Link href={`/workspace/${slug}/events/new`}><Button size="sm" className="hover:scale-[1.02] active:scale-[0.98]"><Plus className="h-4 w-4" /> Create event</Button></Link>
      </div>
      {loading && <div className="flex items-center gap-2 text-slate-400 py-12 justify-center"><Loader2 className="h-5 w-5 animate-spin text-violet-400" /> Loading events…</div>}
      {error && <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm">{error} <button type="button" onClick={load} className="ml-3 text-violet-400 underline">Retry</button></div>}
      {!loading && !error && events.length === 0 && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/30 p-12 text-center">
          <Calendar className="h-10 w-10 text-violet-400 mx-auto mb-3" />
          <h2 className="font-semibold text-lg">No events yet</h2>
          <p className="text-sm text-slate-400 mt-1 mb-4">Create a party, farewell or conference and publish it.</p>
          <Link href={`/workspace/${slug}/events/new`}><Button>Create event</Button></Link>
        </motion.div>
      )}
      <div className="grid gap-4">
        {events.map((event, i) => (
          <motion.div key={event.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
            className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 hover:border-violet-500/40 transition-all duration-300">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="h-12 w-12 rounded-xl bg-violet-500/15 flex items-center justify-center"><Calendar className="h-6 w-6 text-violet-400" /></div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold">{event.name}</h3>
                    <span className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full ${event.status === "published" ? "bg-emerald-500/20 text-emerald-400" : "bg-amber-500/20 text-amber-400"}`}>{event.status}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-slate-400">
                    {event.venue && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{event.venue}</span>}
                    {event.starts_at && <span>{event.starts_at}</span>}
                    <span className="flex items-center gap-1"><Users className="h-3 w-3" />{event.attendees}{event.capacity ? ` / ${event.capacity}` : ""}</span>
                    <span className="flex items-center gap-1"><Ticket className="h-3 w-3" />{event.passes} passes</span>
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <Link href={`/e/${event.id}`}><Button variant="outline" size="sm">Public page</Button></Link>
                <Link href={`/workspace/${slug}/events/${event.id}`}><Button size="sm">Manage</Button></Link>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
