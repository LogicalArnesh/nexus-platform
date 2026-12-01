"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Calendar,
  QrCode,
  Bot,
  Mail,
  ScanLine,
  Globe,
  Key,
  BarChart3,
  Sparkles,
  Users,
  HelpCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

const links = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/workspace/demo/events", label: "Events", icon: Calendar },
  { href: "/workspace/demo/passes", label: "Passes", icon: QrCode },
  { href: "/workspace/demo/ai", label: "AI Workspace", icon: Bot },
  { href: "/chamber", label: "Oracle Chamber", icon: Sparkles },
  { href: "/chamber/tarot", label: "Tarot reading", icon: Sparkles },
  { href: "/chamber/guess", label: "Twenty questions", icon: HelpCircle },
  { href: "/settings/api-keys", label: "API keys", icon: Key },
  { href: "/usage", label: "Usage", icon: BarChart3 },
  { href: "/workspace/demo/communications", label: "Email", icon: Mail },
  { href: "/workspace/demo/team", label: "Team", icon: Users },
  { href: "/events", label: "Public events", icon: Globe },
  { href: "/scan", label: "Scanner", icon: ScanLine },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-slate-800 bg-[#0d1424]/80 backdrop-blur">
      <div className="h-14 flex items-center gap-2 px-4 border-b border-slate-800">
        <img src="/logo.png" alt="" className="h-8 w-8 rounded-lg object-cover" />
        <span className="font-bold tracking-tight">NEXUS AI</span>
      </div>
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {links.map((l) => {
          const active = pathname === l.href;
          return (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition-all duration-200",
                active
                  ? "bg-violet-600/20 text-violet-300 border border-violet-500/30"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/60 hover:translate-x-0.5"
              )}
            >
              <l.icon className="h-4 w-4 shrink-0" />
              {l.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
