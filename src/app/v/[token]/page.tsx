"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import QRCode from "qrcode";
import { Calendar, MapPin, ShieldCheck, Ticket, Loader2, XCircle } from "lucide-react";

type PassDetails = {
  public_id: string;
  category: string;
  status: string;
  scanned_at: string | null;
  full_name: string;
  event_name: string;
  venue: string | null;
  starts_at: string | null;
};

export default function DigitalPassPage() {
  const params = useParams();
  const token = String(params.token || "");
  const [pass, setPass] = useState<PassDetails | null>(null);
  const [qr, setQr] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [response, qrData] = await Promise.all([
          fetch(`/api/passes/lookup?token=${encodeURIComponent(token)}`, { cache: "no-store" }),
          QRCode.toDataURL(token, { errorCorrectionLevel: "Q", width: 280, margin: 2 }),
        ]);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "This pass could not be found.");
        if (active) {
          setPass(data.pass as PassDetails);
          setQr(qrData);
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load this pass.");
      } finally {
        if (active) setLoading(false);
      }
    }
    if (token) void load();
    else { setError("The pass link is incomplete."); setLoading(false); }
    return () => { active = false; };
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
                <span className="rounded-full border border-slate-600 px-2.5 py-1 text-[10px] uppercase tracking-wider text-slate-300">{pass.status}</span>
              </div>
              <h2 className="mt-4 text-xl font-bold">{pass.event_name}</h2>
              <p className="mt-1 text-sm text-slate-400">{pass.full_name}</p>
            </div>

            <div className="p-6">
              <div className="mx-auto flex w-fit items-center justify-center rounded-2xl bg-white p-3">
                {qr && <img src={qr} alt="Your private event pass QR code" className="h-64 w-64" />}
              </div>
              <div className="mt-5 grid gap-3 rounded-xl border border-slate-700 bg-black/20 p-4 text-sm">
                <div className="flex items-center gap-2 text-slate-300"><Ticket className="h-4 w-4 text-cyan-300" /> {pass.category || "General"} · {pass.public_id}</div>
                {pass.venue && <div className="flex items-center gap-2 text-slate-300"><MapPin className="h-4 w-4 text-cyan-300" /> {pass.venue}</div>}
                {pass.starts_at && <div className="flex items-center gap-2 text-slate-300"><Calendar className="h-4 w-4 text-cyan-300" /> {pass.starts_at}</div>}
                {pass.scanned_at && <p className="text-xs text-slate-500">Last scan: {pass.scanned_at}</p>}
              </div>
              <p className="mt-4 text-center text-xs leading-5 text-slate-500">Keep this link private. The QR code contains your secure pass credential and should only be shown to event staff.</p>
              <button type="button" onClick={() => window.print()} className="mt-5 w-full rounded-xl border border-slate-600 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800 print:hidden">Print pass</button>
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
