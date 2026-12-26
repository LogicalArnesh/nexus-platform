import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { saveForgeConnection } from "@/lib/forge/integrations";

const schema = z.object({ apiKey: z.string().trim().min(12).max(1000) });

export async function POST(request: NextRequest) {
  try {
    const user = await getUserFromSessionToken(request.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Enter a valid Lyfta API key." }, { status: 400 });

    const response = await fetch("https://my.lyfta.app/api/v1/me", {
      headers: { Authorization: "Bearer " + parsed.data.apiKey, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data?.id == null) {
      const message = response.status === 401 || response.status === 403
        ? "Lyfta rejected this API key. Check it in your Lyfta API settings."
        : response.status === 429
          ? "Lyfta rate limit reached. Try again later."
          : "Could not validate the Lyfta API key.";
      return NextResponse.json({ error: message }, { status: response.status === 429 ? 429 : 422 });
    }

    await saveForgeConnection({
      userId: user.id,
      provider: "lyfta",
      accessToken: parsed.data.apiKey,
      externalUserId: String(data.id),
      displayName: data.username ? String(data.username) : null,
    });
    return NextResponse.json({ ok: true, accountId: String(data.id) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/forge/lyfta/connect]", error);
    return NextResponse.json({
      error: error instanceof Error && error.name === "TimeoutError"
        ? "Lyfta did not respond in time. Try again."
        : "Could not connect Lyfta. Check the key and try again.",
    }, { status: 502 });
  }
}
