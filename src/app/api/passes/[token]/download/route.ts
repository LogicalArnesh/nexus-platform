import { NextResponse } from "next/server";
import { getPassByToken } from "@/lib/events/service";
import { generatePassPdf } from "@/lib/events/pass-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    if (!token || !/^[A-Za-z0-9_-]{32,80}$/.test(token)) {
      return NextResponse.json({ error: "Invalid pass link." }, { status: 400 });
    }

    const pass = await getPassByToken(token);
    if (!pass) return NextResponse.json({ error: "Pass not found." }, { status: 404 });
    if (String(pass.status) === "revoked") {
      return NextResponse.json({ error: "This pass has been revoked." }, { status: 410 });
    }

    const pdf = await generatePassPdf({
      token,
      publicId: String(pass.public_id || ""),
      attendeeName: String(pass.full_name || ""),
      attendeeEmail: pass.email ? String(pass.email) : undefined,
      attendeePhone: pass.phone ? String(pass.phone) : undefined,
      organization: pass.organization ? String(pass.organization) : undefined,
      designation: pass.designation ? String(pass.designation) : undefined,
      city: pass.city ? String(pass.city) : undefined,
      eventName: String(pass.event_name || "NEXUS Event"),
      venue: pass.venue ? String(pass.venue) : undefined,
      startsAt: pass.starts_at ? String(pass.starts_at) : undefined,
      endsAt: pass.ends_at ? String(pass.ends_at) : undefined,
      category: String(pass.category || "General"),
      paymentAmount: pass.payment_amount_paise != null ? (Number(pass.payment_amount_paise) / 100).toFixed(2) : undefined,
      paymentReference: pass.payment_reference ? String(pass.payment_reference) : undefined,
      paymentUtr: pass.payment_utr ? String(pass.payment_utr) : undefined,
    });

    const filename = `NEXUS-PASS-${String(pass.public_id || "EVENT")}.pdf`;
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[pass PDF download]", error);
    return NextResponse.json({ error: "Could not generate this pass." }, { status: 500 });
  }
}
