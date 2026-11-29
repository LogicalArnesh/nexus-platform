import Link from "next/link";
import { Sparkles, ArrowRight, QrCode, Bot, Shield, Zap, Calendar } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-nexus-bg text-white">
      <header className="border-b border-nexus-border/40 bg-nexus-bg/80 backdrop-blur-xl sticky top-0 z-50">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-nexus-primary to-nexus-secondary">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold">NEXUS</span>
          </Link>
          <div className="flex gap-3">
            <Link href="/auth/login" className="text-sm text-nexus-muted hover:text-white px-3 py-2">Sign in</Link>
            <Link href="/auth/signup" className="text-sm bg-nexus-primary hover:bg-nexus-primary-hover rounded-xl px-4 py-2 font-medium">Get Started</Link>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden pt-24 pb-20 px-4">
        <div className="absolute inset-0 bg-radial-glow pointer-events-none" />
        <div className="relative z-10 mx-auto max-w-4xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-nexus-border bg-nexus-card/50 px-4 py-1.5 text-sm text-nexus-muted mb-8">
            <span className="h-2 w-2 rounded-full bg-nexus-success animate-pulse" />
            AI + Events + Smart Passes
          </div>
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight">
            One platform.{" "}
            <span className="bg-gradient-to-r from-nexus-primary via-nexus-secondary to-nexus-accent bg-clip-text text-transparent">
              Infinite possibilities.
            </span>
          </h1>
          <p className="mt-6 text-lg text-nexus-muted max-w-2xl mx-auto">
            NEXUS is the AI-powered operating system for schools, colleges, events and businesses.
            Smart QR passes, digital identity, agents and automation.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/dashboard" className="inline-flex items-center justify-center gap-2 h-12 px-8 rounded-xl bg-nexus-primary font-medium shadow-glow-sm">
              Open dashboard <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/workspace/demo/ai" className="inline-flex items-center justify-center gap-2 h-12 px-8 rounded-xl border border-nexus-border hover:bg-nexus-card">
              Try AI workspace
            </Link>
          </div>
        </div>
      </section>

      <section className="py-16 px-4 max-w-7xl mx-auto">
        <h2 className="text-2xl font-bold text-center mb-10">Core modules</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { icon: Bot, title: "NEXUS AI", desc: "Agents for events, copy and support" },
            { icon: Calendar, title: "Events", desc: "Registration, guests, gates" },
            { icon: QrCode, title: "Smart Passes", desc: "Secure QR entry & attendance" },
            { icon: Shield, title: "Security", desc: "RBAC, hashed tokens, audit" },
          ].map((m) => (
            <div key={m.title} className="rounded-2xl border border-nexus-border bg-nexus-card/50 p-6">
              <m.icon className="h-8 w-8 text-nexus-primary mb-3" />
              <h3 className="font-semibold">{m.title}</h3>
              <p className="text-sm text-nexus-muted mt-1">{m.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-nexus-border py-10 text-center text-sm text-nexus-muted">
        <p>NEXUS · MIT · nexusai.vercel.app</p>
      </footer>
    </div>
  );
}
