"use client";
import { useState } from "react";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import { ScanLine, Loader2, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ScannerPage() {
  const { eventId } = useParams() as { eventId: string };
  const [token, setToken] = useState("");
  const [action, setAction] = useState<"entry" | "exit">("entry");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    ok: boolean; reason?: string; attendeeName?: string; at?: string; action?: string;
  } | null>(null);

  async function scan(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch("/api/passes/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim(), action, eventId }),
      });
      const data = await res.json();
      setResult({
        ok: !!data.ok,
        reason: data.reason,
        attendeeName: data.attendeeName,
        at: data.at,
        action: data.action || action,
      });
      if (data.ok) setToken("");
    } catch {
      setResult({ ok: false, reason: "Network error" });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen text-white flex items-center justify-center px-4">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-2xl border border-nexus-border bg-nexus-card/80 backdrop-blur p-6 space-y-4"
      >
        <div className="flex items-center gap-3">
          <ScanLine className="h-8 w-8 text-violet-400" />
          <div>
            <h1 className="font-bold text-lg">Gate scanner</h1>
            <p className="text-xs text-nexus-muted">Event · {eventId}</p>
          </div>
        </div>
        <div className="flex gap-2">
          {(["entry", "exit"] as const).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setAction(a)}
              className={`flex-1 rounded-xl py-2 text-sm border capitalize ${
                action === a
                  ? "border-violet-500 bg-violet-500/20 text-violet-200"
                  : "border-nexus-border text-nexus-muted"
              }`}
            >
              {a}
            </button>
          ))}
        </div>
        <form onSubmit={scan} className="space-y-3">
          <input
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste pass token / QR payload"
            className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
          />
          <Button type="submit" className="w-full" disabled={loading || !token.trim()}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Checking…
              </>
            ) : (
              `Record ${action}`
            )}
          </Button>
        </form>
        {result && (
          <div
            className={`rounded-xl px-4 py-3 flex items-center gap-3 text-sm ${
              result.ok
                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                : "bg-red-500/15 text-red-300 border border-red-500/30"
            }`}
          >
            {result.ok ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
            <div>
              <p className="font-semibold">{result.ok ? `Accepted · ${result.action}` : "Rejected"}</p>
              <p className="text-xs opacity-80">{result.attendeeName || result.reason}</p>
              {result.at && <p className="text-[10px] opacity-70 font-mono mt-0.5">{result.at}</p>}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
