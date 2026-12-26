import { NextRequest, NextResponse } from "next/server";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { disconnectForgeProvider } from "@/lib/forge/integrations";

export async function POST(request: NextRequest) {
  const user = await getUserFromSessionToken(request.cookies.get("nexus_session")?.value);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    await disconnectForgeProvider(user.id, "lyfta");
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/forge/lyfta/disconnect]", error);
    return NextResponse.json({ error: "Could not disconnect Lyfta." }, { status: 500 });
  }
}
