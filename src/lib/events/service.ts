import { getDb, ensureSchema } from "@/lib/db";
import {
  sendEmail,
  registrationConfirmationHtml,
  passDeliveryHtml,
  paidRegistrationPendingHtml,
  paidRegistrationVerifiedHtml,
  paidRegistrationRejectedHtml,
  eventAnnouncementHtml,
} from "@/lib/email";
import { createHash, randomBytes } from "crypto";
import QRCode from "qrcode";
import { encryptSecret, decryptSecret } from "@/lib/auth/secrets";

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

async function addColumnIfMissing(db: ReturnType<typeof getDb>, table: string, column: string, sql: string) {
  const current = await db.execute(`PRAGMA table_info(${table})`);
  if (current.rows.some((row) => String(row.name) === column)) return;
  try {
    await db.execute(sql);
  } catch (error) {
    // Multiple serverless instances may race the same additive migration.
    const refreshed = await db.execute(`PRAGMA table_info(${table})`);
    if (!refreshed.rows.some((row) => String(row.name) === column)) throw error;
  }
}

async function ensureEventColumns() {
  const db = getDb();
  const result = await db.execute("PRAGMA table_info(events)");
  const existing = new Set(result.rows.map((row) => String(row.name)));
  const additions: Array<[string, string]> = [
    // Existing Turso databases are not changed by CREATE TABLE IF NOT EXISTS.
    // Keep this compatibility migration exhaustive for columns used by event APIs.
    ["org_id", "ALTER TABLE events ADD COLUMN org_id TEXT"],
    ["payment_vpa", "ALTER TABLE events ADD COLUMN payment_vpa TEXT"],
    ["payment_payee_name", "ALTER TABLE events ADD COLUMN payment_payee_name TEXT"],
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
      await addColumnIfMissing(db, "events", column, sql);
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
      await addColumnIfMissing(db, "attendees", column, sql);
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
    eventSchemaPromise = ensureEventColumns().then(() => ensureAttendeeColumns()).then(() => ensurePaymentSchema()).catch((error) => {
      eventSchemaPromise = null;
      throw error;
    });
  }
  await eventSchemaPromise;
  return getDb();
}

async function ensurePaymentSchema() {
  const db = getDb();
  await db.execute(`CREATE TABLE IF NOT EXISTS event_payments (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    attendee_id TEXT NOT NULL,
    payment_reference TEXT NOT NULL UNIQUE,
    amount_paise INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    status TEXT NOT NULL DEFAULT 'pending',
    utr TEXT,
    payer_vpa TEXT,
    rejection_reason TEXT,
    verified_by TEXT,
    verified_at TEXT,
    submitted_at TEXT,
    pass_token_enc TEXT,
    pass_email_sent INTEGER NOT NULL DEFAULT 0,
    payment_email_sent INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  const info = await db.execute("PRAGMA table_info(event_payments)");
  const columns = new Set(info.rows.map((row) => String(row.name)));
  if (!columns.has("pass_token_enc")) await addColumnIfMissing(db, "event_payments", "pass_token_enc", "ALTER TABLE event_payments ADD COLUMN pass_token_enc TEXT");
  if (!columns.has("pass_email_sent")) await addColumnIfMissing(db, "event_payments", "pass_email_sent", "ALTER TABLE event_payments ADD COLUMN pass_email_sent INTEGER NOT NULL DEFAULT 0");
  if (!columns.has("payment_email_sent")) await addColumnIfMissing(db, "event_payments", "payment_email_sent", "ALTER TABLE event_payments ADD COLUMN payment_email_sent INTEGER NOT NULL DEFAULT 0");
  await db.execute("CREATE INDEX IF NOT EXISTS idx_event_payments_event ON event_payments(event_id, status)");
  await db.execute("CREATE INDEX IF NOT EXISTS idx_event_payments_attendee ON event_payments(attendee_id)");
  await db.execute(`CREATE TABLE IF NOT EXISTS event_announcements (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    actor_id TEXT NOT NULL,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    recipient_count INTEGER NOT NULL DEFAULT 0,
    sent_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'sending',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  await db.execute("CREATE INDEX IF NOT EXISTS idx_event_announcements_event ON event_announcements(event_id, created_at)");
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
  payment_vpa?: string | null;
  payment_payee_name?: string | null;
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
  payment_id?: string | null;
  payment_rejection_reason?: string | null;
  payment_status?: string | null;
  payment_reference?: string | null;
  payment_amount_paise?: number | null;
  payment_utr?: string | null;
  entry_at?: string | null;
  exit_at?: string | null;
  scanned_at?: string | null;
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
  upiVpa?: string;
  upiPayeeName?: string;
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
           status, created_by, mode, meeting_url, cover_url, payment_vpa, payment_payee_name, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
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
      input.upiVpa?.trim().toLowerCase() || null,
      input.upiPayeeName?.trim() || null,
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
    sql: `SELECT a.*, p.public_id AS pass_public_id, p.status AS pass_status,
                   p.entry_at, p.exit_at, p.scanned_at,
                   ep.id AS payment_id, ep.status AS payment_status, ep.payment_reference,
                   ep.amount_paise AS payment_amount_paise, ep.utr AS payment_utr,
                   ep.rejection_reason AS payment_rejection_reason
          FROM attendees a
          LEFT JOIN passes p ON p.attendee_id = a.id
          LEFT JOIN event_payments ep ON ep.attendee_id = a.id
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
      sql: `INSERT INTO passes (id, event_id, attendee_id, public_id, token_hash, category, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 'active', datetime('now'))`,
      args: [passId, input.eventId, attendeeId, publicId, hash(passToken), category],
    },
  ], "write");

  const passUrl = `${appBaseUrl()}/v/${passToken}`;
  const passDownloadUrl = `${appBaseUrl()}/api/passes/${passToken}/download`;
  let confirmationEmailSent = false;
  let passEmailSent = false;

  try {
    const mail = await sendEmail({
      to: email,
      subject: `Confirmed · ${event.name}`,
      html: registrationConfirmationHtml({
        attendeeName: normalizedName,
        eventName: event.name,
        eventDate: event.starts_at || undefined,
        venue: event.venue || undefined,
      }),
    });
    confirmationEmailSent = mail.ok;
    if (!mail.ok) console.error("[event confirmation email]", mail.error);
  } catch (error) {
    console.error("[event confirmation email]", error);
  }

  // A failure in the confirmation message must not prevent delivery of the
  // actual pass and PDF attachment.
  try {
    const mail = await sendEmail({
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
    passEmailSent = mail.ok;
    if (!mail.ok) console.error("[event pass email]", mail.error);
  } catch (error) {
    console.error("[event pass email]", error);
  }

  return {
    ok: true as const,
    confirmationEmailSent,
    passEmailSent,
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


type PaidRegistrationInput = {
  eventId: string;
  fullName: string;
  email: string;
  phone?: string;
  organization?: string;
  designation?: string;
  city?: string;
  notes?: string;
  category?: string;
};

function makePaymentReference() {
  // 128 bits of randomness; also used as the UPI transaction reference.
  return `NX${randomBytes(16).toString("hex").toUpperCase()}`;
}

function makeUpiUri(input: { vpa: string; payeeName: string; amount: number; eventName: string; reference: string }) {
  const params = new URLSearchParams({
    pa: input.vpa,
    pn: input.payeeName,
    am: (input.amount / 100).toFixed(2),
    cu: "INR",
    tn: `${input.eventName.slice(0, 48)} ${input.reference}`.slice(0, 80),
    tr: input.reference,
  });
  return `upi://pay?${params.toString()}`;
}

/** Creates a pending registration and a reference-bound, fixed-amount UPI QR. */
export async function createPaidRegistration(input: PaidRegistrationInput) {
  const db = await ready();
  const event = await getEvent(input.eventId);
  if (!event) return { ok: false as const, error: "Event not found" };
  if (event.status !== "published") return { ok: false as const, error: "Registration is closed for this event" };
  if (!event.is_paid) return { ok: false as const, error: "This is a free event. Use the standard registration flow." };

  const amount = Number(event.price_cents || 0);
  const vpa = String(event.payment_vpa || "").trim().toLowerCase();
  if (!Number.isSafeInteger(amount) || amount <= 0 || !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(vpa)) {
    return { ok: false as const, error: "The organizer has not completed valid UPI payment settings for this event." };
  }
  if (String(event.currency || "INR").toUpperCase() !== "INR") {
    return { ok: false as const, error: "Direct UPI collection is available for INR events only." };
  }
  const capacity = Number(event.capacity || 0);
  if (capacity > 0 && await countAttendees(input.eventId) >= capacity) {
    return { ok: false as const, error: "Event is full" };
  }

  const email = input.email.trim().toLowerCase();
  const existing = await db.execute({
    sql: "SELECT id FROM attendees WHERE event_id = ? AND email = ?",
    args: [input.eventId, email],
  });
  if (existing.rows.length) return { ok: false as const, error: "This email already has a registration for the event. Contact the organizer if you need payment assistance." };

  const attendeeId = id("att");
  const paymentId = id("pay");
  const reference = makePaymentReference();
  const normalizedName = input.fullName.trim();
  const category = input.category?.trim() || "General";
  const payeeName = String(event.payment_payee_name || event.name).trim();
  const upiUri = makeUpiUri({ vpa, payeeName, amount, eventName: event.name, reference });
  const qrDataUrl = await QRCode.toDataURL(upiUri, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 320,
    color: { dark: "#07111F", light: "#FFFFFF" },
  });

  await db.batch([
    {
      sql: `INSERT INTO attendees
        (id, event_id, full_name, email, phone, organization, designation, city, notes, category, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_payment', datetime('now'))`,
      args: [
        attendeeId, input.eventId, normalizedName, email, input.phone?.trim() || null,
        input.organization?.trim() || null, input.designation?.trim() || null,
        input.city?.trim() || null, input.notes?.trim() || null, category,
      ],
    },
    {
      sql: `INSERT INTO event_payments
        (id, event_id, attendee_id, payment_reference, amount_paise, currency, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'INR', 'pending', datetime('now'), datetime('now'))`,
      args: [paymentId, input.eventId, attendeeId, reference, amount],
    },
  ], "write");

  let emailSent = false;
  try {
    const emailResult = await sendEmail({
      to: email,
      subject: `Payment instructions · ${event.name}`,
      html: paidRegistrationPendingHtml({
        attendeeName: normalizedName,
        eventName: event.name,
        payeeName,
        upiVpa: vpa,
        amount: (amount / 100).toFixed(2),
        reference,
        upiUri,
        continueUrl: `${appBaseUrl()}/e/${input.eventId}?payment=${reference}`,
      }),
      attachments: [{
        filename: `NEXUS-UPI-${reference}.png`,
        content: Buffer.from(qrDataUrl.split(",")[1] || "", "base64"),
        contentType: "image/png",
      }],
    });
    emailSent = emailResult.ok;
    if (!emailResult.ok) console.error("[event payment email]", emailResult.error);
  } catch (error) {
    console.error("[event payment email]", error);
  }
  await db.execute({
    sql: "UPDATE event_payments SET payment_email_sent = ?, updated_at = datetime('now') WHERE id = ?",
    args: [emailSent ? 1 : 0, paymentId],
  });

  return {
    ok: true as const,
    paymentPending: true as const,
    paymentId,
    reference,
    amountPaise: amount,
    amount: (amount / 100).toFixed(2),
    currency: "INR",
    payeeName,
    upiVpa: vpa,
    upiUri,
    qrDataUrl,
    emailSent,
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

/** Records the payer's UTR for organizer review. It never marks a transfer as paid. */
export async function submitPaymentUtr(input: {
  eventId: string;
  reference: string;
  utr: string;
  payerVpa?: string;
}) {
  const db = await ready();
  const utr = input.utr.trim().replace(/\s+/g, "");
  if (!/^[A-Za-z0-9/-]{6,40}$/.test(utr)) {
    return { ok: false as const, error: "Enter a valid UPI transaction reference / UTR (6–40 letters or numbers)." };
  }
  const paymentResult = await db.execute({
    sql: "SELECT id, status FROM event_payments WHERE event_id = ? AND payment_reference = ?",
    args: [input.eventId, input.reference],
  });
  const payment = paymentResult.rows[0] as unknown as { id: string; status: string } | undefined;
  if (!payment) return { ok: false as const, error: "Payment reference not found." };
  if (payment.status === "paid") return { ok: true as const, status: "paid" };
  if (payment.status === "submitted") return { ok: true as const, status: "submitted" };

  await db.execute({
    sql: `UPDATE event_payments
          SET utr = ?, payer_vpa = ?, status = 'submitted', submitted_at = datetime('now'),
              rejection_reason = NULL, updated_at = datetime('now')
          WHERE id = ? AND status IN ('pending', 'rejected')`,
    args: [utr, input.payerVpa?.trim().toLowerCase() || null, payment.id],
  });
  return { ok: true as const, status: "submitted" };
}

export async function getPublicPaymentStatus(eventId: string, reference: string, includeQr = false) {
  const db = await ready();
  const result = await db.execute({
    sql: `SELECT ep.status, ep.payment_reference, ep.amount_paise, ep.currency,
                 ep.utr, ep.rejection_reason, ep.submitted_at, ep.verified_at,
                 ep.pass_token_enc, ep.pass_email_sent, ep.payment_email_sent,
                 p.public_id, e.name AS event_name, e.payment_vpa, e.payment_payee_name
          FROM event_payments ep
          LEFT JOIN passes p ON p.attendee_id = ep.attendee_id
          JOIN events e ON e.id = ep.event_id
          WHERE ep.event_id = ? AND ep.payment_reference = ?`,
    args: [eventId, reference],
  });
  const row = result.rows[0] as unknown as Record<string, unknown> | undefined;
  if (!row) return null;
  const status = String(row.status);
  const referenceValue = String(row.payment_reference);
  const amountPaise = Number(row.amount_paise);
  const upiVpa = String(row.payment_vpa || "");
  const payeeName = String(row.payment_payee_name || row.event_name || "Event organizer");
  const upiUri = status === "paid" ? null : makeUpiUri({
    vpa: upiVpa,
    payeeName,
    amount: amountPaise,
    eventName: String(row.event_name || "Event"),
    reference: referenceValue,
  });
  const qrDataUrl = upiUri && includeQr ? await QRCode.toDataURL(upiUri, {
    errorCorrectionLevel: "M", margin: 2, width: 320,
    color: { dark: "#07111F", light: "#FFFFFF" },
  }) : null;
  let passUrl: string | null = null;
  let passDownloadUrl: string | null = null;
  if (status === "paid" && row.pass_token_enc) {
    try {
      const passToken = decryptSecret(String(row.pass_token_enc));
      passUrl = `${appBaseUrl()}/v/${passToken}`;
      passDownloadUrl = `${appBaseUrl()}/api/passes/${passToken}/download`;
    } catch (error) {
      console.error("[payment status pass-token decrypt]", error);
    }
  }
  return {
    status,
    reference: referenceValue,
    amountPaise,
    amount: (amountPaise / 100).toFixed(2),
    currency: String(row.currency || "INR"),
    payeeName,
    upiVpa,
    upiUri,
    qrDataUrl,
    utr: row.utr ? String(row.utr) : null,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    submittedAt: row.submitted_at ? String(row.submitted_at) : null,
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
    passPublicId: row.public_id ? String(row.public_id) : null,
    passUrl,
    passDownloadUrl,
    emailSent: status === "paid" ? Number(row.pass_email_sent || 0) === 1 : Number(row.payment_email_sent || 0) === 1,
  };
}

/** Only an organizer verifies the UTR against their own bank/UPI transaction history. */
export async function reviewPaidPayment(input: {
  eventId: string;
  paymentId: string;
  action: "approve" | "reject";
  reviewerId: string;
  reason?: string;
}) {
  const db = await ready();
  const result = await db.execute({
    sql: `SELECT ep.*, a.full_name, a.email, a.phone, a.organization, a.designation, a.city,
                 a.category, e.name AS event_name, e.venue, e.starts_at, e.ends_at
          FROM event_payments ep
          JOIN attendees a ON a.id = ep.attendee_id
          JOIN events e ON e.id = ep.event_id
          WHERE ep.event_id = ? AND ep.id = ?`,
    args: [input.eventId, input.paymentId],
  });
  const row = result.rows[0] as unknown as Record<string, unknown> | undefined;
  if (!row) return { ok: false as const, error: "Payment record not found." };
  if (String(row.status) === "paid") return { ok: true as const, status: "paid", alreadyProcessed: true };
  if (String(row.status) !== "submitted") return { ok: false as const, error: "The attendee has not submitted a UTR for review." };

  const email = String(row.email || "");
  const attendeeName = String(row.full_name || "Attendee");
  const eventName = String(row.event_name || "Event");
  const amount = (Number(row.amount_paise) / 100).toFixed(2);
  const reference = String(row.payment_reference);
  const utr = String(row.utr || "");

  if (input.action === "reject") {
    const reason = input.reason?.trim().slice(0, 240) || "The transaction could not be matched to the event payment.";
    await db.execute({
      sql: `UPDATE event_payments SET status = 'rejected', rejection_reason = ?, verified_by = ?,
            verified_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND status = 'submitted'`,
      args: [reason, input.reviewerId, input.paymentId],
    });
    if (email) {
      await sendEmail({
        to: email,
        subject: `Payment needs attention · ${eventName}`,
        html: paidRegistrationRejectedHtml({ attendeeName, eventName, reference, reason }),
      });
    }
    return { ok: true as const, status: "rejected" };
  }

  const passToken = token();
  const passId = id("pass");
  const publicId = pubId();
  await db.batch([
    {
      sql: `UPDATE event_payments SET status = 'paid', verified_by = ?, verified_at = datetime('now'),
            pass_token_enc = ?, updated_at = datetime('now') WHERE id = ? AND status = 'submitted'`,
      args: [input.reviewerId, encryptSecret(passToken), input.paymentId],
    },
    {
      sql: "UPDATE attendees SET status = 'registered' WHERE id = ?",
      args: [String(row.attendee_id)],
    },
    {
      sql: `INSERT INTO passes (id, event_id, attendee_id, public_id, token_hash, category, status)
            VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      args: [passId, input.eventId, String(row.attendee_id), publicId, hash(passToken), String(row.category || "General")],
    },
  ], "write");

  const passUrl = `${appBaseUrl()}/v/${passToken}`;
  const passPdf = await (await import("./pass-pdf")).generatePassPdf({
    token: passToken,
    publicId,
    attendeeName,
    attendeeEmail: email,
    attendeePhone: row.phone ? String(row.phone) : undefined,
    organization: row.organization ? String(row.organization) : undefined,
    designation: row.designation ? String(row.designation) : undefined,
    city: row.city ? String(row.city) : undefined,
    eventName,
    venue: row.venue ? String(row.venue) : undefined,
    startsAt: row.starts_at ? String(row.starts_at) : undefined,
    endsAt: row.ends_at ? String(row.ends_at) : undefined,
    category: row.category ? String(row.category) : "General",
    paymentAmount: amount,
    paymentReference: reference,
    paymentUtr: utr,
  });

  let emailSent = false;
  if (email) {
    const emailResult = await sendEmail({
      to: email,
      subject: `Payment confirmed · Your pass for ${eventName}`,
      html: paidRegistrationVerifiedHtml({
        attendeeName,
        eventName,
        amount,
        reference,
        utr,
        passUrl,
      }),
      attachments: [{
        filename: `NEXUS-PASS-${publicId}.pdf`,
        content: Buffer.from(passPdf),
        contentType: "application/pdf",
      }],
    });
    emailSent = emailResult.ok;
    if (!emailResult.ok) console.error("[event paid confirmation email]", emailResult.error);
  }
  await db.execute({
    sql: "UPDATE event_payments SET pass_email_sent = ?, updated_at = datetime('now') WHERE id = ?",
    args: [emailSent ? 1 : 0, input.paymentId],
  });

  return { ok: true as const, status: "paid", publicId, emailSent };
}

export { verifyPassToken } from "./verify-pass";

export async function getPassByToken(rawToken: string) {
  const db = await ready();
  const r = await db.execute({
    sql: `SELECT p.public_id, p.category, p.status, p.scanned_at, p.entry_at, p.exit_at, p.created_at AS pass_created_at,
                 a.full_name, a.email, a.phone, a.organization, a.designation, a.city,
                 ep.amount_paise AS payment_amount_paise, ep.payment_reference, ep.utr AS payment_utr,
                 e.id AS event_id, e.name AS event_name, e.description AS event_description,
                 e.venue, e.mode, e.meeting_url, e.starts_at, e.ends_at
          FROM passes p
          JOIN attendees a ON a.id = p.attendee_id
          JOIN events e ON e.id = p.event_id
          LEFT JOIN event_payments ep ON ep.attendee_id = a.id AND ep.status = 'paid'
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
  // Paid passes are created only by the payment-verification transaction.
  // Never let the legacy bulk-issue action grant entry to unpaid attendees.
  if (event.is_paid) return { ok: true as const, created: 0 };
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
      sql: `INSERT INTO passes (id, event_id, attendee_id, public_id, token_hash, category, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'active', datetime('now'))`,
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


export async function listEventAttendanceLogs(eventId: string, limit = 300) {
  const db = await ready();
  const result = await db.execute({
    sql: `SELECT l.id, l.action, l.created_at, l.scanned_by, l.note,
                 a.full_name AS attendee_name, a.email AS attendee_email,
                 p.public_id AS pass_public_id,
                 COALESCE(u.full_name, u.email, 'Platform administrator') AS operator_name
          FROM attendance_logs l
          JOIN passes p ON p.id = l.pass_id
          JOIN attendees a ON a.id = p.attendee_id
          LEFT JOIN users u ON u.id = l.scanned_by
          WHERE l.event_id = ?
          ORDER BY l.created_at DESC
          LIMIT ?`,
    args: [eventId, Math.min(Math.max(Math.trunc(limit) || 300, 1), 10000)],
  });
  return result.rows;
}

export async function sendEventAnnouncement(input: {
  eventId: string;
  actorId: string;
  subject: string;
  message: string;
}) {
  const db = await ready();
  const event = await getEvent(input.eventId);
  if (!event) return { ok: false as const, error: "Event not found." };

  const recipientsResult = await db.execute({
    sql: `SELECT DISTINCT a.id, a.full_name, a.email, a.created_at
          FROM attendees a
          WHERE a.event_id = ?
            AND a.email IS NOT NULL
            AND trim(a.email) <> ''
            AND EXISTS (
              SELECT 1 FROM passes p
              WHERE p.attendee_id = a.id
                AND p.event_id = a.event_id
                AND p.status IN ('active', 'used')
            )
          ORDER BY a.created_at ASC`,
    args: [input.eventId],
  });
  const recipients = recipientsResult.rows as unknown as Array<{ id: string; full_name: string; email: string }>;
  if (!recipients.length) return { ok: true as const, attempted: 0, sent: 0, failed: 0, announcementId: null };

  const announcementId = id("ann");
  const created = await db.execute({
    sql: `INSERT INTO event_announcements
          (id, event_id, actor_id, subject, message, recipient_count, status, created_at)
          SELECT ?, ?, ?, ?, ?, ?, 'sending', datetime('now')
          WHERE NOT EXISTS (
            SELECT 1 FROM event_announcements
            WHERE event_id = ?
              AND status IN ('sending', 'sent', 'partial')
              AND created_at > datetime('now', '-5 minutes')
          )`,
    args: [announcementId, input.eventId, input.actorId, input.subject, input.message, recipients.length, input.eventId],
  });
  if (!created.rowsAffected) {
    return { ok: false as const, error: "An event-wide message was sent recently. Please wait five minutes before sending another announcement." };
  }

  const safeSubject = input.subject.replace(/[\r\n]+/g, " ").trim().slice(0, 160);
  const safeEventName = event.name.replace(/[\r\n]+/g, " ").trim().slice(0, 160);
  const subject = `${safeSubject} · ${safeEventName}`;
  let sent = 0;
  let failed = 0;
  // Send individually so attendee email addresses are never exposed to other recipients.
  for (let i = 0; i < recipients.length; i += 5) {
    const batch = recipients.slice(i, i + 5);
    const results = await Promise.all(batch.map(async (recipient) => {
      try {
        const result = await sendEmail({
          to: recipient.email,
          subject,
          html: eventAnnouncementHtml({
            attendeeName: recipient.full_name,
            eventName: event.name,
            eventDate: event.starts_at || undefined,
            venue: event.venue || undefined,
            message: input.message,
          }),
        });
        return result.ok;
      } catch (error) {
        console.error("[event announcement]", error);
        return false;
      }
    }));
    sent += results.filter(Boolean).length;
    failed += results.filter((value) => !value).length;
  }
  await db.execute({
    sql: `UPDATE event_announcements
          SET recipient_count = ?, sent_count = ?, failed_count = ?,
              status = ?, created_at = created_at
          WHERE id = ?`,
    args: [recipients.length, sent, failed, failed === 0 ? "sent" : sent === 0 ? "failed" : "partial", announcementId],
  });
  return { ok: true as const, attempted: recipients.length, sent, failed, announcementId };
}

export async function getAttendanceSummary(eventId: string) {
  const db = await ready();
  const [logs, inside] = await Promise.all([
    db.execute({
      sql: `SELECT
              SUM(CASE WHEN action = 'entry' THEN 1 ELSE 0 END) AS check_ins,
              SUM(CASE WHEN action = 'exit' THEN 1 ELSE 0 END) AS check_outs
            FROM attendance_logs WHERE event_id = ?`,
      args: [eventId],
    }),
    db.execute({
      sql: "SELECT COUNT(*) AS total FROM passes WHERE event_id = ? AND status = 'active' AND entry_at IS NOT NULL AND exit_at IS NULL",
      args: [eventId],
    }),
  ]);
  return {
    inside: Number(inside.rows[0]?.total || 0),
    checkIns: Number(logs.rows[0]?.check_ins || 0),
    checkOuts: Number(logs.rows[0]?.check_outs || 0),
  };
}
