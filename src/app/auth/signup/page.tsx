"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export default function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed");
        return;
      }
      router.push(`/auth/verify?email=${encodeURIComponent(email)}`);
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
          <img src="/logo.png" alt="NEXUS" className="mx-auto h-16 w-16 rounded-xl" />
          <h1 className="mt-4 text-2xl font-bold text-white">Create your account</h1>
        </div>
        <form onSubmit={onSubmit} className="rounded-2xl border border-nexus-border bg-nexus-card/80 p-6">
          {error && (
            <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</div>
          )}
          <label className="block text-xs font-medium text-nexus-muted mb-1.5">Full name</label>
          <input required value={fullName} onChange={(e) => setFullName(e.target.value)}
            className="mb-4 w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500" />
          <label className="block text-xs font-medium text-nexus-muted mb-1.5">Work email</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
            className="mb-4 w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500" />
          <label className="block text-xs font-medium text-nexus-muted mb-1.5">Password (min 6)</label>
          <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)}
            className="mb-6 w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm text-white outline-none focus:border-violet-500" />
          <Button type="submit" className="w-full" disabled={loading}>{loading ? "Creating…" : "Create account"}</Button>
        </form>
        <p className="mt-6 text-center text-sm text-nexus-muted">
          Already have an account? <Link href="/auth/login" className="text-violet-400">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
