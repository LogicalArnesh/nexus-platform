import { NextRequest, NextResponse } from "next/server";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { decryptSecret } from "@/lib/auth/secrets";
import { disconnectForgeProvider, getForgeConnection } from "@/lib/forge/integrations";

export async function POST(request: NextRequest) {
  const user = await getUserFromSessionToken(request.cookies.get("nexus_session")?.value);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const connection = await getForgeConnection(user.id, "strava");
    let remotelyRevoked = false;
    if (connection?.refresh_token_cipher && process.env.STRAVA_CLIENT_ID && process.env.STRAVA_CLIENT_SECRET) {
      try {
        const refreshToken = decryptSecret(String(connection.refresh_token_cipher));
        const basic = Buffer.from(String(process.env.STRAVA_CLIENT_ID) + ":" + String(process.env.STRAVA_CLIENT_SECRET)).toString("base64");
        const response = await fetch("https://www.strava.com/oauth/revoke", {
          method: "POST",
          headers: {
            Authorization: "Basic " + basic,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({ token: refreshToken, token_type_hint: "refresh_token" }),
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        });
        remotelyRevoked = response.ok;
      } catch (error) {
        console.warn("[api/forge/strava/disconnect] remote revocation unavailable", error);
      }
    }
    await disconnectForgeProvider(user.id, "strava");
    return NextResponse.json({ ok: true, remotelyRevoked });
  } catch (error) {
    console.error("[api/forge/strava/disconnect]", error);
    return NextResponse.json({ error: "Could not disconnect Strava." }, { status: 500 });
  }
}
