import { NextRequest, NextResponse } from "next/server";
import { authorizedTransfer, recordViewerEvent, transferCookie, transferEvents, TransferError } from "@/lib/dropbox/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Context) {
  try {
    const { id } = await params;
    const token = req.cookies.get(transferCookie(id))?.value;
    if (!(await authorizedTransfer(id, token))) return NextResponse.json({ error: "Not verified." }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    await recordViewerEvent(id, String(body.action || ""), typeof body.fileId === "string" ? body.fileId : undefined);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const status = error instanceof TransferError ? error.status : 400;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not record event." }, { status });
  }
}

export async function GET(req: NextRequest, { params }: Context) {
  try {
    const { id } = await params;
    const secret = req.headers.get("x-transfer-manage") || "";
    return NextResponse.json({ events: await transferEvents(id, secret) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = error instanceof TransferError ? error.status : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not read events." }, { status });
  }
}
