import { getDb, ensureSchema } from "@/lib/db";
import { decryptSecret } from "@/lib/auth/secrets";

export async function ensureKeyTable() {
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
      last_used_at TEXT,
      UNIQUE(user_id, provider)
    )`,
    args: [],
  });
}

export async function loadStoredKey(userId: string, provider: string): Promise<string | null> {
  await ensureKeyTable();
  const db = getDb();
  const rows = await db.execute({
    sql: "SELECT key_cipher FROM user_api_keys WHERE user_id = ? AND provider = ?",
    args: [userId, provider],
  });
  const cipher = rows.rows[0]?.key_cipher;
  if (!cipher) return null;
  try {
    const plain = decryptSecret(String(cipher));
    await db.execute({
      sql: "UPDATE user_api_keys SET last_used_at = datetime('now') WHERE user_id = ? AND provider = ?",
      args: [userId, provider],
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
    sql: "SELECT provider FROM user_api_keys WHERE user_id = ?",
    args: [userId],
  });
  return rows.rows.map((r) => String(r.provider));
}
