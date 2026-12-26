import { getDb, ensureSchema } from "@/lib/db";
import { decryptSecret } from "@/lib/auth/secrets";

let keySchemaPromise: Promise<void> | null = null;

async function migrateKeySchema() {
  await ensureSchema();
  const db = getDb();
  await db.execute({
    sql: `CREATE TABLE IF NOT EXISTS user_api_keys (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      label TEXT,
      key_cipher TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_used_at TEXT
    )`,
    args: [],
  });

  const indexes = await db.execute("PRAGMA index_list('user_api_keys')");
  let needsRebuild = false;
  for (const index of indexes.rows) {
    if (Number(index.unique) !== 1) continue;
    const indexName = String(index.name).replace(/'/g, "''");
    const columns = await db.execute(`PRAGMA index_info('${indexName}')`);
    const names = columns.rows.map((row) => String(row.name));
    if (names.join(",") === "user_id,provider") needsRebuild = true;
  }

  if (needsRebuild) {
    await db.batch([
      `DROP TABLE IF EXISTS user_api_keys__migration`,
      `CREATE TABLE user_api_keys__migration (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        provider TEXT NOT NULL,
        label TEXT NOT NULL,
        key_cipher TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        last_used_at TEXT,
        is_default INTEGER NOT NULL DEFAULT 0
      )`,
      `INSERT INTO user_api_keys__migration
        (id, user_id, provider, label, key_cipher, created_at, last_used_at, is_default)
        SELECT id, user_id, provider, COALESCE(NULLIF(label, ''), provider), key_cipher,
               created_at, last_used_at, 1
        FROM user_api_keys`,
      `DROP TABLE user_api_keys`,
      `ALTER TABLE user_api_keys__migration RENAME TO user_api_keys`,
    ], "write");
  }

  const tableInfo = await db.execute("PRAGMA table_info('user_api_keys')");
  const columns = new Set(tableInfo.rows.map((row) => String(row.name)));
  if (!columns.has("is_default")) {
    await db.execute("ALTER TABLE user_api_keys ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0");
  }
  if (!columns.has("label")) {
    await db.execute("ALTER TABLE user_api_keys ADD COLUMN label TEXT");
  }

  // Preserve all existing credentials and give each provider a usable default.
  const groups = await db.execute("SELECT user_id, provider FROM user_api_keys GROUP BY user_id, provider");
  for (const group of groups.rows) {
    const userId = String(group.user_id);
    const provider = String(group.provider);
    const current = await db.execute({
      sql: "SELECT id FROM user_api_keys WHERE user_id = ? AND provider = ? AND is_default = 1 LIMIT 1",
      args: [userId, provider],
    });
    if (current.rows.length === 0) {
      await db.execute({
        sql: `UPDATE user_api_keys SET is_default = 1
              WHERE id = (
                SELECT id FROM user_api_keys WHERE user_id = ? AND provider = ?
                ORDER BY created_at ASC, id ASC LIMIT 1
              )`,
        args: [userId, provider],
      });
    }
  }

  await db.execute("CREATE INDEX IF NOT EXISTS idx_user_api_keys_user_provider ON user_api_keys(user_id, provider)");
  await db.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_user_api_keys_one_default ON user_api_keys(user_id, provider) WHERE is_default = 1");
}

export async function ensureKeyTable() {
  if (!keySchemaPromise) {
    keySchemaPromise = migrateKeySchema().catch((error) => {
      keySchemaPromise = null;
      throw error;
    });
  }
  await keySchemaPromise;
}

export async function loadStoredKey(userId: string, provider: string): Promise<string | null> {
  await ensureKeyTable();
  const db = getDb();
  const rows = await db.execute({
    sql: `SELECT id, key_cipher FROM user_api_keys
          WHERE user_id = ? AND provider = ?
          ORDER BY is_default DESC, created_at DESC, id ASC LIMIT 1`,
    args: [userId, provider],
  });
  const row = rows.rows[0];
  if (!row) return null;
  try {
    const plain = decryptSecret(String(row.key_cipher));
    await db.execute({
      sql: "UPDATE user_api_keys SET last_used_at = datetime('now') WHERE user_id = ? AND id = ?",
      args: [userId, String(row.id)],
    });
    return plain;
  } catch {
    return null;
  }
}

export async function listConfiguredProviders(userId: string): Promise<string[]> {
  await ensureKeyTable();
  const db = getDb();
  const rows = await db.execute({
    sql: "SELECT DISTINCT provider FROM user_api_keys WHERE user_id = ?",
    args: [userId],
  });
  return rows.rows.map((row) => String(row.provider));
}
