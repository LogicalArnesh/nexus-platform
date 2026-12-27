"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Calendar, MapPin, Users, Loader2 } from "lucide-react";

type PubEvent = { id: string; name: string; description: string | null; venue: string | null; starts_at: string | null; ends_at?: string | null; capacity: number; attendees: number; is_paid?: number; price_cents?: number; currency?: string };

export default function PublicEventsListPage() {
  const [events, setEvents] = useState<PubEvent[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    fetch("/api/public/events").then((r) => r.json()).then((d) => setEvents(d.events || [])).finally(() => setLoading(false));
  }, []);
  return (
    <div className="min-h-screen bg-[#070b14] text-white">
      <header className="border-b border-slate-800 sticky top-0 bg-[#070b14]/80 backdrop-blur z-10">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/" className="font-bold flex items-center gap-2">
            <img src="/logo.png" alt="" className="h-8 w-8 rounded-lg" /> NEXUS AI
          </Link>
          <Link href="/auth/login" className="text-sm text-violet-400 hover:underline">Sign in to NEXUS</Link>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 py-12">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-3xl font-bold tracking-tight">Open events</h1>
          <p className="text-slate-400 mt-2">Register and receive your digital pass by email.</p>
        </motion.div>
        {loading && <div className="flex items-center gap-2 text-slate-400 py-16 justify-center"><Loader2 className="h-5 w-5 animate-spin text-violet-400" /> Loading…</div>}
        {!loading && events.length === 0 && <p className="text-slate-400 mt-12 text-center">No published events right now.</p>}
        <div className="mt-8 grid sm:grid-cols-2 gap-4">
          {events.map((ev, i) => (
            <motion.div key={ev.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
              <Link href={`/e/${ev.id}`} className="block rounded-2xl border border-slate-800 bg-slate-900/50 p-6 hover:border-violet-500/50 transition-all duration-300 h-full">
                <div className="flex items-start justify-between gap-3"><h2 className="font-semibold text-lg">{ev.name}</h2>{ev.is_paid ? <span className="rounded-full border border-amber-400/25 bg-amber-400/10 px-2 py-1 text-[10px] font-semibold text-amber-200">PAID</span> : <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 text-[10px] font-semibold text-emerald-200">FREE</span>}</div>
                {ev.description && <p className="text-sm text-slate-400 mt-2 line-clamp-2">{ev.description}</p>}
                <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-400">
                  {ev.venue && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {ev.venue}</span>}
                  {ev.starts_at && <span className="flex items-center gap-1"><Calendar className="h-3 w-3" /> {ev.starts_at}</span>}
                  <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {ev.attendees}{ev.capacity ? `/${ev.capacity}` : ""}</span>
                </div>
                <p className="mt-4 text-sm font-semibold text-violet-300">{ev.is_paid ? `₹${((ev.price_cents || 0) / 100).toFixed(2)} · Pay & register` : "Free registration"} →</p>
              </Link>
            </motion.div>
          ))}
        </div>
      </main>
    </div>
  );
}
