import { getDb, ensureSchema } from "@/lib/db";
import { createHash, randomBytes } from "crypto";
import { readLivePassQr } from "./qr";
import { sendEmail, attendanceUpdateHtml } from "@/lib/email";

function hash(t: string) {
  return createHash("sha256").update(t).digest("hex");
}
function id(p = "log") {
  return `${p}_${randomBytes(10).toString("hex")}`;
}
async function ready() {
  await ensureSchema();
  return getDb();
}

export async function verifyPassToken(
  qrPayload: string,
  action: "entry" | "exit" | "check" = "entry",
  scannedBy?: string,
  expectedEventId?: string
) {
  const liveQr = readLivePassQr(qrPayload);
  if (!liveQr) {
    return {
      ok: false as const,
      result: "rejected",
      reason: "This is not a current live pass QR. Ask the attendee to open their digital pass and show its refreshing code. A printed QR only opens the live pass page.",
    };
  }

  if (action !== "check" && liveQr.action !== action) {
    return { ok: false as const, result: "rejected", reason: `This live QR is valid for ${liveQr.action === "entry" ? "check-in" : "check-out"} only. Ask the attendee to refresh their pass before the next gate action.` };
  }
  const token = liveQr.token;
  const db = await ready();
  const r = await db.execute({
    sql: `SELECT p.*, a.full_name, a.email, e.name as event_name, e.id as event_id, e.venue
          FROM passes p
          JOIN attendees a ON a.id = p.attendee_id
          JOIN events e ON e.id = p.event_id
          WHERE p.token_hash = ?`,
    args: [hash(token)],
  });
  const row = r.rows[0] as unknown as Record<string, unknown> | undefined;
  if (!row) return { ok: false as const, result: "rejected", reason: "Invalid pass." };
  if (expectedEventId && String(row.event_id) !== expectedEventId) {
    return { ok: false as const, result: "rejected", reason: "This pass belongs to a different event." };
  }
  if (row.status === "revoked") {
    return { ok: false as const, result: "rejected", reason: "Pass revoked.", attendeeName: String(row.full_name) };
  }
  if (action === "check") {
    return {
      ok: true as const,
      result: "valid",
      attendeeName: String(row.full_name),
      category: String(row.category || "General"),
      eventName: String(row.event_name),
      entryAt: row.entry_at ? String(row.entry_at) : null,
      exitAt: row.exit_at ? String(row.exit_at) : null,
      status: String(row.status),
    };
  }

  const logId = id("log");
  const updateSql = action === "entry"
    ? `UPDATE passes
       SET entry_at = datetime('now'), scanned_at = datetime('now')
       WHERE id = ? AND status = 'active' AND entry_at IS NULL AND exit_at IS NULL`
    : `UPDATE passes
       SET exit_at = datetime('now'), scanned_at = datetime('now'), status = 'used'
       WHERE id = ? AND status = 'active' AND entry_at IS NOT NULL AND exit_at IS NULL`;
  const batch = await db.batch([
    { sql: updateSql, args: [String(row.id)] },
    {
      sql: `INSERT INTO attendance_logs (id, pass_id, event_id, action, scanned_by, note)
            SELECT ?, ?, ?, ?, ?, 'attendee_email_pending'
            WHERE changes() = 1`,
      args: [logId, String(row.id), String(row.event_id), action, scannedBy || null],
    },
  ], "write");

  if (!batch[0]?.rowsAffected) {
    const latest = await db.execute({
      sql: "SELECT status, entry_at, exit_at FROM passes WHERE id = ?",
      args: [String(row.id)],
    });
    const current = latest.rows[0] as unknown as Record<string, unknown> | undefined;
    let reason = "This pass could not be updated. Refresh the attendee's live pass and try again.";
    if (current?.status === "revoked") reason = "Pass revoked.";
    else if (current?.status === "used" || current?.exit_at) reason = "This pass has already been used and checked out. Duplicate use is blocked.";
    else if (action === "entry" && current?.entry_at) reason = "Already checked in. Duplicate entry is blocked.";
    else if (action === "exit" && !current?.entry_at) reason = "Cannot check out because no entry has been recorded.";
    else if (action === "exit" && current?.exit_at) reason = "Already checked out.";
    return {
      ok: false as const,
      result: "rejected",
      reason,
      attendeeName: String(row.full_name),
      entryAt: current?.entry_at ? String(current.entry_at) : null,
      exitAt: current?.exit_at ? String(current.exit_at) : null,
    };
  }

  const email = String(row.email || "").trim();
  const at = new Date().toISOString();
  let emailSent = false;
  if (email) {
    try {
      const mail = await sendEmail({
        to: email,
        subject: action === "entry"
          ? `Entry confirmed · ${String(row.event_name)}`
          : `Exit recorded · ${String(row.event_name)}`,
        html: attendanceUpdateHtml({
          attendeeName: String(row.full_name),
          eventName: String(row.event_name),
          action,
          recordedAt: new Date(at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }),
          venue: row.venue ? String(row.venue) : undefined,
          passReference: String(row.public_id || ""),
        }),
      });
      emailSent = mail.ok;
      if (!mail.ok) console.error("[attendance email]", mail.error);
    } catch (error) {
      console.error("[attendance email]", error);
    }
  }
  try {
    await db.execute({
      sql: "UPDATE attendance_logs SET note = ? WHERE id = ?",
      args: [email ? (emailSent ? "attendee_email_sent" : "attendee_email_failed") : "attendee_email_unavailable", logId],
    });
  } catch (error) {
    // The attendance transition has already committed; a note-write failure must not undo the accepted scan.
    console.error("[attendance email audit]", error);
  }

  return {
    ok: true as const,
    result: "accepted",
    action,
    attendeeName: String(row.full_name),
    attendeeEmail: email || null,
    category: String(row.category || "General"),
    eventName: String(row.event_name),
    at,
    emailSent,
    status: action === "exit" ? "used" : "active",
  };
}
