import { NextRequest, NextResponse } from "next/server";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { ensureForgeIntegrationSchema, getForgeConnection, stravaClientConfigured } from "@/lib/forge/integrations";

export async function GET(request: NextRequest) {
  try {
    const user = await getUserFromSessionToken(request.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    await ensureForgeIntegrationSchema();
    const [strava, lyfta] = await Promise.all([
      getForgeConnection(user.id, "strava"),
      getForgeConnection(user.id, "lyfta"),
    ]);
    const emailConfigured = Boolean(
      process.env.RESEND_API_KEY ||
      (process.env.SMTP_USER && process.env.SMTP_APP_PASSWORD)
    );
    return NextResponse.json({
      strava: {
        connected: Boolean(strava),
        configured: stravaClientConfigured(),
        displayName: strava?.display_name ? String(strava.display_name) : null,
        athleteId: strava?.external_user_id ? String(strava.external_user_id) : null,
        scopes: strava?.scopes ? String(strava.scopes) : null,
      },
      lyfta: {
        connected: Boolean(lyfta),
        accountId: lyfta?.external_user_id ? String(lyfta.external_user_id) : null,
      },
      email: { configured: emailConfigured, destination: user.email },
    }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("[api/forge/connections]", error);
    return NextResponse.json({ error: "Could not load Forge connection status." }, { status: 500 });
  }
}
