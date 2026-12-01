"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Member = { id: string; email: string; full_name?: string; role: string };

export default function TeamPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("gate_staff");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    const res = await fetch("/api/team");
    if (res.ok) {
      const d = await res.json();
      setMembers(d.members || []);
    }
  }
  useEffect(() => { load(); }, []);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setMsg(""); setErr("");
    const res = await fetch("/api/team", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, role }),
    });
    const d = await res.json();
    if (!res.ok) setErr(d.error || "Failed");
    else { setMsg("Member added"); setEmail(""); load(); }
  }

  return (
    <div className="max-w-2xl space-y-6 animate-enter">
      <div>
        <h1 className="text-2xl font-bold">Team & gate staff</h1>
        <p className="text-sm text-nexus-muted mt-1">
          Gate staff scan passes for entry and exit. Admins manage roles.
        </p>
      </div>
      <form onSubmit={invite} className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-5 space-y-3">
        {msg && <p className="text-sm text-emerald-300">{msg}</p>}
        {err && <p className="text-sm text-red-300">{err}</p>}
        <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="colleague@org.com"
          className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm" />
        <select value={role} onChange={(e) => setRole(e.target.value)}
          className="w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm">
          <option value="admin">Admin</option>
          <option value="manager">Manager</option>
          <option value="gate_staff">Gate staff</option>
          <option value="member">Member</option>
          <option value="viewer">Viewer</option>
        </select>
        <Button type="submit">Add team member</Button>
      </form>
      <ul className="space-y-2">
        {members.map((m) => (
          <li key={m.id} className="flex justify-between rounded-xl border border-nexus-border px-4 py-3 text-sm">
            <span>{m.full_name || m.email}</span>
            <span className="text-nexus-muted capitalize">{m.role}</span>
          </li>
        ))}
        {members.length === 0 && <p className="text-sm text-nexus-muted">No members listed yet.</p>}
      </ul>
    </div>
  );
}
