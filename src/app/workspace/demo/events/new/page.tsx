"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function DemoNewEventPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<"offline" | "online" | "hybrid">("offline");
  const [location, setLocation] = useState("");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [capacity, setCapacity] = useState("100");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: title,
          mode,
          venue: location || undefined,
          meetingUrl: meetingUrl || undefined,
          startsAt: startsAt || undefined,
          capacity: Number(capacity) || 100,
          status: "published",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create event");
        return;
      }
      router.push("/workspace/demo/events");
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-nexus-bg text-white px-4 py-10">
      <div className="max-w-lg mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold">New program</h1>
          <p className="text-sm text-nexus-muted mt-1">
            Offline meetup, online meeting, or hybrid — passes and attendance follow the mode.
          </p>
        </div>
        <form onSubmit={onSubmit} className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error}
            </div>
          )}
          <div>
            <label className="text-xs text-nexus-muted">Title</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm outline-none focus:border-violet-500"
              placeholder="Annual Farewell 2026"
            />
          </div>
          <div>
            <label className="text-xs text-nexus-muted">Mode</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as typeof mode)}
              className="mt-1 w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm outline-none focus:border-violet-500"
            >
              <option value="offline">Offline (physical + QR scan)</option>
              <option value="online">Online (meeting link + attendance)</option>
              <option value="hybrid">Hybrid</option>
            </select>
          </div>
          {(mode === "offline" || mode === "hybrid") && (
            <div>
              <label className="text-xs text-nexus-muted">Venue / location</label>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="mt-1 w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm outline-none focus:border-violet-500"
                placeholder="Main auditorium"
              />
            </div>
          )}
          {(mode === "online" || mode === "hybrid") && (
            <div>
              <label className="text-xs text-nexus-muted">Meeting URL</label>
              <input
                type="url"
                value={meetingUrl}
                onChange={(e) => setMeetingUrl(e.target.value)}
                className="mt-1 w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm outline-none focus:border-violet-500"
                placeholder="https://meet.google.com/\u2026"
              />
            </div>
          )}
          <div>
            <label className="text-xs text-nexus-muted">Starts at</label>
            <input
              type="datetime-local"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="mt-1 w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm outline-none focus:border-violet-500"
            />
          </div>
          <div>
            <label className="text-xs text-nexus-muted">Capacity</label>
            <input
              type="number"
              min={1}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              className="mt-1 w-full rounded-xl border border-nexus-border bg-nexus-bg px-3 py-2.5 text-sm outline-none focus:border-violet-500"
            />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Creating\u2026" : "Create program"}
          </Button>
        </form>
        <Link href="/workspace/demo/events" className="text-sm text-violet-400">
          \u2190 Events
        </Link>
      </div>
    </div>
  );
}
