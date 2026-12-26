import { NextRequest, NextResponse } from "next/server";
import {
  consumeForgeOAuthState, forgeAppBaseUrl, getStravaRedirectUri, saveForgeConnection, stravaClientConfigured,
} from "@/lib/forge/integrations";

function forgeRedirect(status: string) {
  return NextResponse.redirect(new URL("/dashboard/apps/forge?strava=" + encodeURIComponent(status), forgeAppBaseUrl()));
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const state = params.get("state");
  if (!state) return forgeRedirect("invalid-state");
  let userId: string | null = null;
  try {
    userId = await consumeForgeOAuthState(state);
  } catch (error) {
    console.error("[api/forge/strava/callback state]", error);
    return forgeRedirect("error");
  }
  if (!userId) return forgeRedirect("invalid-state");
  if (params.get("error")) return forgeRedirect("denied");
  const code = params.get("code");
  if (!code || !stravaClientConfigured()) return forgeRedirect("setup-required");

  try {
    const tokenResponse = await fetch("https://www.strava.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: String(process.env.STRAVA_CLIENT_ID),
        client_secret: String(process.env.STRAVA_CLIENT_SECRET),
        code,
        grant_type: "authorization_code",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    const tokenData = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokenData.access_token || !tokenData.refresh_token) {
      console.error("[api/forge/strava/callback token exchange]", tokenResponse.status);
      return forgeRedirect("token-error");
    }
    const scopes = String(tokenData.scope || "");
    const granted = scopes.split(/[ ,]+/).filter(Boolean);
    if (!granted.includes("activity:read_all") && !granted.includes("activity:read")) {
      return forgeRedirect("missing-scope");
    }
    const athlete = tokenData.athlete || {};
    const displayName = [athlete.firstname, athlete.lastname].filter(Boolean).join(" ") || athlete.username || "Strava athlete";
    await saveForgeConnection({
      userId,
      provider: "strava",
      accessToken: String(tokenData.access_token),
      refreshToken: String(tokenData.refresh_token),
      expiresAt: Number(tokenData.expires_at) || null,
      externalUserId: athlete.id == null ? null : String(athlete.id),
      displayName: String(displayName),
      scopes,
    });
    return forgeRedirect("connected");
  } catch (error) {
    console.error("[api/forge/strava/callback]", error);
    return forgeRedirect("token-error");
  }
}
