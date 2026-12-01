import { NextRequest, NextResponse } from "next/server";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { sendUsageReportEmail } from "@/lib/usage";

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromSessionToken(req.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const result = await sendUsageReportEmail(user.id);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 500 });
    return NextResponse.json({ ok: true, message: "Usage report emailed (PDF + text)." });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed" },
      { status: 500 }
    );
  }
}
