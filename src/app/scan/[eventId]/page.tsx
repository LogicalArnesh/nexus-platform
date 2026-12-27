"use client";
import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { BrowserQRCodeReader } from "@zxing/browser";
import { motion } from "framer-motion";
import { Camera, CameraOff, CheckCircle2, CircleAlert, Loader2, ScanLine, ShieldCheck, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

type ScanResult = { ok: boolean; reason?: string; attendeeName?: string; attendeeEmail?: string | null; eventName?: string; at?: string; action?: string; emailSent?: boolean; status?: string };

export default function ScannerPage() {
  const { eventId } = useParams() as { eventId: string };
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const lockedRef = useRef(false);
  const [action, setAction] = useState<"entry" | "exit">("entry");
  const [manualPayload, setManualPayload] = useState("");
  const [loading, setLoading] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);

  function stopCamera() {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setCameraActive(false);
  }
  useEffect(() => () => { controlsRef.current?.stop(); controlsRef.current = null; }, []);

  async function verify(payload: string) {
    if (lockedRef.current || loading) return;
    lockedRef.current = true;
    setLoading(true); setResult(null);
    try {
      const response = await fetch("/api/passes/verify", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: payload.trim(), action, eventId }),
      });
      const data = await response.json();
      setResult({ ok: Boolean(data.ok), reason: data.reason, attendeeName: data.attendeeName, attendeeEmail: data.attendeeEmail, eventName: data.eventName, at: data.at, action: data.action || action, emailSent: data.emailSent, status: data.status });
      if (data.ok) setManualPayload("");
    } catch { setResult({ ok: false, reason: "Network error. Check the connection and retry." }); }
    finally { setLoading(false); stopCamera(); }
  }

  async function startCamera() {
    setCameraError(""); setResult(null); lockedRef.current = false;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access is not available in this browser. Use the live QR text field below."); return;
    }
    try {
      const reader = new BrowserQRCodeReader();
      const controls = await reader.decodeFromVideoDevice(undefined, videoRef.current!, (decoded) => {
        if (decoded && !lockedRef.current) void verify(decoded.getText());
      });
      controlsRef.current = controls; setCameraActive(true);
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : "Camera permission was denied or no camera was found.");
      setCameraActive(false);
    }
  }

  return (
    <main className="min-h-[calc(100dvh-3.5rem)] px-3 py-4 text-white sm:px-5 sm:py-7">
      <div className="mx-auto grid w-full max-w-5xl gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(280px,.75fr)]">
        <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="min-w-0 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-cyan-400/25 bg-cyan-400/10"><ScanLine className="h-6 w-6 text-cyan-200" /></div>
            <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[.22em] text-cyan-300">NEXUS · Gate operations</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">Live pass scanner</h1><p className="mt-1 break-all text-xs text-slate-400">Event reference · {eventId}</p></div>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3 sm:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold">Gate action</p><p className="mt-1 text-xs text-slate-400">Choose before scanning the attendee's live QR.</p></div>
              <div className="flex w-full rounded-xl border border-slate-700 bg-slate-950 p-1 sm:w-auto">{(["entry","exit"] as const).map((value)=><button key={value} type="button" onClick={()=>setAction(value)} className={`flex-1 rounded-lg px-5 py-2 text-sm font-semibold transition sm:flex-none ${action===value?"bg-cyan-400 text-slate-950":"text-slate-300 hover:bg-slate-800"}`}>{value==="entry"?"Check in":"Check out"}</button>)}</div>
            </div>
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-slate-700 bg-black sm:aspect-video">
              <video ref={videoRef} autoPlay muted playsInline className="h-full w-full object-cover" />
              {!cameraActive && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[radial-gradient(circle_at_center,rgba(34,211,238,.11),transparent_60%)] px-5 text-center"><div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan-300/30 bg-cyan-300/10"><Camera className="h-8 w-8 text-cyan-200" /></div><div><p className="font-semibold">Camera ready</p><p className="mt-1 text-xs text-slate-400">Allow camera access to scan the attendee's changing QR code.</p></div></div>}
              {cameraActive && <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><div className="h-44 w-44 max-h-[65%] max-w-[65%] rounded-2xl border-2 border-cyan-300 shadow-[0_0_0_999px_rgba(0,0,0,.28),0_0_25px_rgba(34,211,238,.35)]" /></div>}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">{!cameraActive?<Button type="button" className="w-full" onClick={()=>void startCamera()} disabled={loading}><Camera className="mr-2 h-4 w-4"/>Start camera</Button>:<Button type="button" variant="outline" className="w-full" onClick={stopCamera}><CameraOff className="mr-2 h-4 w-4"/>Stop camera</Button>}<Button type="button" variant="outline" className="w-full" onClick={()=>{lockedRef.current=false;setResult(null);setCameraError("");setManualPayload("");}} disabled={loading}>Ready for next pass</Button></div>
            {cameraError && <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0"/>{cameraError}</div>}
          </div>
        </motion.section>
        <aside className="min-w-0 space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5"><div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-300"/><h2 className="font-semibold">Gate verification</h2></div><p className="mt-2 text-xs leading-5 text-slate-400">Only a valid, short-lived signed QR is accepted. Printed pass QR codes open the attendee's live pass page; staff scan the refreshing code shown on that screen.</p>
            <form onSubmit={(event)=>{event.preventDefault();void verify(manualPayload);}} className="mt-4 space-y-2"><label className="text-xs font-semibold text-slate-300" htmlFor="live-qr">Manual live-code fallback</label><textarea id="live-qr" value={manualPayload} onChange={(event)=>setManualPayload(event.target.value)} placeholder="Paste the live QR payload here…" rows={3} className="w-full resize-y rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-xs text-white outline-none placeholder:text-slate-600 focus:border-cyan-400"/><Button type="submit" className="w-full" disabled={loading||!manualPayload.trim()}>{loading?<><Loader2 className="mr-2 h-4 w-4 animate-spin"/>Verifying…</>:`Record ${action==="entry"?"check-in":"check-out"}`}</Button></form>
          </div>
          {result && <div className={`rounded-2xl border p-4 ${result.ok?"border-emerald-400/30 bg-emerald-400/10":"border-rose-400/30 bg-rose-400/10"}`}><div className="flex items-center gap-2">{result.ok?<CheckCircle2 className="h-5 w-5 text-emerald-300"/>:<XCircle className="h-5 w-5 text-rose-300"/>}<p className={`font-semibold ${result.ok?"text-emerald-200":"text-rose-200"}`}>{result.ok?(result.action==="entry"?"Entry accepted":"Exit accepted"):"Pass rejected"}</p></div>
            {result.ok?<div className="mt-3 space-y-2 text-sm"><p className="text-lg font-bold">{result.attendeeName}</p><p className="text-xs text-slate-300">{result.eventName}</p><p className="text-xs text-slate-300">{result.at?new Date(result.at).toLocaleString():""}</p><div className="rounded-lg border border-white/10 bg-black/10 px-3 py-2 text-xs">{result.emailSent?"Attendee email confirmation sent.":"Attendance recorded. Email could not be confirmed as sent."}</div><p className="text-[11px] text-slate-400">Current pass state: {result.status}</p></div>:<p className="mt-2 text-sm text-rose-100">{result.reason}</p>}
          </div>}
          <div className="rounded-xl border border-cyan-400/15 bg-cyan-400/5 p-3 text-xs leading-5 text-slate-400"><p className="font-semibold text-cyan-200">Mobile gate checklist</p>Open on HTTPS, allow camera access, choose Check in or Check out, and hold the live QR inside the frame. Use the manual fallback if the camera is unavailable.</div>
        </aside>
      </div>
    </main>
  );
}
