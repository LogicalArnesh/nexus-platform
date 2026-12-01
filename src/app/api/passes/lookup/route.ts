import { NextRequest, NextResponse } from "next/server";
import { getPassByToken } from "@/lib/events/service";

export async function GET(req: NextRequest) {
  try {
    const token = req.nextUrl.searchParams.get("token");
    if (!token) return NextResponse.json({ error: "token required" }, { status: 400 });
    const pass = await getPassByToken(token);
    if (!pass) return NextResponse.json({ error: "Pass not found" }, { status: 404 });
    return NextResponse.json({ pass });
  } catch (e) {
    console.error("[passes/lookup]", e);
    return NextResponse.json({ error: "Lookup failed" }, { status: 500 });
  }
}
