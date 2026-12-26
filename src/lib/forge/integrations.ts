import { getDb, ensureSchema } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/auth/secrets";
import { generateId, generateSessionToken, hashToken } from "@/lib/auth/crypto";

export type ForgeProvider = "lyfta" | "strava";
export type ForgeImportedItem = {
  externalId: string;
  name: string;
  summary: string;
  payload: Record<string, unknown>;
};

type ConnectionRow = {
  user_id: unknown;
  provider: unknown;
  access_token_cipher: unknown;
  refresh_token_cipher: unknown;
  expires_at: unknown;
  external_user_id: unknown;
  display_name: unknown;
  scopes: unknown;
};

let schemaPromise: Promise<void> | null = null;

export async function ensureForgeIntegrationSchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await ensureSchema();
      const db = getDb();
      await db.batch([
        "CREATE TABLE IF NOT EXISTS nexus_app_projects (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, module TEXT NOT NULL, name TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'active', payload_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))",
        "CREATE INDEX IF NOT EXISTS idx_nexus_projects_user_module ON nexus_app_projects(user_id, module, updated_at)",
        "CREATE TABLE IF NOT EXISTS forge_connections (user_id TEXT NOT NULL, provider TEXT NOT NULL, access_token_cipher TEXT NOT NULL, refresh_token_cipher TEXT, expires_at INTEGER, external_user_id TEXT, display_name TEXT, scopes TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (user_id, provider))",
        "CREATE TABLE IF NOT EXISTS forge_oauth_states (state_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))",
        "CREATE INDEX IF NOT EXISTS idx_forge_oauth_expiry ON forge_oauth_states(expires_at)",
        "CREATE TABLE IF NOT EXISTS forge_synced_activities (user_id TEXT NOT NULL, provider TEXT NOT NULL, external_id TEXT NOT NULL, project_id TEXT NOT NULL, imported_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (user_id, provider, external_id), UNIQUE (project_id))",
        "CREATE INDEX IF NOT EXISTS idx_forge_synced_user_provider ON forge_synced_activities(user_id, provider, imported_at)",
        "CREATE TABLE IF NOT EXISTS forge_lyfta_exercise_catalog (user_id TEXT NOT NULL, exercise_id TEXT NOT NULL, exercise_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (user_id, exercise_id))",
        "CREATE INDEX IF NOT EXISTS idx_forge_lyfta_catalog_user ON forge_lyfta_exercise_catalog(user_id)",
      ], "write");
    })().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  await schemaPromise;
}

export function forgeAppBaseUrl() {
  const configured = process.env.NEXT_PUBLIC_APP_URL
    || process.env.VERCEL_PROJECT_PRODUCTION_URL
    || "nexusai-three-mauve.vercel.app";
  const normalized = configured.startsWith("http") ? configured : "https://" + configured;
  return normalized.replace(/\/+$/, "");
}

export function stravaClientConfigured() {
  return Boolean(process.env.STRAVA_CLIENT_ID && process.env.STRAVA_CLIENT_SECRET);
}

export function getStravaRedirectUri() {
  return process.env.STRAVA_REDIRECT_URI
    || forgeAppBaseUrl() + "/api/forge/strava/callback";
}

export async function getForgeConnection(userId: string, provider: ForgeProvider) {
  await ensureForgeIntegrationSchema();
  const result = await getDb().execute({
    sql: "SELECT user_id, provider, access_token_cipher, refresh_token_cipher, expires_at, external_user_id, display_name, scopes FROM forge_connections WHERE user_id = ? AND provider = ? LIMIT 1",
    args: [userId, provider],
  });
  return result.rows[0] as unknown as ConnectionRow | undefined;
}

export async function saveForgeConnection(input: {
  userId: string;
  provider: ForgeProvider;
  accessToken: string;
  refreshToken?: string | null;
  expiresAt?: number | null;
  externalUserId?: string | null;
  displayName?: string | null;
  scopes?: string | null;
}) {
  await ensureForgeIntegrationSchema();
  await getDb().execute({
    sql: "INSERT INTO forge_connections (user_id, provider, access_token_cipher, refresh_token_cipher, expires_at, external_user_id, display_name, scopes, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now')) ON CONFLICT(user_id, provider) DO UPDATE SET access_token_cipher = excluded.access_token_cipher, refresh_token_cipher = excluded.refresh_token_cipher, expires_at = excluded.expires_at, external_user_id = excluded.external_user_id, display_name = excluded.display_name, scopes = excluded.scopes, updated_at = datetime('now')",
    args: [
      input.userId, input.provider, encryptSecret(input.accessToken),
      input.refreshToken ? encryptSecret(input.refreshToken) : null,
      input.expiresAt ?? null, input.externalUserId ?? null,
      input.displayName ?? null, input.scopes ?? null,
    ],
  });
}

export async function disconnectForgeProvider(userId: string, provider: ForgeProvider) {
  await ensureForgeIntegrationSchema();
  await getDb().execute({
    sql: "DELETE FROM forge_connections WHERE user_id = ? AND provider = ?",
    args: [userId, provider],
  });
}

export async function createForgeOAuthState(userId: string) {
  await ensureForgeIntegrationSchema();
  const state = generateSessionToken();
  await getDb().execute({
    sql: "INSERT INTO forge_oauth_states (state_hash, user_id, expires_at) VALUES (?, ?, ?)",
    args: [hashToken(state), userId, Math.floor(Date.now() / 1000) + 10 * 60],
  });
  return state;
}

export async function consumeForgeOAuthState(state: string) {
  await ensureForgeIntegrationSchema();
  const db = getDb();
  const hashed = hashToken(state);
  const found = await db.execute({
    sql: "SELECT user_id FROM forge_oauth_states WHERE state_hash = ? AND expires_at > ? LIMIT 1",
    args: [hashed, Math.floor(Date.now() / 1000)],
  });
  await db.execute({ sql: "DELETE FROM forge_oauth_states WHERE state_hash = ?", args: [hashed] });
  const row = found.rows[0];
  return row ? String(row.user_id) : null;
}

export async function loadLyftaApiKey(userId: string) {
  const row = await getForgeConnection(userId, "lyfta");
  if (!row) return null;
  try { return decryptSecret(String(row.access_token_cipher)); }
  catch { return null; }
}

export async function saveLyftaExerciseCatalog(userId: string, exercises: Array<Record<string, unknown>>) {
  await ensureForgeIntegrationSchema();
  const rows = exercises.flatMap((exercise) => {
    if (exercise.id == null) return [];
    const json = JSON.stringify(exercise);
    return json.length <= 12000 ? [{
      sql: "INSERT INTO forge_lyfta_exercise_catalog (user_id, exercise_id, exercise_json, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(user_id, exercise_id) DO UPDATE SET exercise_json = excluded.exercise_json, updated_at = datetime('now')",
      args: [userId, String(exercise.id), json],
    }] : [];
  });
  if (rows.length) await getDb().batch(rows, "write");
}

export async function loadLyftaExerciseCatalog(userId: string) {
  await ensureForgeIntegrationSchema();
  const result = await getDb().execute({
    sql: "SELECT exercise_json FROM forge_lyfta_exercise_catalog WHERE user_id = ?",
    args: [userId],
  });
  return result.rows.flatMap((row) => {
    try {
      const exercise = JSON.parse(String(row.exercise_json || "{}"));
      return exercise && typeof exercise === "object" && !Array.isArray(exercise) ? [exercise as Record<string, unknown>] : [];
    } catch {
      return [];
    }
  });
}

export async function getStravaAccessToken(userId: string) {
  const row = await getForgeConnection(userId, "strava");
  if (!row) throw new Error("Connect Strava before syncing activities.");
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Number(row.expires_at || 0) > nowSeconds + 300) {
    return decryptSecret(String(row.access_token_cipher));
  }
  if (!stravaClientConfigured()) throw new Error("Strava app credentials are not configured on NEXUS.");
  if (!row.refresh_token_cipher) throw new Error("Strava refresh token is missing. Disconnect and reconnect Strava.");

  const refreshToken = decryptSecret(String(row.refresh_token_cipher));
  const body = new URLSearchParams({
    client_id: String(process.env.STRAVA_CLIENT_ID),
    client_secret: String(process.env.STRAVA_CLIENT_SECRET),
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  const response = await fetch("https://www.strava.com/oauth/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body, cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token || !data.refresh_token) {
    throw new Error("Strava could not refresh its authorization. Reconnect Strava and try again.");
  }
  await saveForgeConnection({
    userId, provider: "strava", accessToken: String(data.access_token),
    refreshToken: String(data.refresh_token), expiresAt: Number(data.expires_at) || null,
    externalUserId: row.external_user_id == null ? null : String(row.external_user_id),
    displayName: row.display_name == null ? null : String(row.display_name),
    scopes: row.scopes == null ? null : String(row.scopes),
  });
  return String(data.access_token);
}

export async function importForgeProviderActivities(userId: string, provider: ForgeProvider, items: ForgeImportedItem[]) {
  await ensureForgeIntegrationSchema();
  const db = getDb();
  let imported = 0;
  let skipped = 0;
  let updated = 0;

  for (const item of items) {
    const externalId = String(item.externalId).slice(0, 160);
    if (!externalId) { skipped += 1; continue; }
    const payloadText = JSON.stringify(item.payload);
    if (payloadText.length > 30000) { skipped += 1; continue; }

    // A re-sync must enrich previously imported rows as well; otherwise old records
    // would never acquire the newly available Lyfta image and muscle metadata.
    const existing = await db.execute({
      sql: "SELECT s.project_id, p.payload_json FROM forge_synced_activities s LEFT JOIN nexus_app_projects p ON p.id = s.project_id WHERE s.user_id = ? AND s.provider = ? AND s.external_id = ? LIMIT 1",
      args: [userId, provider, externalId],
    });
    const existingRow = existing.rows[0];
    if (existingRow) {
      if (provider === "lyfta" && existingRow.payload_json) {
        let previous: Record<string, any> = {};
        try {
          const parsed = JSON.parse(String(existingRow.payload_json));
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) previous = parsed;
        } catch { /* replaced by the valid imported payload below */ }
        const previousDetails = previous.providerDetails && typeof previous.providerDetails === "object"
          ? previous.providerDetails as Record<string, any> : {};
        const nextDetails = item.payload.providerDetails && typeof item.payload.providerDetails === "object"
          ? item.payload.providerDetails as Record<string, any> : {};
        const oldExercises = Array.isArray(previousDetails.exercises) ? previousDetails.exercises as Array<Record<string, any>> : [];
        const nextExercises = Array.isArray(nextDetails.exercises) ? nextDetails.exercises as Array<Record<string, any>> : [];
        const oldByKey = new Map<string, Record<string, any>>();
        for (const exercise of oldExercises) {
          const key = String(exercise.exerciseId || exercise.name || "").toLowerCase();
          if (key) oldByKey.set(key, exercise);
        }
        const mergedExercises = nextExercises.map((exercise) => {
          const key = String(exercise.exerciseId || exercise.name || "").toLowerCase();
          const old = oldByKey.get(key) || {};
          return {
            ...old,
            ...exercise,
            imageUrl: typeof exercise.imageUrl === "string" && exercise.imageUrl ? exercise.imageUrl : (old.imageUrl || null),
            bodyParts: Array.isArray(exercise.bodyParts) && exercise.bodyParts.length ? exercise.bodyParts : (old.bodyParts || []),
            targetMuscles: Array.isArray(exercise.targetMuscles) && exercise.targetMuscles.length ? exercise.targetMuscles : (old.targetMuscles || []),
            synergistMuscles: Array.isArray(exercise.synergistMuscles) && exercise.synergistMuscles.length ? exercise.synergistMuscles : (old.synergistMuscles || []),
            progress: Array.isArray(exercise.progress) && exercise.progress.length ? exercise.progress : (old.progress || []),
            progressWeightUnit: exercise.progressWeightUnit || old.progressWeightUnit || null,
            sets: Array.isArray(exercise.sets) && exercise.sets.length ? exercise.sets : (old.sets || []),
          };
        });
        const nextKeys = new Set(nextExercises.map((exercise) => String(exercise.exerciseId || exercise.name || "").toLowerCase()));
        const mergedDetails = {
          ...previousDetails,
          ...nextDetails,
          exercises: [...mergedExercises, ...oldExercises.filter((exercise) => {
            const key = String(exercise.exerciseId || exercise.name || "").toLowerCase();
            return key && !nextKeys.has(key);
          })],
        };
        const mergedPayload = { ...previous, ...item.payload, providerDetails: mergedDetails };
        const mergedText = JSON.stringify(mergedPayload);
        if (mergedText.length <= 30000 && mergedText !== String(existingRow.payload_json)) {
          await db.execute({
            sql: "UPDATE nexus_app_projects SET name = ?, summary = ?, payload_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND user_id = ?",
            args: [item.name.slice(0, 120), item.summary.slice(0, 600), mergedText, String(existingRow.project_id), userId],
          });
          updated += 1;
        }
      }
      skipped += 1;
      continue;
    }

    const projectId = generateId("npr");
    const results = await db.batch([
      {
        sql: "INSERT OR IGNORE INTO forge_synced_activities (user_id, provider, external_id, project_id) VALUES (?, ?, ?, ?)",
        args: [userId, provider, externalId, projectId],
      },
      {
        sql: "INSERT INTO nexus_app_projects (id, user_id, module, name, summary, status, payload_json) SELECT ?, ?, 'forge', ?, ?, 'active', ? WHERE EXISTS (SELECT 1 FROM forge_synced_activities WHERE user_id = ? AND provider = ? AND external_id = ? AND project_id = ?)",
        args: [projectId, userId, item.name.slice(0, 120), item.summary.slice(0, 600), payloadText, userId, provider, externalId, projectId],
      },
    ], "write");
    if (Number(results[1]?.rowsAffected || 0) > 0) imported += 1;
    else skipped += 1;
  }
  return { imported, skipped, updated };
}
