import { getDb, ensureSchema } from "@/lib/db";
import { generateId } from "@/lib/auth/crypto";

let setup: Promise<void> | null = null;

export type AiTraceInput = {
  userId: string;
  provider: string;
  model: string;
  agentId?: string | null;
  feature: string;
  taskLabel: string;
  status: "success" | "error" | "unconfigured";
  httpStatus?: number | null;
  latencyMs: number;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  usageSource?: "provider" | "estimated" | "none";
  costUsd?: number | null;
  costSource?: "provider_response" | "generation_api" | "none";
  providerRequestId?: string | null;
  requestId?: string | null;
  errorMessage?: string | null;
};

export async function ensureAiObservabilitySchema() {
  if (!setup) {
    setup = (async () => {
      await ensureSchema();
      const db = getDb();
      await db.batch([
        `CREATE TABLE IF NOT EXISTS ai_request_logs (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          provider TEXT NOT NULL,
          model TEXT NOT NULL,
          agent_id TEXT,
          feature TEXT NOT NULL,
          task_label TEXT NOT NULL,
          status TEXT NOT NULL,
          http_status INTEGER,
          latency_ms INTEGER NOT NULL DEFAULT 0,
          input_tokens INTEGER NOT NULL DEFAULT 0,
          output_tokens INTEGER NOT NULL DEFAULT 0,
          total_tokens INTEGER NOT NULL DEFAULT 0,
          usage_source TEXT NOT NULL DEFAULT 'none',
          cost_usd REAL,
          request_id TEXT,
          error_message TEXT,
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        )`,
        `CREATE INDEX IF NOT EXISTS idx_ai_logs_user_created ON ai_request_logs(user_id, created_at)`,
        `CREATE INDEX IF NOT EXISTS idx_ai_logs_user_provider ON ai_request_logs(user_id, provider, created_at)`,
        `CREATE TABLE IF NOT EXISTS ai_provider_checks (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          provider TEXT NOT NULL,
          ok INTEGER NOT NULL DEFAULT 0,
          latency_ms INTEGER NOT NULL DEFAULT 0,
          message TEXT NOT NULL,
          metadata_json TEXT NOT NULL DEFAULT '{}',
          checked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        )`,
        `CREATE INDEX IF NOT EXISTS idx_ai_provider_checks_user ON ai_provider_checks(user_id, checked_at)`,
      ], "write");
      const columns = await db.execute("PRAGMA table_info(ai_request_logs)");
      const names = new Set(columns.rows.map((row) => String(row.name)));
      if (!names.has("provider_request_id")) {
        await db.execute("ALTER TABLE ai_request_logs ADD COLUMN provider_request_id TEXT");
      }
      if (!names.has("cost_source")) {
        await db.execute("ALTER TABLE ai_request_logs ADD COLUMN cost_source TEXT NOT NULL DEFAULT 'none'");
      }
    })().catch((error) => {
      setup = null;
      throw error;
    });
  }
  await setup;
}

function safeText(value: string | null | undefined, max = 180): string | null {
  if (!value) return null;
  return value
    .replace(/Bearer\s+[^\s]+/gi, "Bearer [redacted]")
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, "[redacted]")
    .replace(/xai-[A-Za-z0-9_-]{8,}/gi, "[redacted]")
    .replace(/gsk_[A-Za-z0-9_-]{8,}/g, "[redacted]")
    .replace(/AIza[A-Za-z0-9_-]{20,}/g, "[redacted]")
    .replace(/nvapi-[A-Za-z0-9_-]{12,}/gi, "[redacted]")
    .slice(0, max);
}

export async function recordAiRequest(input: AiTraceInput) {
  try {
    await ensureAiObservabilitySchema();
    const db = getDb();
    await db.execute({
      sql: `INSERT INTO ai_request_logs
        (id, user_id, provider, model, agent_id, feature, task_label, status, http_status,
         latency_ms, input_tokens, output_tokens, total_tokens, usage_source, cost_usd, cost_source,
         provider_request_id, request_id, error_message)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        generateId("air"), input.userId, safeText(input.provider, 40) || "unknown", safeText(input.model, 120) || "unknown", safeText(input.agentId, 60),
        safeText(input.feature, 60) || "AI workspace", safeText(input.taskLabel, 100) || "AI request",
        input.status, input.httpStatus ?? null, Math.max(0, Math.floor(input.latencyMs)),
        Math.max(0, Math.floor(input.inputTokens || 0)), Math.max(0, Math.floor(input.outputTokens || 0)),
        Math.max(0, Math.floor(input.totalTokens || 0)), input.usageSource || "none",
        Number.isFinite(input.costUsd) ? input.costUsd! : null,
        input.costSource || "none", safeText(input.providerRequestId, 180),
        safeText(input.requestId, 120), safeText(input.errorMessage, 180),
      ],
    });
  } catch (error) {
    // Observability is intentionally non-blocking: a log outage must not lose an AI answer.
    console.error("[nexus-ai-observability] failed to record request", error);
  }
}

export async function recordProviderCheck(input: {
  userId: string; provider: string; ok: boolean; latencyMs: number; message: string; metadata?: unknown;
}) {
  await ensureAiObservabilitySchema();
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO ai_provider_checks (id, user_id, provider, ok, latency_ms, message, metadata_json)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [generateId("aic"), input.userId, input.provider, input.ok ? 1 : 0,
      Math.max(0, Math.floor(input.latencyMs)), safeText(input.message, 180) || "Health check completed",
      JSON.stringify(input.metadata ?? {})],
  });
}

export async function getAiObservability(userId: string) {
  await ensureAiObservabilitySchema();
  const db = getDb();
  const [logs, daily, providers, checks] = await Promise.all([
    db.execute({
      sql: `SELECT id, provider, model, agent_id, feature, task_label, status, http_status, latency_ms,
                   input_tokens, output_tokens, total_tokens, usage_source, cost_usd, cost_source,
                   provider_request_id, request_id, error_message, created_at
            FROM ai_request_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 120`,
      args: [userId],
    }),
    db.execute({
      sql: `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS requests,
                   COALESCE(SUM(total_tokens), 0) AS tokens,
                   COALESCE(SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END), 0) AS errors,
                   COALESCE(AVG(latency_ms), 0) AS latency
            FROM ai_request_logs WHERE user_id = ? AND created_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-13 days')
            GROUP BY substr(created_at, 1, 10) ORDER BY day ASC`,
      args: [userId],
    }),
    db.execute({
      sql: `SELECT provider, COUNT(*) AS requests, COALESCE(SUM(total_tokens), 0) AS tokens,
                   COALESCE(SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END), 0) AS errors,
                   COALESCE(AVG(latency_ms), 0) AS latency,
                   CASE WHEN COUNT(cost_usd) = 0 THEN NULL ELSE SUM(cost_usd) END AS reported_cost,
                   COUNT(cost_usd) AS cost_samples
            FROM ai_request_logs WHERE user_id = ? AND created_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days')
            GROUP BY provider ORDER BY requests DESC`,
      args: [userId],
    }),
    db.execute({
      sql: `SELECT c.provider, c.ok, c.latency_ms, c.message, c.metadata_json, c.checked_at
            FROM ai_provider_checks c
            WHERE c.user_id = ?
              AND c.id = (
                SELECT newest.id FROM ai_provider_checks newest
                WHERE newest.user_id = c.user_id AND newest.provider = c.provider
                ORDER BY newest.checked_at DESC, newest.rowid DESC LIMIT 1
              )
            ORDER BY c.provider`,
      args: [userId],
    }),
  ]);
  return {
    logs: logs.rows,
    daily: daily.rows,
    providers: providers.rows,
    checks: checks.rows.map((row) => ({
      ...row,
      ok: Boolean(row.ok),
      metadata: (() => { try { return JSON.parse(String(row.metadata_json || "{}")); } catch { return {}; } })(),
    })),
  };
}
