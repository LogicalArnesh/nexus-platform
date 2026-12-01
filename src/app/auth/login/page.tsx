"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-nexus-bg">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <img src="/logo.png" alt="NEXUS" className="mx-auto h-16 w-16 rounded-xl object-contain" />
          <h1 className="mt-4 text-2xl font-bold text-white">Sign in to NEXUS</h1>
          <p className="mt-2 text-sm text-nexus-muted">AI-powered organizational OS</p>
        </div>
        <form onSubmit={onSubmit} className="rounded-2xl border border-nexus-border bg-nexus-card/80 p-6 shadow-xl">
          {error && (
            <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</div>
          )}
          <label className="block text-xs font-medium text-nexus-muted mb-1.5">Email or admin</label>
          <input type="text" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required
            className="mb-4 w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500"
            placeholder="you@company.com" />
          <label className="block text-xs font-medium text-nexus-muted mb-1.5">Password</label>
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required
            className="mb-2 w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500" />
          <div className="mb-6 text-right">
            <Link href="/auth/forgot-password" className="text-xs text-violet-400 hover:text-violet-300">Forgot password?</Link>
          </div>
          <Button type="submit" className="w-full" disabled={loading}>{loading ? "Signing in…" : "Sign in"}</Button>
        </form>
        <p className="mt-6 text-center text-sm text-nexus-muted">
          No account? <Link href="/auth/signup" className="text-violet-400 hover:text-violet-300">Create one</Link>
        </p>
      </div>
    </div>
  );
}
