"use client";

import Link from "next/link";
import { Bell, Search, Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Topbar({ title }: { title?: string }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-nexus-border bg-nexus-bg/80 backdrop-blur-xl px-4 lg:px-6">
      <div className="flex items-center gap-4">
        {title && (
          <h1 className="text-sm font-semibold text-white hidden sm:block">{title}</h1>
        )}
        <div className="relative hidden md:block">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-nexus-muted" />
          <input type="search" placeholder="Search events, passes, agents…" className="h-9 w-64 rounded-lg border border-nexus-border bg-nexus-card/50 pl-9 pr-3 text-sm placeholder:text-nexus-muted focus:outline-none focus:ring-1 focus:ring-nexus-primary" />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-4 w-4" />
          <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-nexus-primary" />
        </Button>
        <Button size="sm" className="hidden sm:inline-flex">
          <Plus className="h-4 w-4" />
          Quick create
        </Button>
        <Link href="/workspace/demo/ai">
          <Button variant="outline" size="sm" className="gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-nexus-primary" />
            AI
          </Button>
        </Link>
        <div className="h-8 w-8 rounded-full bg-gradient-to-br from-nexus-primary to-nexus-secondary flex items-center justify-center text-xs font-bold">N</div>
      </div>
    </header>
  );
}
