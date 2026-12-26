import { NextRequest, NextResponse } from "next/server";
import { del } from "@vercel/blob";
import { revokeTransfer, TransferError } from "@/lib/dropbox/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Context) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const paths = await revokeTransfer(id, String(body.manageSecret || ""));
    try { if (paths.length) await del(paths); } catch { /* The database revocation remains authoritative. */ }
    return NextResponse.json({ ok: true, revokedFiles: paths.length });
  } catch (error) {
    const status = error instanceof TransferError ? error.status : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not revoke transfer." }, { status });
  }
}
