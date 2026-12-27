# NEXUS Events and Digital Passes

This guide describes the event-registration and QR-pass lifecycle, the database compatibility layer, and the operational checks for event organizers.

## Organizer workflow

1. Open **Dashboard → Events → Create event**.
2. Add the event name and description, choose offline/online/hybrid mode, enter venue or meeting URL, set the start/end date and time, and choose a registration capacity. A capacity of `0` means unlimited.
3. Publish a free event to open its public registration page. Save it as a draft to keep registration closed.
4. Share the public URL at `/e/{eventId}`. The event detail page at `/workspace/{workspaceSlug}/events/{eventId}` shows attendee records and pass references.
5. Use **Pause registration** to close new sign-ups. This changes the event to draft; it does not invalidate passes already issued.
6. Use **Scanner** to check guests in and out. Use **Pass inventory** to search attendee records and view the recorded gate activity.

Paid ticket metadata can be saved, but paid events remain drafts until a payment provider and checkout verification are integrated. NEXUS does not currently collect or verify event payments.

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

After successful registration, the guest sees their registration summary, unique pass reference, a private digital-pass link, and a PDF download link. The pass email includes the PDF attachment when the configured email transport is available.

## Pass contents and security

Each pass includes:
- Event name, venue, and scheduled start/end
- Attendee name and any supplied contact/organization details
- Ticket category and public pass reference
- A QR code containing the private pass credential

The database stores the SHA-256 hash of the pass credential, not the raw credential. The raw value is only used to create the guest's private pass URL and QR code at issuance time. The URL is a bearer credential: anyone with it may open or download that pass. Guests should not post or forward it publicly.

The organizer inventory deliberately shows public pass IDs and attendee details, but not the QR credential or private URL. The PDF endpoint uses private no-store cache headers and rejects revoked passes.

## Database compatibility

The application uses Turso/libSQL. `CREATE TABLE IF NOT EXISTS` does not add columns to an older table, so the event service runs compatibility checks after the base schema is ensured.

The compatibility layer adds missing event fields (including `description`) and attendee registration fields before event queries use them. It also backfills missing creation/update timestamps on older records. Timestamp columns added to an existing SQLite table are added without an expression default, because SQLite does not permit non-constant defaults in `ALTER TABLE ... ADD COLUMN`; new event and attendee inserts write their timestamps explicitly.

Relevant records live in:
- `events` — event details, owner, schedule, capacity, visibility, and ticket-price metadata
- `attendees` — registration contact and profile details
- `passes` — public reference, hashed credential, status, and entry/exit timestamps
- `attendance_logs` — individual scanner actions and operator attribution

Do not manually remove these columns or rename them without updating the compatibility helper and every query that uses them.

## Routes and APIs

| Purpose | Route |
|---|---|
| Organizer event list/create | `GET/POST /api/events` |
| Organizer event detail/status | `GET/PATCH /api/events/{eventId}` |
| Public event detail | `GET /api/public/events/{eventId}` |
| Guest registration | `POST /api/events/{eventId}/register` |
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
- Confirm the email transport is configured if pass delivery by email is required.
- Test a registration with a test attendee record and check that the PDF downloads and its QR opens the matching pass.
- Test one scanner check-in and check-out, then confirm both timestamps appear in Pass inventory.

If event creation reports a missing-column SQLite error, check the Vercel runtime logs for the event schema migration error and confirm the deployed build includes the compatibility change. The actual production database and an authenticated real registration must still be tested after deployment; a successful build alone does not prove a live registration or email delivery.
