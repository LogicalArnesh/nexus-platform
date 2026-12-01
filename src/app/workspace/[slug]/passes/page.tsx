"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QrCode, Shield } from "lucide-react";

export default function PassesPage() {
  const { slug } = useParams() as { slug: string };
  return (
    <div className="space-y-6 animate-enter max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold">Pass Studio</h1>
        <p className="text-sm text-nexus-muted mt-1">
          Passes are issued when guests register for a published program. Tokens are hashed; QR links use opaque credentials.
        </p>
      </div>
      <div className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-6 space-y-3">
        <div className="flex items-start gap-3">
          <Shield className="h-5 w-5 text-violet-400 shrink-0 mt-0.5" />
          <div className="text-sm text-nexus-muted">
            Security model: random high-entropy token stored as SHA-256 only. Scanner records entry and exit times.
          </div>
        </div>
        <Link
          href={`/workspace/${slug}/events`}
          className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium hover:bg-violet-500"
        >
          <QrCode className="h-4 w-4" /> Manage events and issue passes
        </Link>
      </div>
    </div>
  );
}
