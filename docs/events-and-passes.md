# NEXUS Events and Digital Passes

Only the NEXUS platform owner can create or publish programs, review payments, issue passes, and use the gate scanner. All other signed-in accounts can browse published programs and register. A signed-in member's verified account name/email are used for the registration record and its email confirmations. Guest registrations without a NEXUS account remain supported.

This guide describes the event-registration and QR-pass lifecycle, the database compatibility layer, and the operational checks for event organizers.

## Organizer workflow

1. Open **Dashboard → Events → Create event**.
2. Add the event name and description, choose offline/online/hybrid mode, enter venue or meeting URL, set the start/end date and time, and choose a registration capacity. A capacity of `0` means unlimited.
3. Publish a free event to open its public registration page. Save it as a draft to keep registration closed.
4. Share the public URL at `/e/{eventId}`. The event detail page at `/workspace/{workspaceSlug}/events/{eventId}` shows attendee records and pass references.
5. Use **Pause registration** to close new sign-ups. This changes the event to draft; it does not invalidate passes already issued.
6. Open **Gate scanner** from the dashboard's top bar or the event page. The camera scanner is designed for phone browsers; use the manual live-code fallback when camera permission is unavailable.
7. Use **Pass inventory** to search attendee records, confirm who is currently inside and review entry/exit timestamps.
8. Use **Attendee communications** on the event detail page to email an update to all eligible pass holders.

### Paid tickets with direct UPI

When creating an event, the organizer chooses **Free** or **Paid**. For a paid event, set the INR ticket amount, organizer UPI ID (VPA, for example `name@oksbi`) and the payee display name. The event can be published once these settings are valid.

Each paid registration creates a pending attendee/payment record and a unique payment reference. NEXUS builds a UPI intent URI and QR with the organizer's VPA, exact amount, INR currency and that reference. Scanning the QR or opening the UPI link launches the attendee's installed UPI app. The QR itself does **not** prove that money reached the organizer.

After paying, the attendee submits the UPI UTR / transaction reference. The organizer compares that UTR, amount and credit against their own bank or UPI transaction history, then chooses **Verify & issue pass** or **Reject / follow up** in the event attendee register. Approval marks the payment paid, activates the attendee, creates the unique pass, and attempts a payment-confirmation email with the downloadable PDF attached. Rejection sends a follow-up email and allows the attendee to resubmit a corrected UTR.

The public registration page checks payment status periodically while open. The attendee should also receive an email for payment instructions and, after approval, the verified pass. Delivery requires a configured Resend or SMTP transport.

**Verification model:** direct-to-VPA UPI payments are reconciled manually. A browser cannot reliably inspect a payer's bank result or query the organizer's bank balance, and an app redirect, QR scan, screenshot or user-entered UTR alone is not proof. NEXUS never auto-activates a pass just because a payment app opened or a UTR was entered. Fully automated confirmation requires the organizer to collect through a payment gateway/bank integration that provides signed server-to-server payment notifications; it is not provided by a generic personal UPI ID QR.

## Registration data

Required fields:
- Full name
- Email address

Optional fields:
- Phone
- Organization or institution
- Role or designation
- City
- Additional event-related notes

The attendee record is stored against the event. A pass is created in the same database write batch, so a failed pass insert does not leave a completed attendee-only registration.

For **free events**, the guest sees their registration summary, unique pass reference, private digital-pass link and PDF download link immediately. For **paid events**, the guest first sees the fixed-amount UPI QR, payee/VPA, unique payment reference and UTR submission form; no active pass is issued until the organizer verifies the bank-side credit. After approval, the guest receives the private pass link and PDF attachment by email when the configured email transport is available.

## Pass contents and security

Each pass includes:
- Event name, venue, and scheduled start/end
- Attendee name and any supplied contact/organization details
- Ticket category and public pass reference
- A PDF QR that opens the attendee's private digital pass page
- A changing live QR shown on the digital pass page

The database stores a SHA-256 hash of the high-entropy private pass token, not the raw token. The private URL is a bearer credential: anyone who receives it can open the digital pass page, so guests should not post or forward it publicly.

The pass page requests a signed QR payload from the server and refreshes it every 20 seconds. The payload is HMAC-signed and accepted only during a short time window. A screenshot of the changing QR expires shortly after that window. The printed PDF QR is only a link to the digital pass page; it is not accepted as a gate credential itself.

Gate scanning is restricted by server-side session authorization to the platform owner. The scanner verifies the signed payload and event ID before it changes attendance state. Entry is recorded only when the pass is still active and has no previous entry. Exit is recorded only after entry; the pass then changes to used. The same pass cannot create another check-in after it has been checked out. The update and attendance-log insert run together as a database write batch so simultaneous scans cannot double-admit a pass.

Every accepted entry and exit attempts a separate email to the attendee's registered address. The attendance log records whether the email send was accepted by the configured mail transport. A successful scan is not rolled back when email delivery fails; the organizer can see the outcome in Gate activity. The event detail page also shows recent entry/exit records and operator attribution.

The event-wide announcement composer sends separate emails to eligible pass holders rather than one message with every attendee in the recipient list. This protects attendee email addresses from other recipients. A five-minute event-level cooldown helps prevent accidental repeat broadcasts.

**No static QR system can guarantee zero copying.** The rotating QR limits the useful life of a captured screenshot, and the one-entry/one-exit state blocks replay after a completed admission. However, the private pass URL itself is a bearer credential and could be forwarded before it is used. For high-assurance events, staff should confirm the attendee's identity against the registration record. Browser screenshots, external cameras and screen recording cannot be completely prevented.

## Database compatibility

The application uses Turso/libSQL. `CREATE TABLE IF NOT EXISTS` does not add columns to an older table, so the event service runs compatibility checks after the base schema is ensured.

The compatibility layer adds missing event fields (including `description`), attendee registration fields, payment settings, and pass columns (including `category`, status and scan timestamps) before event queries use them. It also backfills missing creation/update timestamps on older records. New pass inserts explicitly write `created_at` because SQLite cannot add a non-constant expression default to an existing table with `ALTER TABLE ADD COLUMN`. Timestamp columns added to an existing SQLite table are added without an expression default, because SQLite does not permit non-constant defaults in `ALTER TABLE ... ADD COLUMN`; new event and attendee inserts write their timestamps explicitly.

Relevant records live in:
- `events` — event details, owner, schedule, capacity, visibility, and ticket-price metadata
- `attendees` — registration contact and profile details
- `passes` — public reference, hashed credential, status, and entry/exit timestamps
- `event_payments` — unique UPI payment reference, amount, UTR, submitted/paid/rejected status, reviewer and verification timestamps
- `attendance_logs` — individual scanner actions and operator attribution

Do not manually remove these columns or rename them without updating the compatibility helper and every query that uses them.

## Routes and APIs

| Purpose | Route |
|---|---|
| Organizer event list/create | `GET/POST /api/events` |
| Organizer event detail/status | `GET/PATCH /api/events/{eventId}` |
| Public event detail | `GET /api/public/events/{eventId}` |
| Guest registration | `POST /api/events/{eventId}/register` |
| Attendee UTR submission | `POST /api/events/{eventId}/payment/submit` |
| Public payment status | `GET /api/events/{eventId}/payment/status?reference={reference}` |
| Organizer payment review | `POST /api/events/{eventId}/payments/{paymentId}/review` |
| Issue passes for attendees without a pass | `POST /api/events/{eventId}/passes` |
| Organizer pass inventory | `GET /api/passes` |
| Private pass display | `/v/{passToken}` |
| Download PDF pass | `GET /api/passes/{passToken}/download` |

The existing scanner verifies a pass token against its hash and checks the expected event ID. Entry and exit actions update the pass's `entry_at`, `exit_at`, and `scanned_at` values and create an attendance-log record.

## Operational checks

Before opening an event:
- Confirm title, schedule, venue/meeting details and registration capacity.
- Confirm the event status is **Published**.
- Open the public registration page once and verify the details displayed.
- For paid events, confirm the INR amount, recipient UPI ID and payee display name. Run a low-value test payment and reconcile it against the recipient bank/UPI history.
- Confirm the email transport is configured if payment instructions and pass delivery by email are required.
- Test a registration with a test attendee record and check that the PDF downloads and its QR opens the matching pass.
- Test one scanner check-in and check-out, then confirm both timestamps appear in Pass inventory.

If event creation reports a missing-column SQLite error, check the Vercel runtime logs for the event schema migration error and confirm the deployed build includes the compatibility change. The actual production database and an authenticated real registration must still be tested after deployment; a successful build alone does not prove a live registration or email delivery.


## Live gate operations and email notices

### Check-in / check-out

1. The organizer opens **Gate scanner** from the dashboard top bar or event page.
2. On a phone, the browser must be on HTTPS and the scanner needs camera permission.
3. Choose **Check in** or **Check out** before presenting the attendee's live QR.
4. The attendee opens the private digital pass page. The printed PDF QR opens this page; the camera scans the refreshing QR shown on the screen.
5. A successful entry records the gate operator and timestamp, then emails the attendee. A successful exit records the exit and marks the pass used, then emails the attendee.
6. A pass can be admitted once and checked out once. Duplicate or concurrent scans are rejected. The QR signature is bound to the next valid action, so a check-in QR cannot be reused as a check-out QR. A used pass cannot be reactivated by scanning it again.

The digital pass refreshes its signed QR every 20 seconds. The server accepts a short validity window (up to 45 seconds to tolerate timing jitter). If the QR has expired, wait for the page to refresh and scan again. The manual field accepts the live signed payload, not an old static QR or raw pass token.

### Attendance visibility

The event detail page displays counts for registrations, passes, people currently inside, total check-ins and total check-outs. The Gate activity feed shows the latest 30 records with attendee, pass reference, operator, timestamp and the attendee-email delivery result. Use Export CSV to download attendee, pass, payment, entry/exit and gate-operator details. Pass inventory also shows each pass's entry/exit timestamps and whether it remains active, has been used or has been revoked.

### Event-wide updates

Use **Attendee communications** on an event detail page. Provide a subject and message, then choose **Email all pass holders**. Each eligible pass holder is emailed individually. The service applies a five-minute cooldown per event to reduce accidental repeat sends. The API validates message lengths and is admin-only. Delivery counts reflect acceptance or failure from the configured email transport, not proof that every recipient opened or read the email.

### Signing secret

Configure a stable server-only PASS_QR_SECRET of at least 24 characters for live QR signing. If it is not set, NEXUS falls back to SECRETS_ENCRYPTION_KEY, then TURSO_AUTH_TOKEN. Do not rotate or remove the active signing secret while passes are in use; old signed QR payloads will fail validation. For production, prefer a dedicated secret stored only in Vercel environment variables.

### Browser and infrastructure requirements

- Use HTTPS for camera access on production phones.
- Attendees and gate staff need a working internet connection for the live QR refresh and server-side verification.
- Configure Resend or SMTP for attendance notices and event announcements.
- A PDF's static QR opens the private pass page; it is not itself a check-in token.
- A successful build does not prove that the production database migration, camera access, email delivery or a complete live event has been tested. Run a real end-to-end test with a test event, an attendee mailbox and one test phone before opening gates.
