import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getEvent, reviewPaidPayment } from "@/lib/events/service";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { isPlatformAdmin } from "@/lib/auth/roles";

const schema = z.object({
  action: z.enum(["approve", "reject"]),
  reason: z.string().trim().max(240).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; paymentId: string }> }) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isPlatformAdmin(user)) return NextResponse.json({ error: "Payment review is restricted to the platform administrator." }, { status: 403 });

    const { id, paymentId } = await params;
    const event = await getEvent(id);
    if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 });
     const body = schema.safeParse(await req.json());
    if (!body.success) return NextResponse.json({ error: "Choose approve or reject." }, { status: 400 });
    const result = await reviewPaidPayment({
      eventId: id,
      paymentId,
      action: body.data.action,
      reviewerId: user.id,
      reason: body.data.reason,
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (error) {
    console.error("[event payment review]", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not review payment." }, { status: 500 });
  }
}
