"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Activity, Bot, CalendarDays, Grid3X3, ScanLine } from "lucide-react";

export function Topbar() {
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => { if (active) setIsAdmin(Boolean(data.user?.isAdmin)); })
      .catch(() => { if (active) setIsAdmin(false); });
    return () => { active = false; };
  }, []);

  return (
    <header className="flex h-14 items-center justify-between gap-3 border-b border-emerald-950/80 bg-[#07120f]/75 px-4 backdrop-blur lg:px-6">
      <p className="text-sm font-semibold text-emerald-100 lg:hidden">NEXUS AI</p>
      <div className="flex-1" />
      <div className="flex items-center gap-2 sm:gap-3">
        {isAdmin ? (
          <>
            <Link href="/dashboard/apps" className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/15 bg-emerald-400/5 px-2.5 py-1.5 text-[11px] text-emerald-200 hover:bg-emerald-400/10 sm:text-xs"><Grid3X3 className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Mini-apps</span></Link>
            <Link href="/dashboard/control-room" className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/15 bg-cyan-400/5 px-2.5 py-1.5 text-[11px] text-cyan-100 hover:bg-cyan-400/10 sm:text-xs"><Activity className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Control Room</span></Link>
            <Link href="/workspace/admin/events" className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/15 px-2.5 py-1.5 text-[11px] text-emerald-100 hover:bg-emerald-400/10 sm:text-xs"><CalendarDays className="h-3.5 w-3.5" /> Events</Link>
            <Link href="/scan" className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/20 bg-cyan-400/5 px-2.5 py-1.5 text-[11px] text-cyan-100 hover:bg-cyan-400/10 sm:text-xs"><ScanLine className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Gate scanner</span><span className="sm:hidden">Scan</span></Link>
          </>
        ) : (
          <>
            <Link href="/workspace/member/ai" className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/15 bg-emerald-400/5 px-2.5 py-1.5 text-[11px] text-emerald-200 hover:bg-emerald-400/10 sm:text-xs"><Bot className="h-3.5 w-3.5" /> AI Chat</Link>
            <Link href="/dashboard/apps" className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/15 bg-cyan-400/5 px-2.5 py-1.5 text-[11px] text-cyan-100 hover:bg-cyan-400/10 sm:text-xs"><Grid3X3 className="h-3.5 w-3.5" /> Apps</Link>
            <Link href="/events" className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/15 bg-cyan-400/5 px-2.5 py-1.5 text-[11px] text-cyan-100 hover:bg-cyan-400/10 sm:text-xs"><CalendarDays className="h-3.5 w-3.5" /> Programs</Link>
          </>
        )}
        <Link href="/dashboard" className="rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-xs text-emerald-100 hover:bg-emerald-400/15">Account</Link>
      </div>
    </header>
  );
}
