import { NextRequest, NextResponse } from "next/server";
import { getUserFromSession } from "@/lib/auth/service";

export async function GET(req: NextRequest) {
  try {
    const token = req.cookies.get("nexus_session")?.value;
    const user = await getUserFromSession(token);
    if (!user) return NextResponse.json({ user: null }, { status: 401 });
    return NextResponse.json({ user });
  } catch (e) {
    console.error("[auth/me]", e);
    return NextResponse.json({ user: null }, { status: 500 });
  }
}
