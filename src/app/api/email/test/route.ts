import { NextRequest, NextResponse } from "next/server";
import { sendEmail, registrationConfirmationHtml } from "@/lib/email";

export async function POST(req: NextRequest) {
  try {
    const { to } = await req.json();
    if (!to || typeof to !== "string") {
      return NextResponse.json({ error: "to required" }, { status: 400 });
    }

    const result = await sendEmail({
      to,
      subject: "NEXUS — test confirmation email",
      html: registrationConfirmationHtml({
        attendeeName: "Test User",
        eventName: "NEXUS Demo Event",
        eventDate: "15 Mar 2026",
        venue: "Main Auditorium",
      }),
      text: "Your NEXUS test registration is confirmed.",
    });

    return NextResponse.json(result, { status: result.ok ? 200 : 502 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "failed" },
      { status: 500 }
    );
  }
}
