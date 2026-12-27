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
  ends_at?: string | null;
  meeting_url?: string | null;
  mode?: string | null;
  is_paid?: number;
  price_cents?: number;
  currency?: string;
  capacity?: number;
  status: string;
};

export default function PublicEventPage() {
  const { id } = useParams() as { id: string };
  const [event, setEvent] = useState<Ev | null>(null);
  const [stats, setStats] = useState({ attendees: 0 });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{
    passUrl?: string;
    passDownloadUrl?: string;
    publicId?: string;
    attendee?: { fullName?: string; email?: string; phone?: string | null; organization?: string | null; designation?: string | null; city?: string | null };
    message?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    organization: "",
    designation: "",
    city: "",
    notes: "",
  });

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
      setDone({
        passUrl: data.passUrl,
        passDownloadUrl: data.passDownloadUrl,
        publicId: data.publicId,
        attendee: data.attendee,
        message: data.message,
      });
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
                <Calendar className="h-4 w-4 text-violet-400" />{new Date(event.starts_at).toLocaleString()}
              </span>
            ) : null}
            {event.ends_at ? <span className="text-xs text-slate-500">Ends {new Date(event.ends_at).toLocaleString()}</span> : null}
            {event.mode && <span className="text-xs capitalize text-slate-500">{event.mode} event</span>}
            {event.is_paid ? <span className="text-xs text-amber-300">{event.currency || "INR"} {((event.price_cents || 0) / 100).toFixed(2)}</span> : null}
            <span className="flex items-center gap-1.5">
              <Users className="h-4 w-4 text-violet-400" />
              {stats.attendees}{event.capacity ? ` / ${event.capacity}` : ""} registered
            </span>
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="mt-10 rounded-2xl border border-slate-800 bg-slate-900/50 p-6">
          {done ? (
            <div className="space-y-5 py-2">
              <div className="text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
                <h2 className="mt-3 text-xl font-semibold">Registration confirmed</h2>
                <p className="mt-1 text-sm text-slate-400">{done.message}</p>
                {done.publicId && <p className="mt-2 font-mono text-xs text-cyan-300">Pass reference · {done.publicId}</p>}
              </div>
              {done.attendee && (
                <div className="rounded-xl border border-slate-700 bg-black/20 p-4 text-left">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Registration details</p>
                  <div className="grid gap-2 text-sm sm:grid-cols-2">
                    <div><span className="text-xs text-slate-500">Attendee</span><p>{done.attendee.fullName}</p></div>
                    <div><span className="text-xs text-slate-500">Email</span><p className="break-all">{done.attendee.email}</p></div>
                    {done.attendee.phone && <div><span className="text-xs text-slate-500">Phone</span><p>{done.attendee.phone}</p></div>}
                    {done.attendee.organization && <div><span className="text-xs text-slate-500">Organization</span><p>{done.attendee.organization}</p></div>}
                    {done.attendee.designation && <div><span className="text-xs text-slate-500">Role / designation</span><p>{done.attendee.designation}</p></div>}
                    {done.attendee.city && <div><span className="text-xs text-slate-500">City</span><p>{done.attendee.city}</p></div>}
                  </div>
                </div>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                {done.passUrl && <a href={done.passUrl} className="block"><Button className="w-full">View digital pass</Button></a>}
                {done.passDownloadUrl && <a href={done.passDownloadUrl} className="block" download><Button variant="outline" className="w-full">Download PDF pass</Button></a>}
              </div>
              <p className="text-center text-xs text-slate-500">Save the PDF or keep the private pass link. A PDF copy is also sent to your email when email delivery is configured.</p>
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
                <input type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#070b14] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500" />
              </div>
              <div>
                <label className="block text-sm mb-1.5">Organization / institution (optional)</label>
                <input value={form.organization} onChange={(e) => setForm({ ...form, organization: e.target.value })} placeholder="School, college or company" className="w-full rounded-xl border border-slate-700 bg-[#070b14] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm mb-1.5">Role / designation (optional)</label>
                  <input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} placeholder="Student, guest, speaker…" className="w-full rounded-xl border border-slate-700 bg-[#070b14] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500" />
                </div>
                <div>
                  <label className="block text-sm mb-1.5">City (optional)</label>
                  <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} autoComplete="address-level2" className="w-full rounded-xl border border-slate-700 bg-[#070b14] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500" />
                </div>
              </div>
              <div>
                <label className="block text-sm mb-1.5">Additional details for the organizer (optional)</label>
                <textarea rows={3} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Accessibility request or other event-related note…" className="w-full resize-y rounded-xl border border-slate-700 bg-[#070b14] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500" />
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
