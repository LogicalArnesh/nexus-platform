"use client";
import Link from "next/link";
export function Topbar() {
  return (
    <header className="h-14 border-b border-slate-800 flex items-center justify-between px-4 lg:px-6 bg-[#0d1424]/50 backdrop-blur">
      <p className="text-sm text-slate-400 lg:hidden font-semibold">NEXUS AI</p>
      <div className="flex-1" />
      <div className="flex items-center gap-3">
        <Link href="/events" className="text-xs text-slate-400 hover:text-white transition-colors">Public site</Link>
        <Link href="/auth/login" className="text-xs rounded-lg bg-violet-600/20 text-violet-300 px-3 py-1.5 border border-violet-500/30">Account</Link>
      </div>
    </header>
  );
}
