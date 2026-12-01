import { NextResponse } from "next/server";
import { probeDatabase, ensureSchema } from "@/lib/db";
import { bootstrapAdmin } from "@/lib/auth/service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureSchema();
    await bootstrapAdmin().catch(() => undefined);
    const db = await probeDatabase();
    return NextResponse.json({
      ok: true,
      app: "nexus",
      time: new Date().toISOString(),
      database: db,
    });
  } catch (e) {
    return NextResponse.json(
      {
        ok: false,
        error: e instanceof Error ? e.message : "Health check failed",
      },
      { status: 500 }
    );
  }
}
