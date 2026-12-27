import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { submitPaymentUtr } from "@/lib/events/service";

const schema = z.object({
  reference: z.string().min(8).max(40),
  utr: z.string().trim().min(6).max(40),
  payerVpa: z.string().trim().max(100).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = schema.safeParse(await req.json());
    if (!body.success) return NextResponse.json({ error: "Enter the payment reference and UTR." }, { status: 400 });
    const result = await submitPaymentUtr({ eventId: id, ...body.data });
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (error) {
    console.error("[event payment submit]", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not submit payment reference." }, { status: 500 });
  }
}
