"use client";
import { useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NewEventPage() {
  const router = useRouter();
  const params = useParams();
  const slug = params.slug as string;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", description: "", venue: "", startsAt: "", capacity: "400", status: "published" as "draft" | "published" });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError(null);
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.name, description: form.description || undefined, venue: form.venue || undefined, startsAt: form.startsAt || undefined, capacity: Number(form.capacity) || 0, status: form.status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Create failed");
      router.push(`/workspace/${slug}/events/${data.event.id}`);
    } catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
    finally { setLoading(false); }
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-xl space-y-6">
      <Link href={`/workspace/${slug}/events`} className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Back</Link>
      <div><h1 className="text-2xl font-bold">Create event</h1><p className="text-sm text-slate-400 mt-1">Publish so guests can register and get passes.</p></div>
      <form onSubmit={onSubmit} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
        <div><label className="block text-sm font-medium mb-1.5">Event name *</label>
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Annual Farewell 2026" className="w-full rounded-xl border border-slate-700 bg-[#070b14] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500" /></div>
        <div><label className="block text-sm font-medium mb-1.5">Description</label>
          <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} className="w-full rounded-xl border border-slate-700 bg-[#070b14] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500" /></div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div><label className="block text-sm font-medium mb-1.5">Venue</label>
            <input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#070b14] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500" /></div>
          <div><label className="block text-sm font-medium mb-1.5">Date / time</label>
            <input value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} placeholder="15 Mar 2026 · 5:00 PM" className="w-full rounded-xl border border-slate-700 bg-[#070b14] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500" /></div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div><label className="block text-sm font-medium mb-1.5">Capacity</label>
            <input type="number" min={0} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#070b14] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500" /></div>
          <div><label className="block text-sm font-medium mb-1.5">Visibility</label>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as "draft" | "published" })} className="w-full rounded-xl border border-slate-700 bg-[#070b14] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500">
              <option value="published">Published (open registration)</option>
              <option value="draft">Draft</option>
            </select></div>
        </div>
        {error && <p className="text-sm text-red-400 bg-red-500/10 rounded-lg px-3 py-2">{error}</p>}
        <Button type="submit" disabled={loading} className="w-full">{loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating…</> : "Create event"}</Button>
      </form>
    </motion.div>
  );
}
