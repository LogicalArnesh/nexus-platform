"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Request failed");
      else setMsg("If that email exists, a reset link was sent.");
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-nexus-bg">
      <div className="w-full max-w-md animate-enter">
        <div className="text-center mb-8">
          <img src="/logo.png" alt="NEXUS" className="mx-auto h-14 w-14 rounded-2xl object-cover" />
          <h1 className="mt-4 text-2xl font-bold">Reset password</h1>
          <p className="text-sm text-nexus-muted mt-1">We will email a secure link</p>
        </div>
        <form onSubmit={onSubmit} className="rounded-2xl border border-nexus-border bg-nexus-card/80 p-6 space-y-4">
          {error && <div className="text-sm text-red-300">{error}</div>}
          {msg && <div className="text-sm text-emerald-300">{msg}</div>}
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm outline-none focus:border-violet-500"
          />
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Sending…" : "Send reset link"}
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-nexus-muted">
          <Link href="/auth/login" className="text-violet-400">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
