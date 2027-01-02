"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard, Calendar, QrCode, Bot, Mail, ScanLine, Globe, Key,
  BarChart3, Sparkles, Users, HelpCircle, Activity, Grid3X3, Workflow, Dumbbell, Mic,
} from "lucide-react";
import { cn } from "@/lib/utils";

const memberLinks = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/workspace/member/ai", label: "AI Workspace", icon: Bot },
  { href: "/tinyasr/index.html", label: "NEXUS Voice", icon: Mic },
  { href: "/tinyasr/index.html", label: "NEXUS Voice", icon: Mic },
  { href: "/dashboard/apps", label: "Mini-apps", icon: Grid3X3 },
  { href: "/chamber", label: "Oracle Chamber", icon: Sparkles },
  { href: "/chamber/tarot", label: "Tarot reading", icon: Sparkles },
  { href: "/chamber/guess", label: "Twenty questions", icon: HelpCircle },
  { href: "/settings/api-keys", label: "Provider keys", icon: Key },
  { href: "/usage", label: "Usage & reports", icon: BarChart3 },
  { href: "/events", label: "Public programs", icon: Globe },
];

const adminLinks = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/apps", label: "Mini-app studio", icon: Grid3X3 },
  { href: "/dashboard/apps/forge", label: "Forge Fitness", icon: Dumbbell },
  { href: "/dashboard/control-room", label: "AI Control Room", icon: Activity },
  { href: "/workspace/admin/events", label: "Program management", icon: Calendar },
  { href: "/workspace/admin/passes", label: "Pass inventory", icon: QrCode },
  { href: "/workspace/member/ai", label: "AI Workspace", icon: Bot },
  { href: "/chamber", label: "Oracle Chamber", icon: Sparkles },
  { href: "/chamber/tarot", label: "Tarot reading", icon: Sparkles },
  { href: "/chamber/guess", label: "Twenty questions", icon: HelpCircle },
  { href: "/settings/api-keys", label: "Provider keys", icon: Key },
  { href: "/usage", label: "Usage & reports", icon: BarChart3 },
  { href: "/workspace/admin/communications", label: "Communications", icon: Mail },
  { href: "/workspace/admin/team", label: "Team", icon: Users },
  { href: "/events", label: "Public programs", icon: Globe },
  { href: "/scan", label: "Scanner", icon: ScanLine },
];

export function Sidebar() {
  const pathname = usePathname();
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => { if (active) setIsAdmin(Boolean(data.user?.isAdmin)); })
      .catch(() => { if (active) setIsAdmin(false); });
    return () => { active = false; };
  }, []);

  const links = isAdmin ? adminLinks : memberLinks;
  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-emerald-950/80 bg-[#07120f]/95 backdrop-blur lg:flex">
      <div className="flex h-14 items-center gap-2 border-b border-emerald-950/80 px-4">
        <img src="/logo.png" alt="" className="h-8 w-8 rounded-lg object-cover" />
        <span className="font-bold tracking-tight text-white">NEXUS <span className="text-emerald-300">AI</span></span>
        <span className="ml-auto rounded-full border border-cyan-400/20 bg-cyan-400/5 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-cyan-200">{isAdmin ? "ADMIN" : "MEMBER"}</span>
      </div>
      <div className="px-4 pb-1 pt-4 text-[9px] font-semibold uppercase tracking-[0.2em] text-slate-600">Workspace</div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3 pt-2">
        {links.map((link) => {
          const active = pathname === link.href || (link.href !== "/dashboard" && pathname.startsWith(`${link.href}/`));
          return (
            <Link key={link.href} href={link.href} className={cn(
              "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition-all duration-200",
              active
                ? "border-emerald-400/20 bg-gradient-to-r from-emerald-400/15 to-cyan-400/5 text-emerald-100 shadow-[inset_2px_0_0_rgba(52,211,153,.8)]"
                : "border-transparent text-slate-400 hover:border-slate-800 hover:bg-slate-900/70 hover:text-white"
            )}>
              <link.icon className={cn("h-4 w-4 shrink-0", active ? "text-emerald-300" : "text-slate-500")} />
              {link.label}
            </Link>
          );
        })}
      </nav>
      <div className="m-3 rounded-xl border border-emerald-400/15 bg-gradient-to-br from-emerald-400/10 to-cyan-400/5 p-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-100"><Activity className="h-3.5 w-3.5" /> {isAdmin ? "Platform telemetry" : "Your AI allowance"}</div>
        <p className="mt-1 text-[10px] leading-4 text-slate-500">{isAdmin ? "Global provider traces and program operations." : "Chat with AI and track tokens remaining for your account."}</p>
        <Link href={isAdmin ? "/dashboard/control-room" : "/usage"} className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-cyan-200 hover:underline">{isAdmin ? "Open Control Room" : "View usage"} <Workflow className="h-3 w-3" /></Link>
      </div>
    </aside>
  );
}
