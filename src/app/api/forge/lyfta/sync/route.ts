import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromSessionToken } from "@/lib/auth/service";
import { importForgeProviderActivities, loadLyftaApiKey, loadLyftaExerciseCatalog, saveLyftaExerciseCatalog } from "@/lib/forge/integrations";

const requestSchema = z.object({ page: z.number().int().min(1).max(100).default(1) });

const BODY_PARTS: Record<string, string> = {
  "1": "Thighs", "2": "Chest", "3": "Hips", "4": "Back", "5": "Upper arms",
  "6": "Shoulders", "7": "Forearms", "8": "Calves", "9": "Neck", "10": "Cardio",
  "11": "Full body", "12": "Waist", "13": "Plyometrics", "14": "Weightlifting",
  "15": "Yoga", "16": "Stretching", "17": "Biceps", "18": "Triceps",
  "19": "Quadriceps", "20": "Hamstrings",
};
const MUSCLES: Record<string, string> = {
  "2": "Adductor Longus", "3": "Adductor Magnus", "4": "Biceps Brachii",
  "5": "Brachialis", "6": "Brachioradialis", "7": "Deep Hip External Rotators",
  "8": "Anterior Deltoid", "9": "Lateral Deltoid", "10": "Posterior Deltoid",
  "11": "Erector Spinae", "12": "Gastrocnemius", "13": "Gluteus Maximus",
  "14": "Gluteus Medius", "15": "Gluteus Minimus", "16": "Gracilis",
  "17": "Hamstrings", "18": "Iliopsoas", "19": "Infraspinatus",
  "20": "Latissimus Dorsi", "21": "Levator Scapulae", "22": "Obliques",
  "23": "Pectineous", "24": "Pectoralis Major (Clavicular)", "25": "Pectoralis Major (Sternal)",
  "26": "Popliteus", "27": "Quadriceps", "28": "Rectus Abdominis",
  "29": "Sartorius", "30": "Serratus Ante", "31": "Serratus Anterior",
  "32": "Soleus", "33": "Splenius", "34": "Sternocleidomastoid",
  "35": "Subscapularis", "36": "Tensor Fasciae Latae", "37": "Teres Major",
  "38": "Teres Minor", "39": "Tibialis Anterior", "40": "Transverse Abdominis",
  "41": "Lower Trapezius", "42": "Middle Trapezius", "43": "Upper Trapezius",
  "44": "Triceps Brachii", "45": "Wrist Extensors", "46": "Wrist Flexors",
};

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
function idList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item));
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
  } catch { return []; }
}
function mappedNames(value: unknown, dictionary: Record<string, string>): string[] {
  return idList(value).map((id) => dictionary[id]).filter((name): name is string => Boolean(name));
}
function safeLyftaImage(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const allowed = ["apilyfta.com", "cdnlyfta.com"].some((domain) => host === domain || host.endsWith("." + domain));
    return url.protocol === "https:" && allowed ? url.toString() : null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getUserFromSessionToken(request.cookies.get("nexus_session")?.value);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "Invalid Lyfta page number." }, { status: 400 });
    const apiKey = await loadLyftaApiKey(user.id);
    if (!apiKey) return NextResponse.json({ error: "Connect Lyfta before syncing." }, { status: 409 });

    const url = new URL("https://my.lyfta.app/api/v1/workouts");
    url.searchParams.set("limit", "100");
    url.searchParams.set("page", String(parsed.data.page));
    // No date filter: the API otherwise returns only the chosen date window.
    const response = await fetch(url, {
      headers: { Authorization: "Bearer " + apiKey, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data?.status === false) {
      const status = response.status === 429 ? 429 : response.status === 401 || response.status === 403 ? 422 : 502;
      const message = response.status === 429 ? "Lyfta rate limit reached. Try again later."
        : status === 422 ? "Lyfta no longer accepts this API key. Reconnect it."
        : String(data?.message || "Lyfta could not return your workouts.");
      return NextResponse.json({ error: message }, { status });
    }

    // Refresh Lyfta's performed-exercise catalog on page 1 and cache it per user.
    // Later workout pages reuse this cached catalog, so older exercises keep their
    // images/body-part/muscle labels without refetching the catalog on every page.
    if (parsed.data.page === 1) {
      try {
        const catalogExercises: Array<Record<string, unknown>> = [];
        for (let catalogPage = 1; catalogPage <= 5; catalogPage += 1) {
          const catalogUrl = new URL("https://my.lyfta.app/api/v1/exercises");
          catalogUrl.searchParams.set("limit", "100");
          catalogUrl.searchParams.set("page", String(catalogPage));
          const catalogResponse = await fetch(catalogUrl, {
            headers: { Authorization: "Bearer " + apiKey, Accept: "application/json" },
            cache: "no-store",
            signal: AbortSignal.timeout(12000),
          });
          if (!catalogResponse.ok) break;
          const catalog = await catalogResponse.json().catch(() => ({}));
          const exercises = Array.isArray(catalog?.exercises) ? catalog.exercises : [];
          for (const exercise of exercises) {
            if (exercise?.id != null) catalogExercises.push(exercise as Record<string, unknown>);
          }
          if (exercises.length < 100 || (Number(catalog.total_pages) > 0 && catalogPage >= Number(catalog.total_pages))) break;
        }
        if (catalogExercises.length) await saveLyftaExerciseCatalog(user.id, catalogExercises);
      } catch (catalogError) {
        console.warn("[api/forge/lyfta/sync] Exercise metadata refresh failed; using the previous catalog cache.", catalogError);
      }
    }
    const catalogRows = await loadLyftaExerciseCatalog(user.id);
    const exerciseIndex = new Map<string, any>(catalogRows.map((exercise) => [String(exercise.id), exercise]));

    const workouts = Array.isArray(data.workouts) ? data.workouts : [];

    // Lyfta exposes best-set progress per performed exercise. Fetch a small bounded
    // set per page to stay comfortably within Lyfta's documented rate limit.
    const exerciseIds: string[] = Array.from(new Set<string>(workouts.flatMap((workout: any): string[] =>
      Array.isArray(workout?.exercises)
        ? workout.exercises.flatMap((exercise: any): string[] => exercise?.exercise_id == null ? [] : [String(exercise.exercise_id)])
        : []
    ))).slice(0, 8);
    const progressIndex = new Map<string, Array<Record<string, unknown>>>();
    await Promise.all(exerciseIds.map(async (exerciseId) => {
      try {
        const progressUrl = new URL("https://my.lyfta.app/api/v1/exercises/progress");
        progressUrl.searchParams.set("duration", "365");
        progressUrl.searchParams.set("exercise_id", exerciseId);
        const progressResponse = await fetch(progressUrl, {
          headers: { Authorization: "Bearer " + apiKey, Accept: "application/json" },
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        });
        if (!progressResponse.ok) return;
        const progressBody = await progressResponse.json().catch(() => ({}));
        if (progressBody?.status !== true || !Array.isArray(progressBody.data)) return;
        const points = progressBody.data.slice(0, 100).flatMap((point: any) => {
          const date = String(point?.date || "").slice(0, 10);
          if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date)) return [];
          return [{
            date,
            bestWeight: positiveNumber(point.best_weight) ?? null,
            bestReps: positiveNumber(point.best_reps) ?? null,
            bestVolume: positiveNumber(point.best_volume) ?? null,
            estimatedRm: positiveNumber(point.estimated_rm) ?? null,
          }];
        });
        progressIndex.set(exerciseId, points);
      } catch (progressError) {
        console.warn("[api/forge/lyfta/sync] Exercise progress unavailable for " + exerciseId, progressError);
      }
    }));

    const items = workouts.flatMap((workout: any) => {
      if (workout?.id == null) return [];
      const exerciseDetails = Array.isArray(workout.exercises) ? workout.exercises.slice(0, 40).map((exercise: any) => {
        const catalog = exerciseIndex.get(String(exercise.exercise_id ?? ""));
        return {
          exerciseId: exercise.exercise_id == null ? null : String(exercise.exercise_id),
          name: String(exercise.excercise_name || exercise.exercise_name || catalog?.name || "Exercise").slice(0, 120),
          exerciseType: String(exercise.exercise_type || catalog?.exercise_type || ""),
          imageUrl: safeLyftaImage(exercise.exercise_image || catalog?.image_name),
          progress: exercise.exercise_id == null ? [] : (progressIndex.get(String(exercise.exercise_id)) || []),
          progressWeightUnit: String(catalog?.weight_unit || workout.weight_unit || ""),
          bodyParts: mappedNames(catalog?.body_part_id, BODY_PARTS),
          targetMuscles: mappedNames(catalog?.Target_muscles_id, MUSCLES),
          synergistMuscles: mappedNames(catalog?.Synergist_muscles_id, MUSCLES),
          sets: (Array.isArray(exercise.sets) ? exercise.sets : []).slice(0, 50).map((set: any) => ({
            reps: set.reps == null ? null : String(set.reps).slice(0, 20),
            weight: set.weight == null ? null : String(set.weight).slice(0, 20),
            duration: set.duration == null ? null : String(set.duration).slice(0, 30),
            distance: set.distance == null ? null : String(set.distance).slice(0, 30),
            completed: typeof set.is_completed === "boolean" ? set.is_completed : null,
            rir: set.rir == null ? null : String(set.rir).slice(0, 20),
          })),
        };
      }) : [];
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
    const totalPages = Math.max(1, Number(data.total_pages) || 1);
    const nextPage = parsed.data.page < totalPages ? parsed.data.page + 1 : 1;
    return NextResponse.json({
      ok: true, provider: "lyfta", page: parsed.data.page, totalPages,
      hasMore: parsed.data.page < totalPages,
      nextPage,
      received: workouts.length,
      imported: result.imported, skipped: result.skipped, updated: result.updated,
      totalRecords: Number(data.total_records || 0),
      taggedExercises: exerciseIndex.size,
    }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("[api/forge/lyfta/sync]", error);
    return NextResponse.json({
      error: error instanceof Error && error.name === "TimeoutError"
        ? "Lyfta took too long to respond. Try again."
        : "Could not sync Lyfta workouts.",
    }, { status: 502 });
  }
}
