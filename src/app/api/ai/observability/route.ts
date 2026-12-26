import { NextRequest, NextResponse } from "next/server";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { ensureKeyTable } from "@/lib/ai/stored-keys";
import { getDb } from "@/lib/db";
import { getAiObservability } from "@/lib/ai/observability";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });

    await ensureKeyTable();
    const [telemetry, db] = await Promise.all([getAiObservability(user.id), Promise.resolve(getDb())]);
    const keyRows = await db.execute({
      sql: `SELECT id, provider, label, last_used_at, is_default FROM user_api_keys
            WHERE user_id = ? ORDER BY provider ASC, is_default DESC, created_at ASC`,
      args: [user.id],
    });
    return NextResponse.json({
      ...telemetry,
      keys: keyRows.rows.map((row) => ({
        id: String(row.id),
        provider: String(row.provider),
        label: row.label == null ? String(row.provider) : String(row.label),
        is_default: Number(row.is_default) === 1,
        last_used_at: row.last_used_at == null ? null : String(row.last_used_at),
      })),
      scope: "This view contains requests made through this NEXUS account only.",
    }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("[api/ai/observability]", error);
    return NextResponse.json({ error: "Could not load AI observability data." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
