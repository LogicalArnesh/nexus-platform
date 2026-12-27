<div align="center">

# ◈ NEXUS PLATFORM

### THE INTELLIGENT WORK & EVENT OPERATING SYSTEM

**Build. Coordinate. Measure. Secure. Deliver.**

A modular platform combining AI workspaces, developer tools, private file transfer and professional event operations — engineered around a single account and control plane.

[![Production](https://img.shields.io/badge/Production-Vercel-000000?logo=vercel)](https://nexusai-three-mauve.vercel.app)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?logo=next.js)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React-19-149eca?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript)](https://www.typescriptlang.org/)
[![Turso](https://img.shields.io/badge/Database-Turso-4ff8d2)](https://turso.tech/)
[![License: MIT](https://img.shields.io/badge/License-MIT-violet.svg)](LICENSE)

[**Open NEXUS**](https://nexusai-three-mauve.vercel.app) · [**Event Operations Guide**](docs/events-and-passes.md) · [**Account & Access Guide**](docs/access-and-accounts.md)

</div>

---

> **Platform principle:** a polished interface is only the beginning. NEXUS combines role-gated server APIs, parameterized database access, auditable operations and responsive browser workflows. Integrations that depend on external credentials are documented with their exact boundaries.

## At a glance

| Experience | Capability |
|---|---|
| **AI Control Room** | Provider health, model routing, request telemetry, token usage, latency and traces |
| **13 mini-app workspaces** | Focused tools for engineering, research, design, collaboration, analytics and personal workflows |
| **NEXUS Dropbox** | Private file transfer with sharing links, QR, access codes, expiry and sender controls |
| **Event Operations** | Event publishing, registration, UPI reconciliation, live QR passes, entry/exit scanning, attendance history and attendee announcements |
| **Platform security** | Server-enforced roles, hashed pass credentials, short-lived signed gate QR, atomic admission state and private per-recipient email delivery |

Public file sharing is available from the main landing page. Recipients do not need a NEXUS account.

[![Next.js 15](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React-19-149eca)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-violet.svg)](LICENSE)

---

## Accounts, roles and member access

NEXUS has one platform-owner identity configured by `ADMIN_EMAIL` (production: `meet.arnesh@gmail.com`, displayed as Arnesh Barik). All other accounts receive the Member role and Free usage allowance. Members can use the AI workspace, personal mini-apps, API-key settings and usage reports, and can browse/register for published programs. Program creation, payment reconciliation, pass inventory and gate operations are owner-only and are enforced on the server. Email notifications and signed-in event registrations use the address saved to the NEXUS account. See [Account Roles and Usage](docs/access-and-accounts.md).

## Product overview

| Area | What it provides |
|---|---|
| **NEXUS Dashboard** | Main workspace, navigation and product overview |
| **AI Control Room** | Provider health, models, requests, latency, token counts and traces |
| **API Key Vault** | Provider credential validation, encrypted-at-rest storage and last-used information |
| **13 mini-app workspaces** | Focused tools for operations, research, design, workflows, documents, analytics and development |
| **NEXUS Dropbox** | Public no-login file transfers with private storage, QR links, access codes and sender controls |
| **Event Operations Suite** | Responsive event setup, free/paid registration, UPI reconciliation, signed live QR passes, camera-based entry/exit, atomic anti-replay admission, attendee notices, admin attendance timeline and individual broadcast email ([operations guide](docs/events-and-passes.md)) |
| **Account roles & quotas** | Account-bound emails, verified identity, platform-owner-only administration, member AI token/request limits and personal mini-app data ([account guide](docs/access-and-accounts.md)) |
| **Existing platform foundation** | Authentication, organizations, usage and workspace persistence |


## Event Operations Suite

NEXUS includes an end-to-end event workflow rather than a standalone QR generator.

### Organizer control plane

- Create and publish free or paid events with venue, online/hybrid mode, schedule, capacity and ticket categories.
- Review registrations, attendee contact details, pass state and payment reconciliation.
- Monitor attendance totals, who is currently inside, entry/exit counts and a timestamped gate-activity timeline.
- Send one event update to all eligible pass holders. The system sends a separate email to every attendee, so recipient addresses are not exposed to each other.
- Find attendees and passes from the inventory; view check-in and check-out timestamps.

### Attendee experience

- Receive a registration confirmation and a designed PDF pass by email when the configured mail provider accepts delivery.
- Open the private digital pass from the PDF or email.
- Show the live QR on a phone at the gate. The QR is signed and refreshes on a short time window.
- Receive an individual email after a recorded entry and after a recorded exit.

### Gate security model

- The database stores a hash of the high-entropy private pass token; it does not store the raw token.
- The pass page creates a signed, short-lived QR payload with an HMAC. A saved QR screenshot expires after its accepted time window.
- Gate actions require an authenticated platform-admin session and a matching event ID.
- Admission and exit are conditional database updates. A pass can be checked in once, checked out once, and is then marked used. Concurrent duplicate scans do not create a second admission.
- Every successful entry/exit creates an attendance log with the operator and email-delivery outcome.
- The static QR printed on the PDF opens the private live-pass page; gate staff scan the changing QR displayed on that page.

**Important security boundary:** a private pass URL is still a bearer credential. Someone who receives the URL can open the live pass page, and a determined person can share that link before it is used. The short-lived QR and one-time admission reduce screenshot replay and duplicate entry, but cannot guarantee that nobody forwards a private link, records a screen or uses another device. For higher-assurance events, staff should match the attendee's identity to the registration record (and use the organizer's chosen ID-check process). No browser-only system can promise zero copying.

### Phone and browser support

The event registration, attendee, pass inventory, digital pass and gate scanner layouts adapt to narrow phone screens. Camera scanning runs in a modern browser on HTTPS after the user grants camera permission. Manual live-code entry remains available if a camera is unavailable. Camera permission, network connectivity, email provider acceptance and real-device testing remain operational requirements.

See [NEXUS Events and Digital Passes](docs/events-and-passes.md) for the full runbook and limitations.

## The 13 mini-app workspaces

Each workspace is reachable from **Dashboard → Apps**. Saved workspace data is user-scoped.

| Workspace | Focus | Included capabilities |
|---|---|---|
| **SENTINEL** | Observability | Service inventory, reliability objectives, incident records and review notes |
| **PIXELFORGE** | Design engineering | Product briefs, component plans, responsive-interface specs and code drafts |
| **ORBIT** | Knowledge intelligence | Research sources, notes and AI synthesis of supplied material |
| **FLOWSTATE** | Workflow design | Node-based step planning, conditions, branches and local dry-runs |
| **VAULT** | Document intelligence | Text/Markdown notes, tags, summaries and full-text search |
| **PULSE** | Analytics | NEXUS request trends, token usage, provider/model mix, latency and failures |
| **FORGE** | Fitness journal | Private activity/rest logs, manual sleep and energy check-ins, calendar, progress trends, JSON backup, opt-in AI reflection and email summary |
| **CODETRACE** | Developer tools | Code and stack-trace analysis, likely root causes and debugging plans |
| **SYNTHLAB** | Data experimentation | Structured synthetic-data and experiment workspace |
| **TEAMSPACE** | Collaboration | Shared team workspace and project coordination records |
| **SHIELD** | Security posture | Defensive configuration checklists, evidence notes, risk register and remediation tracking |
| **CHRONOS** | Timeline intelligence | Milestones, chronological records, categories and saved timelines |
| **LOCALIQ** | Market intelligence | Manually collected market observations, competitor profiles and comparison notes |

**Integration boundaries:** some workspaces create plans, drafts or saved records. Live scheduled probes, outbound notifications, external workflow execution, repository writes, OCR, web retrieval and third-party connectors require their respective workers, permissions or integrations. FORGE supports Strava OAuth activity import and Lyfta personal-key workout import when connected; Samsung Watch data remains manual and email reports are user-triggered.

---


### FORGE — Strava, Lyfta and email

Open **Dashboard → Forge Fitness → Connections**.

- **Strava:** OAuth 2.0 authorization. Register a Strava application and set `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` and `STRAVA_REDIRECT_URI` in the Vercel project. Set the Strava app's Authorization Callback Domain to the production hostname (without protocol or path), and set its callback URL to the value of `STRAVA_REDIRECT_URI`. Forge requests `read` and `activity:read_all`, stores access and refresh tokens encrypted on the server, refreshes expiring access tokens, and supports disconnect/revocation. Activity sync imports one page of up to 100 activities at a time from the last 12 months. Use the next-page action to continue; already imported activities are skipped.
- **Lyfta:** Generate a personal API key in Lyfta's API settings and paste it into the Forge Connections panel. Forge validates it with `GET /api/v1/me`, encrypts it in the NEXUS database, and calls `GET /api/v1/workouts` server-side. One page of up to 100 workouts is imported at a time, including exercise names and set details. Lyfta shows a personal key only once; generating a replacement revokes the previous active key. Forge never sends the key to browser storage or returns the saved secret to the UI.
- **Email:** the **Send 7-day report now** action sends to the signed-in NEXUS account email using the platform's configured Resend or SMTP transport. Reports include manual entries and synced Strava/Lyfta activity. This is on-demand delivery; recurring scheduled reports are not enabled. Configure `RESEND_API_KEY` or `SMTP_USER` plus `SMTP_APP_PASSWORD`.
- **Samsung Watch:** sleep and energy values can be recorded manually. Direct Samsung Health/Bluetooth pairing is not included.

Lyfta currently documents 60 requests/minute and 5,000 requests/day. Forge requests one page at a time rather than attempting a large background import. External provider data is retained as a NEXUS activity record; disconnecting a provider removes its stored credentials but does not erase activities already imported.

## NEXUS Dropbox — private transfers without login

Open **Dropbox** from the public homepage or visit /dropbox. A sender can create a transfer without signing in; the recipient opens the share link on another device and does not need an account either.

### Sender workflow

1. Select or drag in files (up to **20 files** in one transfer).
2. The combined declared size is checked against a **2 GiB (2,147,483,648 byte)** transfer limit.
3. Choose an expiry of **1, 3 or 7 days**.
4. Choose whether an 8-digit access code is required and whether it is single-use.
5. Choose whether recipients may download; optionally set a download-count limit.
6. Upload to private object storage. Large uploads use multipart transfer directly from the browser to Blob storage, not through a serverless request body.
7. Copy the share link, share the access code separately and optionally share the generated QR code.

The sender receives a separate **management key**. It is shown once and is required to revoke the transfer. Keep it private.

### Recipient workflow

- Open the link on any supported device.
- Enter the access code when required.
- The server creates a short-lived, HTTP-only device session.
- File metadata is returned only after the transfer is ready and the recipient is authorized.
- Files are streamed through an application route after session, expiry, revocation and permission checks. Private Blob URLs are not exposed in the recipient page.

### Sender controls

| Control | Behaviour |
|---|---|
| Expiry | 1, 3 or 7 days; API access is denied at the exact expiry time |
| Access code | Optional 8-digit code, stored as a keyed hash rather than plaintext |
| Single-use code | One successful verification consumes the code |
| Downloads | Server rejects explicit download requests when disabled |
| Download count | Optional limit from 1 to 100 |
| Revoke | Management key revokes active sessions and attempts object deletion |
| Activity record | Logs transfer creation, completion, verification failures/success, views, downloads, blocked download attempts, focus/visibility events and revocation |

Transfers created without an access code are still unguessable, but a separate code is recommended when sharing sensitive files.

### View-only mode: what it can and cannot guarantee

When downloads are disabled, the server denies the download endpoint and only allows inline previews for supported images, audio and video. The interface removes ordinary download controls, applies a visible view-only watermark and records best-effort browser visibility/focus events. View-only mode rejects file types that require a native download instead of an inline preview.

**A website cannot guarantee prevention of screenshots, operating-system screen recording, external cameras, browser developer tools or a recipient capturing data already delivered to their device.** Browser controls and watermarks are deterrents, not DRM. Do not use view-only mode as a guarantee against copying or redistribution.

### Storage, expiry and cost

- Files are stored in a **private Vercel Blob store** connected to this project.
- Transfer records, hashed access credentials and audit events are stored in Turso/libSQL.
- Large files are streamed from private object storage after the app authorizes access.
- Blob automatic TTL cleanup is a storage backstop; the application also rejects access after its own expiry timestamp.
- Vercel Blob storage, operations and data transfer are usage-based. The 2 GiB cap is a per-transfer product limit, **not unlimited free storage or bandwidth**. Monitor the Vercel project's usage and billing.

---

## AI Control Room and API observability

The Control Room consolidates NEXUS's own AI request telemetry:

- Provider and model identifiers
- Request time, status and HTTP status where available
- Task/agent metadata and trace identifiers
- Latency and response token counts
- Provider health/credential validation checks
- Request trends and provider/model mix
- Cost, quota and account usage when the issuing provider exposes those values to the configured credential

**Usage data has an explicit source.** Provider-reported token counts are distinguished from NEXUS estimates. Provider-reported billed cost is shown only when the provider supplies it; otherwise the value is unavailable rather than invented. Account-level billing, credit and quota endpoints may need provider-specific management permissions beyond a normal inference key.

NEXUS telemetry records requests sent through NEXUS. It is not an omniscient audit of activity performed directly on a provider's website or by other applications. Prompt bodies and raw API keys must not be written into request logs.

### Provider credentials

The API-key settings page validates provider credentials before saving them where the provider supports a safe validation endpoint. Stored credentials are encrypted at rest. Production requires a stable encryption secret; changing the secret without migrating existing ciphertext can make old saved credentials unreadable.

---

## Technology

| Layer | Technology |
|---|---|
| Web application | Next.js 15 App Router, React 19, TypeScript |
| UI | Tailwind CSS, Lucide icons, responsive client/server components |
| Application database | Turso / libSQL |
| Private file objects | Vercel Blob (private access) |
| Upload delivery | Vercel Blob client uploads and multipart transfer for large files |
| AI integrations | Provider adapters for configured providers/models |
| Charts | Recharts |
| Hosting | Vercel |

## Quick start

### Requirements

- Node.js 20 or later
- npm
- A Turso/libSQL database
- A Vercel project with a private Blob store for Dropbox
- Provider API credentials only for the AI providers you intend to use

### Install

~~~bash
git clone https://github.com/LogicalArnesh/nexus-platform.git
cd nexus-platform
npm install
cp .env.example .env.local
~~~

Fill the required environment variables and run:

~~~bash
npm run dev
~~~

Open http://localhost:3000.

### Environment variables

| Variable | Purpose |
|---|---|
| TURSO_DATABASE_URL | Turso/libSQL database URL |
| TURSO_AUTH_TOKEN | Database authentication token |
| SECRETS_ENCRYPTION_KEY | Stable secret used to encrypt stored provider keys |
| DROPBOX_SERVER_SECRET | Optional dedicated HMAC pepper for transfer upload/manage/session/OTP hashes; falls back to SECRETS_ENCRYPTION_KEY, then TURSO_AUTH_TOKEN |
| BLOB_READ_WRITE_TOKEN | Vercel Blob server credential; provisioned by connecting a Blob store to the project |
| BLOB_STORE_ID | Connected private Blob store identifier, when configured by Vercel |
| ADMIN_EMAIL, ADMIN_PASSWORD | Optional platform-owner bootstrap |
| SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_APP_PASSWORD, EMAIL_FROM | Outbound email settings for existing email features |
| RESEND_API_KEY | Optional Resend email transport |
| SECRETS_ENCRYPTION_KEY | Stable AES-256-GCM key for encrypted provider and OAuth credentials |
| STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET | Strava OAuth application credentials (server only) |
| STRAVA_REDIRECT_URI | Exact Strava OAuth callback URL registered in the Strava app |

Never commit .env.local, database tokens, provider keys, Blob credentials, transfer management keys or access codes.

### Build and validation

~~~bash
npm run typecheck
npm run build
npm run start
~~~

## Important routes

| Route | Purpose |
|---|---|
| / | Public landing page |
| /dropbox | Public sender flow; no account required |
| /dropbox/[id] | Public recipient verification and file view |
| /dashboard | Authenticated NEXUS dashboard |
| /dashboard/apps | Mini-app catalogue |
| /dashboard/apps/[module] | Selected mini-app workspace |
| /dashboard/control-room | AI provider and request observability |
| /settings/api-keys | Provider credential settings |

## Dropbox API surface

| Endpoint | Method | Description |
|---|---|---|
| /api/dropbox/transfers | POST | Create a transfer and reserve file paths |
| /api/dropbox/upload | POST | Authorize client upload tokens and process upload completion |
| /api/dropbox/[id] | GET | Return safe transfer metadata or verified file list |
| /api/dropbox/[id] | POST | Verify recipient access code and set device session cookie |
| /api/dropbox/[id]/files/[fileId] | GET | Stream a file after access and download-policy checks |
| /api/dropbox/[id]/events | GET/POST | Read management activity or record authorized viewer events |
| /api/dropbox/[id]/revoke | POST | Revoke sessions and request private-object deletion |

## Security notes

- Public transfer IDs and upload/manage/session secrets are cryptographically random.
- The database stores keyed hashes for upload credentials, management credentials, access codes and recipient session tokens.
- Upload tokens are issued only after validating the transfer, reserved file ID, exact pathname and declared size.
- The total size is capped before upload and each file receives its own maximum-size constraint.
- Private objects are retrieved only through authenticated application routes.
- Recipient sessions are HTTP-only and short-lived; expiry and revocation are checked server-side.
- Download limits use a conditional database update to avoid concurrent overrun.
- Public create requests are rate-limited by a keyed hash of the originating network address.
- View-only and activity signals are best-effort browser controls, not a guarantee against capture.

## Project structure

~~~text
src/
  app/
    api/                  API routes (auth, AI, events, Dropbox, usage)
    auth/                 Login and signup screens
    chamber/              Existing NEXUS experiences
    dashboard/            Dashboard, mini-apps and AI Control Room
    dropbox/              Public sender and recipient screens
    settings/             API-key and account settings
    workspace/            Organization and team workspaces
  components/              Shared UI and NEXUS components
  lib/
    ai/                   Provider adapters, observability and health
    auth/                 Authentication, encryption and sessions
    db/                   Turso/libSQL client and schema
    dropbox/              Transfer validation, hashes and access policy
    nexus/                Mini-app catalogue and metadata
~~~

## License

MIT. See LICENSE.

## Contributing

1. Create a focused feature branch.
2. Install dependencies with npm install.
3. Run npm run typecheck and npm run build.
4. Document environment variables, external services and capability limitations.
5. Never commit credentials, customer files, private transfer links or access codes.
