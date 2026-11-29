"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, Bot, Workflow, QrCode, Calendar, IdCard, Award,
  MessageSquare, Store, BarChart3, Plug, Settings, Sparkles, ChevronLeft,
} from "lucide-react";
import { cn } from "@/lib/utils";

const mainNav = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/workspace/demo/ai", label: "AI Workspace", icon: Bot },
  { href: "/workspace/demo/automation", label: "Automation", icon: Workflow },
  { href: "/workspace/demo/passes", label: "Pass Studio", icon: QrCode },
  { href: "/workspace/demo/events", label: "Events", icon: Calendar },
  { href: "/workspace/demo/identity", label: "Digital ID", icon: IdCard },
  { href: "/workspace/demo/certificates", label: "Certificates", icon: Award },
  { href: "/workspace/demo/communications", label: "Communications", icon: MessageSquare },
  { href: "/workspace/demo/marketplace", label: "Marketplace", icon: Store },
  { href: "/workspace/demo/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/workspace/demo/integrations", label: "Integrations", icon: Plug },
  { href: "/workspace/demo/settings", label: "Settings", icon: Settings },
];

export function Sidebar({ collapsed = false }: { collapsed?: boolean }) {
  const pathname = usePathname();
  return (
    <aside className={cn("flex flex-col border-r border-nexus-border bg-nexus-surface h-screen sticky top-0 transition-all", collapsed ? "w-[72px]" : "w-60")}>
      <div className="flex h-14 items-center gap-2 border-b border-nexus-border px-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-nexus-primary to-nexus-secondary">
          <Sparkles className="h-4 w-4 text-white" />
        </div>
        {!collapsed && <span className="font-bold tracking-tight">NEXUS</span>}
      </div>
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
        {mainNav.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link key={item.href} href={item.href} className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors", active ? "bg-nexus-primary/15 text-nexus-primary font-medium" : "text-nexus-muted hover:bg-nexus-card hover:text-white")}>
              <item.icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span>{item.label}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-nexus-border p-3">
        <div className={cn("rounded-lg bg-nexus-card/60 border border-nexus-border p-3", collapsed && "p-2")}>
          {!collapsed ? (
            <>
              <p className="text-xs font-medium">Demo Workspace</p>
              <p className="text-[11px] text-nexus-muted mt-0.5">Connect Supabase to unlock real data</p>
            </>
          ) : (
            <ChevronLeft className="h-4 w-4 text-nexus-muted mx-auto" />
          )}
        </div>
      </div>
    </aside>
  );
}
