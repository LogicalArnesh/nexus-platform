"use client";
import Link from "next/link";
import { Activity, Grid3X3 } from "lucide-react";

export function Topbar() {
  return (
    <header className="flex h-14 items-center justify-between gap-3 border-b border-emerald-950/80 bg-[#07120f]/75 px-4 backdrop-blur lg:px-6">
      <p className="text-sm font-semibold text-emerald-100 lg:hidden">NEXUS AI</p>
      <div className="flex-1" />
      <div className="flex items-center gap-2 sm:gap-3">
        <Link href="/dashboard/apps" className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/15 bg-emerald-400/5 px-2.5 py-1.5 text-[11px] text-emerald-200 hover:bg-emerald-400/10 sm:text-xs"><Grid3X3 className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Mini-apps</span><span className="sm:hidden">Apps</span></Link>
        <Link href="/dashboard/control-room" className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/15 bg-cyan-400/5 px-2.5 py-1.5 text-[11px] text-cyan-100 hover:bg-cyan-400/10 sm:text-xs"><Activity className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Control Room</span><span className="sm:hidden">AI</span></Link>
        <Link href="/events" className="hidden text-xs text-slate-400 transition-colors hover:text-white sm:inline">Public site</Link>
        <Link href="/auth/login" className="rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-xs text-emerald-100 hover:bg-emerald-400/15">Account</Link>
      </div>
    </header>
  );
}
