import Link from "next/link";
import { Calendar, QrCode, Bot, BarChart3, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardPage() {
  return (
    <div className="space-y-8 p-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Overview</h1>
          <p className="text-sm text-nexus-muted">NEXUS workspace</p>
        </div>
        <div className="flex gap-2">
          <Link href="/usage"><Button variant="outline" size="sm">Usage</Button></Link>
          <Link href="/workspace/demo/ai"><Button size="sm">AI Workspace</Button></Link>
        </div>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          { label: "Usage & quotas", href: "/usage", icon: BarChart3, desc: "Limits and % used" },
          { label: "AI Workspace", href: "/workspace/demo/ai", icon: Bot, desc: "Agents and chat" },
          { label: "API keys", href: "/settings/api-keys", icon: KeyRound, desc: "Bring your own keys" },
          { label: "Events", href: "/workspace/demo/events", icon: Calendar, desc: "Event management" },
          { label: "Pass Studio", href: "/workspace/demo/passes", icon: QrCode, desc: "QR passes" },
        ].map((x) => (
          <Link
            key={x.label}
            href={x.href}
            className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-5 hover:border-violet-500/40 transition"
          >
            <x.icon className="h-6 w-6 text-nexus-primary mb-2" />
            <p className="font-semibold">{x.label}</p>
            <p className="text-xs text-nexus-muted mt-1">{x.desc}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
