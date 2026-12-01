import { NextRequest, NextResponse } from "next/server";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { getUsageSnapshot } from "@/lib/usage";

export async function GET(req: NextRequest) {
  try {
    const token = req.cookies.get("nexus_session")?.value;
    const user = await getUserFromSessionToken(token);
    if (!user) return NextResponse.json({ user: null }, { status: 401 });
    const usage = await getUsageSnapshot(user.id, user.role);
    return NextResponse.json({ user, usage });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed" },
      { status: 500 }
    );
  }
}
