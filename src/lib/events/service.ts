import { getDb, ensureSchema } from "@/lib/db";
import {
  sendEmail,
  registrationConfirmationHtml,
  passDeliveryHtml,
} from "@/lib/email";
import { createHash, randomBytes } from "crypto";

function token() { return randomBytes(32).toString("base64url"); }
function hash(t: string) { return createHash("sha256").update(t).digest("hex"); }
function pubId() { return `nx_${randomBytes(8).toString("hex")}`; }
function id(p = "evt") { return `${p}_${randomBytes(10).toString("hex")}`; }

async function ready() { await ensureSchema(); return getDb(); }

export type EventRow = {
  id: string; name: string; description: string | null; venue: string | null;
  starts_at: string | null; ends_at: string | null; capacity: number; status: string; created_at: string;
};

export async function listEvents(status?: string) {
  const db = await ready();
  if (status) {
    const r = await db.execute({ sql: "SELECT * FROM events WHERE status = ? ORDER BY created_at DESC", args: [status] });
    return r.rows as unknown as EventRow[];
  }
  const r = await db.execute("SELECT * FROM events ORDER BY created_at DESC");
  return r.rows as unknown as EventRow[];
}

export async function getEvent(eventId: string) {
  const db = await ready();
  const r = await db.execute({ sql: "SELECT * FROM events WHERE id = ?", args: [eventId] });
  return (r.rows[0] as unknown as EventRow) || null;
}

export async function createEvent(input: {
  name: string; description?: string; venue?: string; startsAt?: string; endsAt?: string;
  capacity?: number; status?: "draft" | "published"; createdBy?: string;
}) {
  const db = await ready();
  const eventId = id("evt");
  await db.execute({
    sql: `INSERT INTO events (id, name, description, venue, starts_at, ends_at, capacity, status, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [eventId, input.name.trim(), input.description || null, input.venue || null, input.startsAt || null, input.endsAt || null, input.capacity ?? 0, input.status || "draft", input.createdBy || null],
  });
  return getEvent(eventId);
}

export async function updateEventStatus(eventId: string, status: string) {
  const db = await ready();
  await db.execute({ sql: "UPDATE events SET status = ?, updated_at = datetime('now') WHERE id = ?", args: [status, eventId] });
  return getEvent(eventId);
}

export async function countAttendees(eventId: string) {
  const db = await ready();
  const r = await db.execute({ sql: "SELECT COUNT(*) as c FROM attendees WHERE event_id = ?", args: [eventId] });
  return Number(r.rows[0]?.c ?? 0);
}

export async function countPasses(eventId: string) {
  const db = await ready();
  const r = await db.execute({ sql: "SELECT COUNT(*) as c FROM passes WHERE event_id = ?", args: [eventId] });
  return Number(r.rows[0]?.c ?? 0);
}

export async function listAttendees(eventId: string) {
  const db = await ready();
  const r = await db.execute({ sql: "SELECT * FROM attendees WHERE event_id = ? ORDER BY created_at DESC", args: [eventId] });
  return r.rows;
}

export async function registerForEvent(input: {
  eventId: string; fullName: string; email: string; phone?: string; category?: string;
}) {
  const db = await ready();
  const event = await getEvent(input.eventId);
  if (!event) return { ok: false as const, error: "Event not found" };
  if (event.status !== "published") return { ok: false as const, error: "Registration is closed for this event" };
  const cap = event.capacity || 0;
  if (cap > 0) {
    const n = await countAttendees(input.eventId);
    if (n >= cap) return { ok: false as const, error: "Event is full" };
  }
  const email = input.email.trim().toLowerCase();
  const existing = await db.execute({ sql: "SELECT id FROM attendees WHERE event_id = ? AND email = ?", args: [input.eventId, email] });
  if (existing.rows.length > 0) return { ok: false as const, error: "Already registered with this email" };

  const attendeeId = id("att");
  await db.execute({
    sql: `INSERT INTO attendees (id, event_id, full_name, email, phone, category, status) VALUES (?, ?, ?, ?, ?, ?, 'registered')`,
    args: [attendeeId, input.eventId, input.fullName.trim(), email, input.phone || null, input.category || "General"],
  });

  const passToken = token();
  const passId = id("pass");
  const publicId = pubId();
  await db.execute({
    sql: `INSERT INTO passes (id, event_id, attendee_id, public_id, token_hash, category, status) VALUES (?, ?, ?, ?, ?, ?, 'active')`,
    args: [passId, input.eventId, attendeeId, publicId, hash(passToken), input.category || "General"],
  });

  const base = process.env.NEXT_PUBLIC_APP_URL || "https://nexusai.vercel.app";
  const passUrl = `${base}/v/${passToken}`;

  try {
    await sendEmail({
      to: email,
      subject: `Confirmed · ${event.name}`,
      html: registrationConfirmationHtml({
        attendeeName: input.fullName.trim(),
        eventName: event.name,
        eventDate: event.starts_at || undefined,
        venue: event.venue || undefined,
      }),
    });
    await sendEmail({
      to: email,
      subject: `Your pass · ${event.name}`,
      html: passDeliveryHtml({
        attendeeName: input.fullName.trim(),
        eventName: event.name,
        verifyUrl: passUrl,
      }),
    });
  } catch (e) { console.error("[register emails]", e); }

  return { ok: true as const, attendeeId, passId, publicId, passUrl, passToken };
}

export async function verifyPassToken(rawToken: string) {
  const db = await ready();
  const r = await db.execute({
    sql: `SELECT p.*, a.full_name, e.name as event_name FROM passes p JOIN attendees a ON a.id = p.attendee_id JOIN events e ON e.id = p.event_id WHERE p.token_hash = ?`,
    args: [hash(rawToken)],
  });
  const row = r.rows[0] as Record<string, unknown> | undefined;
  if (!row) return { ok: false as const, result: "rejected", reason: "Invalid pass" };
  if (row.status === "revoked") return { ok: false as const, result: "rejected", reason: "Pass revoked" };
  if (row.scanned_at) return { ok: false as const, result: "rejected", reason: "Already scanned", attendeeName: String(row.full_name) };
  await db.execute({ sql: "UPDATE passes SET scanned_at = datetime('now'), status = 'used' WHERE id = ?", args: [row.id as string] });
  return { ok: true as const, result: "accepted", attendeeName: String(row.full_name), category: String(row.category || "General"), eventName: String(row.event_name) };
}

export async function getPassByToken(rawToken: string) {
  const db = await ready();
  const r = await db.execute({
    sql: `SELECT p.public_id, p.category, p.status, p.scanned_at, a.full_name, e.name as event_name, e.venue, e.starts_at FROM passes p JOIN attendees a ON a.id = p.attendee_id JOIN events e ON e.id = p.event_id WHERE p.token_hash = ?`,
    args: [hash(rawToken)],
  });
  return (r.rows[0] as Record<string, unknown>) || null;
}

export async function issuePassesForEvent(eventId: string) {
  const db = await ready();
  const attendees = await listAttendees(eventId);
  const event = await getEvent(eventId);
  if (!event) return { ok: false as const, error: "Event not found" };
  let created = 0;
  const base = process.env.NEXT_PUBLIC_APP_URL || "https://nexusai.vercel.app";
  for (const a of attendees) {
    const att = a as { id: string; full_name: string; email: string; category: string };
    const existing = await db.execute({ sql: "SELECT id FROM passes WHERE attendee_id = ?", args: [att.id] });
    if (existing.rows.length > 0) continue;
    const passToken = token();
    await db.execute({
      sql: `INSERT INTO passes (id, event_id, attendee_id, public_id, token_hash, category, status) VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      args: [id("pass"), eventId, att.id, pubId(), hash(passToken), att.category || "General"],
    });
    created++;
    if (att.email) {
      try {
        await sendEmail({
          to: att.email,
          subject: `Your pass · ${event.name}`,
          html: passDeliveryHtml({ attendeeName: att.full_name, eventName: event.name, verifyUrl: `${base}/v/${passToken}` }),
        });
      } catch { /* continue */ }
    }
  }
  return { ok: true as const, created };
}
