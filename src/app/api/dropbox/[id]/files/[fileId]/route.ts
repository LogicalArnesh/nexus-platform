import { NextRequest, NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { authorizedTransfer, findTransferFile, previewable, takeDownload, event, transferCookie, TransferError } from "@/lib/dropbox/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; fileId: string }> };

export async function GET(req: NextRequest, { params }: Context) {
  try {
    const { id, fileId } = await params;
    const token = req.cookies.get(transferCookie(id))?.value;
    const transfer = await authorizedTransfer(id, token);
    if (!transfer) return NextResponse.json({ error: "Verify this transfer before opening files." }, { status: 401 });
    const file = await findTransferFile(id, fileId);
    if (!file) return NextResponse.json({ error: "File is unavailable." }, { status: 404 });
    const download = req.nextUrl.searchParams.get("download") === "1";
    if (download && Number(transfer.allow_download) !== 1) {
      await event(id, "download_blocked", fileId);
      return NextResponse.json({ error: "The sender has disabled downloads for this transfer." }, { status: 403 });
    }
    if (!download && Number(transfer.allow_download) !== 1 && !previewable(String(file.content_type))) {
      return NextResponse.json({ error: "This file type cannot be previewed in the browser, and downloads are disabled." }, { status: 403 });
    }
    if (download && !(await takeDownload(id))) {
      await event(id, "download_blocked", fileId);
      return NextResponse.json({ error: "The transfer download limit has been reached." }, { status: 403 });
    }
    const blob = await get(String(file.pathname), { access: "private", useCache: false });
    if (!blob || blob.statusCode !== 200) return NextResponse.json({ error: "Stored file could not be found." }, { status: 404 });
    await event(id, download ? "downloaded" : "viewed", fileId);
    const fileName = String(file.file_name).replace(/[\r\n"]/g, "_");
    const disposition = download ? "attachment" : "inline";
    return new Response(blob.stream, {
      status: 200,
      headers: {
        "Content-Type": String(file.content_type || blob.blob.contentType || "application/octet-stream"),
        "Content-Length": String(blob.blob.size),
        "Content-Disposition": disposition + "; filename*=UTF-8''" + encodeURIComponent(fileName),
        "Cache-Control": "private, no-store, max-age=0",
        "Pragma": "no-cache",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "frame-ancestors 'self'",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (error) {
    const status = error instanceof TransferError ? error.status : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "File delivery failed." }, { status });
  }
}
