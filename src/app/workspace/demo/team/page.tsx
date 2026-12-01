"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

type Member = {
  id: string;
  email: string;
  full_name?: string;
  role?: string;
};

export default function DemoTeamPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("gate_staff");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  function load() {
    setLoading(true);
    fetch("/api/team")
      .then(async (r) => {
        const d = await r.json();
        if (r.status === 401) setErr("Sign in as admin to manage team.");
        else setMembers(d.members || []);
      })
      .catch(() => setErr("Network error"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    const res = await fetch("/api/team", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, role }),
    });
    const d = await res.json();
    if (!res.ok) setErr(d.error || "Failed");
    else {
      setMsg(`Added ${email} as ${role}`);
      setEmail("");
      load();
    }
  }

  return (
    <div className="min-h-screen bg-nexus-bg text-white px-4 py-10">
      <div className="max-w-lg mx-auto space-y-6">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-violet-400/80">Access control</p>
          <h1 className="text-2xl font-bold mt-1">Team & gate staff</h1>
          <p className="text-sm text-nexus-muted mt-1">
            Admins can invite managers and gate staff who run the scanner for entry/exit attendance.
          </p>
        </div>
        <form onSubmit={addMember} className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-5 space-y-3">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="staff@company.com"
            className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm outline-none focus:border-violet-500"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm outline-none focus:border-violet-500"
          >
            <option value="gate_staff">Gate staff (scanner)</option>
            <option value="manager">Manager</option>
            <option value="admin">Admin</option>
            <option value="member">Member</option>
            <option value="viewer">Viewer</option>
          </select>
          <Button type="submit" className="w-full">
            Add team member
          </Button>
          {msg && <p className="text-sm text-emerald-400">{msg}</p>}
          {err && <p className="text-sm text-red-400">{err}</p>}
        </form>
        <div className="space-y-2">
          {loading && <p className="text-sm text-nexus-muted">Loading…</p>}
          {members.map((m) => (
            <div
              key={m.id}
              className="rounded-xl border border-nexus-border bg-nexus-card/40 px-4 py-3 flex justify-between text-sm"
            >
              <div>
                <p className="font-medium">{m.full_name || m.email}</p>
                <p className="text-xs text-nexus-muted">{m.email}</p>
              </div>
              <span className="text-[10px] uppercase text-violet-300">{m.role}</span>
            </div>
          ))}
        </div>
        <Link href="/dashboard" className="text-sm text-violet-400">
          ← Dashboard
        </Link>
      </div>
    </div>
  );
}
