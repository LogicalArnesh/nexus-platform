"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";

function VerifyForm() {
  const router = useRouter();
  const params = useSearchParams();
  const email = params.get("email") || "";
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState(params.get("delivery") === "0" ? "The account was created, but the first verification email was not delivered. Use Resend code below." : "");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid or expired code");
        return;
      }
      setInfo(data.welcomeEmailSent ? "Email verified. Your NEXUS welcome email has been sent to your registered address." : "Email verified. Your account is ready; email delivery could not be confirmed, so check your inbox or contact support if the welcome message does not arrive.");
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    setError("");
    setInfo("");
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, resend: true }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Could not resend");
      else setInfo(data.message || "If the account still needs verification, a fresh code has been sent.");
    } catch {
      setError("Network error");
    }
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center px-4 bg-nexus-bg">
      <div className="w-full max-w-md animate-enter">
        <div className="text-center mb-8">
          <img src="/logo.png" alt="NEXUS" className="mx-auto h-16 w-16 rounded-2xl object-cover shadow-glow-sm" />
          <h1 className="mt-4 text-2xl font-bold text-white">Verify your email</h1>
          <p className="mt-1 text-sm text-nexus-muted">
            Enter the 6-digit code sent to{" "}
            <span className="text-white font-medium">{email || "your inbox"}</span>
          </p>
          <p className="mt-1 text-[11px] text-nexus-muted">Code expires in 10 minutes · check spam if needed</p>
        </div>
        <form
          onSubmit={onSubmit}
          className="rounded-2xl border border-nexus-border bg-nexus-card/80 p-6 space-y-4 backdrop-blur-xl"
        >
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error}
            </div>
          )}
          {info && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
              {info}
            </div>
          )}
          <label className="block text-xs font-medium text-nexus-muted mb-1.5">OTP code</label>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="••••••"
            className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-3 text-center text-2xl tracking-[0.4em] font-mono text-white outline-none focus:border-violet-500"
          />
          <Button type="submit" className="w-full" disabled={loading || code.length < 6}>
            {loading ? "Verifying…" : "Verify & continue"}
          </Button>
          <button
            type="button"
            onClick={resend}
            className="w-full text-sm text-nexus-muted hover:text-violet-300 transition-colors"
          >
            Resend code
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-nexus-muted">
          <Link href="/auth/login" className="text-violet-400">
            Back to sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-nexus-bg flex items-center justify-center text-nexus-muted">Loading…</div>}>
      <VerifyForm />
    </Suspense>
  );
}
