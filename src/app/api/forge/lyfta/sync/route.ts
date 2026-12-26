import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { importForgeProviderActivities, loadLyftaApiKey } from "@/lib/forge/integrations";

const requestSchema = z.object({ page: z.number().int().min(1).max(100).default(1) });

function workoutDate(value: unknown) {
  const raw = String(value || "");
  const date = raw.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10);
}
function durationMinutes(value: unknown) {
  const parts = String(value || "").split(":").map(Number);
  if (!parts.length || parts.some((part) => !Number.isFinite(part))) return 0;
  const seconds = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2]
    : parts.length === 2 ? parts[0] * 60 + parts[1] : parts[0];
  return Math.max(0, Math.round(seconds / 60));
}
function positiveNumber(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

export async function POST(request: NextRequest) {
  try {
    const user = await getUserFromSessionToken(request.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "Invalid Lyfta page number." }, { status: 400 });
    const apiKey = await loadLyftaApiKey(user.id);
    if (!apiKey) return NextResponse.json({ error: "Connect Lyfta before syncing." }, { status: 409 });

    const today = new Date().toISOString().slice(0, 10);
    const from = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
    const url = new URL("https://my.lyfta.app/api/v1/workouts");
    url.searchParams.set("limit", "100");
    url.searchParams.set("page", String(parsed.data.page));
    url.searchParams.set("from", from);
    url.searchParams.set("to", today);
    const response = await fetch(url, {
      headers: { Authorization: "Bearer " + apiKey, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const status = response.status === 429 ? 429 : response.status === 401 || response.status === 403 ? 422 : 502;
      const message = response.status === 429 ? "Lyfta rate limit reached. Try again later."
        : status === 422 ? "Lyfta no longer accepts this API key. Reconnect it."
        : "Lyfta could not return your workouts.";
      return NextResponse.json({ error: message }, { status });
    }

    const workouts = Array.isArray(data.workouts) ? data.workouts : [];
    const items = workouts.flatMap((workout: any) => {
      if (workout?.id == null) return [];
      const exerciseDetails = Array.isArray(workout.exercises) ? workout.exercises.slice(0, 40).map((exercise: any) => ({
        name: String(exercise.excercise_name || exercise.exercise_name || "Exercise").slice(0, 120),
        exerciseType: String(exercise.exercise_type || ""),
        sets: (Array.isArray(exercise.sets) ? exercise.sets : []).slice(0, 50).map((set: any) => ({
          reps: set.reps == null ? null : String(set.reps).slice(0, 20),
          weight: set.weight == null ? null : String(set.weight).slice(0, 20),
          duration: set.duration == null ? null : String(set.duration).slice(0, 30),
          distance: set.distance == null ? null : String(set.distance).slice(0, 30),
          completed: typeof set.is_completed === "boolean" ? set.is_completed : null,
          rir: set.rir == null ? null : String(set.rir).slice(0, 20),
        })),
      })) : [];
      const rawVolume = positiveNumber(workout.total_volume);
      const unit = String(workout.weight_unit || "").toLowerCase();
      const volumeKg = rawVolume && unit === "kg" ? rawVolume
        : rawVolume && unit === "lb" ? Number((rawVolume * 0.45359237).toFixed(2))
        : undefined;
      const date = workoutDate(workout.workout_perform_date);
      const title = String(workout.title || "Lyfta strength session").slice(0, 120);
      const notes = exerciseDetails.map((exercise: any) =>
        exercise.name + " (" + exercise.sets.length + " sets)"
      ).join(" · ").slice(0, 1000);
      const payload = {
        date, type: "workout", category: "strength",
        durationMinutes: durationMinutes(workout.workout_duration),
        volumeKg, sleepQuality: null, energy: null,
        notes: notes ? "Synced from Lyfta · " + notes : "Synced from Lyfta",
        source: "lyfta", provider: "lyfta", externalId: String(workout.id),
        providerDetails: {
          workoutId: String(workout.id),
          weightUnit: unit || null,
          originalVolume: rawVolume ?? null,
          exerciseCount: exerciseDetails.length,
          exercises: exerciseDetails,
        },
      };
      return [{
        externalId: String(workout.id),
        name: title,
        summary: date + " · Lyfta · " + durationMinutes(workout.workout_duration) + " min",
        payload,
      }];
    });
    const result = await importForgeProviderActivities(user.id, "lyfta", items);
    const totalPages = Number(data.total_pages || 1);
    const nextPage = parsed.data.page < totalPages ? parsed.data.page + 1 : 1;
    return NextResponse.json({
      ok: true, provider: "lyfta", page: parsed.data.page, totalPages,
      hasMore: parsed.data.page < totalPages,
      nextPage,
      imported: result.imported, skipped: result.skipped,
      totalRecords: Number(data.total_records || 0),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/forge/lyfta/sync]", error);
    return NextResponse.json({
      error: error instanceof Error && error.name === "TimeoutError"
        ? "Lyfta took too long to respond. Try again."
        : "Could not sync Lyfta workouts.",
    }, { status: 502 });
  }
}
