import Link from "next/link";
import {
  Activity, LayoutDashboard, Globe, GitBranch, Folder, BarChart3, Dumbbell,
  Code2, Database, Users, ShieldCheck, CalendarDays, MapPin,
  ArrowUpRight, Sparkles,
} from "lucide-react";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";

const ICONS = {
  activity: Activity,
  "panels-top-left": LayoutDashboard,
  orbit: Globe,
  workflow: GitBranch,
  vault: Folder,
  "chart-no-axes-combined": BarChart3,
  dumbbell: Dumbbell,
  "code-xml": Code2,
  database: Database,
  users: Users,
  "shield-check": ShieldCheck,
  "calendar-clock": CalendarDays,
  "map-pinned": MapPin,
} as const;

const accentClasses: Record<string, string> = {
  mint: "border-emerald-400/20 from-emerald-400/10 to-emerald-400/0 text-emerald-300",
  cyan: "border-cyan-400/20 from-cyan-400/10 to-cyan-400/0 text-cyan-300",
  teal: "border-teal-400/20 from-teal-400/10 to-teal-400/0 text-teal-300",
  blue: "border-sky-400/20 from-sky-400/10 to-sky-400/0 text-sky-300",
};

export default async function AppsPage() {
  const user = await requireAuthenticatedUser();
  return (
    <div className="mx-auto max-w-7xl space-y-8 animate-enter">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-300">NEXUS Mini-apps</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">One platform. Thirteen workbenches.</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            Specialized workspaces for operations, design, research, developers, data and team delivery — all inside your NEXUS account.
          </p>
        </div>
        {user.isAdmin ? <Link href="/dashboard/control-room" className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-400/15">
          <Activity className="h-4 w-4" /> AI Control Room <ArrowUpRight className="h-4 w-4" />
        </Link> : <Link href="/workspace/member/ai" className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-400/15">
          <Sparkles className="h-4 w-4" /> Open AI chat <ArrowUpRight className="h-4 w-4" />
        </Link>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {NEXUS_MODULES.map((module) => {
          const Icon = ICONS[module.icon as keyof typeof ICONS] || Sparkles;
          return (
            <Link
              key={module.id}
              href={`/dashboard/apps/${module.id}`}
              className={`group relative overflow-hidden rounded-2xl border bg-gradient-to-br ${accentClasses[module.accent]} p-5 transition duration-200 hover:-translate-y-1 hover:border-emerald-300/40 hover:shadow-[0_18px_55px_-35px_rgba(45,212,191,.5)]`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="rounded-xl border border-white/10 bg-slate-950/50 p-3">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-white/10 bg-slate-950/40 px-2.5 py-1 text-[10px] uppercase tracking-wider text-slate-400">{module.category}</span>
              </div>
              <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">{module.eyebrow}</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <h2 className="text-xl font-bold tracking-wide text-white">{module.name}</h2>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-emerald-300" />
              </div>
              <p className="mt-2 min-h-10 text-sm leading-5 text-slate-400">{module.description}</p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {module.highlights.slice(0, 3).map((item) => (
                  <span key={item} className="rounded-lg border border-white/10 bg-slate-950/30 px-2 py-1 text-[10px] text-slate-400">{item}</span>
                ))}
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
                <span className="text-slate-500">Open workbench</span>
                <span className="font-medium text-emerald-200">Launch module →</span>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="rounded-2xl border border-cyan-400/15 bg-gradient-to-r from-emerald-400/5 via-cyan-400/5 to-transparent p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl bg-emerald-300/10 p-2.5 text-emerald-200"><Sparkles className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-white">Shared NEXUS foundation</h3>
            <p className="mt-1 text-xs leading-5 text-slate-400">Every workbench uses your signed-in identity and private workspace records. AI tasks use the providers configured in API Keys and are included in Control Room traces.</p>
          </div>
          <Link href="/settings/api-keys" className="text-sm font-semibold text-cyan-200 hover:text-cyan-100">Configure providers →</Link>
        </div>
      </div>
    </div>
  );
}
