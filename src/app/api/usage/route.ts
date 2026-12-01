import { NextRequest, NextResponse } from "next/server";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { getUsageSnapshot } from "@/lib/usage";

export async function GET(req: NextRequest) {
  try {
    const token = req.cookies.get("nexus_session")?.value;
    const user = await getUserFromSessionToken(token);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const usage = await getUsageSnapshot(user.id, user.role);
    return NextResponse.json({
      usage,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        plan: user.plan,
        role: user.role,
      },
    });
  } catch (e) {
    console.error("[api/usage]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to load usage" },
      { status: 500 }
    );
  }
}
