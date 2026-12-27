import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { listEvents, createEvent, countAttendees, countPasses } from "@/lib/events/service";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { isPlatformAdmin } from "@/lib/auth/roles";

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isPlatformAdmin(user)) return NextResponse.json({ error: "Program management is restricted to the platform administrator. Members can browse public programs and register." }, { status: 403 });

    const status = req.nextUrl.searchParams.get("status") || undefined;
    const events = await listEvents(status || undefined);
    const enriched = await Promise.all(
      events.map(async (event) => ({
        ...event,
        attendees: await countAttendees(event.id),
        passes: await countPasses(event.id),
      }))
    );
    return NextResponse.json({ events: enriched }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("[events GET]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load events.", events: [] },
      { status: 500 }
    );
  }
}

const createSchema = z.object({
  name: z.string().trim().min(2).max(200),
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
  upiVpa: z.string().trim().max(100).optional(),
  upiPayeeName: z.string().trim().max(120).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isPlatformAdmin(user)) return NextResponse.json({ error: "Program management is restricted to the platform administrator. Members can browse public programs and register." }, { status: 403 });

    const body = createSchema.safeParse(await req.json());
    if (!body.success) {
      return NextResponse.json({
        error: "Event details are incomplete or invalid.",
        details: body.error.flatten(),
      }, { status: 400 });
    }

    const data = body.data;
    if (data.startsAt && Number.isNaN(Date.parse(data.startsAt))) {
      return NextResponse.json({ error: "Choose a valid event start date and time." }, { status: 400 });
    }
    if (data.endsAt && Number.isNaN(Date.parse(data.endsAt))) {
      return NextResponse.json({ error: "Choose a valid event end date and time." }, { status: 400 });
    }
    if (data.startsAt && data.endsAt && Date.parse(data.endsAt) <= Date.parse(data.startsAt)) {
      return NextResponse.json({ error: "The event end must be after its start." }, { status: 400 });
    }
    if (data.isPaid) {
      const vpa = (data.upiVpa || "").trim();
      if (!Number.isSafeInteger(data.priceCents) || !data.priceCents || data.priceCents < 1) {
        return NextResponse.json({ error: "Set a ticket price greater than zero." }, { status: 400 });
      }
      if (!/^[A-Za-z0-9._-]{2,}@[A-Za-z0-9.-]{2,}$/.test(vpa)) {
        return NextResponse.json({ error: "Enter a valid UPI ID, for example name@oksbi." }, { status: 400 });
      }
      if ((data.currency || "INR").toUpperCase() !== "INR") {
        return NextResponse.json({ error: "Direct UPI payments are supported in INR only." }, { status: 400 });
      }
    }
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
      currency: data.currency || "INR",
      upiVpa: data.upiVpa,
      upiPayeeName: data.upiPayeeName,
      createdBy: user.id,
    });
    return NextResponse.json({ ok: true, event }, { status: 201 });
  } catch (error) {
    console.error("[events POST]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not create event." },
      { status: 500 }
    );
  }
}
