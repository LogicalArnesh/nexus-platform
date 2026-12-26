import { NextRequest, NextResponse } from "next/server";
import { authorizedTransfer, publicTransfer, transferCookie, transferFiles, verifyTransfer, TransferError } from "@/lib/dropbox/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Context) {
  try {
    const { id } = await params;
    const transfer = await publicTransfer(id);
    if (!transfer) return NextResponse.json({ error: "This transfer is unavailable or expired." }, { status: 404 });
    const cookie = req.cookies.get(transferCookie(id))?.value;
    const authorized = await authorizedTransfer(id, cookie);
    if (!authorized && Number(transfer.otp_required) === 1) {
      return NextResponse.json({ id, requireCode: true, allowDownload: Boolean(transfer.allow_download) }, { headers: { "Cache-Control": "no-store" } });
    }
    let response = NextResponse.json({ ...transfer, files: authorized ? await transferFiles(id) : [] }, { headers: { "Cache-Control": "no-store" } });
    if (!authorized && Number(transfer.otp_required) !== 1) {
      const session = await verifyTransfer(id);
      response.cookies.set(transferCookie(id), session.token, {
        httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
        path: "/api/dropbox/" + id, maxAge: Math.max(60, Math.floor((new Date(session.expiresAt).getTime() - Date.now()) / 1000)),
      });
      response = NextResponse.json({ ...transfer, files: await transferFiles(id) }, { headers: { "Cache-Control": "no-store" } });
      response.cookies.set(transferCookie(id), session.token, {
        httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
        path: "/api/dropbox/" + id, maxAge: Math.max(60, Math.floor((new Date(session.expiresAt).getTime() - Date.now()) / 1000)),
      });
    }
    return response;
  } catch (error) {
    const status = error instanceof TransferError ? error.status : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not open this transfer." }, { status });
  }
}

export async function POST(req: NextRequest, { params }: Context) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const session = await verifyTransfer(id, typeof body.code === "string" ? body.code : "");
    const response = NextResponse.json({ ok: true, expiresAt: session.expiresAt }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(transferCookie(id), session.token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
      path: "/api/dropbox/" + id, maxAge: Math.max(60, Math.floor((new Date(session.expiresAt).getTime() - Date.now()) / 1000)),
    });
    return response;
  } catch (error) {
    const status = error instanceof TransferError ? error.status : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Verification failed." }, { status });
  }
}
