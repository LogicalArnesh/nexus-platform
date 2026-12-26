import { NextRequest, NextResponse } from "next/server";
import { createTransfer, TransferError } from "@/lib/dropbox/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const created = await createTransfer(req, body);
    const origin = req.nextUrl.origin;
    return NextResponse.json({
      ...created,
      shareUrl: origin + "/dropbox/" + created.transferId,
      totalBytes: created.files.reduce((n, f) => n + f.size, 0),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = error instanceof TransferError ? error.status : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not create transfer." }, { status });
  }
}
