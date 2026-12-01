import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { listEvents, createEvent, countAttendees, countPasses } from "@/lib/events/service";

export async function GET(req: NextRequest) {
  try {
    const status = req.nextUrl.searchParams.get("status") || undefined;
    const events = await listEvents(status || undefined);
    const enriched = await Promise.all(
      events.map(async (e) => ({
        ...e,
        attendees: await countAttendees(e.id),
        passes: await countPasses(e.id),
      }))
    );
    return NextResponse.json({ events: enriched });
  } catch (e) {
    console.error("[events GET]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed", events: [] },
      { status: 500 }
    );
  }
}

const createSchema = z.object({
  name: z.string().min(2).max(200),
  description: z.string().max(2000).optional(),
  venue: z.string().max(200).optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  capacity: z.number().int().min(0).optional(),
  status: z.enum(["draft", "published"]).optional(),
  mode: z.enum(["offline", "online", "hybrid"]).optional(),
  meetingUrl: z.string().url().optional().or(z.literal("")),
  coverUrl: z.string().url().optional().or(z.literal("")),
  isPaid: z.boolean().optional(),
  priceCents: z.number().int().min(0).optional(),
  currency: z.string().max(8).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = createSchema.safeParse(await req.json());
    if (!body.success) {
      return NextResponse.json({ error: "Invalid input", details: body.error.flatten() }, { status: 400 });
    }
    const data = body.data;
    const event = await createEvent({
      name: data.name,
      description: data.description,
      venue: data.venue,
      startsAt: data.startsAt,
      endsAt: data.endsAt,
      capacity: data.capacity,
      status: data.status,
      mode: data.mode,
      meetingUrl: data.meetingUrl || undefined,
      coverUrl: data.coverUrl || undefined,
      isPaid: data.isPaid,
      priceCents: data.priceCents,
      currency: data.currency,
    });
    return NextResponse.json({ ok: true, event }, { status: 201 });
  } catch (e) {
    console.error("[events POST]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Create failed" },
      { status: 500 }
    );
  }
}
