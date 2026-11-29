# NEXUS Platform

**One platform. Infinite possibilities.**

NEXUS is an AI-powered multi-tenant organizational operating system. It combines **AI agents**, **workflow automation**, **smart QR passes**, **digital identity**, **event management**, **certificates** and **collaborative workspaces** into one coherent SaaS platform.

> Built for schools, colleges, event organizers, businesses and membership-driven organizations.

[![License: MIT](https://img.shields.io/badge/License-MIT-violet.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-green)](https://supabase.com/)

---

## Live Demo & Repo

- **GitHub**: [github.com/LogicalArnesh/nexus-platform](https://github.com/LogicalArnesh/nexus-platform)
- **Deploy**: One-click to Vercel (see below)

---

## Product Modules

| Module | Purpose |
|--------|---------|
| **NEXUS AI** | Multi-provider agents, tools, memory, human approval |
| **NEXUS Flow** | Visual automation builder + durable execution |
| **NEXUS Pass** | Secure QR passes, gates, offline scanning, attendance |
| **NEXUS ID** | Organization-issued digital credentials |
| **NEXUS Events** | Registration, RSVP, multi-gate, analytics |
| **NEXUS Cert** | Bulk certificates + public verification |
| **NEXUS Connect** | Transactional email, notifications, webhooks |
| **NEXUS Market** | Agents, workflows & template marketplace |

Shared foundation: Authentication · Organizations · RBAC · Billing · AI Gateway · Audit Logs · Storage

---

## Recommended Launch Path (V1)

Do **not** ship all eight modules half-finished.

**NEXUS V1 focus:**

1. **Events** – create events, bulk attendee import
2. **Smart Passes** – design, generate, distribute, scan, live stats
3. **AI Assistant** – help configure events and drafts

**Definition of done for V1**  
An organization can:

- Create a farewell / conference event  
- Import 400 attendees from CSV/XLSX  
- Generate 400 unique cryptographically secure QR passes  
- Email or download PDFs  
- Scan at the gate (online) with duplicate prevention  
- See live attendance counts  

---

## Tech Stack

| Layer | Choice |
|-------|--------|
| Frontend | Next.js 15 (App Router) + TypeScript + Tailwind |
| UI | Custom design system (deep navy + electric violet) + Framer Motion |
| Auth & DB | Supabase (PostgreSQL + Auth + Storage + Realtime + RLS) |
| AI | Vercel AI SDK + multi-provider gateway (planned) |
| Jobs | Redis / durable workers (planned) |
| Hosting | Vercel |
| Payments | Razorpay (India-first) |

Architecture style: **Modular monolith first**, extract workers only where needed.

---

## Quick Start

```bash
# Clone
git clone https://github.com/LogicalArnesh/nexus-platform.git
cd nexus-platform

# Install
npm install

# Environment
cp .env.example .env.local
# Fill SUPABASE_URL, SUPABASE_ANON_KEY, etc.

# Run
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Deploy to Vercel

1. Push this repo to your GitHub account (already done if you forked / this is the source).
2. Go to [vercel.com/new](https://vercel.com/new)
3. Import `LogicalArnesh/nexus-platform` (or your fork)
4. Add environment variables
5. Deploy

Vercel will automatically build and host the Next.js app.

---

## Project Structure

```
nexus-platform/
├── src/
│   ├── app/                 # App Router pages
│   │   ├── page.tsx         # Landing
│   │   ├── auth/            # Login / signup
│   │   ├── dashboard/       # Main app shell
│   │   ├── workspace/[slug]/
│   │   ├── verify/          # Public pass & cert verification
│   │   └── scan/            # Scanner interface
│   ├── components/
│   │   ├── landing/         # Marketing sections
│   │   ├── layout/          # Sidebar, topbar
│   │   ├── ui/              # Design system primitives
│   │   └── ...
│   └── lib/                 # Utils, supabase clients, types
├── supabase/
│   └── migrations/          # SQL schema & RLS policies
├── docs/                    # Architecture, security, roadmap
├── LICENSE                  # MIT
└── README.md
```

---

## Security Highlights

- QR codes encode **opaque high-entropy tokens** (never names or emails)
- Tokens stored as **secure hashes** only
- Row Level Security on every tenant table
- Gate staff receive **minimum necessary** data for their assigned gate
- Atomic transaction + row lock for single-use pass redemption
- AI agents cannot bypass permission checks
- Audit log for sensitive actions

See `docs/architecture.md` and `docs/security.md` for full details.

---

## Database (logical domains)

- **Identity** – profiles, organizations, memberships, roles, permissions
- **Events** – events, attendees, registrations, gates
- **Passes** – templates, passes, credentials (hashed), scans, access rules
- **AI** – agents, versions, conversations, runs, knowledge
- **Automation** – workflows, versions, executions, approvals
- **Credentials / Certs** – digital IDs and certificates
- **Platform** – plans, subscriptions, usage, audit_logs

Full schema and RLS policies live in `supabase/migrations/`.

---

## License

MIT © 2026 LogicalArnesh / NEXUS Platform

You are free to use, modify and commercialize. Attribution is appreciated.

---

## Roadmap Snapshot

- [x] Branding & design system
- [x] Premium landing page
- [ ] Auth + Organizations + RBAC
- [ ] Event creation + bulk import
- [ ] Pass designer + QR generation + secure verify API
- [ ] Scanner + live attendance
- [ ] AI gateway + first agents
- [ ] Billing (Razorpay)
- [ ] Remaining modules (Flow, ID, Cert, Market, Connect)

---

## Contributing

Issues and PRs welcome. For larger features please open a discussion first.

Built with the goal of becoming production-grade software that companies and institutions can actually adopt.
