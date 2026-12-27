/**
 * Turso / libSQL — server only
 */
import { createClient, type Client } from "@libsql/client";

let client: Client | null = null;

export function getDb(): Client {
  if (client) return client;
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) throw new Error("TURSO_DATABASE_URL is not set");
  client = createClient({
    url,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });
  return client;
}

export async function probeDatabase(): Promise<{
  ok: boolean;
  provider: string;
  latencyMs: number;
  error?: string;
}> {
  const start = Date.now();
  try {
    const db = getDb();
    await db.execute("SELECT 1 as ok");
    return {
      ok: true,
      provider: "turso",
      latencyMs: Date.now() - start,
    };
  } catch (e) {
    return {
      ok: false,
      provider: "turso",
      latencyMs: Date.now() - start,
      error: e instanceof Error ? e.message : "Connection failed",
    };
  }
}

let ensureSchemaPromise: Promise<void> | null = null;

async function ensureLegacyColumn(db: Client, table: string, column: string, alterSql: string) {
  const info = await db.execute(`PRAGMA table_info(${table})`);
  const present = info.rows.some((row) => String(row.name) === column);
  if (present) return;
  try {
    await db.execute(alterSql);
  } catch (error) {
    // Another serverless instance may have applied the same additive migration.
    const refreshed = await db.execute(`PRAGMA table_info(${table})`);
    if (!refreshed.rows.some((row) => String(row.name) === column)) throw error;
  }
}

async function migrateLegacyCoreSchema(db: Client) {
  const userColumns: Array<[string, string]> = [
    ["full_name", "ALTER TABLE users ADD COLUMN full_name TEXT"],
    ["date_of_birth", "ALTER TABLE users ADD COLUMN date_of_birth TEXT"],
    ["password_hash", "ALTER TABLE users ADD COLUMN password_hash TEXT"],
    ["role", "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'member'"],
    ["email_verified", "ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0"],
    ["plan", "ALTER TABLE users ADD COLUMN plan TEXT NOT NULL DEFAULT 'free'"],
    ["created_at", "ALTER TABLE users ADD COLUMN created_at TEXT"],
    ["updated_at", "ALTER TABLE users ADD COLUMN updated_at TEXT"],
  ];
  for (const [column, sql] of userColumns) await ensureLegacyColumn(db, "users", column, sql);

  const passColumns: Array<[string, string]> = [
    ["category", "ALTER TABLE passes ADD COLUMN category TEXT DEFAULT 'General'"],
    ["status", "ALTER TABLE passes ADD COLUMN status TEXT NOT NULL DEFAULT 'active'"],
    ["entry_at", "ALTER TABLE passes ADD COLUMN entry_at TEXT"],
    ["exit_at", "ALTER TABLE passes ADD COLUMN exit_at TEXT"],
    ["scanned_at", "ALTER TABLE passes ADD COLUMN scanned_at TEXT"],
    ["created_at", "ALTER TABLE passes ADD COLUMN created_at TEXT"],
  ];
  for (const [column, sql] of passColumns) await ensureLegacyColumn(db, "passes", column, sql);

  const usageColumns: Array<[string, string]> = [
    ["plan", "ALTER TABLE usage_counters ADD COLUMN plan TEXT NOT NULL DEFAULT 'free'"],
    ["period_start", "ALTER TABLE usage_counters ADD COLUMN period_start TEXT"],
    ["ai_tokens", "ALTER TABLE usage_counters ADD COLUMN ai_tokens INTEGER NOT NULL DEFAULT 0"],
    ["ai_requests", "ALTER TABLE usage_counters ADD COLUMN ai_requests INTEGER NOT NULL DEFAULT 0"],
    ["passes", "ALTER TABLE usage_counters ADD COLUMN passes INTEGER NOT NULL DEFAULT 0"],
    ["emails", "ALTER TABLE usage_counters ADD COLUMN emails INTEGER NOT NULL DEFAULT 0"],
    ["events", "ALTER TABLE usage_counters ADD COLUMN events INTEGER NOT NULL DEFAULT 0"],
    ["storage_mb", "ALTER TABLE usage_counters ADD COLUMN storage_mb INTEGER NOT NULL DEFAULT 0"],
  ];
  for (const [column, sql] of usageColumns) await ensureLegacyColumn(db, "usage_counters", column, sql);

  const auditColumns: Array<[string, string]> = [
    ["id", "ALTER TABLE audit_logs ADD COLUMN id TEXT"],
    ["actor_id", "ALTER TABLE audit_logs ADD COLUMN actor_id TEXT"],
    ["action", "ALTER TABLE audit_logs ADD COLUMN action TEXT"],
    ["meta", "ALTER TABLE audit_logs ADD COLUMN meta TEXT"],
    ["created_at", "ALTER TABLE audit_logs ADD COLUMN created_at TEXT"],
  ];
  for (const [column, sql] of auditColumns) await ensureLegacyColumn(db, "audit_logs", column, sql);

  const attendanceColumns: Array<[string, string]> = [
    ["id", "ALTER TABLE attendance_logs ADD COLUMN id TEXT"],
    ["pass_id", "ALTER TABLE attendance_logs ADD COLUMN pass_id TEXT"],
    ["event_id", "ALTER TABLE attendance_logs ADD COLUMN event_id TEXT"],
    ["action", "ALTER TABLE attendance_logs ADD COLUMN action TEXT"],
    ["scanned_by", "ALTER TABLE attendance_logs ADD COLUMN scanned_by TEXT"],
    ["note", "ALTER TABLE attendance_logs ADD COLUMN note TEXT"],
    ["created_at", "ALTER TABLE attendance_logs ADD COLUMN created_at TEXT"],
  ];
  for (const [column, sql] of attendanceColumns) await ensureLegacyColumn(db, "attendance_logs", column, sql);
  await db.execute("CREATE INDEX IF NOT EXISTS idx_attendance_event ON attendance_logs(event_id)");
  await db.execute("UPDATE attendance_logs SET created_at = COALESCE(created_at, datetime('now'))");
  await db.execute("UPDATE users SET role = COALESCE(role, 'member'), plan = COALESCE(plan, 'free'), created_at = COALESCE(created_at, datetime('now')), updated_at = COALESCE(updated_at, datetime('now'))");
  await db.execute("UPDATE passes SET category = COALESCE(NULLIF(category, ''), 'General'), status = COALESCE(NULLIF(status, ''), 'active'), created_at = COALESCE(created_at, datetime('now'))");
  await db.execute("UPDATE usage_counters SET plan = COALESCE(plan, 'free'), period_start = COALESCE(period_start, datetime('now')), ai_tokens = COALESCE(ai_tokens, 0), ai_requests = COALESCE(ai_requests, 0), passes = COALESCE(passes, 0), emails = COALESCE(emails, 0), events = COALESCE(events, 0), storage_mb = COALESCE(storage_mb, 0)");
  await db.execute("UPDATE audit_logs SET created_at = COALESCE(created_at, datetime('now'))");
}

export async function ensureSchema() {
  if (!ensureSchemaPromise) {
    ensureSchemaPromise = (async () => {
      const db = getDb();
      await db.batch(
    [
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT,
        full_name TEXT,
        date_of_birth TEXT,
        role TEXT NOT NULL DEFAULT 'member',
        email_verified INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS otps (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL COLLATE NOCASE,
        code_hash TEXT NOT NULL,
        purpose TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        consumed_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_otps_email ON otps(email)`,
      `CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS password_resets (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        used_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS organizations (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        owner_id TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS memberships (
        id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(org_id, user_id)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_memberships_user ON memberships(user_id)`,
      `CREATE TABLE IF NOT EXISTS events (
        id TEXT PRIMARY KEY,
        org_id TEXT,
        name TEXT NOT NULL,
        description TEXT,
        venue TEXT,
        mode TEXT NOT NULL DEFAULT 'offline',
        meeting_url TEXT,
        starts_at TEXT,
        ends_at TEXT,
        capacity INTEGER DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'draft',
        cover_url TEXT,
        created_by TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_events_status ON events(status)`,
      `CREATE TABLE IF NOT EXISTS attendees (
        id TEXT PRIMARY KEY,
        event_id TEXT NOT NULL,
        full_name TEXT NOT NULL,
        email TEXT COLLATE NOCASE,
        phone TEXT,
        category TEXT DEFAULT 'General',
        status TEXT NOT NULL DEFAULT 'registered',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_attendees_event ON attendees(event_id)`,
      `CREATE TABLE IF NOT EXISTS passes (
        id TEXT PRIMARY KEY,
        event_id TEXT NOT NULL,
        attendee_id TEXT NOT NULL,
        public_id TEXT NOT NULL UNIQUE,
        token_hash TEXT NOT NULL UNIQUE,
        category TEXT DEFAULT 'General',
        status TEXT NOT NULL DEFAULT 'active',
        entry_at TEXT,
        exit_at TEXT,
        scanned_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_passes_event ON passes(event_id)`,
      `CREATE INDEX IF NOT EXISTS idx_passes_token ON passes(token_hash)`,
      `CREATE TABLE IF NOT EXISTS attendance_logs (
        id TEXT PRIMARY KEY,
        pass_id TEXT NOT NULL,
        event_id TEXT NOT NULL,
        action TEXT NOT NULL,
        scanned_by TEXT,
        note TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_attendance_event ON attendance_logs(event_id)`,
      `CREATE TABLE IF NOT EXISTS provider_keys (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        provider TEXT NOT NULL,
        label TEXT,
        key_hint TEXT,
        key_enc TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(user_id, provider, label)
      )`,
      `CREATE TABLE IF NOT EXISTS usage_tokens (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        provider TEXT NOT NULL,
        tokens_used INTEGER NOT NULL DEFAULT 0,
        requests INTEGER NOT NULL DEFAULT 0,
        period TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(user_id, provider, period)
      )`,
      `CREATE TABLE IF NOT EXISTS usage_counters (
        user_id TEXT PRIMARY KEY,
        plan TEXT NOT NULL DEFAULT 'free',
        period_start TEXT NOT NULL DEFAULT (datetime('now')),
        ai_tokens INTEGER NOT NULL DEFAULT 0,
        ai_requests INTEGER NOT NULL DEFAULT 0,
        passes INTEGER NOT NULL DEFAULT 0,
        emails INTEGER NOT NULL DEFAULT 0,
        events INTEGER NOT NULL DEFAULT 0,
        storage_mb INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        actor_id TEXT,
        action TEXT NOT NULL,
        meta TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS invites (
        id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        email TEXT NOT NULL COLLATE NOCASE,
        role TEXT NOT NULL DEFAULT 'member',
        token_hash TEXT NOT NULL UNIQUE,
        accepted_at TEXT,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    ],
    "write"
  );
  await migrateLegacyCoreSchema(db);
    })().catch((error) => {
      ensureSchemaPromise = null;
      throw error;
    });
  }
  await ensureSchemaPromise;
}
