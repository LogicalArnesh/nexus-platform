import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { getStravaAccessToken, importForgeProviderActivities } from "@/lib/forge/integrations";

const requestSchema = z.object({ page: z.number().int().min(1).max(100).default(1) });

function activityDate(activity: any) {
  const raw = String(activity.start_date_local || activity.start_date || "");
  const date = raw.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10);
}
function activityCategory(activity: any): "strength" | "cardio" | "hybrid" | "other" {
  const label = String(activity.sport_type || activity.type || "").toLowerCase();
  if (/weight|strength|workout|crossfit|hiit/.test(label)) return "strength";
  if (/run|ride|walk|hike|swim|row|elliptical|ski|cycle|virtual/.test(label)) return "cardio";
  return "other";
}

export async function POST(request: NextRequest) {
  try {
    const user = await getUserFromSessionToken(request.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "Invalid Strava page number." }, { status: 400 });
    const accessToken = await getStravaAccessToken(user.id);
    const after = Math.floor(Date.now() / 1000) - 365 * 86400;
    const url = new URL("https://www.strava.com/api/v3/athlete/activities");
    url.searchParams.set("per_page", "100");
    url.searchParams.set("page", String(parsed.data.page));
    url.searchParams.set("after", String(after));
    const response = await fetch(url, {
      headers: { Authorization: "Bearer " + accessToken, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const activities = await response.json().catch(() => []);
    if (!response.ok || !Array.isArray(activities)) {
      const status = response.status === 401 || response.status === 403 ? 409 : response.status === 429 ? 429 : 502;
      return NextResponse.json({
        error: status === 409 ? "Strava authorization expired or lacks activity access. Reconnect Strava."
          : status === 429 ? "Strava rate limit reached. Try again later."
          : "Strava could not return your activities.",
      }, { status });
    }
    const items = activities.flatMap((activity: any) => {
      if (activity?.id == null) return [];
      const date = activityDate(activity);
      const movingSeconds = Math.max(0, Number(activity.moving_time) || 0);
      const distanceKm = Math.max(0, Number(activity.distance) || 0) / 1000;
      const category = activityCategory(activity);
      const title = String(activity.name || activity.sport_type || activity.type || "Strava activity").slice(0, 120);
      const distanceText = distanceKm > 0 ? " · " + distanceKm.toFixed(2) + " km" : "";
      const elevation = Math.max(0, Number(activity.total_elevation_gain) || 0);
      const payload = {
        date, type: "workout", category,
        durationMinutes: Math.round(movingSeconds / 60),
        distanceKm: distanceKm > 0 ? Number(distanceKm.toFixed(3)) : undefined,
        sleepQuality: null, energy: null,
        notes: "Synced from Strava · " + String(activity.sport_type || activity.type || "Activity") + distanceText,
        source: "strava", provider: "strava", externalId: String(activity.id),
        providerDetails: {
          activityId: String(activity.id),
          sportType: String(activity.sport_type || activity.type || "Activity"),
          movingTimeSeconds: movingSeconds,
          elapsedTimeSeconds: Math.max(0, Number(activity.elapsed_time) || 0),
          distanceMeters: Math.max(0, Number(activity.distance) || 0),
          elevationGainMeters: elevation,
          averageSpeed: Number(activity.average_speed) || null,
          maxSpeed: Number(activity.max_speed) || null,
        },
      };
      return [{
        externalId: String(activity.id),
        name: title,
        summary: date + " · Strava · " + Math.round(movingSeconds / 60) + " min",
        payload,
      }];
    });
    const result = await importForgeProviderActivities(user.id, "strava", items);
    const hasMore = activities.length === 100;
    return NextResponse.json({
      ok: true, provider: "strava", page: parsed.data.page,
      hasMore, nextPage: hasMore ? parsed.data.page + 1 : 1,
      imported: result.imported, skipped: result.skipped,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/forge/strava/sync]", error);
    const message = error instanceof Error ? error.message : "Could not sync Strava activities.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
