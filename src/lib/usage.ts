import { getDb, ensureSchema } from "@/lib/db";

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
  free: {
    label: "Free",
    priceInr: 0,
    ai_tokens: 50_000,
    ai_requests: 50,
    passes: 25,
    emails: 50,
    events: 2,
    storage_mb: 100,
  },
  starter: {
    label: "Starter",
    priceInr: 399,
    ai_tokens: 500_000,
    ai_requests: 500,
    passes: 200,
    emails: 500,
    events: 10,
    storage_mb: 1024,
  },
  pro: {
    label: "Pro",
    priceInr: 999,
    ai_tokens: 2_000_000,
    ai_requests: 2_000,
    passes: 1_000,
    emails: 2_000,
    events: 50,
    storage_mb: 5_120,
  },
  business: {
    label: "Business",
    priceInr: 2_999,
    ai_tokens: 10_000_000,
    ai_requests: 10_000,
    passes: 5_000,
    emails: 10_000,
    events: 200,
    storage_mb: 20_480,
  },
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

export async function ensureUsageRow(userId: string, plan: PlanId = "free") {
  await ensureSchema();
  const db = getDb();
  const existing = await db.execute({
    sql: "SELECT user_id FROM usage_counters WHERE user_id = ?",
    args: [userId],
  });
  if (existing.rows.length > 0) return;
  await db.execute({
    sql: `INSERT INTO usage_counters (
      user_id, plan, period_start,
      ai_tokens, ai_requests, passes, emails, events, storage_mb
    ) VALUES (?, ?, datetime('now'), 0, 0, 0, 0, 0, 0)`,
    args: [userId, plan],
  });
}

export type UsageSnapshot = {
  plan: PlanId;
  planLabel: string;
  isUnlimited: boolean;
  metrics: Array<{
    key: UsageMetric;
    used: number;
    limit: number;
    percent: number;
    remaining: number;
  }>;
};

export async function getUsageSnapshot(
  userId: string,
  role?: string
): Promise<UsageSnapshot> {
  await ensureSchema();
  const db = getDb();

  const userRows = await db.execute({
    sql: "SELECT plan, role FROM users WHERE id = ?",
    args: [userId],
  });
  const plan = (userRows.rows[0]?.plan as PlanId) || "free";
  const userRole = role || String(userRows.rows[0]?.role || "member");
  const isAdmin =
    userRole === "platform_owner" || userRole === "platform_admin" || plan === "enterprise";

  await ensureUsageRow(userId, plan);

  const rows = await db.execute({
    sql: "SELECT * FROM usage_counters WHERE user_id = ?",
    args: [userId],
  });
  const c = rows.rows[0] as Record<string, number | string>;
  const limits = PLAN_LIMITS[plan];

  const keys: UsageMetric[] = [
    "ai_tokens",
    "ai_requests",
    "passes",
    "emails",
    "events",
    "storage_mb",
  ];

  const metrics = keys.map((key) => {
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
  });

  return {
    plan,
    planLabel: limits.label,
    isUnlimited: isAdmin,
    metrics,
  };
}

export async function consumeUsage(
  userId: string,
  metric: UsageMetric,
  amount: number,
  role?: string
): Promise<{ ok: true; remaining: number } | { ok: false; error: string }> {
  await ensureSchema();
  const db = getDb();
  const userRows = await db.execute({
    sql: "SELECT plan, role FROM users WHERE id = ?",
    args: [userId],
  });
  const plan = (userRows.rows[0]?.plan as PlanId) || "free";
  const userRole = role || String(userRows.rows[0]?.role || "member");
  if (
    userRole === "platform_owner" ||
    userRole === "platform_admin" ||
    plan === "enterprise"
  ) {
    await db.execute({
      sql: `UPDATE usage_counters SET ${metric} = ${metric} + ? WHERE user_id = ?`,
      args: [amount, userId],
    });
    return { ok: true, remaining: Number.MAX_SAFE_INTEGER };
  }

  await ensureUsageRow(userId, plan);
  const limits = PLAN_LIMITS[plan];
  const limit = limits[metric];

  const rows = await db.execute({
    sql: `SELECT ${metric} AS used FROM usage_counters WHERE user_id = ?`,
    args: [userId],
  });
  const used = Number(rows.rows[0]?.used || 0);
  if (used + amount > limit) {
    return {
      ok: false,
      error: `Quota exceeded for ${metric}. Used ${used}/${limit} on ${limits.label} plan.`,
    };
  }

  await db.execute({
    sql: `UPDATE usage_counters SET ${metric} = ${metric} + ? WHERE user_id = ?`,
    args: [amount, userId],
  });
  return { ok: true, remaining: limit - used - amount };
}
