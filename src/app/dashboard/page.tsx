import Link from "next/link";
import { Calendar, QrCode, Bot, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardPage() {
  return (
    <div className="space-y-8 p-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Overview</h1>
          <p className="text-sm text-nexus-muted">NEXUS demo workspace · nexusai.vercel.app</p>
        </div>
        <div className="flex gap-2">
          <Link href="/workspace/demo/events"><Button variant="outline" size="sm">Events</Button></Link>
          <Link href="/workspace/demo/ai"><Button size="sm">AI Workspace</Button></Link>
        </div>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Events", href: "/workspace/demo/events", icon: Calendar },
          { label: "Passes", href: "/workspace/demo/passes", icon: QrCode },
          { label: "AI", href: "/workspace/demo/ai", icon: Bot },
          { label: "Scanner", href: "/scan/demo", icon: ScanLine },
        ].map((x) => (
          <Link key={x.label} href={x.href} className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-5 hover:border-nexus-primary/40">
            <x.icon className="h-6 w-6 text-nexus-primary mb-2" />
            <p className="font-semibold">{x.label}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
