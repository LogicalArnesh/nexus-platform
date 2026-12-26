"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { Calendar, MapPin, Users, Loader2, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type Ev = {
  id: string;
  name: string;
  description?: string | null;
  venue?: string | null;
  starts_at?: string | null;
  capacity?: number;
  status: string;
};

export default function PublicEventPage() {
  const { id } = useParams() as { id: string };
  const [event, setEvent] = useState<Ev | null>(null);
  const [stats, setStats] = useState({ attendees: 0 });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ passUrl?: string; message?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ fullName: "", email: "", phone: "" });

  useEffect(() => {
    fetch(`/api/public/events/${id}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.event) {
          setEvent(d.event as Ev);
          setStats(d.stats || { attendees: 0 });
        }
      })
      .finally(() => setLoading(false));
  }, [id]);

  async function register(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/events/${id}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed");
      setDone({ passUrl: data.passUrl, message: data.message });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070b14] flex items-center justify-center text-slate-400 gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-violet-400" /> Loading…
      </div>
    );
  }
  if (!event) {
    return (
      <div className="min-h-screen bg-[#070b14] flex items-center justify-center text-slate-400">
        Event not found
      </div>
    );
  }
  const closed = event.status !== "published";

  return (
    <div className="min-h-screen bg-[#070b14] text-white">
      <header className="border-b border-slate-800 sticky top-0 bg-[#070b14]/80 backdrop-blur">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/" className="font-bold flex items-center gap-2">
            <img src="/logo.png" alt="" className="h-8 w-8 rounded-lg" /> NEXUS AI
          </Link>
          <Link href="/events" className="text-sm text-slate-400 hover:text-white">All events</Link>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-4 py-10">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <p className="text-xs uppercase tracking-widest text-violet-400 font-semibold mb-2">
            {closed ? "Closed" : "Open registration"}
          </p>
          <h1 className="text-3xl font-bold">{event.name}</h1>
          {event.description ? (
            <p className="mt-3 text-slate-400">{event.description}</p>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-400">
            {event.venue ? (
              <span className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-violet-400" />{event.venue}
              </span>
            ) : null}
            {event.starts_at ? (
              <span className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-violet-400" />{event.starts_at}
              </span>
            ) : null}
            <span className="flex items-center gap-1.5">
              <Users className="h-4 w-4 text-violet-400" />
              {stats.attendees}{event.capacity ? ` / ${event.capacity}` : ""} registered
            </span>
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="mt-10 rounded-2xl border border-slate-800 bg-slate-900/50 p-6">
          {done ? (
            <div className="text-center space-y-4 py-4">
              <CheckCircle2 className="h-12 w-12 text-emerald-400 mx-auto" />
              <h2 className="text-xl font-semibold">You&apos;re registered</h2>
              <p className="text-sm text-slate-400">{done.message}</p>
              {done.passUrl ? <a href={done.passUrl}><Button>Open your digital pass</Button></a> : null}
            </div>
          ) : closed ? (
            <p className="text-center text-slate-400 py-6">Registration is not open.</p>
          ) : (
            <form onSubmit={register} className="space-y-4">
              <h2 className="font-semibold text-lg">Register for a pass</h2>
              <div>
                <label className="block text-sm mb-1.5">Full name</label>
                <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#070b14] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500" />
              </div>
              <div>
                <label className="block text-sm mb-1.5">Email</label>
                <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#070b14] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500" />
              </div>
              <div>
                <label className="block text-sm mb-1.5">Phone (optional)</label>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#070b14] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500" />
              </div>
              {error ? <p className="text-sm text-red-400 bg-red-500/10 rounded-lg px-3 py-2">{error}</p> : null}
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Registering…</> : "Register & get pass"}
              </Button>
            </form>
          )}
        </motion.div>
      </main>
    </div>
  );
}
