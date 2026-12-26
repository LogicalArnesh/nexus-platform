import { NextRequest, NextResponse } from "next/server";
import { handleUpload } from "@vercel/blob/client";
import { del, head } from "@vercel/blob";
import { validateUpload, finishUpload, TransferError } from "@/lib/dropbox/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Payload = { transferId: string; fileId: string; uploadSecret: string };

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const result = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        let payload: Payload;
        try { payload = JSON.parse(clientPayload || "") as Payload; }
        catch { throw new TransferError("Upload authorization is invalid.", 401); }
        const { transfer, file } = await validateUpload(payload.transferId, payload.fileId, payload.uploadSecret, pathname);
        const remaining = new Date(String(transfer.expires_at)).getTime() - Date.now();
        const ttlDays = Math.max(1, Math.min(7, Math.ceil(remaining / 86400000)));
        return {
          allowedContentTypes: [String(file.content_type)],
          maximumSizeInBytes: Number(file.size_bytes),
          addRandomSuffix: false,
          allowOverwrite: false,
          ttlDays,
          callbackUrl: new URL(req.nextUrl.pathname, req.nextUrl.origin).toString(),
          tokenPayload: JSON.stringify({ transferId: payload.transferId, fileId: payload.fileId, pathname }),
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        const payload = JSON.parse(String(tokenPayload || "{}")) as { transferId: string; fileId: string; pathname: string };
        const metadata = await head(blob.pathname);
        const accepted = await finishUpload(payload.transferId, payload.fileId, payload.pathname, Number(metadata.size), String(metadata.contentType || blob.contentType || "application/octet-stream"));
        if (!accepted) await del(blob.pathname);
      },
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = error instanceof TransferError ? error.status : 400;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Upload authorization failed." }, { status });
  }
}
