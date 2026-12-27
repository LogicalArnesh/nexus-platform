"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, Loader2, Users, Ticket, Globe, ScanLine, PauseCircle, ClipboardList, Clock, ShieldCheck, Send, Activity, Mail, Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function EventManagePage() {
  const params = useParams();
  const id = params.id as string;
  const slug = params.slug as string;
  const [data, setData] = useState<{ event: Record<string, unknown>; attendees: Record<string, unknown>[]; attendanceLogs: Record<string, unknown>[]; stats: { attendees: number; passes: number; inside?: number; checkIns?: number; checkOuts?: number } } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [announcementSubject, setAnnouncementSubject] = useState("");
  const [announcementMessage, setAnnouncementMessage] = useState("");
  const [sendingAnnouncement, setSendingAnnouncement] = useState(false);

  async function load(silent = false) {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/events/${id}`);
      const json = await res.json();
      if (res.ok) setData(json);
    } finally { if (!silent) setLoading(false); }
  }
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { void load(true); }, 10000);
    return () => window.clearInterval(timer);
  }, [id]);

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

  async function reviewPayment(paymentId: string, action: "approve" | "reject") {
    setReviewing(paymentId); setMsg(null);
    try {
      const response = await fetch(`/api/events/${id}/payments/${paymentId}/review`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason: action === "reject" ? "The UTR could not be matched to a successful credit. Please contact the organizer before retrying." : undefined }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Payment review failed.");
      setMsg(action === "approve" ? "Payment marked verified. Pass issued and confirmation email attempted." : "Payment marked for follow-up. Attendee has been emailed.");
      await load(true);
    } catch (error) {
      setMsg(error instanceof Error ? error.message : "Payment review failed.");
    } finally { setReviewing(null); }
  }

  async function sendAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!announcementSubject.trim() || !announcementMessage.trim()) return;
    setSendingAnnouncement(true); setMsg(null);
    try {
      const response = await fetch(`/api/events/${id}/announcement`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: announcementSubject.trim(), message: announcementMessage.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not send the attendee update.");
      setMsg(`Announcement complete: ${result.sent} sent, ${result.failed} failed, ${result.attempted} recipients attempted.`);
      setAnnouncementSubject(""); setAnnouncementMessage("");
    } catch (error) { setMsg(error instanceof Error ? error.message : "Could not send the attendee update."); }
    finally { setSendingAnnouncement(false); }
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
          {e.is_paid ? <p className="mt-2 text-xs text-amber-300">Paid event · ₹{(Number(e.price_cents || 0) / 100).toFixed(2)} · UPI: {String(e.payment_vpa || "Not configured")}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {e.status === "published"
            ? <Button onClick={() => changeStatus("draft")} disabled={busy} variant="outline" size="sm"><PauseCircle className="h-4 w-4" /> Pause registration</Button>
            : <Button onClick={() => changeStatus("published")} disabled={busy || Boolean(e.is_paid && (!e.payment_vpa || Number(e.price_cents || 0) < 1))} size="sm">Publish</Button>}
          {!e.is_paid ? <Button onClick={issuePasses} disabled={busy} variant="outline" size="sm">Issue / email passes</Button> : null}
          <Link href={`/workspace/${slug}/passes`}><Button variant="outline" size="sm"><ClipboardList className="h-4 w-4" /> Pass inventory</Button></Link>
          <Link href={`/e/${id}`}><Button variant="outline" size="sm"><Globe className="h-4 w-4" /> Public</Button></Link>
          <Link href={`/scan/${id}`}><Button variant="outline" size="sm"><ScanLine className="h-4 w-4" /> Scanner</Button></Link>
        </div>
      </div>
      {msg && <p className="text-sm rounded-xl border border-slate-800 bg-slate-900/50 px-4 py-3">{msg}</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          { label: "Registrations", value: data.stats.attendees },
          { label: "Passes issued", value: data.stats.passes },
          { label: "Currently inside", value: data.stats.inside ?? 0 },
          { label: "Recorded entries", value: data.stats.checkIns ?? 0 },
          { label: "Recorded exits", value: data.stats.checkOuts ?? 0 },
        ].map((item) => <div key={item.label} className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4"><p className="text-[11px] uppercase tracking-wider text-slate-500">{item.label}</p><p className="mt-2 text-2xl font-bold tabular-nums">{item.value}</p></div>)}
      </div>
      <section className="rounded-2xl border border-cyan-400/20 bg-gradient-to-br from-cyan-400/[.07] to-emerald-400/[.04] p-4 sm:p-5">
        <div className="flex items-start gap-3"><div className="rounded-xl border border-cyan-300/20 bg-cyan-300/10 p-2"><Mail className="h-5 w-5 text-cyan-200" /></div><div><h2 className="font-semibold">Attendee communications</h2><p className="mt-1 text-xs leading-5 text-slate-400">Send an official event update to every attendee with an issued pass. Each person receives a separate email; attendee addresses are never exposed to other recipients.</p></div></div>
        <form onSubmit={sendAnnouncement} className="mt-4 grid gap-3">
          <input value={announcementSubject} onChange={(e) => setAnnouncementSubject(e.target.value)} maxLength={160} required placeholder="Subject — e.g. Venue update or revised schedule" className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-3 text-sm outline-none focus:border-cyan-400" />
          <textarea value={announcementMessage} onChange={(e) => setAnnouncementMessage(e.target.value)} maxLength={3000} required rows={4} placeholder="Write the update for your attendees…" className="w-full resize-y rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-3 text-sm leading-6 outline-none focus:border-cyan-400" />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><p className="text-[11px] text-slate-500">Maximum 3,000 characters · event-wide send cooldown: 5 minutes</p><Button type="submit" disabled={sendingAnnouncement || !announcementSubject.trim() || !announcementMessage.trim()}><Send className="mr-2 h-4 w-4" />{sendingAnnouncement ? "Sending updates…" : "Email all pass holders"}</Button></div>
        </form>
      </section>
      <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold">Gate activity</h2><p className="mt-1 text-xs text-slate-400">Latest entry and exit operations, operator attribution and email outcome.</p></div><a href={`/api/events/${id}/attendance.csv`} className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-cyan-400/25 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/10"><Download className="h-4 w-4"/> Export CSV</a></div>
        {(data.attendanceLogs || []).length === 0 ? <p className="mt-4 text-sm text-slate-500">No gate activity has been recorded yet.</p> : <div className="mt-3 space-y-2">
          {data.attendanceLogs.slice(0, 30).map((log) => <div key={String(log.id)} className="grid gap-1 rounded-xl border border-slate-800 bg-black/10 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="min-w-0"><p className="truncate text-sm font-medium">{String(log.attendee_name || "Attendee")} <span className={String(log.action) === "entry" ? "text-emerald-300" : "text-cyan-300"}>· {String(log.action) === "entry" ? "Checked in" : "Checked out"}</span></p><p className="mt-1 break-all text-[11px] text-slate-500">{String(log.operator_name || "Admin")} · {String(log.pass_public_id || "")}</p></div>
            <div className="text-left sm:text-right"><p className="text-xs text-slate-300">{new Date(String(log.created_at)).toLocaleString()}</p><p className="mt-1 text-[10px] text-slate-500">{String(log.note || "").replaceAll("_", " ")}</p></div>
          </div>)}
        </div>}
      </section>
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
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                    <span className="rounded-md border border-slate-700 px-2 py-1 text-slate-300">{a.entry_at ? "Entry: " + new Date(String(a.entry_at)).toLocaleString() : "Not checked in"}</span>
                    {a.exit_at ? <span className="rounded-md border border-slate-700 px-2 py-1 text-slate-300">Exit: {new Date(String(a.exit_at)).toLocaleString()}</span> : a.entry_at ? <span className="rounded-md border border-emerald-500/30 px-2 py-1 text-emerald-300">Currently inside</span> : null}
                  </div>
                  {Boolean(a.notes) ? <p className="mt-1 text-xs text-slate-500">Note: {String(a.notes)}</p> : null}
                </div>
                <div className="rounded-lg border border-slate-800 bg-black/10 px-3 py-2 sm:min-w-44">
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">Pass</p>
                  <p className="mt-1 font-mono text-xs text-cyan-300">{String(a.pass_public_id || "Pending issue")}</p>
                  <p className="mt-1 text-[11px] capitalize text-slate-400">{String(a.pass_status || "not issued")}</p>
                  <p className="mt-1 text-[10px] text-slate-500">Registered {String(a.created_at || "")}</p>
                  {a.payment_status ? (
                    <div className="mt-3 border-t border-slate-800 pt-2">
                      <p className="text-[10px] uppercase tracking-wider text-slate-500">Payment · <span className={a.payment_status === "paid" ? "text-emerald-300" : a.payment_status === "submitted" ? "text-amber-300" : "text-slate-400"}>{String(a.payment_status)}</span></p>
                      {a.payment_reference ? <p className="mt-1 break-all font-mono text-[10px] text-cyan-300">{String(a.payment_reference)}</p> : null}
                      {a.payment_amount_paise != null ? <p className="mt-1 text-xs text-slate-300">₹{(Number(a.payment_amount_paise) / 100).toFixed(2)}</p> : null}
                      {a.payment_utr ? <p className="mt-1 break-all text-[11px] text-slate-400">UTR: {String(a.payment_utr)}</p> : null}
                      {a.payment_status === "submitted" && a.payment_id ? (
                        <div className="mt-2 space-y-2">
                          <p className="text-[10px] leading-4 text-amber-200">Match this UTR against the credit in your bank / UPI history before approving.</p>
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => reviewPayment(String(a.payment_id), "approve")} disabled={Boolean(reviewing)} className="rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50">{reviewing === String(a.payment_id) ? "Working…" : "Verify & issue pass"}</button>
                            <button type="button" onClick={() => reviewPayment(String(a.payment_id), "reject")} disabled={Boolean(reviewing)} className="rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/10 disabled:opacity-50">Reject / follow up</button>
                          </div>
                        </div>
                      ) : null}
                      {a.payment_rejection_reason ? <p className="mt-1 text-[10px] text-amber-200">{String(a.payment_rejection_reason)}</p> : null}
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </motion.div>
  );
}
