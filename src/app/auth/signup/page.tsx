"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

function ageFromDob(dob: string): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age >= 0 && age < 130 ? age : null;
}

function passwordScore(pw: string) {
  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 10) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ["Too weak", "Weak", "Fair", "Good", "Strong", "Excellent"];
  const colors = ["bg-red-500", "bg-orange-500", "bg-yellow-500", "bg-lime-500", "bg-emerald-500", "bg-cyan-400"];
  return { score, label: labels[score] || "Too weak", color: colors[score] || "bg-red-500", max: 5 };
}

export default function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [dob, setDob] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const age = useMemo(() => ageFromDob(dob), [dob]);
  const strength = useMemo(() => passwordScore(password), [password]);
  const match = confirm.length > 0 && password === confirm;
  const mismatch = confirm.length > 0 && password !== confirm;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, password, dateOfBirth: dob || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed");
        return;
      }
      router.push(`/auth/verify?email=${encodeURIComponent(email)}&delivery=${data.verificationEmailSent ? "1" : "0"}`);
    } catch {
      setError("Network error — try again");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center px-4 py-12 overflow-hidden bg-nexus-bg">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(124,58,237,0.18),_transparent_55%)]" />
      <div className="relative w-full max-w-md animate-enter">
        <div className="text-center mb-8">
          <img src="/logo.png" alt="NEXUS" className="mx-auto h-16 w-16 rounded-2xl shadow-glow-sm object-cover" />
          <h1 className="mt-4 text-2xl font-bold text-white tracking-tight">Create your account</h1>
          <p className="mt-1 text-sm text-nexus-muted">Join NEXUS · verify with email OTP</p>
        </div>

        <form onSubmit={onSubmit} className="rounded-2xl border border-nexus-border bg-nexus-card/80 backdrop-blur-xl p-6 shadow-xl space-y-4">
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</div>
          )}

          <div>
            <label className="block text-xs font-medium text-nexus-muted mb-1.5">Full name</label>
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your full name"
              className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500 transition-colors" />
          </div>

          <div>
            <label className="block text-xs font-medium text-nexus-muted mb-1.5">Email address</label>
            <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value.trim())} placeholder="you@example.com"
              className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500 transition-colors" />
            <p className="mt-1.5 text-[11px] leading-5 text-nexus-muted">Use an inbox you control. Verification codes, sign-in alerts, password resets, AI usage notices and account confirmations are sent to this address.</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-nexus-muted mb-1.5">
              Date of birth <span className="text-nexus-muted/70">(optional · age calculated live)</span>
            </label>
            <div className="flex gap-3 items-center">
              <input type="date" value={dob} onChange={(e) => setDob(e.target.value)}
                className="flex-1 rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500 transition-colors" />
              <div className="min-w-[4.5rem] rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-center">
                <div className="text-[10px] uppercase text-nexus-muted">Age</div>
                <div className="text-sm font-semibold tabular-nums text-violet-300">{age !== null ? age : "—"}</div>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-nexus-muted mb-1.5">Password</label>
            <div className="relative">
              <input type={showPw ? "text" : "password"} required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 pr-16 text-sm text-white outline-none focus:border-violet-500 transition-colors" />
              <button type="button" onClick={() => setShowPw((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-nexus-muted hover:text-white px-2">
                {showPw ? "Hide" : "Show"}
              </button>
            </div>
            {password.length > 0 && (
              <div className="mt-2 space-y-1">
                <div className="flex gap-1">
                  {Array.from({ length: strength.max }).map((_, i) => (
                    <div key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i < strength.score ? strength.color : "bg-nexus-border"}`} />
                  ))}
                </div>
                <p className="text-[11px] text-nexus-muted">{strength.label}</p>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-nexus-muted mb-1.5">Confirm password</label>
            <input type={showPw ? "text" : "password"} required value={confirm} onChange={(e) => setConfirm(e.target.value)}
              className={`w-full rounded-xl border bg-nexus-bg px-3 py-2.5 text-sm text-white outline-none transition-colors ${
                mismatch ? "border-red-500/60 focus:border-red-500" : match ? "border-emerald-500/60 focus:border-emerald-500" : "border-nexus-border focus:border-violet-500"
              }`} />
            {mismatch && <p className="mt-1 text-[11px] text-red-400">Passwords do not match</p>}
            {match && <p className="mt-1 text-[11px] text-emerald-400">Passwords match</p>}
          </div>

          <Button type="submit" className="w-full" disabled={loading || mismatch}>
            {loading ? "Creating account…" : "Create account"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-nexus-muted">
          Already have an account?{" "}
          <Link href="/auth/login" className="text-violet-400 hover:text-violet-300">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
