import { NextRequest, NextResponse } from "next/server";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { isPlatformAdmin } from "@/lib/auth/roles";
import { getEvent, listAttendees, listEventAttendanceLogs } from "@/lib/events/service";

export const dynamic = "force-dynamic";

function csvCell(value: unknown) {
  let text = value == null ? "" : String(value);
  if (/^[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""').replaceAll(String.fromCharCode(13), " ").replaceAll(String.fromCharCode(10), " ")}"`;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isPlatformAdmin(user)) return NextResponse.json({ error: "Attendance exports are restricted to the platform administrator." }, { status: 403 });
    const { id } = await params;
    const event = await getEvent(id);
    if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 });
    const [attendees, logs] = await Promise.all([listAttendees(id), listEventAttendanceLogs(id, 10000)]);
    const activity = new Map<string, { entryOperator?: string; exitOperator?: string }>();
    for (const log of logs) {
      const passId = String(log.pass_public_id || "");
      if (!passId) continue;
      const previous = activity.get(passId) || {};
      if (String(log.action) === "entry") previous.entryOperator = String(log.operator_name || "");
      if (String(log.action) === "exit") previous.exitOperator = String(log.operator_name || "");
      activity.set(passId, previous);
    }
    const header = ["Attendee","Email","Phone","Organization","Designation","City","Ticket category","Pass reference","Pass status","Registration status","Payment status","Entry timestamp","Exit timestamp","Entry operator","Exit operator"];
    const rows = attendees.map((a) => {
      const operators = activity.get(String(a.pass_public_id || "")) || {};
      return [a.full_name,a.email,a.phone,a.organization,a.designation,a.city,a.category,a.pass_public_id,a.pass_status,a.status,a.payment_status,a.entry_at,a.exit_at,operators.entryOperator,operators.exitOperator];
    });
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const filename = `NEXUS-${String(event.name).replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 48)}-attendance.csv`;
    return new NextResponse("\uFEFF" + csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[event attendance export]", error);
    return NextResponse.json({ error: "Could not export attendance." }, { status: 500 });
  }
}
