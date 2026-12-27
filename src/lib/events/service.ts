import { getDb, ensureSchema } from "@/lib/db";
import {
  sendEmail,
  registrationConfirmationHtml,
  passDeliveryHtml,
} from "@/lib/email";
import { createHash, randomBytes } from "crypto";

function token() {
  return randomBytes(32).toString("base64url");
}
function hash(t: string) {
  return createHash("sha256").update(t).digest("hex");
}
function pubId() {
  return `nx_${randomBytes(8).toString("hex")}`;
}
function id(p = "evt") {
  return `${p}_${randomBytes(10).toString("hex")}`;
}

let eventSchemaPromise: Promise<void> | null = null;

async function ensureEventColumns() {
  const db = getDb();
  const result = await db.execute("PRAGMA table_info(events)");
  const existing = new Set(result.rows.map((row) => String(row.name)));
  const additions: Array<[string, string]> = [
    // Existing Turso databases are not changed by CREATE TABLE IF NOT EXISTS.
    // Keep this compatibility migration exhaustive for columns used by event APIs.
    ["org_id", "ALTER TABLE events ADD COLUMN org_id TEXT"],
    ["description", "ALTER TABLE events ADD COLUMN description TEXT"],
    ["venue", "ALTER TABLE events ADD COLUMN venue TEXT"],
    ["mode", "ALTER TABLE events ADD COLUMN mode TEXT NOT NULL DEFAULT 'offline'"],
    ["meeting_url", "ALTER TABLE events ADD COLUMN meeting_url TEXT"],
    ["starts_at", "ALTER TABLE events ADD COLUMN starts_at TEXT"],
    ["ends_at", "ALTER TABLE events ADD COLUMN ends_at TEXT"],
    ["capacity", "ALTER TABLE events ADD COLUMN capacity INTEGER DEFAULT 0"],
    ["is_paid", "ALTER TABLE events ADD COLUMN is_paid INTEGER NOT NULL DEFAULT 0"],
    ["price_cents", "ALTER TABLE events ADD COLUMN price_cents INTEGER NOT NULL DEFAULT 0"],
    ["currency", "ALTER TABLE events ADD COLUMN currency TEXT NOT NULL DEFAULT 'INR'"],
    ["status", "ALTER TABLE events ADD COLUMN status TEXT NOT NULL DEFAULT 'draft'"],
    ["cover_url", "ALTER TABLE events ADD COLUMN cover_url TEXT"],
    ["created_by", "ALTER TABLE events ADD COLUMN created_by TEXT"],
    // SQLite does not allow non-constant defaults in ALTER TABLE ADD COLUMN.
    ["created_at", "ALTER TABLE events ADD COLUMN created_at TEXT"],
    ["updated_at", "ALTER TABLE events ADD COLUMN updated_at TEXT"],
  ];
  for (const [column, sql] of additions) {
    if (!existing.has(column)) {
      await db.execute(sql);
      existing.add(column);
    }
  }
  await db.execute("UPDATE events SET created_at = COALESCE(created_at, datetime('now')), updated_at = COALESCE(updated_at, created_at, datetime('now'))");
}

async function ensureAttendeeColumns() {
  const db = getDb();
  const result = await db.execute("PRAGMA table_info(attendees)");
  const existing = new Set(result.rows.map((row) => String(row.name)));
  const additions: Array<[string, string]> = [
    ["organization", "ALTER TABLE attendees ADD COLUMN organization TEXT"],
    ["designation", "ALTER TABLE attendees ADD COLUMN designation TEXT"],
    ["city", "ALTER TABLE attendees ADD COLUMN city TEXT"],
    ["notes", "ALTER TABLE attendees ADD COLUMN notes TEXT"],
    ["phone", "ALTER TABLE attendees ADD COLUMN phone TEXT"],
    ["category", "ALTER TABLE attendees ADD COLUMN category TEXT DEFAULT 'General'"],
    ["status", "ALTER TABLE attendees ADD COLUMN status TEXT NOT NULL DEFAULT 'registered'"],
    ["created_at", "ALTER TABLE attendees ADD COLUMN created_at TEXT"],
  ];
  for (const [column, sql] of additions) {
    if (!existing.has(column)) {
      await db.execute(sql);
      existing.add(column);
    }
  }
  await db.execute("UPDATE attendees SET created_at = COALESCE(created_at, datetime('now'))");
}

function appBaseUrl() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "nexusai-three-mauve.vercel.app";
  const base = host.startsWith("http") ? host : `https://${host}`;
  return base.replace(/\/+$/, "");
}

async function ready() {
  await ensureSchema();
  if (!eventSchemaPromise) {
    eventSchemaPromise = ensureEventColumns().then(() => ensureAttendeeColumns()).catch((error) => {
      eventSchemaPromise = null;
      throw error;
    });
  }
  await eventSchemaPromise;
  return getDb();
}

export type EventRow = {
  id: string;
  name: string;
  description: string | null;
  venue: string | null;
  starts_at: string | null;
  ends_at: string | null;
  capacity: number;
  status: string;
  created_at: string;
  created_by?: string | null;
  is_paid?: number;
  price_cents?: number;
  currency?: string;
  mode?: string;
  meeting_url?: string | null;
  cover_url?: string | null;
};

export type AttendeeRow = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  organization: string | null;
  designation: string | null;
  city: string | null;
  notes: string | null;
  category: string;
  status: string;
  created_at: string;
  pass_public_id: string | null;
  pass_status: string | null;
};

export async function listEvents(status?: string, createdBy?: string) {
  const db = await ready();
  if (status && createdBy) {
    const r = await db.execute({
      sql: "SELECT * FROM events WHERE status = ? AND (created_by = ? OR created_by IS NULL) ORDER BY created_at DESC",
      args: [status, createdBy],
    });
    return r.rows as unknown as EventRow[];
  }
  if (status) {
    const r = await db.execute({
      sql: "SELECT * FROM events WHERE status = ? ORDER BY created_at DESC",
      args: [status],
    });
    return r.rows as unknown as EventRow[];
  }
  if (createdBy) {
    const r = await db.execute({
      sql: "SELECT * FROM events WHERE created_by = ? OR created_by IS NULL ORDER BY created_at DESC",
      args: [createdBy],
    });
    return r.rows as unknown as EventRow[];
  }
  const r = await db.execute({
    sql: "SELECT * FROM events ORDER BY created_at DESC",
    args: [],
  });
  return r.rows as unknown as EventRow[];
}

export async function getEvent(eventId: string) {
  const db = await ready();
  const r = await db.execute({ sql: "SELECT * FROM events WHERE id = ?", args: [eventId] });
  return (r.rows[0] as unknown as EventRow) || null;
}

export async function createEvent(input: {
  name: string;
  description?: string;
  venue?: string;
  startsAt?: string;
  endsAt?: string;
  capacity?: number;
  status?: "draft" | "published";
  createdBy?: string;
  mode?: "offline" | "online" | "hybrid";
  meetingUrl?: string;
  coverUrl?: string;
  isPaid?: boolean;
  priceCents?: number;
  currency?: string;
}) {
  const db = await ready();
  const eventId = id("evt");
  const description = input.description?.trim() || null;
  const isPaid = input.isPaid ? 1 : 0;
  const priceCents = input.isPaid ? Math.max(0, Math.round(input.priceCents || 0)) : 0;
  const currency = (input.currency || "INR").toUpperCase();
  await db.execute({
    sql: `INSERT INTO events
          (id, name, description, venue, starts_at, ends_at, capacity, is_paid, price_cents, currency,
           status, created_by, mode, meeting_url, cover_url, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
    args: [
      eventId,
      input.name.trim(),
      description,
      input.venue || null,
      input.startsAt || null,
      input.endsAt || null,
      input.capacity ?? 0,
      isPaid,
      priceCents,
      currency,
      input.status || "draft",
      input.createdBy || null,
      input.mode || "offline",
      input.meetingUrl || null,
      input.coverUrl || null,
    ],
  });
  return getEvent(eventId);
}

export async function updateEventStatus(eventId: string, status: string) {
  const db = await ready();
  await db.execute({
    sql: "UPDATE events SET status = ?, updated_at = datetime('now') WHERE id = ?",
    args: [status, eventId],
  });
  return getEvent(eventId);
}

export async function countAttendees(eventId: string) {
  const db = await ready();
  const r = await db.execute({
    sql: "SELECT COUNT(*) as c FROM attendees WHERE event_id = ?",
    args: [eventId],
  });
  return Number(r.rows[0]?.c ?? 0);
}

export async function countPasses(eventId: string) {
  const db = await ready();
  const r = await db.execute({
    sql: "SELECT COUNT(*) as c FROM passes WHERE event_id = ?",
    args: [eventId],
  });
  return Number(r.rows[0]?.c ?? 0);
}

export async function listAttendees(eventId: string): Promise<AttendeeRow[]> {
  const db = await ready();
  const r = await db.execute({
    sql: `SELECT a.*, p.public_id AS pass_public_id, p.status AS pass_status
          FROM attendees a
          LEFT JOIN passes p ON p.attendee_id = a.id
          WHERE a.event_id = ?
          ORDER BY a.created_at DESC`,
    args: [eventId],
  });
  return r.rows as unknown as AttendeeRow[];
}

export async function registerForEvent(input: {
  eventId: string;
  fullName: string;
  email: string;
  phone?: string;
  organization?: string;
  designation?: string;
  city?: string;
  notes?: string;
  category?: string;
}) {
  const db = await ready();
  const event = await getEvent(input.eventId);
  if (!event) return { ok: false as const, error: "Event not found" };
  if (event.status !== "published") return { ok: false as const, error: "Registration is closed for this event" };
  if (event.is_paid) {
    return { ok: false as const, error: "Paid registration is not enabled until the event organizer connects a payment provider." };
  }
  const cap = event.capacity || 0;
  if (cap > 0) {
    const n = await countAttendees(input.eventId);
    if (n >= cap) return { ok: false as const, error: "Event is full" };
  }
  const email = input.email.trim().toLowerCase();
  const existing = await db.execute({
    sql: "SELECT id FROM attendees WHERE event_id = ? AND email = ?",
    args: [input.eventId, email],
  });
  if (existing.rows.length > 0) return { ok: false as const, error: "Already registered with this email" };

  const attendeeId = id("att");
  const passToken = token();
  const passId = id("pass");
  const publicId = pubId();
  const normalizedName = input.fullName.trim();
  const category = input.category?.trim() || "General";

  // Store the registration and its pass together so a failed pass insert cannot
  // leave an attendee registered without a usable ticket.
  await db.batch([
    {
      sql: `INSERT INTO attendees
            (id, event_id, full_name, email, phone, organization, designation, city, notes, category, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'registered', datetime('now'))`,
      args: [
        attendeeId,
        input.eventId,
        normalizedName,
        email,
        input.phone?.trim() || null,
        input.organization?.trim() || null,
        input.designation?.trim() || null,
        input.city?.trim() || null,
        input.notes?.trim() || null,
        category,
      ],
    },
    {
      sql: `INSERT INTO passes (id, event_id, attendee_id, public_id, token_hash, category, status)
            VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      args: [passId, input.eventId, attendeeId, publicId, hash(passToken), category],
    },
  ], "write");

  const passUrl = `${appBaseUrl()}/v/${passToken}`;
  const passDownloadUrl = `${appBaseUrl()}/api/passes/${passToken}/download`;

  try {
    await sendEmail({
      to: email,
      subject: `Confirmed · ${event.name}`,
      html: registrationConfirmationHtml({
        attendeeName: normalizedName,
        eventName: event.name,
        eventDate: event.starts_at || undefined,
        venue: event.venue || undefined,
      }),
    });
  } catch (error) {
    console.error("[event confirmation email]", error);
  }

  // A failure in the confirmation message must not prevent delivery of the
  // actual pass and PDF attachment.
  try {
    await sendEmail({
      to: email,
      subject: `Your pass · ${event.name}`,
      html: passDeliveryHtml({
        attendeeName: normalizedName,
        eventName: event.name,
        verifyUrl: passUrl,
      }),
      attachments: [{
        filename: `NEXUS-PASS-${publicId}.pdf`,
        content: Buffer.from(await (await import("./pass-pdf")).generatePassPdf({
          token: passToken,
          publicId,
          attendeeName: normalizedName,
          attendeeEmail: email,
          attendeePhone: input.phone || undefined,
          organization: input.organization || undefined,
          designation: input.designation || undefined,
          city: input.city || undefined,
          eventName: event.name,
          venue: event.venue || undefined,
          startsAt: event.starts_at || undefined,
          endsAt: event.ends_at || undefined,
          category,
        })),
        contentType: "application/pdf",
      }],
    });
  } catch (error) {
    console.error("[event pass email]", error);
  }

  return {
    ok: true as const,
    attendeeId,
    passId,
    publicId,
    passUrl,
    passDownloadUrl,
    attendee: {
      fullName: normalizedName,
      email,
      phone: input.phone || null,
      organization: input.organization || null,
      designation: input.designation || null,
      city: input.city || null,
      category,
    },
  };
}

export { verifyPassToken } from "./verify-pass";

export async function getPassByToken(rawToken: string) {
  const db = await ready();
  const r = await db.execute({
    sql: `SELECT p.public_id, p.category, p.status, p.scanned_at, p.entry_at, p.exit_at, p.created_at AS pass_created_at,
                 a.full_name, a.email, a.phone, a.organization, a.designation, a.city,
                 e.id AS event_id, e.name AS event_name, e.description AS event_description,
                 e.venue, e.mode, e.meeting_url, e.starts_at, e.ends_at
          FROM passes p
          JOIN attendees a ON a.id = p.attendee_id
          JOIN events e ON e.id = p.event_id
          WHERE p.token_hash = ?`,
    args: [hash(rawToken)],
  });
  return (r.rows[0] as unknown as Record<string, unknown>) || null;
}

export async function issuePassesForEvent(eventId: string) {
  const db = await ready();
  const attendees = await listAttendees(eventId);
  const event = await getEvent(eventId);
  if (!event) return { ok: false as const, error: "Event not found" };
  let created = 0;
  const base = appBaseUrl();
  for (const att of attendees) {
    const existing = await db.execute({
      sql: "SELECT id FROM passes WHERE attendee_id = ?",
      args: [att.id],
    });
    if (existing.rows.length > 0) continue;
    const passToken = token();
    const publicId = pubId();
    await db.execute({
      sql: `INSERT INTO passes (id, event_id, attendee_id, public_id, token_hash, category, status) VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      args: [id("pass"), eventId, att.id, publicId, hash(passToken), att.category || "General"],
    });
    created++;
    if (att.email) {
      try {
        await sendEmail({
          to: att.email,
          subject: `Your pass · ${event.name}`,
          html: passDeliveryHtml({
            attendeeName: att.full_name,
            eventName: event.name,
            verifyUrl: `${base}/v/${passToken}`,
          }),
          attachments: [{
            filename: `NEXUS-PASS-${publicId}.pdf`,
            content: Buffer.from(await (await import("./pass-pdf")).generatePassPdf({
              token: passToken,
              publicId: publicId,
              attendeeName: att.full_name,
              attendeeEmail: att.email,
              attendeePhone: att.phone || undefined,
              organization: att.organization || undefined,
              designation: att.designation || undefined,
              city: att.city || undefined,
              eventName: event.name,
              venue: event.venue || undefined,
              startsAt: event.starts_at || undefined,
              endsAt: event.ends_at || undefined,
              category: att.category || "General",
            })),
            contentType: "application/pdf",
          }],
        });
      } catch {
        /* continue */
      }
    }
  }
  return { ok: true as const, created };
}
