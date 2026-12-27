"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import QRCode from "qrcode";
import { Calendar, MapPin, ShieldCheck, Ticket, Loader2, XCircle, Download, Mail, Phone, Building2 } from "lucide-react";

type PassDetails = {
  public_id: string;
  category: string;
  status: string;
  scanned_at: string | null;
  entry_at: string | null;
  exit_at: string | null;
  full_name: string;
  email: string | null;
  phone: string | null;
  organization: string | null;
  designation: string | null;
  city: string | null;
  event_id: string;
  event_name: string;
  event_description: string | null;
  venue: string | null;
  mode: string | null;
  meeting_url: string | null;
  starts_at: string | null;
  ends_at: string | null;
  pass_created_at: string;
  payment_amount_paise?: number | null;
  payment_reference?: string | null;
  payment_utr?: string | null;
};

export default function DigitalPassPage() {
  const params = useParams();
  const token = String(params.token || "");
  const [pass, setPass] = useState<PassDetails | null>(null);
  const [qr, setQr] = useState("");
  const [qrError, setQrError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError("");
      try {
        const response = await fetch(`/api/passes/lookup?token=${encodeURIComponent(token)}`, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "This pass could not be found.");
        if (active) setPass(data.pass as PassDetails);
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load this pass.");
      } finally { if (active) setLoading(false); }
    }
    if (token) void load();
    else { setError("The pass link is incomplete."); setLoading(false); }
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    let active = true;
    async function refreshLiveQr() {
      if (!token) return;
      try {
        const [passResponse, response] = await Promise.all([
          fetch(`/api/passes/lookup?token=${encodeURIComponent(token)}`, { cache: "no-store" }),
          fetch(`/api/passes/qr?token=${encodeURIComponent(token)}`, { cache: "no-store" }),
        ]);
        const currentPass = await passResponse.json();
        if (passResponse.ok && active) setPass(currentPass.pass as PassDetails);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "The live QR is unavailable.");
        const image = await QRCode.toDataURL(data.payload, { errorCorrectionLevel: "H", width: 320, margin: 2 });
        if (active) { setQr(image); setQrError(""); }
      } catch (reason) {
        if (active) { setQr(""); setQrError(reason instanceof Error ? reason.message : "The live QR could not refresh."); }
      }
    }
    void refreshLiveQr();
    const timer = window.setInterval(() => void refreshLiveQr(), 20000);
    return () => { active = false; window.clearInterval(timer); };
  }, [token]);

  return (
    <main className="min-h-screen bg-[#070b14] px-4 py-10 text-white">
      <div className="mx-auto max-w-lg">
        <header className="mb-6 text-center">
          <p className="text-xs font-semibold tracking-[0.24em] text-cyan-300">NEXUS DIGITAL ACCESS</p>
          <h1 className="mt-2 text-2xl font-bold">Your event pass</h1>
          <p className="mt-1 text-sm text-slate-400">Present this QR code at the event entrance.</p>
        </header>

        {loading && <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400"><Loader2 className="h-5 w-5 animate-spin" /> Loading secure pass…</div>}
        {error && <div className="rounded-2xl border border-rose-400/20 bg-rose-400/5 p-5 text-center text-sm text-rose-200"><XCircle className="mx-auto mb-2 h-6 w-6" />{error}</div>}
        {pass && (
          <section className="overflow-hidden rounded-3xl border border-slate-700 bg-slate-900/80 shadow-2xl">
            <div className="border-b border-slate-700 bg-gradient-to-r from-cyan-500/10 to-emerald-500/10 px-6 py-5">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-200"><ShieldCheck className="h-4 w-4" /> Verified pass</span>
                <span className={`rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-wider ${pass.status === "used" ? "border-slate-600 text-slate-300" : pass.status === "revoked" ? "border-rose-500/40 text-rose-300" : "border-emerald-400/30 text-emerald-200"}`}>{pass.status}</span>
              </div>
              <h2 className="mt-4 text-xl font-bold">{pass.event_name}</h2>
              <p className="mt-1 text-sm text-slate-400">{pass.full_name}</p>
            </div>

            <div className="p-6">
              <div className="mx-auto flex min-h-64 w-full max-w-xs items-center justify-center rounded-2xl bg-white p-3">
                {qr ? <img src={qr} alt="Your short-lived live event pass QR code" className="h-64 w-64" /> : <p className="px-3 text-center text-sm text-slate-700">{pass.status === "used" ? "This pass has been used." : qrError || "Preparing live QR…"}</p>}
              </div>
              <p className="mt-3 text-center text-[11px] leading-5 text-slate-400">Live QR refreshes automatically every 20 seconds. A saved screenshot expires shortly after its time window; show this page at the gate.</p>
              <div className="mt-5 grid gap-3 rounded-xl border border-slate-700 bg-black/20 p-4 text-sm">
                <div className="flex items-center gap-2 text-slate-300"><Ticket className="h-4 w-4 text-cyan-300" /> {pass.category || "General"} · {pass.public_id}</div>
                {pass.payment_reference ? (
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3 text-xs">
                    <p className="font-semibold text-emerald-300">Payment verified · INR {((Number(pass.payment_amount_paise || 0)) / 100).toFixed(2)}</p>
                    <p className="mt-1 break-all font-mono text-slate-300">Reference: {pass.payment_reference}</p>
                    {pass.payment_utr ? <p className="mt-1 break-all text-slate-400">UTR: {pass.payment_utr}</p> : null}
                  </div>
                ) : null}
                {pass.venue && <div className="flex items-center gap-2 text-slate-300"><MapPin className="h-4 w-4 text-cyan-300" /> {pass.venue}</div>}
                {pass.starts_at && <div className="flex items-center gap-2 text-slate-300"><Calendar className="h-4 w-4 text-cyan-300" /> Starts: {new Date(pass.starts_at).toLocaleString()}</div>}
                {pass.ends_at && <div className="flex items-center gap-2 text-slate-300"><Calendar className="h-4 w-4 text-cyan-300" /> Ends: {new Date(pass.ends_at).toLocaleString()}</div>}
                {pass.mode && <p className="text-xs capitalize text-slate-400">Event type: {pass.mode}</p>}
                {pass.email && <div className="flex items-center gap-2 break-all text-slate-300"><Mail className="h-4 w-4 shrink-0 text-cyan-300" /> {pass.email}</div>}
                {pass.phone && <div className="flex items-center gap-2 text-slate-300"><Phone className="h-4 w-4 text-cyan-300" /> {pass.phone}</div>}
                {(pass.organization || pass.designation || pass.city) && (
                  <div className="flex items-start gap-2 text-slate-300">
                    <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
                    <span>{[pass.designation, pass.organization, pass.city].filter(Boolean).join(" · ")}</span>
                  </div>
                )}
                {pass.event_description && <p className="border-t border-slate-700 pt-3 text-xs leading-5 text-slate-400">{pass.event_description}</p>}
                {pass.meeting_url && <a href={pass.meeting_url} target="_blank" rel="noreferrer" className="text-sm text-cyan-300 underline">Open online event link</a>}
                {pass.entry_at && <p className="text-xs text-emerald-300">Entry recorded: {new Date(pass.entry_at).toLocaleString()}</p>}
                {pass.exit_at && <p className="text-xs text-slate-400">Exit recorded: {new Date(pass.exit_at).toLocaleString()}</p>}
                {pass.scanned_at && <p className="text-xs text-slate-500">Last scan: {new Date(pass.scanned_at).toLocaleString()}</p>}
              </div>
              <p className="mt-4 text-center text-xs leading-5 text-slate-500">Keep this link private. The QR code contains your secure pass credential and should only be shown to event staff.</p>
              <div className="mt-5 grid gap-2 sm:grid-cols-2 print:hidden">
                <a href={`/api/passes/${encodeURIComponent(token)}/download`} download className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500">
                  <Download className="h-4 w-4" /> Download PDF
                </a>
                <button type="button" onClick={() => window.print()} className="rounded-xl border border-slate-600 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800">Print pass</button>
              </div>
            </div>
          </section>
        )}
        <p className="mt-6 text-center text-xs text-slate-600">NEXUS · Secure digital pass</p>
      </div>
      <style jsx global>{`
        @media print {
          body { background: #fff !important; }
          main { padding: 0 !important; background: #fff !important; }
          section { box-shadow: none !important; break-inside: avoid; }
          button { display: none !important; }
        }
      `}</style>
    </main>
  );
}
