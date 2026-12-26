"use client";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function DemoCommunicationsPage() {
  const [to, setTo] = useState("");
  const [type, setType] = useState("pass");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function send() {
    setMsg("");
    setErr("");
    setLoading(true);
    try {
      const res = await fetch("/api/email/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, type }),
      });
      const data = await res.json();
      if (!res.ok) setErr(data.error || "Send failed");
      else setMsg(data.message || ("Email accepted by " + (data.provider || "mail provider") + "."));
    } catch {
      setErr("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-nexus-bg text-white px-4 py-10">
      <div className="max-w-lg mx-auto space-y-6 animate-enter">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-violet-400/80">NEXUS · Demo</p>
          <h1 className="text-2xl font-bold mt-1">Communications</h1>
          <p className="text-sm text-nexus-muted mt-1">
            Themed Gmail SMTP for OTP, passes, confirmations, and reminders.
          </p>
        </div>
        <div className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-5 space-y-3">
          <input
            type="email"
            required
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="you@email.com"
            className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500"
          >
            <option value="pass">Pass delivery</option>
            <option value="registration">Registration</option>
            <option value="reminder">Reminder</option>
            <option value="otp">OTP sample</option>
          </select>
          <Button onClick={send} disabled={loading || !to} className="w-full">
            {loading ? "Sending\u2026" : "Send test email"}
          </Button>
          {msg && <p className="text-sm text-emerald-400">{msg}</p>}
          {err && <p className="text-sm text-red-400">{err}</p>}
        </div>
        <Link href="/dashboard" className="text-sm text-violet-400 hover:text-violet-300">
          \u2190 Dashboard
        </Link>
      </div>
    </div>
  );
}
