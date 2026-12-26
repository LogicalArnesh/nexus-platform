import { NextRequest, NextResponse } from "next/server";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { createForgeOAuthState, forgeAppBaseUrl, getStravaRedirectUri, stravaClientConfigured } from "@/lib/forge/integrations";

export async function GET(request: NextRequest) {
  const user = await getUserFromSessionToken(request.cookies.get("nexus_session")?.value);
  if (!user) return NextResponse.redirect(new URL("/auth/login", request.url));
  if (!stravaClientConfigured()) {
    return NextResponse.redirect(new URL("/dashboard/apps/forge?strava=setup-required", forgeAppBaseUrl()));
  }
  try {
    const state = await createForgeOAuthState(user.id);
    const authorize = new URL("https://www.strava.com/oauth/authorize");
    authorize.searchParams.set("client_id", String(process.env.STRAVA_CLIENT_ID));
    authorize.searchParams.set("response_type", "code");
    authorize.searchParams.set("redirect_uri", getStravaRedirectUri());
    authorize.searchParams.set("approval_prompt", "auto");
    authorize.searchParams.set("scope", "read,activity:read_all");
    authorize.searchParams.set("state", state);
    return NextResponse.redirect(authorize);
  } catch (error) {
    console.error("[api/forge/strava/connect]", error);
    return NextResponse.redirect(new URL("/dashboard/apps/forge?strava=error", forgeAppBaseUrl()));
  }
}
