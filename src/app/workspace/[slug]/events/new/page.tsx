"use client";
import { useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NewEventPage() {
  const router = useRouter();
  const params = useParams();
  const slug = (params.slug as string) || "demo";
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    description: "",
    venue: "",
    startsAt: "",
    endsAt: "",
    capacity: "400",
    status: "published" as "draft" | "published",
    mode: "offline" as "offline" | "online" | "hybrid",
    meetingUrl: "",
    coverUrl: "",
    isPaid: false,
    price: "",
    currency: "INR",
    upiVpa: "",
    upiPayeeName: "",
  });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          description: form.description || undefined,
          venue: form.venue || undefined,
          startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : undefined,
          endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : undefined,
          capacity: Number(form.capacity) || 0,
          status: form.status,
          mode: form.mode,
          meetingUrl: form.meetingUrl || undefined,
          coverUrl: form.coverUrl || undefined,
          isPaid: form.isPaid,
          priceCents: form.isPaid ? Math.round(Number(form.price || 0) * 100) : 0,
          currency: form.isPaid ? "INR" : form.currency,
          upiVpa: form.isPaid ? form.upiVpa : undefined,
          upiPayeeName: form.isPaid ? form.upiPayeeName : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Create failed");
      const id = data.event?.id;
      if (id) router.push(`/workspace/${slug}/events/${id}`);
      else router.push(`/workspace/${slug}/events`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-xl space-y-6 animate-enter">
      <Link
        href={`/workspace/${slug}/events`}
        className="inline-flex items-center gap-1 text-sm text-nexus-muted hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>
      <div>
        <h1 className="text-2xl font-bold">Create program</h1>
        <p className="text-sm text-nexus-muted mt-1">
          Offline meetup, online meeting, or hybrid. Guests register; passes and attendance follow the mode.
        </p>
      </div>
      <form onSubmit={onSubmit} className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-6 space-y-4">
        <div>
          <label className="block text-xs text-nexus-muted mb-1.5">Program name *</label>
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Annual Farewell 2026"
            className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-4 py-2.5 text-sm outline-none focus:border-violet-500"
          />
        </div>
        <div>
          <label className="block text-xs text-nexus-muted mb-1.5">Description</label>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            rows={3}
            className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-4 py-2.5 text-sm outline-none focus:border-violet-500"
          />
        </div>
        <div>
          <label className="block text-xs text-nexus-muted mb-1.5">Cover / logo URL (optional)</label>
          <input
            type="url"
            value={form.coverUrl}
            onChange={(e) => setForm({ ...form, coverUrl: e.target.value })}
            placeholder="https://…/event-banner.png"
            className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-4 py-2.5 text-sm outline-none focus:border-violet-500"
          />
          {form.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={form.coverUrl} alt="Preview" className="mt-2 h-20 rounded-lg object-cover border border-nexus-border" />
          )}
        </div>
        <div>
          <label className="block text-xs text-nexus-muted mb-1.5">Mode</label>
          <select
            value={form.mode}
            onChange={(e) => setForm({ ...form, mode: e.target.value as typeof form.mode })}
            className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-4 py-2.5 text-sm outline-none focus:border-violet-500"
          >
            <option value="offline">Offline — physical venue + QR scan</option>
            <option value="online">Online — meeting link + join attendance</option>
            <option value="hybrid">Hybrid</option>
          </select>
        </div>
        {(form.mode === "offline" || form.mode === "hybrid") && (
          <div>
            <label className="block text-xs text-nexus-muted mb-1.5">Venue</label>
            <input
              value={form.venue}
              onChange={(e) => setForm({ ...form, venue: e.target.value })}
              className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-4 py-2.5 text-sm outline-none focus:border-violet-500"
            />
          </div>
        )}
        {(form.mode === "online" || form.mode === "hybrid") && (
          <div>
            <label className="block text-xs text-nexus-muted mb-1.5">Meeting URL</label>
            <input
              type="url"
              value={form.meetingUrl}
              onChange={(e) => setForm({ ...form, meetingUrl: e.target.value })}
              placeholder="https://meet.google.com/…"
              className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-4 py-2.5 text-sm outline-none focus:border-violet-500"
            />
          </div>
        )}
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-nexus-muted mb-1.5">Starts</label>
            <input
              type="datetime-local"
              value={form.startsAt}
              onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
              className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-4 py-2.5 text-sm outline-none focus:border-violet-500"
            />
          </div>
          <div>
            <label className="block text-xs text-nexus-muted mb-1.5">Ends</label>
            <input
              type="datetime-local"
              min={form.startsAt || undefined}
              value={form.endsAt}
              onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
              className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-4 py-2.5 text-sm outline-none focus:border-violet-500"
            />
          </div>
          <div>
            <label className="block text-xs text-nexus-muted mb-1.5">Capacity (0 = unlimited)</label>
            <input
              type="number"
              min={0}
              value={form.capacity}
              onChange={(e) => setForm({ ...form, capacity: e.target.value })}
              className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-4 py-2.5 text-sm outline-none focus:border-violet-500"
            />
          </div>
        </div>
        <div className="rounded-xl border border-nexus-border bg-nexus-bg/50 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Ticket pricing</p>
              <p className="text-[11px] text-nexus-muted">Set a fixed ticket amount and the UPI ID that should receive it. Each attendee gets a unique amount-and-reference QR.</p>
            </div>
            <button
              type="button"
              onClick={() => setForm({ ...form, isPaid: !form.isPaid })}
              className={`text-xs px-3 py-1.5 rounded-lg border ${
                form.isPaid
                  ? "border-amber-500/40 text-amber-200 bg-amber-500/10"
                  : "border-emerald-500/40 text-emerald-300 bg-emerald-500/10"
              }`}
            >
              {form.isPaid ? "Paid" : "Free"}
            </button>
          </div>
          {form.isPaid && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-nexus-muted mb-1">Price</label>
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  placeholder="499"
                  className="w-full rounded-lg border border-nexus-border bg-nexus-bg px-3 py-2 text-sm outline-none focus:border-violet-500"
                />
              </div>
              <div>
                <label className="block text-[11px] text-nexus-muted mb-1">Currency</label>
                <div className="rounded-lg border border-nexus-border bg-nexus-bg px-3 py-2 text-sm text-nexus-muted">INR · Indian UPI</div>
              </div>
              <div className="sm:col-span-2 space-y-3">
                <div>
                  <label className="block text-[11px] text-nexus-muted mb-1">Organizer UPI ID *</label>
                  <input required value={form.upiVpa} onChange={(e) => setForm({ ...form, upiVpa: e.target.value.trim() })} placeholder="yourname@oksbi" className="w-full rounded-lg border border-nexus-border bg-nexus-bg px-3 py-2 text-sm outline-none focus:border-violet-500" />
                  <p className="mt-1 text-[10px] text-nexus-muted">Payments go directly to this VPA. Verify the credits in your own UPI/bank app.</p>
                </div>
                <div>
                  <label className="block text-[11px] text-nexus-muted mb-1">Payee display name</label>
                  <input value={form.upiPayeeName} onChange={(e) => setForm({ ...form, upiPayeeName: e.target.value })} placeholder="Name shown in the UPI app (defaults to event name)" className="w-full rounded-lg border border-nexus-border bg-nexus-bg px-3 py-2 text-sm outline-none focus:border-violet-500" />
                </div>
              </div>
            </div>
          )}
        </div>
        <div>
          <label className="block text-xs text-nexus-muted mb-1.5">Visibility</label>
          <select
            value={form.status}
            disabled={false}
            onChange={(e) => setForm({ ...form, status: e.target.value as "draft" | "published" })}
            className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-4 py-2.5 text-sm outline-none focus:border-violet-500 disabled:opacity-60"
          >
            <option value="published">Published — open public registration</option>
            <option value="draft">Draft</option>
          </select>
          {form.isPaid && <p className="text-xs text-amber-300 mt-2">Paid registrations stay pending until the attendee submits a UTR and you confirm the matching credit. A digital pass and confirmation email are sent only after verification.</p>}
        </div>
        {error && <p className="text-sm text-red-400 bg-red-500/10 rounded-lg px-3 py-2">{error}</p>}
        <Button type="submit" disabled={loading} className="w-full">
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Creating…
            </>
          ) : (
            "Create program"
          )}
        </Button>
      </form>
    </div>
  );
}
