import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createPaidRegistration, getEvent, registerForEvent } from "@/lib/events/service";
import { getUserFromSessionToken } from "@/lib/auth/service";

const schema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().email(),
  phone: z.string().trim().max(30).optional(),
  organization: z.string().trim().max(160).optional(),
  designation: z.string().trim().max(120).optional(),
  city: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional(),
  category: z.string().trim().max(60).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = schema.safeParse(await req.json());
    if (!body.success) return NextResponse.json({ error: "Invalid registration data" }, { status: 400 });

    const account = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    const registration = account ? {
      ...body.data,
      email: account.email,
      fullName: account.fullName || body.data.fullName,
    } : body.data;

    const event = await getEvent(id);
    if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });

    if (event.is_paid) {
      const result = await createPaidRegistration({ eventId: id, ...registration });
      if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
      return NextResponse.json({
        ok: true,
        paymentPending: true,
        accountEmailBound: Boolean(account),
        payment: {
          paymentId: result.paymentId,
          reference: result.reference,
          amountPaise: result.amountPaise,
          amount: result.amount,
          currency: result.currency,
          payeeName: result.payeeName,
          upiVpa: result.upiVpa,
          upiUri: result.upiUri,
          qrDataUrl: result.qrDataUrl,
          emailSent: result.emailSent,
        },
        attendee: result.attendee,
        message: "Registration reserved. Complete the UPI transfer and submit the UTR. Your pass activates only after the organizer verifies the credit.",
      });
    }

    const result = await registerForEvent({ eventId: id, ...registration });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({
      ok: true,
      accountEmailBound: Boolean(account),
      passUrl: result.passUrl,
      passDownloadUrl: result.passDownloadUrl,
      publicId: result.publicId,
      attendee: result.attendee,
      emailDelivery: {
        confirmationSent: result.confirmationEmailSent,
        passSent: result.passEmailSent,
      },
      message: "Registration confirmed. Your digital pass is ready.",
    });
  } catch (error) {
    console.error("[register]", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Registration failed" }, { status: 500 });
  }
}
