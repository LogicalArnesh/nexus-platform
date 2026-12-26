import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { getDb, ensureSchema } from "@/lib/db";
import { generateId } from "@/lib/auth/crypto";
import { getNexusModule } from "@/lib/nexus/modules";

let schemaPromise: Promise<void> | null = null;
async function ensureProjectsSchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await ensureSchema();
      const db = getDb();
      await db.batch([
        `CREATE TABLE IF NOT EXISTS nexus_app_projects (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          module TEXT NOT NULL,
          name TEXT NOT NULL,
          summary TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'active',
          payload_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
          updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        )`,
        `CREATE INDEX IF NOT EXISTS idx_nexus_projects_user_module ON nexus_app_projects(user_id, module, updated_at)`,
      ], "write");
    })().catch((error) => { schemaPromise = null; throw error; });
  }
  await schemaPromise;
}

const createSchema = z.object({
  module: z.string().min(1).max(40).refine((id) => Boolean(getNexusModule(id)), "Unknown NEXUS module."),
  name: z.string().trim().min(1).max(120),
  summary: z.string().trim().max(600).default(""),
  payload: z.record(z.string(), z.unknown()).default({}),
});
const patchSchema = z.object({ id: z.string().min(1).max(100), status: z.enum(["active", "done"]) });
function noStore(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, private" } });
}

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return noStore({ error: "Unauthorized" }, 401);
    const module = req.nextUrl.searchParams.get("module");
    if (module && !getNexusModule(module)) return noStore({ error: "Unknown NEXUS module." }, 400);
    await ensureProjectsSchema();
    const db = getDb();
    const moduleLimit = module === "forge" ? 1000 : 200;
    const result = module
      ? await db.execute({ sql: `SELECT * FROM nexus_app_projects WHERE user_id = ? AND module = ? ORDER BY updated_at DESC LIMIT ${moduleLimit}`, args: [user.id, module] })
      : await db.execute({ sql: "SELECT * FROM nexus_app_projects WHERE user_id = ? ORDER BY updated_at DESC LIMIT 200", args: [user.id] });
    const projects = result.rows.map((row) => {
      let payload: Record<string, unknown> = {};
      try {
        const parsed = JSON.parse(String(row.payload_json || "{}"));
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) payload = parsed as Record<string, unknown>;
      } catch { /* malformed historical payloads remain visible as empty objects */ }
      return {
        id: String(row.id), module: String(row.module), name: String(row.name),
        summary: String(row.summary || ""), status: String(row.status || "active"), payload,
        created_at: String(row.created_at || ""), updated_at: String(row.updated_at || ""),
      };
    });
    return noStore({ projects });
  } catch (error) {
    console.error("[api/nexus/projects GET]", error);
    return noStore({ error: "Could not load NEXUS workspace records." }, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return noStore({ error: "Unauthorized" }, 401);
    const parsed = createSchema.safeParse(await req.json());
    if (!parsed.success) return noStore({ error: "Invalid project item. Check the name, module and content." }, 400);
    const payloadText = JSON.stringify(parsed.data.payload);
    if (payloadText.length > 32_000) return noStore({ error: "Workspace content is too large (32 KB maximum per item)." }, 413);
    await ensureProjectsSchema();
    const id = generateId("npr");
    const db = getDb();
    await db.execute({
      sql: `INSERT INTO nexus_app_projects (id, user_id, module, name, summary, status, payload_json)
            VALUES (?, ?, ?, ?, ?, 'active', ?)`,
      args: [id, user.id, parsed.data.module, parsed.data.name, parsed.data.summary, payloadText],
    });
    return noStore({ ok: true, id });
  } catch (error) {
    console.error("[api/nexus/projects POST]", error);
    return noStore({ error: "Could not save NEXUS workspace item." }, 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return noStore({ error: "Unauthorized" }, 401);
    const parsed = patchSchema.safeParse(await req.json());
    if (!parsed.success) return noStore({ error: "Invalid workspace update." }, 400);
    await ensureProjectsSchema();
    const db = getDb();
    const result = await db.execute({
      sql: `UPDATE nexus_app_projects SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND user_id = ?`,
      args: [parsed.data.status, parsed.data.id, user.id],
    });
    if (Number(result.rowsAffected || 0) === 0) return noStore({ error: "Workspace item not found." }, 404);
    return noStore({ ok: true });
  } catch (error) {
    console.error("[api/nexus/projects PATCH]", error);
    return noStore({ error: "Could not update NEXUS workspace item." }, 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return noStore({ error: "Unauthorized" }, 401);
    const id = req.nextUrl.searchParams.get("id");
    if (!id || id.length > 100) return noStore({ error: "Workspace item id is required." }, 400);
    await ensureProjectsSchema();
    const db = getDb();
    const result = await db.execute({
      sql: "DELETE FROM nexus_app_projects WHERE id = ? AND user_id = ?",
      args: [id, user.id],
    });
    if (Number(result.rowsAffected || 0) === 0) return noStore({ error: "Workspace item not found." }, 404);
    return noStore({ ok: true });
  } catch (error) {
    console.error("[api/nexus/projects DELETE]", error);
    return noStore({ error: "Could not delete NEXUS workspace item." }, 500);
  }
}
