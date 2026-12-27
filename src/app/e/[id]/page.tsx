"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { Calendar, MapPin, Users, Loader2, CheckCircle2, Clock, ShieldCheck, ExternalLink } from "lucide-react";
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
    emailDelivery?: { confirmationSent: boolean; passSent: boolean };
  } | null>(null);
  const [payment, setPayment] = useState<{ paymentId: string; reference: string; amount: string; currency: string; payeeName: string; upiVpa: string; upiUri: string; qrDataUrl: string; emailSent: boolean; passUrl?: string | null; passDownloadUrl?: string | null } | null>(null);
  const [paymentStatus, setPaymentStatus] = useState("pending");
  const [utr, setUtr] = useState("");
  const [payerVpa, setPayerVpa] = useState("");
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accountEmail, setAccountEmail] = useState("");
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
    fetch("/api/auth/me", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        const email = String(data.user?.email || "").trim();
        const name = String(data.user?.fullName || "").trim();
        if (email) {
          setAccountEmail(email);
          setForm((current) => ({ ...current, email, fullName: current.fullName || name }));
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const paymentReference = new URLSearchParams(window.location.search).get("payment");
    const paymentQuery = paymentReference ? `?payment=${encodeURIComponent(paymentReference)}` : "";
    fetch(`/api/public/events/${id}${paymentQuery}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.event) {
          setEvent(d.event as Ev);
          setStats(d.stats || { attendees: 0 });
        }
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get("payment");
    if (!reference) return;
    let active = true;
    fetch(`/api/events/${id}/payment/status?reference=${encodeURIComponent(reference)}&qr=1`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Payment reference could not be found.");
        return data.payment;
      })
      .then((p) => {
        if (!active || !p) return;
        setPayment({
          paymentId: "",
          reference: p.reference,
          amount: p.amount,
          currency: p.currency || "INR",
          payeeName: p.payeeName,
          upiVpa: p.upiVpa,
          upiUri: p.upiUri || "",
          qrDataUrl: p.qrDataUrl || "",
          emailSent: Boolean(p.emailSent),
          passUrl: p.passUrl || null,
          passDownloadUrl: p.passDownloadUrl || null,
        });
        setPaymentStatus(p.status || "pending");
        if (p.status === "paid") setPaymentMessage(p.emailSent ? "Payment verified. Your pass and PDF were sent to the registration email." : "Payment verified. Email delivery is unavailable, but your pass can be opened or downloaded below.");
        else if (p.status === "submitted") setPaymentMessage("Your UTR is already submitted and waiting for organizer verification.");
        else if (p.status === "rejected") setPaymentMessage(p.rejectionReason || "The transaction needs attention. Contact the organizer before making another payment.");
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : "Payment link could not be restored.");
      });
    return () => { active = false; };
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
      if (data.paymentPending && data.payment) {
        setPayment(data.payment);
        setPaymentStatus("pending");
        setPaymentMessage(null);
        setDone(null);
        return;
      }
      setDone({
        passUrl: data.passUrl,
        passDownloadUrl: data.passDownloadUrl,
        publicId: data.publicId,
        attendee: data.attendee,
        emailDelivery: data.emailDelivery,
        message: data.message,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setSubmitting(false);
    }
  }


  useEffect(() => {
    if (!payment?.reference) return;
    let active = true;
    const checkStatus = async () => {
      try {
        const response = await fetch(`/api/events/${id}/payment/status?reference=${encodeURIComponent(payment.reference)}`, { cache: "no-store" });
        const data = await response.json();
        if (active && response.ok && data.payment?.status) {
          setPaymentStatus(String(data.payment.status));
          if (data.payment.status === "paid") {
            setPayment((current) => current ? {
              ...current,
              emailSent: Boolean(data.payment.emailSent),
              passUrl: data.payment.passUrl || null,
              passDownloadUrl: data.payment.passDownloadUrl || null,
            } : current);
            setPaymentMessage(data.payment.emailSent
              ? "Payment verified. Your active pass and PDF have been sent to your registration email."
              : "Payment verified. Email delivery is unavailable, but your pass can be opened or downloaded below.");
          } else if (data.payment.status === "rejected") {
            setPaymentMessage(data.payment.rejectionReason || "The organizer could not match this transaction. Contact the organizer before paying again.");
          }
        }
      } catch {
        // A temporary network issue does not change the payment state.
      }
    };
    void checkStatus();
    const timer = window.setInterval(checkStatus, 8000);
    return () => { active = false; window.clearInterval(timer); };
  }, [id, payment?.reference]);

  async function submitUtr(e: React.FormEvent) {
    e.preventDefault();
    if (!payment) return;
    setPaymentSubmitting(true);
    setPaymentMessage(null);
    setError(null);
    try {
      const response = await fetch(`/api/events/${id}/payment/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: payment.reference, utr, payerVpa: payerVpa || undefined }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not submit the UTR.");
      setPaymentStatus(data.status || "submitted");
      setPaymentMessage(data.status === "paid" ? "This payment is already verified." : "UTR submitted. Your registration is awaiting organizer verification.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not submit the UTR.");
    } finally {
      setPaymentSubmitting(false);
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
              {stats.attendees}{event.capacity ? ` / ${event.capacity}` : ""} registrations
            </span>
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="mt-10 rounded-2xl border border-slate-800 bg-slate-900/50 p-6">
          {payment ? (
            <div className="space-y-5 py-2">
              <div className="text-center">
                {paymentStatus === "paid" ? <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" /> : paymentStatus === "rejected" ? <Clock className="mx-auto h-12 w-12 text-amber-300" /> : <Clock className="mx-auto h-12 w-12 text-cyan-300 animate-pulse" />}
                <h2 className="mt-3 text-xl font-semibold">{paymentStatus === "paid" ? "Payment verified" : paymentStatus === "rejected" ? "Payment needs attention" : paymentStatus === "submitted" ? "Awaiting verification" : "Complete your payment"}</h2>
                <p className="mt-1 text-sm text-slate-400">Your place is reserved for {payment.currency} {payment.amount}. A pass is issued only after the organizer verifies the credit.</p>
              </div>
              <div className="grid gap-5 sm:grid-cols-[220px_1fr] items-center rounded-2xl border border-slate-700 bg-[#07111f] p-4">
                <div className="rounded-xl bg-white p-3 mx-auto">
                  {paymentStatus !== "paid" && payment.qrDataUrl ? <img src={payment.qrDataUrl} alt="Fixed amount UPI payment QR" className="w-48 h-48 object-contain" /> : <div className="flex h-48 w-48 flex-col items-center justify-center gap-2 text-center text-emerald-700"><ShieldCheck className="h-8 w-8" /><span className="text-xs font-semibold">Payment verified</span></div>}
                </div>
                <div className="space-y-3 text-sm">
                  <div><p className="text-[11px] uppercase tracking-wider text-slate-500">Payee</p><p className="font-semibold">{payment.payeeName}</p></div>
                  <div><p className="text-[11px] uppercase tracking-wider text-slate-500">UPI ID</p><p className="font-mono text-cyan-300 break-all">{payment.upiVpa}</p></div>
                  <div><p className="text-[11px] uppercase tracking-wider text-slate-500">Exact amount</p><p className="text-2xl font-bold text-white">₹{payment.amount}</p></div>
                  <div><p className="text-[11px] uppercase tracking-wider text-slate-500">Payment reference</p><p className="font-mono text-emerald-300 break-all">{payment.reference}</p></div>
                  {paymentStatus !== "paid" && payment.upiUri ? <a href={payment.upiUri} className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 font-semibold text-slate-950 hover:bg-cyan-400 transition-colors">
                    Open UPI app <ExternalLink className="h-4 w-4" />
                  </a> : null}
                </div>
              </div>
              {paymentStatus === "paid" && (payment.passUrl || payment.passDownloadUrl) ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {payment.passUrl ? <a href={payment.passUrl} className="inline-flex items-center justify-center rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400">Open digital pass</a> : null}
                  {payment.passDownloadUrl ? <a href={payment.passDownloadUrl} download className="inline-flex items-center justify-center rounded-xl border border-emerald-500/40 px-4 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/10">Download PDF ticket</a> : null}
                </div>
              ) : null}
              {paymentStatus === "paid" ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center text-sm text-emerald-200">
                  <ShieldCheck className="mx-auto mb-2 h-5 w-5" />
                  {paymentMessage || (payment.emailSent ? "Payment verified. Check your email for the pass and PDF ticket." : "Payment verified. Use the pass links below to open or download your ticket.")}
                </div>
              ) : paymentStatus === "submitted" ? (
                <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-4 text-center text-sm text-cyan-100">
                  <Clock className="mx-auto mb-2 h-5 w-5" />
                  {paymentMessage || "Your UTR is with the organizer for manual verification."}
                  <p className="mt-2 text-xs text-cyan-100/70">This page checks the payment status automatically every few seconds.</p>
                </div>
              ) : (
                <form onSubmit={submitUtr} className="space-y-3 rounded-xl border border-slate-700 bg-black/20 p-4">
                  <div>
                    <h3 className="font-semibold">After paying, submit your UTR</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-400">Find the UTR / bank transaction reference in your UPI app's transaction details. A screenshot or an app redirect is not treated as proof of payment.</p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">UPI UTR / transaction reference *</label>
                      <input required minLength={6} maxLength={40} value={utr} onChange={(e) => setUtr(e.target.value)} placeholder="e.g. 423812345678" className="w-full rounded-lg border border-slate-700 bg-[#070b14] px-3 py-2.5 text-sm outline-none focus:border-cyan-400" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Your payer UPI ID (optional)</label>
                      <input value={payerVpa} onChange={(e) => setPayerVpa(e.target.value)} placeholder="you@upi" className="w-full rounded-lg border border-slate-700 bg-[#070b14] px-3 py-2.5 text-sm outline-none focus:border-cyan-400" />
                    </div>
                  </div>
                  {paymentMessage && <p className="text-xs text-amber-200">{paymentMessage}</p>}
                  {error && <p className="text-sm text-red-400">{error}</p>}
                  <Button type="submit" disabled={paymentSubmitting || !utr.trim()} className="w-full">
                    {paymentSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Submitting…</> : paymentStatus === "rejected" ? "Resubmit transaction reference" : "Submit payment reference"}
                  </Button>
                </form>
              )}
              {!payment.emailSent && <p className="text-center text-xs text-amber-300">Email delivery is not confirmed yet. Keep this page open and contact the organizer if you do not receive payment instructions by email.</p>}
            </div>
          ) : done ? (
            <div className="space-y-5 py-2">
              <div className="text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
                <h2 className="mt-3 text-xl font-semibold">Registration confirmed</h2>
                <p className="mt-1 text-sm text-slate-400">{done.message}</p>
                {done.emailDelivery ? (
                  <div className="mt-3 rounded-lg border border-slate-700 bg-black/20 p-3 text-left text-xs">
                    <p className="font-semibold text-slate-300">Email delivery to {done.attendee?.email || "your registration address"}</p>
                    <p className={done.emailDelivery.confirmationSent ? "mt-1 text-emerald-300" : "mt-1 text-amber-300"}>{done.emailDelivery.confirmationSent ? "Registration confirmation accepted by email provider" : "Confirmation email was not accepted — check the email configuration"}</p>
                    <p className={done.emailDelivery.passSent ? "mt-1 text-emerald-300" : "mt-1 text-amber-300"}>{done.emailDelivery.passSent ? "PDF pass email accepted by email provider" : "PDF pass email was not accepted — use the download button below"}</p>
                  </div>
                ) : null}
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
                <label className="block text-sm mb-1.5">{accountEmail ? "NEXUS account email" : "Email"}</label>
                <input type="email" required readOnly={Boolean(accountEmail)} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-[#070b14] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 read-only:cursor-not-allowed read-only:border-cyan-500/30 read-only:text-cyan-100" />
                {accountEmail ? <p className="mt-1 text-[11px] text-cyan-200/70">Confirmations and ticket emails will be sent to your signed-in account email.</p> : <p className="mt-1 text-[11px] text-slate-500">Use an email address you can access to receive your confirmation and ticket.</p>}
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
                {submitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Registering…</> : event.is_paid ? "Continue to payment" : "Register & get pass"}
              </Button>
            </form>
          )}
        </motion.div>
      </main>
    </div>
  );
}
