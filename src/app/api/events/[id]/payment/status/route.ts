import { NextRequest, NextResponse } from "next/server";
import { getPublicPaymentStatus } from "@/lib/events/service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const reference = req.nextUrl.searchParams.get("reference") || "";
    if (!/^[A-Z0-9]{10,40}$/.test(reference)) {
      return NextResponse.json({ error: "Invalid payment reference." }, { status: 400 });
    }
    const includeQr = req.nextUrl.searchParams.get("qr") === "1";
    const payment = await getPublicPaymentStatus(id, reference, includeQr);
    if (!payment) return NextResponse.json({ error: "Payment not found." }, { status: 404 });
    return NextResponse.json({ payment }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("[event payment status]", error);
    return NextResponse.json({ error: "Could not retrieve payment status." }, { status: 500 });
  }
}
