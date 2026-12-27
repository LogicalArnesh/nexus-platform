import { getDb, ensureSchema } from "@/lib/db";
import { sendEmail, quotaExceededEmailHtml } from "@/lib/email";
import { generateId } from "@/lib/auth/crypto";
import { buildUsageReportPdf } from "@/lib/reports/usage-pdf";
import { isPlatformAdmin } from "@/lib/auth/roles";

export type PlanId = "free" | "starter" | "pro" | "business" | "enterprise";
export type UsageMetric =
  | "ai_tokens"
  | "ai_requests"
  | "passes"
  | "emails"
  | "events"
  | "storage_mb";

export const PLAN_LIMITS: Record<
  PlanId,
  Record<UsageMetric, number> & { label: string; priceInr: number }
> = {
  free: { label: "Free", priceInr: 0, ai_tokens: 50000, ai_requests: 50, passes: 25, emails: 50, events: 2, storage_mb: 100 },
  starter: { label: "Starter", priceInr: 399, ai_tokens: 500000, ai_requests: 500, passes: 200, emails: 500, events: 10, storage_mb: 1024 },
  pro: { label: "Pro", priceInr: 999, ai_tokens: 2000000, ai_requests: 2000, passes: 1000, emails: 2000, events: 50, storage_mb: 5120 },
  business: { label: "Business", priceInr: 2999, ai_tokens: 10000000, ai_requests: 10000, passes: 5000, emails: 10000, events: 200, storage_mb: 20480 },
  enterprise: {
    label: "Enterprise",
    priceInr: 0,
    ai_tokens: Number.MAX_SAFE_INTEGER,
    ai_requests: Number.MAX_SAFE_INTEGER,
    passes: Number.MAX_SAFE_INTEGER,
    emails: Number.MAX_SAFE_INTEGER,
    events: Number.MAX_SAFE_INTEGER,
    storage_mb: Number.MAX_SAFE_INTEGER,
  },
};

export const METRIC_LABELS: Record<UsageMetric, string> = {
  ai_tokens: "AI tokens",
  ai_requests: "AI requests",
  passes: "Passes",
  emails: "Emails",
  events: "Events",
  storage_mb: "Storage (MB)",
};

function appBaseUrl() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "nexusai-three-mauve.vercel.app";
  const base = host.startsWith("http") ? host : "https://" + host;
  return base.endsWith("/") ? base.slice(0, -1) : base;
}

function fmt(n: number) {
  if (n >= Number.MAX_SAFE_INTEGER / 2) return "\u221e";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export async function ensureUsageRow(userId: string, plan: PlanId = "free") {
  await ensureSchema();
  const db = getDb();
  const existing = await db.execute({
    sql: "SELECT user_id FROM usage_counters WHERE user_id = ?",
    args: [userId],
  });
  if (existing.rows.length > 0) {
    await db.execute({
      sql: "UPDATE usage_counters SET plan = ? WHERE user_id = ?",
      args: [plan, userId],
    });
    await db.execute({
      sql: `UPDATE usage_counters
            SET period_start = datetime('now'), ai_tokens = 0, ai_requests = 0,
                passes = 0, emails = 0, events = 0, storage_mb = 0
            WHERE user_id = ?
              AND (period_start IS NULL OR date(period_start, 'start of month') IS NULL
                   OR date(period_start, 'start of month') < date('now', 'start of month'))`,
      args: [userId],
    });
    return;
  }
  await db.execute({
    sql: `INSERT INTO usage_counters (user_id, plan, period_start, ai_tokens, ai_requests, passes, emails, events, storage_mb)
          VALUES (?, ?, datetime('now'), 0, 0, 0, 0, 0, 0)`,
    args: [userId, plan],
  });
}

export type UsageSnapshot = {
  plan: PlanId;
  planLabel: string;
  isUnlimited: boolean;
  periodStart: string;
  metrics: Array<{
    key: UsageMetric;
    used: number;
    limit: number;
    percent: number;
    remaining: number;
  }>;
};

export async function getUsageSnapshot(userId: string, role?: string): Promise<UsageSnapshot> {
  await ensureSchema();
  const db = getDb();
  const userRows = await db.execute({
    sql: "SELECT email, plan FROM users WHERE id = ?",
    args: [userId],
  });
  const account = userRows.rows[0];
  const isAdmin = isPlatformAdmin({ email: account?.email == null ? null : String(account.email) });
  const plan: PlanId = isAdmin ? "enterprise" : "free";

  await ensureUsageRow(userId, plan);
  const rows = await db.execute({
    sql: "SELECT * FROM usage_counters WHERE user_id = ?",
    args: [userId],
  });
  const c = (rows.rows[0] || {}) as Record<string, number | string>;
  const limits = PLAN_LIMITS[plan];
  const keys: UsageMetric[] = ["ai_tokens", "ai_requests", "passes", "emails", "events", "storage_mb"];

  return {
    plan,
    planLabel: limits.label,
    isUnlimited: isAdmin,
    periodStart: String(c.period_start || ""),
    metrics: keys.map((key) => {
      const used = Number(c[key] || 0);
      const limit = isAdmin ? Number.MAX_SAFE_INTEGER : limits[key];
      const percent =
        limit === Number.MAX_SAFE_INTEGER
          ? 0
          : Math.min(100, Math.round((used / Math.max(limit, 1)) * 100));
      const remaining =
        limit === Number.MAX_SAFE_INTEGER
          ? Number.MAX_SAFE_INTEGER
          : Math.max(0, limit - used);
      return { key, used, limit, percent, remaining };
    }),
  };
}

async function notifyQuota(
  userId: string,
  metric: UsageMetric,
  used: number,
  limit: number,
  plan: PlanId
) {
  try {
    const db = getDb();
    const u = await db.execute({
      sql: "SELECT email, full_name FROM users WHERE id = ?",
      args: [userId],
    });
    const email = u.rows[0]?.email as string | undefined;
    if (!email) return;

    const fullName = u.rows[0]?.full_name ? String(u.rows[0].full_name) : undefined;
    const snap = await getUsageSnapshot(userId);
    const base = appBaseUrl();
    const rows = snap.metrics.map((m) => ({
      label: METRIC_LABELS[m.key],
      used: fmt(m.used),
      limit: fmt(m.limit),
      percent: snap.isUnlimited ? "\u2014" : `${m.percent}%`,
    }));

    let pdfBytes: Uint8Array | null = null;
    try {
      pdfBytes = await buildUsageReportPdf({
        fullName,
        email,
        planLabel: PLAN_LIMITS[plan].label,
        metricLabel: METRIC_LABELS[metric],
        used,
        limit,
        rows,
      });
    } catch (e) {
      console.error("[usage-pdf]", e);
    }

    await sendEmail({
      to: email,
      subject: `Usage limit \u00b7 ${METRIC_LABELS[metric]} \u00b7 NEXUS`,
      html: quotaExceededEmailHtml({
        fullName,
        planLabel: PLAN_LIMITS[plan].label,
        metricLabel: METRIC_LABELS[metric],
        used,
        limit,
        rows,
        upgradeUrl: `${base}/usage`,
      }),
      text: `You reached the ${METRIC_LABELS[metric]} limit (${used}/${limit}) on ${PLAN_LIMITS[plan].label}. See attached PDF.`,
      attachments: pdfBytes
        ? [
            {
              filename: `nexus-usage-${new Date().toISOString().slice(0, 10)}.pdf`,
              content: pdfBytes,
              contentType: "application/pdf",
            },
          ]
        : undefined,
    });

    await db.execute({
      sql: `INSERT INTO audit_logs (id, actor_id, action, meta) VALUES (?, ?, 'quota.exceeded', ?)`,
      args: [generateId("aud"), userId, JSON.stringify({ metric, used, limit, plan, pdf: Boolean(pdfBytes) })],
    });
  } catch (e) {
    console.error("[quota-email]", e);
  }
}

export async function consumeUsage(
  userId: string,
  metric: UsageMetric,
  amount: number,
  role?: string
): Promise<{ ok: true; remaining: number } | { ok: false; error: string }> {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return { ok: false, error: "Usage amount must be a positive whole number." };
  }
  await ensureSchema();
  const db = getDb();
  const userRows = await db.execute({
    sql: "SELECT email, plan FROM users WHERE id = ?",
    args: [userId],
  });
  const account = userRows.rows[0];
  if (!account) return { ok: false, error: "Account not found." };
  const isAdmin = isPlatformAdmin({ email: String(account.email || "") });
  const plan: PlanId = isAdmin ? "enterprise" : "free";

  await ensureUsageRow(userId, plan);
  if (isAdmin) {
    await db.execute({
      sql: `UPDATE usage_counters SET ${metric} = COALESCE(${metric}, 0) + ? WHERE user_id = ?`,
      args: [amount, userId],
    });
    return { ok: true, remaining: Number.MAX_SAFE_INTEGER };
  }

  const limit = PLAN_LIMITS[plan][metric];
  // One conditional increment is atomic in SQLite, preventing concurrent requests
  // from racing past the configured quota.
  const update = await db.execute({
    sql: `UPDATE usage_counters
          SET ${metric} = COALESCE(${metric}, 0) + ?
          WHERE user_id = ? AND COALESCE(${metric}, 0) + ? <= ?`,
    args: [amount, userId, amount, limit],
  });
  if (Number(update.rowsAffected || 0) === 0) {
    const rows = await db.execute({
      sql: `SELECT COALESCE(${metric}, 0) AS used FROM usage_counters WHERE user_id = ?`,
      args: [userId],
    });
    const used = Number(rows.rows[0]?.used || 0);
    await notifyQuota(userId, metric, used, limit, plan);
    return {
      ok: false,
      error: `Quota exceeded for ${METRIC_LABELS[metric]}. Used ${used}/${limit} on ${PLAN_LIMITS[plan].label} plan.`,
    };
  }
  const current = await db.execute({
    sql: `SELECT COALESCE(${metric}, 0) AS used FROM usage_counters WHERE user_id = ?`,
    args: [userId],
  });
  const used = Number(current.rows[0]?.used || 0);
  return { ok: true, remaining: Math.max(0, limit - used) };
}

/** On-demand usage report (PDF + professional HTML/text) */
export async function sendUsageReportEmail(userId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const db = getDb();
    const u = await db.execute({
      sql: "SELECT email, full_name, plan, role FROM users WHERE id = ?",
      args: [userId],
    });
    const row = u.rows[0];
    if (!row?.email) return { ok: false, error: "User email not found" };
    const email = String(row.email);
    const fullName = row.full_name ? String(row.full_name) : undefined;
    const plan = (row.plan as PlanId) || "free";
    const snap = await getUsageSnapshot(userId, String(row.role || "member"));
    const rows = snap.metrics.map((m) => ({
      label: METRIC_LABELS[m.key],
      used: fmt(m.used),
      limit: fmt(m.limit),
      percent: snap.isUnlimited ? "\u2014" : `${m.percent}%`,
    }));
    let pdfBytes: Uint8Array | null = null;
    try {
      pdfBytes = await buildUsageReportPdf({
        fullName,
        email,
        planLabel: PLAN_LIMITS[plan].label,
        metricLabel: "Period summary",
        used: "\u2014",
        limit: "\u2014",
        rows,
      });
    } catch (e) {
      console.error("[usage-pdf]", e);
    }
    const textLines = [
      `NEXUS usage report`,
      `Plan: ${PLAN_LIMITS[plan].label}`,
      fullName ? `Account: ${fullName} <${email}>` : `Account: ${email}`,
      `Generated: ${new Date().toISOString()}`,
      "",
      ...rows.map((r) => `${r.label}: ${r.used} / ${r.limit} (${r.percent})`),
      "",
      "Open your dashboard for live limits.",
    ];
    const mail = await sendEmail({
      to: email,
      subject: `NEXUS usage report \u00b7 ${PLAN_LIMITS[plan].label}`,
      html: quotaExceededEmailHtml({
        fullName,
        planLabel: PLAN_LIMITS[plan].label,
        metricLabel: "Period summary",
        used: 0,
        limit: 0,
        rows,
        upgradeUrl: `${appBaseUrl()}/usage`,
      }),
      text: textLines.join("\n"),
      attachments: pdfBytes
        ? [
            {
              filename: `nexus-usage-${new Date().toISOString().slice(0, 10)}.pdf`,
              content: pdfBytes,
              contentType: "application/pdf",
            },
          ]
        : undefined,
    });
    if (!mail.ok) {
      return { ok: false, error: mail.error || "Email was not accepted by a delivery provider." };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed" };
  }
}
