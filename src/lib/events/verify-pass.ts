import { getDb, ensureSchema } from "@/lib/db";
import { createHash, randomBytes } from "crypto";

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
  rawToken: string,
  action: "entry" | "exit" | "check" = "entry",
  scannedBy?: string,
  expectedEventId?: string
) {
  const db = await ready();
  const r = await db.execute({
    sql: `SELECT p.*, a.full_name, e.name as event_name, e.id as event_id
          FROM passes p
          JOIN attendees a ON a.id = p.attendee_id
          JOIN events e ON e.id = p.event_id
          WHERE p.token_hash = ?`,
    args: [hash(rawToken)],
  });
  const row = r.rows[0] as unknown as Record<string, unknown> | undefined;
  if (!row) return { ok: false as const, result: "rejected", reason: "Invalid pass" };
  if (expectedEventId && String(row.event_id) !== expectedEventId) {
    return { ok: false as const, result: "rejected", reason: "This pass belongs to a different event." };
  }
  if (row.status === "revoked") {
    return {
      ok: false as const,
      result: "rejected",
      reason: "Pass revoked",
      attendeeName: String(row.full_name),
    };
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

  if (action === "entry") {
    if (row.entry_at && !row.exit_at) {
      return {
        ok: false as const,
        result: "rejected",
        reason: "Already checked in (still inside)",
        attendeeName: String(row.full_name),
        entryAt: String(row.entry_at),
      };
    }
    await db.execute({
      sql: `UPDATE passes SET entry_at = datetime('now'), scanned_at = datetime('now'), exit_at = NULL, status = 'active' WHERE id = ?`,
      args: [String(row.id)],
    });
  } else if (action === "exit") {
    if (!row.entry_at) {
      return {
        ok: false as const,
        result: "rejected",
        reason: "Cannot exit — no entry recorded",
        attendeeName: String(row.full_name),
      };
    }
    await db.execute({
      sql: `UPDATE passes SET exit_at = datetime('now'), scanned_at = datetime('now') WHERE id = ?`,
      args: [String(row.id)],
    });
  }

  const logId = id("log");
  await db.execute({
    sql: `INSERT INTO attendance_logs (id, pass_id, event_id, action, scanned_by) VALUES (?, ?, ?, ?, ?)`,
    args: [logId, String(row.id), String(row.event_id), action, scannedBy || null],
  });

  return {
    ok: true as const,
    result: "accepted",
    action,
    attendeeName: String(row.full_name),
    category: String(row.category || "General"),
    eventName: String(row.event_name),
    at: new Date().toISOString(),
  };
}
