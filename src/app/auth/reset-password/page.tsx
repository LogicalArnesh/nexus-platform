"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";

function ResetPasswordForm() {
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!token) return setError("This reset link is missing its token. Request a new one.");
    if (password.length < 8) return setError("Use at least 8 characters for your new password.");
    if (password !== confirm) return setError("The passwords do not match.");
    setLoading(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await response.json();
      if (!response.ok) return setError(data.error || "The reset link could not be used.");
      setDone(true);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-nexus-bg">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <img src="/logo.png" alt="NEXUS" className="mx-auto h-14 w-14 rounded-2xl object-cover" />
          <h1 className="mt-4 text-2xl font-bold text-white">{done ? "Password updated" : "Choose a new password"}</h1>
          <p className="mt-2 text-sm text-nexus-muted">{done ? "Your NEXUS account is ready for sign-in." : "Reset links are single-use and expire after one hour."}</p>
        </div>
        {done ? (
          <div className="rounded-2xl border border-emerald-400/20 bg-nexus-card/80 p-6 text-center">
            <p className="text-sm text-emerald-200 mb-5">Your password was changed successfully.</p>
            <Link href="/auth/login" className="inline-flex rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-semibold text-[#04110e]">Return to sign in</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="rounded-2xl border border-nexus-border bg-nexus-card/80 p-6 space-y-4">
            {error && <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</div>}
            {!token && <p className="text-sm text-amber-200">This link is incomplete. Request a fresh reset link.</p>}
            <div>
              <label htmlFor="new-password" className="mb-1.5 block text-xs font-medium text-nexus-muted">New password</label>
              <input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-400" />
            </div>
            <div>
              <label htmlFor="confirm-password" className="mb-1.5 block text-xs font-medium text-nexus-muted">Confirm new password</label>
              <input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirm} onChange={(e) => setConfirm(e.target.value)} className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-400" />
            </div>
            <Button type="submit" className="w-full" disabled={loading || !token}>{loading ? "Updating…" : "Update password"}</Button>
            <p className="text-center text-xs text-nexus-muted"><Link href="/auth/forgot" className="text-emerald-300 hover:underline">Request another reset link</Link></p>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return <Suspense fallback={<div className="min-h-screen bg-nexus-bg flex items-center justify-center text-nexus-muted">Loading reset form…</div>}><ResetPasswordForm /></Suspense>;
}
